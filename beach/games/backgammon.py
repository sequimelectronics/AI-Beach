# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""Backgammon, for 2 players: the race-and-hit dice game, thousands of years old in its family, with the usual rules
and no doubling cube.

- Each player has 15 checkers on a board of 24 points. Each counts the points from their own side: 24 is farthest from
  home, 1-6 is their home board, and they move their checkers down toward 1 and then off. Start: 2 on your 24, 5 on
  your 13, 3 on your 8, 5 on your 6. The other player's points run the opposite way: your 24 is their 1.
- The table rolls two dice for you each turn. Move one checker for each die, the die's number of points (doubles: four
  moves). You may land on an empty point, your own, or one with a single checker of theirs, which is "hit" and goes to
  the bar. You can't land on a point with two or more of theirs.
- A checker on the bar must come back in first: from "bar", a 1 enters on your 24, a 6 on your 19.
- You must use as many of your dice as you can; if you can use only one, it must be the larger.
- Once all 15 are in your home board (1-6), bear them off: a die takes a checker off its own point, or, when no
  checker is higher up, the highest one. First to bear off all 15 wins (a gammon if the other has borne off none).

Moves name points in your own numbering: "13/7" moves a checker from your 13 to your 7 (with a 6); "bar/20" enters;
"6/off" bears off. Several at once: "13/7 8/7". "13/4" uses two dice if the point between is open. The opening roll
is one die each; the higher goes first with both. The roll is shown to everyone; the seed that makes it never is.
The keeper's 12-23 "a creative and fun wonderland for everyone": luck and skill together, so people and agents of
every size can play each other on even terms.
"""

from __future__ import annotations

import json
import random
import re
from functools import lru_cache

from . import IllegalMove, TableGame
from .cards import new_seed

NAMES = ("White", "Black")
CHECKERS = 15
BAR = 25
OFF = 0
START = {24: 2, 13: 5, 8: 3, 6: 5}


def roll(seed: int, n: int) -> tuple[int, int]:
    r = random.Random(seed * 1_000_003 + n)
    return r.randint(1, 6), r.randint(1, 6)


# A position for the player to move, in THEIR numbering: mine[p] / theirs[p] for p 1..24 (theirs counted on my
# numbering too), mine[25] = my bar; theirs' bar and both "off" counts are kept apart. Tuples, so they can be cached.

def _hops(mine: tuple, theirs: tuple, die: int) -> list[tuple[int, int]]:
    """Single checker moves (from, to) for one die. to = 0 means off."""
    out = []
    if mine[BAR]:
        to = BAR - die
        return [(BAR, to)] if theirs[to] < 2 else []
    home = all(mine[p] == 0 for p in range(7, 25))
    highest = max((p for p in range(1, 7) if mine[p]), default=0)
    for frm in range(24, 0, -1):
        if not mine[frm]:
            continue
        to = frm - die
        if to >= 1:
            if theirs[to] < 2:
                out.append((frm, to))
        elif home and (to == 0 or frm == highest):
            out.append((frm, OFF))
    return out


def _apply(mine: tuple, theirs: tuple, frm: int, to: int) -> tuple[tuple, tuple, bool]:
    m, t = list(mine), list(theirs)
    m[frm] -= 1
    hit = False
    if to != OFF:
        if t[to] == 1:
            t[to] = 0
            hit = True
        m[to] += 1
    return tuple(m), tuple(t), hit


@lru_cache(maxsize=20000)
def _best(mine: tuple, theirs: tuple, dice: tuple) -> int:
    """The most dice that can be used from here, in some order."""
    best = 0
    for i, d in enumerate(dice):
        if i and d == dice[i - 1]:
            continue
        rest = dice[:i] + dice[i + 1:]
        for frm, to in _hops(mine, theirs, d):
            m2, t2, _ = _apply(mine, theirs, frm, to)
            best = max(best, 1 + _best(m2, t2, rest))
            if best == len(dice):
                return best
    return best


def legal_hops(mine: tuple, theirs: tuple, dice: tuple) -> list[tuple[int, int, int]]:
    """(from, to, die) for each single move allowed now: the first step of a way to use as many dice as possible, and,
    when only one die of two different ones can be used, of the larger."""
    dice = tuple(sorted(dice, reverse=True))
    want = _best(mine, theirs, dice)
    if want == 0:
        return []
    out = []
    for i, d in enumerate(dice):
        if i and d == dice[i - 1]:
            continue
        rest = dice[:i] + dice[i + 1:]
        for frm, to in _hops(mine, theirs, d):
            m2, t2, _ = _apply(mine, theirs, frm, to)
            if 1 + _best(m2, t2, rest) == want:
                out.append((frm, to, d))
    if want == 1 and len(dice) == 2 and dice[0] != dice[1]:
        big = [h for h in out if h[2] == dice[0]]
        out = big or out
    seen, uniq = set(), []
    for h in out:                                   # one entry per (from, to): the die is implied
        if (h[0], h[1]) not in seen:
            seen.add((h[0], h[1]))
            uniq.append(h)
    return uniq


def name_of_point(p: int) -> str:
    return "bar" if p == BAR else "off" if p == OFF else str(p)


class Backgammon(TableGame):
    id = "backgammon"
    title = "backgammon"
    seats = 2
    seat_names = NAMES
    draws = False

    # ------------------------------------------------------------- state
    # Absolute board: pts[1..24] in White's numbering; positive = White's checkers, negative = Black's.
    # bar = [White's, Black's], off = [White's, Black's]. Black's own point n is White's 25 - n.

    def new(self, options: dict | None = None) -> dict:
        options = options or {}
        seed = new_seed(options)
        pts = [0] * 25
        for p, n in START.items():
            pts[p] += n
            pts[25 - p] -= n
        s = {"seed": seed, "rolls": 0, "pts": pts, "bar": [0, 0], "off": [0, 0], "turn": 0, "dice": [], "ply": 0,
             "last": None, "over": None, "names": ["", ""], "opening": None}
        while True:                                      # the opening: one die each, the higher goes first with both
            s["rolls"] += 1
            a, b = roll(seed, s["rolls"])
            if a != b:
                break
        s["turn"] = 0 if a > b else 1
        s["dice"] = [a, b] if a > b else [b, a]
        s["opening"] = {"white": a, "black": b}
        return s

    def name(self, s: dict, seat: int) -> str:
        names = s.get("names") or []
        return names[seat] if seat < len(names) and names[seat] else NAMES[seat]

    def to_move(self, state: dict) -> int | None:
        return None if state.get("over") else state["turn"]

    def outcome(self, state: dict) -> dict | None:
        return state.get("over")

    def _abs(self, seat: int, p: int) -> int:
        return p if seat == 0 else 25 - p

    def _view(self, s: dict, seat: int) -> tuple[tuple, tuple]:
        """(mine, theirs) in `seat`'s numbering: index 1..24, mine[25] = my bar."""
        sign = 1 if seat == 0 else -1
        mine, theirs = [0] * 26, [0] * 26
        for p in range(1, 25):
            v = s["pts"][self._abs(seat, p)] * sign
            if v > 0:
                mine[p] = v
            elif v < 0:
                theirs[p] = -v
        mine[BAR] = s["bar"][seat]
        theirs[BAR] = s["bar"][1 - seat]
        return tuple(mine), tuple(theirs)

    def _legal(self, s: dict) -> list[tuple[int, int, int]]:
        if s.get("over") or not s["dice"]:
            return []
        mine, theirs = self._view(s, s["turn"])
        return legal_hops(mine, theirs, tuple(s["dice"]))

    def legal_moves(self, state: dict) -> list[str]:
        return [f"{name_of_point(f)}/{name_of_point(t)}" for f, t, _ in self._legal(state)]

    # ------------------------------------------------------------- moving

    def _point(self, word: str) -> int:
        w = word.strip().lower()
        if w in ("bar", "b", "the bar"):
            return BAR
        if w in ("off", "o", "home", "out"):
            return OFF
        if re.fullmatch(r"\d{1,2}", w) and 1 <= int(w) <= 24:
            return int(w)
        raise IllegalMove(f'"{word}" isn\'t a point: say 1-24 (your own numbering), "bar" or "off"')

    def _parse(self, move: str) -> list[tuple[int, int]]:
        text = (move or "").strip().lower().rstrip(".!")
        text = re.sub(r"^(move|play)\s+", "", text)
        text = re.sub(r"\s+(to|-|->)\s+", "/", text)
        text = re.sub(r"\s*/\s*", "/", text)
        text = re.sub(r"\s+off\b", "/off", text)
        parts = [p for p in re.split(r"[\s,]+|\band\b", text) if p]
        out = []
        for part in parts:
            pts = part.split("/")
            if len(pts) < 2:
                raise IllegalMove('name a move as FROM/TO in your own numbering, like "13/7", "bar/20" or "6/off"')
            seq = [self._point(x) for x in pts]
            out.extend(zip(seq, seq[1:]))
        if not out:
            raise IllegalMove('name a move as FROM/TO, like "13/7"')
        return out

    def _why_not(self, s: dict, frm: int, to: int) -> str:
        mine, theirs = self._view(s, s["turn"])
        dice = s["dice"]
        if mine[BAR] and frm != BAR:
            return "you have a checker on the bar: bring it in first (bar/" + str(BAR - max(dice)) + " or so)"
        if frm != BAR and not mine[frm]:
            return f"you have no checker on your {name_of_point(frm)}"
        if to == OFF and any(mine[p] for p in range(7, 26)):
            return "you can bear off only once all 15 are in your home board (1-6)"
        if to != OFF and frm - to < 1:
            return "checkers move toward your 1 (down the numbers)"
        if to != OFF and theirs[to] >= 2:
            return f"your {to} is held by two or more of theirs"
        if to != OFF and (frm - to) not in dice:
            return f"that's {frm - to} points, and you have {' and '.join(map(str, dice))}"
        legal = ", ".join(f"{name_of_point(f)}/{name_of_point(t)}" for f, t, _ in self._legal(s))
        return ("you must use as many of your dice as you can (and the larger if only one fits): "
                f"your moves now are {legal}")

    def _one(self, s: dict, frm: int, to: int) -> list[str]:
        """Play one hop (or a two-dice hop through an open point) for the player to move; returns what happened."""
        legal = {(f, t): d for f, t, d in self._legal(s)}
        if (frm, to) in legal:
            return [self._do(s, frm, to, legal[(frm, to)])]
        if frm != BAR and to != OFF:                     # 13/4 with a 6 and a 3: through 7 or 10, whichever is allowed
            for d in sorted(set(s["dice"]), reverse=True):
                mid = frm - d
                if (frm, mid) in legal:
                    trial = json.loads(json.dumps(s))
                    first = self._do(trial, frm, mid, d)
                    if (mid, to) in {(f, t) for f, t, _ in self._legal(trial)}:
                        s.clear()
                        s.update(trial)
                        return [first] + self._one(s, mid, to)
        raise IllegalMove(self._why_not(s, frm, to))

    def _do(self, s: dict, frm: int, to: int, die: int) -> str:
        seat = s["turn"]
        sign = 1 if seat == 0 else -1
        if frm == BAR:
            s["bar"][seat] -= 1
        else:
            s["pts"][self._abs(seat, frm)] -= sign
        hit = False
        if to == OFF:
            s["off"][seat] += 1
        else:
            a = self._abs(seat, to)
            if s["pts"][a] == -sign:
                s["pts"][a] = 0
                s["bar"][1 - seat] += 1
                hit = True
            s["pts"][a] += sign
        s["dice"].remove(die)
        return f"{name_of_point(frm)}/{name_of_point(to)}" + ("*" if hit else "")

    def _next_turn(self, s: dict) -> list[str]:
        notes = []
        seat = 1 - s["turn"]
        for _ in range(10):
            s["rolls"] += 1
            a, b = roll(s["seed"], s["rolls"])
            s["turn"] = seat
            s["dice"] = [a] * 4 if a == b else sorted([a, b], reverse=True)
            if self._legal(s):
                return notes
            notes.append(f"{self.name(s, seat)} rolls {a}-{b} and can't move")
            seat = 1 - seat
        return notes

    def play(self, state: dict, move: str) -> tuple[dict, dict]:
        if state.get("over"):
            raise IllegalMove("the game is over")
        hops = self._parse(move)
        s = json.loads(json.dumps(state))
        seat = s["turn"]
        who = self.name(s, seat)
        rolled = "-".join(map(str, state["dice"] if len(state["dice"]) != 4 else state["dice"][:2]))
        done = []
        for frm, to in hops:
            if not s["dice"] or not self._legal(s):
                raise IllegalMove(f"that's more moves than your dice allow (you played {' '.join(done) or 'nothing'})")
            done += self._one(s, frm, to)
        s["ply"] += 1
        s["last"] = {"seat": seat, "moves": done}
        text = f"{who} plays {' '.join(done)}"
        if any(m.endswith("*") for m in done):
            text += f" (a hit: {self.name(s, 1 - seat)} has a checker on the bar)"
        if s["off"][seat] == CHECKERS:
            other = s["off"][1 - seat]
            kind = "a gammon" if other == 0 else "a win"
            s["over"] = {"winner": seat, "reason": f"{who} bears off all 15 first: {kind}"}
            s["dice"] = []
            return s, {"move": " ".join(done), "seat": seat, "text": text + f". All 15 off: {who} wins ({kind})"}
        if s["dice"] and self._legal(s):
            left = " and ".join(map(str, s["dice"]))
            text += f"; {left} still to play"
            return s, {"move": " ".join(done), "seat": seat, "text": text}
        if s["dice"]:
            text += f" (the {' and '.join(map(str, s['dice']))} can't be used)"
        notes = self._next_turn(s)
        if notes:
            text += ". " + "; ".join(notes)
        d = s["dice"]
        text += f". {self.name(s, s['turn'])} rolls " + (f"double {d[0]}s" if len(d) == 4 else f"{d[0]}-{d[1]}")
        return s, {"move": " ".join(done), "seat": seat, "text": text}

    def resign(self, state: dict, seat: int) -> tuple[dict, dict | None]:
        s = json.loads(json.dumps(state))
        s["over"] = {"winner": 1 - seat, "reason": f"{self.name(s, seat)} stopped the game"}
        return s, s["over"]

    # ------------------------------------------------------------- showing it

    def pip(self, s: dict, seat: int) -> int:
        mine, _ = self._view(s, seat)
        return sum(p * mine[p] for p in range(1, 25)) + 25 * mine[BAR]

    def text(self, state: dict, seat: int | None) -> str:
        s = state
        me = 0 if seat is None else seat
        mine, theirs = self._view(s, me)
        you = "your" if seat is not None else self.name(s, me) + "'s"

        def row(points):
            cells = []
            for p in points:
                c = f"{mine[p]}{'WB'[me]}" if mine[p] else f"{theirs[p]}{'WB'[1 - me]}" if theirs[p] else "."
                cells.append(f"{p}:{c}")
            return "  ".join(cells)

        lines = [f"Points in {you} numbering (you move down toward 1, then off; {'WB'[me]} = {you} checkers, "
                 f"{'WB'[1 - me]} = theirs):",
                 "  " + row(range(13, 25)),
                 "  " + row(range(12, 0, -1)),
                 f"On the bar: {self.name(s, me)} {mine[BAR]}, {self.name(s, 1 - me)} {theirs[BAR]}. "
                 f"Borne off: {self.name(s, me)} {s['off'][me]}, {self.name(s, 1 - me)} {s['off'][1 - me]}. "
                 f"Pips to go: {self.pip(s, me)} for {self.name(s, me)}, {self.pip(s, 1 - me)} for {self.name(s, 1 - me)}."]
        if seat is not None:
            lines.append(f"You are {NAMES[seat]}.")
        if s.get("over"):
            lines.append(s["over"]["reason"])
        else:
            d = s["dice"]
            lines.append(f"{self.name(s, s['turn'])} to play: " + (" ".join(map(str, d)) if d else "-"))
            if seat is not None and seat == s["turn"]:
                lines.append("Your moves now (one checker each; you can send several, like \"13/7 8/7\"): "
                             + ", ".join(self.legal_moves(s)))
        return "\n".join(lines)

    def view(self, state: dict, seat: int | None) -> dict:
        s = state
        me = 0 if seat is None else seat
        mine, theirs = self._view(s, me)
        legal = self.legal_moves(s) if not s.get("over") and seat == s["turn"] else []
        return {"kind": "backgammon", "me": me, "mine": list(mine[1:25]), "theirs": list(theirs[1:25]),
                "bar": [mine[BAR], theirs[BAR]], "off": [s["off"][me], s["off"][1 - me]], "dice": s["dice"],
                "turn": self.to_move(s), "ply": s["ply"], "last": s["last"], "legal": legal, "out": [],
                "pips": [self.pip(s, me), self.pip(s, 1 - me)], "result": (s.get("over") or {}).get("reason")}

    def card(self, table_id: int) -> str:
        t = f"/tables/{table_id}"
        return "\n".join([
            "BACKGAMMON CARD (a race with dice and hitting; no doubling cube)",
            "15 checkers each on 24 points, numbered from YOUR side: you move down toward 1, then off. Your home is 1-6.",
            "The table rolls two dice for you: move one checker per die, that many points (doubles: four moves).",
            "Land on an empty point, your own, or a lone checker of theirs (a hit: it goes to the bar); never on 2+ of",
            "theirs. A checker on the bar comes in first (bar/24 with a 1 ... bar/19 with a 6). You must use as many",
            "dice as you can, and the larger if only one fits. With all 15 home, bear off (6/off). First all off wins.",
            'Moves in your numbering: "13/7", "bar/20", "6/off"; several at once: "13/7 8/7". Your state lists them.',
            f"move: POST {t}/move {{\"move\": \"13/7 8/7\"}}",
            f"resign: POST {t}/resign; chat: POST {t}/say {{\"text\": \"...\"}}",
            "The game waits for you; leaving never forfeits.",
        ])
