# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""Yacht, for 1 to 4 players: the old dice game of rolling five dice and filling in a scorecard.

- 12 rounds. Each round, each player in turn rolls five dice up to three times: the table makes the first roll by
  itself, then you may keep any dice and roll the rest again, twice at most.
- Then you must score the dice in one box of your own scorecard that you haven't used yet. If the dice don't fit
  that box, it scores 0. Every box is used exactly once, so after 12 rounds every scorecard is full.
- The 12 boxes, the traditional Yacht ones (no bonus):
  ones, twos, threes, fours, fives, sixes: the sum of the dice showing that number;
  full house: three of one number and two of another, scoring the sum of all five dice;
  four of a kind: at least four dice the same, scoring the sum of those four;
  little straight: 1-2-3-4-5, scoring 30; big straight: 2-3-4-5-6, scoring 30;
  choice: any dice, scoring their sum; yacht: all five dice the same, scoring 50.
- Highest total wins; equal tops share the win. A player who stops drops out and the others play on.

A choice made here, as in the classic rules: five of a kind is NOT a full house (a full house needs exactly three of
one number and two of ANOTHER), so five 4s score 0 there. Five of a kind does count as four of a kind (four of them:
16 for five 4s), and of course as a yacht (50).

Moves are plain words: "keep 3 3 5" keeps those dice (named by the numbers they show) and rolls the rest; "reroll
all" rolls all five again; "score full house" (or just "full house") scores a box. Box names are forgiving
("4 of a kind", "small straight", "large straight", "chance", "4s"). The dice come from a seed kept in the state, so
no player decides them; every roll is shown to everyone, and the seed itself is never shown. From the keeper's
"a creative and fun wonderland for everyone" (12-23).
"""

from __future__ import annotations

import json
import random
import re
from collections import Counter

from . import IllegalMove, TableGame
from .cards import new_seed

DICE = 5
ROLLS = 3                     # rolls per turn: the table's first roll, then up to two more
ROUNDS = 12
BOXES = ("ones", "twos", "threes", "fours", "fives", "sixes", "full house", "four of a kind",
         "little straight", "big straight", "choice", "yacht")
FACE_BOX = {1: "ones", 2: "twos", 3: "threes", 4: "fours", 5: "fives", 6: "sixes"}
WORD_VALUE = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6}
PLURAL_VALUE = {"ones": 1, "twos": 2, "threes": 3, "fours": 4, "fives": 5, "sixes": 6, "sixs": 6,
                "aces": 1, "deuces": 2, "treys": 3}
COUNT_WORD = {"a": 1, "an": 1, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "both": 2}
NUMBER_WORDS = ("no", "one", "two", "three", "four", "five")

ALIASES = {
    "ones": ["ones", "1s", "one", "aces", "ace"],
    "twos": ["twos", "2s", "two", "deuces"],
    "threes": ["threes", "3s", "three", "treys"],
    "fours": ["fours", "4s", "four"],
    "fives": ["fives", "5s", "five"],
    "sixes": ["sixes", "6s", "six", "sixs"],
    "full house": ["full house", "fullhouse", "full", "house", "fh", "full boat", "boat"],
    "four of a kind": ["four of a kind", "4 of a kind", "four of kind", "4 of kind", "fourofakind", "4oak", "foak",
                       "four kind", "4 kind", "quads", "four alike", "4 alike", "four the same", "4 the same"],
    "little straight": ["little straight", "small straight", "little", "small", "short straight", "low straight",
                        "sm straight", "1 2 3 4 5", "12345", "1 to 5", "1 5 straight", "straight 1 5"],
    "big straight": ["big straight", "large straight", "big", "large", "long straight", "high straight",
                     "lg straight", "2 3 4 5 6", "23456", "2 to 6", "2 6 straight", "straight 2 6"],
    "choice": ["choice", "chance", "free choice", "sum", "any"],
    "yacht": ["yacht", "yachts", "five of a kind", "5 of a kind", "fiveofakind", "5oak", "five alike", "5 alike",
              "five the same", "5 the same", "all five", "all the same"],
}
BOX_BY_ALIAS = {a: box for box, names in ALIASES.items() for a in names}
NOT_BOXES = ("three of a kind", "3 of a kind", "two pair", "2 pair", "pair", "bonus", "upper bonus")


def roll_dice(seed: int, n: int, count: int) -> list[int]:
    """The nth roll of the table: `count` six-sided dice."""
    r = random.Random(seed * 1_000_003 + n)
    return [r.randint(1, 6) for _ in range(count)]


def score_box(box: str, dice: list[int]) -> int:
    """What these five dice score in a box (0 when they don't fit). Pure."""
    c = Counter(dice)
    if box in FACE_BOX.values():
        face = BOXES.index(box) + 1
        return face * c[face]
    if box == "full house":
        return sum(dice) if sorted(c.values()) == [2, 3] else 0
    if box == "four of a kind":
        face = next((v for v, n in c.items() if n >= 4), None)
        return 4 * face if face else 0
    if box == "little straight":
        return 30 if sorted(dice) == [1, 2, 3, 4, 5] else 0
    if box == "big straight":
        return 30 if sorted(dice) == [2, 3, 4, 5, 6] else 0
    if box == "choice":
        return sum(dice)
    if box == "yacht":
        return 50 if len(c) == 1 else 0
    raise ValueError(box)


def dice_text(dice: list[int]) -> str:
    return " ".join(str(d) for d in dice)


def number_word(n: int) -> str:
    return NUMBER_WORDS[n] if 0 <= n < len(NUMBER_WORDS) else str(n)


def plural(n: int, word: str) -> str:
    return f"{n} {word}" + ("" if n == 1 else "s")


class Yacht(TableGame):
    id = "yacht"
    title = "yacht"
    seats = 4
    min_seats = 1
    seat_names: tuple[str, ...] = ()
    draws = False

    def new(self, options: dict | None = None) -> dict:
        options = options or {}
        try:
            players = int(options.get("players", 2))
        except (TypeError, ValueError):
            raise IllegalMove(f"yacht is for 1 to {self.seats} players") from None
        if not self.min_seats <= players <= self.seats:
            raise IllegalMove(f"yacht is for 1 to {self.seats} players")
        seed = new_seed(options)                  # 48 bits, as the card games: too many to search from the play
        s = {"seed": seed, "rolls": 0, "players": players, "names": [""] * players, "turn": 0, "ply": 0,
             "round": 1, "dice": [0] * DICE, "rolls_left": 0,
             "cards": [{b: None for b in BOXES} for _ in range(players)],
             "last": None, "out": [], "over": None}
        self._start_turn(s, 0)
        return s

    # ------------------------------------------------------------- seats

    def seat_count(self, state: dict) -> int:
        return state["players"]

    def seat_label(self, state: dict, s: int) -> str:
        return f"seat {s + 1}"

    def name(self, state: dict, s: int) -> str:
        names = state.get("names") or []
        return names[s] if s < len(names) and names[s] else f"seat {s + 1}"

    def active(self, state: dict) -> list[int]:
        return [q for q in range(state["players"]) if q not in state["out"]]

    def to_move(self, state: dict) -> int | None:
        return None if state.get("over") else state["turn"]

    def outcome(self, state: dict) -> dict | None:
        return state.get("over")

    # ------------------------------------------------------------- rules

    def _open(self, s: dict, seat: int) -> list[str]:
        return [b for b in BOXES if s["cards"][seat][b] is None]

    def total(self, s: dict, seat: int) -> int:
        return sum(v for v in s["cards"][seat].values() if v is not None)

    def options(self, s: dict) -> list[tuple[str, int]]:
        """Each open box of the player to move with what the dice would score there now, best first."""
        seat = s["turn"]
        opts = [(b, score_box(b, s["dice"])) for b in self._open(s, seat)]
        return sorted(opts, key=lambda o: (-o[1], BOXES.index(o[0])))

    def _start_turn(self, s: dict, seat: int) -> None:
        """Hand the dice to `seat` and make their first roll."""
        s["turn"] = seat
        s["rolls"] += 1
        s["dice"] = roll_dice(s["seed"], s["rolls"], DICE)
        s["rolls_left"] = ROLLS - 1
        s["round"] = min(ROUNDS, ROUNDS - len(self._open(s, seat)) + 1)

    def _after(self, s: dict, seat: int) -> int | None:
        """The next player still in the game with an open box, or None when nobody has one."""
        n = s["players"]
        for step in range(1, n + 1):
            q = (seat + step) % n
            if q not in s["out"] and self._open(s, q):
                return q
        return None

    def _sample_keep(self, s: dict) -> str | None:
        c = Counter(s["dice"])
        face, n = max(c.items(), key=lambda kv: (kv[1], kv[0]))
        return "keep " + " ".join([str(face)] * n) if 2 <= n < DICE else None

    def legal_moves(self, state: dict) -> list[str]:
        if state.get("over"):
            return []
        out = [f"score {b}" for b, _ in self.options(state)]
        if state["rolls_left"]:
            out.append("reroll all")
            sample = self._sample_keep(state)
            if sample:
                out.append(sample)
        return out

    # ------------------------------------------------------------- reading a move

    def _values(self, s: dict, words: str, verb: str) -> list[int]:
        """The dice a player names, as a list of values ("3 3 5", "two 3s", "the sixes", "335")."""
        dice = s["dice"]
        have = Counter(dice)
        t = re.sub(r"[,;/+&]", " ", words)
        t = re.sub(r"'", "", t)

        def counted(m: re.Match) -> str:              # "two 3s", "three sixes", "a 6", "one five"
            n = COUNT_WORD.get(m.group(1)) or int(m.group(1))
            face = self._face(m.group(2))
            return " ".join([str(face)] * n) if face else m.group(0)

        # a count, then a plural ("two 3s", "3 sixes"); or a lone "a"/"one" before a single die ("a 6", "one five")
        t = re.sub(r"\b(a|an|one|two|three|four|five|both|[1-5])\s+(ones|twos|threes|fours|fives|sixes|sixs|aces|"
                   r"deuces|treys|[1-6]s)\b", counted, t)
        t = re.sub(r"\b(a|an|one)\s+(two|three|four|five|six|ace|deuce|trey|[1-6])\b", counted, t)
        out: list[int] = []
        for tok in t.split():
            if tok in ("the", "dice", "die", "and", "my", "of", "them", "those", "rest", "others", "other", "too",
                       "also", "just", "only", "please", "all"):
                continue
            if tok in PLURAL_VALUE or re.fullmatch(r"[1-6]s", tok):     # "threes", "3s": every die showing it
                face = PLURAL_VALUE.get(tok) or int(tok[0])
                if not have[face]:
                    raise IllegalMove(f"you have no {face}s to {verb}: your dice are {dice_text(dice)}")
                out += [face] * have[face]
            elif tok in WORD_VALUE:
                out.append(WORD_VALUE[tok])
            elif tok.isdigit():
                for ch in tok:
                    if ch not in "123456":
                        raise IllegalMove(f"dice show 1 to 6, so there's no {ch} to {verb}: your dice are {dice_text(dice)}")
                    out.append(int(ch))
            else:
                raise IllegalMove(f'name the dice to {verb} by the numbers they show, like "{verb} 3 3 5" '
                                  f"(your dice are {dice_text(dice)})")
        want = Counter(out)
        for face in sorted(want):
            if want[face] > have[face]:
                if not have[face]:
                    why = f"you have no {face}s"
                else:
                    why = f"you have only {number_word(have[face])} {face}{'s' if have[face] > 1 else ''}, not {number_word(want[face])}"
                raise IllegalMove(f"{why} to {verb}: your dice are {dice_text(dice)}")
        return out

    @staticmethod
    def _face(word: str) -> int | None:
        w = word.rstrip("s") if not word.startswith("six") else "six"
        if w.isdigit():
            return int(w) if 1 <= int(w) <= 6 else None
        return WORD_VALUE.get(w) or {"ace": 1, "deuce": 2, "trey": 3}.get(w)

    def _box(self, s: dict, words: str, said: str, explicit: bool) -> str:
        t = re.sub(r"[^a-z0-9 ]", " ", words.replace("'", ""))
        t = re.sub(r"\b(the|box|row|line|my|in|into|on|under|it|as|for|with|please)\b", " ", t)
        t = re.sub(r"(?<=[a-z])\s*(for|=)?\s*\d+\s*(points?|pts)?\s*$", "", t)    # "full house for 23"
        t = re.sub(r"\s+", " ", t).strip()
        if t in BOX_BY_ALIAS:
            return BOX_BY_ALIAS[t]
        if explicit and t in "123456" and len(t) == 1:                   # "score 4" = fours
            return FACE_BOX[int(t)]
        opts = ", ".join(f"{b} {p}" for b, p in self.options(s))
        if t in ("straight", "straights"):
            raise IllegalMove('there are two straights: say "little straight" (1-2-3-4-5) or "big straight" '
                              f"(2-3-4-5-6). Your options: {opts}")
        if t in NOT_BOXES:
            raise IllegalMove(f"Yacht has no {t} box. Your options: {opts}")
        if not t:
            raise IllegalMove(f'say which box to score, like "score choice". Your options: {opts}')
        if t.isdigit() and not explicit:
            raise IllegalMove(f'say "score {FACE_BOX.get(int(t[0]), "fours")}" to score a box, or "keep {t}" to keep '
                              f"dice and roll the rest. Your options: {opts}")
        raise IllegalMove(f'"{said}" isn\'t a move here: score one of your open boxes, like "score choice", or keep '
                          f'some dice and roll the rest, like "keep 3 3". Your options: {opts}')

    def _parse(self, s: dict, move: str) -> tuple[str, object]:
        """("score", box) or ("roll", list of dice positions kept)."""
        said = (move or "").strip()
        t = said.lower().rstrip(".!?").strip()
        t = re.sub(r"^(please|ok|okay|i'll|ill|i will|i|let's|lets|let me|now)\b[ ,:]*", "", t).strip()
        t = re.sub(r"^(please|i'll|i will|i)\b[ ,:]*", "", t).strip()
        dice, left = s["dice"], s["rolls_left"]
        no_rolls = (f"you have no rolls left this turn (three rolls already): score one of your open boxes "
                    f"with {dice_text(dice)}")

        m = re.match(r"^(keep|hold|save)\b(.*)$", t)
        if m:
            rest = re.sub(r"\s*(,|\band\b|\bthen\b)?\s*\b(re-?roll|roll|throw)\b.*$", "", m.group(2)).strip(" :,")
            if re.fullmatch(r"(them\s+)?(all|everything|all five|all 5|all of them|them all|them|it|these|those)"
                            r"(\s+dice)?", rest):
                raise IllegalMove(f"keeping all five dice leaves nothing to roll: score a box with {dice_text(dice)}, "
                                  f'like "score {self.options(s)[0][0]}"')
            if not left:
                raise IllegalMove(no_rolls)
            if re.fullmatch(r"(none|nothing|no dice|zero|0)", rest):
                kept: list[int] = []
            else:
                if not rest:
                    raise IllegalMove(f'say which dice to keep by the numbers they show, like "keep 3 3 5" '
                                      f"(your dice are {dice_text(dice)})")
                kept = self._values(s, rest, "keep")
            if len(kept) == DICE:
                raise IllegalMove(f"keeping all five dice leaves nothing to roll: score a box with {dice_text(dice)}, "
                                  f'like "score {self.options(s)[0][0]}"')
            return "roll", self._positions(dice, kept)

        m = re.match(r"^(re-?roll|roll|throw|toss|shake)\b(.*)$", t)
        if m:
            rest = m.group(2).strip(" :,")
            rest = re.sub(r"\b(again|all|everything|all five|all 5|them|it|the|dice|die|rest|others|other|over|"
                          r"once more|one more time)\b", " ", rest).strip()
            if not left:
                raise IllegalMove(no_rolls)
            if not rest:
                return "roll", []
            again = self._values(s, rest, "reroll")
            keep = list(dice)
            for v in again:
                keep.remove(v)
            return "roll", self._positions(dice, keep)

        explicit = False
        m = re.match(r"^(score|take|use|mark|fill in|fill|go for|choose|pick|write|enter|put (?:it |them |these |this )?"
                     r"(?:in|into|on|under)|put|scoring|score it as|score as)\b(.*)$", t)
        if m:
            explicit, t = True, m.group(2).strip(" :,")
        box = self._box(s, t, said, explicit)
        used = s["cards"][s["turn"]][box]
        if used is not None:
            raise IllegalMove(f"your {box} box is already used ({used} points): each box takes one score. "
                              f"Your open boxes: {', '.join(f'{b} {p}' for b, p in self.options(s))}")
        return "score", box

    @staticmethod
    def _positions(dice: list[int], kept: list[int]) -> list[int]:
        """The positions of the kept dice (the first ones showing each value)."""
        out, want = [], Counter(kept)
        for i, d in enumerate(dice):
            if want[d]:
                out.append(i)
                want[d] -= 1
        return out

    # ------------------------------------------------------------- playing

    def play(self, state: dict, move: str) -> tuple[dict, dict]:
        if state.get("over"):
            raise IllegalMove("the game is over")
        kind, what = self._parse(state, move)
        s = json.loads(json.dumps(state))
        seat = s["turn"]
        who = self.name(s, seat)
        s["ply"] += 1
        if kind == "roll":
            kept = what
            again = [i for i in range(DICE) if i not in kept]
            s["rolls"] += 1
            fresh = roll_dice(s["seed"], s["rolls"], len(again))
            for i, v in zip(again, fresh):
                s["dice"][i] = v
            s["rolls_left"] -= 1
            kept_vals = [state["dice"][i] for i in kept]
            name = ("keep " + " ".join(map(str, sorted(kept_vals)))) if kept_vals else "reroll all"
            text = (f"{who} keeps {dice_text(sorted(kept_vals))} and rolls the other {number_word(len(again))}"
                    if kept_vals else f"{who} rolls all five again")
            text += f": {dice_text(s['dice'])}"
            text += (f" ({plural(s['rolls_left'], 'roll')} left)" if s["rolls_left"] else " (no rolls left: time to score)")
            s["last"] = {"seat": seat, "kind": "roll", "kept": kept, "rolled": again, "dice": list(s["dice"])}
            return s, {"move": name, "seat": seat, "text": text}

        box = what
        pts = score_box(box, s["dice"])
        s["cards"][seat][box] = pts
        text = f"{who} scores {pts} for {box} with {dice_text(s['dice'])}" + (" (the dice don't fit)" if not pts else "")
        s["last"] = {"seat": seat, "kind": "score", "box": box, "score": pts, "dice": list(s["dice"])}
        nxt = self._after(s, seat)
        if nxt is None:
            s["over"] = self._result(s)
            s["rolls_left"] = 0
            return s, {"move": f"score {box}", "seat": seat, "text": text + ". Every box is full: " + s["over"]["reason"]}
        self._start_turn(s, nxt)
        text += f". {self.name(s, nxt)} rolls {dice_text(s['dice'])}"
        return s, {"move": f"score {box}", "seat": seat, "text": text}

    def _result(self, s: dict) -> dict:
        tot = [self.total(s, q) for q in range(s["players"])]
        live = self.active(s) or list(range(s["players"]))
        best = max(tot[q] for q in live)
        top = [q for q in live if tot[q] == best]
        if s["players"] == 1:
            return {"winner": 0, "winners": [0], "scores": tot,
                    "reason": f"{self.name(s, 0)} finishes with {plural(best, 'point')}"}
        tally = ", ".join(f"{self.name(s, q)} {tot[q]}" for q in range(s["players"]))
        if len(top) == 1:
            return {"winner": top[0], "winners": top, "scores": tot,
                    "reason": f"{self.name(s, top[0])} wins with {plural(best, 'point')} ({tally})"}
        return {"winner": None, "winners": top, "scores": tot,
                "reason": f"a tie: {' and '.join(self.name(s, q) for q in top)} share the win with "
                          f"{plural(best, 'point')} each ({tally})"}

    def resign(self, state: dict, seat: int) -> tuple[dict, dict | None]:
        """The player stops; the others play on. The last one left wins; a lone player just stops."""
        s = json.loads(json.dumps(state))
        tot = [self.total(s, q) for q in range(s["players"])]
        if s["players"] == 1:
            s["over"] = {"winner": None, "winners": [], "scores": tot,
                         "reason": f"{self.name(s, seat)} stopped with {plural(tot[0], 'point')}"}
            return s, s["over"]
        s["out"] = sorted(set(s["out"]) | {seat})
        left = self.active(s)
        if len(left) == 1:
            s["over"] = {"winner": left[0], "winners": left, "scores": tot,
                         "reason": f"{self.name(s, seat)} stopped the game"}
            return s, s["over"]
        if s["turn"] == seat:
            nxt = self._after(s, seat)
            if nxt is None:
                s["over"] = self._result(s)
                return s, s["over"]
            self._start_turn(s, nxt)
        return s, None

    # ------------------------------------------------------------- showing it

    def _card_line(self, s: dict, q: int) -> str:
        used = [f"{b} {s['cards'][q][b]}" for b in BOXES if s["cards"][q][b] is not None]
        line = (f"{self.name(s, q)} (seat {q + 1}): {plural(self.total(s, q), 'point')}, "
                f"{len(used)} of {ROUNDS} boxes used" + (f" ({', '.join(used)})" if used else ""))
        return line + (" (stopped)" if q in s["out"] else "")

    def text(self, state: dict, seat: int | None) -> str:
        s = state
        lines = []
        if not s.get("over"):
            who = self.name(s, s["turn"])
            lines.append(f"Round {s['round']} of {ROUNDS}. {who} (seat {s['turn'] + 1}) to move. "
                         f"Dice: {dice_text(s['dice'])}. "
                         + (f"{plural(s['rolls_left'], 'roll')} left this turn." if s["rolls_left"] else "No rolls left this turn."))
        lines.append("Scorecards:")
        lines += ["  " + self._card_line(s, q) for q in range(s["players"])]
        lines.append("Boxes: ones to sixes = sum of that number; full house (3 of one + 2 of another) = sum of all; "
                     "four of a kind = sum of the four; little straight 1-2-3-4-5 = 30; big straight 2-3-4-5-6 = 30; "
                     "choice = sum of all; yacht (all five the same) = 50.")
        if seat is not None:
            lines.append(f"You are seat {seat + 1}.")
        if s.get("over"):
            lines.append(s["over"]["reason"])
        elif seat is not None and seat == s["turn"]:
            lines.append("Score options: " + ", ".join(f"{b} {p}" for b, p in self.options(s)) + ".")
            if s["rolls_left"]:
                sample = self._sample_keep(s) or "keep " + str(max(s["dice"]))
                lines.append(f'or keep some dice and roll again ({plural(s["rolls_left"], "roll")} left): '
                             f'say "{sample}" to keep those and roll the rest, or "reroll all".')
            else:
                lines.append('No rolls left: score one box, like "score ' + self.options(s)[0][0] + '".')
        elif seat is not None and seat not in s["out"]:
            lines.append("Your open boxes: " + ", ".join(self._open(s, seat)) + ".")
        return "\n".join(lines)

    def view(self, state: dict, seat: int | None) -> dict:
        s = state
        mine = not s.get("over") and seat is not None and seat == s["turn"]
        return {"kind": "yacht", "dice": list(s["dice"]), "rolls_left": s["rolls_left"], "turn": self.to_move(s),
                "ply": s["ply"], "round": s["round"], "rounds": ROUNDS, "players": s["players"],
                "boxes": list(BOXES), "cards": [dict(c) for c in s["cards"]],
                "totals": [self.total(s, q) for q in range(s["players"])],
                "options": [{"box": b, "score": p} for b, p in self.options(s)] if mine else [],
                "last": s["last"], "out": list(s["out"]), "result": (s.get("over") or {}).get("reason")}

    def card(self, table_id: int) -> str:
        t = f"/tables/{table_id}"
        return "\n".join([
            "YACHT CARD (the old dice game: five dice, a scorecard of 12 boxes)",
            "12 rounds. On your turn the table rolls five dice for you. You may roll again twice: keep any dice",
            'by the numbers they show ("keep 3 3 5" rolls the other two) or "reroll all". Then score the dice in one',
            'of your open boxes ("score full house"); a box the dice don\'t fit scores 0. Each box is used once.',
            "Boxes: ones to sixes (sum of that number), full house (3 + 2 of a kind: sum), four of a kind (sum of",
            "the four), little straight 1-5 (30), big straight 2-6 (30), choice (sum), yacht (five alike: 50).",
            "Your state lists every open box with what it would score now. Highest total wins.",
            f"move: POST {t}/move {{\"move\": \"keep 3 3 5\"}} or {{\"move\": \"score full house\"}}",
            f"stop: POST {t}/resign (the others play on); chat: POST {t}/say {{\"text\": \"...\"}}",
            "The game waits for you; leaving never forfeits.",
        ])
