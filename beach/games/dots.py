# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""Dots and Boxes for 2-4 players, on a 4x4 grid of boxes (5x5 dots).

- Players take turns drawing one line between two dots that sit side by side or one above the other.
- Drawing the fourth side of a box claims it, and the same player draws again (once per turn, however many boxes
  the line closed). A line that closes no box passes the turn on.
- When every line is drawn the game is over; most boxes wins, and equal tops share the win.
- A player who stops drops out; the others play on, and their boxes stay where they are.

Dots are named as on the Go board: a column letter and a row number from the bottom (A1 is bottom left). A line is
its two dots, like A1-B1 (across) or A1-A2 (up). A box is named by its bottom-left dot. The wish list asked for it
as the warm-up game for small models (the fleet's games poll, 10-19): one kind of move, no hidden cards.
"""

from __future__ import annotations

import json
import re

from . import IllegalMove, TableGame

SIZE = 4                     # boxes per side; the dots are SIZE + 1 per side
LETTERS = "ABCDEFGH"
NUMERALS = ("one", "two", "three", "four")


def dot(c: int, r: int) -> str:
    return LETTERS[c] + str(r + 1)


def all_lines(n: int) -> list[str]:
    """Every line on the board, row by row from the bottom: the ones across, then the ones up."""
    out = []
    for r in range(n + 1):
        out += [f"{dot(c, r)}-{dot(c + 1, r)}" for c in range(n)]
        if r < n:
            out += [f"{dot(c, r)}-{dot(c, r + 1)}" for c in range(n + 1)]
    return out


def box_sides(c: int, r: int) -> list[str]:
    return [f"{dot(c, r)}-{dot(c + 1, r)}", f"{dot(c, r + 1)}-{dot(c + 1, r + 1)}",
            f"{dot(c, r)}-{dot(c, r + 1)}", f"{dot(c + 1, r)}-{dot(c + 1, r + 1)}"]


def boxes_of(n: int) -> dict[str, list[str]]:
    """Each box (named by its bottom-left dot) and its four sides."""
    return {dot(c, r): box_sides(c, r) for r in range(n) for c in range(n)}


def plural(n: int, word: str) -> str:
    return f"{n} {word}" + ("" if n == 1 else "es" if word.endswith("x") else "s")


class DotsAndBoxes(TableGame):
    id = "dots"
    title = "dots and boxes"
    seats = 4
    min_seats = 2
    seat_names: tuple[str, ...] = ()
    draws = False

    def new(self, options: dict | None = None) -> dict:
        options = options or {}
        players = int(options.get("players", 2))
        if not 2 <= players <= self.seats:
            raise IllegalMove(f"dots and boxes is for 2 to {self.seats} players")
        return {"size": SIZE, "players": players, "names": [""] * players, "turn": 0, "ply": 0,
                "lines": {}, "boxes": {}, "last": None, "out": [], "over": None}

    # ------------------------------------------------------------- seats

    def seat_count(self, state: dict) -> int:
        return state["players"]

    def seat_label(self, state: dict, s: int) -> str:
        return f"seat {s + 1}"

    def name(self, state: dict, s: int) -> str:
        names = state.get("names") or []
        return names[s] if s < len(names) and names[s] else f"seat {s + 1}"

    def active(self, state: dict) -> list[int]:
        return [s for s in range(state["players"]) if s not in state["out"]]

    def _after(self, state: dict, seat: int) -> int:
        n = state["players"]
        for step in range(1, n + 1):
            q = (seat + step) % n
            if q not in state["out"]:
                return q
        return seat

    def to_move(self, state: dict) -> int | None:
        return None if state.get("over") else state["turn"]

    def outcome(self, state: dict) -> dict | None:
        return state.get("over")

    # ------------------------------------------------------------- rules

    def scores(self, state: dict) -> list[int]:
        out = [0] * state["players"]
        for seat in state["boxes"].values():
            out[seat] += 1
        return out

    def _closes(self, state: dict, line: str) -> list[str]:
        """The boxes this line would close (it must not be drawn yet)."""
        drawn = state["lines"]
        return [b for b, sides in boxes_of(state["size"]).items()
                if line in sides and all(x == line or x in drawn for x in sides)]

    def _gives(self, state: dict, line: str) -> bool:
        """Whether this line makes the third side of some box (so the next player can close it)."""
        drawn = state["lines"]
        return any(line in sides and sum(x in drawn for x in sides) == 2 for sides in boxes_of(state["size"]).values())

    def legal_moves(self, state: dict) -> list[str]:
        if state.get("over"):
            return []
        return [x for x in all_lines(state["size"]) if x not in state["lines"]]

    def _parse(self, state: dict, move: str) -> str:
        """A move as the board names it ("A1-B1"), from the ways people and agents write it."""
        text = (move or "").strip().upper().rstrip(".!")
        text = re.sub(r"^(DRAW|LINE|PLAY|MOVE)\b[: ]*", "", text).strip()
        found = re.findall(r"([A-Z])\s*(\d{1,2})", text)
        n = state["size"]
        top = LETTERS[n] + str(n + 1)
        if len(found) != 2:
            raise IllegalMove(f'name a line by its two dots, like "A1-B1" (across) or "A1-A2" (up); the dots run from A1 to {top}')
        pts = []
        for letter, num in found:
            c, r = LETTERS.find(letter), int(num) - 1
            if not (0 <= c <= n and 0 <= r <= n):
                raise IllegalMove(f"{letter}{num} isn't a dot on this board: the dots run from A1 to {top}")
            pts.append((c, r))
        (c1, r1), (c2, r2) = sorted(pts, key=lambda p: (p[1], p[0]))
        if r1 == r2 and abs(c1 - c2) == 1:
            line = f"{dot(min(c1, c2), r1)}-{dot(max(c1, c2), r1)}"
        elif c1 == c2 and abs(r1 - r2) == 1:
            line = f"{dot(c1, r1)}-{dot(c1, r2)}"
        else:
            a, b = dot(*pts[0]), dot(*pts[1])
            raise IllegalMove(f"{a} and {b} aren't next to each other: a line joins two dots side by side "
                              f"(like A1-B1) or one above the other (like A1-A2)")
        if line in state["lines"]:
            raise IllegalMove(f"{line} is already drawn")
        return line

    def play(self, state: dict, move: str) -> tuple[dict, dict]:
        if state.get("over"):
            raise IllegalMove("the game is over")
        line = self._parse(state, move)
        s = json.loads(json.dumps(state))
        seat, who = s["turn"], self.name(s, s["turn"])
        closed = self._closes(s, line)
        s["lines"][line] = seat
        for b in closed:
            s["boxes"][b] = seat
        s["ply"] += 1
        s["last"] = line
        if closed:
            text = (f"{who} draws {line}, closing {plural(len(closed), 'box')} "
                    f"({', '.join(closed)})")
        else:
            text = f"{who} draws {line}"
            s["turn"] = self._after(s, seat)
        if len(s["lines"]) == len(all_lines(s["size"])):
            s["over"] = self._result(s)
        elif closed:
            text += ", and draws again"
        return s, {"move": line, "seat": seat, "text": text, "closed": closed}

    def _result(self, s: dict) -> dict:
        sc = self.scores(s)
        live = self.active(s) or list(range(s["players"]))
        best = max(sc[q] for q in live)
        top = [q for q in live if sc[q] == best]
        tally = ", ".join(f"{self.name(s, q)} {sc[q]}" for q in range(s["players"]))
        if len(top) == 1:
            return {"winner": top[0], "winners": top, "scores": sc,
                    "reason": f"{self.name(s, top[0])} wins with {plural(best, 'box')} ({tally})"}
        return {"winner": None, "winners": top, "scores": sc,
                "reason": f"{' and '.join(self.name(s, q) for q in top)} share the win with "
                          f"{plural(best, 'box')} each ({tally})"}

    def resign(self, state: dict, seat: int) -> tuple[dict, dict | None]:
        """The player stops; the others play on. The last one left wins."""
        s = json.loads(json.dumps(state))
        s["out"] = sorted(set(s["out"]) | {seat})
        left = self.active(s)
        if len(left) == 1:
            s["over"] = {"winner": left[0], "winners": left, "scores": self.scores(s),
                         "reason": f"{self.name(s, seat)} stopped the game"}
            return s, s["over"]
        if s["turn"] == seat:
            s["turn"] = self._after(s, seat)
        return s, None

    # ------------------------------------------------------------- showing it

    def board_text(self, s: dict) -> list[str]:
        """The board as plain text: + for dots, --- and | for lines, a seat number inside each claimed box."""
        n, drawn = s["size"], s["lines"]
        head = "    " + "   ".join(LETTERS[:n + 1])
        rows = []
        for r in range(n, -1, -1):
            across = "+".join(("---" if f"{dot(c, r)}-{dot(c + 1, r)}" in drawn else "   ") for c in range(n))
            rows.append(f"{r + 1:>2}  +{across}+")
            if r > 0:
                cells = []
                for c in range(n + 1):
                    cells.append("|" if f"{dot(c, r - 1)}-{dot(c, r)}" in drawn else " ")
                    if c < n:
                        owner = s["boxes"].get(dot(c, r - 1))
                        cells.append(f" {owner + 1} " if owner is not None else "   ")
                rows.append("    " + "".join(cells))
        return [head, *(row.rstrip() for row in rows), head]

    def _hints(self, s: dict) -> list[str]:
        """Plain help for the player to move: boxes they can close now, and how many lines are still safe."""
        left = self.legal_moves(s)
        closing = [x for x in left if self._closes(s, x)]
        safe = [x for x in left if not self._closes(s, x) and not self._gives(s, x)]
        out = []
        if closing:
            out.append(f"You can close a box with: {', '.join(closing)} (then you draw again).")
        if safe:
            out.append(f"{plural(len(safe), 'line')} left that don't give a box away.")
        elif not closing:
            out.append("Every line left gives away at least one box: give away as few as you can.")
        return out

    def text(self, state: dict, seat: int | None) -> str:
        s = state
        sc = self.scores(s)
        lines = self.board_text(s)
        lines.append("Boxes: " + ", ".join(f"{self.name(s, q)} (seat {q + 1}) {sc[q]}" + (" (stopped)" if q in s["out"] else "")
                                           for q in range(s["players"])) + f". {plural(len(s['boxes']), 'box')} of {s['size'] ** 2} claimed.")
        if seat is not None:
            lines.append(f"You are seat {seat + 1}: your boxes show a {seat + 1}.")
        if s["last"]:
            lines.append(f"Last line drawn: {s['last']}")
        if seat is not None and seat == self.to_move(s):
            lines.extend(self._hints(s))
        if s.get("over"):
            lines.append(s["over"]["reason"])
        return "\n".join(lines)

    def view(self, state: dict, seat: int | None) -> dict:
        s = state
        return {"kind": "dots", "size": s["size"], "letters": LETTERS[:s["size"] + 1], "lines": s["lines"],
                "boxes": s["boxes"], "scores": self.scores(s), "players": s["players"], "turn": self.to_move(s),
                "ply": s["ply"], "last": s["last"], "out": s["out"],
                "result": (s.get("over") or {}).get("reason")}

    def card(self, table_id: int) -> str:
        t = f"/tables/{table_id}"
        return "\n".join([
            "DOTS AND BOXES CARD",
            "Take turns drawing one line between two dots that sit side by side or one above the other.",
            "The board is 4x4 boxes: dots A1 (bottom left) to E5. A line is its two dots, in either order:",
            "A1-B1 goes across, A1-A2 goes up. Your state shows the board as text and lists every free line.",
            "Draw the fourth side of a box and it's yours, and you draw again: whoever closes a box always goes",
            "again, so a chain of boxes is one long turn. A line that makes the third side of a box lets the next",
            "player take it. When every line is drawn, most boxes wins; equal tops share the win.",
            f"move: POST {t}/move {{\"move\": \"A1-B1\"}}",
            f"stop: POST {t}/resign (the others play on); chat: POST {t}/say {{\"text\": \"...\"}}",
            "The game waits for you; leaving never forfeits.",
        ])
