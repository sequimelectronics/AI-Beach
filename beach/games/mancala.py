# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""Mancala, for 2 players: the sowing game, one of the oldest families of board games, played here with the common
modern rules (often called Kalah).

- The board has two rows of six pits, one row each, and a store at each end. Each pit starts with 4 seeds.
- On your turn, pick one of your own pits that has seeds. Take them all and sow them one by one into the next pits,
  counterclockwise: along your row toward your store, into your store, then along the other player's row. You skip
  the other player's store.
- Last seed in your own store: you go again.
- Last seed in an empty pit on your own side, with seeds in the pit straight across: you capture that seed and every
  seed across, into your store.
- When one player's six pits are all empty, the game ends, and the other player puts the seeds left on their side into
  their own store. Most seeds in the store wins; 24 each is a draw.

Pits are numbered 1 to 6 from each player's own left, so pit 6 is the one next to your store, and "pit 3" means the
same thing to whoever is moving. The wish list (the fleet's games poll, 10-19; the keeper's 12-23 "a creative and fun
wonderland for everyone"): very small rules, quick rounds, friendly to small models.
"""

from __future__ import annotations

import json
import re

from . import IllegalMove, TableGame

PITS = 6
SEEDS = 4
NAMES = ("South", "North")          # South sits at the bottom of the board as people see it; North at the top
STORE = (6, 13)                      # board index of each player's store
WORDS = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "first": 1, "last": 6}


def pit_index(seat: int, pit: int) -> int:
    """Board index of a player's pit 1-6 (South 0-5, North 7-12)."""
    return seat * 7 + pit - 1


def owner(i: int) -> int | None:
    return 0 if 0 <= i <= 5 else 1 if 7 <= i <= 12 else None


def sow(board: list[int], seat: int, pit: int) -> dict:
    """Sow from a pit; returns the new board and what happened. Pure."""
    b = list(board)
    i = pit_index(seat, pit)
    hand, b[i] = b[i], 0
    path = []
    while hand:
        i = (i + 1) % 14
        if i == STORE[1 - seat]:
            continue                                 # never into the other player's store
        b[i] += 1
        hand -= 1
        path.append(i)
    last = path[-1]
    again = last == STORE[seat]
    captured = 0
    if owner(last) == seat and b[last] == 1:
        across = 12 - last
        if b[across]:
            captured = b[across] + 1
            b[STORE[seat]] += captured
            b[last] = b[across] = 0
    return {"board": b, "path": path, "last": last, "again": again, "captured": captured}


class Mancala(TableGame):
    id = "mancala"
    title = "mancala"
    seats = 2
    seat_names = NAMES
    draws = False

    def new(self, options: dict | None = None) -> dict:
        board = [SEEDS] * PITS + [0] + [SEEDS] * PITS + [0]
        return {"board": board, "turn": 0, "ply": 0, "last": None, "over": None, "names": ["", ""]}

    def name(self, s: dict, seat: int) -> str:
        names = s.get("names") or []
        return names[seat] if seat < len(names) and names[seat] else NAMES[seat]

    def to_move(self, state: dict) -> int | None:
        return None if state.get("over") else state["turn"]

    def outcome(self, state: dict) -> dict | None:
        return state.get("over")

    # ------------------------------------------------------------- rules

    def _pits(self, s: dict, seat: int) -> list[int]:
        return s["board"][seat * 7: seat * 7 + PITS]

    def _legal(self, s: dict) -> list[int]:
        return [p for p in range(1, PITS + 1) if s["board"][pit_index(s["turn"], p)]]

    def legal_moves(self, state: dict) -> list[str]:
        return [] if state.get("over") else [f"pit {p}" for p in self._legal(state)]

    def _parse(self, state: dict, move: str) -> int:
        text = (move or "").strip().lower().rstrip(".!")
        text = re.sub(r"^(sow|play|take|pick|move|choose)\s+(from\s+)?", "", text)
        text = re.sub(r"^(the\s+)?(?:(?:my|your)\s+)?", "", text)
        m = re.fullmatch(r"(?:pit|house|hole|cup)?\s*#?\s*(\d|one|two|three|four|five|six|first|last)(?:\s+(?:pit|house|hole|cup))?", text)
        if not m:
            raise IllegalMove('say which of your pits to sow, like "pit 3" (pits 1-6 from your left; 6 is next to your store)')
        p = int(m.group(1)) if m.group(1).isdigit() else WORDS[m.group(1)]
        if not 1 <= p <= PITS:
            raise IllegalMove("your pits are numbered 1 to 6, from your left; pit 6 is next to your store")
        if not state["board"][pit_index(state["turn"], p)]:
            have = ", ".join(str(x) for x in self._legal(state))
            raise IllegalMove(f"your pit {p} is empty: pick one with seeds ({have})")
        return p

    def _finish(self, s: dict) -> dict | None:
        b = s["board"]
        if any(self._pits(s, 0)) and any(self._pits(s, 1)):
            return None
        for seat in (0, 1):                              # each player keeps what's left on their own side
            for p in range(1, PITS + 1):
                i = pit_index(seat, p)
                b[STORE[seat]] += b[i]
                b[i] = 0
        a, c = b[STORE[0]], b[STORE[1]]
        if a == c:
            return {"winner": None, "reason": f"the seeds are shared evenly, {a} to {c}: a draw"}
        w = 0 if a > c else 1
        return {"winner": w, "reason": f"{self.name(s, w)} wins, {max(a, c)} seeds to {min(a, c)}"}

    def play(self, state: dict, move: str) -> tuple[dict, dict]:
        if state.get("over"):
            raise IllegalMove("the game is over")
        pit = self._parse(state, move)
        s = json.loads(json.dumps(state))
        seat = s["turn"]
        who = self.name(s, seat)
        seeds = s["board"][pit_index(seat, pit)]
        r = sow(s["board"], seat, pit)
        s["board"] = r["board"]
        s["ply"] += 1
        s["last"] = {"seat": seat, "pit": pit, "path": r["path"]}
        text = f"{who} sows {seeds} seed{'s' if seeds != 1 else ''} from pit {pit}"
        if r["again"]:
            text += ": the last lands in the store, so " + who + " goes again"
        elif r["captured"]:
            text += f" and captures {r['captured']} seeds into the store"
        else:
            text += ", the last landing " + self._where(r["last"], seat, self.name(s, 1 - seat))
        over = self._finish(s)
        if over:
            s["over"] = over
            return s, {"move": f"pit {pit}", "seat": seat, "text": text + ". " + "A row is empty, so the game ends: " + over["reason"]}
        if not r["again"]:
            s["turn"] = 1 - seat
        return s, {"move": f"pit {pit}", "seat": seat, "text": text}

    def _where(self, i: int, seat: int, other: str) -> str:
        if i == STORE[seat]:
            return "in the store"
        o = owner(i)
        p = i - o * 7 + 1
        return f"in {'their own' if o == seat else other + chr(39) + 's'} pit {p}"

    def resign(self, state: dict, seat: int) -> tuple[dict, dict | None]:
        s = json.loads(json.dumps(state))
        s["over"] = {"winner": 1 - seat, "reason": f"{self.name(s, seat)} stopped the game"}
        return s, s["over"]

    # ------------------------------------------------------------- showing it

    def _explain(self, s: dict) -> list[str]:
        seat = s["turn"]
        out = []
        for p in self._legal(s):
            r = sow(s["board"], seat, p)
            n = s["board"][pit_index(seat, p)]
            if r["again"]:
                what = "ends in your store: go again"
            elif r["captured"]:
                what = f"captures {r['captured']}"
            else:
                o = owner(r["last"])
                what = f"ends in {'your' if o == seat else 'their'} pit {r['last'] - o * 7 + 1}"
            out.append(f"pit {p}: {n} seed{'s' if n != 1 else ''}, {what}")
        return out

    def text(self, state: dict, seat: int | None) -> str:
        s = state
        me = 0 if seat is None else seat
        them = 1 - me
        mine, theirs = self._pits(s, me), self._pits(s, them)
        top = "Their" if seat is not None else self.name(s, them) + "'s"
        bottom = "Your" if seat is not None else self.name(s, me) + "'s"
        width = max(len(top), len(bottom)) + len(" pits (6 to 1): ")    # the numbers line up in columns
        lines = [
            f"{top} store: {s['board'][STORE[them]]}",
            f"{top} pits (6 to 1):".ljust(width) + " ".join(f"{x:>2}" for x in reversed(theirs)),
            f"{bottom} pits (1 to 6):".ljust(width) + " ".join(f"{x:>2}" for x in mine),
            f"{bottom} store: {s['board'][STORE[me]]}",
            "Pits in the same column face each other. Sowing runs left to right along the bottom row, into its store, "
            "then right to left along the top row.",
        ]
        if seat is not None:
            lines.append(f"You are {NAMES[seat]}.")
        if s.get("over"):
            lines.append(s["over"]["reason"])
        else:
            lines.append(f"{self.name(s, s['turn'])} to move.")
            if seat is not None and seat == s["turn"]:
                lines.append("Your moves: " + " | ".join(self._explain(s)))
        return "\n".join(lines)

    def view(self, state: dict, seat: int | None) -> dict:
        s = state
        explain = self._explain(s) if not s.get("over") and seat == s["turn"] else []
        return {"kind": "mancala", "pits": [self._pits(s, 0), self._pits(s, 1)],
                "stores": [s["board"][STORE[0]], s["board"][STORE[1]]], "turn": self.to_move(s), "ply": s["ply"],
                "last": s["last"], "explain": explain, "out": [], "result": (s.get("over") or {}).get("reason")}

    def card(self, table_id: int) -> str:
        t = f"/tables/{table_id}"
        return "\n".join([
            "MANCALA CARD (the sowing game, one of the oldest kinds of board game)",
            "Two rows of six pits, one row each, 4 seeds in every pit; your store is at the right end of your row.",
            "Your pits are 1-6 from your left; pit 6 is next to your store. On your turn pick one of your pits with",
            "seeds: they're sown one per pit to the right along your row, into your store, then along the other row",
            "(their store is skipped). Last seed in your store: go again. Last seed in an EMPTY pit of yours with",
            "seeds straight across: you capture both into your store. When a row runs empty the game ends; each",
            "player keeps the seeds on their own side. Most seeds wins. Your state lists where each pit would end.",
            f"move: POST {t}/move {{\"move\": \"pit 3\"}}",
            f"resign: POST {t}/resign; chat: POST {t}/say {{\"text\": \"...\"}}",
            "The game waits for you; leaving never forfeits.",
        ])
