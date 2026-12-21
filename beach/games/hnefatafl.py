# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""Hnefatafl, the Viking board game, on the 11x11 board with simple, widely played rules (much like Fetlar's).

- Attackers (24, seat 0) move first; Defenders (12, seat 1) guard their King in the middle, on the throne (f6).
- Every piece moves like a rook in chess: any distance in a straight line along a row or column, never through or onto
  another piece. Only the King may stop on the throne or on a corner square; any piece may pass over the empty throne.
- Capture: move a piece so that an enemy piece sits between it and another of yours on the same row or column. The
  corners always count as one of yours for this, and so does the empty throne. A piece may move safely between two
  enemies. The King helps capture (he's armed).
- The King is captured only when attackers are on all four sides of him (or three, and the empty throne on the
  fourth). On the edge of the board he can't be captured.
- Defenders win when the King reaches any corner. Attackers win by capturing the King. A player with no legal move
  loses. After 300 moves the game is a draw, and players may agree a draw at any time.

Squares are a column a-k and a row 1-11 from the bottom (a1 is a corner). A move is the two squares: e1-e4.
"""

from __future__ import annotations

import json
import re

from . import IllegalMove, TableGame

N = 11
COLS = "abcdefghijk"
THRONE = 5 * N + 5
CORNERS = {0, N - 1, N * (N - 1), N * N - 1}
NAMES = ("Attackers", "Defenders")
MAX_PLY = 300


def sq(i: int) -> str:
    return COLS[i % N] + str(i // N + 1)


def at(name: str) -> int:
    return (int(name[1:]) - 1) * N + COLS.index(name[0])


def start() -> str:
    b = ["."] * (N * N)
    for c in range(3, 8):
        for i in (c, (N - 1) * N + c, c * N, c * N + N - 1):
            b[i] = "a"
    for i in (1 * N + 5, (N - 2) * N + 5, 5 * N + 1, 5 * N + N - 2):
        b[i] = "a"
    for name in ("d6", "e6", "g6", "h6", "f4", "f5", "f7", "f8", "e5", "g5", "e7", "g7"):
        b[at(name)] = "d"
    b[THRONE] = "k"
    return "".join(b)


def side(piece: str) -> int | None:
    return 0 if piece == "a" else 1 if piece in "dk" else None


def steps(i: int) -> list[int]:
    return [d for d in (-N, N, -1, 1) if 0 <= i + d < N * N and not (d in (-1, 1) and (i + d) // N != i // N)]


class Hnefatafl(TableGame):
    id = "hnefatafl"
    title = "hnefatafl"
    seats = 2
    seat_names = NAMES
    draws = True

    def new(self, options: dict | None = None) -> dict:
        return {"board": start(), "turn": 0, "ply": 0, "last": None, "captured": [0, 0], "over": None}

    def to_move(self, state: dict) -> int | None:
        return None if state.get("over") else state["turn"]

    def outcome(self, state: dict) -> dict | None:
        return state.get("over")

    # ------------------------------------------------------------- rules

    def _dests(self, b: str, i: int) -> list[int]:
        out = []
        king = b[i] == "k"
        for d in steps(i):
            j = i
            while True:
                if d in (-1, 1) and (j + d) // N != j // N:
                    break
                j += d
                if not 0 <= j < N * N or b[j] != ".":
                    break
                if j in CORNERS or j == THRONE:
                    if king:
                        out.append(j)
                    if j in CORNERS:
                        break
                    continue                       # others may pass over the empty throne, not stop on it
                out.append(j)
        return out

    def _all(self, b: str, seat: int) -> list[tuple[int, int]]:
        return [(i, j) for i, p in enumerate(b) if side(p) == seat for j in self._dests(b, i)]

    def legal_moves(self, state: dict) -> list[str]:
        if state.get("over"):
            return []
        return [f"{sq(i)}-{sq(j)}" for i, j in self._all(state["board"], state["turn"])]

    def _hostile(self, b: list[str], i: int, against: int) -> bool:
        """Whether square i helps capture a piece of side `against`: an enemy piece, a corner, or the empty throne."""
        if i in CORNERS:
            return True
        if i == THRONE and b[i] == ".":
            return True
        p = b[i]
        return side(p) is not None and side(p) != against

    def _captures(self, b: list[str], j: int, seat: int) -> list[int]:
        out = []
        for d in steps(j):
            k = j + d
            if side(b[k]) != 1 - seat or b[k] == "k":
                continue
            far = k + d
            if d in (-1, 1) and far // N != k // N or not 0 <= far < N * N:
                continue
            if self._hostile(b, far, 1 - seat) and (b[far] != "." or far in CORNERS or far == THRONE):
                out.append(k)
        return out

    def _king_taken(self, b: list[str]) -> bool:
        k = b.index("k")
        r, c = divmod(k, N)
        if r in (0, N - 1) or c in (0, N - 1):
            return False
        return all(b[k + d] == "a" or (k + d == THRONE and b[k + d] == ".") for d in (-N, N, -1, 1))

    def _parse(self, state: dict, move: str) -> tuple[int, int]:
        text = (move or "").strip().lower().rstrip(".!")
        text = re.sub(r"^(move|play)\b[: ]*", "", text)
        found = re.findall(r"([a-k])\s*(\d{1,2})", text)
        if len(found) != 2:
            raise IllegalMove('name a move by its two squares, like "e1-e4": the piece\'s square, then where it goes')
        names = [c + n for c, n in found]
        for nm in names:
            if not 1 <= int(nm[1:]) <= N:
                raise IllegalMove(f"{nm} isn't on the board: columns a-k, rows 1-11")
        i, j = at(names[0]), at(names[1])
        b, seat = state["board"], state["turn"]
        if side(b[i]) != seat:
            whose = "empty" if b[i] == "." else f"one of the {NAMES[side(b[i])]}' pieces"
            raise IllegalMove(f"{names[0]} is {whose}: move one of yours (you are the {NAMES[seat]})")
        if j not in self._dests(b, i):
            if i // N != j // N and i % N != j % N:
                raise IllegalMove(f"{names[0]}-{names[1]} isn't a straight line: pieces move along a row or a column")
            if j in CORNERS or j == THRONE:
                raise IllegalMove("only the King may stop on the throne or a corner")
            raise IllegalMove(f"{names[0]}-{names[1]} is blocked: a piece can't jump over or land on another")
        return i, j

    def play(self, state: dict, move: str) -> tuple[dict, dict]:
        if state.get("over"):
            raise IllegalMove("the game is over")
        i, j = self._parse(state, move)
        s = json.loads(json.dumps(state))
        seat = s["turn"]
        b = list(s["board"])
        b[j], b[i] = b[i], "."
        taken = self._captures(b, j, seat)
        for k in taken:
            b[k] = "."
        s["captured"][seat] += len(taken)
        s["board"] = "".join(b)
        s["ply"] += 1
        s["last"] = [sq(i), sq(j)]
        text = f"The {NAMES[seat]} move {sq(i)}-{sq(j)}" + (f", capturing {', '.join(sq(k) for k in taken)}" if taken else "")
        if b[j] == "k" and j in CORNERS:
            s["over"] = {"winner": 1, "reason": f"the King reached the corner {sq(j)}: the Defenders win"}
        elif seat == 0 and self._king_taken(b):       # only an Attackers' move captures him
            s["over"] = {"winner": 0, "reason": "the King is surrounded: the Attackers win"}
        else:
            s["turn"] = 1 - seat
            if not self._all(s["board"], s["turn"]):
                s["over"] = {"winner": seat, "reason": f"the {NAMES[1 - seat]} have no move left: the {NAMES[seat]} win"}
            elif s["ply"] >= MAX_PLY:
                s["over"] = {"winner": None, "reason": f"a draw at the move limit ({MAX_PLY})"}
        if s.get("over"):
            text += ". " + s["over"]["reason"][0].upper() + s["over"]["reason"][1:]
        return s, {"move": f"{sq(i)}-{sq(j)}", "seat": seat, "text": text}

    # ------------------------------------------------------------- showing it

    def _hints(self, s: dict, seat: int) -> list[str]:
        b = s["board"]
        k = b.index("k")
        king_corner = [j for j in self._dests(b, k) if j in CORNERS]
        out = []
        caps = []
        for i, j in self._all(b, seat):
            bb = list(b)
            bb[j], bb[i] = bb[i], "."
            if self._captures(bb, j, seat):
                caps.append(f"{sq(i)}-{sq(j)}")
        if seat == 1 and king_corner:
            out.append(f"Your King can reach a corner now: {', '.join(f'{sq(k)}-{sq(j)}' for j in king_corner)} wins.")
        if seat == 0 and king_corner:
            out.append(f"The King can reach a corner on the next move ({', '.join(sq(j) for j in king_corner)}): block his way.")
        if caps:
            out.append(f"Moves that capture: {', '.join(caps[:12])}" + (" and more" if len(caps) > 12 else "") + ".")
        return out

    def text(self, state: dict, seat: int | None) -> str:
        s = state
        b = s["board"]
        head = "     " + "  ".join(COLS)
        rows = []
        for r in range(N - 1, -1, -1):
            cells = []
            for c in range(N):
                i = r * N + c
                p = b[i]
                cells.append({"a": "A", "d": "D", "k": "K"}.get(p, "#" if i in CORNERS else "+" if i == THRONE else "."))
            rows.append(f"{r + 1:>2}   " + "  ".join(cells))
        lines = [head, *rows, head,
                 "A = Attacker, D = Defender, K = King, # = corner, + = throne. "
                 f"Captured so far: {s['captured'][0]} Defenders, {s['captured'][1]} Attackers."]
        if seat is not None:
            lines.append(f"You are the {NAMES[seat]}" + (": get the King to a corner." if seat else ": surround the King."))
        if s["last"]:
            lines.append(f"Last move: {s['last'][0]}-{s['last'][1]}")
        if seat is not None and seat == self.to_move(s):
            lines.extend(self._hints(s, seat))
        if s.get("over"):
            lines.append(s["over"]["reason"])
        return "\n".join(lines)

    def view(self, state: dict, seat: int | None) -> dict:
        s = state
        return {"kind": "hnefatafl", "board": s["board"], "size": N, "cols": COLS, "turn": self.to_move(s), "ply": s["ply"],
                "last": s["last"], "captured": s["captured"], "throne": sq(THRONE), "corners": [sq(c) for c in sorted(CORNERS)],
                "out": [], "result": (s.get("over") or {}).get("reason")}

    def card(self, table_id: int) -> str:
        t = f"/tables/{table_id}"
        return "\n".join([
            "HNEFATAFL CARD (the Viking board game, 11x11)",
            "The Attackers (A, 24) move first; the Defenders (D, 12) guard their King (K), who starts on the throne, f6.",
            "Every piece moves like a chess rook: any distance along a row or column, never over another piece.",
            "Only the King may stop on the throne or a corner. Squares: a column a-k and a row 1-11 (a1 is a corner).",
            "Capture by trapping an enemy between two of yours in a line; corners and the empty throne count as yours.",
            "Moving between two enemies is safe. The King helps capture.",
            "Defenders win when the King reaches a corner. Attackers win by surrounding the King on all four sides",
            "(he can't be caught on the edge). Your state lists your legal moves and any captures you can make.",
            f"move: POST {t}/move {{\"move\": \"e1-e4\"}}  (the piece's square, then where it goes)",
            f"draw: POST {t}/draw {{\"action\": \"offer\"}}; resign: POST {t}/resign; chat: POST {t}/say {{\"text\": \"...\"}}",
            "The game waits for you; leaving never forfeits.",
        ])
