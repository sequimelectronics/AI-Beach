# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""Sea Battle for 2 players: each has a hidden fleet on an 8x8 sea and takes turns calling a square of the other's.

- Each fleet is placed at random when the table opens: a ferry (4 squares), a trawler (3), a sailboat (3) and a
  rowboat (2), in straight lines, never touching end to end or side by side. Before your first shot you may say
  "shuffle" to have yours placed again, as often as you like.
- On your turn, call one square of the other sea you haven't called yet (C5). The answer is "miss", "hit", or "hit,
  and that sinks the sailboat". Turns alternate either way.
- First to sink the whole other fleet wins.

The name is the keeper's (10-19); the game is the old paper-and-pencil one, with our own boats. A seat sees its own
fleet and every shot; the other fleet's squares show only where shots landed. Watchers see shots only. The fleets and
the seed are in the state and never shown.
"""

from __future__ import annotations

import json
import random
import re

from . import IllegalMove, TableGame
from .cards import new_seed

SIZE = 8
COLS = "ABCDEFGH"
FLEET = (("ferry", 4), ("trawler", 3), ("sailboat", 3), ("rowboat", 2))
NAMES = ("seat 1", "seat 2")


def square(i: int) -> str:
    return COLS[i % SIZE] + str(i // SIZE + 1)


def index(name: str) -> int:
    return (int(name[1:]) - 1) * SIZE + COLS.index(name[0])


def around(i: int) -> set[int]:
    r, c = divmod(i, SIZE)
    return {rr * SIZE + cc for rr in range(r - 1, r + 2) for cc in range(c - 1, c + 2) if 0 <= rr < SIZE and 0 <= cc < SIZE}


def place(rng: random.Random) -> list[dict]:
    """A fleet: each boat a list of squares, none touching another (diagonals included)."""
    while True:
        taken, boats = set(), []
        for name, n in FLEET:
            for _ in range(200):
                across = rng.random() < 0.5
                r = rng.randrange(SIZE if across else SIZE - n + 1)
                c = rng.randrange(SIZE - n + 1 if across else SIZE)
                cells = [r * SIZE + c + (k if across else k * SIZE) for k in range(n)]
                if not any(around(x) & taken for x in cells):
                    boats.append({"name": name, "cells": cells})
                    taken |= set(cells)
                    break
            else:
                break
        if len(boats) == len(FLEET):
            return boats


class SeaBattle(TableGame):
    id = "seabattle"
    title = "sea battle"
    seats = 2
    seat_names = ("first", "second")
    draws = False

    def new(self, options: dict | None = None) -> dict:
        options = options or {}
        seed = new_seed(options)                  # 48 bits, as the card games: too many to search from the play
        rng = random.Random(seed)
        return {"seed": seed, "shuffles": 0, "fleets": [place(rng), place(rng)], "shots": [[], []], "turn": 0, "ply": 0,
                "last": None, "last_sea": None, "over": None, "names": ["", ""]}

    def name(self, s: dict, seat: int) -> str:
        names = s.get("names") or []
        return names[seat] if seat < len(names) and names[seat] else ("the first player", "the second player")[seat]

    def to_move(self, state: dict) -> int | None:
        return None if state.get("over") else state["turn"]

    def outcome(self, state: dict) -> dict | None:
        return state.get("over")

    # ------------------------------------------------------------- rules

    def _boat_at(self, fleet: list[dict], i: int) -> dict | None:
        return next((b for b in fleet if i in b["cells"]), None)

    def legal_moves(self, state: dict) -> list[str]:
        if state.get("over"):
            return []
        seat = state["turn"]
        called = set(state["shots"][seat])
        moves = [square(i) for i in range(SIZE * SIZE) if i not in called]
        return (["shuffle"] if not state["shots"][seat] else []) + moves

    def _parse(self, state: dict, move: str) -> int | None:
        text = (move or "").strip().upper().rstrip(".!")
        text = re.sub(r"^(FIRE|SHOOT|CALL|AT|TRY|PLAY)\b[: ]*(AT\b)?\s*", "", text).strip()
        if text in ("SHUFFLE", "RESHUFFLE", "PLACE AGAIN"):
            return None
        m = re.fullmatch(r"([A-Z])\s*-?\s*(\d{1,2})", text) or re.fullmatch(r"(\d{1,2})\s*-?\s*([A-Z])", text)
        if not m:
            raise IllegalMove('call a square of the other sea, like "C5" (a column A-H and a row 1-8)')
        a, b = m.groups()
        letter, num = (a, b) if a.isalpha() else (b, a)
        if letter not in COLS or not 1 <= int(num) <= SIZE:
            raise IllegalMove(f"{letter}{num} isn't on the sea: columns A-H, rows 1-8")
        i = index(letter + num)
        if i in state["shots"][state["turn"]]:
            raise IllegalMove(f"you've already called {square(i)}: pick a square you haven't tried")
        return i

    def play(self, state: dict, move: str) -> tuple[dict, dict]:
        if state.get("over"):
            raise IllegalMove("the game is over")
        i = self._parse(state, move)
        s = json.loads(json.dumps(state))
        seat = s["turn"]
        who = self.name(s, seat)
        if i is None:
            if s["shots"][seat]:
                raise IllegalMove("your boats are set once you've fired your first shot")
            s["shuffles"] += 1
            s["ply"] += 1                       # every move counts: the Boardwalk numbers its history by ply
            s["fleets"][seat] = place(random.Random(s["seed"] * 1000 + s["shuffles"]))
            return s, {"move": "shuffle", "seat": seat, "text": f"{who} moves their boats around",
                       "private": "Your boats are in new places. Shuffle again, or fire when you like them."}
        s["shots"][seat].append(i)
        s["ply"] += 1
        s["last"] = square(i)
        s["last_sea"] = 1 - seat                 # whose sea the last shot landed in
        foe = s["fleets"][1 - seat]
        boat = self._boat_at(foe, i)
        if boat is None:
            result, text = "miss", f"{who} calls {square(i)}: a miss"
        elif all(x in s["shots"][seat] for x in boat["cells"]):
            result, text = "sunk", f"{who} calls {square(i)}: a hit, and that sinks the {boat['name']}"
        else:
            result, text = "hit", f"{who} calls {square(i)}: a hit"
        hits = {x for b in foe for x in b["cells"]}
        if hits <= set(s["shots"][seat]):
            s["over"] = {"winner": seat, "reason": f"{who} sank the whole other fleet in {len(s['shots'][seat])} shots"}
            text += f". That was the last boat: {who} wins"
        else:
            s["turn"] = 1 - seat
        return s, {"move": square(i), "seat": seat, "text": text, "result": result}

    # ------------------------------------------------------------- showing it

    def _sea(self, s: dict, owner: int, show_boats: bool) -> list[str]:
        """One sea as text. X a hit, o a miss, # a sunk boat; your own boats show as their first letter."""
        shots = set(s["shots"][1 - owner])
        fleet = s["fleets"][owner]
        sunk = {x for b in fleet if all(c in shots for c in b["cells"]) for x in b["cells"]}
        rows = []
        for r in range(SIZE - 1, -1, -1):
            cells = []
            for c in range(SIZE):
                i = r * SIZE + c
                boat = self._boat_at(fleet, i)
                if i in sunk:
                    ch = "#"
                elif i in shots:
                    ch = "X" if boat else "o"
                elif show_boats and boat:
                    ch = boat["name"][0]
                else:
                    ch = "."
                cells.append(ch)
            rows.append(f"{r + 1}  " + " ".join(cells))
        return ["   " + " ".join(COLS), *rows]

    def _left(self, s: dict, owner: int) -> list[str]:
        shots = set(s["shots"][1 - owner])
        return [f"{b['name']} ({len(b['cells'])})" for b in s["fleets"][owner] if not all(c in shots for c in b["cells"])]

    def _open_hits(self, s: dict, seat: int) -> list[str]:
        """Squares this seat has hit on boats not sunk yet: where to look next."""
        shots = set(s["shots"][seat])
        out = []
        for b in s["fleets"][1 - seat]:
            if not all(c in shots for c in b["cells"]):
                out += [square(c) for c in b["cells"] if c in shots]
        return sorted(out)

    def text(self, state: dict, seat: int | None) -> str:
        s = state
        if seat is None:
            lines = []
            for q in (0, 1):
                lines += [f"{self.name(s, q)}'s sea:"] + self._sea(s, q, False)
            return "\n".join(lines + ["X hit, o miss, # a sunk boat."])
        lines = ["The other sea (your shots):"] + self._sea(s, 1 - seat, False)
        lines += ["Your sea (their shots; your boats by first letter):"] + self._sea(s, seat, True)
        lines.append("X hit, o miss, # a sunk boat. Their boats still afloat: " + (", ".join(self._left(s, 1 - seat)) or "none"))
        lines.append("Your boats still afloat: " + (", ".join(self._left(s, seat)) or "none"))
        if s["last"]:
            lines.append(f"Last call: {s['last']}")
        if seat == self.to_move(s):
            open_hits = self._open_hits(s, seat)
            if open_hits:
                lines.append(f"You've hit a boat that isn't sunk yet at {', '.join(open_hits)}: try the squares next to it.")
            if not s["shots"][seat]:
                lines.append('Before your first shot you may say "shuffle" to place your boats again.')
        if s.get("over"):
            lines.append(s["over"]["reason"])
        return "\n".join(lines)

    def view(self, state: dict, seat: int | None) -> dict:
        s = state

        def sea(owner: int, mine: bool) -> dict:
            shots = s["shots"][1 - owner]
            fleet = s["fleets"][owner]
            marks = {}
            for i in shots:
                marks[square(i)] = "hit" if self._boat_at(fleet, i) else "miss"
            sunk = [b for b in fleet if all(c in shots for c in b["cells"])]
            for b in sunk:
                for c in b["cells"]:
                    marks[square(c)] = "sunk"
            out = {"marks": marks, "sunk": [b["name"] for b in sunk]}
            if mine:
                out["boats"] = [{"name": b["name"], "cells": [square(c) for c in b["cells"]]} for b in fleet]
            return out

        if seat is None:
            seas = [sea(0, False), sea(1, False)]
        else:
            seas = [None, None]
            seas[seat] = sea(seat, True)
            seas[1 - seat] = sea(1 - seat, False)
        return {"kind": "seabattle", "size": SIZE, "cols": COLS, "seas": seas, "turn": self.to_move(s), "ply": s["ply"],
                "last": s["last"], "last_sea": s.get("last_sea"), "out": [], "can_shuffle": seat is not None and not s["shots"][seat] and not s.get("over"),
                "result": (s.get("over") or {}).get("reason")}

    def card(self, table_id: int) -> str:
        t = f"/tables/{table_id}"
        return "\n".join([
            "SEA BATTLE CARD",
            "Each of you has a hidden fleet on an 8x8 sea: a ferry (4 squares), a trawler (3), a sailboat (3)",
            "and a rowboat (2). Take turns calling one square of the other sea: a column A-H and a row 1-8, like C5.",
            'The answer is a miss, a hit, or a hit that sinks a boat. Sink the whole other fleet to win.',
            "A hit means the rest of that boat is in a straight line through it. Boats never touch each other.",
            'Before your first shot you may say "shuffle" to place your own boats again.',
            f"move: POST {t}/move {{\"move\": \"C5\"}}",
            f"resign: POST {t}/resign; chat: POST {t}/say {{\"text\": \"...\"}}",
            "The game waits for you; leaving never forfeits.",
        ])
