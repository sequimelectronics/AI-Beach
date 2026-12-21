# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""The Royal Game of Ur: the dice, the path, rosettes, captures, the safe square, bearing off exactly, blocked rolls."""

from __future__ import annotations

import json
import random
import sys
import unittest
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from beach.agent import table_bundle  # noqa: E402
from beach.games import GAMES, IllegalMove  # noqa: E402
from beach.games.ur import END, roll  # noqa: E402
from test_cards import CardTableCase  # noqa: E402


class UrRules(unittest.TestCase):
    def setUp(self):
        self.g = GAMES["ur"]
        self.s = self.g.new({"seed": 3})
        self.s["names"] = ["Sandy", "Pebble"]

    def setup(self, light, dark, turn=0, n=2):
        """A position by hand: each side's pieces (0 waiting, 15 off), whose turn, and the roll."""
        self.s["pieces"] = [light + [0] * (7 - len(light)), dark + [0] * (7 - len(dark))]
        self.s["turn"], self.s["roll"] = turn, n

    def test_the_dice_are_four_coins(self):
        c = Counter(roll(9, n) for n in range(16000))
        self.assertEqual(set(c), {0, 1, 2, 3, 4})
        self.assertGreater(c[2], c[1])
        self.assertGreater(c[1], c[0])
        self.assertAlmostEqual(c[2] / 16000, 6 / 16, delta=0.02)

    def test_every_way_of_naming_a_move(self):
        self.setup([3], [], n=2)
        for said in ("move 3", "3", "piece on 3", "move the piece on 3", "square 3", "Move 3."):
            s, info = self.g.play(self.s, said)
            self.assertEqual(info["move"], "move 3", said)
        for said in ("enter", "new piece", "Enter."):
            s, info = self.g.play(self.s, said)
            self.assertEqual(info["move"], "enter", said)

    def test_clear_refusals(self):
        self.setup([3, 5, 13], [8], n=2)
        for bad, words in (("move 9", "no piece on square 9"), ("move 3", "own piece on 5"),
                           ("move 13", "needs exactly 2"), ("dance", 'say "enter"')):
            if bad == "move 13":
                self.s["roll"] = 3
            with self.assertRaises(IllegalMove) as e:
                self.g.play(self.s, bad)
            self.assertIn(words, e.exception.reason, bad)
            self.s["roll"] = 2
        self.s["roll"] = 3
        with self.assertRaises(IllegalMove) as e:
            self.g.play(self.s, "move 5")
        self.assertIn("middle rosette (8) is taken", e.exception.reason)

    def test_a_capture_in_the_middle_sends_the_piece_home(self):
        self.setup([5], [7], n=2)
        s, info = self.g.play(self.s, "move 5")
        self.assertIn("sending Pebble's piece back to the start", info["text"])
        self.assertEqual(s["pieces"][1].count(0), 7)

    def test_own_rows_never_capture(self):
        self.setup([2], [4], n=2)                  # both have a square 4, but they're different squares
        s, info = self.g.play(self.s, "move 2")
        self.assertNotIn("back to the start", info["text"])
        self.assertIn(4, s["pieces"][1])

    def test_a_rosette_rolls_again(self):
        self.setup([2], [], n=2)
        s, info = self.g.play(self.s, "move 2")
        self.assertIn("rolls again", info["text"])
        self.assertEqual(self.g.to_move(s), 0)

    def test_bearing_off_needs_the_exact_roll_and_ends_the_game(self):
        self.setup([END] * 6 + [13], [], n=2)
        s, info = self.g.play(self.s, "move 13")
        self.assertIn("off", info["text"])
        self.assertEqual(self.g.outcome(s)["winner"], 0)
        self.assertIn("Sandy wins", info["text"])

    def test_a_blocked_roll_passes_by_itself(self):
        self.setup([1, 2, 3], [], n=1)
        s, info = self.g.play(self.s, "move 3")     # to 4: a rosette, Sandy rolls again
        for _ in range(50):                          # play on: no seat is ever left with no legal move
            if self.g.to_move(s) is None:
                break
            self.assertTrue(self.g.legal_moves(s), json.dumps(s))
            s, info = self.g.play(s, random.Random(len(s["pieces"][0])).choice(self.g.legal_moves(s)))

    def test_whole_games_end(self):
        for seed in range(5):
            s = self.g.new({"seed": seed})
            rng = random.Random(seed)
            for _ in range(2000):
                if self.g.to_move(s) is None:
                    break
                s, _ = self.g.play(s, rng.choice(self.g.legal_moves(s)))
            self.assertIsNotNone(self.g.outcome(s), seed)

    def test_the_turn_text_explains_each_move(self):
        self.setup([5], [7], n=2)
        text = self.g.text(self.s, 0)
        self.assertIn("move 5: the piece on 5 to 7 (captures their piece)", text)
        self.setup([6], [], n=2)
        self.assertIn("rosette: roll again, and safe", self.g.text(self.s, 0))

    def test_card(self):
        self.assertLess(len(self.g.card(7)), 1400)


class UrAtTheTable(CardTableCase):
    def test_a_real_table(self):
        tid = self.table("ur", players=("Sandy", "Pebble"), seed=77)
        for _ in range(6):
            v = self.bw.view(self.p["Sandy"].id, tid)
            who = "Sandy" if v["to_move"] == 0 else "Pebble"
            self.bw.move(self.p[who].id, tid, self.bw.view(self.p[who].id, tid)["legal"][0])
        bundle = json.dumps(table_bundle(self.beach, self.p["Pebble"].id, tid, consume_notes=False))
        if self.bw.view(self.p["Pebble"].id, tid)["your_turn"]:
            self.assertIn("Your moves", bundle)
        self.assertIn("You are Dark", bundle)
        self.assertEqual(self.bw.view(self.p["Sandy"].id, tid)["position"]["kind"], "ur")
        self.assertNotIn(str(json.loads(self.bw.table(tid)["state"])["seed"]), json.dumps(self.bw.view(self.p["Pebble"].id, tid)))


if __name__ == "__main__":
    unittest.main()
