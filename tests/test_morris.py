# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
import copy
import json
import random
import unittest

from beach.games import IllegalMove
from beach.games.morris import ADJ, IDX, MILLS, POINTS, QUIET_LIMIT, NineMensMorris


class MorrisTest(unittest.TestCase):
    def setUp(self):
        self.g = NineMensMorris()
        self.s = self.g.new()

    def pos(self, white=(), black=(), in_hand=(0, 0), turn=0):
        """A position with men on the named points."""
        s = self.g.new()
        b = ["."] * 24
        for p in white:
            b[IDX[p]] = "W"
        for p in black:
            b[IDX[p]] = "B"
        s["board"], s["in_hand"], s["turn"] = "".join(b), list(in_hand), turn
        return s

    def refused(self, s, move, *words):
        with self.assertRaises(IllegalMove) as e:
            self.g.play(s, move)
        for w in words:
            self.assertIn(w, e.exception.reason, move)
        return e.exception.reason

    # ------------------------------------------------------------- the board

    def test_board_points_lines_and_neighbors(self):
        self.assertEqual(len(POINTS), 24)
        self.assertEqual(len(set(POINTS)), 24)
        self.assertEqual(len(MILLS), 16)
        self.assertEqual(sum(len(a) for a in ADJ), 2 * 32, "32 lines between neighboring points")
        for i in range(24):
            self.assertEqual(sum(i in m for m in MILLS), 2, f"{POINTS[i]} sits on two lines")
        for m in MILLS:
            names = [POINTS[i] for i in m]
            same_col = len({n[0] for n in names}) == 1
            same_row = len({n[1] for n in names}) == 1
            self.assertTrue(same_col or same_row, names)
            a, mid, c = m
            self.assertIn(mid, ADJ[a])
            self.assertIn(mid, ADJ[c])
            self.assertNotIn(c, ADJ[a])
        nb = lambda p: sorted(POINTS[j] for j in ADJ[IDX[p]])
        self.assertEqual(nb("d2"), ["b2", "d1", "d3", "f2"])
        self.assertEqual(nb("a1"), ["a4", "d1"])
        self.assertEqual(nb("e4"), ["e3", "e5", "f4"])
        self.assertNotIn(IDX["d5"], ADJ[IDX["d3"]], "no line through the middle")

    # ------------------------------------------------------------- phases

    def test_placing_then_moving_after_18(self):
        s = self.s
        self.assertEqual(self.g.legal_moves(s), list(POINTS))
        for k in range(18):
            self.assertEqual(self.g.phase(s), "place")
            self.assertEqual(self.g.to_move(s), k % 2)
            quiet = [e for e in self.g._explain(s) if "mill" not in e]
            s, _ = self.g.play(s, quiet[0])
        self.assertEqual(s["in_hand"], [0, 0])
        self.assertEqual(s["board"].count("W"), 9)
        self.assertEqual(s["board"].count("B"), 9)
        if not s["over"]:
            self.assertEqual(self.g.phase(s), "move")
            self.assertTrue(all("-" in m for m in self.g.legal_moves(s)))
            v = self.g.view(s, s["turn"])
            self.assertEqual(v["phase"], "move")

    def test_a_mill_gives_a_removal_and_the_turn_passes_after_it(self):
        s = self.pos(["a1", "d1"], ["b2", "f2", "a7"], in_hand=(7, 6))
        s2, info = self.g.play(s, "g1")
        self.assertTrue(s2["removing"])
        self.assertEqual(self.g.to_move(s2), 0, "the same player removes")
        self.assertEqual(self.g.phase(s2), "remove")
        self.assertEqual(self.g.legal_moves(s2), ["remove b2", "remove f2", "remove a7"])
        self.assertIn("forming a mill", info["text"])
        self.refused(s2, "d2", "d2 is empty", "you made a mill, so first remove one of Black's men")
        self.refused(s2, "a1-a4", "first remove", "remove b2")
        s3, info = self.g.play(s2, "remove f2")
        self.assertFalse(s3["removing"])
        self.assertEqual(self.g.to_move(s3), 1)
        self.assertEqual(s3["board"][IDX["f2"]], ".")
        self.assertEqual(s3["last"]["removed"], "f2")
        self.assertIn("removes Black's man on f2", info["text"])
        self.assertEqual(s3["ply"], s["ply"] + 2)

    def test_combined_move_and_removal(self):
        s = self.pos(["a1", "d1", "g4", "c4"], ["b2", "f2", "a7", "d6"])
        s2, info = self.g.play(s, "g4-g1 x f2")
        self.assertEqual(self.g.to_move(s2), 1)
        self.assertEqual(s2["board"][IDX["f2"]], ".")
        self.assertEqual(info["move"], "g4-g1 x f2")
        for m in ("g4 g1 take f2", "move g4 to g1 and remove f2", "g4-g1xf2"):
            s2, _ = self.g.play(s, m)
            self.assertEqual(s2["board"][IDX["f2"]], ".", m)
        self.refused(s, "c4-c3 x f2", "doesn't make a mill")
        self.refused(s, "g4-g1 x c4", "your own man")

    def test_no_removal_from_a_mill_unless_all_are_in_mills(self):
        s = self.pos(["a1", "d1"], ["a7", "d7", "g7", "b6"], in_hand=(5, 5))
        s2, _ = self.g.play(s, "g1")
        self.assertEqual(self.g.legal_moves(s2), ["remove b6"])
        self.refused(s2, "remove d7", "in a mill", "b6")
        self.refused(s2, "remove d1", "your own man")
        self.refused(s2, "remove e4", "empty")
        s = self.pos(["a1", "d1"], ["a7", "d7", "g7"], in_hand=(5, 6))
        s2, _ = self.g.play(s, "g1")
        self.assertEqual(self.g.legal_moves(s2), ["remove a7", "remove d7", "remove g7"])
        s3, _ = self.g.play(s2, "take d7")
        self.assertEqual(s3["board"][IDX["d7"]], ".")

    def test_flying_with_three_men(self):
        s = self.pos(["a1", "c3", "e5"], ["b2", "f2", "a7", "d6"])
        self.assertEqual(self.g.phase(s), "fly")
        s2, info = self.g.play(s, "a1-g7")
        self.assertEqual(s2["board"][IDX["g7"]], "W")
        self.assertIn("flies", info["text"])
        self.assertEqual(self.g.phase(s2), "move", "Black has 4 men: no flying")
        self.refused(s2, "b2-g1", "aren't next to each other", "down to 3 men")
        s3, _ = self.g.play(s2, "b2-d2")
        self.assertEqual(s3["board"][IDX["d2"]], "B")

    def test_down_to_two_men_loses(self):
        s = self.pos(["a1", "d1", "a4"], ["b2", "f2", "a7"], in_hand=(1, 0))
        s2, _ = self.g.play(s, "g1")
        s3, info = self.g.play(s2, "remove b2")
        self.assertEqual(s3["over"]["winner"], 0)
        self.assertIn("down to 2 men", s3["over"]["reason"])
        self.assertIsNone(self.g.to_move(s3))
        self.assertEqual(self.g.legal_moves(s3), [])
        self.refused(s3, "d2", "over")
        self.assertIn("White wins", info["text"])

    def test_no_move_loses(self):
        # Black's four men (more than 3, so no flying) are all boxed in once White moves.
        s = self.pos(["a4", "d2", "g4", "d7", "b6", "c5"], ["a1", "d1", "g1", "a7"])
        self.assertTrue(self.g.legal_moves(self.pos(["a4", "d2", "g4", "d7", "b6", "c5"], ["a1", "d1", "g1", "a7"], turn=1)) == [])
        s2, info = self.g.play(s, "b6-d6")
        self.assertEqual(s2["over"]["winner"], 0)
        self.assertIn("no move left", s2["over"]["reason"])

    def test_fifty_moves_each_without_a_removal_is_a_draw(self):
        s = self.pos(["a1", "c3", "e5", "f6"], ["g1", "e3", "c5", "b6"])
        s["quiet"] = QUIET_LIMIT - 1
        s2, info = self.g.play(s, "a1-d1")
        self.assertIsNone(s2["over"]["winner"])
        self.assertIn("50 moves each", s2["over"]["reason"])
        s = self.pos(["a1", "c3", "e5", "f6"], ["g1", "e3", "c5", "b6"], in_hand=(1, 1))
        s["quiet"] = QUIET_LIMIT + 5
        s2, _ = self.g.play(s, "d2")
        self.assertIsNone(s2["over"], "placing never counts toward the draw")

    def test_the_same_position_three_times_is_a_draw(self):
        s = self.pos(["a1", "c3", "e5", "f6"], ["g1", "e3", "c5", "b6"])
        loop = ["a1-d1", "g1-g4", "d1-a1", "g4-g1"]
        for k in range(9):
            self.assertIsNone(s["over"], k)
            s, _ = self.g.play(s, loop[k % 4])
        # the position after the first move (White on d1, Black to move) came up after moves 1, 5 and 9
        self.assertIsNone(s["over"]["winner"])
        self.assertIn("third time", s["over"]["reason"])

    # ------------------------------------------------------------- words

    def test_phrasings(self):
        for m in ("d2", "place d2", "Place a man on D2.", "put d2", "d 2"):
            s, _ = self.g.play(self.s, m)
            self.assertEqual(s["board"][IDX["d2"]], "W", m)
        s = self.pos(["d2", "a1", "g7", "b6"], ["f4", "c5", "g1", "e3"])
        for m in ("d2-d3", "d2 to d3", "move d2 to d3", "d2 d3", "D2->D3", "d2d3", "Move the man on d2 to d3!"):
            s2, _ = self.g.play(s, m)
            self.assertEqual(s2["board"][IDX["d3"]], "W", m)
        s = self.pos(["a1", "d1"], ["b2", "f4", "a7"], in_hand=(5, 5))
        s2, _ = self.g.play(s, "g1")
        for m in ("remove f4", "take f4", "x f4", "f4", "capture the man on f4", "Remove F4."):
            s3, _ = self.g.play(s2, m)
            self.assertEqual(s3["board"][IDX["f4"]], ".", m)

    def test_refusals_say_why(self):
        s, _ = self.g.play(self.s, "d2")
        self.refused(s, "d2", "taken", "White's man")
        self.refused(s, "d2-d3", "still have 9 men to place")
        self.refused(s, "b1", "isn't a point", "a1, d1, g1")
        self.refused(s, "hello", "one empty point")
        self.refused(s, "remove d2", "nothing to remove")
        s = self.pos(["d2", "a1", "g7", "b6"], ["f4", "c5", "g1", "e3"])
        reason = self.refused(s, "d2", "name two points", "from d2 you can go to d1, b2, f2, d3")
        self.assertIn('like "a1-d1"', reason)
        self.assertNotIn("and more", reason)
        self.refused(s, "d3", "men that can reach d3: d2")
        self.refused(s, "d2-g4", "aren't next to each other", "from d2: d1, b2, f2, d3")
        self.refused(s, "f4-f2", "Black's man", "move one of yours")
        self.refused(s, "d5-d6", "empty")
        self.refused(s, "a1-g1", "taken")
        self.refused(s, "d2-d2", "different point")
        self.refused(s, "d2 d3 f2", "two points")
        self.refused(s, "d2-d3 x f4 x c5", "just one")

    # ------------------------------------------------------------- showing it

    def test_text_and_view(self):
        s = self.pos(["a1", "d1"], ["b2", "f2"], in_hand=(7, 7))
        s["names"] = ["Kelp", "Sandy"]
        t = self.g.text(s, 0)
        self.assertIn("7  .-----------.-----------.", t)
        self.assertIn("1  W-----------W-----------.", t)
        self.assertIn("   a   b   c   d   e   f   g", t)
        self.assertIn("Kelp (White, W): 7 in hand, 2 on the board", t)
        self.assertIn("Sandy (Black, B): 7 in hand, 2 on the board", t)
        self.assertIn("Phase: placing", t)
        self.assertIn("You are White (W).", t)
        self.assertIn("g1 (forms a mill)", t)
        self.assertNotIn("Your moves", self.g.text(s, 1))
        self.assertNotIn("Your moves", self.g.text(s, None))
        v = self.g.view(s, 0)
        self.assertEqual(v["kind"], "morris")
        self.assertEqual(v["points"]["a1"], "W")
        self.assertEqual(v["points"]["b2"], "B")
        self.assertEqual(v["points"]["d2"], ".")
        self.assertEqual(len(v["points"]), 24)
        self.assertEqual(v["phase"], "place")
        self.assertEqual(v["in_hand"], [7, 7])
        self.assertEqual(v["on_board"], [2, 2])
        self.assertEqual(len(v["legal"]), 20)
        self.assertIn("g1 (forms a mill)", v["explain"])
        self.assertIsNone(v["result"])
        self.assertEqual(v["out"], [])
        self.assertEqual(self.g.view(s, 1)["legal"], [])
        self.assertEqual(self.g.view(s, 1)["explain"], [])
        json.dumps(v)
        s2, _ = self.g.play(s, "g1")
        v = self.g.view(s2, 0)
        self.assertEqual(v["phase"], "remove")
        self.assertEqual(v["legal"], ["remove b2", "remove f2"])
        self.assertEqual(v["last"], {"seat": 0, "from": None, "to": "g1", "removed": None})
        self.assertIn("removes one of Sandy's men", self.g.text(s2, 0))

    def test_card_and_resign(self):
        c = self.g.card(5)
        self.assertIn('POST /tables/5/move {"move": "d2"}', c)
        self.assertIn("remove f4", c)
        self.assertIn("d2-d3", c)
        self.assertIn("The game waits for you; leaving never forfeits.", c)
        s, out = self.g.resign(self.s, 0)
        self.assertEqual(out["winner"], 1)
        self.assertIsNone(self.s["over"])
        self.assertEqual(self.g.title, "nine men's morris")
        self.assertEqual(self.g.seat_names, ("White", "Black"))
        self.assertTrue(self.g.draws)

    def test_play_never_changes_its_input(self):
        s = self.pos(["a1", "d1", "g4", "c4"], ["b2", "f2", "a7", "d6"])
        before = copy.deepcopy(s)
        self.g.play(s, "g4-g1")
        self.g.play(s, "g4-g1 x f2")
        with self.assertRaises(IllegalMove):
            self.g.play(s, "a1-g7")
        self.assertEqual(s, before)

    def test_random_games_stay_legal_and_end(self):
        rnd = random.Random(23)
        ends = set()
        for _ in range(200):
            s = self.g.new()
            for _ in range(3000):
                moves = self.g.legal_moves(s)
                if not moves:
                    break
                seat, removing = self.g.to_move(s), s["removing"]
                before = copy.deepcopy(s)
                s2, info = self.g.play(s, rnd.choice(moves))
                self.assertEqual(s, before)
                if s2["removing"]:
                    self.assertEqual(self.g.to_move(s2), seat)
                if removing and not s2["over"]:
                    self.assertEqual(self.g.to_move(s2), 1 - seat)
                for k in (0, 1):
                    self.assertLessEqual(s2["board"].count("WB"[k]) + s2["in_hand"][k], 9)
                self.assertEqual(s2["ply"], s["ply"] + 1)
                s = s2
            self.assertTrue(s["over"])
            ends.add(s["over"]["reason"].split(":")[0].split(" ", 1)[1] if s["over"]["winner"] is not None else "draw")
        self.assertGreater(len(ends), 1)


if __name__ == "__main__":
    unittest.main()
