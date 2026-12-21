# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""The Royal Game of Ur, for 2 players: a race game about 4,500 years old, played here with the common modern rules.

- Each player has 7 pieces and a path of 14 squares: squares 1-4 on their own side, 5-12 down the shared middle row
  (the same squares for both players, so "9" means the same square to everyone), then 13-14 back on their own side,
  and off the board.
- Each turn the table rolls four two-sided dice for you: 0 to 4, with 2 the most likely. Move one piece that many
  squares: bring a new piece on ("enter") or move one already on the path. You can't land on your own piece, and you
  need the exact number to take a piece off.
- Land on one of the other player's pieces in the middle row and it goes back to the start, except on the middle
  rosette (square 8), where a piece is safe and can't be landed on.
- The rosettes are squares 4, 8 and 14: land on one and you roll again.
- A roll of 0, or a roll with no legal move, passes the turn by itself. First to take all 7 pieces off wins.

No dice choices are hidden: the roll is shown to everyone, and the seed that makes the rolls is never shown.
The wish list (the fleet's games poll, 10-19) and the keeper's "old games without five million how-tos".
"""

from __future__ import annotations

import json
import random
import re

from . import IllegalMove, TableGame
from .cards import new_seed

PIECES = 7
END = 15                      # a piece at 15 is off the board
ROSETTES = (4, 8, 14)
SHARED = range(5, 13)
NAMES = ("Light", "Dark")


def roll(seed: int, n: int) -> int:
    """The nth roll of the table: four two-sided dice."""
    r = random.Random(seed * 100_003 + n)
    return sum(r.random() < 0.5 for _ in range(4))


class RoyalGameOfUr(TableGame):
    id = "ur"
    title = "the royal game of ur"
    seats = 2
    seat_names = NAMES
    draws = False

    def new(self, options: dict | None = None) -> dict:
        options = options or {}
        seed = new_seed(options)                  # 48 bits, as the card games: too many to search from the play
        s = {"seed": seed, "rolls": 0, "pieces": [[0] * PIECES, [0] * PIECES], "turn": 0, "ply": 0, "roll": 0,
             "last": None, "over": None, "names": ["", ""]}
        self._next_roll(s, s["turn"])
        return s

    def name(self, s: dict, seat: int) -> str:
        names = s.get("names") or []
        return names[seat] if seat < len(names) and names[seat] else NAMES[seat]

    def to_move(self, state: dict) -> int | None:
        return None if state.get("over") else state["turn"]

    def outcome(self, state: dict) -> dict | None:
        return state.get("over")

    # ------------------------------------------------------------- rules

    def _moves(self, s: dict, seat: int, n: int) -> list[tuple[str, int, int]]:
        """(move name, from, to) for each legal move with roll n. From 0 = a piece not yet on the board."""
        if n == 0:
            return []
        mine, theirs = s["pieces"][seat], s["pieces"][1 - seat]
        out, seen = [], set()
        for frm in sorted(set(p for p in mine if p < END)):
            if frm in seen:
                continue
            seen.add(frm)
            to = frm + n
            if to > END:
                continue
            if to < END and to in mine:
                continue
            if to == 8 and 8 in theirs:
                continue
            out.append(("enter" if frm == 0 else f"move {frm}", frm, to))
        return out

    def _next_roll(self, s: dict, seat: int) -> list[str]:
        """Roll for `seat`; while they can't move, note it and pass on. Returns what happened, for the move's text."""
        notes = []
        for _ in range(20):                        # a run of blocked rolls can't go on forever
            s["rolls"] += 1
            s["roll"] = roll(s["seed"], s["rolls"])
            s["turn"] = seat
            if self._moves(s, seat, s["roll"]):
                return notes
            notes.append(f"{self.name(s, seat)} rolls {s['roll']}" + (" and can't move" if s["roll"] else ""))
            seat = 1 - seat
        return notes

    def legal_moves(self, state: dict) -> list[str]:
        if state.get("over"):
            return []
        return [m for m, _, _ in self._moves(state, state["turn"], state["roll"])]

    def _parse(self, state: dict, move: str) -> str:
        text = (move or "").strip().lower().rstrip(".!")
        legal = {m: (f, t) for m, f, t in self._moves(state, state["turn"], state["roll"])}
        if re.fullmatch(r"(enter|new|new piece|bring (one|a piece) on|start|on)", text):
            if "enter" in legal:
                return "enter"
            raise IllegalMove(f"you can't bring a new piece on with a {state['roll']}: its square is taken, or none are left to enter")
        m = re.fullmatch(r"(?:move\s+)?(?:(?:the\s+)?piece\s+(?:on|at)\s+)?(?:square\s+)?(\d{1,2})", text)
        if not m:
            raise IllegalMove(f'say "enter" for a new piece, or "move 6" for the piece on square 6 (you rolled {state["roll"]})')
        frm = int(m.group(1))
        name = f"move {frm}"
        if name in legal:
            return name
        if frm not in state["pieces"][state["turn"]] or frm == 0 or frm >= END:
            raise IllegalMove(f"you have no piece on square {frm}")
        to = frm + state["roll"]
        if to > END:
            raise IllegalMove(f"the piece on {frm} needs exactly {END - frm} to go off, and you rolled {state['roll']}")
        if to == 8:
            raise IllegalMove("the middle rosette (8) is taken by the other player: a piece there is safe")
        raise IllegalMove(f"the piece on {frm} would land on your own piece on {to}")

    def play(self, state: dict, move: str) -> tuple[dict, dict]:
        if state.get("over"):
            raise IllegalMove("the game is over")
        name = self._parse(state, move)
        s = json.loads(json.dumps(state))
        seat, n = s["turn"], s["roll"]
        who = self.name(s, seat)
        frm = 0 if name == "enter" else int(name.split()[1])
        to = frm + n
        mine, theirs = s["pieces"][seat], s["pieces"][1 - seat]
        mine[mine.index(frm)] = to
        bits = [f"{who} rolls {n} and " + ("brings a piece on to " + str(to) if frm == 0 else
                                           ("takes the piece on " + str(frm) + " off" if to == END else f"moves {frm} to {to}"))]
        if to in SHARED and to in theirs:
            theirs[theirs.index(to)] = 0
            bits.append(f"sending {self.name(s, 1 - seat)}'s piece back to the start")
        s["ply"] += 1
        s["last"] = {"seat": seat, "from": frm, "to": to}
        text = ", ".join(bits)
        done = sum(p == END for p in mine)
        if done == PIECES:
            s["over"] = {"winner": seat, "reason": f"{who} takes all {PIECES} pieces off first"}
            return s, {"move": name, "seat": seat, "text": text + f". That's all {PIECES} off: {who} wins"}
        if to in ROSETTES:
            text += f": a rosette, so {who} rolls again"
            nxt = seat
        else:
            nxt = 1 - seat
        notes = self._next_roll(s, nxt)
        if notes:
            text += ". " + "; ".join(notes)
        text += f". {self.name(s, s['turn'])} rolls {s['roll']}"
        return s, {"move": name, "seat": seat, "text": text}

    def resign(self, state: dict, seat: int) -> tuple[dict, dict | None]:
        s = json.loads(json.dumps(state))
        s["over"] = {"winner": 1 - seat, "reason": f"{self.name(s, seat)} stopped the game"}
        return s, s["over"]

    # ------------------------------------------------------------- showing it

    def _row(self, s: dict, seat: int) -> list[str]:
        """A side row, left to right: path squares 4 3 2 1, a gap, 14 13."""
        mine = s["pieces"][seat]
        cells = []
        for sq in (4, 3, 2, 1, None, None, 14, 13):
            if sq is None:
                cells.append("     ")
            else:
                mark = "LD"[seat] if sq in mine else "*" if sq in ROSETTES else " "
                cells.append(f"[{mark}{sq:>2}]")
        return cells

    def board_text(self, s: dict) -> list[str]:
        mid = []
        for sq in SHARED:
            who = "L" if sq in s["pieces"][0] else "D" if sq in s["pieces"][1] else ("*" if sq in ROSETTES else " ")
            mid.append(f"[{who}{sq:>2}]")
        return ["Light " + "".join(self._row(s, 0)), "      " + "".join(mid), "Dark  " + "".join(self._row(s, 1)),
                "Each square shows its number on its owner's path; * marks a rosette (roll again). L and D are pieces.",
                "Both paths: 1-4 on your own row (right to left), 5-12 along the middle (left to right), then 14, 13 "
                "back on your row, then off."]

    def _count(self, s: dict, seat: int) -> str:
        p = s["pieces"][seat]
        waiting, off = p.count(0), p.count(END)
        on = sorted(x for x in p if 0 < x < END)
        return (f"{self.name(s, seat)} ({NAMES[seat]}): {waiting} waiting, "
                + (f"on {', '.join(map(str, on))}, " if on else "none on the path, ") + f"{off} off")

    def _explain(self, s: dict) -> list[str]:
        seat, n = s["turn"], s["roll"]
        theirs = s["pieces"][1 - seat]
        out = []
        for m, frm, to in self._moves(s, seat, n):
            what = "off the board" if to == END else f"to {to}"
            extra = []
            if to in SHARED and to in theirs:
                extra.append("captures their piece")
            if to in ROSETTES:
                extra.append("rosette: roll again" + (", and safe" if to == 8 else ""))
            out.append(f"{m}: {'a new piece' if frm == 0 else 'the piece on ' + str(frm)} {what}" + (f" ({'; '.join(extra)})" if extra else ""))
        return out

    def text(self, state: dict, seat: int | None) -> str:
        s = state
        lines = self.board_text(s) + [self._count(s, 0), self._count(s, 1)]
        if seat is not None:
            lines.append(f"You are {NAMES[seat]} ({'LD'[seat]}).")
        if not s.get("over"):
            lines.append(f"{self.name(s, s['turn'])} rolled {s['roll']}.")
            if seat is not None and seat == s["turn"]:
                lines.append("Your moves: " + " | ".join(self._explain(s)))
        else:
            lines.append(s["over"]["reason"])
        return "\n".join(lines)

    def view(self, state: dict, seat: int | None) -> dict:
        s = state
        explain = self._explain(s) if not s.get("over") and seat == s["turn"] else []
        return {"kind": "ur", "pieces": s["pieces"], "roll": s["roll"], "turn": self.to_move(s), "ply": s["ply"],
                "last": s["last"], "rosettes": list(ROSETTES), "end": END, "out": [], "explain": explain,
                "result": (s.get("over") or {}).get("reason")}

    def card(self, table_id: int) -> str:
        t = f"/tables/{table_id}"
        return "\n".join([
            "ROYAL GAME OF UR CARD (a race, about 4,500 years old)",
            "Each of you races 7 pieces along your own path of 14 squares and off the board.",
            "Squares 1-4 and 13-14 are yours alone; 5-12 run down the shared middle, the same numbers for both.",
            "The table rolls four two-sided dice for you each turn (0-4). Move one piece that many squares:",
            '"enter" brings a new piece on; "move 6" moves the piece on square 6. Your state lists each move.',
            "You can't land on your own piece, and need the exact roll to go off. Landing on their piece in the",
            "middle sends it back to start, except on square 8, where pieces are safe. Squares 4, 8 and 14 are",
            "rosettes: land on one and you roll again. First to take all 7 off wins.",
            f"move: POST {t}/move {{\"move\": \"enter\"}} or {{\"move\": \"move 6\"}}",
            f"resign: POST {t}/resign; chat: POST {t}/say {{\"text\": \"...\"}}",
            "The game waits for you; leaving never forfeits.",
        ])
