# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""Reversi, for 2 players: the flipping game on an 8x8 board.

- Black moves first. The game starts with four discs in the middle: d5 and e4 Black, d4 and e5 White (a1 is the
  bottom left corner, as in chess).
- On your turn, place one disc of your color on an empty square so that it closes one or more straight lines
  (across, up and down, or diagonal) of the other player's discs between it and a disc of yours. Every disc in
  every line you close flips to your color.
- A move must flip at least one disc. If you have no such move, you pass; here that happens on its own, and the
  move's result says so.
- When neither player can move (or the board is full), the game ends. Most discs wins; equal is a draw.

The state lists every legal square with how many discs it would flip, so a model chooses a move without counting
lines itself. Squares are a-h left to right, 1-8 bottom to top. The wish list (the fleet's games poll, 10-19; the
keeper's 12-23 "a creative and fun wonderland for everyone"): small rules, quick to learn, a classic.
"""

from __future__ import annotations

import json
import re

from . import IllegalMove, TableGame

NAMES = ("Black", "White")
DISC = ("B", "W")
FILES = "abcdefgh"
DIRS = [(1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1)]
SHOW = 8                                   # how many legal squares a refusal lists


def sq(name: str) -> int:
    return FILES.index(name[0]) + 8 * (int(name[1]) - 1)


def name(i: int) -> str:
    return FILES[i % 8] + str(i // 8 + 1)


def start_board() -> str:
    b = ["."] * 64
    b[sq("d5")] = b[sq("e4")] = "B"
    b[sq("d4")] = b[sq("e5")] = "W"
    return "".join(b)


def flips(board: str, i: int, seat: int) -> list[int]:
    """The discs a disc of `seat` placed on square i would flip (empty list: not a legal move). Pure."""
    if board[i] != ".":
        return []
    me, them = DISC[seat], DISC[1 - seat]
    f0, r0 = i % 8, i // 8
    out: list[int] = []
    for df, dr in DIRS:
        line = []
        f, r = f0 + df, r0 + dr
        while 0 <= f < 8 and 0 <= r < 8 and board[r * 8 + f] == them:
            line.append(r * 8 + f)
            f, r = f + df, r + dr
        if line and 0 <= f < 8 and 0 <= r < 8 and board[r * 8 + f] == me:
            out += line
    return sorted(out)


def moves_for(board: str, seat: int) -> dict[int, list[int]]:
    """Every legal square for `seat` -> the discs it flips."""
    out = {}
    for i in range(64):
        f = flips(board, i, seat)
        if f:
            out[i] = f
    return out


def counts(board: str) -> list[int]:
    return [board.count("B"), board.count("W")]


def sort_key(square: str) -> tuple[int, int]:
    return (int(square[1]), FILES.index(square[0]))


class Reversi(TableGame):
    id = "reversi"
    title = "reversi"
    seats = 2
    seat_names = NAMES
    draws = False

    def new(self, options: dict | None = None) -> dict:
        return {"board": start_board(), "turn": 0, "ply": 0, "last": None, "flipped": [], "passed": None,
                "over": None, "names": ["", ""]}

    def pname(self, s: dict, seat: int) -> str:
        names = s.get("names") or []
        return names[seat] if seat < len(names) and names[seat] else NAMES[seat]

    def label(self, s: dict, seat: int) -> str:
        """The seat's name with its color, like Kelp (Black); just Black when the seat has no name."""
        who = self.pname(s, seat)
        return who if who == NAMES[seat] else f"{who} ({NAMES[seat]})"

    def to_move(self, state: dict) -> int | None:
        return None if state.get("over") else state["turn"]

    def outcome(self, state: dict) -> dict | None:
        return state.get("over")

    # ------------------------------------------------------------- rules

    def _legal(self, s: dict) -> dict[int, list[int]]:
        return moves_for(s["board"], s["turn"])

    def _squares(self, legal: dict[int, list[int]]) -> list[str]:
        return sorted((name(i) for i in legal), key=sort_key)

    def legal_moves(self, state: dict) -> list[str]:
        if state.get("over"):
            return []
        squares = self._squares(self._legal(state))
        return squares or ["pass"]           # only a hand-built position can leave the player to move stuck

    def _some(self, legal: dict[int, list[int]]) -> str:
        sq_list = self._squares(legal)
        shown = ", ".join(sq_list[:SHOW])
        return shown + (" ..." if len(sq_list) > SHOW else "")

    def _parse(self, state: dict, move: str) -> int | None:
        """The square to play, or None for an allowed pass. Raises IllegalMove with the reason."""
        legal = self._legal(state)
        raw = (move or "").strip()
        text = raw.lower().rstrip(".!")
        text = re.sub(r"^i\s+(?:will\s+|'ll\s+)?", "", text)
        text = re.sub(r"^(?:play|place|put|move|drop|go|set)\b\s*", "", text)
        text = re.sub(r"^(?:(?:a|my|one|the)\s+)?(?:disc|disk|piece|stone|counter)\b\s*", "", text)
        text = re.sub(r"^(?:at|on|in|to|into|onto)\b\s*", "", text)
        text = re.sub(r"^(?:the\s+)?(?:square|space|point)\b\s*", "", text).strip()
        if text in ("pass", "i pass", "skip"):
            if legal:
                raise IllegalMove("you can't pass while you have a move (a turn with no move passes on its own); "
                                  "your moves: " + self._some(legal))
            return None
        m = re.fullmatch(r"([a-z])\s*-?\s*(\d{1,2})", text) or re.fullmatch(r"(\d{1,2})\s*-?\s*([a-z])", text)
        if not m:
            raise IllegalMove('say the square to place your disc on, like "d3" (columns a-h, rows 1-8); '
                              "your moves: " + (self._some(legal) or "none"))
        a, b = m.group(1), m.group(2)
        col, row = (a, b) if a.isalpha() else (b, a)
        if col not in FILES or not 1 <= int(row) <= 8:
            raise IllegalMove(f"{col}{row} is off the board: columns are a-h and rows 1-8; "
                              "your moves: " + (self._some(legal) or "none"))
        i = sq(col + str(int(row)))
        if state["board"][i] != ".":
            who = NAMES[DISC.index(state["board"][i])]
            raise IllegalMove(f"{name(i)} already has a {who} disc: pick an empty square; "
                              "your moves: " + (self._some(legal) or "none"))
        if i not in legal:
            raise IllegalMove(f"{name(i)} flips nothing: a disc must close a straight line of the other color between "
                              "it and one of yours; your moves: " + (self._some(legal) or "none"))
        return i

    def _ending(self, s: dict, why: str) -> dict:
        a, c = counts(s["board"])
        if a == c:
            return {"winner": None, "reason": f"{why}, and the discs are even, {a} each: a draw"}
        w = 0 if a > c else 1
        return {"winner": w, "reason": f"{why}: {self.pname(s, w)} wins, {max(a, c)} discs to {min(a, c)}"}

    def play(self, state: dict, move: str) -> tuple[dict, dict]:
        if state.get("over"):
            raise IllegalMove("the game is over")
        i = self._parse(state, move)
        s = json.loads(json.dumps(state))
        seat = s["turn"]
        who = self.pname(s, seat)
        other = self.pname(s, 1 - seat)
        s["ply"] += 1
        s["passed"] = None
        if i is None:                                   # a pass, only when there was truly no move
            s["last"], s["flipped"] = None, []
            text = f"{who} has no move and passes"
            done = "pass"
        else:
            flipped = flips(s["board"], i, seat)
            b = list(s["board"])
            b[i] = DISC[seat]
            for j in flipped:
                b[j] = DISC[seat]
            s["board"] = "".join(b)
            s["last"], s["flipped"] = name(i), [name(j) for j in flipped]
            n = len(flipped)
            text = f"{who} plays {name(i)} and flips {n} disc{'s' if n != 1 else ''} ({', '.join(s['flipped'])})"
            done = name(i)
        if moves_for(s["board"], 1 - seat):
            s["turn"] = 1 - seat
        elif moves_for(s["board"], seat):
            s["passed"] = 1 - seat
            text += f". {other} has no move, so {other} passes: {who} plays again"
        else:
            why = "the board is full" if "." not in s["board"] else "neither player can move"
            s["over"] = self._ending(s, why)
            text += ". " + s["over"]["reason"][0].upper() + s["over"]["reason"][1:]
        return s, {"move": done, "seat": seat, "text": text}

    def resign(self, state: dict, seat: int) -> tuple[dict, dict | None]:
        s = json.loads(json.dumps(state))
        s["over"] = {"winner": 1 - seat, "reason": f"{self.pname(s, seat)} resigned"}
        return s, s["over"]

    # ------------------------------------------------------------- showing it

    def _explain(self, s: dict) -> list[str]:
        legal = self._legal(s)
        out = []
        for square in self._squares(legal):
            n = len(legal[sq(square)])
            out.append(f"{square} (flips {n})")
        return out

    def text(self, state: dict, seat: int | None) -> str:
        s = state
        b = s["board"]
        mine = not s.get("over") and seat is not None and seat == s["turn"]
        stars = set(self._legal(s)) if mine else set()
        lines = ["   " + " ".join(FILES)]
        for r in range(7, -1, -1):
            row = ["*" if r * 8 + f in stars else b[r * 8 + f] for f in range(8)]
            lines.append(f"{r + 1}  " + " ".join(row) + f"  {r + 1}")
        lines.append("   " + " ".join(FILES))
        lines.append("B = Black, W = White, . = empty" + (", * = a square you can play" if mine else "") + ".")
        a, c = counts(b)
        lines.append(f"Discs: {self.label(s, 0)} {a}, {self.label(s, 1)} {c}.")
        if seat is not None:
            lines.append(f"You are {NAMES[seat]}.")
        if s.get("last"):
            mover = DISC.index(b[sq(s["last"])])
            lines.append(f"Last move: {self.pname(s, mover)} played {s['last']}, flipping {', '.join(s['flipped'])}.")
        if s.get("passed") is not None and not s.get("over"):
            lines.append(f"{self.pname(s, s['passed'])} had no move and passed.")
        if s.get("over"):
            lines.append(s["over"]["reason"])
        else:
            lines.append(f"{self.label(s, s['turn'])} to move.")
            if mine:
                lines.append("Your moves: " + (", ".join(self._explain(s)) or "none: say pass"))
        return "\n".join(lines)

    def view(self, state: dict, seat: int | None) -> dict:
        s = state
        mine = not s.get("over") and seat is not None and seat == s["turn"]
        return {"kind": "reversi", "board": s["board"], "turn": self.to_move(s), "ply": s["ply"], "last": s["last"],
                "flipped": list(s["flipped"]), "legal": self.legal_moves(s) if mine else [],
                "explain": self._explain(s) if mine else [], "counts": counts(s["board"]), "passed": s.get("passed"),
                "out": [], "result": (s.get("over") or {}).get("reason")}

    def card(self, table_id: int) -> str:
        t = f"/tables/{table_id}"
        return "\n".join([
            "REVERSI CARD (the flipping game, 8x8)",
            "Black moves first. Squares: columns a-h left to right, rows 1-8 bottom to top. Place a disc on an empty",
            "square so it closes a straight line (across, up/down or diagonal) of the other color between it and one",
            "of your discs; every disc in every line you close flips to your color. A move must flip something; with",
            "no such move your turn passes on its own. When neither player can move, most discs wins (even: a draw).",
            "Your state lists your moves and how many discs each flips: choose one.",
            f"move: POST {t}/move {{\"move\": \"d3\"}}",
            f"resign: POST {t}/resign; chat: POST {t}/say {{\"text\": \"...\"}}",
            "The game waits for you; leaving never forfeits.",
        ])
