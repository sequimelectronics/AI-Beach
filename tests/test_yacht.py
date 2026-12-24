# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""Yacht: every box's scoring, keeping dice by value, the roll limit, used boxes, turns, the end, ties, seats."""

from __future__ import annotations

import json
import random
import unittest

from beach.games import IllegalMove
from beach.games.yacht import BOXES, DICE, ROUNDS, Yacht, score_box

SEED = 271828182845


class YachtScoring(unittest.TestCase):
    def check(self, dice, expected):
        for box in BOXES:
            self.assertEqual(score_box(box, dice), expected.get(box, 0), f"{box} with {dice}")

    def test_upper_boxes_sum_their_number(self):
        self.check([1, 1, 2, 4, 4], {"ones": 2, "twos": 2, "fours": 8, "choice": 12})
        self.check([6, 6, 6, 3, 5], {"threes": 3, "fives": 5, "sixes": 18, "choice": 26})

    def test_full_house_needs_exactly_three_and_two(self):
        self.check([3, 3, 3, 5, 5], {"threes": 9, "fives": 10, "full house": 19, "choice": 19})
        self.assertEqual(score_box("full house", [2, 2, 3, 3, 4]), 0)
        self.assertEqual(score_box("full house", [4, 4, 4, 4, 2]), 0)

    def test_five_of_a_kind_is_not_a_full_house_but_is_four_of_a_kind(self):
        # The module's documented choice, as in the classic rules.
        self.check([4, 4, 4, 4, 4], {"fours": 20, "four of a kind": 16, "choice": 20, "yacht": 50})

    def test_four_of_a_kind_scores_the_four(self):
        self.check([2, 5, 5, 5, 5], {"twos": 2, "fives": 20, "four of a kind": 20, "choice": 22})
        self.assertEqual(score_box("four of a kind", [5, 5, 5, 2, 2]), 0)

    def test_straights(self):
        self.check([3, 1, 5, 2, 4], {"ones": 1, "twos": 2, "threes": 3, "fours": 4, "fives": 5,
                                     "little straight": 30, "choice": 15})
        self.check([6, 2, 4, 3, 5], {"twos": 2, "threes": 3, "fours": 4, "fives": 5, "sixes": 6,
                                     "big straight": 30, "choice": 20})
        self.assertEqual(score_box("little straight", [1, 2, 3, 4, 4]), 0)
        self.assertEqual(score_box("big straight", [1, 2, 3, 4, 5]), 0)

    def test_yacht_and_choice(self):
        self.assertEqual(score_box("yacht", [1, 1, 1, 1, 1]), 50)
        self.assertEqual(score_box("yacht", [1, 1, 1, 1, 2]), 0)
        self.assertEqual(score_box("choice", [6, 6, 5, 4, 1]), 22)


class YachtRules(unittest.TestCase):
    def setUp(self):
        self.g = Yacht()
        self.s = self.g.new({"players": 2, "seed": SEED})
        self.s["names"] = ["Kelp", "Sandy"]

    def with_dice(self, dice, rolls_left=2, s=None):
        s = json.loads(json.dumps(s or self.s))
        s["dice"], s["rolls_left"] = list(dice), rolls_left
        return s

    def test_start(self):
        s = self.s
        self.assertEqual(self.g.to_move(s), 0)
        self.assertEqual((s["round"], s["rolls_left"], len(s["dice"])), (1, 2, DICE))
        self.assertTrue(all(1 <= d <= 6 for d in s["dice"]))
        self.assertEqual(self.g.seat_count(s), 2)
        self.assertEqual(self.g.seat_label(s, 1), "seat 2")
        self.assertFalse(self.g.draws)
        self.assertEqual((self.g.min_seats, self.g.seats), (1, 4))
        # the same seed makes the same dice: no player decides them
        self.assertEqual(self.g.new({"players": 2, "seed": SEED})["dice"], s["dice"])

    def test_players_option(self):
        self.assertEqual(self.g.new({})["players"], 2)
        self.assertEqual(self.g.new({"players": "3"})["players"], 3)
        for bad in (0, 5, "many"):
            with self.assertRaises(IllegalMove):
                self.g.new({"players": bad})

    def test_keep_by_value_rerolls_the_rest(self):
        s = self.with_dice([3, 1, 3, 5, 6])
        s2, info = self.g.play(s, "keep 3 3 5")
        self.assertEqual(s2["rolls_left"], 1)
        self.assertEqual([s2["dice"][i] for i in (0, 2, 3)], [3, 3, 5], "kept dice stay where they are")
        self.assertEqual(info["move"], "keep 3 3 5")
        self.assertIn("keeps 3 3 5 and rolls the other two", info["text"])
        self.assertEqual(s2["last"]["rolled"], [1, 4])
        self.assertEqual(self.g.to_move(s2), 0, "rolling again doesn't end the turn")

    def test_only_two_rerolls(self):
        s, _ = self.g.play(self.s, "reroll all")
        s, info = self.g.play(s, "roll again")
        self.assertEqual(s["rolls_left"], 0)
        self.assertIn("no rolls left", info["text"])
        for m in ("reroll all", "keep " + str(s["dice"][0]), "roll"):
            with self.assertRaises(IllegalMove) as e:
                self.g.play(s, m)
            self.assertIn("no rolls left", e.exception.reason)
        self.assertNotIn("reroll all", self.g.legal_moves(s))
        self.assertTrue(all(m.startswith("score ") for m in self.g.legal_moves(s)))

    def test_keep_refuses_values_you_do_not_have(self):
        s = self.with_dice([1, 3, 3, 4, 5])
        for said, words in (("keep 6 6", "you have no 6s"), ("keep 3 3 3", "only two 3s, not three"),
                            ("keep 4 4", "only one 4, not two"), ("keep 7", "dice show 1 to 6"),
                            ("keep sixes", "you have no 6s"), ("keep the blue one", "by the numbers they show"),
                            ("keep", "which dice to keep")):
            with self.assertRaises(IllegalMove) as e:
                self.g.play(s, said)
            self.assertIn(words, e.exception.reason, said)
            self.assertIn("1 3 3 4 5", e.exception.reason, "the refusal shows the dice")
        for said in ("keep all", "keep 1 3 3 4 5", "keep them all", "keep everything"):
            with self.assertRaises(IllegalMove) as e:
                self.g.play(s, said)
            self.assertIn("nothing to roll", e.exception.reason, said)

    def test_ways_to_say_keep_and_roll(self):
        s = self.with_dice([3, 1, 3, 5, 6])
        for said, kept in (("keep 3 3 5", [3, 3, 5]), ("Keep 3, 3, 5.", [3, 3, 5]), ("hold 335", [3, 3, 5]),
                           ("keep the threes", [3, 3]), ("keep 3s and 5", [3, 3, 5]), ("keep two 3s", [3, 3]),
                           ("keep a 6", [6]), ("keep three and three", [3, 3]),
                           ("keep 3 3 5 and reroll the rest", [3, 3, 5]), ("reroll 1 6", [3, 3, 5]),
                           ("roll the 1 and the 6", [3, 3, 5]), ("reroll all", []), ("roll", []),
                           ("roll again", []), ("keep none", []), ("I'll reroll all the dice", [])):
            s2, info = self.g.play(s, said)
            self.assertEqual(sorted(s["dice"][i] for i in s2["last"]["kept"]), sorted(kept), said)
            self.assertEqual(s2["rolls_left"], 1, said)

    def test_score_phrasings(self):
        s = self.with_dice([3, 3, 3, 5, 5])
        for said, box in (("score full house", "full house"), ("full house", "full house"), ("Full House!", "full house"),
                          ("fullhouse", "full house"), ("score fours", "fours"), ("4s", "fours"), ("score 4", "fours"),
                          ("score 4 of a kind", "four of a kind"), ("four of a kind", "four of a kind"),
                          ("small straight", "little straight"), ("large straight", "big straight"),
                          ("chance", "choice"), ("score choice", "choice"), ("yacht", "yacht"),
                          ("five of a kind", "yacht"), ("put it in threes", "threes"), ("take the threes", "threes"),
                          ("score full house for 19", "full house"), ("score it as choice", "choice"),
                          ("ones", "ones"), ("aces", "ones"), ("sixes", "sixes")):
            s2, info = self.g.play(s, said)
            self.assertEqual(s2["last"]["box"], box, said)
            self.assertEqual(info["move"], "score " + box, said)
            self.assertEqual(s2["cards"][0][box], score_box(box, [3, 3, 3, 5, 5]), said)

    def test_score_refusals(self):
        s = self.with_dice([3, 3, 3, 5, 5])
        for said, words in (("straight", "two straights"), ("three of a kind", "no three of a kind box"),
                            ("4", 'say "score fours"'), ("score", "which box"), ("dance", "isn't a move here")):
            with self.assertRaises(IllegalMove) as e:
                self.g.play(s, said)
            self.assertIn(words, e.exception.reason, said)
            self.assertIn("full house 19", e.exception.reason, "refusals list the options with their scores")

    def test_a_used_box_is_refused(self):
        s = self.with_dice([2, 2, 4, 4, 4])
        s, _ = self.g.play(s, "score fours")
        s = self.with_dice([4, 4, 1, 1, 1], s=s)                  # Sandy
        s, _ = self.g.play(s, "score ones")
        s = self.with_dice([4, 4, 4, 4, 6], s=s)                  # Kelp again
        with self.assertRaises(IllegalMove) as e:
            self.g.play(s, "score fours")
        self.assertIn("fours box is already used (12 points)", e.exception.reason)
        self.assertNotIn("score fours", self.g.legal_moves(s))

    def test_zero_when_the_dice_do_not_fit(self):
        s = self.with_dice([1, 2, 2, 4, 6])
        s2, info = self.g.play(s, "yacht")
        self.assertEqual(s2["cards"][0]["yacht"], 0)
        self.assertIn("scores 0 for yacht", info["text"])
        self.assertIn("don't fit", info["text"])

    def test_turn_order_rounds_and_the_end(self):
        s = self.s
        order = []
        for _ in range(2 * ROUNDS):
            seat = self.g.to_move(s)
            order.append(seat)
            box = next(b for b in BOXES if s["cards"][seat][b] is None)
            s, info = self.g.play(s, "score " + box)
        self.assertEqual(order, [0, 1] * ROUNDS)
        self.assertTrue(s["over"])
        self.assertIsNone(self.g.to_move(s))
        self.assertEqual(self.g.legal_moves(s), [])
        self.assertIn("Every box is full", info["text"])
        totals = [self.g.total(s, q) for q in (0, 1)]
        self.assertEqual(s["over"]["scores"], totals)
        with self.assertRaises(IllegalMove):
            self.g.play(s, "score choice")

    def test_rounds_count_up(self):
        s = self.s
        rounds = []
        for _ in range(6):
            rounds.append(s["round"])
            seat = self.g.to_move(s)
            s, _ = self.g.play(s, "score " + next(b for b in BOXES if s["cards"][seat][b] is None))
        self.assertEqual(rounds, [1, 1, 2, 2, 3, 3])

    def finish(self, s, scores):
        """Fill every box for every player with fixed scores (scores[q] each box), then end it via one last score."""
        s = json.loads(json.dumps(s))
        for q in range(s["players"]):
            for b in BOXES:
                s["cards"][q][b] = scores[q]
        last = s["players"] - 1
        s["cards"][last]["choice"] = None
        s["turn"], s["dice"], s["rolls_left"] = last, [1, 1, 1, 1, 1], 0
        return s

    def test_highest_total_wins_and_ties_share(self):
        s = self.finish(self.s, [10, 9])
        s2, _ = self.g.play(s, "choice")                           # Sandy: 11*9 + 5 = 104 against 120
        self.assertEqual(s2["over"]["winner"], 0)
        self.assertIn("Kelp wins with 120 points", s2["over"]["reason"])
        s = self.finish(self.s, [10, 10])
        s["cards"][0]["choice"] = 5
        s2, _ = self.g.play(s, "choice")                           # both 115
        self.assertIsNone(s2["over"]["winner"])
        self.assertEqual(s2["over"]["winners"], [0, 1])
        self.assertIn("tie", s2["over"]["reason"])
        self.assertIn("Kelp and Sandy share the win with 115 points each", s2["over"]["reason"])

    def test_one_player(self):
        s = self.g.new({"players": 1, "seed": SEED})
        s["names"] = ["Pebble"]
        n = 0
        while not s["over"]:
            self.assertEqual(self.g.to_move(s), 0)
            s, _ = self.g.play(s, self.g.legal_moves(s)[0])
            n += 1
        self.assertEqual(n, ROUNDS)
        self.assertEqual(s["over"]["winner"], 0)
        self.assertIn("Pebble finishes with", s["over"]["reason"])
        s = self.g.new({"players": 1, "seed": SEED})
        s2, out = self.g.resign(s, 0)
        self.assertIn("stopped", out["reason"])

    def test_four_players_and_stopping(self):
        s = self.g.new({"players": 4, "seed": SEED})
        s["names"] = ["Kelp", "Sandy", "Pebble", "Coral"]
        self.assertEqual(self.g.seat_count(s), 4)
        seen = []
        for _ in range(4):
            seen.append(self.g.to_move(s))
            s, _ = self.g.play(s, "choice")
        self.assertEqual(seen, [0, 1, 2, 3])
        s, out = self.g.resign(s, 0)                               # Kelp stops on their turn: Sandy rolls
        self.assertIsNone(out)
        self.assertEqual((self.g.to_move(s), s["rolls_left"]), (1, 2))
        s, _ = self.g.play(s, "ones")
        s, _ = self.g.play(s, "ones")
        s, _ = self.g.play(s, "ones")
        self.assertEqual(self.g.to_move(s), 1, "a stopped player is skipped")
        self.assertIn("(stopped)", self.g.text(s, 1))
        s, out = self.g.resign(s, 3)
        self.assertIsNone(out)
        s, out = self.g.resign(s, 2)
        self.assertEqual(out["winner"], 1)

    def test_text_and_view(self):
        s = self.with_dice([3, 3, 3, 5, 5])
        t = self.g.text(s, 0)
        self.assertIn("Round 1 of 12. Kelp (seat 1) to move. Dice: 3 3 3 5 5. 2 rolls left this turn.", t)
        self.assertIn("Score options: full house 19, choice 19, fives 10, threes 9, ones 0,", t)
        self.assertIn("or keep some dice and roll again (2 rolls left)", t)
        self.assertIn("Sandy (seat 2): 0 points, 0 of 12 boxes used", t)
        other = self.g.text(s, 1)
        self.assertNotIn("Score options", other)
        self.assertIn("Your open boxes: ones,", other)
        self.assertNotIn("Score options", self.g.text(s, None))
        v = self.g.view(s, 0)
        self.assertEqual(v["kind"], "yacht")
        self.assertEqual((v["dice"], v["rolls_left"], v["turn"], v["round"]), ([3, 3, 3, 5, 5], 2, 0, 1))
        self.assertEqual(v["options"][0], {"box": "full house", "score": 19})
        self.assertEqual(len(v["options"]), 12)
        self.assertEqual(v["cards"][1], {b: None for b in BOXES})
        self.assertEqual(v["totals"], [0, 0])
        self.assertEqual(self.g.view(s, 1)["options"], [])
        self.assertEqual(self.g.view(s, None)["options"], [])
        self.assertIsNone(v["result"])
        json.dumps(v)
        s2, _ = self.g.play(s, "full house")
        self.assertEqual(self.g.view(s2, 0)["cards"][0]["full house"], 19)
        self.assertEqual(self.g.view(s2, 0)["totals"], [19, 0])
        t = self.g.text(self.with_dice([1, 2, 4, 4, 6], 0), 0)
        self.assertIn("No rolls left", t)
        self.assertIn("YACHT CARD", self.g.card(7))
        self.assertIn("/tables/7/move", self.g.card(7))

    def test_legal_moves(self):
        s = self.with_dice([3, 3, 1, 5, 6])
        legal = self.g.legal_moves(s)
        self.assertEqual(legal[0], "score choice")
        self.assertIn("reroll all", legal)
        self.assertIn("keep 3 3", legal)
        self.assertEqual(sum(m.startswith("score ") for m in legal), 12)
        for m in legal:
            self.g.play(s, m)                                       # every listed move is accepted

    def test_the_seed_is_never_shown(self):
        s = self.s
        for _ in range(5):
            for seat in (0, 1, None):
                shown = self.g.text(s, seat) + json.dumps(self.g.view(s, seat))
                self.assertNotIn(str(SEED), shown)
                self.assertNotIn("seed", shown.lower())
            s, _ = self.g.play(s, self.g.legal_moves(s)[-1])
        self.assertNotIn(str(SEED), self.g.card(1))

    def test_play_never_changes_its_input(self):
        s = self.with_dice([3, 3, 3, 5, 5])
        before = json.dumps(s, sort_keys=True)
        self.g.play(s, "keep 3 3 3")
        self.g.play(s, "full house")
        self.g.resign(s, 0)
        with self.assertRaises(IllegalMove):
            self.g.play(s, "keep 6")
        self.assertEqual(json.dumps(s, sort_keys=True), before)

    def test_random_games_use_every_box_once(self):
        rnd = random.Random(11)
        for k in range(200):
            players = rnd.randint(1, 4)
            s = self.g.new({"players": players, "seed": rnd.getrandbits(48)})
            for _ in range(players * ROUNDS * ROLLS_PER_TURN + 5):
                if s["over"]:
                    break
                seat = self.g.to_move(s)
                ply, filled = s["ply"], sum(v is not None for v in s["cards"][seat].values())
                if s["rolls_left"] and rnd.random() < 0.4:
                    kept = [d for d in s["dice"] if rnd.random() < 0.5][:DICE - 1]
                    move = "keep " + " ".join(map(str, kept)) if kept else "reroll all"
                else:
                    move = rnd.choice(self.g.legal_moves(s))
                s, info = self.g.play(s, move)
                self.assertEqual(s["ply"], ply + 1)
                self.assertTrue(all(1 <= d <= 6 for d in s["dice"]))
                if move.startswith("score"):
                    self.assertEqual(sum(v is not None for v in s["cards"][seat].values()), filled + 1)
            self.assertTrue(s["over"], f"game {k} didn't end")
            for q in range(players):
                self.assertTrue(all(v is not None for v in s["cards"][q].values()))
                self.assertEqual(len(s["cards"][q]), len(BOXES))
            self.assertEqual(s["over"]["scores"], [self.g.total(s, q) for q in range(players)])


ROLLS_PER_TURN = 3

if __name__ == "__main__":
    unittest.main()
