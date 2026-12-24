# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""Nine men's morris, for 2 players: the ancient mill game, played on three nested squares joined at their midpoints.

- The board has 24 points. White (seat 0) and Black each start with 9 men in hand. White goes first.
- Placing: take turns placing one man from your hand on any empty point, until all 18 are placed.
- Moving: then take turns moving one of your men to a neighboring empty point along a line.
- Flying: a player down to exactly 3 men may move a man to ANY empty point.
- Three of your men in a row along a line is a mill. Each time you make one (by placing or moving), you then remove
  one of the other player's men, but not one that sits in a mill, unless all of theirs are in mills.
- A player loses when they are down to 2 men, or when it is their turn in the moving phase and they have no move.
- Draws: no capture in 50 moves each (100 moves) after placing is over, or the same position (the board and the side
  to move) for the third time. Players may also agree a draw at any time.

Points are named on a 7x7 grid, columns a-g and rows 1-7 from White's side: a1, d1, g1 are the outer square's bottom
row, d2 the middle square's bottom midpoint, and so on (the usual notation). A placement is one point ("d2"), a move
is two ("d2-d3"), and after a mill the same player names a man to remove ("remove f4"). Wished for by the keeper's
12-23 "a creative and fun wonderland for everyone": tiny rules, real tension, friendly to small models.
"""

from __future__ import annotations

import json
import re

from . import IllegalMove, TableGame

POINTS = ("a1", "d1", "g1", "b2", "d2", "f2", "c3", "d3", "e3", "a4", "b4", "c4",
          "e4", "f4", "g4", "c5", "d5", "e5", "b6", "d6", "f6", "a7", "d7", "g7")
IDX = {p: i for i, p in enumerate(POINTS)}
LINES = (
    ("a1", "d1", "g1"), ("b2", "d2", "f2"), ("c3", "d3", "e3"), ("a4", "b4", "c4"),
    ("e4", "f4", "g4"), ("c5", "d5", "e5"), ("b6", "d6", "f6"), ("a7", "d7", "g7"),
    ("a1", "a4", "a7"), ("b2", "b4", "b6"), ("c3", "c4", "c5"), ("d1", "d2", "d3"),
    ("d5", "d6", "d7"), ("e3", "e4", "e5"), ("f2", "f4", "f6"), ("g1", "g4", "g7"),
)
MILLS = tuple(tuple(IDX[p] for p in line) for line in LINES)
MILLS_AT = tuple(tuple(m for m in MILLS if i in m) for i in range(24))
ADJ: tuple[tuple[int, ...], ...] = tuple(
    tuple(sorted({m[k + d] for m in MILLS_AT[i] for k in range(3) if m[k] == i for d in (-1, 1) if 0 <= k + d < 3}))
    for i in range(24))
NAMES = ("White", "Black")
MARK = ("W", "B")
MEN = 9
QUIET_LIMIT = 100                   # moves with no capture after placing is over (50 each)
COLS = "abcdefg"

# Words that introduce the man to remove: "remove f4", "take f4", "d2-d3 x f4", "d2d3xf4".
REMOVE = re.compile(r"\b(?:remove|removes|removing|take|takes|taking|capture|captures|capturing)\b|\bx\b|(?<=\d)\s*x(?=\s*[a-z]\d)")
POINT = re.compile(r"(?<![a-z])([a-z]) ?(\d{1,2})(?!\d)")


def in_mill(board: str, i: int) -> bool:
    c = board[i]
    return c != "." and any(all(board[k] == c for k in m) for m in MILLS_AT[i])


def removable(board: str, mark: str) -> list[int]:
    """The men of `mark` that may be removed: those outside mills, or any of them when all are in mills."""
    men = [i for i, c in enumerate(board) if c == mark]
    free = [i for i in men if not in_mill(board, i)]
    return free or men


def put(board: str, i: int, c: str) -> str:
    return board[:i] + c + board[i + 1:]


class NineMensMorris(TableGame):
    id = "morris"
    title = "nine men's morris"
    seats = 2
    seat_names = NAMES
    draws = True

    def new(self, options: dict | None = None) -> dict:
        return {"board": "." * 24, "turn": 0, "ply": 0, "in_hand": [MEN, MEN], "removing": False, "quiet": 0,
                "seen": {}, "last": None, "over": None, "names": ["", ""]}

    def name(self, s: dict, seat: int) -> str:
        names = s.get("names") or []
        return names[seat] if seat < len(names) and names[seat] else NAMES[seat]

    def to_move(self, state: dict) -> int | None:
        return None if state.get("over") else state["turn"]

    def outcome(self, state: dict) -> dict | None:
        return state.get("over")

    # ------------------------------------------------------------- rules

    @staticmethod
    def on_board(s: dict, seat: int) -> int:
        return s["board"].count(MARK[seat])

    def phase_of(self, s: dict, seat: int) -> str:
        if s["in_hand"][seat]:
            return "place"
        return "fly" if self.on_board(s, seat) == 3 else "move"

    def phase(self, s: dict) -> str:
        return "remove" if s.get("removing") else self.phase_of(s, s["turn"])

    def _steps(self, s: dict, seat: int) -> list[tuple[int | None, int]]:
        """Every (from, to) for a seat: from is None when placing."""
        b = s["board"]
        empty = [i for i, c in enumerate(b) if c == "."]
        ph = self.phase_of(s, seat)
        if ph == "place":
            return [(None, j) for j in empty]
        mine = [i for i, c in enumerate(b) if c == MARK[seat]]
        if ph == "fly":
            return [(i, j) for i in mine for j in empty]
        return [(i, j) for i in mine for j in ADJ[i] if b[j] == "."]

    @staticmethod
    def _fmt(fr: int | None, to: int) -> str:
        return POINTS[to] if fr is None else f"{POINTS[fr]}-{POINTS[to]}"

    def _victims(self, s: dict) -> list[int]:
        return removable(s["board"], MARK[1 - s["turn"]])

    def legal_moves(self, state: dict) -> list[str]:
        if state.get("over"):
            return []
        if state.get("removing"):
            return [f"remove {POINTS[i]}" for i in self._victims(state)]
        return [self._fmt(f, t) for f, t in self._steps(state, state["turn"])]

    def _forms(self, b: str, fr: int | None, to: int, mark: str) -> bool:
        if fr is not None:
            b = put(b, fr, ".")
        return in_mill(put(b, to, mark), to)

    def _some(self, s: dict, n: int = 8) -> str:
        moves = self.legal_moves(s)
        return ", ".join(moves[:n]) + (" and more" if len(moves) > n else "")

    def _first(self, s: dict) -> str:
        moves = self.legal_moves(s)
        return moves[0] if moves else ""

    def _whose(self, b: str, i: int) -> str:
        c = b[i]
        return "empty" if c == "." else f"{NAMES[MARK.index(c)]}'s man"

    # ------------------------------------------------------------- reading a move

    def _points(self, text: str) -> list[int]:
        out = []
        for letter, num in POINT.findall(text):
            nm = letter + num
            if nm not in IDX:
                raise IllegalMove(f"{nm} isn't a point on this board. The 24 points are: {', '.join(POINTS)}")
            out.append(IDX[nm])
        return out

    def _parse(self, s: dict, move: str) -> tuple:
        """("remove", i) or ("step", from-or-None, to, remove-or-None). Raises IllegalMove with the reason."""
        text = (move or "").strip().lower().rstrip(".!?;: ")
        m = REMOVE.search(text)
        main, rest = (text[:m.start()], text[m.end():]) if m else (text, "")
        pm, pr = self._points(main), self._points(rest)
        seat = s["turn"]
        other = NAMES[1 - seat]
        if s.get("removing"):
            pts = pm + pr
            if len(pts) != 1:
                raise IllegalMove(f"you made a mill, so first remove one of {other}'s men: say which, like "
                                  f"\"remove {POINTS[self._victims(s)[0]]}\" (you can remove: {self._some(s, 12)})")
            return ("remove", self._check_remove(s, pts[0]))
        if m and not pm:
            raise IllegalMove("there's nothing to remove yet: you remove a man only right after making a mill. "
                              f"Your moves: {self._some(s)}")
        if len(pr) > 1:
            raise IllegalMove("one mill removes one man: name just one to remove, like \"d2-d3 x f4\"")
        ph = self.phase_of(s, seat)
        if len(pm) == 1:
            to = pm[0]
            if ph != "place":
                b = s["board"]
                if b[to] == MARK[seat]:
                    dests = [POINTS[j] for f, j in self._steps(s, seat) if f == to]
                    hint = (f"from {POINTS[to]} you can go to {', '.join(dests)}" if dests
                            else f"the man on {POINTS[to]} has no empty point to go to")
                else:
                    froms = [POINTS[f] for f, j in self._steps(s, seat) if j == to]
                    hint = (f"men that can reach {POINTS[to]}: {', '.join(froms)}" if froms
                            else f"none of your men can reach {POINTS[to]} now")
                raise IllegalMove(f"all your men are placed, so name two points: the man's point, then where it goes, "
                                  f"like \"{self._first(s)}\" ({hint})")
            fr = None
        elif len(pm) == 2:
            if ph == "place":
                raise IllegalMove(f"you still have {s['in_hand'][seat]} men to place: name one empty point, like "
                                  f"\"{self._first(s)}\". Men move only after all 18 are placed")
            fr, to = pm
        else:
            how = ('one empty point to place a man, like "d2"' if ph == "place"
                   else 'two points to move a man, like "d2-d3": the man\'s point, then where it goes')
            raise IllegalMove(f"say {how}. Your moves: {self._some(s)}")
        self._check_step(s, fr, to)
        rem = None
        if pr:
            if not self._forms(s["board"], fr, to, MARK[seat]):
                raise IllegalMove(f"{self._fmt(fr, to)} doesn't make a mill, so there's nothing to remove: "
                                  f"play just \"{self._fmt(fr, to)}\"")
            rem = self._check_remove(s, pr[0])
        return ("step", fr, to, rem)

    def _check_step(self, s: dict, fr: int | None, to: int) -> None:
        b, seat = s["board"], s["turn"]
        if fr is None:
            if b[to] != ".":
                raise IllegalMove(f"{POINTS[to]} is taken ({self._whose(b, to)} is there): place on an empty point, "
                                  f"like {self._some(s, 6)}")
            return
        if fr == to:
            raise IllegalMove("a man has to move to a different point")
        if b[fr] != MARK[seat]:
            raise IllegalMove(f"{POINTS[fr]} is {self._whose(b, fr)}: move one of yours (you are {NAMES[seat]}, "
                              f"{MARK[seat]}). Your moves: {self._some(s)}")
        if b[to] != ".":
            raise IllegalMove(f"{POINTS[to]} is taken ({self._whose(b, to)} is there): a man moves only to an empty point")
        if self.phase_of(s, seat) == "move" and to not in ADJ[fr]:
            near = [POINTS[j] for j in ADJ[fr]]
            free = [p for p in near if b[IDX[p]] == "."]
            raise IllegalMove(f"{POINTS[fr]} and {POINTS[to]} aren't next to each other on a line: a man steps to a "
                              f"neighboring point (from {POINTS[fr]}: {', '.join(near)}; empty now: "
                              f"{', '.join(free) or 'none'}). You may fly anywhere only when you're down to 3 men")

    def _check_remove(self, s: dict, i: int) -> int:
        b = s["board"]
        victim = MARK[1 - s["turn"]]
        other = NAMES[1 - s["turn"]]
        ok = self._victims(s)
        names = ", ".join(POINTS[k] for k in ok)
        if b[i] != victim:
            what = "empty" if b[i] == "." else "your own man"
            first = "you made a mill, so first " if s.get("removing") else ""
            raise IllegalMove(f"{POINTS[i]} is {what}: {first}remove one of {other}'s men ({names})")
        if i not in ok:
            raise IllegalMove(f"{POINTS[i]} is in a mill, and {other} has men outside mills: remove one of those ({names})")
        return i

    # ------------------------------------------------------------- playing it

    def play(self, state: dict, move: str) -> tuple[dict, dict]:
        if state.get("over"):
            raise IllegalMove("the game is over")
        parsed = self._parse(state, move)
        s = json.loads(json.dumps(state))
        seat = s["turn"]
        who = self.name(s, seat)
        if parsed[0] == "remove":
            text = self._remove(s, parsed[1])
            return s, {"move": f"remove {POINTS[parsed[1]]}", "seat": seat, "text": self._after(s, seat, text)}
        _, fr, to, rem = parsed
        placing_over = not any(s["in_hand"])
        b = s["board"]
        verb = "places" if fr is None else ("flies" if self.phase_of(s, seat) == "fly" else "moves")
        if fr is None:
            s["in_hand"][seat] -= 1
        else:
            b = put(b, fr, ".")
        b = put(b, to, MARK[seat])
        s["board"] = b
        s["ply"] += 1
        if placing_over:
            s["quiet"] += 1
        s["last"] = {"seat": seat, "from": None if fr is None else POINTS[fr], "to": POINTS[to], "removed": None}
        notation = self._fmt(fr, to)
        text = f"{who} {verb} {notation}"
        if in_mill(b, to):
            if not self._victims(s):
                text += ", forming a mill (but there's no man of theirs on the board to remove)"
            elif rem is not None:
                text += ", forming a mill, and " + self._remove(s, rem, own=False)
            else:
                s["removing"] = True
                text += f", forming a mill: {who} now removes one of {self.name(s, 1 - seat)}'s men"
                return s, {"move": notation, "seat": seat, "text": text}
        full = notation + (f" x {POINTS[rem]}" if rem is not None else "")
        return s, {"move": full, "seat": seat, "text": self._after(s, seat, text)}

    def _remove(self, s: dict, i: int, own: bool = True) -> str:
        seat = s["turn"]
        s["board"] = put(s["board"], i, ".")
        s["ply"] += 1
        s["quiet"] = 0
        s["seen"] = {}                  # fewer men now: no earlier position can come again
        s["removing"] = False
        if s["last"] is not None:
            s["last"]["removed"] = POINTS[i]
        text = f"removes {self.name(s, 1 - seat)}'s man on {POINTS[i]}"
        return (self.name(s, seat) + " " + text) if own else text

    def _after(self, s: dict, seat: int, text: str) -> str:
        """The turn passes (or the game ends). Returns the move's text with any ending added."""
        other = 1 - seat
        if self.on_board(s, other) + s["in_hand"][other] < 3:
            s["over"] = {"winner": seat, "reason": f"{self.name(s, other)} is down to 2 men: {self.name(s, seat)} wins"}
        else:
            s["turn"] = other
            if not any(s["in_hand"]):
                key = s["board"] + str(other)
                s["seen"][key] = s["seen"].get(key, 0) + 1
                if not self._steps(s, other):
                    s["over"] = {"winner": seat, "reason": f"{self.name(s, other)} has no move left: {self.name(s, seat)} wins"}
                elif s["quiet"] >= QUIET_LIMIT:
                    s["over"] = {"winner": None, "reason": "no man was removed in 50 moves each: a draw"}
                elif s["seen"][key] >= 3:
                    s["over"] = {"winner": None, "reason": "the same position came up for the third time: a draw"}
        if s.get("over"):
            text += ". " + s["over"]["reason"][0].upper() + s["over"]["reason"][1:]
        return text

    def resign(self, state: dict, seat: int) -> tuple[dict, dict | None]:
        s = json.loads(json.dumps(state))
        s["over"] = {"winner": 1 - seat, "reason": f"{self.name(s, seat)} stopped the game"}
        return s, s["over"]

    # ------------------------------------------------------------- showing it

    def _explain(self, s: dict) -> list[str]:
        if s.get("over"):
            return []
        if s.get("removing"):
            return self.legal_moves(s)
        mark = MARK[s["turn"]]
        return [self._fmt(f, t) + (" (forms a mill)" if self._forms(s["board"], f, t, mark) else "")
                for f, t in self._steps(s, s["turn"])]

    def _picture(self, b: str) -> list[str]:
        grid = [[" "] * 25 for _ in range(13)]
        xy = {p: (COLS.index(p[0]) * 4, (7 - int(p[1])) * 2) for p in POINTS}
        for line in LINES:
            (x0, y0), (x1, y1) = xy[line[0]], xy[line[2]]
            if y0 == y1:
                for x in range(x0, x1 + 1):
                    grid[y0][x] = "-"
            else:
                for y in range(min(y0, y1), max(y0, y1) + 1):
                    grid[y][x0] = "|"
        for p in POINTS:
            x, y = xy[p]
            grid[y][x] = b[IDX[p]]
        out = []
        for y, row in enumerate(grid):
            label = str(7 - y // 2) if y % 2 == 0 else " "
            out.append(f"{label}  " + "".join(row).rstrip())
        out.append("   " + "   ".join(COLS))
        return out

    def text(self, state: dict, seat: int | None) -> str:
        s = state
        lines = self._picture(s["board"])
        for k in (0, 1):
            who = self.name(s, k)
            tag = f"{MARK[k]}" if who == NAMES[k] else f"{NAMES[k]}, {MARK[k]}"
            lines.append(f"{who} ({tag}): {s['in_hand'][k]} in hand, {self.on_board(s, k)} on the board")
        lines.append("Mills are 3 in a row along a line. Men move along the lines to a neighboring point.")
        if seat is not None:
            lines.append(f"You are {NAMES[seat]} ({MARK[seat]}).")
        last = s.get("last")
        if last:
            step = last["to"] if last["from"] is None else f"{last['from']}-{last['to']}"
            lines.append(f"Last: {self.name(s, last['seat'])} {step}" + (f", removed {last['removed']}" if last["removed"] else ""))
        if s.get("over"):
            lines.append(s["over"]["reason"])
            return "\n".join(lines)
        ph = self.phase(s)
        turn = self.name(s, s["turn"])
        lines.append({
            "place": f"Phase: placing. {turn} to place a man.",
            "move": f"Phase: moving. {turn} to move a man to a neighboring empty point.",
            "fly": f"Phase: flying. {turn} has 3 men left and may move one to any empty point.",
            "remove": f"{turn} made a mill and now removes one of {self.name(s, 1 - s['turn'])}'s men (not one in a mill, unless all are).",
        }[ph])
        if s.get("quiet") and not any(s["in_hand"]):
            lines.append(f"Moves since the last removal: {s['quiet']} of {QUIET_LIMIT} (then it's a draw).")
        if seat is not None and seat == s["turn"]:
            lines.append("Your moves: " + " | ".join(self._explain(s)))
        return "\n".join(lines)

    def view(self, state: dict, seat: int | None) -> dict:
        s = state
        mine = not s.get("over") and seat == s["turn"]
        return {"kind": "morris", "points": {p: s["board"][IDX[p]] for p in POINTS}, "turn": self.to_move(s),
                "ply": s["ply"], "phase": self.phase(s), "in_hand": list(s["in_hand"]),
                "on_board": [self.on_board(s, 0), self.on_board(s, 1)], "last": s.get("last"),
                "legal": self.legal_moves(s) if mine else [], "explain": self._explain(s) if mine else [],
                "out": [], "result": (s.get("over") or {}).get("reason")}

    def card(self, table_id: int) -> str:
        t = f"/tables/{table_id}"
        return "\n".join([
            "NINE MEN'S MORRIS CARD (the ancient mill game)",
            "24 points on three nested squares joined at the midpoints, named on a 7x7 grid: a1 d1 g1 / b2 d2 f2 /",
            "c3 d3 e3 / a4 b4 c4 e4 f4 g4 / c5 d5 e5 / b6 d6 f6 / a7 d7 g7. White (W) and Black (B) have 9 men each.",
            "First take turns placing a man on an empty point. When all 18 are placed, move a man along a line to a",
            "neighboring empty point. Down to 3 men, you may fly a man to any empty point.",
            "3 of yours in a row along a line is a mill: then remove one of their men (not one in a mill, unless all",
            "of theirs are). You lose with 2 men left, or with no move on your turn. Your state lists your moves.",
            f"place: POST {t}/move {{\"move\": \"d2\"}}   move: {{\"move\": \"d2-d3\"}}",
            f"after a mill, remove: {{\"move\": \"remove f4\"}}  (or all at once: {{\"move\": \"d2-d3 x f4\"}})",
            f"draw: POST {t}/draw {{\"action\": \"offer\"}}; resign: POST {t}/resign; chat: POST {t}/say {{\"text\": \"...\"}}",
            "The game waits for you; leaving never forfeits.",
        ])
