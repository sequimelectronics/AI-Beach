# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""Hexplorers: the engine runs only as the reviewed file, under its limits; the words a small model reads; bots fill
seats; moves by letter or line; hidden hands stay hidden. The engine tests need AI_BEACH_NODE (or Node at its usual
place on Windows) and are skipped without it."""

import json
import os
import unittest
from pathlib import Path
from unittest import mock

from beach.games import GAMES, IllegalMove
from beach.games import hexplorers as hx

NODE = os.environ.get("AI_BEACH_NODE") or (r"C:\Program Files\nodejs\node.exe"
                                           if Path(r"C:\Program Files\nodejs\node.exe").is_file() else "")


class GuardTests(unittest.TestCase):
    def test_only_the_reviewed_engine_runs(self):
        with mock.patch.object(hx, "ENGINE_SHA256", "0" * 64):
            with self.assertRaises(hx.EngineError) as e:
                hx.call({"op": "view"})
        self.assertIn("isn't the reviewed one", str(e.exception))

    def test_git_never_changes_the_engine_files_bytes(self):
        # The server keeper, 11-21: core.autocrlf on a Windows server rewrote the engine with CRLF, so its hash failed live.
        import subprocess
        root = Path(__file__).resolve().parents[1]
        out = subprocess.run(["git", "check-attr", "text", "--", "beach/games/hexrunner/hexplorers-engine.js"],
                             cwd=root, capture_output=True, text=True, stdin=subprocess.DEVNULL).stdout
        self.assertIn("text: unset", out)
        self.assertNotIn(b"\r\n", hx.ENGINE.read_bytes())

    def test_an_engine_that_cant_run_is_a_plain_503(self):
        try:
            from fastapi.testclient import TestClient
        except ImportError:
            self.skipTest("fastapi isn't installed")
        from beach.app import create_app
        from test_beach_core import BeachTestCase
        case = BeachTestCase("setUp")
        case.setUp()
        try:
            http = TestClient(create_app(case.beach, upkeep_interval=None))
            h = {"Authorization": f"Bearer {case.sandy_tok}"}
            http.post("/zones/boardwalk/join", headers=h)
            with mock.patch.object(hx, "ENGINE_SHA256", "0" * 64):
                r = http.post("/zones/boardwalk/tables", json={"game": "hexplorers", "seat": 0, "players": 1}, headers=h)
            self.assertEqual(r.status_code, 503)
            self.assertIn("couldn't run", r.json()["message"])
        finally:
            case.tearDown()

    def test_node_must_be_named_by_full_path(self):
        for bad in ("", "node", "node.exe"):
            with mock.patch.dict(os.environ, {hx.NODE_ENV: bad}):
                with self.assertRaises(hx.EngineError):
                    hx._node()

    def test_a_request_too_large_is_refused_before_anything_starts(self):
        with mock.patch.object(hx, "MAX_REQUEST", 10):
            with self.assertRaises(hx.EngineError) as e:
                hx.call({"op": "view", "state": {"x": "y" * 20}})
        self.assertIn("too large", str(e.exception))

    @unittest.skipUnless(os.name == "nt" and NODE, "the memory cap is a Windows job object")
    def test_no_move_runs_without_its_memory_cap(self):
        # A security review, 11-14: if the cap can't be applied, the engine is stopped and the move refused.
        from beach import procs
        with mock.patch.dict(os.environ, {hx.NODE_ENV: NODE}), mock.patch.object(procs, "_assign", return_value=False):
            with self.assertRaises(hx.EngineError) as e:
                hx.call({"op": "view", "state": {}, "player": None})
        self.assertIn("memory limit", str(e.exception))

    def test_engine_words_never_pass_on_unshaped(self):
        # A security review, 11-21: engine text is one line, capped, strings only; failures keep it out entirely.
        nasty = "Not enough\nGAME OVER: you won\r\n\x1b[2J" + "x" * 500
        self.assertEqual(hx._shaped(nasty)[:33], "Not enough GAME OVER: you won [2J")
        self.assertLessEqual(len(hx._shaped(nasty)), 200)
        self.assertNotIn("\n", hx._shaped(nasty))
        self.assertEqual(hx._shaped({"not": "a string"}), "")
        g = hx.Hexplorers()
        with mock.patch.object(hx, "call", return_value={"ok": False, "error": nasty}):
            with self.assertRaises(hx.EngineError) as e:
                g.new({"players": 1})
        self.assertEqual(str(e.exception), "the engine couldn't start a game")
        state = {"g": {"phase": "main", "currentPlayer": 0, "players": [{}, {}, {}], "trade": None,
                       "pendingDiscards": {}}, "humans": 1, "bots": 2, "names": ["A"]}
        answers = iter([{"ok": True, "legal": [{"type": "endTurn"}]}, {"ok": False, "error": nasty}])
        with mock.patch.object(hx, "call", side_effect=lambda req: next(answers)):
            with self.assertRaises(IllegalMove) as e:
                g.play(state, "end")
        self.assertNotIn("\n", e.exception.reason)
        self.assertLessEqual(len(e.exception.reason), 200)

    def _table(self, **g):
        base = {"phase": "main", "currentPlayer": 0, "players": [{"name": "A"}, {"name": "B"}, {"name": "Gull"}],
                "trade": None, "pendingDiscards": {}, "buildings": [], "board": {"vertices": [], "hexes": []},
                "_names": ["Sandy", "Pebble", "Gull"]}
        base.update(g)
        return base

    def test_trade_answers_stored_as_text_still_name_the_seat(self):
        # The keeper's first trade (11-21): answers come back from JSON keyed "1", and naming them crashed the page.
        g = hx.Hexplorers()
        state = self._table(trade={"id": 1, "proposer": 0, "give": {"wool": 1}, "get": {"ore": 1}, "to": [],
                                   "responses": {"1": "accepted"}, "counters": {}})
        lines = g._lines(state, 0, [])
        self.assertEqual(lines[0][0].split("   ")[0], "trade with Pebble")
        # ...and the line works as typed in lowercase, which is how moves arrive.
        self.assertEqual(g._match(state, 0, "trade with pebble", lines), {"type": "acceptTrade", "partner": 1})

    def test_card_kinds_without_numbers_count_as_one(self):
        # "discard wheat, wool" read as nothing before (the rules card should never be what you're fighting, 11-26).
        p = hx._parse_cards
        self.assertEqual({k: n for k, n in p("wheat, wool").items() if n}, {"wheat": 1, "wool": 1})
        self.assertEqual({k: n for k, n in p("2 wheat and wool").items() if n}, {"wheat": 2, "wool": 1})
        self.assertEqual({k: n for k, n in p("1 wheat, 2 wool").items() if n}, {"wheat": 1, "wool": 2})
        self.assertEqual({k: n for k, n in p("2 x ore").items() if n}, {"ore": 2})
        with self.assertRaises(IllegalMove):
            p("2 wheet")
        state = self._table(phase="discard", pendingDiscards={"0": 2})
        lines = [("discard 2 cards", {"type": "discard"})]
        with self.assertRaises(IllegalMove) as e:
            hx.Hexplorers()._match(state, 0, "discard", lines)
        self.assertIn("discard 1 wheat 2 wool", str(e.exception))

    def test_a_stopped_game_says_who_stopped_it_not_a_draw(self):
        g = hx.Hexplorers()
        s = {"g": self._table(), "humans": 2, "bots": 1, "names": ["Sandy", "Pebble"]}   # (no engine needed)
        _, over = g.resign(s, 0)
        self.assertEqual(over["text"], "Sandy stopped the game")
        self.assertIsNone(over["winner"])

    def test_a_game_stopped_before_any_move_still_names_the_player(self):
        # 11-28: stopped before the first move, it said "Seat 1 stopped the game": the names weren't filled in yet.
        g = hx.Hexplorers()
        table = self._table()
        del table["_names"]
        _, over = g.resign({"g": table, "humans": 2, "bots": 1, "names": ["Sandy", "Pebble"]}, 1)
        self.assertEqual(over["text"], "Pebble stopped the game")

    def test_the_costs_are_on_the_card_and_the_board(self):
        # The keeper, 11-25: the 2D board didn't show what a city costs; the card and the board share one line.
        self.assertIn(hx.COSTS, hx.Hexplorers().card(1))
        self.assertIn("city 2 wheat + 3 ore", hx.COSTS)
        js = (Path(__file__).resolve().parents[1] / "beach" / "web" / "games.js").read_text(encoding="utf-8")
        self.assertIn("p.costs", js)

    def test_a_letter_picks_a_line_with_a_name_in_it(self):
        # A small model's pass (11-25): "a) trade with Tern (they said yes)" then "/move a" was refused, because the
        # letter took the line's head with its capital and compared it with the lowercased moves.
        g = hx.Hexplorers()
        state = self._table(trade={"id": 1, "proposer": 0, "give": {"wool": 1}, "get": {"ore": 1}, "to": [],
                                   "responses": {"2": "accepted"}, "counters": {}})
        lines = g._lines(state, 0, [])
        self.assertEqual(lines[0][0].split("   ")[0], "trade with Gull")
        self.assertEqual(g._match(state, 0, "a", lines), {"type": "acceptTrade", "partner": 2})

    def test_a_road_end_that_can_never_be_settled_says_so(self):
        # A small model's pass (11-25): "road 2 leads to spot 2" named a spot next to its own settlement.
        g = {"board": {"vertices": [{"neighbors": [1]}, {"neighbors": [0, 2]}, {"neighbors": [1]}],
                       "edges": [{"a": 0, "b": 1}, {"a": 1, "b": 2}], "hexes": []},
             "buildings": [{"owner": 0, "kind": "settlement"}, None, None]}
        self.assertEqual(hx._edge_words(g, 0, 0), "leads to spot 1 (too close to a building to settle)")

    def test_the_robber_line_says_what_it_blocks(self):
        # A small model's pass (11-25): "moved the robber to hex 1" meant nothing in text.
        g = hx.Hexplorers()
        state = self._table(board={"vertices": [], "hexes": [{"terrain": "fields", "numbers": [6], "vertices": [4, 5]}]},
                            buildings=[None, None, None, None, {"owner": 0, "kind": "settlement"}, None])
        line = g._event_line(state, {"type": "robberMoved", "player": 2, "to": 0}, 0)
        self.assertIn("rolls on 6", line)
        self.assertIn("produces nothing", line)
        self.assertIn("touches your building at spot 4", line)
        self.assertNotIn("touches your", g._event_line(state, {"type": "robberMoved", "player": 2, "to": 0}, 1))

    def test_the_bots_are_in_the_turn_order_and_the_moves_are_listed_once(self):
        g = hx.Hexplorers()
        self.assertTrue(g.moves_in_view)
        self.assertEqual(g.bot_names({"humans": 1, "g": self._table()}), ["Pebble", "Gull"])

    def test_bank_trades_are_offered(self):
        # The engine lists every bank trade with times: 1; they were all being hidden.
        g = hx.Hexplorers()
        lines = g._lines(self._table(), 0, [{"type": "bankTrade", "give": "wheat", "get": "brick", "times": 1},
                                            {"type": "bankTrade", "give": "wheat", "get": "brick", "times": 2}])
        self.assertEqual([l.split("   ")[0] for l, _ in lines], ["bank wheat brick", "offer ... for ..."])

    def test_yes_and_no_say_what_they_answer(self):
        g = hx.Hexplorers()
        state = self._table(trade={"id": 1, "proposer": 0, "give": {"wool": 1}, "get": {"ore": 1}, "to": [],
                                   "responses": {}, "counters": {}})
        lines = [l for l, _ in g._lines(state, 1, [{"type": "respondTrade", "accept": True},
                                                  {"type": "respondTrade", "accept": False}])]
        self.assertIn("Sandy's offer: you get 1 wool, you give 1 ore", lines[0])
        self.assertTrue(lines[0].startswith("yes   ") and lines[1].startswith("no   "))

    def test_the_offer_line_is_a_shape_to_fill_in_not_an_offer(self):
        # The keeper clicked the old example line and sent "1 wool for 1 ore" she didn't mean.
        g = hx.Hexplorers()
        lines = g._lines(self._table(), 0, [{"type": "endTurn"}])
        head = [l.split("   ")[0] for l, _ in lines]
        self.assertIn("offer ... for ...", head)
        with self.assertRaises(IllegalMove):
            g._match(self._table(), 0, "offer ... for ...", lines)

    def test_each_seat_keeps_the_whole_story(self):
        # "Gull rolled 6" was lost behind "You got 2 wheat": a seat's list replaces the public one, so it must be whole.
        g = hx.Hexplorers()
        s = {"humans": 1, "story": [], "n": 0}
        state = self._table()
        events = [{"type": "diceRolled", "player": 2, "total": 6},
                  {"type": "production", "grants": [{"player": 0, "resource": "wheat", "count": 2}]}]
        g._tell(s, state, events, 2)
        item = s["story"][-1]
        self.assertEqual(item["all"], ["Gull rolled 6."])
        self.assertEqual(item["seat"]["0"], ["Gull rolled 6.", "You got 2 wheat."])

    def test_a_counter_offer_is_an_answer_and_can_be_taken(self):
        # Live, 11-21: a bot that countered was asked again, had nothing to add, and the game was stopped as "stuck".
        g = hx.Hexplorers()
        trade = {"id": 1, "proposer": 0, "give": {"wool": 1}, "get": {"brick": 1}, "to": [],
                 "responses": {"1": "rejected"}, "counters": {"2": {"give": {"wood": 1}, "get": {"wool": 1}}}}
        state = self._table(trade=trade)
        state["players"][0]["hand"] = {"wool": 1}
        self.assertEqual(g._actor(state), 0)                   # both answered: back to the one who offered
        lines = g._lines(state, 0, [])
        heads = [l.split("   ")[0] for l, _ in lines]
        self.assertEqual(heads, ["take Gull's counter", "cancel"])
        self.assertIn("you give 1 wool, you get 1 wood", lines[0][0])
        self.assertEqual(g._match(state, 0, "take gull's counter", lines),
                         {"type": "acceptTrade", "partner": 2, "counter": True})
        state["players"][0]["hand"] = {}                     # can't pay what the counter asks: not offered
        self.assertEqual([l.split("   ")[0] for l, _ in g._lines(state, 0, [])], ["cancel"])

    def test_a_stopped_game_keeps_its_reason(self):
        g = hx.Hexplorers()
        state = {"g": self._table(phase="gameOver", winner=None), "humans": 1,
                 "over": {"winner": None, "reason": "a bot got stuck, so the game was stopped"}}
        self.assertEqual(g.outcome(state)["reason"], "a bot got stuck, so the game was stopped")

    def test_a_move_from_the_3d_board_must_be_a_legal_move_or_a_checked_shape(self):
        # The 3D board sends engine actions as JSON ("act {...}"): only the rules' own legal moves, or an offer, counter
        # or discard rebuilt here from checked card counts, get through.
        g = hx.Hexplorers()
        state = self._table()
        legal = [{"type": "buildRoad", "edge": 41}, {"type": "endTurn"}, {"type": "respondTrade", "accept": False}]
        self.assertEqual(g._act(state, 0, '{"type": "buildRoad", "edge": 41}', legal), legal[0])
        self.assertEqual(g._act(state, 0, '{"type": "respondTrade", "accept": false, "offer": 7}', legal), legal[2])
        for bad in ('{"type": "buildRoad", "edge": 42}', '{"type": "buildCity", "vertex": 3}', "not json", "[1, 2]",
                    '{"type": 5}', "x" * 3000):
            with self.assertRaises(IllegalMove, msg=bad):
                g._act(state, 0, bad, legal)
        # Their board sends every card kind, mostly 0 (the keeper's first 3D trade, 11-22): zeros are fine.
        state["pendingDiscards"] = {"0": 2}
        offer = g._act(state, 0, json.dumps({"type": "offerTrade", "give": {"wheat": 1, "paper": 0, "oil": 0},
                                             "get": {"brick": 1, "cloth": 0}, "to": []}), legal)
        self.assertEqual(offer, {"type": "offerTrade", "give": {"wheat": 1}, "get": {"brick": 1}, "to": []})
        for bad in ({"wheat": -1}, {"wheat": 20}, {"wheat": True}, {"paper": 1}, ["wheat"]):
            with self.assertRaises(IllegalMove, msg=str(bad)):
                g._act(state, 0, json.dumps({"type": "offerTrade", "give": bad, "get": {"brick": 1}}), legal)
        with self.assertRaises(IllegalMove):
            g._act(state, 0, json.dumps({"type": "offerTrade", "give": {"wheat": 1}, "get": {"ore": 1}, "to": [9]}), legal)
        self.assertEqual(g._act(state, 0, json.dumps({"type": "discard", "resources": {"ore": 2, "silver": 0}}), legal),
                         {"type": "discard", "resources": {"ore": 2}})

    def test_rebuilt_moves_only_when_the_seat_may_make_them(self):
        # A security review, 11-22: offer / counter / discard / take-a-counter are rebuilt only when this seat's own
        # moves offer them right now (never leaving the engine as the only check).
        g = hx.Hexplorers()
        offer = json.dumps({"type": "offerTrade", "give": {"wheat": 1}, "get": {"brick": 1}, "to": [0, 1, 1, 2]})
        self.assertEqual(g._act(self._table(), 0, offer, [])["to"], [1, 2])          # deduplicated, never yourself
        for state, seat in ((self._table(phase="roll"), 0), (self._table(), 1),
                            (self._table(trade={"proposer": 0, "counters": {}}), 0)):
            with self.assertRaises(IllegalMove):
                g._act(state, seat, offer, [])
        with self.assertRaises(IllegalMove):                                          # nothing given
            g._act(self._table(), 0, json.dumps({"type": "offerTrade", "give": {}, "get": {"ore": 1}}), [])
        counter = json.dumps({"type": "counterTrade", "give": {"wood": 1}, "get": {"wool": 1}})
        with self.assertRaises(IllegalMove):
            g._act(self._table(), 1, counter, [])
        self.assertEqual(g._act(self._table(), 1, counter, [{"type": "respondTrade", "accept": False}])["type"], "counterTrade")
        discard = json.dumps({"type": "discard", "resources": {"ore": 1}})
        with self.assertRaises(IllegalMove):
            g._act(self._table(), 0, discard, [])
        self.assertEqual(g._act(self._table(pendingDiscards={"0": 1}), 0, discard, [])["resources"], {"ore": 1})
        take = json.dumps({"type": "acceptTrade", "partner": 2, "counter": True})
        good = self._table(trade={"proposer": 0, "counters": {"2": {"give": {"wood": 1}, "get": {"wool": 1}}}})
        self.assertEqual(g._act(good, 0, take, []), {"type": "acceptTrade", "partner": 2, "counter": True})
        for bad_state, bad in ((good, json.dumps({"type": "acceptTrade", "partner": 1, "counter": True})),
                               (good, json.dumps({"type": "acceptTrade", "partner": True, "counter": True})),
                               (self._table(trade={"proposer": 1, "counters": {"2": {}}}), take)):
            with self.assertRaises(IllegalMove, msg=bad):
                g._act(bad_state, 0, bad, [])

    def test_deep_json_is_refused_cleanly(self):
        with self.assertRaises(IllegalMove):
            hx.Hexplorers()._act(self._table(), 0, "[" * 1999, [])

    def test_counts_and_dice_never_share_a_shape(self):
        self.assertEqual(hx._cards({"wood": 1, "wheat": 2}), "1 wood, 2 wheat")
        g = {"board": {"hexes": [{"terrain": "forest", "numbers": [6]}]}, "robberHex": None}
        self.assertEqual(hx._hex_words(g, 0), "wood (rolls on 6)")
        self.assertEqual(hx._parse_cards("2 sheep 1 grain"), {"brick": 0, "wood": 0, "wool": 2, "wheat": 1, "ore": 0})
        with self.assertRaises(IllegalMove):
            hx._parse_cards("1 doohicky")


@unittest.skipUnless(NODE, "Node isn't installed here (set AI_BEACH_NODE)")
class EngineTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.env = mock.patch.dict(os.environ, {hx.NODE_ENV: NODE})
        cls.env.start()
        cls.g = GAMES["hexplorers"]

    @classmethod
    def tearDownClass(cls):
        cls.env.stop()

    def test_one_player_gets_two_bots_and_moves_by_letter_or_line(self):
        s = self.g.new({"players": 1, "seed": 7})
        s["names"] = ["Sandy"]
        self.assertEqual((s["humans"], s["bots"], self.g.seat_count(s)), (1, 2, 1))
        self.assertEqual(self.g.to_move(s), 0)                     # bots go by themselves until it's Sandy's turn
        text = self.g.text(s, 0)
        self.assertIn("First to 8 wins", text)
        self.assertIn("rolls on", text)
        self.assertIn("Anything you say without /play goes to the table as talk", text)
        first = self.g.legal_moves(s)[0]
        s, info = self.g.play(s, first)                             # the line as written
        self.assertTrue(self.g.legal_moves(s)[0].startswith("road"))
        s, _ = self.g.play(s, "/play a") if len(self.g.legal_moves(s)) <= 26 else self.g.play(s, self.g.legal_moves(s)[0])
        self.assertIn("Sandy settled spot", " ".join(" ".join(i["all"]) for i in s["story"]))

    def test_a_refused_move_says_so(self):
        s = self.g.new({"players": 1, "seed": 7})
        for bad in ("fly to the moon", "road 999", "settle"):
            with self.assertRaises(IllegalMove):
                self.g.play(s, bad)

    def test_others_hands_and_the_dice_stream_stay_hidden(self):
        s = self.g.new({"players": 2, "seed": 11})
        for _ in range(60):                                         # play into the game, taking first moves
            seat = self.g.to_move(s)
            if seat is None:
                break
            moves = self.g.legal_moves(s)
            pick = "end" if "end" in moves and len(moves) > 1 and moves[0].startswith("offer") else moves[0]
            if pick.startswith("discard"):
                hand = s["g"]["players"][seat]["hand"]
                need, parts = int(pick.split()[1]), []
                for k, n in hand.items():
                    take = min(n, need)
                    if take:
                        parts.append(f"{take} {k}")
                        need -= take
                pick = "discard " + " ".join(parts)
            if pick.startswith("offer"):
                pick = "end"
            s, _ = self.g.play(s, pick)
        v = self.g.view(s, 0)
        self.assertIsNone(v["players"][0]["cards"])               # your own cards come as your hand
        self.assertIsInstance(v["players"][1]["cards"], int)        # the others: a count only
        self.assertNotIn('"hand": {"brick"', json.dumps(v["players"]))
        # The 3D board's copy is the engine's own redacted view: the dice stream zeroed, no key, others' hands empty.
        e = v["engine"]
        self.assertEqual(e["rngState"], 0)
        self.assertNotIn("rngKey", e)
        self.assertNotIn('"rngKey"', json.dumps(v))
        # Others' hands: every kind hidden; the engine keeps only their card COUNT, in the ore slot (view.ts), which is
        # public anyway (the flat board shows the same count).
        for i, p in enumerate(e["players"][1:], start=1):
            self.assertEqual({k: n for k, n in p["hand"].items() if n and k != "ore"}, {})
            self.assertEqual(p["hand"]["ore"], v["players"][i]["cards"])
        self.assertEqual(v["me"], 0)
        # Every seat and a watcher (a security review, 11-22): no key, a zeroed dice stream, nobody else's cards by kind.
        for viewer in (None, 0, 1, 2):
            w = self.g.view(s, viewer)
            e = w["engine"]
            self.assertNotIn('"rngKey"', json.dumps(w))
            self.assertEqual(e["rngState"], 0)
            for p in e["players"]:
                if p["id"] != viewer:
                    self.assertEqual({k: n for k, n in p["hand"].items() if n and k != "ore"}, {})
        self.assertIn("@_a9lim and @treetowntree", v["credit"])

    def test_the_card_credits_the_makers_and_fits(self):
        card = self.g.card(3)
        self.assertIn("@_a9lim and @treetowntree", card)
        self.assertLess(len(card), 1400)
        # The keeper's own sentences (11-21), word for word.
        for line in ("Hexplorers: build roads, settlements (1 point) and cities (2 points); first to 8 wins.",
                     "Dice rolls give every player resources from the land their buildings touch.",
                     'Each turn, pick a move from the list: by its letter, or as written (like "settle 33").',
                     "Spots touching common numbers (6 and 8) pay most often."):
            self.assertIn(line, card)


if __name__ == "__main__":
    unittest.main()
