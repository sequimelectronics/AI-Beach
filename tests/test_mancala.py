# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
import random
import unittest

from beach.games import IllegalMove, registry
from beach.games.mancala import STORE, Mancala, sow


def board(south, north, s_store=0, n_store=0):
    return list(south) + [s_store] + list(north) + [n_store]


class MancalaTest(unittest.TestCase):
    def setUp(self):
        self.g = Mancala()
        self.s = self.g.new()

    def with_board(self, b, turn=0):
        s = self.g.new()
        s["board"], s["turn"] = b, turn
        return s

    def test_start_and_registry(self):
        self.assertIn("mancala", registry())
        self.assertEqual(self.s["board"], board([4] * 6, [4] * 6))
        self.assertEqual(self.g.legal_moves(self.s), [f"pit {p}" for p in range(1, 7)])
        self.assertEqual(sum(self.s["board"]), 48)

    def test_sowing_skips_the_other_store_and_goes_round(self):
        b = board([0, 0, 0, 0, 0, 13], [0] * 6)
        r = sow(b, 0, 6)
        self.assertEqual(r["board"][STORE[1]], 0, "never into the other player's store")
        self.assertEqual(sum(r["board"]), 13)
        # 13 seeds from South's pit 6: store, North 1-6, (skip North store), South 1-6: the last lands in pit 6 itself
        self.assertEqual(r["last"], 5)
        # ...which is empty again (it was emptied to sow), so it captures itself and the 1 seed across (North pit 1)
        self.assertEqual(r["captured"], 2)
        self.assertEqual(r["board"][STORE[0]], 1 + 2)
        self.assertEqual(r["board"][5], 0)
        self.assertEqual(r["board"][7], 0)

    def test_last_in_store_goes_again(self):
        s, info = self.g.play(self.s, "pit 3")
        self.assertEqual(s["turn"], 0)
        self.assertIn("goes again", info["text"])
        s, _ = self.g.play(s, "pit 1")
        self.assertEqual(s["turn"], 1)

    def test_capture_into_an_empty_own_pit(self):
        b = board([1, 0, 0, 0, 0, 0], [0, 0, 0, 0, 7, 0], 0, 0)
        s = self.with_board(b)
        s2, info = self.g.play(s, "pit 1")
        # one seed from pit 1 lands in empty pit 2; across from South's pit 2 (index 1) is index 11 = North's pit 5
        self.assertEqual(s2["board"][STORE[0]], 8)
        self.assertEqual(s2["board"][1], 0)
        self.assertEqual(s2["board"][11], 0)
        self.assertIn("captures 8", info["text"])

    def test_no_capture_when_across_is_empty(self):
        b = board([1, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 3], 0, 0)
        s2, _ = self.g.play(self.with_board(b), "pit 1")
        self.assertEqual(s2["board"][1], 1)
        self.assertEqual(s2["board"][STORE[0]], 0)

    def test_no_capture_on_the_other_side(self):
        b = board([1, 0, 0, 0, 0, 2], [4, 4, 4, 4, 4, 4], 0, 0)
        s2, _ = self.g.play(self.with_board(b), "pit 6")
        self.assertEqual(s2["board"][7], 5, "last seed in their pit 1: no capture there")

    def test_game_ends_and_each_keeps_their_side(self):
        b = board([0, 0, 0, 0, 0, 1], [2, 0, 0, 0, 0, 3], 20, 22)
        s2, info = self.g.play(self.with_board(b), "pit 6")
        self.assertTrue(s2["over"])
        self.assertEqual(s2["board"][STORE[0]], 21)
        self.assertEqual(s2["board"][STORE[1]], 27)
        self.assertEqual(s2["over"]["winner"], 1)
        self.assertIn("game ends", info["text"])
        self.assertEqual(self.g.legal_moves(s2), [])
        with self.assertRaises(IllegalMove):
            self.g.play(s2, "pit 1")

    def test_even_split_is_a_draw(self):
        s2, _ = self.g.play(self.with_board(board([0, 0, 0, 0, 0, 1], [0, 0, 0, 0, 0, 0], 23, 24)), "pit 6")
        self.assertIsNone(s2["over"]["winner"])
        self.assertIn("draw", s2["over"]["reason"])

    def test_natural_phrasings_and_clear_refusals(self):
        for m in ("3", "pit 3", "Pit 3.", "sow pit 3", "my pit 3", "play from pit three", "the third", "house 3"):
            if m == "the third":
                with self.assertRaises(IllegalMove):
                    self.g.play(self.s, m)
                continue
            s, _ = self.g.play(self.s, m)
            self.assertEqual(s["board"][2], 0, m)
        with self.assertRaises(IllegalMove) as e:
            self.g.play(self.s, "pit 9")
        self.assertIn("1 to 6", str(e.exception))
        s = self.with_board(board([0, 4, 4, 4, 4, 4], [4] * 6))
        with self.assertRaises(IllegalMove) as e:
            self.g.play(s, "pit 1")
        self.assertIn("empty", str(e.exception))
        self.assertIn("2, 3, 4, 5, 6", str(e.exception))

    def test_text_and_view(self):
        self.s["names"] = ["Kelp", "Sandy"]
        t = self.g.text(self.s, 0)
        self.assertIn("Your pits (1 to 6):", t)
        self.assertIn("pit 3: 4 seeds, ends in your store: go again", t)
        self.assertNotIn("Your moves", self.g.text(self.s, 1))
        v = self.g.view(self.s, 0)
        self.assertEqual(v["kind"], "mancala")
        self.assertEqual(len(v["explain"]), 6)
        self.assertEqual(self.g.view(self.s, 1)["explain"], [])

    def test_random_games_keep_48_seeds_and_end(self):
        rnd = random.Random(7)
        for _ in range(200):
            s = self.g.new()
            for _ in range(400):
                moves = self.g.legal_moves(s)
                if not moves:
                    break
                ply = s["ply"]
                s, _ = self.g.play(s, rnd.choice(moves))
                self.assertEqual(sum(s["board"]), 48)
                self.assertEqual(s["ply"], ply + 1)
            self.assertTrue(s["over"])


if __name__ == "__main__":
    unittest.main()
