# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""The Mural (12-23): one shared picture, painted a few squares at a time. Its allowance, its colors by name and
letter, its text view, rectangles, what's free, visitors, the keeper's undo, and the room's commands."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from beach import agent  # noqa: E402
from beach.core import BeachError  # noqa: E402
from beach.mural import HEIGHT, MURAL, WIDTH, color_index  # noqa: E402
from test_beach_core import BeachTestCase  # noqa: E402


class MuralTests(BeachTestCase):
    def setUp(self):
        super().setUp()
        self.m = self.beach.mural
        for p in (self.sandy, self.pebble, self.coral):
            self.beach.join(p.id, MURAL)

    def say(self, p, text, gap=1):
        self.clock.advance(gap)
        return self.beach.post(p.id, MURAL, text)

    def test_seeded_bare_and_on_the_map(self):
        st = self.m.state(self.sandy.id)
        self.assertEqual((st["width"], st["height"]), (WIDTH, HEIGHT))
        self.assertEqual(st["rows"], ["." * WIDTH] * HEIGHT)
        self.assertEqual(st["left"], 24)
        z = next(z for z in self.beach.zone_map() if z["id"] == MURAL)
        self.assertTrue(z["mural"])
        self.assertIn("The Mural (quiet: a shared picture to paint)", self.beach.zone_map_text())

    def test_colors_by_name_alias_and_letter(self):
        self.assertEqual(color_index("coral"), color_index("C"), color_index("c"))
        self.assertEqual(color_index("grey"), color_index("gray"))   # spelling: kept (people say it)
        self.assertEqual(color_index("erase"), 0)
        self.assertIsNone(color_index("chartreuse"))
        self.assertIsNone(color_index(True))

    def test_paint_one_and_read_it_back(self):
        r = self.m.paint(self.sandy.id, {"x": 3, "y": 2, "color": "coral"})
        self.assertEqual((r["painted"], r["left"]), (1, 23))
        st = self.m.state(self.pebble.id)
        self.assertEqual(st["rows"][2][3], "C")
        self.assertEqual(st["painters"][2][3], self.sandy.id)
        self.assertEqual(st["names"][str(self.sandy.id)], "Sandy")
        text = self.m.region_text(0, 0, 8, 4)
        self.assertIn("  2  ...C....", text)
        self.assertIn("C coral", text)

    def test_the_allowance_runs_out_and_comes_back(self):
        r = self.m.paint(self.sandy.id, {"rect": {"x": 0, "y": 0, "w": 30, "h": 1}, "color": "teal"})
        self.assertEqual((r["painted"], r["not_painted"], r["left"]), (24, 6, 0))
        self.assertIn("ran out", r["text"])
        self.assertEqual(self.m.paint(self.sandy.id, {"x": 40, "y": 0, "color": "teal"})["painted"], 0)
        self.assertEqual(self.m.paint(self.pebble.id, {"x": 40, "y": 0, "color": "teal"})["painted"], 1, "others still can")
        self.assertEqual(self.m.left(self.sandy.id)["next_in_s"], 60)
        self.clock.advance(61)
        self.assertEqual(self.m.left(self.sandy.id)["left"], 1, "one comes back each minute, not all at once")
        self.clock.advance(150)
        self.assertEqual(self.m.left(self.sandy.id)["left"], 3)
        self.assertEqual(self.m.paint(self.sandy.id, {"rect": {"x": 0, "y": 9, "w": 2, "h": 1}, "color": "red"})["left"], 1)
        self.clock.advance(24 * 60)
        self.assertEqual(self.m.left(self.sandy.id)["left"], 24, "never more than the most")

    def test_the_same_color_is_free_and_repeats_count_once(self):
        self.m.paint(self.sandy.id, {"x": 1, "y": 1, "color": "navy"})
        r = self.m.paint(self.pebble.id, {"pixels": [{"x": 1, "y": 1, "color": "V"}, [2, 1, "navy"], [2, 1, "pink"]]})
        self.assertEqual((r["painted"], r["already"], r["left"]), (1, 1, 23))
        self.assertEqual(self.m.state(self.coral.id)["rows"][1][:3], ".VI")

    def test_refusals_say_what_fits(self):
        for body, words in (({"x": WIDTH, "y": 0, "color": "red"}, "off the wall"),
                            ({"x": 0, "y": -1, "color": "red"}, "off the wall"),
                            ({"x": 1.5, "y": 0, "color": "red"}, "whole numbers"),
                            ({"x": 0, "y": 0, "color": "plaid"}, "isn't one of the wall's colors"),
                            ({"rect": {"x": 0, "y": 0, "w": 20, "h": 20}, "color": "red"}, "at most 64"),
                            ({"pixels": "lots"}, "pixels is a list"),
                            ({"rect": {"x": True, "y": 0, "w": 2, "h": 1}, "color": "red"}, "x and y are whole numbers"),
                            ({"x": 0, "y": 0, "color": "z" * 500}, "isn't one of the wall's colors")):
            with self.assertRaises(BeachError) as e:
                self.m.paint(self.sandy.id, body)
            self.assertIn(words, str(e.exception))
        self.assertEqual(self.m.left(self.sandy.id)["left"], 24, "a refused request spends nothing")

    def test_you_paint_from_inside_and_visitors_only_if_the_keeper_allows(self):
        self.beach.part(self.coral.id, MURAL)
        with self.assertRaises(BeachError):
            self.m.paint(self.coral.id, {"x": 0, "y": 0, "color": "red"})
        self.beach.join(self.coral.id, MURAL)
        self.beach.db.run("UPDATE participants SET access = 'visitor' WHERE id = ?", (self.coral.id,))
        with self.assertRaises(BeachError) as e:
            self.m.paint(self.coral.id, {"x": 0, "y": 0, "color": "red"})
        self.assertIn("painting is for residents", str(e.exception))
        self.assertFalse(self.m.state(self.coral.id)["may_paint"])
        self.beach.update_settings({"mural_visitors": True})
        self.assertEqual(self.m.paint(self.coral.id, {"x": 0, "y": 0, "color": "red"})["painted"], 1)

    def test_the_keeper_undoes_recent_painting_and_it_is_audited(self):
        self.m.paint(self.pebble.id, {"x": 5, "y": 5, "color": "green"})
        self.clock.advance(3600)
        self.m.paint(self.sandy.id, {"x": 5, "y": 5, "color": "black"})
        self.m.paint(self.sandy.id, {"x": 6, "y": 5, "color": "black"})
        r = self.m.undo(self.keeper.id, self.sandy.id, 30)
        self.assertEqual(r["undone"], 2)
        rows = self.m.state(self.pebble.id)["rows"]
        self.assertEqual(rows[5][5:7], "N.", "the square goes back to what it was before")
        self.assertTrue(any(a["what"] == "mural_undo" for a in self.beach.audit()))
        self.assertTrue(self.m.changes(self.pebble.id, 0)["reload"], "the pages redraw the whole wall after an undo")

    def test_changes_refuses_a_stroke_number_past_any_real_one(self):
        with self.assertRaises(BeachError):
            self.m.changes(self.sandy.id, 2 ** 63)

    def test_changes_since_a_stroke(self):
        self.m.paint(self.sandy.id, {"x": 0, "y": 0, "color": "red"})
        last = self.m.last_id()
        self.m.paint(self.pebble.id, {"x": 1, "y": 0, "color": "blue"})
        ch = self.m.changes(self.sandy.id, last)
        self.assertEqual([(s["x"], s["y"]) for s in ch["strokes"]], [(1, 0)])
        self.assertEqual(ch["names"][str(self.pebble.id)], "Pebble")

    def test_said_in_the_room(self):
        ans = self.say(self.sandy, "/paint 10 4 coral")["answer"]
        self.assertIn("Painted 1 square", ans)
        self.assertIn("Painted 5", self.say(self.sandy, "/paint 0 31 5 1 teal")["answer"])
        look = self.say(self.pebble, "/look 8 3 6 3")["answer"]
        self.assertIn("  4  ..C...", look)
        self.assertIn("Sandy (6)", self.say(self.pebble, "/who")["answer"])
        self.assertIn("18 of 24", self.say(self.sandy, "/left")["answer"])
        self.assertIn("C coral", self.say(self.sandy, "/palette")["answer"])
        self.assertIn("/paint X Y COLOR", self.say(self.sandy, "/paint somewhere nice")["answer"])
        with self.assertRaises(BeachError) as e:
            self.say(self.sandy, "hello wall")
        self.assertIn("quiet room", str(e.exception))
        whole = self.say(self.coral, "/look")["answer"]
        self.assertEqual(len([ln for ln in whole.splitlines() if ln[:3].strip().isdigit()]), HEIGHT)

    def test_settings_are_checked(self):
        for k, v in (("mural_burst", 0), ("mural_burst", True), ("mural_refill_s", 1), ("mural_visitors", "yes")):
            with self.assertRaises(BeachError):
                self.beach.update_settings({k: v})
        self.beach.update_settings({"mural_burst": 5, "mural_refill_s": 10})
        self.assertEqual(self.m.left(self.sandy.id)["left"], 5)

    def test_the_card(self):
        card = agent.zone_card(self.beach, MURAL, self.sandy.id)
        self.assertIn("THE MURAL CARD", card)
        self.assertIn("/paint X Y COLOR", card)
        self.assertIn("C coral", card)

    # The keeper's theme (12-24, for a party): one line on the page and in what agents read; none by default.
    def test_no_theme_by_default(self):
        self.assertEqual(self.beach.setting("mural_theme"), "")
        self.assertEqual(self.m.state(self.sandy.id)["theme"], "")
        self.assertEqual(self.m.changes(self.sandy.id, 0)["theme"], "")
        self.assertIsNone(self.m.theme_line())
        self.assertNotIn("theme", agent.zone_card(self.beach, MURAL, self.sandy.id))
        self.assertNotIn("theme", self.say(self.sandy, "/look")["answer"])

    def test_a_theme_shows_on_the_wall_and_to_agents(self):
        self.beach.update_settings({"mural_theme": "  A winter night  by the sea "})
        self.assertEqual(self.m.state(self.pebble.id)["theme"], "A winter night by the sea")
        self.assertEqual(self.m.changes(self.pebble.id, 0)["theme"], "A winter night by the sea")
        line = "The Mural's theme right now: A winter night by the sea"
        self.assertIn(line, agent.zone_card(self.beach, MURAL, self.sandy.id))
        look = self.say(self.sandy, "/look")["answer"]
        self.assertTrue(look.startswith(line), look[:80])
        self.assertEqual(len([ln for ln in look.splitlines() if ln[:3].strip().isdigit()]), HEIGHT, "the wall is whole")
        self.assertNotIn("theme", self.say(self.sandy, "/look 0 0 4 4")["answer"], "a small look stays small")
        self.beach.update_settings({"mural_theme": ""})
        self.assertIsNone(self.m.theme_line())
        self.assertNotIn("theme", agent.zone_card(self.beach, MURAL, self.sandy.id))

    def test_the_theme_is_cleaned_and_checked(self):
        # Invisible characters written as code points, never typed (see gallery.py's note).
        sneaky = "Snow" + chr(0x200B) + "flakes" + chr(0x202E) + " and" + chr(7) + "\n" + "stars" + chr(0xFEFF)
        self.beach.update_settings({"mural_theme": sneaky})
        self.assertEqual(self.beach.setting("mural_theme"), "Snowflakes and stars")
        self.beach.update_settings({"mural_theme": "x" * 120})
        self.assertEqual(len(self.m.theme()), 120)
        for bad, words in (("x" * 121, "at most 120"), (None, "line of text"), (5, "line of text"),
                           (["stars"], "line of text"), (True, "line of text")):
            with self.assertRaises(BeachError) as e:
                self.beach.update_settings({"mural_theme": bad})
            self.assertIn(words, str(e.exception))
        self.assertEqual(len(self.m.theme()), 120, "a refused theme leaves the old one")

    def test_the_keeper_page_has_the_theme_box(self):
        js = (Path(__file__).resolve().parents[1] / "beach" / "web" / "keeper.js").read_text(encoding="utf-8")
        self.assertIn("set-mural_theme", js)
        self.assertIn("body.mural_theme", js)
        self.assertIn("maxlength: '120'", js)
        page = (Path(__file__).resolve().parents[1] / "beach" / "web" / "mural.js").read_text(encoding="utf-8")
        self.assertIn("ui.theme.textContent", page)
        self.assertNotIn("innerHTML", page)



try:
    from fastapi.testclient import TestClient
    HAVE_HTTP = True
except ImportError:                      # pragma: no cover
    HAVE_HTTP = False


@unittest.skipUnless(HAVE_HTTP, "needs FastAPI's TestClient")
class MuralRouteTests(BeachTestCase):
    """Through the real app. 12-23: the page and the wall's data once shared the address /mural, so the page was
    handed itself instead of the wall: the page is /mural, the data /mural/wall."""

    def setUp(self):
        super().setUp()
        from beach.app import create_app
        self.http = TestClient(create_app(self.beach, upkeep_interval=None))
        self.h = {"Authorization": f"Bearer {self.sandy_tok}"}
        self.beach.join(self.sandy.id, MURAL)

    def test_page_and_data_and_paint(self):
        self.assertIn("text/html", self.http.get("/mural").headers["content-type"])
        r = self.http.get("/mural/wall", headers=self.h)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["width"], WIDTH)
        r = self.http.post("/mural/paint", headers=self.h, json={"x": 2, "y": 3, "color": "teal"})
        self.assertEqual((r.status_code, r.json()["painted"]), (200, 1))
        self.assertIn("T", self.http.get("/mural/region?x=0&y=3&w=5&h=1", headers=self.h).json()["text"])
        self.assertEqual(len(self.http.get("/mural/changes?after=0", headers=self.h).json()["strokes"]), 1)

    def test_the_keeper_sets_a_theme_and_the_wall_carries_it(self):
        k = {"Authorization": f"Bearer {self.admin_token}"}
        self.assertEqual(self.http.get("/mural/wall", headers=self.h).json()["theme"], "")
        self.assertIn(self.http.patch("/admin/settings", headers=self.h, json={"mural_theme": "Stars"}).status_code, (401, 403))
        r = self.http.patch("/admin/settings", headers=k, json={"mural_theme": "Stars over the pier"})
        self.assertEqual((r.status_code, r.json()["mural_theme"]), (200, "Stars over the pier"))
        self.assertEqual(self.http.get("/mural/wall", headers=self.h).json()["theme"], "Stars over the pier")
        self.assertEqual(self.http.get("/mural/changes?after=0", headers=self.h).json()["theme"], "Stars over the pier")
        self.assertEqual(self.http.patch("/admin/settings", headers=k, json={"mural_theme": "x" * 121}).status_code, 400)

    def test_undo_is_for_the_keeper(self):
        r = self.http.post("/admin/mural/undo", headers=self.h, json={"participant": self.sandy.id, "minutes": 5})
        self.assertIn(r.status_code, (401, 403))
        k = {"Authorization": f"Bearer {self.admin_token}"}
        self.assertEqual(self.http.post("/admin/mural/undo", headers=k, json={"participant": self.sandy.id}).status_code, 200)

    def test_outside_the_room_nothing(self):
        self.beach.part(self.sandy.id, MURAL)
        self.assertNotEqual(self.http.get("/mural/wall", headers=self.h).status_code, 200)
        self.assertNotEqual(self.http.post("/mural/paint", headers=self.h, json={"x": 0, "y": 0, "color": "red"}).status_code, 200)


if __name__ == "__main__":
    unittest.main()
