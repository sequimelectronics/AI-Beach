# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""Spades with partners: bidding, trumps, leading spades, scoring (contracts, sets, bags, nil), the game's end, and
hands that stay hidden."""

from __future__ import annotations

import json
import random
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from beach.agent import table_bundle  # noqa: E402
from beach.games import GAMES, IllegalMove  # noqa: E402
from beach.games.cards import suit  # noqa: E402
from test_cards import CardTableCase  # noqa: E402


class SpadesRules(unittest.TestCase):
    def setUp(self):
        self.g = GAMES["spades"]
        self.s = self.g.new({"seed": 11})
        self.s["names"] = ["Sandy", "Pebble", "Coral", "Kelp"]

    def go(self, *moves):
        info = None
        for m in moves:
            self.s, info = self.g.play(self.s, m)
        return info

    def hands(self, *hands, lead=0):
        """Set every hand by hand and go straight to play."""
        self.s["hands"] = [list(h) for h in hands]
        self.s["phase"], self.s["bids"] = "play", [1, 1, 1, 1]
        self.s["turn"] = self.s["leader"] = lead
        self.s["trick"], self.s["won"], self.s["broken"] = [], [0, 0, 0, 0], False

    def test_four_players_only(self):
        self.assertEqual((self.g.min_seats, self.g.seats), (4, 4))
        with self.assertRaises(IllegalMove):
            self.g.new({"players": 3})

    def test_bidding_goes_round_once_left_of_the_dealer(self):
        self.assertEqual(self.s["turn"], 1)                                 # dealer is seat 1, left of them bids
        for said, want in (("bid 3", 3), ("nil", 0), ("Four", 4), ("2", 2)):
            seat = self.s["turn"]
            self.go(said)
            self.assertEqual(self.s["bids"][seat], want, said)
        self.assertEqual(self.s["phase"], "play")
        self.assertEqual(self.s["turn"], 1)

    def test_bad_bids_and_playing_too_soon(self):
        for bad in ("bid 14", "bid lots", "play AS"):
            with self.assertRaises(IllegalMove) as e:
                self.g.play(self.s, bad)
            self.assertIn("bid", e.exception.reason, bad)

    def test_spades_are_trumps(self):
        self.hands(["AH", "2C"], ["KH", "3C"], ["2S", "4C"], ["QH", "5C"])
        info = self.go("play AH", "play KH", "play 2S", "play QH")
        self.assertIn("Coral takes the trick", info["text"])

    def test_follow_suit_and_no_spade_lead_until_broken(self):
        self.hands(["AS", "2H"], ["KH", "3S"], ["4C", "5C"], ["QH", "6C"])
        with self.assertRaises(IllegalMove) as e:
            self.go("play AS")
        self.assertIn("spades can't be led", e.exception.reason)
        self.go("play 2H")
        with self.assertRaises(IllegalMove) as e:
            self.go("play 3S")
        self.assertIn("follow the suit led (hearts)", e.exception.reason)

    def test_only_spades_may_lead_spades(self):
        self.hands(["AS", "KS"], ["2H", "3H"], ["4C", "5C"], ["6D", "7D"])
        info = self.go("play AS")
        self.assertEqual(info["move"], "play AS")

    def test_scoring_made_set_bags_and_nil(self):
        s = self.s
        s["bids"], s["won"] = [3, 0, 4, 2], [4, 1, 5, 3]
        text = self.g._score_hand(s)
        # Sandy and Coral bid 7, took 9: 70 + 2 bags. Pebble's nil took a trick (-100); Kelp bid 2, took 3: 20 + 1.
        self.assertEqual(s["scores"], [72, -79])
        self.assertEqual(s["bags"], [2, 2])                                 # Pebble's broken nil trick is a bag
        self.assertIn("nil broken", text)
        s["bids"], s["won"] = [5, 1, 4, 3], [3, 1, 4, 5]
        self.g._score_hand(s)
        self.assertEqual(s["scores"][0], 72 - 90)                           # set: 7 of 9

    def test_ten_bags_cost_a_hundred(self):
        s = self.s
        s["bags"] = [9, 0]
        s["bids"], s["won"] = [1, 1, 1, 1], [3, 1, 1, 8]
        self.g._score_hand(s)
        self.assertEqual(s["bags"][0], 1)                                   # 9 + 2 = 11: one set of ten taken off
        self.assertEqual(s["scores"][0], 20 + 2 - 100)

    def test_a_whole_game_with_sensible_bids_ends(self):
        # Random card play sets most contracts, so a game to 300 can run very long; a short target shows the ending.
        self.s = self.g.new({"seed": 11, "target": 20})
        self.s["names"] = ["Sandy", "Pebble", "Coral", "Kelp"]
        rng = random.Random(3)
        for _ in range(20000):
            if self.g.to_move(self.s) is None:
                break
            if self.s["phase"] == "bid":
                hand = self.s["hands"][self.s["turn"]]
                self.go(f"bid {max(1, sum(1 for c in hand if suit(c) == 'S' or c[0] in 'AK') - 1)}")
            else:
                self.go(rng.choice(self.g.legal_moves(self.s)))
        over = self.g.outcome(self.s)
        self.assertIsNotNone(over)
        self.assertIn(" win, ", over["reason"])
        self.assertGreaterEqual(max(self.s["scores"]), 20)

    def test_card(self):
        self.assertLess(len(self.g.card(7)), 1400)


class SpadesAtTheTable(CardTableCase):
    def test_hands_stay_hidden(self):
        tid = self.table("spades", players=("Sandy", "Pebble", "Coral", "Drift"), seed=4321)
        raw = json.loads(self.bw.table(tid)["state"])
        drift_hand = raw["hands"][3]
        for _ in range(4):
            v = self.bw.view(self.p["Sandy"].id, tid)
            who = ("Sandy", "Pebble", "Coral", "Drift")[v["to_move"]]
            self.bw.move(self.p[who].id, tid, "bid 3")
        pid = self.p["Pebble"].id
        seen = json.dumps([self.bw.view(pid, tid), table_bundle(self.beach, pid, tid, consume_notes=False),
                           self.bw.history(tid), self.bw.chat(pid, tid)])
        self.assertIn("your partner is Drift", seen)
        hidden = [c for c in drift_hand if c not in raw["hands"][1]]
        self.assertTrue(hidden)
        self.assertFalse(any(f'"{c}"' in seen or f" {c} " in seen for c in hidden))
        self.assertNotIn(str(raw["seed"]), seen)
        self.assertEqual(self.bw.view(pid, tid)["position"]["partner"], 3)


if __name__ == "__main__":
    unittest.main()
