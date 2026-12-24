# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""Chess: move generation is checked against the standard perft counts (published numbers for the start position and
the well-known test positions, which exercise castling, en passant and promotion); then the game around it."""
import random
import unittest

from beach.games import IllegalMove, registry
from beach.games.chess import FILES, Chess, Position


def from_fen(fen: str) -> Position:
    parts = fen.split()
    board = ["."] * 64
    for r, row in enumerate(parts[0].split("/")):
        f = 0
        for ch in row:
            if ch.isdigit():
                f += int(ch)
            else:
                board[(7 - r) * 8 + f] = ch
                f += 1
    ep = None if parts[3] == "-" else FILES.index(parts[3][0]) + 8 * (int(parts[3][1]) - 1)
    return Position("".join(board), 0 if parts[1] == "w" else 1, "" if parts[2] == "-" else parts[2], ep, int(parts[4]))


def perft(pos: Position, depth: int) -> int:
    if depth == 1:
        return len(pos.legal())
    return sum(perft(pos.after(*m), depth - 1) for m in pos.legal())


def state_from(fen: str) -> dict:
    g = Chess()
    s = g.new()
    p = from_fen(fen)
    s.update({"board": p.board, "turn": p.turn, "castle": p.castle, "ep": p.ep, "half": p.half, "seen": {p.key(): 1}})
    return s


class PerftTest(unittest.TestCase):
    def test_published_counts(self):
        for fen, want in (
                ("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", [20, 400, 8902]),
                ("r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1", [48, 2039]),
                ("8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1", [14, 191, 2812]),
                ("r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1", [6, 264, 9467]),
                ("rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8", [44, 1486])):
            for d, n in enumerate(want, start=1):
                self.assertEqual(perft(from_fen(fen), d), n, (fen, d))


class ChessGameTest(unittest.TestCase):
    def setUp(self):
        self.g = Chess()
        self.s = self.g.new()

    def play(self, *moves):
        s = self.s
        for m in moves:
            s, info = self.g.play(s, m)
        return s, info

    def test_start(self):
        self.assertIn("chess", registry())
        self.assertEqual(len(self.g.legal_moves(self.s)), 20)
        self.assertIn("Nf3", self.g.legal_moves(self.s))

    def test_notation_both_ways(self):
        for a, b in (("e4", "e2e4"), ("Nf3", "g1-f3"), ("e4", "e2 to e4"), ("Nf3", "nf3"), ("e4", "move e4")):
            self.assertEqual(self.g.play(self.s, a)[0]["board"], self.g.play(self.s, b)[0]["board"], b)

    def test_scholars_mate(self):
        s, info = self.play("e4", "e5", "Bc4", "Nc6", "Qh5", "Nf6", "Qxf7#")
        self.assertEqual(s["over"]["winner"], 0)
        self.assertIn("checkmate", info["text"].lower())
        self.assertEqual(s["moves"][-1], "Qxf7#")
        with self.assertRaises(IllegalMove):
            self.g.play(s, "a6")

    def test_check_is_said_and_must_be_answered(self):
        s, info = self.play("e4", "f5", "Qh5+")
        self.assertIn("is in check", info["text"])
        self.assertEqual(self.g.legal_moves(s), ["g6"])
        with self.assertRaises(IllegalMove) as e:
            self.g.play(s, "a6")
        self.assertIn("isn't a legal move", str(e.exception))

    def test_castling_both_sides_and_rights(self):
        s = state_from("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1")
        self.assertIn("O-O", self.g.legal_moves(s))
        self.assertIn("O-O-O", self.g.legal_moves(s))
        s2, _ = self.g.play(s, "0-0")                       # zeros work too
        self.assertEqual(s2["board"][5:8], "RK.")
        self.assertNotIn("K", s2["castle"])
        self.assertNotIn("Q", s2["castle"])
        s3, _ = self.g.play(s2, "castle queenside")
        self.assertEqual(s3["board"][56:61], "..kr.")
        s = state_from("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1")
        s4, _ = self.g.play(s, "Rh2")
        self.assertEqual(s4["castle"], "Qkq")

    def test_no_castling_through_check(self):
        s = state_from("4k3/8/8/8/8/8/5r2/R3K2R w KQ - 0 1")     # the rook on f2 covers f1? it attacks the f-file
        self.assertNotIn("O-O", self.g.legal_moves(s))
        self.assertIn("O-O-O", self.g.legal_moves(s))

    def test_en_passant(self):
        s, _ = self.play("e4", "a6", "e5", "d5")
        self.assertIn("exd6", self.g.legal_moves(s))
        s2, _ = self.g.play(s, "exd6")
        self.assertEqual(s2["board"][35], ".", "the pawn taken en passant is gone")

    def test_promotion(self):
        s = state_from("8/P7/8/8/8/8/8/k6K w - - 0 1")
        self.assertIn("a8=Q+", self.g.legal_moves(s), "the new queen gives check along the a-file")
        self.assertIn("a8=N", self.g.legal_moves(s))
        self.assertEqual(self.g.play(s, "a7a8")[0]["board"][56], "Q", "squares only: the queen")
        self.assertEqual(self.g.play(s, "a7a8n")[0]["board"][56], "N")
        self.assertEqual(self.g.play(s, "a8=R")[0]["board"][56], "R")

    def test_disambiguation(self):
        s = state_from("4k3/8/8/8/8/8/4K3/R6R w - - 0 1")
        self.assertIn("Rad1", self.g.legal_moves(s))
        self.assertIn("Rhd1", self.g.legal_moves(s))

    def test_stalemate_and_draw_rules(self):
        s = state_from("k7/8/1K6/2Q5/8/8/8/8 w - - 0 1")
        s2, info = self.g.play(s, "Qc7")
        self.assertFalse(self.g.legal_moves(s2))
        self.assertIsNone(s2["over"]["winner"])
        self.assertIn("stalemate", info["text"].lower())
        s = state_from("4k3/8/8/8/8/8/4n3/4K3 w - - 0 1")
        s2, _ = self.g.play(s, "Kxe2")
        self.assertIn("too little", s2["over"]["reason"])
        s = state_from("4k3/8/8/8/8/8/R7/4K3 w - - 99 60")
        s2, _ = self.g.play(s, "Ra3")
        self.assertIn("fifty moves", s2["over"]["reason"])

    def test_threefold_repetition(self):
        s, info = self.play("Nf3", "Nf6", "Ng1", "Ng8", "Nf3", "Nf6", "Ng1", "Ng8")
        self.assertIn("third time", s["over"]["reason"])

    def test_refusals_explain(self):
        for move, words in (("e2e5", "can't go to e5; it can go to e3, e4"), ("e3e4", "no piece on e3"),
                            ("e7e5", "isn't yours"), ("Qd4", "isn't a legal move")):
            with self.assertRaises(IllegalMove) as e:
                self.g.play(self.s, move)
            self.assertIn(words, str(e.exception), move)
        s, _ = self.play("e4", "e5", "Qh5", "Nc6", "Qxf7+")
        with self.assertRaises(IllegalMove) as e:
            self.g.play(s, "e8e7")
        self.assertIn("king", str(e.exception))

    def test_text_and_view(self):
        t = self.g.text(self.s, 0)
        self.assertIn(" 1  R N B Q K B N R  1", t)
        self.assertIn("Your legal moves:", t)
        self.assertNotIn("Your legal moves", self.g.text(self.s, 1))
        tb = self.g.text(self.s, 1)
        self.assertIn(" 8  r n b k q b n r  8", tb, "Black sees the board from its own side")
        v = self.g.view(self.s, 0)
        self.assertEqual(len(v["legal"]), 20)
        self.assertEqual(v["kind"], "chess")

    def test_random_games_end(self):
        rnd = random.Random(5)
        for _ in range(8):
            s = self.g.new()
            for _ in range(600):
                lm = self.g.legal_moves(s)
                if not lm:
                    break
                s, _ = self.g.play(s, rnd.choice(lm))
            self.assertTrue(s["over"] or s["ply"] == 600)


if __name__ == "__main__":
    unittest.main()
