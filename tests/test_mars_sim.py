# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""Mars Risen's planet: today's Mars, hidden numbers stay hidden, tests never move the planet, the pause rule, run
limits and refusals, the CO2 limit and comets, impacts, better-then-worse, short text, determinism, no mutation."""

from __future__ import annotations

import copy
import json
import math
import random
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from beach import mars_sim as m  # noqa: E402

MT, MM = 48, 168          # the default maximum test and machine runs (keeper settings)


def run(s, action, region, hours, who="Kelp", **kw):
    return m.start(s, action, region, hours, who, MT, MM, **kw)


def gauges(s):
    return {g["id"]: g["value"] for g in m.view(s)["gauges"]}


def hidden_leaves(h):
    for v in h.values():
        if isinstance(v, dict):
            yield from hidden_leaves(v)
        else:
            yield v


def survey(s):
    s, _ = run(s, "reserve_survey", "hellas", 1)
    s, ev = m.catch_up(s, 1)
    return s, ev


class StartingPlanet(unittest.TestCase):
    def test_today_s_mars(self):
        s = m.new_planet(5)
        g = gauges(s)
        self.assertAlmostEqual(g["pressure"], 0.63, delta=0.02)        # about 636 Pa
        self.assertAlmostEqual(g["temperature"], -59, delta=0.5)        # NASA: about 214 K
        p = s["planet"]
        self.assertAlmostEqual(p["co2"] / m._pressure(p), 0.95, delta=0.01)
        self.assertAlmostEqual(p["o2"] / m._pressure(p) * 100, 0.13, delta=0.005)
        self.assertEqual(g["water"], 0)
        for r in s["regions"].values():
            self.assertTrue(0.2 <= r["perchlorate"] <= 0.7)              # a few tenths of a percent
        self.assertTrue(0.95 <= s["hidden"]["co2_total"] <= 1.35)
        self.assertEqual(s["runs"], [])
        self.assertTrue(all(v is None for v in s["milestones"].values()))
        json.dumps(s)

    def test_regions_are_real_places_with_hellas_thickest(self):
        ids = [r["id"] for r in m.REGIONS]
        self.assertEqual(ids, ["north_pole", "south_pole", "hellas", "argyre", "tharsis", "valles", "utopia",
                               "arabia"])
        f = {r["id"]: r["pressure_factor"] for r in m.REGIONS}
        self.assertEqual(max(f, key=f.get), "hellas")
        self.assertEqual(min(f, key=f.get), "tharsis")
        for r in m.REGIONS:
            for nb in r["neighbors"]:
                self.assertIn(r["id"], m.REGION[nb]["neighbors"])

    def test_hidden_numbers_never_show(self):
        s = m.new_planet(271828182845)
        # a busy state too: runs, results, a comet in flight
        s, _ = survey(s)
        s, _ = run(s, "polar_mirrors", "south_pole", 30)
        s, _ = run(s, "comet_mission", "hellas", 20)
        s, _ = run(s, "ice_heat", "south_pole", 3)
        s, _ = run(s, "gas_chamber", "arabia", 2)
        s, _ = m.catch_up(s, 5)
        outs = [json.dumps(m.view(s)), json.dumps(m.view(s, detail=True)), m.text(s), m.text(s, detail=True),
                m.menu_text(m.available(s, True, True))]
        blob = "\n".join(outs)
        self.assertNotIn(str(s["hidden"]["seed"]), blob)
        for v in hidden_leaves(s["hidden"]):
            self.assertNotIn(repr(v), blob, f"hidden value {v!r} shows")
        self.assertNotIn('"hidden"', blob)

    def test_random_seed_is_48_bits(self):
        s = m.new_planet()
        self.assertTrue(0 <= s["hidden"]["seed"] < 2 ** 48)


class TestsAreSafe(unittest.TestCase):
    def test_tests_never_change_the_planet(self):
        s = m.new_planet(9)
        before_planet, before_g = copy.deepcopy(s["planet"]), gauges(s)
        for a, r in (("ice_heat", "north_pole"), ("dust_field", "tharsis"), ("gas_chamber", "hellas"),
                     ("algae_dome", "valles"), ("soil_assay", "utopia"), ("air_sample", "arabia"),
                     ("reserve_survey", "argyre")):
            s, _ = run(s, a, r, 10)
        s, ev = m.catch_up(s, 100)
        self.assertEqual(gauges(s), before_g)
        self.assertEqual(s["planet"], before_planet)
        self.assertEqual(sum(1 for e in ev if e["kind"] == "result"), 7)
        self.assertEqual(s["clock"], 10.0)
        self.assertEqual(m.view(s)["years"], 0)

    def test_results_read_like_field_reports(self):
        s = m.new_planet(4)
        s, _ = run(s, "ice_heat", "south_pole", 24)
        s, ev = m.catch_up(s, 24)
        res = [e for e in ev if e["kind"] == "result"][0]
        self.assertIn("1 day", res["text"])
        self.assertIn("3 Mars years", res["text"])
        self.assertRegex(res["text"], r"\d")
        self.assertEqual(res["who"], "Kelp")
        self.assertEqual(res["region"], "south_pole")


class PauseRule(unittest.TestCase):
    def test_nothing_running_nothing_changes(self):
        s = m.new_planet(1)
        s2, ev = m.catch_up(s, 1000)
        self.assertEqual(s2, s)
        self.assertEqual(ev, [])

    def test_stops_at_the_last_run_s_end(self):
        s = m.new_planet(1)
        s, _ = run(s, "polar_mirrors", "south_pole", 5)
        s, _ = run(s, "gas_factory", "hellas", 3)
        s, ev = m.catch_up(s, 100)
        self.assertEqual(s["clock"], 5.0)
        self.assertEqual(s["runs"], [])
        self.assertAlmostEqual(m.view(s)["years"], 5 * m.YEARS_PER_HOUR, places=6)
        self.assertEqual(ev[-1]["kind"], "note")
        self.assertIn("waits", ev[-1]["text"])
        kinds = [e["kind"] for e in ev]
        self.assertEqual(kinds.count("stopped"), 2)
        later, ev2 = m.catch_up(s, 500)
        self.assertEqual(later, s)
        self.assertEqual(ev2, [])

    def test_partial_catch_up_and_events_use_the_clock(self):
        s = m.new_planet(2)
        s, r = run(s, "nanorod_factory", "arabia", 10)
        self.assertEqual(r["ends_at"], 10.0)
        s, _ = m.catch_up(s, 4.5)
        self.assertAlmostEqual(s["clock"], 4.5)
        self.assertAlmostEqual(m.view(s)["running"][0]["hours_left"], 5.5)
        s, ev = m.catch_up(s, 20)
        stop = [e for e in ev if e["kind"] == "stopped"][0]
        self.assertEqual(stop["at"], 10.0)

    def test_one_real_day_is_about_three_mars_years(self):
        self.assertAlmostEqual(m.YEARS_PER_HOUR * 24, 3.0)


class LimitsAndRefusals(unittest.TestCase):
    def setUp(self):
        self.s = m.new_planet(3)

    def refused(self, *args, **kw):
        with self.assertRaises(m.Refusal) as cm:
            run(self.s, *args, **kw)
        self.assertTrue(cm.exception.message)
        return cm.exception.message

    def test_bad_action_lists_some_good_ones(self):
        msg = self.refused("death_ray", "hellas", 2)
        self.assertIn("ice_heat", msg)

    def test_bad_region(self):
        self.assertIn("north_pole", self.refused("polar_mirrors", "hellas", 2))
        self.assertIn("hellas", self.refused("air_sample", "atlantis", 2))
        self.refused("air_sample", None, 2)

    def test_hours(self):
        self.refused("air_sample", "hellas", 0)
        self.refused("air_sample", "hellas", MT + 1)
        self.refused("gas_factory", "hellas", MM + 1)
        self.refused("gas_factory", "hellas", float("nan"))
        self.refused("gas_factory", "hellas", True)
        self.refused("gas_factory", "hellas", "soon")
        s, r = run(self.s, "gas_factory", "hellas", MM)               # "continuous" = the maximum
        self.assertEqual(r["hours"], MM)
        s, r = run(self.s, "air_sample", "hellas", "2d")
        self.assertEqual(r["hours"], 48)

    def test_locked_until_unlocked(self):
        for a in ("comet_mission", "algae_farm", "soil_microbes", "comet_track"):
            self.refused(a, "hellas", 2)
        ids = {e["id"] for e in m.available(self.s, True, False)}
        self.assertFalse(ids & {"comet_mission", "algae_farm", "soil_microbes", "comet_track"})

    def test_visitors_run_tests_but_machines_only_with_the_switch(self):
        ids = {e["id"] for e in m.available(self.s, False, False)}
        self.assertIn("air_sample", ids)
        self.assertNotIn("polar_mirrors", ids)
        self.refused("polar_mirrors", "south_pole", 2, who_is_resident=False)
        run(self.s, "air_sample", "hellas", 2, who_is_resident=False)
        s, r = run(self.s, "polar_mirrors", "south_pole", 2, who_is_resident=False, visitors_may_run_machines=True)
        self.assertEqual(r["kind"], "machine")
        self.assertIn("polar_mirrors", {e["id"] for e in m.available(self.s, False, True)})

    def test_three_of_one_machine_and_twelve_in_all(self):
        s = self.s
        for _ in range(3):
            s, _ = run(s, "gas_factory", "hellas", 5)
        with self.assertRaises(m.Refusal):
            run(s, "gas_factory", "arabia", 5)
        for _ in range(3):
            s, _ = run(s, "nanorod_factory", "valles", 5)
        for _ in range(3):
            s, _ = run(s, "polar_mirrors", "south_pole", 5)
        for a in ("air_sample", "soil_assay", "algae_dome"):      # tests: one of each at a time (12-24)
            s, _ = run(s, a, "valles", 5)
        self.assertEqual(len(s["runs"]), 12)
        with self.assertRaises(m.Refusal) as cm:
            run(s, "dust_field", "valles", 5)
        self.assertIn("12", cm.exception.message)

    def test_run_dict(self):
        s, r = run(self.s, "polar_mirrors", "Planum Australe", 30, who="Sandy")
        for k in ("id", "action", "kind", "name", "region", "region_name", "who", "hours", "ends_at", "text"):
            self.assertIn(k, r)
        self.assertEqual((r["action"], r["kind"], r["name"], r["region"], r["region_name"], r["who"]),
                         ("polar_mirrors", "machine", "Polar mirrors", "south_pole", "Planum Australe", "Sandy"))
        self.assertEqual(r["ends_at"], 30.0)

    def test_menu(self):
        txt = m.menu_text(m.available(self.s, True, False))
        self.assertIn("ice_heat", txt)
        self.assertIn("/test ice_heat north_pole 2d", txt)
        self.assertIn("/run polar_mirrors south_pole 5d", txt)
        self.assertNotIn("comet_mission", txt)


class ReserveAndComets(unittest.TestCase):
    def test_survey_finds_the_limit_and_unlocks_comets(self):
        s = m.new_planet(6)
        s, ev = survey(s)
        res = [e for e in ev if e["kind"] == "result"][0]["text"]
        self.assertIn("Jakosky and Edwards (2018)", res)
        self.assertIn("1% of Earth's", res)
        self.assertIn("comet_mission", res)
        ids = {e["id"] for e in m.available(s, True, False)}
        self.assertIn("comet_mission", ids)
        self.assertNotIn("comet_track", ids)
        s, _ = run(s, "comet_mission", "hellas", 50)
        self.assertIn("comet_track", {e["id"] for e in m.available(s, True, False)})
        self.assertEqual(len(m.view(s)["comet_in_flight"]), 1)

    def test_without_comets_pressure_stalls(self):
        plan = [("polar_mirrors", "south_pole"), ("polar_mirrors", "south_pole"), ("polar_mirrors", "north_pole"),
                ("dust_spreaders", "south_pole"), ("gas_factory", "hellas"), ("nanorod_factory", "arabia"),
                ("algae_farm", "hellas"), ("magnetic_shield", "tharsis")]
        for seed in (1, 2, 3):
            s = m.new_planet(seed)
            top = 0.0
            for _ in range(60):
                for a, r in plan:
                    want = plan.count((a, r))
                    while sum(1 for x in s["runs"] if (x["action"], x["region"]) == (a, r)) < want:
                        try:
                            s, _ = run(s, a, r, MM)
                        except m.Refusal:
                            break
                s, _ = m.catch_up(s, 24)
                top = max(top, gauges(s)["pressure"])
            self.assertLess(top, 1.5)
            self.assertGreater(top, 0.8)                        # the reserve really can be reached
            self.assertIsNone(s["milestones"]["no_boiling"])

    def test_tracking_narrows_the_landing(self):
        s = m.new_planet(8)
        s, _ = survey(s)
        s, _ = run(s, "comet_mission", "hellas", 40)
        odds0 = m.view(s)["comet_in_flight"][0]["odds_on_target"]
        s, _ = run(s, "comet_track", "hellas", 5)
        s, ev = m.catch_up(s, 5)
        self.assertIn("in 10", [e for e in ev if e["kind"] == "result"][0]["text"])
        self.assertEqual(m.view(s)["comet_in_flight"][0]["tracked"], 1)
        self.assertNotEqual(m.view(s)["comet_in_flight"][0]["odds_on_target"], odds0)

    def test_an_impact_destroys_its_own_region_only_and_starts_a_dust_winter(self):
        for seed in (11, 12, 13):
            s = m.new_planet(seed)
            s, _ = survey(s)
            layout = [("gas_factory", "hellas"), ("gas_factory", "utopia"), ("gas_factory", "arabia"),
                      ("nanorod_factory", "tharsis"), ("nanorod_factory", "valles"), ("nanorod_factory", "argyre"),
                      ("polar_mirrors", "north_pole"), ("polar_mirrors", "south_pole")]
            for a, r in layout:
                s, _ = run(s, a, r, MM)
            s, _ = run(s, "comet_mission", "hellas", 24)
            dust_before = s["planet"]["dust"]
            s, ev = m.catch_up(s, 24)
            impact = [e for e in ev if e["kind"] == "impact"]
            self.assertEqual(len(impact), 1)
            land = impact[0]["region"]
            self.assertIn(land, ["hellas"] + m.REGION["hellas"]["neighbors"])
            self.assertIn("dust winter", impact[0]["text"])
            left = {r["region"] for r in s["runs"]}
            self.assertNotIn(land, left)
            self.assertEqual(left, {r for _, r in layout} - {land})
            self.assertTrue(any(e["kind"] == "stopped" and e["region"] == land and "destroyed" in e["text"]
                                for e in ev))
            self.assertLess(m.impact_effect(s), 0)                     # the cold spell first
            self.assertGreater(s["planet"]["dust"], dust_before)
            self.assertEqual(s["counters"]["impacts"], 1)
            warm_seen = False
            for _ in range(24):
                s, _ = m.catch_up(s, 1)
                if m.impact_effect(s) > 0:
                    warm_seen = True                                   # then warmer, wetter years
                    break
            self.assertTrue(warm_seen)

    def test_comets_close_together_make_a_longer_winter(self):
        s = m.new_planet(21)
        s, _ = survey(s)
        s, _ = run(s, "gas_factory", "utopia", MM)
        s, _ = run(s, "comet_mission", "tharsis", 24)
        s, _ = run(s, "comet_mission", "tharsis", 24)
        s, ev = m.catch_up(s, 24)
        imps = s["planet"]["impacts"]
        self.assertEqual(len(imps), 2)
        self.assertGreater(imps[1]["cool"], imps[0]["cool"] * 2)
        self.assertIn("long dust winter", [e for e in ev if e["kind"] == "impact"][1]["text"])


class BetterThenWorse(unittest.TestCase):
    def storms(self, seed, mirrors):
        s = m.new_planet(seed)
        for pole in ["south_pole", "north_pole", "south_pole"][:mirrors]:
            s, _ = run(s, "polar_mirrors", pole, MM)
        s, _ = m.catch_up(s, MM)
        return s["counters"]["storms"]

    def test_overdoing_mirrors_raises_dust_storms(self):
        moderate = sum(self.storms(seed, 1) for seed in range(1, 6))
        overdone = sum(self.storms(seed, 3) for seed in range(1, 6))
        self.assertGreater(overdone, moderate * 2)

    def test_too_much_gas_harms_algae(self):
        s = m.new_planet(2)
        s["planet"]["ghg"] = s["hidden"]["gas_toxic"] * 1.5
        q = m._algae_quality(s, "hellas")
        self.assertTrue(q["toxic"])
        self.assertEqual(q["q"], 0.0)

    def test_nanorods_fade_when_stopped(self):
        s = m.new_planet(2)
        s, _ = run(s, "nanorod_factory", "arabia", 72)
        s, _ = m.catch_up(s, 72)
        peak = s["planet"]["nano"]
        s, _ = run(s, "air_sample", "arabia", 1)                       # tests don't move the planet
        s, _ = m.catch_up(s, 1)
        self.assertEqual(s["planet"]["nano"], peak)
        s, _ = run(s, "magnetic_shield", "tharsis", 72)                # a machine does: the rods settle out
        s, _ = m.catch_up(s, 72)
        self.assertLess(s["planet"]["nano"], peak * 0.2)


class TextAndView(unittest.TestCase):
    def busy(self):
        s = m.new_planet(33)
        s, _ = survey(s)
        for a, r in (("soil_assay", "hellas"), ("air_sample", "valles"), ("gas_chamber", "arabia")):
            s, _ = run(s, a, r, 2, who="Sandy the very long named visitor of the beach")
        s, _ = m.catch_up(s, 2)
        for a, r in (("polar_mirrors", "south_pole"), ("polar_mirrors", "north_pole"), ("gas_factory", "hellas"),
                     ("nanorod_factory", "arabia"), ("dust_spreaders", "south_pole"), ("magnetic_shield", "tharsis"),
                     ("comet_mission", "argyre"), ("comet_mission", "utopia"), ("comet_mission", "valles"),
                     ("soil_microbes", "hellas"), ("ice_heat", "south_pole"), ("dust_field", "tharsis")):
            s, _ = run(s, a, r, 40 if CATALOG_KIND[a] == "test" else MM,
                       who="Sandy the very long named visitor of the beach")
        s, _ = m.catch_up(s, 39)
        return s

    def test_short_text_stays_short_when_busy(self):
        s = self.busy()
        self.assertEqual(len(s["runs"]), 12)
        t = m.text(s)
        self.assertLess(len(t), 1200)
        self.assertIn("Say /menu to see what you can start.", t)
        self.assertIn("kPa", t)
        self.assertIn("Latest results:", t)
        self.assertGreater(len(m.text(s, detail=True)), len(t))
        self.assertIn("Jakosky", m.text(s, detail=True))

    def test_view_shape(self):
        s = self.busy()
        v = m.view(s)
        self.assertEqual([g["id"] for g in v["gauges"]], ["pressure", "temperature", "oxygen", "water"])
        for g in v["gauges"]:
            for k in ("id", "name", "plain", "value", "unit", "real"):
                self.assertIn(k, g)
        self.assertEqual(len(v["regions"]), 8)
        for r in v["regions"]:
            for k in ("id", "name", "pressure", "liquid_water", "built"):
                self.assertIn(k, r)
        self.assertEqual(len(v["running"]), 12)
        self.assertEqual(len(v["milestones"]), 6)
        self.assertLessEqual(len(v["recent"]), 8)
        self.assertEqual(len(v["comet_in_flight"]), 3)
        d = m.view(s, detail=True)
        for k in ("numbers", "history", "results", "sources", "honesty", "region_details"):
            self.assertIn(k, d)
        self.assertEqual(set(d["history"]), {"pressure", "temperature", "oxygen", "water"})

    def test_start_text_plain(self):
        s = m.new_planet(1)
        t = m.text(s)
        self.assertIn("0.6% of Earth's", t)
        self.assertIn("-59 C", t)
        self.assertIn("paused", t)


CATALOG_KIND = {k: v["kind"] for k, v in m.CATALOG.items()}


class Determinism(unittest.TestCase):
    def play(self, seed):
        s = m.new_planet(seed)
        s, _ = survey(s)
        s, _ = run(s, "polar_mirrors", "south_pole", 60)
        s, _ = run(s, "comet_mission", "hellas", 30)
        s, _ = run(s, "gas_factory", "utopia", 50)
        s, _ = m.catch_up(s, 17.5)
        s, _ = run(s, "dust_field", "tharsis", 4)
        s, _ = m.catch_up(s, 80)
        return s

    def test_same_seed_same_actions_same_planet(self):
        self.assertEqual(json.dumps(self.play(77)), json.dumps(self.play(77)))
        self.assertNotEqual(json.dumps(self.play(77)), json.dumps(self.play(78)))

    def test_inputs_are_never_changed(self):
        s = m.new_planet(5)
        s, _ = survey(s)
        snap = json.dumps(s)
        s2, _ = run(s, "polar_mirrors", "south_pole", 20)
        self.assertEqual(json.dumps(s), snap)
        snap2 = json.dumps(s2)
        m.catch_up(s2, 30)
        m.view(s2, detail=True)
        m.text(s2, detail=True)
        m.available(s2, True, True)
        self.assertEqual(json.dumps(s2), snap2)


class RandomPlaythroughs(unittest.TestCase):
    def test_fifty_random_games(self):
        rnd = random.Random(2026)
        for game in range(50):
            s = m.new_planet(rnd.getrandbits(48))
            for _ in range(rnd.randint(15, 45)):
                resident = rnd.random() < 0.8
                menu = m.available(s, resident, rnd.random() < 0.3)
                if menu and rnd.random() < 0.85:
                    e = rnd.choice(menu)
                    regions = m.REGION_IDS if e["regions"] == m.ANY else e["regions"]
                    if rnd.random() < 0.1:
                        regions = ["nowhere"]
                    hours = rnd.choice([rnd.uniform(1, MT if e["kind"] == "test" else MM), 0, 1, 999])
                    try:
                        s, _ = m.start(s, e["id"], rnd.choice(regions), hours, rnd.choice(["Kelp", "Sandy"]), MT, MM,
                                       who_is_resident=resident, visitors_may_run_machines=True)
                    except m.Refusal as r:
                        self.assertTrue(r.message)
                s, ev = m.catch_up(s, rnd.choice([0, 0.5, 3, 24, rnd.uniform(0, 200)]))
                for e in ev:
                    self.assertIn(e["kind"], ("result", "milestone", "impact", "storm", "stopped", "note"))
                    self.assertTrue(e["text"])
                g = gauges(s)
                for v in g.values():
                    self.assertTrue(math.isfinite(v))
                self.assertTrue(0 < g["pressure"] < 500, g)
                self.assertTrue(-130 <= g["temperature"] <= 60, g)
                self.assertTrue(0 <= g["oxygen"] <= g["pressure"], g)
                self.assertTrue(0 <= g["water"] <= 5000, g)
                self.assertLessEqual(len(s["runs"]), m.MAX_RUNS)
                self.assertLess(len(m.text(s)), 1200)
            json.dumps(s)
            m.text(s, detail=True)


class OneTestAtATime(unittest.TestCase):
    """The keeper, 12-24: each test runs once at a time, planet-wide; the next caller hears who started it."""

    def test_a_second_copy_of_a_running_test_is_refused_with_who_and_when(self):
        s = m.new_planet(42)
        s, _ = m.start(s, "soil_assay", "hellas", 24, "Kelp", 48, 168)
        with self.assertRaises(m.Refusal) as cm:
            m.start(s, "soil_assay", "tharsis", 12, "Sandy", 48, 168)
        msg = cm.exception.message
        self.assertIn("Kelp already started", msg)
        self.assertIn("Hellas", msg)
        self.assertIn("1 day", msg)
        s, _ = m.start(s, "air_sample", "tharsis", 12, "Sandy", 48, 168)      # a different test is fine
        s, _ = m.catch_up(s, 25)
        s, _ = m.start(s, "soil_assay", "tharsis", 12, "Sandy", 48, 168)      # free again once it ends

    def test_machines_still_run_side_by_side(self):
        s = m.new_planet(42)
        for who in ("Kelp", "Sandy", "Kelp"):
            s, _ = m.start(s, "polar_mirrors", "south_pole", 24, who, 48, 168)
        with self.assertRaises(m.Refusal):
            m.start(s, "polar_mirrors", "north_pole", 24, "Sandy", 48, 168)


if __name__ == "__main__":
    unittest.main()
