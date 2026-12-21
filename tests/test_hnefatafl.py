# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""Hnefatafl, 11x11: the start, rook moves, custodial captures (corners and the empty throne help), the King's
capture and escape, and the clear refusals."""

from __future__ import annotations

import json
import random
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from beach.agent import table_bundle  # noqa: E402
from beach.games import GAMES, IllegalMove  # noqa: E402
from beach.games.hnefatafl import N, at  # noqa: E402
from test_cards import CardTableCase  # noqa: E402


def board(**pieces) -> str:
    """An empty board with pieces placed by square: a=["d4"], d=[...], k="f6"."""
    b = ["."] * (N * N)
    for name in pieces.get("a", []):
        b[at(name)] = "a"
    for name in pieces.get("d", []):
        b[at(name)] = "d"
    if pieces.get("k"):
        b[at(pieces["k"])] = "k"
    return "".join(b)


class TaflRules(unittest.TestCase):
    def setUp(self):
        self.g = GAMES["hnefatafl"]
        self.s = self.g.new({})

    def position(self, turn=0, **pieces):
        self.s["board"] = board(**pieces)
        self.s["turn"] = turn

    def test_the_start(self):
        b = self.s["board"]
        self.assertEqual((b.count("a"), b.count("d"), b.count("k")), (24, 12, 1))
        self.assertEqual(b[at("f6")], "k")
        self.assertEqual(self.g.to_move(self.s), 0)                       # Attackers first

    def test_naming_a_move(self):
        for said in ("d1-d2", "D1-D2", "d1 d2", "d1 to d2", "move d1-d2", "d1-d2."):
            _, info = self.g.play(self.s, said)
            self.assertEqual(info["move"], "d1-d2", said)

    def test_refusals(self):
        for bad, words in (("f6-f9", "one of the Defenders' pieces"), ("d1-c2", "isn't a straight line"),
                           ("e1-e5", "blocked"), ("d1-d12", "isn't on the board"), ("onward", "two squares")):
            with self.assertRaises(IllegalMove) as e:
                self.g.play(self.s, bad)
            self.assertIn(words, e.exception.reason, bad)

    def test_only_the_king_stops_on_the_throne_and_corners(self):
        self.position(a=["b1"], d=["f2"], k="c6")
        with self.assertRaises(IllegalMove) as e:
            self.g.play(self.s, "b1-a1")
        self.assertIn("only the King", e.exception.reason)
        self.position(turn=1, a=["b1"], d=["f2"], k="c6")
        self.assertNotIn("f2-f6", self.g.legal_moves(self.s))               # a defender can't stop on the throne
        self.assertIn("f2-f8", self.g.legal_moves(self.s))                  # but may pass over the empty throne

    def test_a_sandwich_captures_and_moving_in_between_is_safe(self):
        self.position(a=["c3", "e5"], d=["d3"], k="h8")
        _, info = self.g.play(self.s, "e5-e3")
        self.assertIn("capturing d3", info["text"])
        self.position(turn=1, a=["c3", "e3"], d=["d5"], k="h8")
        s, info = self.g.play(self.s, "d5-d3")                              # moves between two attackers: safe
        self.assertEqual(s["board"][at("d3")], "d")

    def test_corners_and_the_empty_throne_help_capture(self):
        self.position(a=["c5"], d=["b1"], k="h8")
        _, info = self.g.play(self.s, "c5-c1")                               # b1 between c1 and the corner a1
        self.assertIn("capturing b1", info["text"])
        self.position(turn=1, a=["f5"], d=["f3"], k="h8")                    # the empty throne at f6 is hostile
        _, info = self.g.play(self.s, "f3-f4")
        self.assertIn("capturing f5", info["text"])

    def test_the_king_helps_capture(self):
        self.position(turn=1, a=["e8"], d=["d7"], k="e9")                    # e8 between e7 and the King on e9
        _, info = self.g.play(self.s, "d7-e7")
        self.assertIn("capturing e8", info["text"])

    def test_the_king_is_taken_only_on_four_sides(self):
        self.position(a=["c3", "e3", "d4", "d1"], k="d3", d=["j9"])
        s, info = self.g.play(self.s, "d1-d2")
        self.assertEqual(self.g.outcome(s)["winner"], 0)
        self.assertIn("surrounded", info["text"])
        self.position(a=["c3", "e3", "d1"], k="d3", d=["j9"])                 # three sides: no
        s, _ = self.g.play(self.s, "d1-d2")
        self.assertIsNone(self.g.outcome(s))
        self.position(a=["e1", "c1", "a2"], k="d1", d=["j9"])                 # on the edge: never
        s, _ = self.g.play(self.s, "a2-d2")
        self.assertIsNone(self.g.outcome(s))

    def test_the_king_stepping_off_the_throne_is_not_captured_by_his_own_move(self):
        # Three attackers round f7 and the throne he just left behind him: only an Attackers' move can capture.
        self.position(turn=1, a=["e7", "g7", "f8"], k="f6", d=["j9"])
        s, _ = self.g.play(self.s, "f6-f7")
        self.assertIsNone(self.g.outcome(s))
        self.assertEqual(s["board"].count("k"), 1)

    def test_the_king_escapes_to_a_corner(self):
        self.position(turn=1, a=["e5"], k="a6", d=["j9"])
        self.assertIn("can reach a corner now", self.g.text(self.s, 1))
        self.assertIn("block his way", self.g.text(dict(self.s, turn=0), 0))
        s, info = self.g.play(self.s, "a6-a11")
        self.assertEqual(self.g.outcome(s)["winner"], 1)
        self.assertIn("the Defenders win", info["text"])

    def test_no_move_left_loses(self):
        # The last Attacker on a2: a1 is a corner (only the King stops there), a3 is a Defender, and c2-b2 shuts it
        # in without capturing it (a2 has no square beyond it on that row). With no move left, the Attackers lose.
        self.position(turn=1, a=["a2"], d=["a3", "c2"], k="h8")
        s, info = self.g.play(self.s, "c2-b2")
        self.assertEqual(s["board"][at("a2")], "a")
        self.assertEqual(self.g.outcome(s)["winner"], 1)
        self.assertIn("no move left", info["text"])

    def test_random_games_stay_legal_and_end(self):
        for seed in range(3):
            s = self.g.new({})
            rng = random.Random(seed)
            for _ in range(400):
                if self.g.to_move(s) is None:
                    break
                s, _ = self.g.play(s, rng.choice(self.g.legal_moves(s)))
                self.assertEqual(s["board"].count("k"), 1)
            self.assertIsNotNone(self.g.outcome(s))

    def test_card(self):
        self.assertLess(len(self.g.card(7)), 1400)


class TaflAtTheTable(CardTableCase):
    def test_a_real_table(self):
        tid = self.table("hnefatafl", players=("Sandy", "Pebble"))
        self.bw.move(self.p["Sandy"].id, tid, "d1-d2")
        bundle = json.dumps(table_bundle(self.beach, self.p["Pebble"].id, tid, consume_notes=False))
        self.assertIn("You are the Defenders", bundle)
        v = self.bw.view(self.p["Pebble"].id, tid)
        self.assertEqual((v["position"]["kind"], v["your_turn"]), ("hnefatafl", True))
        self.assertIn("The Attackers move d1-d2", json.dumps(self.bw.history(tid)))


if __name__ == "__main__":
    unittest.main()
