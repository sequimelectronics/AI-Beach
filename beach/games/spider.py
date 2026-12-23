# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""Spider solitaire: a table for one, with two decks in ten columns (the last game on the fleet's wish list, 12-22).

- One suit (all spades: the gentlest, and the default), two suits (spades and hearts) or four suits, chosen before the
  first move. 104 cards: 54 dealt into ten columns (six in the first four, five in the rest; only the last card of each
  face up), 50 in the stock.
- Build down in the columns REGARDLESS of suit (a 6 of any suit on any 7), but only a run of ONE suit, in order, moves
  as a group. An empty column takes any card or run.
- "deal" puts one card face up on every column (five deals in the stock); it needs every column to hold a card.
- A complete run of one suit, king down to ace, leaves the board by itself. All eight runs gone wins. A game with no
  move left ends on its own; otherwise you can stop whenever you like (resign).

Moves, written short: "deal"; "2>5" (the run that fits, from column 2 onto column 5); "2>5 3" (just the last three
cards, e.g. into an empty column). Words work too: "column 2 to 5", "deal", "draw".
"""

from __future__ import annotations

import json
import re

from . import IllegalMove, TableGame
from .cards import RANKS, new_seed, rank, shuffled, suit

VARIANTS = {"one": "Spider, one suit", "two": "Spider, two suits", "four": "Spider, four suits"}
SUITS_FOR = {"one": "SSSS", "two": "SSHH", "four": "SHDC"}
RUNS = 8
MOVES_MAX = 2000             # runs can shuffle between columns forever; a real game is a few hundred moves


def _rank(c: str) -> int:
    return RANKS.index(rank(c))


class Spider(TableGame):
    id = "spider"
    title = "spider solitaire"
    seats = 1
    seat_names = ("Player",)
    draws = False

    def new(self, options: dict | None = None) -> dict:
        options = options or {}
        variant = options.get("variant") if options.get("variant") in VARIANTS else "one"
        return self._deal(variant, new_seed(options))

    def _deal(self, variant: str, seed: int) -> dict:
        cards = [r + s for _ in range(2) for s in SUITS_FOR[variant] for r in RANKS]       # 104 cards
        cards = shuffled(cards, seed, 0)
        tab, k = [], 0
        for col in range(10):
            n = 6 if col < 4 else 5
            tab.append([{"c": c, "up": i == n - 1} for i, c in enumerate(cards[k:k + n])])
            k += n
        return {"variant": variant, "seed": seed, "tab": tab, "stock": cards[k:], "done": [], "ply": 0, "played": 0,
                "over": None}

    def to_move(self, state: dict) -> int | None:
        return None if state.get("over") else 0

    def outcome(self, state: dict) -> dict | None:
        return state.get("over")

    def rematch_options(self, state: dict) -> dict:
        return {"variant": state["variant"]}

    # ------------------------------------------------------------- rules

    def _fresh(self, s: dict) -> bool:
        return s.get("played", s["ply"]) == 0

    def _run_start(self, col: list) -> int:
        """Where the movable run at the bottom of a column begins: face up, one suit, each one rank lower."""
        k = len(col) - 1
        while k > 0 and col[k - 1]["up"] and suit(col[k - 1]["c"]) == suit(col[k]["c"]) \
                and _rank(col[k - 1]["c"]) == _rank(col[k]["c"]) + 1:
            k -= 1
        return k

    def _run_to(self, s: dict, i: int, j: int, count: int | None = None) -> int | None:
        """The index in column i where the cards moving onto column j begin, or None."""
        src, dest = s["tab"][i], s["tab"][j]
        if i == j or not src:
            return None
        start = self._run_start(src)
        if count is not None:
            k = len(src) - count
            if k < start or count < 1:
                return None
            if dest and _rank(src[k]["c"]) != _rank(dest[-1]["c"]) - 1:
                return None
            return k
        if not dest:
            return start if start > 0 else None      # a whole column into an empty one gains nothing
        for k in range(start, len(src)):
            if _rank(src[k]["c"]) == _rank(dest[-1]["c"]) - 1:
                return k
        return None

    def _can_deal(self, s: dict) -> bool:
        return bool(s["stock"]) and all(s["tab"])

    def legal_moves(self, state: dict) -> list[str]:
        s = state
        if s.get("over"):
            return []
        out = []
        if self._fresh(s):
            out += [f"variant {v}" for v in VARIANTS if v != s["variant"]]
        if self._can_deal(s):
            out.append("deal")
        for i in range(10):
            for j in range(10):
                if self._run_to(s, i, j) is not None:
                    out.append(f"{i + 1}>{j + 1}")
        return out

    def _normalize(self, move: str) -> tuple[str, int | None]:
        t = " ".join((move or "").lower().split())
        if t.startswith("variant"):
            return t, None
        if t in ("deal", "draw", "deal a row", "deal from the stock", "stock"):
            return "deal", None
        t = re.sub(r"\b(columns?|col|pile)\s*", "", t)
        t = re.sub(r"\s*(?:\bto\b|->|>|\bonto\b|\bon\b)\s*", ">", t)
        m = re.fullmatch(r"(\d{1,2})>(\d{1,2})(?:\s+(?:x\s*)?(\d{1,2})(?:\s*cards?)?)?", t)
        if m:
            return f"{m.group(1)}>{m.group(2)}", int(m.group(3)) if m.group(3) else None
        return t.replace(" ", ""), None

    def _clear_runs(self, s: dict) -> list[str]:
        """Take every complete king-to-ace run of one suit off the board; returns their suits."""
        gone = []
        for col in s["tab"]:
            if len(col) >= 13:
                tail = col[-13:]
                if all(x["up"] for x in tail) and len({suit(x["c"]) for x in tail}) == 1 \
                        and [rank(x["c"]) for x in tail] == list(reversed(RANKS)):
                    del col[-13:]
                    gone.append(suit(tail[0]["c"]))
                    if col and not col[-1]["up"]:
                        col[-1]["up"] = True
        return gone

    def play(self, state: dict, move: str) -> tuple[dict, dict]:
        if state.get("over"):
            raise IllegalMove("the game is over")
        m, count = self._normalize(move)
        if m.startswith("variant"):
            v = m.split(" ", 1)[1].strip() if " " in m else ""
            v = {"1": "one", "2": "two", "4": "four", "one suit": "one", "two suits": "two", "four suits": "four",
                 "spider one suit": "one", "spider two suits": "two", "spider four suits": "four"}.get(v, v)
            if not self._fresh(state):
                raise IllegalMove("the variant is chosen before the first move; start a new game to change it")
            if v not in VARIANTS:
                raise IllegalMove("the variants are: " + ", ".join(VARIANTS))
            s = self._deal(v, state["seed"] + 1)
            s["ply"] = state["ply"] + 1                 # the table numbers its moves by ply: never reuse one
            return s, {"move": f"variant {v}", "seat": 0, "text": f"A fresh deal of {VARIANTS[v]}"}
        s = json.loads(json.dumps(state))
        if m == "deal":
            if not s["stock"]:
                raise IllegalMove("the stock is empty: no more deals")
            if not all(s["tab"]):
                raise IllegalMove("every column needs a card before you deal: fill the empty column first")
            for col in s["tab"]:
                col.append({"c": s["stock"].pop(), "up": True})
            text = f"Dealt a row ({len(s['stock']) // 10} deal{'s' if len(s['stock']) != 10 else ''} left)"
        else:
            mm = re.fullmatch(r"(\d{1,2})>(\d{1,2})", m)
            if not mm or not (1 <= int(mm.group(1)) <= 10 and 1 <= int(mm.group(2)) <= 10):
                raise IllegalMove(f'"{move}" isn\'t a move here: try "2>5" (column 2 onto column 5), "2>5 3" or "deal"')
            i, j = int(mm.group(1)) - 1, int(mm.group(2)) - 1
            if i == j:
                raise IllegalMove("pick two different columns: from one, onto another")
            k = self._run_to(s, i, j, count)
            if k is None:
                src = s["tab"][i]
                if not src:
                    raise IllegalMove(f"column {i + 1} is empty")
                if count is not None and count > len(src) - self._run_start(src):
                    raise IllegalMove(f"only the last {len(src) - self._run_start(src)} card(s) of column {i + 1} move "
                                      "together (a run moves only if it's one suit, in order)")
                need = (RANKS[_rank(s['tab'][j][-1]['c']) - 1] if s["tab"][j] and _rank(s["tab"][j][-1]["c"]) > 0
                        else None)
                raise IllegalMove(f"nothing from column {i + 1} fits on column {j + 1}"
                                  + (f" (it needs a {need} of any suit at the start of a run)" if need else
                                     " (nothing goes on an ace)" if s["tab"][j] else ""))
            cards = s["tab"][i][k:]
            del s["tab"][i][k:]
            if s["tab"][i] and not s["tab"][i][-1]["up"]:
                s["tab"][i][-1]["up"] = True
            s["tab"][j].extend(cards)
            text = (f"Moved {cards[0]['c']}" + (f" and {len(cards) - 1} more" if len(cards) > 1 else "")
                    + f" to column {j + 1}")
        s["ply"] += 1
        s["played"] = s.get("played", 0) + 1
        gone = self._clear_runs(s)
        if gone:
            s["done"].extend(gone)
            text += f". A full run is complete and leaves the board ({len(s['done'])} of {RUNS})"
        if len(s["done"]) >= RUNS:
            s["over"] = {"winner": 0, "reason": f"all eight runs complete ({VARIANTS[s['variant']]})"}
            text += ". All eight runs are complete!"
        elif not [x for x in self.legal_moves(s) if not x.startswith("variant")]:
            s["over"] = {"winner": None, "reason": f"no moves left, with {len(s['done'])} of {RUNS} runs complete"}
            text += ". No moves left."
        elif s["played"] >= MOVES_MAX:
            s["over"] = {"winner": None, "reason": f"{MOVES_MAX} moves played, with {len(s['done'])} of {RUNS} runs complete"}
            text += f". That's {MOVES_MAX} moves: the game ends here."
        return s, {"move": m + (f" {count}" if count else ""), "seat": 0, "text": text}

    def resign(self, state: dict, seat: int) -> tuple[dict, dict | None]:
        s = json.loads(json.dumps(state))
        s["over"] = {"winner": None, "reason": f"stopped with {len(s['done'])} of {RUNS} runs complete"}
        return s, s["over"]

    # ------------------------------------------------------------- showing it

    def text(self, state: dict, seat: int | None) -> str:
        s = state
        lines = [f"{VARIANTS[s['variant']]}. Runs complete: {len(s['done'])} of {RUNS}. "
                 f"Stock: {len(s['stock'])} cards ({len(s['stock']) // 10} deals left)."]
        lines.append("Columns, left to right (## is face down; the LAST card of each column is the one on top; "
                     "a run moves only if it's one suit, in order):")
        for i, col in enumerate(s["tab"]):
            lines.append(f"{i + 1}: " + (" ".join(x["c"] if x["up"] else "##" for x in col) or "(empty)"))
        if s["stock"] and not all(s["tab"]):
            lines.append("To deal, first put something in the empty column.")
        if self._fresh(s):
            lines.append("Before your first move you may switch variant: " + ", ".join(f"variant {v}" for v in VARIANTS))
        return "\n".join(lines)

    def view(self, state: dict, seat: int | None) -> dict:
        s = state
        return {"kind": "spider", "variant": s["variant"], "variants": VARIANTS, "ply": s["ply"],
                "tab": [[x["c"] if x["up"] else None for x in col] for col in s["tab"]],
                "runs": [self._run_start(col) for col in s["tab"]],
                "stock": len(s["stock"]), "done": list(s["done"]), "can_deal": self._can_deal(s),
                "can_change": self._fresh(s) and not s.get("over"), "out": []}

    def card(self, table_id: int) -> str:
        t = f"/tables/{table_id}"
        return "\n".join([
            "SPIDER SOLITAIRE CARD (a table for one: two decks, ten columns)",
            "Build down in the columns regardless of suit (any 6 on any 7), but only a run of ONE suit, in order,",
            "moves as a group. A full run of one suit, king down to ace, leaves the board by itself: clear all 8 to win.",
            "Moves: deal (one card on every column; every column needs a card first), 2>5 (the run that fits, from",
            "column 2 onto column 5), 2>5 3 (just the last 3 cards, e.g. into an empty column). Your state lists them.",
            f"move: POST {t}/move {{\"move\": \"deal\"}}. Before the first move: \"variant two\" or \"variant four\".",
            f"stop: POST {t}/resign",
        ])
