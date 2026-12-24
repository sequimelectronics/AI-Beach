# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
import json
import random
import unittest

from beach.games import IllegalMove, registry
from beach.games.backgammon import Backgammon


def position(white=None, black=None, wbar=0, bbar=0, woff=0, boff=0, turn=0, dice=(3, 1)):
    """A state with White's checkers on White's own points and Black's on Black's own points."""
    g = Backgammon()
    s = g.new({"seed": 1})
    pts = [0] * 25
    for p, n in (white or {}).items():
        pts[p] += n
    for p, n in (black or {}).items():
        pts[25 - p] -= n
    s.update({"pts": pts, "bar": [wbar, bbar], "off": [woff, boff], "turn": turn, "dice": list(dice)})
    return s


class BackgammonTest(unittest.TestCase):
    def setUp(self):
        self.g = Backgammon()

    def test_start(self):
        self.assertIn("backgammon", registry())
        s = self.g.new({"seed": 5})
        me, them = self.g._view(s, 0)
        self.assertEqual({p: me[p] for p in range(1, 25) if me[p]}, {24: 2, 13: 5, 8: 3, 6: 5})
        self.assertEqual({p: them[p] for p in range(1, 25) if them[p]}, {1: 2, 12: 5, 17: 3, 19: 5})
        self.assertEqual(len(s["dice"]), 2)
        self.assertNotEqual(*s["dice"], "the opening roll is never a double")
        self.assertEqual(self.g.pip(s, 0), 167)

    def test_numbering_is_each_players_own(self):
        s = position(white={13: 1}, black={13: 1}, turn=1, dice=(6, 2))
        s2, _ = self.g.play(s, "13/7")           # Black's 13 is White's 12
        self.assertEqual(s2["pts"][25 - 7], -1)
        self.assertEqual(s2["pts"][13], 1)

    def test_hit_and_enter_from_the_bar_first(self):
        s = position(white={8: 2, 6: 2}, black={20: 1, 13: 2}, dice=(3, 1))   # Black's 20 is White's 5
        s2, info = self.g.play(s, "8/5")
        self.assertEqual(s2["bar"], [0, 1])
        self.assertIn("8/5*", info["text"])
        self.assertIn("a hit", info["text"])
        s3, _ = self.g.play(s2, "6/5")
        self.assertEqual(s3["turn"], 1)
        s3["dice"] = [4, 2]
        with self.assertRaises(IllegalMove) as e:
            self.g.play(s3, "13/9")
        self.assertIn("bar", str(e.exception))
        self.assertIn("bar/21", self.g.legal_moves(s3))
        self.assertEqual(sorted(self.g.legal_moves(s3)), ["bar/21", "bar/23"], "enters on Black's own 24-19")

    def test_blocked_points_and_direction(self):
        s = position(white={13: 1, 8: 1}, black={18: 2}, dice=(6, 1))          # Black's 18 = White's 7
        self.assertNotIn("13/7", self.g.legal_moves(s))
        with self.assertRaises(IllegalMove) as e:
            self.g.play(s, "13/7")
        self.assertIn("held by two", str(e.exception))
        with self.assertRaises(IllegalMove) as e:
            self.g.play(s, "8/14")
        self.assertIn("toward your 1", str(e.exception))

    def test_must_use_both_dice_when_possible(self):
        # White: one checker on 10. With 6-5: 10/4 then 4/... can't move 5 from 4; 10/5 then 5/... 6 can't.
        # Black holds 4 and 5? Build: only one order lets both dice play.
        s = position(white={10: 1, 1: 14}, black={20: 2}, dice=(6, 2))        # Black's 20 = White's 5
        # 10/4 (6) then 4/2 (2): both. 10/8 (2) then 8/2 (6): both too. Both fine here.
        self.assertEqual(sorted(self.g.legal_moves(s)), ["10/4", "10/8"], "the 1s can't bear off: 10 isn't home")
        s = position(white={9: 1}, black={22: 2, 18: 2}, dice=(6, 4))         # Black holds White's 3 and 7
        # 9/3 is blocked, so the 6 must wait: 9/5 (4) then 5/off? not all home... the 6 from 5 is off only when home.
        moves = self.g.legal_moves(s)
        self.assertEqual(moves, ["9/5"])

    def test_the_larger_die_when_only_one_fits(self):
        # One checker on 8; Black holds White's 2 and 1 and 4... With 5-3: 8/3 (5) then 3/? 3 blocked to 0? not home.
        s = position(white={8: 1, 24: 1}, black={6: 2, 4: 2}, dice=(5, 3))      # Black's 6 and 4 = White's 19, 21
        # 24 can't move (24-5=19 held, 24-3=21 held). 8/3 (5) ok, 8/5 (3) ok; after 8/3, 3-3=0 not home
        # (24 is out); after 8/5, 5-5=0 not home. So only one die can be used, and it must be the 5.
        self.assertEqual(self.g.legal_moves(s), ["8/3"])

    def test_doubles_give_four_moves_and_a_two_dice_hop(self):
        s = position(white={13: 4, 6: 11}, black={1: 15}, dice=(4, 4, 4, 4))
        s2, info = self.g.play(s, "13/5")                 # through 9
        self.assertEqual(s2["dice"], [4, 4])
        self.assertIn("still to play", info["text"])
        s3, _ = self.g.play(s2, "13/9 13/9")
        self.assertEqual(s3["turn"], 1)

    def test_a_two_dice_hop_needs_an_open_point_between(self):
        s = position(white={13: 1, 6: 14}, black={18: 2, 15: 2}, dice=(6, 3))   # Black holds White's 7 and 10
        with self.assertRaises(IllegalMove):
            self.g.play(s, "13/4")

    def test_bearing_off(self):
        s = position(white={6: 1, 2: 1, 13: 1}, dice=(6, 2))
        with self.assertRaises(IllegalMove) as e:
            self.g.play(s, "6/off")
        self.assertIn("all 15 are in your home board", str(e.exception))
        s = position(white={5: 1, 3: 1}, woff=13, dice=(6, 1))
        self.assertIn("5/off", self.g.legal_moves(s), "a 6 takes the highest when none is higher")
        self.assertNotIn("3/off", self.g.legal_moves(s))
        s2, info = self.g.play(s, "5/off 3/2")
        self.assertEqual(s2["off"][0], 14)

    def test_winning_and_a_gammon(self):
        s = position(white={1: 1}, woff=14, black={13: 15}, dice=(2, 1))
        s2, info = self.g.play(s, "1/off")
        self.assertEqual(s2["over"]["winner"], 0)
        self.assertIn("gammon", s2["over"]["reason"])
        self.assertEqual(self.g.legal_moves(s2), [])
        s = position(white={1: 1}, woff=14, black={6: 14}, boff=1, dice=(2, 1))
        self.assertIn("a win", self.g.play(s, "1/off")[0]["over"]["reason"])

    def test_phrasings_and_refusals(self):
        s = self.g.new({"seed": 8})
        s.update({"turn": 0, "dice": [3, 1]})
        for m in ("8/5 6/5", "move 8 to 5, 6 to 5", "8/5 and 6/5", "8 / 5 6 / 5"):
            s2, _ = self.g.play(s, m)
            self.assertEqual(s2["turn"], 1, m)
        with self.assertRaises(IllegalMove) as e:
            self.g.play(s, "eight to five")
        self.assertIn("isn't a point", str(e.exception))
        with self.assertRaises(IllegalMove) as e:
            self.g.play(s, "13/6")
        self.assertIn("that's 7 points, and you have 3 and 1", str(e.exception))
        self.assertEqual(self.g.play(s, "8/4")[0]["turn"], 1, "8/4 with a 3 and a 1: through the 5")
        with self.assertRaises(IllegalMove) as e:
            self.g.play(s, "9/6")
        self.assertIn("no checker on your 9", str(e.exception))

    def test_a_turn_with_no_moves_passes_itself(self):
        # White enters on White's 24-19, which are Black's own 1-6: Black holds all six.
        s = position(white={6: 14}, wbar=1, black={1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 2}, dice=(3, 1))
        self.assertEqual(self.g.legal_moves(s), [], "Black holds all six entry points")

    def test_text_and_view(self):
        s = self.g.new({"seed": 3})
        s["names"] = ["Kelp", "Sandy"]
        t = self.g.text(s, s["turn"])
        self.assertIn("13:5", t)
        self.assertIn("Your moves now", t)
        self.assertIn("Pips to go: 167", t)
        v = self.g.view(s, s["turn"])
        self.assertEqual(v["kind"], "backgammon")
        self.assertTrue(v["legal"])
        self.assertEqual(self.g.view(s, 1 - s["turn"])["legal"], [])

    def test_the_seed_never_shows(self):
        s = self.g.new({"seed": 987654321012})
        rnd = random.Random(2)
        for _ in range(60):
            for seat in (0, 1, None):
                self.assertNotIn("987654321012", self.g.text(s, seat))
                self.assertNotIn("seed", json.dumps(self.g.view(s, seat)))
            moves = self.g.legal_moves(s)
            if not moves:
                break
            s, info = self.g.play(s, rnd.choice(moves))
            self.assertNotIn("987654321012", json.dumps(info))

    def test_random_games_keep_every_checker_and_end(self):
        rnd = random.Random(11)
        for k in range(40):
            s = self.g.new({"seed": k + 100})
            for _ in range(4000):
                moves = self.g.legal_moves(s)
                if not moves:
                    break
                s, _ = self.g.play(s, rnd.choice(moves))
                w = sum(v for v in s["pts"] if v > 0) + s["bar"][0] + s["off"][0]
                b = -sum(v for v in s["pts"] if v < 0) + s["bar"][1] + s["off"][1]
                self.assertEqual((w, b), (15, 15))
            self.assertTrue(s["over"])


if __name__ == "__main__":
    unittest.main()
