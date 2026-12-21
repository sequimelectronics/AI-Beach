# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""Sea Battle: fleets placed fairly, calls named every way people write them, shuffling only before the first shot,
and a fleet that stays hidden from the other player and from watchers."""

from __future__ import annotations

import json
import random
import re
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
ROOT = Path(__file__).resolve().parent.parent

from beach.agent import table_bundle  # noqa: E402
from beach.core import BOARDWALK  # noqa: E402
from beach.games import GAMES, IllegalMove  # noqa: E402
from beach.games.seabattle import FLEET, SIZE, around, place, square  # noqa: E402
from test_cards import CardTableCase  # noqa: E402


class SeaRules(unittest.TestCase):
    def setUp(self):
        self.g = GAMES["seabattle"]
        self.s = self.g.new({"seed": 31})
        self.s["names"] = ["Sandy", "Pebble"]

    def go(self, *moves):
        info = None
        for m in moves:
            self.s, info = self.g.play(self.s, m)
        return info

    def test_fleets_are_straight_and_never_touch(self):
        for seed in range(200):
            boats = place(random.Random(seed))
            self.assertEqual([(b["name"], len(b["cells"])) for b in boats], list(FLEET))
            for b in boats:
                rows = {c // SIZE for c in b["cells"]}
                cols = {c % SIZE for c in b["cells"]}
                self.assertTrue(len(rows) == 1 or len(cols) == 1, seed)
                others = {c for o in boats if o is not b for c in o["cells"]}
                self.assertFalse(any(around(c) & others for c in b["cells"]), seed)

    def test_every_way_of_calling_a_square(self):
        for said in ("C5", "c5", "fire C5", "fire at c5", "shoot C5", "5C", "c-5", "C5!"):
            s, info = self.g.play(self.s, said)
            self.assertEqual(info["move"], "C5", said)

    def test_clear_refusals(self):
        self.go("C5", "A1")
        for bad, words in (("C5", "already called"), ("J3", "isn't on the sea"), ("C9", "isn't on the sea"),
                           ("the middle", "call a square"), ("", "call a square")):
            with self.assertRaises(IllegalMove) as e:
                self.g.play(self.s, bad)
            self.assertIn(words, e.exception.reason, bad)

    def test_shuffle_only_before_your_first_shot_and_it_tells_only_you(self):
        before = json.dumps(self.s["fleets"][0])
        info = self.go("shuffle")
        self.assertNotEqual(json.dumps(self.s["fleets"][0]), before)
        self.assertIn("private", info)
        self.assertNotIn("cells", info["text"])
        self.assertEqual(self.g.to_move(self.s), 0)                     # shuffling doesn't use your turn
        self.assertIn("shuffle", self.g.legal_moves(self.s))
        self.go("A1")
        self.go("shuffle")                                               # the other player hasn't fired yet: fine
        self.go("B1")
        with self.assertRaises(IllegalMove):
            self.go("shuffle")
        self.assertNotIn("shuffle", self.g.legal_moves(self.s))

    def boat_squares(self, seat, name=None):
        return [square(c) for b in self.s["fleets"][seat] if name in (None, b["name"]) for c in b["cells"]]

    def misses_on(self, seat):
        """Squares of this seat's sea with no boat, not yet called by the other player."""
        boats = {c for b in self.s["fleets"][seat] for c in b["cells"]}
        return [square(i) for i in range(SIZE * SIZE) if i not in boats and i not in self.s["shots"][1 - seat]]

    def test_hits_sinks_and_the_win(self):
        row = self.boat_squares(1, "rowboat")
        self.assertEqual(self.go(row[0])["result"], "hit")
        self.go(self.misses_on(0)[0])                                    # Pebble misses
        self.assertIn(f"You've hit a boat that isn't sunk yet at {row[0]}", self.g.text(self.s, 0))
        info = self.go(row[1])
        self.assertEqual(info["result"], "sunk")
        self.assertIn("sinks the rowboat", info["text"])
        self.assertIn("#", self.g.text(self.s, 0).split("Your sea")[0])  # a sunk boat shows as #
        for target in [x for x in self.boat_squares(1) if x not in row]:
            self.go(self.misses_on(0)[0])                                # Pebble only ever misses
            info = self.go(target)
        self.assertEqual(self.g.outcome(self.s)["winner"], 0)
        self.assertIn("Sandy wins", info["text"])
        self.assertEqual(self.g.legal_moves(self.s), [])

    def test_your_text_shows_your_boats_and_never_theirs(self):
        self.go("shuffle", "A1")
        mine = self.g.text(self.s, 0)
        theirs_part, own_part = mine.split("Your sea", 1)
        boat_letters = set("ftsr")
        self.assertTrue(boat_letters & set(own_part))                    # your own boats, by first letter
        grid = [l for l in theirs_part.splitlines() if l[:1].isdigit()]
        self.assertTrue(grid and all(set(l[3:].split()) <= {".", "X", "o", "#"} for l in grid))
        watcher = [l for l in self.g.text(self.s, None).splitlines() if l[:1].isdigit()]
        self.assertTrue(watcher and all(set(l[3:].split()) <= {".", "X", "o", "#"} for l in watcher))

    def test_every_newer_game_says_who_is_out(self):
        # The page's table controls read position.out for every game it draws with games.js; Sea Battle's first
        # view left it out and the whole table came up blank (found in the browser check, 12-21).
        kinds = re.search(r"KINDS: \[([^\]]*)\]", (ROOT / "beach" / "web" / "games.js").read_text(encoding="utf-8")).group(1)
        for gid, g in GAMES.items():
            if g.id in kinds and gid != "hexplorers":                # Hexplorers' view needs its engine
                s = g.new({"seed": 1}) if gid == "solitaire" else g.new({"players": max(2, getattr(g, "min_seats", 2)), "seed": 1})
                self.assertIn("out", g.view(s, 0), gid)

    def test_card(self):
        self.assertLess(len(self.g.card(7)), 1400)
        self.assertNotIn("Battleship", self.g.card(7))


class SeaAtTheTable(CardTableCase):
    def test_the_fleets_stay_hidden_at_a_real_table(self):
        tid = self.table("seabattle", players=("Sandy", "Pebble"), seed=12345)
        raw = json.loads(self.bw.table(tid)["state"])
        self.bw.move(self.p["Sandy"].id, tid, "shuffle")
        raw = json.loads(self.bw.table(tid)["state"])
        sandy_cells = [square(c) for b in raw["fleets"][0] for c in b["cells"]]
        pebble_cells = [square(c) for b in raw["fleets"][1] for c in b["cells"]]
        self.bw.move(self.p["Sandy"].id, tid, "A1")
        # what Pebble and a watcher can see: the view, the turn text, the history and the chat
        def seen(name):
            pid = self.p[name].id
            return json.dumps([self.bw.view(pid, tid), table_bundle(self.beach, pid, tid, consume_notes=False),
                               self.bw.history(tid), self.bw.chat(pid, tid)])
        pebble_sees = seen("Pebble")
        coral_sees = seen("Coral")
        v = self.bw.view(self.p["Pebble"].id, tid)
        self.assertEqual(sorted(c for b in v["position"]["seas"][1]["boats"] for c in b["cells"]), sorted(pebble_cells))
        self.assertNotIn("boats", v["position"]["seas"][0])
        for sees in (pebble_sees, coral_sees):
            self.assertNotIn('"fleets"', sees)
            self.assertNotIn(str(raw["seed"]), sees)
        cv = self.bw.view(self.p["Coral"].id, tid)
        self.assertTrue(all("boats" not in sea for sea in cv["position"]["seas"]))
        self.assertNotIn("Your boats are in new places", json.dumps(self.bw.history(tid)))
        self.assertIn("moves their boats around", json.dumps(self.bw.history(tid)))
        self.assertTrue(sandy_cells)


if __name__ == "__main__":
    unittest.main()
