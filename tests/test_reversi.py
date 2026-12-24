# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
import copy
import json
import random
import unittest

from beach.games import IllegalMove
from beach.games.reversi import Reversi, sq


def board(black=(), white=()):
    b = ["."] * 64
    for s in black:
        b[sq(s)] = "B"
    for s in white:
        b[sq(s)] = "W"
    return "".join(b)


class ReversiTest(unittest.TestCase):
    def setUp(self):
        self.g = Reversi()
        self.s = self.g.new()

    def with_board(self, b, turn=0):
        s = self.g.new()
        s["board"], s["turn"] = b, turn
        return s

    def test_start_and_first_moves(self):
        b = self.s["board"]
        self.assertEqual(len(b), 64)
        self.assertEqual((b[sq("d5")], b[sq("e4")], b[sq("d4")], b[sq("e5")]), ("B", "B", "W", "W"))
        self.assertEqual(b.count("."), 60)
        self.assertEqual(self.g.to_move(self.s), 0)
        self.assertEqual(self.g.legal_moves(self.s), ["d3", "c4", "f5", "e6"])
        self.assertEqual(self.g.seat_names, ("Black", "White"))
        self.assertFalse(self.g.draws)
        json.dumps(self.s)

    def test_a_first_move_flips_and_hands_over(self):
        s, info = self.g.play(self.s, "d3")
        self.assertEqual(s["board"][sq("d3")], "B")
        self.assertEqual(s["board"][sq("d4")], "B")
        self.assertEqual(s["flipped"], ["d4"])
        self.assertEqual(s["last"], "d3")
        self.assertEqual(s["turn"], 1)
        self.assertEqual(s["ply"], 1)
        self.assertIn("Black plays d3 and flips 1 disc (d4)", info["text"])
        self.assertEqual(self.g.legal_moves(s), ["c3", "e3", "c5"])

    def test_flips_in_several_directions_at_once(self):
        # d4 closes three lines (up, right, diagonal); the line to the left (c4, then empty b4) stays as it is
        b = board(black=["d6", "f4", "f6", "a8"], white=["d5", "e4", "e5", "c4", "h1"])
        s, info = self.g.play(self.with_board(b), "d4")
        self.assertEqual(s["flipped"], ["e4", "d5", "e5"])
        for x in ("d4", "d5", "e4", "e5"):
            self.assertEqual(s["board"][sq(x)], "B", x)
        self.assertEqual(s["board"][sq("c4")], "W")
        self.assertIn("flips 3 discs", info["text"])

    def test_squares_that_flip_nothing_are_refused_with_the_reason(self):
        with self.assertRaises(IllegalMove) as e:
            self.g.play(self.s, "a1")
        self.assertIn("a1 flips nothing", e.exception.reason)
        self.assertIn("d3, c4, f5, e6", e.exception.reason)
        with self.assertRaises(IllegalMove) as e:
            self.g.play(self.s, "d4")
        self.assertIn("already has a White disc", e.exception.reason)
        with self.assertRaises(IllegalMove) as e:
            self.g.play(self.s, "i3")
        self.assertIn("off the board", e.exception.reason)
        with self.assertRaises(IllegalMove) as e:
            self.g.play(self.s, "a9")
        self.assertIn("off the board", e.exception.reason)

    def test_automatic_pass_when_one_side_has_no_move(self):
        # after c1, White's lone h7 disc can't close any line, but Black can still play h6
        b = board(black=["a1", "h8"], white=["b1", "h7"])
        s = self.with_board(b)
        self.assertEqual(self.g.legal_moves(s), ["c1", "h6"])
        s, info = self.g.play(s, "c1")
        self.assertEqual(s["turn"], 0, "White passes, so Black moves again")
        self.assertEqual(s["passed"], 1)
        self.assertIn("White has no move, so White passes: Black plays again", info["text"])
        self.assertIn("White had no move and passed.", self.g.text(s, 0))
        s, info = self.g.play(s, "h6")
        self.assertTrue(s["over"])
        self.assertEqual(s["over"]["winner"], 0)
        self.assertIn("neither player can move", s["over"]["reason"])
        self.assertIn("6 discs to 0", s["over"]["reason"])
        self.assertIsNone(self.g.to_move(s))
        self.assertEqual(self.g.legal_moves(s), [])
        with self.assertRaises(IllegalMove):
            self.g.play(s, "a2")

    def test_pass_only_when_there_is_truly_no_move(self):
        with self.assertRaises(IllegalMove) as e:
            self.g.play(self.s, "pass")
        self.assertIn("can't pass", e.exception.reason)
        # a hand-built position where the player to move is stuck: pass is the only move, and it hands over
        b = board(black=["a1", "c3"], white=["b1", "h8"])
        s = self.with_board(b, turn=1)
        self.assertEqual(self.g.legal_moves(s), ["pass"])
        s2, info = self.g.play(s, "pass")
        self.assertEqual(s2["turn"], 0)
        self.assertIn("White has no move and passes", info["text"])
        self.assertIsNone(s2["last"])

    def test_a_tie_is_a_draw(self):
        b = board(black=["a1"], white=["b1", "h8", "h7", "h6"])
        s, info = self.g.play(self.with_board(b), "c1")
        self.assertTrue(s["over"])
        self.assertIsNone(s["over"]["winner"])
        self.assertIn("3 each: a draw", s["over"]["reason"])
        self.assertIn("draw", info["text"])

    def test_a_full_board_ends_and_counts(self):
        b = list("W" * 64)
        b[sq("h8")], b[sq("f8")] = ".", "B"
        s, info = self.g.play(self.with_board("".join(b)), "h8")
        self.assertEqual(s["flipped"], ["g8"])
        self.assertEqual(s["over"]["winner"], 1)
        self.assertIn("the board is full", s["over"]["reason"])
        self.assertIn("61 discs to 3", s["over"]["reason"])
        self.assertEqual(self.g.view(s, 0)["counts"], [3, 61])

    def test_natural_phrasings(self):
        for m in ("d3", "D3", "d 3", "d-3", "play d3", "Play D3.", "place at d3", "put a disc on d3", "I play d3",
                  "move to d3", "place my disc at square d3", "3d"):
            s, _ = self.g.play(self.s, m)
            self.assertEqual(s["last"], "d3", m)
        for m in ("", "the middle", "flip", "d"):
            with self.assertRaises(IllegalMove) as e:
                self.g.play(self.s, m)
            self.assertIn('like "d3"', e.exception.reason, m)
            self.assertIn("your moves: d3, c4, f5, e6", e.exception.reason, m)

    def test_resign(self):
        self.s["names"] = ["Kelp", "Sandy"]
        s, out = self.g.resign(self.s, 0)
        self.assertEqual(out["winner"], 1)
        self.assertIn("Kelp resigned", out["reason"])
        self.assertIsNone(self.s["over"])

    def test_text_and_view(self):
        self.s["names"] = ["Kelp", "Sandy"]
        t = self.g.text(self.s, 0)
        self.assertIn("   a b c d e f g h", t)
        self.assertIn("5  . . . B W * . .  5", t)
        self.assertIn("Discs: Kelp (Black) 2, Sandy (White) 2.", t)
        self.assertIn("You are Black.", t)
        self.assertIn("Kelp (Black) to move.", t)
        self.assertIn("Your moves: d3 (flips 1), c4 (flips 1), f5 (flips 1), e6 (flips 1)", t)
        t1 = self.g.text(self.s, 1)
        self.assertNotIn("Your moves", t1)
        self.assertNotIn("*", t1)
        self.assertNotIn("Your moves", self.g.text(self.s, None))
        v = self.g.view(self.s, 0)
        self.assertEqual(v["kind"], "reversi")
        self.assertEqual(v["board"], self.s["board"])
        self.assertEqual(v["legal"], ["d3", "c4", "f5", "e6"])
        self.assertEqual(v["explain"][0], "d3 (flips 1)")
        self.assertEqual(v["counts"], [2, 2])
        self.assertEqual((v["turn"], v["ply"], v["last"], v["flipped"], v["out"], v["result"]), (0, 0, None, [], [], None))
        for seat in (1, None):
            self.assertEqual(self.g.view(self.s, seat)["legal"], [])
            self.assertEqual(self.g.view(self.s, seat)["explain"], [])
        s, _ = self.g.play(self.s, "f5")
        v = self.g.view(s, 1)
        self.assertEqual((v["last"], v["flipped"]), ("f5", ["e5"]))
        self.assertEqual(v["legal"], self.g.legal_moves(s))
        self.assertIn("Last move: Kelp played f5, flipping e5.", self.g.text(s, 1))
        json.dumps(v)

    def test_card(self):
        c = self.g.card(7)
        self.assertIn('POST /tables/7/move {"move": "d3"}', c)
        self.assertIn("POST /tables/7/resign", c)
        self.assertIn("leaving never forfeits", c)

    def test_play_never_changes_its_input(self):
        before = copy.deepcopy(self.s)
        self.g.play(self.s, "d3")
        self.assertEqual(self.s, before)
        b = board(black=["a1", "h8"], white=["b1", "h7"])
        s = self.with_board(b)
        before = copy.deepcopy(s)
        self.g.play(s, "c1")
        self.assertEqual(s, before)

    def test_random_games_stay_legal_and_end(self):
        rnd = random.Random(11)
        for _ in range(200):
            s = self.g.new()
            for _ in range(80):
                moves = self.g.legal_moves(s)
                if not moves:
                    break
                self.assertNotEqual(moves, ["pass"], "a real game always passes on its own")
                discs = 64 - s["board"].count(".")
                before = copy.deepcopy(s)
                mv = rnd.choice(moves)
                s2, info = self.g.play(s, mv)
                self.assertEqual(s, before)
                self.assertEqual(info["move"], mv)
                self.assertEqual(64 - s2["board"].count("."), discs + 1)
                self.assertEqual(sum(self.g.view(s2, None)["counts"]), discs + 1)
                self.assertEqual(s2["ply"], s["ply"] + 1)
                s = s2
            self.assertTrue(s["over"])
            a, c = s["board"].count("B"), s["board"].count("W")
            self.assertEqual(s["over"]["winner"], None if a == c else (0 if a > c else 1))


if __name__ == "__main__":
    unittest.main()
