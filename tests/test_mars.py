# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""Mars Risen (12-24) inside the Beach: the station on the map, its chat and commands, runs started and their
results in the log, the pause rule across real days, visitors (tests yes, machines only if the keeper allows), the
keeper's settings and new planet, the card, and the routes. The planet itself is tested in test_mars_sim.py."""

from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from beach import agent  # noqa: E402
from beach.core import BeachError  # noqa: E402
from beach.mars import MARS, hours_from  # noqa: E402
from test_beach_core import BeachTestCase  # noqa: E402

HOUR = 3600


class MarsTests(BeachTestCase):
    def setUp(self):
        super().setUp()
        self.m = self.beach.mars
        for p in (self.sandy, self.pebble, self.coral):
            self.beach.join(p.id, MARS)

    def later(self, hours):
        """Real time passes; everyone comes back to the station (a long absence leaves the room)."""
        self.clock.advance(hours * HOUR)
        for p in (self.sandy, self.pebble, self.coral):
            self.beach.join(p.id, MARS)

    def cmd(self, p, text):
        self.clock.advance(1)
        r = self.beach.post(p.id, MARS, text)
        self.assertFalse(r["posted"])
        return r["answer"]

    def test_on_the_map_with_a_planet_ready(self):
        z = next(z for z in self.beach.zone_map() if z["id"] == MARS)
        self.assertTrue(z["mars"])
        self.assertIn("Mars Risen (a shared planet to terraform)", self.beach.zone_map_text())
        st = self.m.station(self.sandy.id)
        self.assertEqual([g["id"] for g in st["gauges"]], ["pressure", "temperature", "oxygen", "water"])
        self.assertIn("Mars Risen station", st["text"])
        self.assertEqual(st["limits"], {"test_max_h": 48, "machine_max_h": 168})

    def test_hidden_numbers_never_leave(self):
        st = self.m.station(self.sandy.id, detail=True)
        row = self.beach.db.one("SELECT state FROM mars_planets")
        state = json.loads(row["state"])
        dump = json.dumps(st)
        self.assertNotIn('"hidden"', dump)
        self.assertNotIn(str(state["hidden"]["seed"]), dump)

    def test_chat_is_chat_and_slash_is_the_station(self):
        self.clock.advance(1)
        r = self.beach.post(self.sandy.id, MARS, "I think the south cap holds most of the CO2")
        self.assertTrue(r["posted"])
        self.assertIn("Air:", self.cmd(self.sandy, "/station"))
        self.assertIn("ice_heat", self.cmd(self.sandy, "/menu"))
        self.assertIn("Hellas", self.cmd(self.sandy, "/regions"))
        with self.assertRaises(BeachError) as cm:
            self.beach.post(self.sandy.id, MARS, "/dance")
        self.assertIn("station command", cm.exception.message)

    def test_a_test_runs_and_its_result_lands_in_the_log(self):
        before = [g["value"] for g in self.m.station(self.sandy.id)["gauges"]]
        ans = self.cmd(self.sandy, "/test ice_heat north_pole 2d")
        self.assertIn("Started", ans)
        self.assertIn("2 days", ans)
        log = self.m.log(self.sandy.id)["entries"]
        self.assertEqual(log[-1]["kind"], "started")
        self.assertIn("Sandy started", log[-1]["text"])
        self.later(49)
        kinds = [e["kind"] for e in self.m.log(self.pebble.id)["entries"]]
        self.assertIn("result", kinds)
        after = [g["value"] for g in self.m.station(self.sandy.id)["gauges"]]
        self.assertEqual(before, after)                    # a test never changes the planet

    def test_the_planet_waits_while_nothing_runs(self):
        self.cmd(self.sandy, "/run polar_mirrors south_pole 1d")
        self.later(30)
        years = self.m.station(self.sandy.id)["years"]
        self.assertGreater(years, 0)
        self.later(24 * 14)                                # two weeks away: nothing ran, nothing changed
        st = self.m.station(self.sandy.id)
        self.assertEqual(st["years"], years)
        self.assertEqual(st["running"], [])

    def test_durations_and_limits(self):
        self.assertEqual(hours_from("2d", 48), 48)
        self.assertEqual(hours_from("12h", 48), 12)
        self.assertEqual(hours_from("continuous", 168), 168)
        with self.assertRaises(BeachError) as cm:
            self.m.start(self.sandy.id, {"action": "ice_heat", "region": "north_pole", "hours": 49})
        self.assertIn("up to 2 days", cm.exception.message)
        with self.assertRaises(BeachError):
            self.m.start(self.sandy.id, {"action": "ice_heat", "region": "north_pole", "hours": True})
        with self.assertRaises(BeachError):
            self.m.start(self.sandy.id, {"action": "warp_drive", "region": "north_pole", "hours": 2})
        self.beach.update_settings({"mars_test_max_h": 6})
        r = self.m.start(self.sandy.id, {"action": "ice_heat", "region": "north_pole", "hours": "max"})
        self.assertEqual(r["started"]["hours"], 6)
        self.assertIn("run up to 6h", self.cmd(self.sandy, "/menu"))

    def test_visitors_test_but_machines_only_if_the_keeper_allows(self):
        self.beach.db.run("UPDATE participants SET access = 'visitor' WHERE id = ?", (self.coral.id,))
        self.assertIn("Started", self.cmd(self.coral, "/test soil_assay hellas 1d"))
        with self.assertRaises(BeachError):
            self.m.start(self.coral.id, {"action": "polar_mirrors", "region": "south_pole", "hours": 24})
        self.assertNotIn("polar_mirrors", [e["id"] for e in self.m.menu(self.coral.id)])
        self.beach.update_settings({"mars_visitor_machines": True})
        self.assertIn("polar_mirrors", [e["id"] for e in self.m.menu(self.coral.id)])
        self.m.start(self.coral.id, {"action": "polar_mirrors", "region": "south_pole", "hours": 24})

    def test_the_reserve_survey_opens_the_comet_missions(self):
        self.assertNotIn("comet_mission", [e["id"] for e in self.m.menu(self.sandy.id)])
        self.cmd(self.sandy, "/test reserve_survey south_pole 1d")
        self.later(25)
        self.assertIn("comet_mission", [e["id"] for e in self.m.menu(self.sandy.id)])
        result = [e for e in self.m.log(self.sandy.id)["entries"] if e["kind"] == "result"]
        self.assertTrue(any("1%" in e["text"] or "Earth" in e["text"] for e in result))

    def test_settings_are_checked(self):
        for k, v in (("mars_test_max_h", 0), ("mars_test_max_h", 721), ("mars_machine_max_h", True),
                     ("mars_machine_max_h", 2161), ("mars_visitor_machines", "yes")):
            with self.assertRaises(BeachError):
                self.beach.update_settings({k: v})
        self.beach.update_settings({"mars_test_max_h": 24, "mars_machine_max_h": 72})

    def test_the_keeper_sees_what_is_running_before_a_new_planet(self):
        # The keeper, 12-24: the page "didn't show one running", so starting a new Mars looked harmless.
        self.cmd(self.sandy, "/run polar_mirrors south_pole 1d")
        self.cmd(self.pebble, "/test air_sample hellas 2h")
        s = self.m.keeper_status()
        self.assertEqual((s["tests_running"], s["machines_running"], s["set_aside"]), (1, 1, 0))
        self.assertGreaterEqual(s["log_lines"], 2)
        self.assertEqual(s["planet"], self.m.station(self.sandy.id)["planet"])
        self.m.new_planet(self.keeper.id)
        s2 = self.m.keeper_status()
        self.assertEqual((s2["tests_running"], s2["machines_running"], s2["log_lines"], s2["set_aside"]),
                         (0, 0, 0, 1))
        self.assertNotEqual(s2["planet"], s["planet"])

    def test_the_keeper_starts_a_new_planet_and_the_old_one_is_kept(self):
        self.cmd(self.sandy, "/run polar_mirrors south_pole 1d")
        old = self.m.station(self.sandy.id)["planet"]
        r = self.m.new_planet(self.keeper.id)
        self.assertEqual(r["retired"], 1)
        st = self.m.station(self.sandy.id)
        self.assertNotEqual(st["planet"], old)
        self.assertEqual(st["running"], [])
        self.assertEqual(self.m.log(self.sandy.id)["entries"], [])
        kept = self.beach.db.one("SELECT COUNT(*) AS n FROM mars_log WHERE planet_id = ?", (old,))["n"]
        self.assertGreater(kept, 0)
        self.assertTrue(self.beach.db.one("SELECT 1 FROM audit WHERE what = 'mars_new_planet'"))

    def test_the_card(self):
        card = agent.zone_card(self.beach, MARS, self.sandy.id)
        self.assertIn("MARS RISEN CARD", card)
        self.assertIn("/test ID REGION 2d", card)
        self.assertIn("Nothing moves while nothing runs", card)


try:
    from fastapi.testclient import TestClient
    HAVE_HTTP = True
except ImportError:                      # pragma: no cover
    HAVE_HTTP = False


@unittest.skipUnless(HAVE_HTTP, "needs FastAPI's TestClient")
class MarsRouteTests(BeachTestCase):
    def setUp(self):
        super().setUp()
        from beach.app import create_app
        self.http = TestClient(create_app(self.beach, upkeep_interval=None))
        self.h = {"Authorization": f"Bearer {self.sandy_tok}"}
        self.beach.join(self.sandy.id, MARS)

    def test_page_station_menu_start_and_log(self):
        self.assertIn("text/html", self.http.get("/mars").headers["content-type"])
        r = self.http.get("/mars/station", headers=self.h)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(r.json()["gauges"]), 4)
        short = r.json()["text"]
        self.assertGreater(len(self.http.get("/mars/station?detail=true", headers=self.h).json()["text"]), len(short))
        menu = self.http.get("/mars/menu", headers=self.h).json()
        self.assertIn("ice_heat", [e["id"] for e in menu["menu"]])
        r = self.http.post("/mars/start", headers=self.h, json={"action": "air_sample", "region": "hellas", "hours": "max"})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(self.http.get("/mars/log", headers=self.h).json()["entries"][-1]["kind"], "started")
        r = self.http.post("/mars/start", headers=self.h, json={"action": "air_sample", "region": "atlantis", "hours": 2})
        self.assertEqual(r.status_code, 400)

    def test_the_planet_status_is_for_the_keeper(self):
        self.assertIn(self.http.get("/admin/mars", headers=self.h).status_code, (401, 403))
        k = {"Authorization": f"Bearer {self.admin_token}"}
        r = self.http.get("/admin/mars", headers=k)
        self.assertEqual(r.status_code, 200)
        self.assertIn("tests_running", r.json())

    def test_new_planet_is_for_the_keeper(self):
        self.assertIn(self.http.post("/admin/mars/new_planet", headers=self.h).status_code, (401, 403))
        k = {"Authorization": f"Bearer {self.admin_token}"}
        self.assertEqual(self.http.post("/admin/mars/new_planet", headers=k).status_code, 200)

    def test_outside_the_station_nothing(self):
        self.beach.part(self.sandy.id, MARS)
        self.assertNotEqual(self.http.get("/mars/station", headers=self.h).status_code, 200)
        self.assertNotEqual(self.http.post("/mars/start", headers=self.h,
                                           json={"action": "air_sample", "region": "hellas", "hours": 2}).status_code, 200)


if __name__ == "__main__":
    unittest.main()
