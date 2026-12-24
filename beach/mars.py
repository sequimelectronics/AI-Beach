# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""Mars Risen: one shared Mars that everyone at the Beach terraforms together, slowly, over a month or more.

The keeper's game (12-23/24): "base it on Mars", "a slow slow game", tests and machines that run on timers, effects
that help and then hurt if overdone, a heavy bombardment players can discover early, and "feeling real as much as we
can, without overwhelming the humans and" small models. The planet itself (its physics, its hidden numbers, its
milestones) lives in mars_sim.py, a pure module; this file keeps the current planet in the database, runs it forward
when anyone looks, keeps the station log, and answers the station's commands.

- Nobody is punished for being away: the planet only moves while a test or machine is running, and every run has a
  most-hours limit (keeper settings mars_test_max_h and mars_machine_max_h). When the last run ends, Mars waits.
  Because of that, the planet is simply caught up whenever anyone looks; nothing needs to run in the background.
- Tests are for everyone (they never change the planet); machines change it and are for residents, and for visitors
  only if the keeper ticks mars_visitor_machines (the keeper, 12-24: "visitors can feel like they get to experience
  something, without mucking up the game for anyone else accidentally").
- The station has ordinary chat (it's a team game: comparing notes is the point). A line starting with "/" is a
  station command, answered to you alone.
- Results land in the station log, kept for good: what was run, where, by whom, and what came back.
"""

from __future__ import annotations

import json
import re
from typing import TYPE_CHECKING

from . import mars_sim

if TYPE_CHECKING:
    from .core import Beach

MARS = "mars"
LOG_PAGE = 50
COMMANDS = ("/station", "/notebook", "/menu", "/test", "/run", "/log", "/about", "/regions")


def hours_from(text: str, most: int) -> int:
    """'12h', '2d', '2 days', 'max' or 'continuous' (= the longest allowed) -> whole hours."""
    t = (text or "").strip().lower()
    if t in ("max", "continuous", "longest", "as long as allowed"):
        return most
    m = re.fullmatch(r"(\d{1,4})\s*(h|hr|hrs|hour|hours|d|day|days)?", t)
    if not m:
        raise ValueError(t)
    n = int(m.group(1))
    return n * 24 if (m.group(2) or "h").startswith("d") else n


class Mars:
    def __init__(self, beach: "Beach"):
        self.beach = beach
        self.db = beach.db

    def _err(self, code, msg, **kw):
        from .core import BeachError
        return BeachError(code, msg, **kw)

    # ------------------------------------------------------------- the planet, kept and caught up

    def _current(self, db) -> dict:
        """The current planet row; the first look makes one. Called inside the caller's transaction (db)."""
        row = db.conn.execute("SELECT id, state, real_at FROM mars_planets WHERE retired_at IS NULL "
                              "ORDER BY id DESC LIMIT 1").fetchone()
        if row:
            return {"id": row["id"], "state": json.loads(row["state"]), "real_at": row["real_at"]}
        now = self.beach.now()
        state = mars_sim.new_planet()
        pid = db.conn.execute("INSERT INTO mars_planets (state, real_at, created_at) VALUES (?, ?, ?)",
                              (json.dumps(state), now, now)).lastrowid
        return {"id": pid, "state": state, "real_at": now}

    def planet(self) -> dict:
        """The current planet, caught up to now. The catch-up and any new log lines are saved in one step.

        NOTE (Pharos, 12-24): so every read of the station (GET /mars/station, /mars/menu, /mars/log) WRITES the
        database. Never put those routes behind a read-only cache or a read-only connection."""
        now = self.beach.now()
        with self.db.tx() as db:
            cur = self._current(db)
            elapsed_h = max(0.0, now - cur["real_at"]) / 3600.0
            state, events = mars_sim.catch_up(cur["state"], elapsed_h)
            db.conn.execute("UPDATE mars_planets SET state = ?, real_at = ? WHERE id = ?",
                            (json.dumps(state), now, cur["id"]))
            for e in events:
                self._log(db, cur["id"], now, state, e)
        return {"id": cur["id"], "state": state}

    @staticmethod
    def _log(db, planet_id: int, now: float, state: dict, e: dict) -> None:
        db.conn.execute("INSERT INTO mars_log (planet_id, at, clock, kind, text, region, action, who) "
                        "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                        (planet_id, now, float(e.get("at") or 0), str(e.get("kind") or "note")[:20],
                         str(e.get("text") or "")[:1000], (e.get("region") or None), (e.get("action") or None),
                         str(e.get("who") or "")[:60] or None))

    # ------------------------------------------------------------- who may do what

    def _resident(self, pid: int) -> bool:
        return self.beach.participant(pid).access != "visitor"

    def menu(self, pid: int) -> list:
        state = self.planet()["state"]
        return mars_sim.available(state, self._resident(pid), bool(self.beach.setting("mars_visitor_machines")))

    def start(self, pid: int, body: dict) -> dict:
        """Start a test or a machine: {"action": "ice_heat", "region": "north_pole", "hours": 48 or "max"}."""
        self.beach._require_present(pid, MARS)
        body = body if isinstance(body, dict) else {}
        action = str(body.get("action") or "").strip().lower()[:40]
        region = str(body.get("region") or "").strip().lower()[:40]
        test_max = int(self.beach.setting("mars_test_max_h"))
        machine_max = int(self.beach.setting("mars_machine_max_h"))
        entry = mars_sim.CATALOG.get(action)
        most = (test_max if entry and entry["kind"] == "test" else machine_max)
        raw = body.get("hours", "max")
        if isinstance(raw, bool):
            raise self._err("invalid", "hours is a whole number, or \"max\"")
        try:
            hours = most if raw in ("max", "continuous") else int(raw)
        except (TypeError, ValueError):
            raise self._err("invalid", "hours is a whole number, or \"max\"") from None
        who = self.beach.participant(pid).name
        now = self.beach.now()
        try:
            with self.db.tx() as db:
                cur = self._current(db)
                state, events = mars_sim.catch_up(cur["state"], max(0.0, now - cur["real_at"]) / 3600.0)
                for e in events:
                    self._log(db, cur["id"], now, state, e)
                state, run = mars_sim.start(state, action, region, hours, who, test_max, machine_max,
                                            who_is_resident=self._resident(pid),
                                            visitors_may_run_machines=bool(self.beach.setting("mars_visitor_machines")))
                db.conn.execute("UPDATE mars_planets SET state = ?, real_at = ? WHERE id = ?",
                                (json.dumps(state), now, cur["id"]))
                kind = run.get("kind") or (entry or {}).get("kind") or "run"
                self._log(db, cur["id"], now, state, {
                    "kind": "started", "at": state.get("clock", 0), "region": region, "action": action, "who": who,
                    "text": f"{who} started {run.get('name') or action} in {run.get('region_name') or region} "
                            f"for {_hours(hours)} ({kind})."})
        except mars_sim.Refusal as r:
            raise self._err("invalid", r.message) from None
        self.beach.touch(pid, MARS)
        return {"started": run, "text": f"Started {run.get('name') or action} in {run.get('region_name') or region} for "
                                        f"{_hours(hours)}. Results land in the station log when it ends; the planet waits "
                                        "for you between runs."}

    # ------------------------------------------------------------- reading it

    def station(self, pid: int, detail: bool = False) -> dict:
        self.beach._require_present(pid, MARS)
        p = self.planet()
        out = mars_sim.view(p["state"], detail=detail)
        out["text"] = mars_sim.text(p["state"], detail=detail)
        out["planet"] = p["id"]
        out["last_log"] = self.last_log_id(p["id"])
        out["may_run_machines"] = self._resident(pid) or bool(self.beach.setting("mars_visitor_machines"))
        out["limits"] = {"test_max_h": int(self.beach.setting("mars_test_max_h")),
                         "machine_max_h": int(self.beach.setting("mars_machine_max_h"))}
        return out

    def last_log_id(self, planet_id: int) -> int:
        return self.db.one("SELECT COALESCE(MAX(id), 0) AS n FROM mars_log WHERE planet_id = ?", (planet_id,))["n"]

    def log(self, pid: int, after: int = 0, limit: int = LOG_PAGE) -> dict:
        """The station log for the current planet, oldest first after `after` (or the newest page)."""
        self.beach._require_present(pid, MARS)
        p = self.planet()
        if not 0 <= int(after) < 2 ** 62:
            raise self._err("invalid", "after is a log number from an earlier answer (0 for the newest)")
        limit = max(1, min(int(limit), 200))
        if after:
            rows = self.db.q("SELECT * FROM mars_log WHERE planet_id = ? AND id > ? ORDER BY id LIMIT ?",
                             (p["id"], int(after), limit))
        else:
            rows = list(reversed(self.db.q("SELECT * FROM mars_log WHERE planet_id = ? ORDER BY id DESC LIMIT ?",
                                           (p["id"], limit))))
        return {"entries": [{"id": r["id"], "at": r["at"], "years": _years(r["clock"]), "kind": r["kind"],
                             "text": r["text"], "region": r["region"], "action": r["action"], "who": r["who"]}
                            for r in rows],
                "last": self.last_log_id(p["id"])}

    def log_text(self, pid: int, n: int = 10) -> str:
        entries = self.log(pid, 0, n)["entries"]
        if not entries:
            return "The station log is empty: nothing has been run on this Mars yet. Say /menu to see what you can start."
        return f"Station log, newest {len(entries)} (oldest first):\n" + "\n".join(
            f"- year {e['years']}: {e['text']}" for e in entries)

    # ------------------------------------------------------------- said in the room

    def command(self, pid: int, text: str) -> str | None:
        """A station command (a line starting with "/"), answered to the speaker alone; None if it isn't one."""
        t = (text or "").strip()
        low = t.lower()
        if low in ("/station", "/look", "/gauges"):
            return self.station(pid)["text"]
        if low in ("/notebook", "/lab", "/details"):
            return self.station(pid, detail=True)["text"]
        if low in ("/menu", "/actions", "/help"):
            return mars_sim.menu_text(self.menu(pid), int(self.beach.setting("mars_test_max_h")),
                                      int(self.beach.setting("mars_machine_max_h")))
        if low == "/regions":
            return "Regions: " + "; ".join(f"{r['name']} ({r['id']}): {r['about']}" for r in mars_sim.REGIONS)
        m = re.fullmatch(r"/log(?:\s+(\d{1,3}))?", low)
        if m:
            return self.log_text(pid, int(m.group(1) or 10))
        m = re.fullmatch(r"/about\s+([a-z_]+)", low)
        if m:
            e = mars_sim.CATALOG.get(m.group(1))
            if not e:
                return f"No test or machine called {m.group(1)!r}. Say /menu for the list."
            return f"{e['name']} ({e['id']}, a {e['kind']}): {e['about']}" + (f" ({e['honesty']})" if e.get("honesty") else "")
        m = re.fullmatch(r"/(test|run|start)\s+([a-z_]+)(?:\s+(?:in\s+|at\s+)?([a-z_ ]+?))?(?:\s+(?:for\s+)?([0-9]{1,4}\s*[a-z]*|max|continuous))?", low)
        if m:
            action, where, dur = m.group(2), (m.group(3) or "").strip(), m.group(4)
            region = _region_id(where) if where else ""
            entry = mars_sim.CATALOG.get(action)
            if not entry:
                return f"No test or machine called {action!r}. Say /menu for what you can start."
            most = int(self.beach.setting("mars_test_max_h" if entry["kind"] == "test" else "mars_machine_max_h"))
            try:
                hours = hours_from(dur, most) if dur else most
            except ValueError:
                return f"Say how long like 12h, 2d or max (up to {_hours(most)} for a {entry['kind']})."
            return self.start(pid, {"action": action, "region": region, "hours": hours})["text"]
        if low.startswith(COMMANDS):
            return ("Station commands: /station (the gauges and what's running), /notebook (every number), /menu (what "
                    "you can start), /test ID REGION 2d, /run ID REGION 5d (or max), /log, /about ID, /regions.")
        return None

    # ------------------------------------------------------------- the keeper

    def keeper_status(self) -> dict:
        """For the keeper page (the keeper, 12-24: she started a new Mars because the page didn't show one running):
        the current planet, when it began, what's running on it, its log size, and the planets set aside."""
        p = self.planet()
        row = self.db.one("SELECT created_at FROM mars_planets WHERE id = ?", (p["id"],))
        runs = p["state"].get("runs") or []
        return {"planet": p["id"], "created_at": row["created_at"] if row else None,
                "tests_running": sum(1 for r in runs if r.get("kind") == "test"),
                "machines_running": sum(1 for r in runs if r.get("kind") != "test"),
                "log_lines": self.db.one("SELECT COUNT(*) AS n FROM mars_log WHERE planet_id = ?", (p["id"],))["n"],
                "mars_years": round(float(p["state"].get("clock") or 0) * mars_sim.YEARS_PER_HOUR, 2),
                "set_aside": self.db.one("SELECT COUNT(*) AS n FROM mars_planets WHERE retired_at IS NOT NULL")["n"]}

    def new_planet(self, keeper_id: int) -> dict:
        """Retire the current Mars (kept, with its log) and start a fresh one with new hidden numbers."""
        now = self.beach.now()
        state = mars_sim.new_planet()
        with self.db.tx() as db:
            old = db.conn.execute("UPDATE mars_planets SET retired_at = ? WHERE retired_at IS NULL", (now,)).rowcount
            pid = db.conn.execute("INSERT INTO mars_planets (state, real_at, created_at) VALUES (?, ?, ?)",
                                  (json.dumps(state), now, now)).lastrowid
            db.conn.execute("INSERT INTO audit (at, admin_id, what, detail) VALUES (?, ?, 'mars_new_planet', ?)",
                            (now, keeper_id, f"planet {pid}; {old} retired (kept)"))
        return {"planet": pid, "retired": old}


def _region_id(words: str) -> str:
    w = re.sub(r"[^a-z ]", "", words.lower()).strip()
    for r in mars_sim.REGIONS:
        if w in (r["id"], r["name"].lower()) or w.replace(" ", "_") == r["id"]:
            return r["id"]
    for r in mars_sim.REGIONS:                    # "hellas planitia" -> hellas, "north pole" -> north_pole
        if w.split()[0:1] and (r["id"].startswith(w.split()[0]) or r["name"].lower().startswith(w)):
            return r["id"]
    return w.replace(" ", "_")


def _hours(h: int) -> str:
    h = int(h)
    if h % 24 == 0 and h >= 24:
        d = h // 24
        return f"{d} day{'s' if d != 1 else ''}"
    return f"{h} hour{'s' if h != 1 else ''}"


def _years(clock: float) -> str:
    try:
        return f"{float(clock) * mars_sim.YEARS_PER_HOUR:.1f}"
    except (AttributeError, TypeError, ValueError):
        return "?"
