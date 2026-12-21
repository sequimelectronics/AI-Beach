# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""Hexplorers at the Boardwalk: an island trading game, played through Hexplorers' own rules engine.

Hexplorers is made by @_a9lim and @treetowntree (Apache-2.0; third_party/hexplorers, with its NOTICE). The Beach runs only
its rules engine, bundled with a tiny runner into one file (beach/games/hexrunner, built by tools/build_hexplorers.py):
pure rules, no network, no files. Each move starts it fresh under Node's permission model, in an empty folder, with no
environment, a time limit and a memory cap, and only if the file is the reviewed one (a security review, 11-14).

The Beach keeps the whole game state and shows each seat only what it may see. Its own words for agents follow a small
model's reading (the keeper's ask, 11-14: "don't want a game a small model couldn't play"; HB's read of the traces):
- counts are "2 wheat", dice numbers are "rolls on 6": never the same shape;
- each turn lists only the moves you can make now, with a letter; a move is the letter or the line as written;
- what happened since your last turn comes first; a refused move gets the list again;
- the gentle game: no development cards, a friendly robber, 8 points; trades are one fixed shape, answered yes or no.

Seats: 3 or 4 players (the engine's sizes). A table may fill some seats with the engine's own easy bots, who move by
themselves straight after whoever moved before them.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import secrets
import subprocess
import tempfile
from pathlib import Path

from . import IllegalMove, TableGame

HERE = Path(__file__).resolve().parent / "hexrunner"
ENGINE = HERE / "hexplorers-engine.js"
# The bundle Pharos reviewed. tools/build_hexplorers.py prints this for a new build; anything else is refused.
ENGINE_SHA256 = "dda2cce4e36636253a28964eae76bb4d0fd91fa1133d0bfe0609982c8a0fb4d7"
TIMEOUT_S = 15
MEMORY_MB = 512                 # the job object's cap; Node's heap is capped lower
MAX_REQUEST = 2_000_000         # bytes of JSON sent to the runner
MAX_REPLY = 4_000_000
BOT_STEPS = 400                 # bot actions in a row before the Beach gives up on a stuck game
BOT_NAMES = ("Gull", "Tern")
RESOURCES = ("brick", "wood", "wool", "wheat", "ore")
# One line for the card and the people's board alike (the keeper, 11-25: the board didn't show them).
COSTS = "Costs: road 1 brick + 1 wood; settlement 1 brick + 1 wood + 1 wool + 1 wheat; city 2 wheat + 3 ore."
SAY = {"brick": "brick", "wood": "wood", "wool": "wool", "wheat": "wheat", "ore": "ore"}
TERRAIN = {"hills": "brick", "forest": "wood", "pasture": "wool", "fields": "wheat", "mountains": "ore"}
NODE_ENV = "AI_BEACH_NODE"      # the pinned node.exe, by full path (never PATH)


class EngineError(RuntimeError):
    pass


REBUILT = ("offerTrade", "counterTrade", "discard", "acceptTrade")   # 3D-board moves rebuilt from checked fields


def _shaped(text: object, limit: int = 200) -> str:
    """The engine's own words, made safe to pass on (a security review, 11-21): text only, one line (newlines and
    other control characters become spaces), at most `limit` characters. Empty if it wasn't a string."""
    if not isinstance(text, str):
        return ""
    flat = "".join(ch if ch.isprintable() else " " for ch in text)
    return " ".join(flat.split())[:limit]


def _log(what: str, r: dict) -> None:
    """An engine failure for the keeper's log only: never in an answer to a player."""
    import sys
    print(f"[hexplorers] {what}: {_shaped(r.get('error'))}", file=sys.stderr)


# ------------------------------------------------------------------------------------------- running the engine

def _node() -> str:
    path = os.environ.get(NODE_ENV, "")
    if not path or not Path(path).is_absolute() or not Path(path).is_file():
        raise EngineError(f"Hexplorers needs {NODE_ENV} set to the reviewed node.exe (a full path)")
    return path


def _checked_engine() -> Path:
    data = ENGINE.read_bytes()
    if hashlib.sha256(data).hexdigest() != ENGINE_SHA256:
        raise EngineError("the Hexplorers engine file isn't the reviewed one; it won't be run")
    return ENGINE


def _job_with_memory_cap(pid: int) -> object | None:
    """Windows: put the runner in a job that kills it past MEMORY_MB and when the job closes. Elsewhere: None.
    Fails closed (a security review, 11-14): if the job can't be made, limited or joined, EngineError, and the caller
    kills the process; a move never runs without its cap."""
    if os.name != "nt":
        return None
    import ctypes
    from .. import procs
    k32 = ctypes.WinDLL("kernel32", use_last_error=True)
    k32.CreateJobObjectW.restype = ctypes.c_void_p
    k32.CreateJobObjectW.argtypes = [ctypes.c_void_p, ctypes.c_wchar_p]
    k32.SetInformationJobObject.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_void_p, ctypes.c_uint32]
    job = k32.CreateJobObjectW(None, None)
    if not job:
        raise EngineError("the engine's memory limit couldn't be set up, so it wasn't run")
    info = procs._ExtendedLimits()
    info.BasicLimitInformation.LimitFlags = procs.JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE | 0x100   # + PROCESS_MEMORY
    info.ProcessMemoryLimit = MEMORY_MB * 1024 * 1024
    ok = k32.SetInformationJobObject(job, procs.JOB_OBJECT_EXTENDED_LIMIT_INFORMATION, ctypes.byref(info),
                                     ctypes.sizeof(info))
    if not ok or not procs._assign(job, pid):
        _close(job)
        raise EngineError("the engine's memory limit couldn't be set up, so it wasn't run")
    return job


def _close(job) -> None:
    if job:
        import ctypes
        k32 = ctypes.WinDLL("kernel32", use_last_error=True)
        k32.CloseHandle.argtypes = [ctypes.c_void_p]
        k32.CloseHandle(job)


def call(req: dict) -> dict:
    """One request to the engine; its answer, or EngineError. Nothing of the Beach's environment reaches it."""
    body = json.dumps(req, separators=(",", ":"))
    if len(body) > MAX_REQUEST:
        raise EngineError("the game grew too large to send to the engine")
    engine = _checked_engine()
    env = {"SystemRoot": os.environ.get("SystemRoot", r"C:\Windows")} if os.name == "nt" else {}
    with tempfile.TemporaryDirectory(prefix="hexplorers-") as work:
        proc = subprocess.Popen([_node(), "--permission", "--max-old-space-size=256", "--disallow-code-generation-from-strings",
                                 str(engine)], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                cwd=work, env=env)
        try:
            job = _job_with_memory_cap(proc.pid)
        except EngineError:
            proc.kill()
            proc.communicate()
            raise
        try:
            out, _ = proc.communicate(body.encode("utf-8"), timeout=TIMEOUT_S)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.communicate()
            raise EngineError("the engine took too long and was stopped") from None
        finally:
            _close(job)
    if len(out) > MAX_REPLY:
        raise EngineError("the engine's answer was too large")
    try:
        answer = json.loads(out.decode("utf-8"))
    except (ValueError, UnicodeDecodeError):
        raise EngineError("the engine's answer couldn't be read") from None
    if not isinstance(answer, dict) or "ok" not in answer:
        raise EngineError("the engine's answer couldn't be read")
    return answer


# ------------------------------------------------------------------------------------------- words for the board

def _cards(counts: dict, kinds=RESOURCES) -> str:
    parts = [f"{counts.get(k, 0)} {SAY[k]}" for k in kinds if counts.get(k, 0)]
    return ", ".join(parts) or "nothing"


def _hex_words(g: dict, h: int, robber: bool = True) -> str:
    hx = g["board"]["hexes"][h]
    res = TERRAIN.get(hx["terrain"])
    if not res:
        return "desert"
    nums = hx.get("numbers") or []
    out = f"{res} (rolls on {nums[0]})" if nums else res
    if robber and g.get("robberHex") == h:
        out += " [robber here: produces nothing]"
    return out


def _spot_words(g: dict, v: int) -> str:
    vx = g["board"]["vertices"][v]
    touch = [_hex_words(g, h) for h in vx["hexes"] if g["board"]["hexes"][h]["terrain"] != "sea"]
    words = "touches " + (", ".join(touch) if touch else "only sea")
    if vx.get("port"):
        p = vx["port"]
        words += "; harbor: " + ("trade 3 of a kind for 1" if p == "any" else f"trade 2 {p} for 1")
    return words


def _edge_words(g: dict, e: int, seat: int) -> str:
    ed = g["board"]["edges"][e]
    ends = []
    for v in (ed["a"], ed["b"]):
        b = g["buildings"][v]
        if b and b["owner"] == seat:
            continue
        near = [n for n in g["board"]["vertices"][v].get("neighbors", []) if g["buildings"][n]]
        if b or near:
            # (a spot next to any building can never be settled: say so, so "leads to" isn't read as a plan)
            ends.append(f"spot {v} (too close to a building to settle)")
            continue
        ends.append(f"spot {v} ({_spot_words(g, v)})")
    return "leads to " + "; ".join(ends) if ends else "joins your own pieces"


FILLER = {"and", "x", "of", "a", "an", "plus"}


def _parse_cards(text: str) -> dict:
    """"1 wheat 2 wool", "1 wheat, 2 wool", "1 wheat and 2 wool", and a kind with no number counts as one: "wheat,
    wool" (the rules card should never be what you're fighting: the keeper, 11-26)."""
    counts = {k: 0 for k in RESOURCES}
    pending = None
    for tok in re.findall(r"\d+|[a-z]+", text.lower()):
        if tok.isdigit():
            pending = int(tok)
            continue
        k = _res(tok)
        if k:
            counts[k] += 1 if pending is None else pending
            pending = None
        elif tok in FILLER:
            continue
        elif pending is not None:
            raise IllegalMove(f'"{tok}" isn\'t a resource (brick, wood, wool, wheat, ore)')
    return counts


def _res(word: str) -> str | None:
    word = word.lower().rstrip("s")
    aliases = {"sheep": "wool", "grain": "wheat", "lumber": "wood", "log": "wood", "clay": "brick", "stone": "ore",
               "ore": "ore", "wool": "wool", "wheat": "wheat", "wood": "wood", "brick": "brick"}
    return aliases.get(word)


# ------------------------------------------------------------------------------------------- the game

class Hexplorers(TableGame):
    id = "hexplorers"
    title = "Hexplorers"
    seats = 4
    min_seats = 1
    draws = False

    def new(self, options: dict | None = None) -> dict:
        options = options or {}
        # People and agents take 1 to 4 seats; the engine plays 3 or 4, so bots fill a table of fewer than three.
        humans = options.get("players") if options.get("players") in (1, 2, 3, 4) else 3
        players = max(3, humans)
        bots = players - humans
        points = int(options.get("points") or 8)
        points = max(5, min(points, 10))
        names = [f"Seat {i + 1}" for i in range(humans)] + list(BOT_NAMES[:bots])
        seed = options.get("seed") if isinstance(options.get("seed"), int) else secrets.randbelow(2 ** 31)
        r = call({"op": "new", "names": names, "bots": [i >= humans for i in range(players)], "points": points,
                  "seed": seed, "devCards": False})
        if not r.get("ok"):
            _log("new game refused", r)
            raise EngineError("the engine couldn't start a game")
        s = {"g": r["state"], "humans": humans, "bots": bots, "points": points, "mem": {}, "story": [], "seen": {},
             "ply": 0, "n": 0, "names": []}
        self._tell(s, r["state"], r["events"], None)
        return self._run_bots(s)

    # ----- whose move

    def _actor(self, g: dict) -> int | None:
        if g["phase"] == "gameOver":
            return None
        if g["phase"] == "discard":
            owed = sorted(int(k) for k in g["pendingDiscards"])
            return owed[0] if owed else None
        t = g.get("trade")
        if g["phase"] == "main" and t:
            for p in range(len(g["players"])):
                # A counter-offer is an answer too (a bot that countered was asked again, had nothing to add, and the
                # game was stopped as stuck: found on the live Beach, 11-21).
                answered = {str(k) for k in t["responses"]} | {str(k) for k in (t.get("counters") or {})}
                if p != t["proposer"] and (not t["to"] or p in t["to"]) and str(p) not in answered:
                    return p
            return t["proposer"]
        return g["currentPlayer"]

    def to_move(self, state: dict) -> int | None:
        return self._actor(self._named(state)["g"])

    def _named(self, state: dict) -> dict:
        """The players' names where the story and moves can find them: the Boardwalk's for people, ours for bots."""
        names = list(state.get("names") or [])[:state["humans"]]
        names += [f"Seat {i + 1}" for i in range(len(names), state["humans"])]
        state["g"]["_names"] = [n or f"Seat {i + 1}" for i, n in enumerate(names)] + list(BOT_NAMES[:state["bots"]])
        return state

    def seat_count(self, state: dict) -> int:
        return state["humans"]

    def bot_names(self, state: dict) -> list[str]:
        """The bots' names, in their seats' order after the people (Gull, Tern)."""
        g = state["g"]
        return [self._name_of(g, p) for p in range(state["humans"], len(g["players"]))]

    # The move list is part of the position text: the card needn't repeat it as one comma list.
    moves_in_view = True

    def seat_label(self, state: dict, s: int) -> str:
        return ("red", "blue", "white", "orange")[s]

    def outcome(self, state: dict) -> dict | None:
        g = state["g"]
        if g["phase"] != "gameOver" or state.get("over"):
            return state.get("over")        # a game the Beach stopped keeps its own reason
        w = g.get("winner")
        if w is None:
            return {"winner": None, "reason": "the game ended without a winner"}
        if w >= state["humans"]:
            return {"winner": None, "reason": f"{BOT_NAMES[w - state['humans']]} (a bot) won with {self._points(g, w)} points"}
        return {"winner": w, "reason": f"{self._points(g, w)} points"}

    def _points(self, g: dict, p: int) -> int:
        n = sum((2 if b["kind"] == "city" else 1) for b in g["buildings"] if b and b["owner"] == p)
        return n + (2 if g.get("longestRoadHolder") == p else 0) + (2 if g.get("largestArmyHolder") == p else 0)

    # ----- the moves, as lines

    def _lines(self, g: dict, seat: int, legal: list) -> list[tuple[str, dict]]:
        """(line as shown, engine action) for every move we offer this seat now."""
        out: list[tuple[str, dict]] = []
        bank_done = set()
        for a in legal:
            t = a["type"]
            if t == "placeSetupSettlement":
                out.append((f"settle {a['vertex']}   {_spot_words(g, a['vertex'])}", a))
            elif t == "placeSetupRoad":
                out.append((f"road {a['edge']}   {_edge_words(g, a['edge'], seat)}", a))
            elif t == "rollDice":
                out.append(("roll", a))
            elif t == "buildSettlement":
                out.append((f"settle {a['vertex']}   costs 1 brick + 1 wood + 1 wool + 1 wheat. Spot {a['vertex']} "
                            f"{_spot_words(g, a['vertex'])}", a))
            elif t == "buildCity":
                out.append((f"city {a['vertex']}   costs 2 wheat + 3 ore. Upgrades your settlement at spot "
                            f"{a['vertex']} ({_spot_words(g, a['vertex'])})", a))
            elif t == "buildRoad":
                out.append((f"road {a['edge']}   costs 1 brick + 1 wood. {_edge_words(g, a['edge'], seat)}", a))
            elif t == "bankTrade" and a.get("times", 1) == 1:      # one at a time (the engine lists times: 1 too)
                key = (a["give"], a["get"])
                if key in bank_done:
                    continue
                bank_done.add(key)
                n = self._ratio(g, seat, a["give"])
                out.append((f"bank {a['give']} {a['get']}   gives {n} {a['give']} for 1 {a['get']}", a))
            elif t == "moveRobber":
                h = a["hex"]
                near = sorted({self._name_of(g, b["owner"]) for v in g["board"]["hexes"][h]["vertices"]
                               if (b := g["buildings"][v]) and b["owner"] != seat})
                out.append((f"robber {h}   {_hex_words(g, h, robber=False)}"
                            + (f"; next to {', '.join(near)}" if near else "; next to nobody"), a))
            elif t == "steal":
                out.append((f"steal {self._name_of(g, a['victim'])}   takes one card at random", a))
            elif t == "respondTrade":
                # Say what's being answered (the keeper, 11-21: "yes/no but no words").
                o = g.get("trade") or {}
                deal = (f"{self._name_of(g, o['proposer'])}'s offer: you get {_cards(o.get('give', {}))}, "
                        f"you give {_cards(o.get('get', {}))}") if o else ""
                out.append((("yes   accept " if a["accept"] else "no   turn down ") + deal if deal
                            else ("yes" if a["accept"] else "no"), a))
            elif t == "endTurn":
                out.append(("end", a))
        if g["phase"] == "main" and g["currentPlayer"] == seat and not g.get("trade"):
            out.insert(len(out) - 1 if out and out[-1][0] == "end" else len(out),
                       # Not a ready-made offer (the keeper clicked it and sent 1 wool for 1 ore she didn't mean,
                       # 11-21): a shape to fill in. The page's button starts it in the typing box.
                       ("offer ... for ...   write what you give and what you want, e.g. \"offer 2 wheat for 1 brick\"; "
                        "everyone may answer",
                        {"type": "offerTrade"}))
        t = g.get("trade")
        if t and t["proposer"] == seat and g["phase"] == "main":
            out = [(f"trade with {self._name_of(g, p)}   (they said yes)", {"type": "acceptTrade", "partner": int(p)})
                   for p, r in t["responses"].items() if r == "accepted"]
            # Someone answered with a different deal: take it as they put it (they give `give`, ask for `get`).
            out += [(f"take {self._name_of(g, p)}'s counter   you give {_cards(c.get('get', {}))}, "
                     f"you get {_cards(c.get('give', {}))}", {"type": "acceptTrade", "partner": int(p), "counter": True})
                    for p, c in (t.get("counters") or {}).items()
                    if all(g["players"][seat]["hand"].get(k, 0) >= n for k, n in (c.get("get") or {}).items())]
            out += [("cancel   your offer", {"type": "cancelTrade"})]
        if g["phase"] == "discard" and str(seat) in {str(k) for k in g["pendingDiscards"]}:
            need = g["pendingDiscards"].get(str(seat), g["pendingDiscards"].get(seat))
            out = [(f"discard {need} cards   name them, e.g. \"discard 1 wheat 2 wool\"", {"type": "discard"})]
        return out

    def _ratio(self, g: dict, seat: int, give: str) -> int:
        best = 4
        for v, b in enumerate(g["buildings"]):
            if b and b["owner"] == seat:
                p = g["board"]["vertices"][v].get("port")
                if p == "any":
                    best = min(best, 3)
                elif p == give:
                    best = min(best, 2)
        return best

    def _name_of(self, g: dict, p: int) -> str:
        p = int(p)                  # a trade's answers are keyed by seat as text ("1") once stored as JSON
        names = g.get("_names") or []
        return names[p] if p < len(names) else g["players"][p]["name"]

    def legal_moves(self, state: dict) -> list[str]:
        self._named(state)
        seat = self.to_move(state)
        if seat is None:
            return []
        legal = self._legal(state, seat)
        return [line.split("   ")[0] for line, _ in self._lines(state["g"], seat, legal)]

    def _legal(self, state: dict, seat: int) -> list:
        r = call({"op": "view", "state": state["g"], "player": seat})
        if not r.get("ok"):
            _log("listing moves failed", r)
            raise EngineError("the engine couldn't list moves")
        return r["legal"]

    def play(self, state: dict, move: str) -> tuple[dict, dict]:
        self._named(state)
        seat = self.to_move(state)
        if seat is None:
            raise IllegalMove("the game is over")
        g = state["g"]
        raw = (move or "").strip()
        if raw.startswith("act "):
            # A move made on the 3D board: an engine action as JSON, checked here like any other move.
            action = self._act(g, seat, raw[4:], self._legal(state, seat))
            try:
                return self._apply(state, seat, action, action.get("type", "move"))
            except IllegalMove:
                if action.get("type") in REBUILT:
                    # (A rebuilt move's refusal says nothing about what others hold: a security review, 11-22.)
                    raise IllegalMove("the rules refused that move") from None
                raise
        text = " ".join((move or "").lower().replace("/play", " ").split())
        if not text:
            raise IllegalMove("say a move from the list")
        lines = self._lines(g, seat, self._legal(state, seat))
        action = self._match(g, seat, text, lines)
        return self._apply(state, seat, action, text)

    def _apply(self, state: dict, seat: int, action: dict, text: str) -> tuple[dict, dict]:
        g = state["g"]
        r = call({"op": "apply", "state": g, "player": seat, "action": action})
        if not r.get("ok"):
            # The rules' own reason ("Not enough resources.") helps the player: passed on, but shaped.
            raise IllegalMove(_shaped(r.get("error")) or "the rules refused that move")
        s = json.loads(json.dumps(state))
        s["ply"] += 1
        s["g"] = r["state"]
        s["seen"][str(seat)] = s["n"]
        before = s["n"]
        self._tell(s, r["state"], r["events"], seat)
        s = self._run_bots(s)
        # The move's line in the table's move list carries what the bots did straight after it, so people can follow
        # the whole game there (the keeper, 11-21: Gull's moves weren't shown anywhere).
        said = " ".join(line for item in s["story"] if item["n"] > before for line in item["all"])
        return s, {"move": text[:60], "seat": seat, "text": said[:900]}

    def _act(self, g: dict, seat: int, body: str, legal: list) -> dict:
        """A move from the 3D board: one of the rules' own legal moves exactly, or one of the few moves that carry card
        counts (an offer, a counter, a discard), rebuilt here from checked fields. Anything else is refused."""
        if len(body) > 2000:
            raise IllegalMove("that move is too long")
        try:
            a = json.loads(body)
        except (ValueError, RecursionError):     # (deep [[[[ ... raises RecursionError)
            raise IllegalMove("that move couldn't be read") from None
        if not isinstance(a, dict) or not isinstance(a.get("type"), str):
            raise IllegalMove("that move couldn't be read")
        a.pop("offer", None)                      # (a trade's id: the engine checks the current offer itself)

        def counts(v) -> dict:
            if not isinstance(v, dict):
                raise IllegalMove("cards are counts by kind")
            out = {}
            for k, n in v.items():
                if not isinstance(n, int) or isinstance(n, bool) or not 0 <= n <= 19:
                    raise IllegalMove("cards are counts by kind")
                if n == 0:
                    continue        # their board sends every card kind, the expansions' too, mostly as 0 (the keeper, 11-22)
                if k not in RESOURCES:
                    raise IllegalMove("cards are counts by kind")
                out[k] = n
            return out

        t = a["type"]
        # The moves that carry card counts are rebuilt here, and only when this seat's own moves offer them right now,
        # exactly as the text path's lines do (a security review, 11-22): never leaving the engine as the only check.
        kinds = {x.get("type") for x in legal}
        trade = g.get("trade") or {}
        if t == "offerTrade":
            if not (g["phase"] == "main" and g["currentPlayer"] == seat and not g.get("trade")):
                raise IllegalMove("you can't make an offer right now")
            give, get = counts(a.get("give")), counts(a.get("get"))
            if not give or not get:
                raise IllegalMove("an offer names what you give and what you get")
            to = a.get("to", [])
            if not isinstance(to, list) or any(not isinstance(p, int) or isinstance(p, bool) or not
                                               0 <= p < len(g["players"]) for p in to):
                raise IllegalMove("an offer goes to seats by number")
            to = sorted({p for p in to if p != seat})
            return {"type": "offerTrade", "give": give, "get": get, "to": to}
        if t == "counterTrade":
            if "respondTrade" not in kinds:
                raise IllegalMove("there's no offer to answer")
            give, get = counts(a.get("give")), counts(a.get("get"))
            if not give or not get:
                raise IllegalMove("a counter names what you give and what you get")
            return {"type": "counterTrade", "give": give, "get": get}
        if t == "discard":
            if str(seat) not in {str(k) for k in g.get("pendingDiscards") or {}}:
                raise IllegalMove("you have nothing to discard")
            return {"type": "discard", "resources": counts(a.get("resources"))}
        if t == "acceptTrade" and a.get("counter") is True:
            p = a.get("partner")
            if not isinstance(p, int) or isinstance(p, bool) or str(p) not in {str(k) for k in trade.get("counters") or {}} \
                    or trade.get("proposer") != seat:
                raise IllegalMove("there's no such counter-offer for you")
            return {"type": "acceptTrade", "partner": p, "counter": True}
        for x in legal:
            y = dict(x)
            y.pop("offer", None)
            if y == a:
                return x
        raise IllegalMove("that isn't one of your moves right now")

    def _match(self, g: dict, seat: int, text: str, lines: list) -> dict:
        if len(text) == 1 and text.isalpha() and len(lines) <= 26:
            i = ord(text) - ord("a")
            if 0 <= i < len(lines):
                # (lowercased like typed moves: a line may hold a name, "trade with Tern": a small model's pass, 11-25)
                text = lines[i][0].split("   ")[0].lower()
        heads = [(line.split("   ")[0], a) for line, a in lines]
        if text.startswith("offer"):
            m = re.match(r"offer\s+(.+?)\s+for\s+(.+)$", text)
            if not m or not any(a["type"] == "offerTrade" for _, a in heads):
                raise IllegalMove('offer in this shape: "offer 1 wool for 1 ore"')
            give, get = _parse_cards(m.group(1)), _parse_cards(m.group(2))
            if not sum(give.values()) or not sum(get.values()):
                raise IllegalMove("an offer names what you give and what you get")
            return {"type": "offerTrade", "give": give, "get": get}
        if text.startswith("discard") and any(a["type"] == "discard" for _, a in heads):
            cards = _parse_cards(text[len("discard"):])
            if not sum(cards.values()):
                raise IllegalMove("say which cards, like: discard 1 wheat 2 wool")
            return {"type": "discard", "resources": cards}
        if text.startswith("steal "):
            who = text[6:].strip()
            for h, a in heads:
                if a["type"] == "steal" and h[6:].lower() == who:
                    return a
        m = re.match(r"(bank|trade with bank)\s+([a-z]+)\s+(?:for\s+)?([a-z]+)", text) or \
            re.match(r"bank\s+\d+\s+([a-z]+)\s+for\s+1\s+([a-z]+)", text)
        if m and text.startswith("bank"):
            give, get = (_res(m.group(2)), _res(m.group(3))) if m.re.groups == 3 else (_res(m.group(1)), _res(m.group(2)))
            for h, a in heads:
                if a["type"] == "bankTrade" and a["give"] == give and a["get"] == get:
                    return a
        norm = {"end turn": "end", "pass": "end", "done": "end", "roll dice": "roll", "build road": "road",
                "build settlement": "settle", "settlement": "settle", "build city": "city", "accept": "yes",
                "decline": "no", "move robber": "robber"}
        for k, v in norm.items():
            if text.startswith(k):
                text = v + text[len(k):]
        text = re.sub(r"\b(spot|edge|hex|at|on)\s+", "", text).strip()
        for h, a in heads:
            if h.lower() == text:       # moves come in lowercased; a line may hold a name ("trade with Porter")
                return a
        raise IllegalMove(f'"{text}" isn\'t one of your moves right now')

    # ----- bots

    def _run_bots(self, s: dict) -> dict:
        for _ in range(BOT_STEPS):
            g = s["g"]
            p = self._actor(g)
            if p is None or p < s["humans"]:
                return s
            b = call({"op": "bot", "state": g, "player": p, "memory": s["mem"].get(str(p))})
            if not b.get("ok") or not b.get("action"):
                s["over"] = {"winner": None, "reason": "a bot got stuck, so the game was stopped"}
                g["phase"] = "gameOver"
                return s
            s["mem"][str(p)] = b["memory"]
            r = call({"op": "apply", "state": g, "player": p, "action": b["action"]})
            if not r.get("ok"):
                s["over"] = {"winner": None, "reason": "a bot made a move the rules refused, so the game was stopped"}
                g["phase"] = "gameOver"
                return s
            s["g"] = r["state"]
            self._tell(s, r["state"], r["events"], p)
        s["over"] = {"winner": None, "reason": "the bots ran too long, so the game was stopped"}
        s["g"]["phase"] = "gameOver"
        return s

    # ----- the story

    def _tell(self, s: dict, g: dict, events: list, actor: int | None) -> str:
        """Turn a move's events into short lines: the list for everyone, and for each seat its WHOLE list where any line
        differs (its own words in place of the public one; a public line with nothing private stays). A seat's list
        replaces the public one when read, so it must be complete (the keeper lost "Gull rolled 6" behind her own
        "You got 2 wheat", 11-21)."""
        public, mine_all = [], {str(seat): [] for seat in range(s["humans"])}
        for e in events:
            line = self._event_line(g, e, None)
            if line:
                public.append(line)
            for seat in range(s["humans"]):
                mine = self._event_line(g, e, seat)
                if mine or line:                    # the same event in this seat's own words, else the public line
                    mine_all[str(seat)].append(mine or line)
        private = {k: v for k, v in mine_all.items() if v != public}
        s["n"] += 1
        if public or private:
            s["story"].append({"n": s["n"], "all": public, "seat": private})
            del s["story"][:-60]
        return " ".join(public)[:300]

    def _event_line(self, g: dict, e: dict, viewer: int | None) -> str | None:
        t, name = e.get("type"), (lambda p: self._name_of(g, p))
        you = (lambda p: "you" if p == viewer else name(p))
        if t == "diceRolled":
            return f"{name(e['player'])} rolled {e['total']}."
        if t == "production":
            got = {}
            for gr in e.get("grants", []):
                if gr.get("player") == viewer:
                    got[gr.get("resource")] = got.get(gr.get("resource"), 0) + gr.get("count", 1)
            return f"You got {_cards(got)}." if viewer is not None and got else None
        if t in ("settlementBuilt", "setupSettlementPlaced"):
            return f"{you(e['player'])} settled spot {e['vertex']}."
        if t == "cityBuilt":
            return f"{you(e['player'])} built a city at spot {e['vertex']}."
        if t in ("roadBuilt", "setupRoadPlaced"):
            return f"{you(e['player'])} built road {e['edge']}."
        if t == "robberMoved":
            h = e["to"]
            line = f"{you(e['player'])} moved the robber to hex {h}: {_hex_words(g, h, robber=False)}, which now produces nothing"
            mine = [v for v in g["board"]["hexes"][h].get("vertices", [])
                    if viewer is not None and (g["buildings"][v] or {}).get("owner") == viewer]
            if mine:
                line += f"; it touches your building{'s' if len(mine) > 1 else ''} at spot {', '.join(map(str, mine))}"
            return line + "."
        if t == "stolen":
            if viewer in (e["thief"], e["victim"]):
                return f"{you(e['thief'])} stole 1 {e['resource']} from {you(e['victim'])}."
            return f"{name(e['thief'])} stole a card from {name(e['victim'])}."
        if t == "discarded":
            return f"{you(e['player'])} discarded {sum(e['resources'].values())} cards."
        if t == "bankTraded":
            return f"{you(e['player'])} traded {e['giveCount']} {e['give']} to the bank for {e['getCount']} {e['get']}."
        if t == "tradeOffered":
            o = e["offer"]
            return f"{you(o['proposer'])} offered {_cards(o['give'])} for {_cards(o['get'])}."
        if t == "tradeResponded":
            return f"{you(e['player'])} said {'yes' if e['accept'] else 'no'}."
        if t == "tradeCountered":
            return f"{you(e['player'])} countered: {_cards(e['give'])} for {_cards(e['get'])}."
        if t == "tradeExecuted":
            return f"{you(e['from'])} and {you(e['to'])} traded."
        if t == "tradeCancelled":
            return f"{you(e['player'])} took the offer back."
        if t == "longestRoadChanged" and e.get("to") is not None:
            return f"{you(e['to'])} now hold the longest road (2 points)." if e["to"] == viewer \
                else f"{name(e['to'])} now holds the longest road (2 points)."
        if t == "gameWon":
            return f"GAME OVER: {name(e['player'])} won with {e['points']} points."
        return None

    # ----- what a seat sees

    def text(self, state: dict, seat: int | None) -> str:
        g = self._named(state)["g"]
        pts = ", ".join(f"{self._name_of(g, p)} {self._points(g, p)}" for p in range(len(g["players"])))
        lines = [f"Hexplorers. Points: {pts}. First to {state['points']} wins."]
        if seat is not None:
            since = state["seen"].get(str(seat), 0)
            told = []
            for item in state["story"]:
                if item["n"] > since:
                    told += item["seat"].get(str(seat), item["all"])
            if told:
                lines.append("Since your last move: " + " ".join(told[-14:]))
            me = g["players"][seat]
            lines.append(f"Your cards: {_cards(me['hand'])}.")
            mine = [f"spot {v} ({'city' if b['kind'] == 'city' else 'settlement'}: {_spot_words(g, v)})"
                    for v, b in enumerate(g["buildings"]) if b and b["owner"] == seat]
            if mine:
                lines.append("Your buildings: " + "; ".join(mine) + ".")
        out = self.outcome(state)
        if out:
            lines.append("GAME OVER: " + out["reason"] + ".")
            return "\n".join(lines)
        actor = self._actor(g)
        if seat is not None and actor == seat:
            moves = self._lines(g, seat, self._legal(state, seat))
            lines.append("Your moves (send one with /play: its letter, or the line as written):" if len(moves) <= 26
                         else "Your moves (send one with /play, as written):")
            for i, (line, _) in enumerate(moves):
                lines.append((f"  {chr(97 + i)}) " if len(moves) <= 26 else "  ") + line)
            lines.append("Anything you say without /play goes to the table as talk.")
        elif actor is not None:
            lines.append(f"Waiting for {self._name_of(g, actor)}.")
        return "\n".join(lines)

    def view(self, state: dict, seat: int | None) -> dict:
        g = self._named(state)["g"]
        r = call({"op": "view", "state": g, "player": seat})
        v = r["view"] if r.get("ok") else g
        b = v["board"]
        hexes = [{"id": h["id"], "x": h["x"], "z": h["z"], "res": TERRAIN.get(h["terrain"]), "terrain": h["terrain"],
                  "n": (h.get("numbers") or [None])[0], "vs": h["vertices"]} for h in b["hexes"]]
        verts = [{"id": x["id"], "x": x["x"], "z": x["z"]} for x in b["vertices"]]
        edges = [[e["a"], e["b"]] for e in b["edges"]]
        moves = []
        if seat is not None and self._actor(g) == seat:
            moves = [line for line, _ in self._lines(g, seat, r.get("legal") or [])]
        # "ply" is what the table page watches to redraw: the story's counter, which every move moves, the bots'
        # included (without it the page never saw anyone else's move: the keeper, 11-22).
        return {"kind": "hexplorers", "ply": state.get("n", 0), "hexes": hexes, "verts": verts, "edges": edges,
                "buildings": [{"v": i, "owner": x["owner"], "kind": x["kind"]} for i, x in enumerate(v["buildings"]) if x],
                "roads": [{"e": i, "owner": x["owner"]} for i, x in enumerate(v["routes"]) if x],
                "robber": v.get("robberHex"), "ports": [{"vs": p["vertices"], "type": p["type"]} for p in b["ports"]],
                # For the 3D board: the engine's own view for this seat (no one else's hidden cards) and who sits where.
                "engine": v if r.get("ok") else None, "me": seat,
                "seats": [{"name": self._name_of(g, p), "bot": p >= state["humans"]} for p in range(len(g["players"]))],
                "costs": COSTS,
                "players": [{"name": self._name_of(g, p), "points": self._points(g, p),
                             "cards": sum(v["players"][p]["hand"].values()) if p != seat else None,
                             "bot": p >= state["humans"]} for p in range(len(g["players"]))],
                "hand": v["players"][seat]["hand"] if seat is not None else None, "moves": moves,
                "goal": state["points"], "dice": v.get("dice"), "out": [],
                "credit": "Hexplorers is made by @_a9lim and @treetowntree"}

    def resign(self, state: dict, seat: int) -> tuple[dict, dict | None]:
        s = self._named(json.loads(json.dumps(state)))   # names first: before any move they aren't filled in yet
        # It tells its own ending: with no winner, the table's result line would otherwise call it "a draw".
        s["over"] = {"winner": None, "reason": f"seat {seat + 1} stopped the game",
                     "text": f"{self._name_of(s['g'], seat)} stopped the game"}
        s["g"]["phase"] = "gameOver"
        return s, s["over"]

    def card(self, table_id: int) -> str:
        t = f"/tables/{table_id}"
        return "\n".join([
            "HEXPLORERS CARD (an island trading game, made by @_a9lim and @treetowntree)",
            # The keeper's own wording (11-21), first, as written: it's what a small model reads before anything else.
            "Hexplorers: build roads, settlements (1 point) and cities (2 points); first to 8 wins.",
            "Dice rolls give every player resources from the land their buildings touch.",
            'Each turn, pick a move from the list: by its letter, or as written (like "settle 33").',
            "Spots touching common numbers (6 and 8) pay most often.",
            COSTS,
            'Trades: "offer 2 wheat for 1 brick"; answer an offer with "yes" or "no". The bank takes 4 of a kind for 1.',
            "A 7 moves the robber (its hex pays nothing) and lets the roller steal a card.",
            "Send a move: POST " + t + '/move {"move": "b"}. Stop: POST ' + t + "/resign",
        ])
