# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""Spider solitaire: two decks in ten columns, one, two or four suits, at a table for one."""

import json
import random
import unittest
from collections import Counter

from beach.games import GAMES, IllegalMove
from beach.games.cards import RANKS


def up(*codes):
    return [{"c": c, "up": True} for c in codes]


def down(*codes):
    return [{"c": c, "up": False} for c in codes]


class SpiderTests(unittest.TestCase):
    def setUp(self):
        self.g = GAMES["spider"]

    def state(self, tab, stock=(), done=(), variant="four"):
        """A position set by hand: ten columns (fewer given are filled with a lone card)."""
        tab = [list(c) for c in tab] + [up("5D") for _ in range(10 - len(tab))]
        return {"variant": variant, "seed": 1, "tab": tab, "stock": list(stock), "done": list(done), "ply": 4,
                "played": 4, "over": None}

    def test_the_deal(self):
        for variant, suits in (("one", {"S"}), ("two", {"S", "H"}), ("four", {"S", "H", "D", "C"})):
            s = self.g.new({"seed": 7, "variant": variant})
            self.assertEqual([len(c) for c in s["tab"]], [6, 6, 6, 6, 5, 5, 5, 5, 5, 5])
            self.assertTrue(all(c[-1]["up"] and not any(x["up"] for x in c[:-1]) for c in s["tab"]))
            self.assertEqual(len(s["stock"]), 50)
            everything = [x["c"] for c in s["tab"] for x in c] + s["stock"]
            self.assertEqual({c[-1] for c in everything}, suits)
            self.assertEqual(set(Counter(everything).values()), {104 // (13 * len(suits))}, variant)
        self.assertEqual(self.g.new({"seed": 7})["variant"], "one")       # the gentlest is the default

    def test_face_down_cards_and_the_stock_stay_hidden(self):
        s = self.state([down("XS", "YS") + up("9H")], stock=["ZS"] * 10)  # made-up names, to find them anywhere
        shown = json.dumps(self.g.view(s, 0)) + self.g.text(s, 0)
        self.assertNotIn("XS", shown)
        self.assertNotIn("ZS", shown)
        self.assertEqual(self.g.view(s, 0)["tab"][0], [None, None, "9H"])

    def test_build_down_in_any_suit_but_only_one_suit_moves_together(self):
        s = self.state([up("9S"), up("8H"), up("10C", "9D", "8D"), up("9D")])
        legal = self.g.legal_moves(s)
        self.assertIn("2>1", legal)                                          # a red 8 on a black 9: any suit builds
        s2, info = self.g.play(s, "2>1")
        self.assertEqual([x["c"] for x in s2["tab"][0]], ["9S", "8H"])
        # column 3: 9D 8D is a one-suit run and moves together; the 10C above it doesn't join it
        s3, _ = self.g.play(s, "3>4")
        self.assertEqual([x["c"] for x in s3["tab"][2]], ["10C", "9D"])     # only 8D fits on the 9D
        with self.assertRaises(IllegalMove) as e:
            self.g.play(s, "3>4 3")
        self.assertIn("only the last 2", e.exception.reason)
        s4 = self.state([up("9S", "8H")])
        self.assertEqual(self.g.legal_moves(s4).count("1>2"), 0)             # 8H on 9S is built, but not one suit

    def test_a_card_underneath_turns_up(self):
        s = self.state([down("4C") + up("7H"), up("8S")])
        s2, _ = self.g.play(s, "1>2")
        self.assertEqual(s2["tab"][0], [{"c": "4C", "up": True}])

    def test_empty_columns_take_anything_and_a_count_picks_how_many(self):
        s = self.state([[], down("4C") + up("KS", "QS", "JS")])
        self.assertIn("2>1", self.g.legal_moves(s))
        s2, _ = self.g.play(s, "2>1 2")
        self.assertEqual([x["c"] for x in s2["tab"][0]], ["QS", "JS"])
        self.assertEqual([x["c"] for x in s2["tab"][1]], ["4C", "KS"])
        s3, _ = self.g.play(s, "column 2 to column 1")
        self.assertEqual(len(s3["tab"][0]), 3)
        whole = self.state([[], up("KS", "QS", "JS")])                     # a whole column into an empty one gains nothing
        self.assertNotIn("2>1", self.g.legal_moves(whole))

    def test_dealing_needs_every_column_filled(self):
        s = self.state([[], up("2S")], stock=["AS"] * 10)
        self.assertNotIn("deal", self.g.legal_moves(s))
        with self.assertRaises(IllegalMove) as e:
            self.g.play(s, "deal")
        self.assertIn("empty column", e.exception.reason)
        s = self.state([up("3S"), up("2S")], stock=[c + "H" for c in "A23456789"] + ["10H"])
        s2, info = self.g.play(s, "draw")
        self.assertEqual([len(c) for c in s2["tab"]], [2] * 10)
        self.assertTrue(all(c[-1]["up"] for c in s2["tab"]))
        self.assertIn("0 deals left", info["text"])

    def test_a_full_run_leaves_the_board_and_eight_win(self):
        run = [r + "S" for r in reversed(RANKS)]                             # K down to A, one suit
        s = self.state([down("4C") + up(*run[:-1]), up("AS")], done=["S"] * 7)
        s2, info = self.g.play(s, "2>1")
        self.assertEqual(s2["tab"][0], [{"c": "4C", "up": True}])           # gone, and the card beneath turned up
        self.assertEqual(s2["done"], ["S"] * 8)
        self.assertEqual(s2["over"]["winner"], 0)
        self.assertIn("All eight runs are complete", info["text"])
        mixed = self.state([up(*run[:-1]), up("AH")], done=[])
        s3, _ = self.g.play(mixed, "2>1")
        self.assertEqual(len(s3["tab"][0]), 13)                              # K..2 spades + A hearts: not a run

    def test_no_moves_left_ends_the_game(self):
        tab = [up("AS") for _ in range(9)] + [up("4C", "AD")]                # nothing goes on an ace; no stock
        s = self.state(tab)
        with self.assertRaises(IllegalMove):
            self.g.play(s, "10>1")
        self.assertEqual(self.g.legal_moves(s), [])

    def test_variant_before_the_first_move_only_and_every_move_counts(self):
        s = self.g.new({"seed": 3})
        s2, info = self.g.play(s, "variant two suits")
        self.assertEqual((s2["variant"], s2["ply"]), ("two", 1))
        move = next(m for m in self.g.legal_moves(s2) if not m.startswith("variant"))
        s3, _ = self.g.play(s2, move)
        self.assertEqual(s3["ply"], 2)
        with self.assertRaises(IllegalMove) as e:
            self.g.play(s3, "variant four")
        self.assertIn("before the first move", e.exception.reason)

    def test_bad_moves_say_so(self):
        s = self.g.new({"seed": 5})
        for bad, words in (("3>3", "two different columns"), ("99>1", "isn't a move here"), ("jump", "isn't a move here"),
                           ("2>5 40", "move together")):
            with self.assertRaises(IllegalMove, msg=bad) as e:
                self.g.play(s, bad)
            self.assertIn(words, e.exception.reason, bad)

    def test_random_games_stay_legal_keep_104_cards_and_end(self):
        for variant in ("one", "two", "four"):
            for seed in range(6):
                s = self.g.new({"seed": seed, "variant": variant})
                rng = random.Random(seed)
                n = 0
                while self.g.to_move(s) is not None:
                    legal = [m for m in self.g.legal_moves(s) if not m.startswith("variant")]
                    builds = [m for m in legal if m != "deal"]
                    s, _ = self.g.play(s, rng.choice(builds) if builds and rng.random() < 0.9 else
                                       ("deal" if "deal" in legal else rng.choice(legal)))
                    n += 1
                    self.assertLessEqual(n, 2000)
                total = sum(len(c) for c in s["tab"]) + len(s["stock"]) + 13 * len(s["done"])
                self.assertEqual(total, 104, (variant, seed))
                self.assertIsNotNone(self.g.outcome(s))

    def test_the_card_and_text(self):
        self.assertLess(len(self.g.card(9)), 1000)
        s = self.g.new({"seed": 2})
        t = self.g.text(s, 0)
        self.assertIn("Runs complete: 0 of 8", t)
        self.assertIn("5 deals left", t)
        self.assertEqual(self.g.view(s, 0)["out"], [])


if __name__ == "__main__":
    unittest.main()
