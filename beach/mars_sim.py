# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""Mars Risen: the planet underneath the station, one shared Mars the whole Beach terraforms together.

The keeper's picks (12-23 and 12-24): one shared planet; tests are safe and never change it; machines change it;
effects help at first and many hurt if overdone ("better, then worse"); and THE PAUSE RULE: the planet only moves
while something is running, every run has a maximum length, and when the last run ends the planet stops exactly
there, so nobody is punished for being away. Mars will need a heavy bombardment: a survey test can find that out
early (the CO2 locked in the caps and soil is far too little), and comets that land late destroy what is built
where they come down. "Feeling real as much as we can, without overwhelming the humans and 12b."

Real underneath, simple on top:
- The starting planet uses figures from the fact files (NASA and ESA fact sheets, Phoenix, Jakosky and Edwards 2018,
  the Armstrong limit). What happens next is a simplified model, and it says so.
- Each planet draws its own hidden numbers (effect sizes, delays, where "better" turns "worse", the exact CO2
  reserve) from a seed that never appears in any view or text. Players find them by running tests.
- Time: one real day of running is about 3 Mars years of change, so a month of play stands for about a century.
- While only tests run, the planet holds still (a test never changes it); the planet's years count only time with a
  machine running. state["clock"] counts every hour of running and drives every timer.

Pure: no I/O, only json/math/random/re; every state is plain JSON; no function changes the state it is given.
"""

from __future__ import annotations

import json
import math
import random
import re

# ---------------------------------------------------------------------------------------------------------------
# Constants (game choices are marked; real figures come from the fact files)

YEARS_PER_HOUR = 3.0 / 24.0            # one real day of running = 3 Mars years (design: a month ~ a century)
HOURS_PER_YEAR = 1.0 / YEARS_PER_HOUR
STEP_H = 1.0                           # the planet moves in steps of at most one real hour
MAX_SAME = 3                           # at most 3 runs of one machine at once, planet-wide
# Each TEST runs only once at a time, planet-wide (the keeper, 12-24: it's a clan-wide game; whoever's call reaches
# the server first gets it, and the next person is told who started it, so they read that result instead).
MAX_RUNS = 12                          # at most 12 runs at once, to keep the planet readable
EARTH_KPA = 101.325
WATER_KPA = 0.61                       # liquid water in the open needs more than about 0.61 kPa (triple point)
ARMSTRONG_KPA = 6.3                    # body fluids boil below this: full pressure suit
MASK_KPA = 20.0                        # "roughly 19 to 20 kPa": an oxygen mask alone (not verified, says roughly)
BREATHABLE_O2_KPA = 19.0               # game threshold near Earth's 21 kPa of oxygen
LEAD_FULL_H = 168.0                    # a comet mission this long brings a full-size game comet (game choice)
SEED_MUL = 1_000_003
EPS = 1e-9
LOG_MAX = 400
RESULTS_MAX = 300
HISTORY_MAX = 400

# Today's Mars (fact files): mean pressure about 636 Pa; CO2 95.3%, N2 2.7%, Ar 1.6%, O2 0.13% (ESA);
# mean about -59 C (NASA, about 214 K).
P_START = 0.636
CO2_START = P_START * 0.953
N2_START = P_START * 0.027
AR_START = P_START * 0.016
O2_START = P_START * 0.0013
T_BASE = -59.0


class Refusal(Exception):
    """A request the station turns down, with a plain sentence saying why and what to do instead."""

    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


# ---------------------------------------------------------------------------------------------------------------
# Regions. pressure_factor: local pressure = planet average x factor (a game approximation from each place's
# height). summer_offset: how much warmer than the planet's mean a summer day there is, as a day's average (game).

REGIONS = [
    {"id": "north_pole", "name": "Planum Boreum", "place": "the north polar cap",
     "about": "The north polar cap: mostly water ice, with CO2 frost in winter. It sits low, so its air is a little "
              "thicker than average.",
     "pressure_factor": 1.25, "summer_offset": -5.0, "neighbors": ["utopia", "arabia", "tharsis"]},
    {"id": "south_pole", "name": "Planum Australe", "place": "the south polar cap",
     "about": "The south polar cap: water ice under CO2 frost. Its layered deposits alone hold enough water for a "
              "planet-wide layer about 11 m deep (NASA).",
     "pressure_factor": 0.8, "summer_offset": -15.0, "neighbors": ["hellas", "argyre"]},
    {"id": "hellas", "name": "Hellas Planitia", "place": "the deepest basin",
     "about": "The deepest big basin on Mars. The air is thickest here, so liquid water would appear here first.",
     "pressure_factor": 1.9, "summer_offset": 36.0, "neighbors": ["arabia", "south_pole"]},
    {"id": "argyre", "name": "Argyre Planitia", "place": "a southern basin",
     "about": "A large impact basin in the southern highlands, lower than its surroundings, so its air is thicker "
              "than average.",
     "pressure_factor": 1.4, "summer_offset": 26.0, "neighbors": ["valles", "tharsis", "south_pole"]},
    {"id": "tharsis", "name": "Tharsis", "place": "the volcanic plateau",
     "about": "A high volcanic plateau with the biggest volcanoes on Mars. The air here is the thinnest.",
     "pressure_factor": 0.55, "summer_offset": 20.0, "neighbors": ["north_pole", "valles", "argyre"]},
    {"id": "valles", "name": "Valles Marineris", "place": "the great canyon",
     "about": "A vast canyon system near the equator. Its deep floors hold thicker, warmer air.",
     "pressure_factor": 1.35, "summer_offset": 33.0, "neighbors": ["tharsis", "arabia", "argyre"]},
    {"id": "utopia", "name": "Utopia Planitia", "place": "the northern plain",
     "about": "A broad low plain in the north, with ice in the ground beneath it.",
     "pressure_factor": 1.45, "summer_offset": 26.0, "neighbors": ["north_pole", "arabia"]},
    {"id": "arabia", "name": "Arabia Terra", "place": "the old highlands",
     "about": "Old cratered highlands near the equator, close to the average height.",
     "pressure_factor": 0.95, "summer_offset": 30.0, "neighbors": ["north_pole", "utopia", "valles", "hellas"]},
]
REGION_IDS = [r["id"] for r in REGIONS]
REGION = {r["id"]: r for r in REGIONS}
POLES = ["north_pole", "south_pole"]
POLE_KEY = {"north_pole": "n", "south_pole": "s"}
_REGION_ALIASES = {
    "north": "north_pole", "north pole": "north_pole", "northpole": "north_pole", "boreum": "north_pole",
    "north cap": "north_pole", "south": "south_pole", "south pole": "south_pole", "southpole": "south_pole",
    "australe": "south_pole", "south cap": "south_pole", "hellas basin": "hellas", "valles marineris": "valles",
    "marineris": "valles", "canyon": "valles", "utopia planitia": "utopia", "arabia terra": "arabia",
    "argyre basin": "argyre", "tharsis plateau": "tharsis", "tharsis montes": "tharsis",
}

# ---------------------------------------------------------------------------------------------------------------
# The catalog: tests (safe) and machines (change the planet). Every idea is one people have really proposed.

ANY = "any"
CATALOG = {
    "ice_heat": {
        "id": "ice_heat", "kind": "test", "name": "Ice heating test",
        "short": "Heat a small patch of polar ice and see what it gives off.",
        "about": "A heater keeps a small patch of the polar cap 5 C warmer. It shows how touchy the cap is and whether "
                 "its frost is mostly CO2 or water ice. Warming the caps to free their CO2 is the idea behind most "
                 "Mars warming plans (Sagan 1973; Zubrin and McKay 1993).",
        "regions": list(POLES), "unlock": None},
    "dust_field": {
        "id": "dust_field", "kind": "test", "name": "Dark dust test",
        "short": "Spread dark dust on a test field and watch it warm, and blow.",
        "about": "Dark ground soaks up more sunlight. Carl Sagan suggested dark material on the polar caps in 1973. "
                 "The test also shows how much of the dust the wind lifts into the air.",
        "regions": ANY, "unlock": None},
    "gas_chamber": {
        "id": "gas_chamber", "kind": "test", "name": "Gas chamber test",
        "short": "Release a trace of super greenhouse gas in a sealed chamber.",
        "about": "Fluorine gases trap heat far better than CO2: Marinova, McKay and Hashimoto (2005) found "
                 "perfluoropropane warmed Mars the most in their model. Algae samples in the chamber show how much "
                 "gas life can stand.",
        "regions": ANY, "unlock": None},
    "algae_dome": {
        "id": "algae_dome", "kind": "test", "name": "Algae dome test",
        "short": "Grow perchlorate-tolerant cyanobacteria in a sealed dome on local soil.",
        "about": "A 2022 study screened 17 strains of cyanobacteria and found some that tolerate perchlorate at "
                 "Mars-soil levels. The dome is warm, watered and sealed, so it shows what the local soil allows, "
                 "not what the open planet allows.",
        "regions": ANY, "unlock": None},
    "soil_assay": {
        "id": "soil_assay", "kind": "test", "name": "Soil assay",
        "short": "Measure the perchlorate salt in a region's soil.",
        "about": "NASA's Phoenix lander found perchlorate at a few tenths of a percent of the soil. It is harmful in "
                 "large doses, and some microbes use it.",
        "regions": ANY, "unlock": None},
    "air_sample": {
        "id": "air_sample", "kind": "test", "name": "Air sample",
        "short": "Measure the air: pressure, gases, dust and leaks to space.",
        "about": "Mars's air is about 95% CO2, a few percent nitrogen and argon, and about 0.13% oxygen (NASA and "
                 "ESA). The sample also estimates how fast the solar wind strips the air; NASA's MAVEN measured that, "
                 "though its published figures disagree.",
        "regions": ANY, "unlock": None},
    "reserve_survey": {
        "id": "reserve_survey", "kind": "test", "name": "CO2 reserve survey",
        "short": "Measure how much CO2 is locked in the caps and soil.",
        "about": "Jakosky and Edwards (2018, NASA-funded) added up the CO2 that could be released on Mars. This survey "
                 "does the same for this planet.",
        "regions": ANY, "unlock": None},
    "comet_track": {
        "id": "comet_track", "kind": "test", "name": "Comet tracking",
        "short": "Track a comet in flight to narrow where it will land.",
        "about": "The longer an object is watched, the better its path is known. Deflection studies want years of "
                 "warning, because a small early change grows into a big miss. Each finished tracking run makes a "
                 "comet's landing more predictable.",
        "regions": ANY, "unlock": "comet_in_flight"},
    "polar_mirrors": {
        "id": "polar_mirrors", "kind": "machine", "name": "Polar mirrors",
        "short": "Orbiting mirrors that shine extra sunlight on a polar cap.",
        "about": "Zubrin and McKay proposed orbital mirrors to warm Mars in 1993. Warming a cap frees its CO2 frost, "
                 "which thickens the air, which warms the planet further.",
        "regions": list(POLES), "unlock": None, "honesty": "beyond today's technology"},
    "dust_spreaders": {
        "id": "dust_spreaders", "kind": "machine", "name": "Dust spreaders",
        "short": "Spread dark dust on a polar cap so it soaks up sunlight.",
        "about": "Carl Sagan (1973) suggested darkening the polar caps with dark material over about a century, to "
                 "warm them and free their gas. He said it was not practical for the near future.",
        "regions": list(POLES), "unlock": None, "honesty": "beyond today's technology"},
    "gas_factory": {
        "id": "gas_factory", "kind": "machine", "name": "Gas factory",
        "short": "Make fluorine super greenhouse gases and release them into the air.",
        "about": "Marinova, McKay and Hashimoto (2005) modeled fluorine gases on Mars; about 0.2 Pa of the best mix "
                 "could make the polar CO2 unstable. The gases break down only slowly after the factory stops.",
        "regions": ANY, "unlock": None, "honesty": "beyond today's technology"},
    "nanorod_factory": {
        "id": "nanorod_factory", "kind": "machine", "name": "Nanorod factory",
        "short": "Release tiny metal rods that trap heat far better than gases.",
        "about": "Ansari and colleagues (2024) proposed rods about 9 micrometers long, of iron or aluminum, more than "
                 "5,000 times more effective per mass than the best greenhouse gases: about 30 C of warming if "
                 "released continuously. The rods settle out, so the warming fades when the factory stops.",
        "regions": ANY, "unlock": None, "honesty": "a 2024 model study, not tried"},
    "magnetic_shield": {
        "id": "magnetic_shield", "kind": "machine", "name": "Magnetic shield",
        "short": "A magnet between Mars and the Sun to shelter the air from the solar wind.",
        "about": "Jim Green of NASA suggested in 2017 a 1 to 2 tesla magnetic structure between Mars and the Sun, so "
                 "Mars sits in its shelter and loses air more slowly. It was a conference idea and a simulation, not "
                 "a feasibility study. You run it from a ground station in the region you choose.",
        "regions": ANY, "unlock": None, "honesty": "speculative"},
    "algae_farm": {
        "id": "algae_farm", "kind": "machine", "name": "Algae farm",
        "short": "Plant cyanobacteria in the open to grow and make oxygen.",
        "about": "Perchlorate-tolerant cyanobacteria (a 2022 study found candidates among 17 strains) could make "
                 "oxygen. Outdoors they need liquid water, warmth and soil that is not too salty in their region, or "
                 "they sit idle. Life in this game grows far faster than real life would.",
        "regions": ANY, "unlock": "milestone:water_sol",
        "needs": "liquid water, warmth and soil that is not too salty in its region"},
    "soil_microbes": {
        "id": "soil_microbes", "kind": "machine", "name": "Soil microbes",
        "short": "Release microbes that break down the perchlorate in a region's soil.",
        "about": "Some Earth bacteria use perchlorate (Dechloromonas, Azospirillum), but little is known about them at "
                 "Mars salt levels. Cleaning Mars soil with microbes is proposed, not shown.",
        "regions": ANY, "unlock": "result:soil_assay", "honesty": "proposed, not shown"},
    "comet_mission": {
        "id": "comet_mission", "kind": "machine", "name": "Comet mission",
        "short": "Send drones to nudge a comet onto a path to Mars.",
        "about": "Rosetta's lander Philae touched down on comet 67P in 2014, and DART shortened a small asteroid "
                 "moon's orbit by 33 minutes in 2022. A small push made far out grows into a big change, so a longer "
                 "mission brings a bigger comet. It lands when the mission ends, in the aimed region or next to it, "
                 "and destroys what is built where it lands.",
        "regions": ANY, "unlock": "result:reserve_survey",
        "honesty": "we have landed on a comet and changed an asteroid's orbit; nobody has steered a comet"},
}
TESTS = [k for k, v in CATALOG.items() if v["kind"] == "test"]
MACHINES = [k for k, v in CATALOG.items() if v["kind"] == "machine"]
_ACTION_ALIASES = {
    "mirrors": "polar_mirrors", "mirror": "polar_mirrors", "dust": "dust_spreaders", "spreaders": "dust_spreaders",
    "gas": "gas_factory", "gases": "gas_factory", "nanorods": "nanorod_factory", "rods": "nanorod_factory",
    "shield": "magnetic_shield", "algae": "algae_farm", "farm": "algae_farm", "microbes": "soil_microbes",
    "comet": "comet_mission", "comets": "comet_mission", "survey": "reserve_survey", "assay": "soil_assay",
    "air": "air_sample", "track": "comet_track", "tracking": "comet_track", "dome": "algae_dome",
    "chamber": "gas_chamber", "ice": "ice_heat",
}

MILESTONES = [
    ("water_sol", "Liquid water lasts a sol somewhere"),
    ("water_season_hellas", "Liquid water lasts a season in Hellas"),
    ("algae_outside", "Algae spreading outside the domes"),
    ("no_boiling", "6.3 kPa: no more boiling blood (still a suit)"),
    ("mask_only", "About 20 kPa: an oxygen mask is enough"),
    ("breathable", "Breathable: Earth-like oxygen"),
]
MILESTONE_NAME = dict(MILESTONES)

SOURCES = [
    "Starting air, pressure and temperature: NASA Mars fact sheet and ESA Mars Express facts (mean about 636 Pa, "
    "swinging about 25% through the year; CO2 about 95%; oxygen 0.13%; mean about -59 C).",
    "Perchlorate a few tenths of a percent of the soil: NASA's Phoenix lander.",
    "Not enough CO2 on Mars to warm it much; all reachable CO2 would give about 1% of Earth's pressure: Jakosky and "
    "Edwards 2018, Nature Astronomy.",
    "Orbital mirrors: Zubrin and McKay 1993. Dark material on the caps: Sagan 1973. Fluorine super greenhouse gases: "
    "Marinova, McKay and Hashimoto 2005. Warming nanorods: Ansari et al. 2024. Magnetic shield: Green 2017.",
    "Perchlorate-tolerant cyanobacteria: a 2022 screen of 17 strains. Microbial clean-up of Mars soil: proposed, not "
    "shown.",
    "Dust storms cool the days and warm the nights and the air above (Mars Global Surveyor 2001; the 2018 storm).",
    "Armstrong limit about 6.3 kPa (body fluids boil below it). An oxygen mask alone needs roughly 19 to 20 kPa "
    "(roughly; not a verified figure). Earth's air holds about 21 kPa of oxygen.",
    "Comet landing: Philae on 67P, 12 November 2014. DART changed Dimorphos's orbit by 33 minutes, 26 September 2022.",
    "Big impacts on early Mars (Turbet et al. 2019 and others): quick cooling, then months to a few years of warmer, "
    "wetter weather, then cooling again; no lasting runaway.",
]
HONESTY = [
    "This is a simplified model. Real proposals run decades to centuries; here a month of play stands for about a "
    "century. Nobody has a real schedule for breathable air on Mars.",
    "The game's comets are far bigger than real ones: the real Mars would need tens of thousands to hundreds of "
    "thousands of comets the size of 67P (a rough estimate, not a source). Each game comet stands for a whole swarm.",
    "Life in the game grows and makes oxygen far faster than real life would.",
    "Air leaks to space faster here than on the real Mars, so it shows within a game. MAVEN's measured figures "
    "disagree with each other, so the game uses no real number for it.",
    "The planet shows its yearly average pressure; the real one swings about 25% through the year.",
    "Ice: tens of meters if it all melted (a rough figure; the south polar deposits alone are about 11 m).",
    "Tests never move the planet: while only tests run, the planet holds still.",
]


# ---------------------------------------------------------------------------------------------------------------
# Small helpers

def _copy(state: dict) -> dict:
    return json.loads(json.dumps(state))


def _clamp(x: float, lo: float, hi: float) -> float:
    return lo if x < lo else hi if x > hi else x


def _relax(x: float, target: float, dy: float, tau: float) -> float:
    return target + (x - target) * math.exp(-dy / max(tau, 1e-6))


def _sig(x):
    """Round a shown number to four significant digits, so no hidden number can show through."""
    if isinstance(x, bool) or not isinstance(x, float):
        return x
    if not math.isfinite(x):
        return 0.0
    return float(f"{x:.4g}")


def _round_tree(v):
    if isinstance(v, dict):
        return {k: _round_tree(x) for k, x in v.items()}
    if isinstance(v, list):
        return [_round_tree(x) for x in v]
    return _sig(v)


def _num(x: float, nd: int = 2) -> str:
    s = f"{x:.{nd}f}"
    if "." in s:
        s = s.rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def _dur(hours: float) -> str:
    if hours >= 24:
        d = hours / 24.0
        return f"{_num(d, 1)} day" + ("" if abs(d - 1) < 0.05 else "s")
    h = round(hours, 1)
    return f"{_num(h, 1)} hour" + ("" if abs(h - 1) < 0.05 else "s")


def _myears(hours: float) -> str:
    y = hours * YEARS_PER_HOUR
    return f"{_num(y, 1)} Mars year" + ("" if abs(y - 1) < 0.05 else "s")


def _short_dur(hours: float) -> str:
    if hours >= 24:
        return f"{_num(hours / 24.0, 1)}d"
    return f"{_num(hours, 1)}h"


def _years(s: dict) -> float:
    return s["planet_h"] * YEARS_PER_HOUR


def _rng(s: dict) -> random.Random:
    c = s["counters"]
    r = random.Random(s["hidden"]["seed"] * SEED_MUL + 1000 + c["draws"])
    c["draws"] += 1
    return r


def _pressure(p: dict) -> float:
    return p["co2"] + p["n2"] + p["ar"] + p["o2"] + p["ghg"] / 1000.0


def _water_cm(s: dict) -> float:
    return sum(s["regions"][r]["lake"] for r in REGION_IDS) / len(REGION_IDS)


def _impact_offset(s: dict) -> float:
    """The temperature push (C) from recent impacts: a quick cold dust winter, then warmer wet years, then nothing."""
    y = _years(s)
    warm = s["hidden"]["comet_warm"]
    total = 0.0
    for imp in s["planet"]["impacts"]:
        a = y - imp["year"]
        if a < 0:
            continue
        if a < imp["cool"]:
            total -= 15.0 * imp["size"]
        elif a < imp["cool"] + warm:
            total += 6.0 * imp["size"] * (1.0 - (a - imp["cool"]) / warm)
    return total


def impact_effect(state: dict) -> float:
    """Helper for tests and the notebook: the current temperature push from impacts, in C (negative = dust winter)."""
    return _impact_offset(state)


def _polar_push(s: dict, rid: str) -> float:
    if rid not in POLE_KEY:
        return 0.0
    h, p, k = s["hidden"], s["planet"], POLE_KEY[rid]
    return h["mirror_k"] * p["mirror"][k] + h["dust_k"] * p["dustcap"][k]


def _local(s: dict, rid: str) -> dict:
    """Local pressure, summer-day temperature and whether liquid water lasts a sol there now."""
    p, h = s["planet"], s["hidden"]
    reg = REGION[rid]
    pl = _pressure(p) * reg["pressure_factor"]
    ts = p["temp"] + reg["summer_offset"] + _polar_push(s, rid) - h["day_cool"] * min(p["dust"], 2.0)
    return {"pressure": pl, "summer": ts, "wet": pl > WATER_KPA and ts > 0.0, "season": ts - 18.0}


def _region_name(rid: str) -> str:
    return REGION[rid]["name"] if rid in REGION else str(rid)


def _ev(s, kind, text, region=None, action=None, who=None) -> dict:
    return {"kind": kind, "text": text, "region": region, "action": action, "who": who,
            "at": round(s["clock"], 3), "years": round(_years(s), 2)}


# ---------------------------------------------------------------------------------------------------------------
# A new planet

def _draw_hidden(seed: int) -> dict:
    r = random.Random(seed * SEED_MUL + 7)
    u = r.uniform
    co2_total = u(0.95, 1.35)                     # all reachable CO2 in the air, kPa (Jakosky and Edwards: ~1.2)
    reserve = co2_total - CO2_START
    reg_share = u(0.1, 0.25)
    south_share = u(0.75, 0.9)                    # game choice: most cap CO2 sits in the south
    polar = reserve * (1.0 - reg_share)
    return {
        "seed": seed,
        "co2_total": co2_total,
        "cap_n0": polar * (1.0 - south_share), "cap_s0": polar * south_share, "reg0": reserve * reg_share,
        "co2_k": u(8.0, 11.0), "wv": u(0.1, 0.25), "temp_tau": u(0.5, 0.9),
        "w_full_n": u(12.0, 22.0), "w_full_s": u(12.0, 22.0), "w_reg": u(30.0, 50.0),
        "rel_tau": u(1.0, 3.0), "refreeze_tau": u(4.0, 7.0), "reg_tau": u(6.0, 10.0),
        "mirror_k": u(6.0, 12.0), "mirror_lag": u(0.3, 0.8), "mirror_thr": u(1.3, 2.4),
        "dust_k": u(4.0, 8.0), "dust_lag": u(0.4, 1.0), "dust_fade": u(2.0, 4.0), "dust_air": u(0.08, 0.16),
        "dust_thr": u(1.3, 2.3),
        "gas_rate": u(0.008, 0.015), "gas_max": u(35.0, 50.0), "gas_scale": u(0.8, 1.4), "gas_tau": u(60.0, 120.0),
        "gas_toxic": u(0.4, 0.8),
        "nano_k": u(8.0, 12.0), "nano_tau": u(2.0, 4.0), "nano_thr": u(1.4, 2.4),
        "rate_thr": u(1.0, 2.0), "storm_base": u(0.15, 0.3), "day_cool": u(8.0, 14.0),
        "loss_base": u(0.00015, 0.0003), "shield_cut": u(0.85, 0.95), "solar_rate": u(0.2, 0.35),
        "ice_cm": u(2000.0, 3400.0), "melt_k": u(1.5, 3.0),
        "algae_tol": u(0.4, 0.6), "algae_growth": u(0.3, 0.6), "o2_rate": u(0.04, 0.08),
        "microbe_rate": u(0.004, 0.008),
        "comet_co2": u(2.5, 4.0), "comet_n2": u(0.3, 0.6), "comet_water": u(30.0, 60.0),
        "comet_cool": u(0.15, 0.3), "comet_warm": u(1.5, 3.0), "comet_spacing": u(0.6, 1.2),
        "comet_setback": u(0.2, 0.4),
    }


def new_planet(seed: int | None = None) -> dict:
    """Today's Mars, with its own hidden numbers drawn from the seed (a 48-bit number when none is given)."""
    if seed is None:
        seed = random.SystemRandom().getrandbits(48)
    seed = int(seed)
    h = _draw_hidden(seed)
    r = random.Random(seed * SEED_MUL + 11)
    regions = {rid: {"lake": 0.0, "algae": 0.0, "perchlorate": round(r.uniform(0.25, 0.65), 3), "assay": None,
                     "farmed": False, "treated": False} for rid in REGION_IDS}
    planet = {"co2": CO2_START, "n2": N2_START, "ar": AR_START, "o2": O2_START, "ghg": 0.0, "temp": T_BASE,
              "cap_n": h["cap_n0"], "cap_s": h["cap_s0"], "reg": h["reg0"], "ice_left": 1.0, "dust": 0.0,
              "nano": 0.0, "mirror": {"n": 0.0, "s": 0.0}, "dustcap": {"n": 0.0, "s": 0.0}, "shield": 0.0,
              "rate": 0.0, "solar_h": 0.0, "impacts": []}
    s = {"version": 1, "clock": 0.0, "planet_h": 0.0, "planet": planet, "regions": regions, "runs": [],
         "next_id": 1, "unlocked": [], "milestones": {m: None for m, _ in MILESTONES}, "log": [], "results": [],
         "history": [], "counters": {"draws": 0, "storms": 0, "solar_storms": 0, "impacts": 0}, "hidden": h}
    _sample(s)
    return s


def _sample(s: dict) -> None:
    p = s["planet"]
    s["history"].append([round(_years(s), 3), round(_pressure(p), 4), round(p["temp"], 2), round(p["o2"], 5),
                         round(_water_cm(s), 2)])
    if len(s["history"]) > HISTORY_MAX:
        s["history"] = s["history"][:1] + s["history"][1::2]


# ---------------------------------------------------------------------------------------------------------------
# The menu

def _unlocked(s: dict, entry: dict) -> bool:
    u = entry.get("unlock")
    if not u:
        return True
    if u == "comet_in_flight":
        return any(r["action"] == "comet_mission" for r in s["runs"])
    return entry["id"] in s["unlocked"]


def available(state: dict, who_is_resident: bool, visitors_may_run_machines: bool) -> list:
    """The catalog entries on the menu now: tests for everyone, machines for residents (or everyone if the keeper's
    switch is on); locked entries stay hidden until unlocked."""
    out = []
    for entry in CATALOG.values():
        if entry["kind"] == "machine" and not who_is_resident and not visitors_may_run_machines:
            continue
        if not _unlocked(state, entry):
            continue
        out.append(dict(entry, regions=list(entry["regions"]) if isinstance(entry["regions"], list) else ANY))
    return out


def _where(entry: dict) -> str:
    return "any region" if entry["regions"] == ANY else ", ".join(entry["regions"])


def menu_text(entries: list, max_test_hours: float = 48, max_machine_hours: float = 168) -> str:
    """A short plain menu: one line per action, then two example commands."""
    lines = []
    tests = [e for e in entries if e.get("kind") == "test"]
    machines = [e for e in entries if e.get("kind") == "machine"]
    if tests:
        lines.append("Tests (safe: they never change the planet):")
        for e in tests:
            lines.append(f"- {e['name']} ({e['id']}): {e['short']} Where: {_where(e)}; run up to "
                         f"{_short_dur(max_test_hours)}.")
    if machines:
        lines.append("Machines (they change the planet):")
        for e in machines:
            lines.append(f"- {e['name']} ({e['id']}): {e['short']} Where: {_where(e)}; run up to "
                         f"{_short_dur(max_machine_hours)}.")
    if not lines:
        lines.append("Nothing is on the menu right now.")
    lines.append("Examples: /test ice_heat north_pole 2d   /run polar_mirrors south_pole 5d")
    return "\n".join(lines)


def _norm_action(action_id) -> str | None:
    a = re.sub(r"[\s\-]+", "_", str(action_id or "").strip().lower())
    if a in CATALOG:
        return a
    a = _ACTION_ALIASES.get(a.replace("_", " "), _ACTION_ALIASES.get(a))
    if a:
        return a
    plain = str(action_id or "").strip().lower()
    for k, v in CATALOG.items():
        if v["name"].lower() == plain:
            return k
    return None


def _norm_region(region) -> str | None:
    w = re.sub(r"[\s\-_]+", " ", str(region or "").strip().lower())
    if not w:
        return None
    if w.replace(" ", "_") in REGION:
        return w.replace(" ", "_")
    if w in _REGION_ALIASES:
        return _REGION_ALIASES[w]
    for r in REGIONS:
        if r["name"].lower() == w or w == r["name"].lower().split()[0]:
            return r["id"]
    return None


def parse_duration(text, max_hours: float | None = None) -> float:
    """'2d', '5h', '90m', '36' (hours) or 'continuous' (the maximum) -> hours. Raises Refusal."""
    t = str(text or "").strip().lower()
    if t in ("continuous", "continuously", "max", "longest") and max_hours is not None:
        return float(max_hours)
    m = re.fullmatch(r"([0-9]+(?:\.[0-9]+)?)\s*(d|day|days|h|hr|hrs|hour|hours|m|min|mins|minutes)?", t)
    if not m:
        raise Refusal(f"I couldn't read '{text}' as a length of time. Say it like 2d (two days) or 5h (five hours).")
    n, unit = float(m.group(1)), (m.group(2) or "h")
    return n * 24.0 if unit.startswith("d") else n / 60.0 if unit.startswith("m") else n


# ---------------------------------------------------------------------------------------------------------------
# Starting a run

def start(state: dict, action_id, region, hours, who, max_test_hours, max_machine_hours,
          who_is_resident: bool = True, visitors_may_run_machines: bool = False):
    """Start a test or machine. Returns (new_state, run_dict); raises Refusal with a helpful sentence."""
    aid = _norm_action(action_id)
    if aid is None:
        some = ", ".join(e["id"] for e in available(state, who_is_resident, visitors_may_run_machines)[:6])
        raise Refusal(f"There is no '{action_id}' at the station. Some you can start: {some}. Say /menu to see them "
                      f"all.")
    entry = CATALOG[aid]
    if entry["kind"] == "machine" and not who_is_resident and not visitors_may_run_machines:
        raise Refusal(f"{entry['name']} changes the planet, so only residents run machines here. Visitors can run any "
                      f"test: say /menu to see them.")
    if not _unlocked(state, entry):
        if entry["unlock"] == "comet_in_flight":
            raise Refusal("Comet tracking needs a comet mission in flight to track. Say /menu to see what you can "
                          "start.")
        raise Refusal(f"{entry['name']} isn't on the menu yet: it unlocks later, through what the station learns. "
                      f"Say /menu to see what you can start now.")
    rid = _norm_region(region)
    allowed = REGION_IDS if entry["regions"] == ANY else entry["regions"]
    if rid is None or rid not in allowed:
        where = "any region: " + ", ".join(REGION_IDS) if entry["regions"] == ANY else ", ".join(allowed)
        said = f"'{region}' isn't a place it can go" if region not in (None, "") else "it needs a place"
        raise Refusal(f"{entry['name']}: {said}. Choose from {where}.")
    limit = float(max_test_hours if entry["kind"] == "test" else max_machine_hours)
    if isinstance(hours, bool):
        raise Refusal(f"Say how long to run it, from 1 hour up to {_dur(limit)}.")
    if isinstance(hours, str):
        hours = parse_duration(hours, limit)
    try:
        hrs = float(hours)
    except (TypeError, ValueError):
        raise Refusal(f"Say how long to run it, from 1 hour up to {_dur(limit)}, like 2d or 5h.") from None
    if not math.isfinite(hrs) or hrs < 1.0 - EPS or hrs > limit + EPS:
        raise Refusal(f"{entry['name']} can run from 1 hour up to {_dur(limit)} at a time; "
                      f"you asked for {_num(hrs, 2) if math.isfinite(hrs) else hours} hours.")
    same = [r for r in state["runs"] if r["action"] == aid]
    if entry["kind"] == "test" and same:
        r0 = same[0]
        left = max(0.0, float(r0.get("end", 0)) - float(state.get("clock", 0)))
        raise Refusal(f"{r0.get('who') or 'Someone'} already started the {entry['name'].lower()} in "
                      f"{_region_name(r0.get('region'))}; each test runs once at a time, and its result lands in "
                      f"the station log in about {_dur(max(1.0, left))}. Read theirs, or try another test.")
    if len(same) >= MAX_SAME:
        raise Refusal(f"{MAX_SAME} {entry['name'].lower()} runs are already going, the most at once. Wait for one "
                      f"to end, or try something else.")
    if len(state["runs"]) >= MAX_RUNS:
        raise Refusal(f"{MAX_RUNS} things are already running, the most the station tracks at once. Wait for one "
                      f"to end.")
    s = _copy(state)
    p = s["planet"]
    name = str(who or "someone").strip()[:40] or "someone"
    run = {"id": s["next_id"], "action": aid, "kind": entry["kind"], "region": rid, "who": name,
           "start": s["clock"], "end": s["clock"] + hrs, "hours": hrs,
           "snap": {"p": round(_pressure(p), 4), "t": round(p["temp"], 2), "years": round(_years(s), 3)}}
    if aid == "comet_mission":
        run["comet"] = {"aim": rid, "tracks": 0}
    if aid == "comet_track":
        comets = sorted((r for r in s["runs"] if r["action"] == "comet_mission"),
                        key=lambda r: (r["comet"]["aim"] != rid, r["end"], r["id"]))
        run["target"] = comets[0]["id"]
    if aid == "algae_farm":
        s["regions"][rid]["farmed"] = True
    if aid == "soil_microbes":
        s["regions"][rid]["treated"] = True
    s["next_id"] += 1
    s["runs"].append(run)
    text = (f"Started: {entry['name']} at {_region_name(rid)}, by {name}, for {_dur(hrs)} "
            f"({_myears(hrs)} of planet time). It ends when the station has run {_dur(hrs)} more.")
    if aid == "comet_mission":
        text += " The comet lands when the mission ends."
    out = {"id": run["id"], "action": aid, "kind": entry["kind"], "name": entry["name"], "region": rid,
           "region_name": _region_name(rid), "who": name, "hours": hrs, "starts_at": run["start"],
           "ends_at": run["end"], "ends_in_hours": hrs, "text": text}
    return s, out


# ---------------------------------------------------------------------------------------------------------------
# The planet moves

def _count(runs, action, region=None) -> int:
    return sum(1 for r in runs if r["action"] == action and (region is None or r["region"] == region))


def _salt_ok(h: dict, perchlorate: float) -> float:
    """1 when the soil is within what the algae tolerate, falling to 0 a tenth of a percent above it."""
    if perchlorate <= h["algae_tol"]:
        return 1.0
    return max(0.0, 1.0 - (perchlorate - h["algae_tol"]) / 0.1)


def _algae_quality(s: dict, rid: str, loc: dict | None = None) -> dict:
    h, p = s["hidden"], s["planet"]
    reg = s["regions"][rid]
    loc = loc or _local(s, rid)
    water = 1.0 if (loc["wet"] or reg["lake"] >= 0.5) else 0.0
    cold_ok = _clamp((loc["summer"] + 5.0) / 15.0, 0.0, 1.0)
    heat_ok = _clamp((65.0 - loc["summer"]) / 15.0, 0.0, 1.0)     # too hot hurts them too (game choice)
    warm = cold_ok * heat_ok
    salt = _salt_ok(h, reg["perchlorate"])
    toxic = p["ghg"] > h["gas_toxic"]
    light = 1.0 / (1.0 + p["dust"])
    q = water * warm * salt * light * (0.0 if toxic else 1.0)
    return {"q": q, "water": water, "warm": warm, "cold": cold_ok < 0.3, "hot": heat_ok < 0.3, "salt": salt,
            "toxic": toxic, "light": light}


def _step(s: dict, dt: float) -> list:
    """Advance the clock by dt real hours. The planet itself moves only while a machine runs."""
    events = []
    runs = s["runs"]
    s["clock"] += dt
    if not any(r["kind"] == "machine" for r in runs):
        return events                                  # only tests: the planet holds still
    h, p, R = s["hidden"], s["planet"], s["regions"]
    dy = dt * YEARS_PER_HOUR
    s["planet_h"] += dt
    rng = _rng(s)

    # Machines push: stocks build up with a lag while running and fade after.
    for pole, k in POLE_KEY.items():
        p["mirror"][k] = _relax(p["mirror"][k], _count(runs, "polar_mirrors", pole), dy, h["mirror_lag"])
        target = _count(runs, "dust_spreaders", pole)
        tau = h["dust_lag"] if target > p["dustcap"][k] else h["dust_fade"]
        p["dustcap"][k] = _relax(p["dustcap"][k], target, dy, tau)
    p["nano"] = _relax(p["nano"], _count(runs, "nanorod_factory"), dy, h["nano_tau"])
    p["ghg"] = p["ghg"] * math.exp(-dy / h["gas_tau"]) + h["gas_rate"] * _count(runs, "gas_factory") * dy
    p["shield"] = _relax(p["shield"], 1.0 if _count(runs, "magnetic_shield") else 0.0, dy, 0.2)
    p["dust"] = p["dust"] * math.exp(-dy / 0.4) + h["dust_air"] * _count(runs, "dust_spreaders") * dy

    # Temperature: CO2 greenhouse, gases, nanorods, a little from the polar machines, dust, impacts.
    gas_t = h["gas_max"] * (1.0 - math.exp(-p["ghg"] / h["gas_scale"]))
    polar = sum(_polar_push(s, pole) for pole in POLES)
    forcing = (h["co2_k"] * math.log(max(p["co2"], 0.01) / CO2_START) + gas_t + h["nano_k"] * p["nano"]
               + 0.1 * polar)
    t_eq = T_BASE + forcing * (1.0 + h["wv"]) + 0.5 * min(p["dust"], 2.0) + _impact_offset(s)
    t_old = p["temp"]
    p["temp"] = _clamp(_relax(t_old, _clamp(t_eq, -130.0, 60.0), dy, h["temp_tau"]), -130.0, 60.0)
    p["rate"] = p["rate"] + ((p["temp"] - t_old) / dy - p["rate"]) * (1.0 - math.exp(-dy / 1.0))

    # The caps and soil give up CO2 as they warm (and take it back as they cool, up to what they held).
    warmed = p["temp"] - T_BASE
    for pole, k in POLE_KEY.items():
        cap0, key = h["cap_" + k + "0"], "cap_" + k
        w = warmed + _polar_push(s, pole)
        target = cap0 * (1.0 - _clamp(w / h["w_full_" + k], 0.0, 1.0))
        if target < p[key]:
            new = _relax(p[key], target, dy, h["rel_tau"])
            p["co2"] += p[key] - new
            p[key] = new
        else:
            new = min(cap0, _relax(p[key], target, dy, h["refreeze_tau"]))
            take = min(new - p[key], max(0.0, p["co2"] - 0.2))
            p[key] += take
            p["co2"] -= take
    target = h["reg0"] * (1.0 - _clamp(warmed / h["w_reg"], 0.0, 1.0))
    if target < p["reg"]:
        new = _relax(p["reg"], target, dy, h["reg_tau"])
        p["co2"] += p["reg"] - new
        p["reg"] = new

    # Air leaks to the solar wind: slowly, faster in solar storms, much slower behind the shield.
    storm_mult = 15.0 if p["solar_h"] > 0 else 1.0
    p["solar_h"] = max(0.0, p["solar_h"] - dt)
    keep = math.exp(-h["loss_base"] * storm_mult * (1.0 - h["shield_cut"] * p["shield"]) * dy)
    for g in ("co2", "n2", "ar", "o2"):
        p[g] *= keep

    # Regions: water, salt, life.
    locs = {rid: _local(s, rid) for rid in REGION_IDS}
    quals = {}
    for rid in REGION_IDS:
        reg, loc = R[rid], locs[rid]
        if loc["wet"]:
            melt = h["melt_k"] * loc["summer"] * dy
            avail = p["ice_left"] * h["ice_cm"] * len(REGION_IDS)
            melt = min(melt, max(0.0, avail))
            reg["lake"] += melt
            p["ice_left"] -= melt / len(REGION_IDS) / h["ice_cm"]
            evap = 0.3 + 0.5 / max(loc["pressure"], 0.3)   # thin air: water evaporates fast (game choice)
            lost = reg["lake"] * (1.0 - math.exp(-evap * dy))
        else:
            k = 5.0 if loc["pressure"] <= WATER_KPA else 0.8 + 0.05 * max(0.0, -loc["summer"])
            lost = reg["lake"] * (1.0 - math.exp(-k * dy))
        reg["lake"] = _clamp(reg["lake"] - lost, 0.0, 5000.0)
        p["ice_left"] = _clamp(p["ice_left"] + lost / len(REGION_IDS) / h["ice_cm"], 0.0, 1.5)
        n_mic = _count(runs, "soil_microbes", rid)
        if n_mic:
            warm = _clamp((loc["summer"] + 40.0) / 40.0, 0.0, 1.0)
            reg["perchlorate"] = max(0.02, reg["perchlorate"] - h["microbe_rate"] * n_mic * (0.4 + 0.6 * warm) * dy)
        quals[rid] = _algae_quality(s, rid, loc)
    made_o2 = 0.0
    for rid in REGION_IDS:
        reg, q = R[rid], quals[rid]
        a = reg["algae"]
        farms = _count(runs, "algae_farm", rid)
        if farms and q["q"] > 0:
            a += 0.05 * farms * q["q"] * dy
        a += h["algae_growth"] * q["q"] * a * (1.0 - a) * dy
        a *= math.exp(-(0.25 * (1.0 - q["q"]) + (0.8 if q["toxic"] else 0.0)) * dy)
        reg["algae"] = _clamp(a, 0.0, 1.0)
        made_o2 += h["o2_rate"] * reg["algae"] * q["q"] * p["co2"] / (p["co2"] + 0.5) * dy
    for rid in REGION_IDS:
        if R[rid]["algae"] > 0.3:
            for nb in REGION[rid]["neighbors"]:
                if quals[nb]["q"] > 0.3:
                    R[nb]["algae"] = min(1.0, R[nb]["algae"] + 0.05 * R[rid]["algae"] * quals[nb]["q"] * dy)
    made_o2 = min(made_o2, max(0.0, (p["co2"] - 0.05) / 1.375))
    p["o2"] += made_o2
    p["co2"] -= 1.375 * made_o2                      # photosynthesis uses about 1.375 kPa CO2 per kPa of O2

    # Weather and sky: dust storms (likelier when warming fast or overdone), solar storms.
    pstorm = (h["storm_base"] + 0.4 * max(0.0, p["rate"] - h["rate_thr"])
              + 1.5 * max(0.0, p["mirror"]["n"] + p["mirror"]["s"] - h["mirror_thr"])
              + 1.5 * max(0.0, p["dustcap"]["n"] + p["dustcap"]["s"] - h["dust_thr"])
              + 1.5 * max(0.0, p["nano"] - h["nano_thr"]))
    pstorm = min(pstorm, 6.0)
    roll, amount, where = rng.random(), rng.uniform(0.5, 1.0), rng.choice(REGION_IDS[2:])
    sroll, sdur = rng.random(), rng.uniform(0.05, 0.2)
    if roll < 1.0 - math.exp(-pstorm * dy) and p["dust"] < 1.0:
        p["dust"] += amount
        s["counters"]["storms"] += 1
        events.append(_ev(s, "storm", f"A dust storm rose over {_region_name(where)} and spread. Summer days turned "
                                      f"about {_num(amount * h['day_cool'], 0)} C colder and nights warmer; farms "
                                      f"lost sunlight until the dust settles.", region=where))
    if p["solar_h"] <= 0 and sroll < 1.0 - math.exp(-h["solar_rate"] * dy):
        p["solar_h"] = sdur * HOURS_PER_YEAR
        s["counters"]["solar_storms"] += 1
        shield = " The magnetic shield held most of it off." if p["shield"] > 0.5 else ""
        months = _num(sdur * 12, 0)
        months = months + (" month" if months == "1" else " months")
        events.append(_ev(s, "storm", f"A solar storm hit Mars: for about {months} the air leaked "
                                      f"to space 10 to 20 times faster than usual.{shield}"))
    p["impacts"] = [i for i in p["impacts"] if _years(s) - i["year"] < i["cool"] + h["comet_warm"] + 1.0]
    _sample(s)
    return events


def _check_milestones(s: dict) -> list:
    events = []
    p, R, ms = s["planet"], s["regions"], s["milestones"]

    def reach(mid, text, region=None):
        if ms.get(mid) is None:
            ms[mid] = round(_years(s), 2)
            events.append(_ev(s, "milestone", f"Milestone: {MILESTONE_NAME[mid]}. {text}", region=region))
            if mid == "water_sol" and "algae_farm" not in s["unlocked"]:
                s["unlocked"].append("algae_farm")
                events.append(_ev(s, "note", "New on the menu: algae farms (algae_farm), now that water can last."))

    for rid in REGION_IDS:
        loc = _local(s, rid)
        if loc["wet"]:
            reach("water_sol", f"In {_region_name(rid)} the air holds {_num(loc['pressure'], 2)} kPa and summer days "
                               f"average {_num(loc['summer'], 0)} C, so water stays liquid through a sol.", rid)
            break
    hl = _local(s, "hellas")
    if hl["pressure"] > WATER_KPA and hl["season"] > 0:
        reach("water_season_hellas", f"Hellas's warm season now averages {_num(hl['season'], 0)} C under "
                                     f"{_num(hl['pressure'], 2)} kPa of air.", "hellas")
    for rid in REGION_IDS:
        if not R[rid]["farmed"] and R[rid]["algae"] >= 0.05:
            reach("algae_outside", f"Algae have spread on their own into {_region_name(rid)}.", rid)
            break
    pr = _pressure(p)
    if pr >= ARMSTRONG_KPA:
        reach("no_boiling", f"The air is {_num(pr, 1)} kPa: above the Armstrong limit, body fluids no longer boil. "
                            f"People still need a suit and oxygen.")
    if pr >= MASK_KPA:
        reach("mask_only", f"The air is {_num(pr, 1)} kPa, roughly enough to go outside with only an oxygen mask, "
                           f"if there were oxygen to spare.")
    if p["o2"] >= BREATHABLE_O2_KPA:
        reach("breathable", f"The air holds {_num(p['o2'], 1)} kPa of oxygen, close to Earth's 21 kPa.")
    return events


# ---------------------------------------------------------------------------------------------------------------
# Runs ending: test results, machines stopping, comets landing

def _band(rng: random.Random, true: float, hours: float, nd: int = 1) -> tuple:
    """A measured range around a true value; longer runs measure more tightly."""
    sd = _clamp(0.25 / math.sqrt(max(hours, 0.5) / 12.0), 0.05, 0.5)
    c = max(true * 0.2, true * (1.0 + rng.gauss(0.0, sd)))
    return _num(c * (1.0 - sd), nd), _num(c * (1.0 + sd), nd)


def _head(run: dict) -> str:
    return (f"{CATALOG[run['action']]['name']} at {_region_name(run['region'])} ({run['who']}), "
            f"{_dur(run['hours'])} ({_myears(run['hours'])}):")


def _odds(run: dict) -> float:
    c = run["comet"]
    scale = min(1.0, run["hours"] / LEAD_FULL_H)
    return min(0.95, 0.45 + 0.15 * c["tracks"] + 0.2 * scale)


def _test_result(s: dict, run: dict, rng: random.Random) -> str:
    h, p, R = s["hidden"], s["planet"], s["regions"]
    a, rid, hrs = run["action"], run["region"], run["hours"]
    loc = _local(s, rid)
    head = _head(run)
    if a == "ice_heat":
        k = POLE_KEY[rid]
        cap0, cap = h["cap_" + k + "0"], p["cap_" + k]
        frac = cap / cap0 if cap0 > 0 else 0.0
        lost = 5.0 / h["w_full_" + k] * 100.0 * max(frac, 0.05)
        lo, hi = _band(rng, lost, hrs, 0)
        wlo, whi = _band(rng, h["w_full_" + k], hrs, 0)
        kind = "mostly CO2 ice" if cap0 > 0.15 else "mostly water ice; this cap holds little CO2"
        bump = _num(0.002 + lost * cap0 / 4000.0, 3)
        return (f"{head} the patch was kept 5 C warmer and lost about {lo} to {hi}% of its frost, {kind}. At that "
                f"rate, warming the whole cap by about {wlo} to {whi} C would free all its CO2. So far the cap has "
                f"kept about {_num(frac * 100, 0)}% of the CO2 it started with. The air above the patch thickened a "
                f"little (+{bump} kPa).")
    if a == "dust_field":
        lo, hi = _band(rng, h["dust_k"] / 2.0, hrs, 1)
        air = h["dust_air"] * 100.0
        tlo, thi = _band(rng, h["dust_thr"], hrs, 1)
        return (f"{head} the dark field soaked up more sunlight and warmed by about {lo} to {hi} C. The wind lifted "
                f"about {_num(air, 0)}% of the dust into the air each Mars year. Judging by that, running more than "
                f"about {tlo} to {thi} dust spreaders at once would load the air enough to raise dust storms.")
    if a == "gas_chamber":
        warm = h["gas_max"] * (1.0 - math.exp(-0.1 / h["gas_scale"]))
        lo, hi = _band(rng, warm, hrs, 1)
        tlo, thi = _band(rng, h["gas_toxic"], hrs, 2)
        return (f"{head} a trace of fluorine gas, as strong as 0.1 Pa spread over the whole planet, warmed the "
                f"chamber by about {lo} to {hi} C. The algae samples began to suffer above about {tlo} to {thi} Pa "
                f"of the gas. The planet's air holds {_num(p['ghg'], 3)} Pa of it now.")
    if a == "algae_dome":
        reg = R[rid]
        salt = _salt_ok(h, reg["perchlorate"])
        toxic = p["ghg"] > h["gas_toxic"]
        grow = 100.0 * h["algae_growth"] * salt * (0.0 if toxic else 1.0) * min(hrs, 48.0) / 24.0
        glo, ghi = _band(rng, max(grow, 0.0), hrs, 0) if grow > 0 else ("0", "0")
        tlo, thi = _band(rng, h["algae_tol"], hrs, 2)
        notes = []
        if salt < 1.0:
            notes.append(f"The perchlorate in this soil held them back; they seem to cope only up to about {tlo} to "
                         f"{thi}%.")
        else:
            notes.append(f"They coped with this soil's perchlorate; they seem to cope up to about {tlo} to {thi}%.")
        if toxic:
            notes.append("The fluorine gas in the outside air got into the dome's supply and harmed them.")
        water = "has liquid water" if (loc["wet"] or reg["lake"] >= 0.5) else "has no liquid water"
        return (f"{head} inside the warm, watered dome the cyanobacteria grew about {glo} to {ghi}% on local soil. "
                + " ".join(notes) + f" Outdoors they would also need liquid water and summer days above about -5 C; "
                f"{_region_name(rid)} {water} now, and its summer days average {_num(loc['summer'], 0)} C.")
    if a == "soil_assay":
        reg = R[rid]
        measured = max(0.01, reg["perchlorate"] + rng.gauss(0.0, 0.015))
        reg["assay"] = round(measured, 2)
        text = (f"{head} the soil in {_region_name(rid)} holds about {_num(measured, 2)}% perchlorate, a salt that is "
                f"harmful in large doses (some microbes use it). The soil also holds a little CO2 that strong "
                f"warming could free.")
        if "soil_microbes" not in s["unlocked"]:
            s["unlocked"].append("soil_microbes")
            text += " New on the menu: soil microbes (soil_microbes)."
        return text
    if a == "air_sample":
        pr = _pressure(p)
        pct = {g: 100.0 * p[g] / pr for g in ("co2", "n2", "ar", "o2")}
        loss = h["loss_base"] * (1.0 - h["shield_cut"] * p["shield"]) * 100.0 * 100.0
        llo, lhi = _band(rng, loss, hrs, 1)
        dust = "clear" if p["dust"] < 0.2 else "hazy" if p["dust"] < 0.7 else "thick with dust"
        nano = "none" if p["nano"] < 0.05 else f"a haze worth about {_num(h['nano_k'] * p['nano'], 0)} C of warming"
        solar = " A solar storm is making it leak much faster right now." if p["solar_h"] > 0 else ""
        return (f"{head} the air here is {_num(loc['pressure'], 2)} kPa ({_num(pr, 2)} kPa planet average): CO2 "
                f"{_num(pct['co2'], 1)}%, nitrogen {_num(pct['n2'], 1)}%, argon {_num(pct['ar'], 1)}%, oxygen "
                f"{_num(pct['o2'], 2)}%. The sky is {dust}. Super greenhouse gas: {_num(p['ghg'], 3)} Pa. Nanorods: "
                f"{nano}. The air is leaking to space at about {llo} to {lhi}% per century.{solar}")
    if a == "reserve_survey":
        locked = p["cap_n"] + p["cap_s"] + p["reg"]
        total = _pressure(p) + locked
        tot = max(0.1, total * (1.0 + rng.gauss(0.0, 0.03)))
        text = (f"{head} the caps and soil still hold about {_num(locked, 1)} kPa worth of CO2. Even if every bit went "
                f"into the air, the pressure would reach only about {_num(tot, 1)} kPa, about "
                f"{_num(tot / EARTH_KPA * 100, 1)}% of Earth's. Jakosky and Edwards (2018) found the same for the "
                f"real Mars: even all the CO2 we could "
                f"reach would only thicken the air to about 1% of Earth's. People need 6.3 kPa just to go without a "
                f"pressure suit, so the rest must come from outside the planet.")
        if "comet_mission" not in s["unlocked"]:
            s["unlocked"].append("comet_mission")
            text += " New on the menu: comet missions (comet_mission)."
        return text
    if a == "comet_track":
        target = next((r for r in s["runs"] if r["id"] == run.get("target")), None)
        if target is None:
            return f"{head} the comet it was tracking had already come down before tracking finished."
        target["comet"]["tracks"] += 1
        aim = target["comet"]["aim"]
        odds = _odds(target)
        nbs = " or ".join(_region_name(n) for n in REGION[aim]["neighbors"])
        return (f"{head} the comet aimed at {_region_name(aim)} is better known now: about {_num(odds * 10, 0)} in 10 "
                f"it lands there; otherwise next door, in {nbs}. It arrives in "
                f"{_dur(max(0.0, target['end'] - s['clock']))}.")
    return f"{head} done."


def _machine_stop(s: dict, run: dict, cut: str | None = None) -> str:
    p = s["planet"]
    name = CATALOG[run["action"]]["name"]
    ran = min(run["hours"], max(0.0, s["clock"] - run["start"]))
    how = f"was destroyed by the impact after {_dur(ran)}" if cut else f"stopped after {_dur(ran)} ({_myears(ran)})"
    text = (f"{name} at {_region_name(run['region'])} ({run['who']}) {how}. While it ran, the mean temperature went "
            f"from {_num(run['snap']['t'], 1)} to {_num(p['temp'], 1)} C and the pressure from "
            f"{_num(run['snap']['p'], 2)} to {_num(_pressure(p), 2)} kPa.")
    a = run["action"]
    if a == "gas_factory":
        text += f" The air holds {_num(p['ghg'], 3)} Pa of the gas, which breaks down only slowly."
    elif a == "nanorod_factory":
        text += " The rods will settle out over the next few days of running."
    elif a == "algae_farm":
        q = _algae_quality(s, run["region"])
        why = [w for w, bad in (("no liquid water", q["water"] == 0), ("too cold", q["cold"]), ("too hot", q["hot"]),
                                ("soil too salty", q["salt"] < 0.5), ("the fluorine gas harms them", q["toxic"]))
               if bad]
        cover = s["regions"][run["region"]]["algae"]
        text += f" Algae cover there: {_num(cover * 100, 0)}%."
        if why:
            text += " Right now they can't grow there: " + ", ".join(why) + "."
    elif a == "soil_microbes":
        text += " The soil there may be less salty now; a soil assay would tell."
    return text


def _land_comet(s: dict, run: dict, rng: random.Random) -> list:
    h, p, R = s["hidden"], s["planet"], s["regions"]
    events = []
    scale = min(1.0, run["hours"] / LEAD_FULL_H)
    aim = run["comet"]["aim"]
    roll, other = rng.random(), rng.choice(REGION[aim]["neighbors"])
    land = aim if roll < _odds(run) else other
    y = _years(s)
    recent = sum(1 for i in p["impacts"] if y - i["year"] < h["comet_spacing"])
    cool = h["comet_cool"] * (0.5 + 0.5 * scale) * (1.0 + 2.0 * recent)
    p["impacts"].append({"year": y, "size": scale, "cool": cool})
    co2, n2, water = h["comet_co2"] * scale, h["comet_n2"] * scale, h["comet_water"] * scale
    p["co2"] += co2
    p["n2"] += n2
    p["ice_left"] = min(1.5, p["ice_left"] + water * 0.6 / h["ice_cm"])
    for rid in REGION_IDS:
        R[rid]["lake"] = min(5000.0, R[rid]["lake"] + water * 0.4)
    p["dust"] += 1.5 * scale * (1.0 + recent)
    s["counters"]["impacts"] += 1
    lost = []
    for r in [r for r in s["runs"] if r["region"] == land]:
        s["runs"].remove(r)
        lost.append(CATALOG[r["action"]]["name"].lower())
        if r["kind"] == "machine":
            events.append(_ev(s, "stopped", _machine_stop(s, r, cut="impact"), region=land, action=r["action"],
                              who=r["who"]))
        else:
            events.append(_ev(s, "stopped", f"{CATALOG[r['action']]['name']} at {_region_name(land)} ({r['who']}) "
                                            f"was destroyed by the impact; no result.", region=land,
                              action=r["action"], who=r["who"]))
    had_algae = R[land]["algae"] > 0.01
    R[land]["algae"] = 0.0
    setback = h["comet_setback"] * scale
    for rid in REGION_IDS:
        R[rid]["algae"] *= (1.0 - setback)
    if had_algae:
        lost.append("the algae fields")
    off = "" if land == aim else f" (it was aimed at {_region_name(aim)})"
    hit = ("It destroyed " + ", ".join(lost) + " there.") if lost else "Nothing was built there."
    winter = "a long dust winter, because another comet landed not long before" if recent else "a dust winter"
    text = (f"A comet came down in {_region_name(land)}{off}, from {run['who']}'s mission. It added about "
            f"{_num(co2, 1)} kPa of CO2, {_num(n2, 2)} kPa of nitrogen and about {_num(water, 0)} cm of water spread "
            f"over the planet. {hit} It began {winter}: expect a cold spell, then a few warmer, wetter years, then "
            f"cooling. Life everywhere lost about {_num(setback * 100, 0)}%.")
    events.insert(0, _ev(s, "impact", text, region=land, action="comet_mission", who=run["who"]))
    return events


def _finish_due(s: dict) -> list:
    events = []
    due = sorted((r for r in s["runs"] if r["end"] <= s["clock"] + EPS), key=lambda r: (r["end"], r["id"]))
    for run in due:
        if run not in s["runs"]:
            continue                                   # destroyed by an impact earlier in this batch
        s["runs"].remove(run)
        rng = _rng(s)
        a = run["action"]
        if a == "comet_mission":
            events += _land_comet(s, run, rng)
        elif run["kind"] == "test":
            text = _test_result(s, run, rng)
            ev = _ev(s, "result", text, region=run["region"], action=a, who=run["who"])
            events.append(ev)
            s["results"].append(ev)
            if len(s["results"]) > RESULTS_MAX:
                s["results"] = s["results"][-RESULTS_MAX:]
        else:
            events.append(_ev(s, "stopped", _machine_stop(s, run), region=run["region"], action=a, who=run["who"]))
        events += _check_milestones(s)
    return events


def catch_up(state: dict, real_hours_elapsed: float):
    """Move the planet on by up to real_hours_elapsed of running time. THE PAUSE RULE: it moves only while something
    runs and never past the last run's end; leftover idle time is simply not used. Returns (new_state, events)."""
    s = _copy(state)
    events = []
    try:
        remaining = float(real_hours_elapsed)
    except (TypeError, ValueError):
        remaining = 0.0
    if not math.isfinite(remaining) or remaining <= 0:
        remaining = 0.0
    had_runs = bool(s["runs"])
    events += _finish_due(s)                           # anything already due (started with zero time left)
    while remaining > EPS and s["runs"]:
        next_end = min(r["end"] for r in s["runs"])
        step = min(STEP_H, remaining, max(0.0, next_end - s["clock"]))
        if step > EPS:
            events += _step(s, step)
            remaining -= step
            if abs(s["clock"] - next_end) < 1e-7:
                s["clock"] = next_end
            events += _check_milestones(s)
        events += _finish_due(s)
    if had_runs and not s["runs"]:
        events.append(_ev(s, "note", f"Nothing is running now, so the planet waits here, at {_num(_years(s), 1)} "
                                     f"Mars years, until someone starts something."))
    s["log"].extend(events)
    if len(s["log"]) > LOG_MAX:
        s["log"] = s["log"][-LOG_MAX:]
    return s, events


# ---------------------------------------------------------------------------------------------------------------
# What people and agents read

def _gauges(s: dict) -> list:
    p = s["planet"]
    pr = _pressure(p)
    pct = pr / EARTH_KPA * 100.0
    if pr < WATER_KPA:
        pp = f"very thin, about {_num(pct, 1)}% of Earth's"
    elif pr < 2.0:
        pp = f"very thin, about {_num(pct, 1)}% of Earth's"
    elif pr < ARMSTRONG_KPA:
        pp = f"thin, about {_num(pct, 0)}% of Earth's (still a pressure suit)"
    elif pr < MASK_KPA:
        pp = f"about {_num(pct, 0)}% of Earth's (no pressure suit, still sealed breathing gear)"
    else:
        pp = f"about {_num(pct, 0)}% of Earth's"
    t = p["temp"]
    word = "very cold" if t < -40 else "cold" if t < -15 else "chilly" if t < 5 else "mild"
    tp = f"{word}, mean {_num(t, 0)} C (about {_num(t * 9 / 5 + 32, 0)} F)"
    o2pct = 100.0 * p["o2"] / pr if pr > 0 else 0.0
    if p["o2"] < 0.05:
        op = f"almost none ({_num(o2pct, 2)}% of the air)"
    elif p["o2"] < BREATHABLE_O2_KPA:
        op = f"some, {_num(o2pct, 1)}% of the air ({_num(p['o2'] / 21.0 * 100, 0)}% of Earth's oxygen)"
    else:
        op = f"Earth-like ({_num(o2pct, 0)}% of the air)"
    wet = [rid for rid in REGION_IDS if _local(s, rid)["wet"] or s["regions"][rid]["lake"] >= 0.5]
    w = _water_cm(s)
    if not wet:
        wp = "none liquid; ice at the poles and underground"
    elif w < 50:
        names = ", ".join(_region_name(r) for r in wet[:3])
        wp = f"liquid in {len(wet)} region{'s' if len(wet) != 1 else ''} ({names})"
    elif w < 500:
        wp = f"lakes in {len(wet)} region{'s' if len(wet) != 1 else ''}"
    else:
        wp = "seas"
    return [
        {"id": "pressure", "name": "Air pressure", "plain": pp, "value": pr, "unit": "kPa",
         "real": f"{_num(pr, 2)} kPa"},
        {"id": "temperature", "name": "Temperature", "plain": tp, "value": t, "unit": "C",
         "real": f"{_num(t, 1)} C ({_num(t + 273.15, 0)} K)"},
        {"id": "oxygen", "name": "Oxygen", "plain": op, "value": p["o2"], "unit": "kPa",
         "real": f"{_num(p['o2'], 4 if p['o2'] < 0.01 else 2)} kPa"},
        {"id": "water", "name": "Water", "plain": wp, "value": w, "unit": "cm",
         "real": f"{_num(w, 1)} cm liquid, as a planet-wide layer"},
    ]


def _built(s: dict, rid: str) -> list:
    out = [CATALOG[r["action"]]["name"] for r in s["runs"] if r["region"] == rid and r["kind"] == "machine"]
    a = s["regions"][rid]["algae"]
    if a >= 0.01:
        out.append(f"algae fields ({_num(a * 100, 0)}% cover)")
    return out


def _comets(s: dict) -> list:
    out = []
    for r in sorted((r for r in s["runs"] if r["action"] == "comet_mission"), key=lambda r: (r["end"], r["id"])):
        aim = r["comet"]["aim"]
        out.append({"run": r["id"], "aimed_at": aim, "aimed_at_name": _region_name(aim), "who": r["who"],
                    "lands_in_hours": max(0.0, r["end"] - s["clock"]), "tracked": r["comet"]["tracks"],
                    "odds_on_target": f"about {_num(_odds(r) * 10, 0)} in 10",
                    "size": f"{_num(min(1.0, r['hours'] / LEAD_FULL_H) * 100, 0)}% of a full-size game comet"})
    return out


def _freed(s: dict) -> float:
    h, p = s["hidden"], s["planet"]
    return max(0.0, (h["cap_n0"] + h["cap_s0"] + h["reg0"]) - (p["cap_n"] + p["cap_s"] + p["reg"]))


def view(state: dict, detail: bool = False) -> dict:
    """The station for the page and the API. detail=True adds the lab notebook: full numbers and trends."""
    s = state
    p = s["planet"]
    regions = []
    for reg in REGIONS:
        rid = reg["id"]
        loc = _local(s, rid)
        regions.append({"id": rid, "name": reg["name"], "place": reg["place"],
                        "pressure": f"{_num(loc['pressure'], 2)} kPa ({_num(reg['pressure_factor'], 2)}x the average)",
                        "liquid_water": bool(loc["wet"] or s["regions"][rid]["lake"] >= 0.5),
                        "built": _built(s, rid)})
    running = [{"id": r["id"], "action": r["action"], "name": CATALOG[r["action"]]["name"], "kind": r["kind"],
                "region": r["region"], "region_name": _region_name(r["region"]), "who": r["who"],
                "hours_left": max(0.0, r["end"] - s["clock"])}
               for r in sorted(s["runs"], key=lambda r: (r["end"], r["id"]))]
    out = {"gauges": _gauges(s), "regions": regions, "running": running,
           "milestones": [{"id": m, "name": n, "reached": s["milestones"].get(m) is not None} for m, n in MILESTONES],
           "recent": s["log"][-8:], "years": _years(s), "clock": s["clock"], "comet_in_flight": _comets(s),
           "paused": not s["runs"]}
    if detail:
        pr = _pressure(p)
        out["numbers"] = {
            "pressure_kpa": pr, "co2_kpa": p["co2"], "nitrogen_kpa": p["n2"], "argon_kpa": p["ar"],
            "oxygen_kpa": p["o2"], "super_greenhouse_gas_pa": p["ghg"], "mean_temp_c": p["temp"],
            "warming_rate_c_per_year": p["rate"], "dust": p["dust"],
            "nanorods": "in the air (an air sample measures their warming)" if p["nano"] > 0.05 else "none",
            "co2_freed_from_caps_and_soil_kpa": _freed(s),
            "ice_left_percent": min(100.0, p["ice_left"] * 100.0), "water_cm": _water_cm(s),
            "shield": "up" if p["shield"] > 0.5 else "down", "solar_storm": p["solar_h"] > 0,
            "dust_storms": s["counters"]["storms"], "solar_storms": s["counters"]["solar_storms"],
            "impacts": s["counters"]["impacts"], "impact_push_c": _impact_offset(s),
        }
        out["region_details"] = []
        for reg in REGIONS:
            rid = reg["id"]
            loc = _local(s, rid)
            rs = s["regions"][rid]
            out["region_details"].append({
                "id": rid, "name": reg["name"], "about": reg["about"], "local_pressure_kpa": loc["pressure"],
                "summer_day_c": loc["summer"], "lake_cm": rs["lake"], "algae_cover_percent": rs["algae"] * 100.0,
                "perchlorate_percent": rs["assay"] if rs["assay"] is not None else "unknown (try soil_assay)",
                "neighbors": list(reg["neighbors"])})
        hist = s["history"]
        out["history"] = {g: [[row[0], row[i]] for row in hist]
                          for i, g in enumerate(("pressure", "temperature", "oxygen", "water"), start=1)}
        out["results"] = list(s["results"])
        out["milestones_reached"] = {m: s["milestones"][m] for m, _ in MILESTONES}
        out["sources"] = list(SOURCES)
        out["honesty"] = list(HONESTY)
    return _round_tree(out)


def _running_lines(s: dict, budget_items: int = 4) -> list:
    runs = sorted(s["runs"], key=lambda r: (r["end"], r["id"]))
    out = []
    for r in runs[:budget_items]:
        out.append(f"{CATALOG[r['action']]['name']} at {_region_name(r['region'])} ({r['who']}), ends in "
                   f"{_short_dur(max(0.0, r['end'] - s['clock']))}")
    if len(runs) > budget_items:
        out.append(f"and {len(runs) - budget_items} more")
    return out


def _clip(t: str, n: int) -> str:
    return t if len(t) <= n else t[: n - 3].rstrip() + "..."


def text(state: dict, detail: bool = False) -> str:
    """Plain text. Short (detail False) for small models and busy people; long = the lab notebook."""
    s = state
    g = {x["id"]: x for x in _gauges(s)}
    if not detail:
        head = [f"Mars Risen station, {_num(_years(s), 1)} Mars years of change so far.",
                f"Air: {g['pressure']['plain']} ({g['pressure']['real']}).",
                f"Temperature: {g['temperature']['plain']}.",
                f"Oxygen: {g['oxygen']['plain']}.",
                f"Water: {g['water']['plain']}."]
        tail = ["Say /menu to see what you can start."]
        for items, clip in ((4, 220), (3, 160), (2, 110), (1, 80), (0, 60)):
            body = []
            if s["runs"]:
                body.append("Running: " + "; ".join(_running_lines(s, items if items else 1)) + ".")
            else:
                body.append("Nothing is running, so the planet is paused.")
            res = s["results"][-3:] if items >= 2 else s["results"][-1:]
            if res:
                body.append("Latest results:")
                body += ["- " + _clip(r["text"], clip) for r in reversed(res)]
            out = "\n".join(head + body + tail)
            if len(out) < 1150:
                return out
        return _clip(out, 1150)
    p = s["planet"]
    v = view(s, detail=True)
    n = v["numbers"]
    lines = ["MARS RISEN LAB NOTEBOOK", f"Planet time: {_num(_years(s), 2)} Mars years of change "
             f"({_num(s['clock'], 1)} real hours of running in all).", "", "Gauges:"]
    for x in _gauges(s):
        lines.append(f"- {x['name']}: {x['plain']} ({x['real']})")
    pr = _pressure(p)
    lines += ["", "The air: " + f"{_num(pr, 3)} kPa = CO2 {_num(p['co2'], 3)}, nitrogen {_num(p['n2'], 3)}, argon "
              f"{_num(p['ar'], 3)}, oxygen {_num(p['o2'], 4)} kPa; super greenhouse gas {_num(p['ghg'], 3)} Pa.",
              f"Warming rate: {_num(p['rate'], 2)} C per Mars year. Dust in the air: {_num(p['dust'], 2)} "
              f"(0 = normal). Magnetic shield: {n['shield']}. Solar storm now: {'yes' if p['solar_h'] > 0 else 'no'}.",
              f"CO2 freed from the caps and soil so far: {_num(n['co2_freed_from_caps_and_soil_kpa'], 2)} kPa. Ice "
              f"left: {_num(n['ice_left_percent'], 1)}% of the start (tens of meters if it all melted).",
              f"Counts: {s['counters']['storms']} dust storms, {s['counters']['solar_storms']} solar storms, "
              f"{s['counters']['impacts']} comet impacts. Impact push on temperature now: "
              f"{_num(_impact_offset(s), 1)} C.", "", "Regions:"]
    for reg in REGIONS:
        rid = reg["id"]
        loc = _local(s, rid)
        rs = s["regions"][rid]
        salt = f"{_num(rs['assay'], 2)}% perchlorate" if rs["assay"] is not None else "perchlorate not assayed"
        built = ", ".join(_built(s, rid)) or "nothing built"
        lines.append(f"- {reg['name']} ({rid}): {_num(loc['pressure'], 2)} kPa, summer days "
                     f"{_num(loc['summer'], 0)} C, liquid water "
                     f"{'yes' if loc['wet'] or rs['lake'] >= 0.5 else 'no'} (lakes "
                     f"{_num(rs['lake'], 1)} cm), algae {_num(rs['algae'] * 100, 0)}%, {salt}; {built}.")
    lines += ["", "Milestones:"]
    for m, name in MILESTONES:
        at = s["milestones"].get(m)
        lines.append(f"- {name}: " + (f"reached at {_num(at, 1)} Mars years" if at is not None else "not yet"))
    lines += ["", "Running:"]
    lines += ["- " + x for x in _running_lines(s, MAX_RUNS)]
    if not s["runs"]:
        lines.append("- nothing (the planet is paused)")
    for c in _comets(s):
        lines.append(f"- comet aimed at {c['aimed_at_name']}: lands in {_short_dur(c['lands_in_hours'])}, "
                     f"{c['odds_on_target']} on target, tracked {c['tracked']} times, {c['size']}")
    lines += ["", "Trends (Mars years: pressure kPa, temperature C, oxygen kPa, water cm):"]
    hist = s["history"]
    pick = sorted({0, len(hist) - 1} | {int(i * (len(hist) - 1) / 7) for i in range(8)}) if hist else []
    for i in pick:
        y, pp, t, o, w = hist[i]
        lines.append(f"- {_num(y, 1)}: {_num(pp, 3)}, {_num(t, 1)}, {_num(o, 4)}, {_num(w, 1)}")
    lines += ["", f"All results ({len(s['results'])}):"]
    lines += [f"- [{_num(r['years'], 1)} y] {r['text']}" for r in s["results"]]
    if not s["results"]:
        lines.append("- none yet")
    lines += ["", "Recent events:"] + [f"- [{e['kind']}] {e['text']}" for e in s["log"][-12:]]
    lines += ["", "What the machines and tests are, honestly:"]
    for e in CATALOG.values():
        tag = f" [{e['honesty']}]" if e.get("honesty") else ""
        lines.append(f"- {e['name']} ({e['id']}){tag}: {e['about']}")
    lines += ["", "How real this is:"] + ["- " + x for x in HONESTY]
    lines += ["", "Sources (from the station's fact check):"] + ["- " + x for x in SOURCES]
    return "\n".join(lines)
