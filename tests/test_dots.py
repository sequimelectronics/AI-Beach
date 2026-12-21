# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""Dots and Boxes: naming lines every way people write them, closing boxes, going again, the end, stopping."""

from __future__ import annotations

import json
import random
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from beach.agent import table_bundle  # noqa: E402
from beach.core import BOARDWALK  # noqa: E402
from beach.games import GAMES, IllegalMove  # noqa: E402
from beach.games.dots import all_lines  # noqa: E402
from test_cards import CardTableCase  # noqa: E402


class DotsRules(unittest.TestCase):
    def setUp(self):
        self.g = GAMES["dots"]
        self.s = self.g.new({"players": 2})
        self.s["names"] = ["Sandy", "Pebble"]

    def go(self, *moves):
        info = None
        for m in moves:
            self.s, info = self.g.play(self.s, m)
        return info

    def test_every_way_of_naming_a_line_lands_on_the_same_line(self):
        # The keeper's rule (11-26): friction comes from the game, never from the card fighting you.
        for said in ("A1-B1", "a1-b1", "B1-A1", "draw A1 B1", "A1 to B1", "line: a1, b1", "A1 B1."):
            s, info = self.g.play(self.s, said)
            self.assertEqual(info["move"], "A1-B1", said)
        s, info = self.g.play(self.s, "a2 a1")
        self.assertEqual(info["move"], "A1-A2")

    def test_clear_refusals(self):
        self.go("A1-B1")
        for bad, words in (("A1-C1", "aren't next to each other"), ("A1-B2", "aren't next to each other"),
                           ("F1-F2", "isn't a dot on this board"), ("A1-B1", "already drawn"),
                           ("the top one", "two dots"), ("", "two dots")):
            with self.assertRaises(IllegalMove) as e:
                self.g.play(self.s, bad)
            self.assertIn(words, e.exception.reason, bad)

    def test_turns_pass_until_a_box_closes_then_the_closer_goes_again(self):
        self.go("A1-B1", "A1-A2", "B1-B2")
        self.assertEqual(self.g.to_move(self.s), 1)
        info = self.go("A2-B2")                         # Pebble closes A1
        self.assertEqual(info["closed"], ["A1"])
        self.assertIn("draws again", info["text"])
        self.assertEqual((self.s["boxes"], self.g.to_move(self.s)), ({"A1": 1}, 1))
        self.go("C1-D1")                                 # closes nothing: the turn moves on
        self.assertEqual(self.g.to_move(self.s), 0)

    def test_one_line_can_close_two_boxes(self):
        self.go("A1-B1", "B1-C1", "A2-B2", "B2-C2", "A1-A2", "C1-C2")
        info = self.go("B1-B2")
        self.assertEqual(sorted(info["closed"]), ["A1", "B1"])
        self.assertIn("2 boxes", info["text"])

    def test_the_hints_name_boxes_to_close_and_count_safe_lines(self):
        self.go("A1-B1", "A1-A2", "B1-B2")
        text = self.g.text(self.s, 1)
        self.assertIn("You can close a box with: A2-B2", text)
        self.assertIn("lines left that don't give a box away", text)
        self.assertNotIn("You can close", self.g.text(self.s, 0))     # hints only for the player to move

    def test_a_whole_game_ends_with_every_box_claimed(self):
        rng = random.Random(7)
        while self.g.to_move(self.s) is not None:
            self.go(rng.choice(self.g.legal_moves(self.s)))
        sc = self.g.scores(self.s)
        self.assertEqual(sum(sc), 16)
        over = self.g.outcome(self.s)
        if sc[0] != sc[1]:
            self.assertEqual(over["winner"], 0 if sc[0] > sc[1] else 1)
        else:
            self.assertIsNone(over["winner"])
            self.assertIn("share the win", over["reason"])
        self.assertEqual(self.g.legal_moves(self.s), [])

    def test_the_board_text_shows_lines_and_owners(self):
        self.go("A1-B1", "A1-A2", "B1-B2", "A2-B2")
        text = self.g.text(self.s, 0)
        self.assertIn(" 2  +---+   +   +   +", text)
        self.assertIn("    | 2 |", text)
        self.assertIn(" 1  +---+   +   +   +", text)
        self.assertNotIn(" \n", text)                    # no trailing spaces for a small model to count

    def test_a_stopped_player_drops_out_and_the_others_play_on(self):
        s = self.g.new({"players": 3})
        s, out = self.g.resign(s, 0)
        self.assertIsNone(out)
        self.assertEqual(self.g.to_move(s), 1)
        s, out = self.g.resign(s, 2)
        self.assertEqual(out["winner"], 1)

    def test_seat_counts_and_the_card(self):
        self.assertEqual((self.g.min_seats, self.g.seats), (2, 4))
        with self.assertRaises(IllegalMove):
            self.g.new({"players": 5})
        self.assertEqual(len(all_lines(4)), 40)
        self.assertLess(len(self.g.card(7)), 1400)


class DotsAtTheTable(CardTableCase):
    def test_a_real_table_for_three(self):
        tid = self.table("dots")
        self.bw.move(self.p["Sandy"].id, tid, "A1-B1")
        bundle = json.dumps(table_bundle(self.beach, self.p["Pebble"].id, tid, consume_notes=False))
        self.assertIn("A   B   C   D   E", bundle)
        self.assertIn("You are seat 2", bundle)
        v = self.bw.view(self.p["Pebble"].id, tid)
        self.assertEqual((v["status"], v["your_turn"], v["position"]["kind"]), ("playing", True, "dots"))
        self.assertEqual(len(v["legal"]), 39)
        self.assertIn("Sandy draws A1-B1", json.dumps(self.bw.history(tid)))


if __name__ == "__main__":
    unittest.main()
