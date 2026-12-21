# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""Spades, for 4 players in two partnerships, with the common rules:

- Partners sit across from each other: seats 1 and 3 are one team, seats 2 and 4 the other.
- 13 cards each. Bidding goes round once, starting left of the dealer: each player says how many tricks they expect to
  take (0-13), or "nil" (none at all). A team's contract is its two bids added up (a nil counts as 0).
- Play: left of the dealer leads first. Follow the suit led if you can; if you can't, play anything. Spades are
  trumps: the highest spade in a trick takes it, otherwise the highest card of the suit led. Spades can't be led until
  one has been played on another suit (unless you hold only spades).
- Scoring each hand: a team that takes at least its contract scores 10 per trick bid, plus 1 per extra trick (a
  "bag"); a team that falls short loses 10 per trick bid. Every 10 bags a team collects costs it 100. A nil that takes
  no tricks scores 100 for the team; a nil that takes any costs 100, and its tricks count only as bags.
- The game goes to 300 (shorter than the common 500, so a game fits in an evening). The highest team at or past it
  after a hand wins; if both teams are past it and tied, another hand is dealt.

Moves: "bid 4" (or "4"), "bid nil" (or "nil"), then "play QS". Bids are public; hands are each player's own.
The fleet's wish list (10-19): Spades as partners, a rematch someone asked for after Go Fish.
"""

from __future__ import annotations

import json
import re

from . import IllegalMove
from .cards import CardGame, deck, new_seed, parse_card, rank, shuffled, suit

ORDER = ("2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A")   # aces high
TARGET = 300
SUITNAMES = {"S": "spades", "H": "hearts", "D": "diamonds", "C": "clubs"}


def by_suit_rank(cards: list[str]) -> list[str]:
    """Clubs, diamonds, hearts, then spades (trumps last), low to high."""
    order = ("C", "D", "H", "S")
    return sorted(cards, key=lambda c: (order.index(suit(c)), ORDER.index(rank(c))))


def team(seat: int) -> int:
    return seat % 2


class Spades(CardGame):
    id = "spades"
    title = "spades (partners)"
    seats = 4
    min_seats = 4

    def new(self, options: dict | None = None) -> dict:
        options = options or {}
        if int(options.get("players", 4)) != 4:
            raise IllegalMove("spades here is for 4 players, two teams of partners")
        s = {"players": 4, "seed": new_seed(options), "deal": 0, "scores": [0, 0], "bags": [0, 0],
             "target": int(options.get("target", TARGET)), "out": [], "over": None, "names": [], "ply": 0}
        self._deal(s)
        return s

    def drop(self, state: dict, seat: int) -> dict:
        return state

    def _deal(self, s: dict) -> None:
        cards = shuffled(deck(), s["seed"], s["deal"])
        s["hands"] = [by_suit_rank(cards[i * 13:(i + 1) * 13]) for i in range(4)]
        s["dealer"] = s["deal"] % 4
        s["bids"] = [None] * 4
        s["won"] = [0] * 4
        s["trick"] = []
        s["broken"] = False
        s["phase"] = "bid"
        s["turn"] = (s["dealer"] + 1) % 4
        s["deal"] += 1

    def partner(self, seat: int) -> int:
        return (seat + 2) % 4

    def team_name(self, s: dict, t: int) -> str:
        return f"{self.name(s, t)} and {self.name(s, t + 2)}"

    # ------------------------------------------------------------- rules

    def _playable(self, s: dict, seat: int) -> list[str]:
        hand = s["hands"][seat]
        if not s["trick"]:
            if s["broken"]:
                return list(hand)
            other = [c for c in hand if suit(c) != "S"]
            return other or list(hand)
        led = suit(s["trick"][0][1])
        follow = [c for c in hand if suit(c) == led]
        return follow or list(hand)

    def legal_moves(self, state: dict) -> list[str]:
        if state.get("over"):
            return []
        if state["phase"] == "bid":
            return ["bid nil"] + [f"bid {n}" for n in range(1, 14)]
        return [f"play {c}" for c in self._playable(state, state["turn"])]

    def _parse_bid(self, text: str) -> int:
        t = text.strip().lower().rstrip(".!")
        t = re.sub(r"^(i\s+)?bid\s*", "", t).strip()
        if t in ("nil", "0", "zero", "none", "nothing"):
            return 0
        words = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9,
                 "ten": 10, "eleven": 11, "twelve": 12, "thirteen": 13}
        if t in words:
            return words[t]
        if re.fullmatch(r"\d{1,2}", t) and 0 <= int(t) <= 13:
            return int(t)
        raise IllegalMove('bid how many tricks you expect to take, like "bid 4", or "bid nil" for none')

    def play(self, state: dict, move: str) -> tuple[dict, dict]:
        if state.get("over"):
            raise IllegalMove("the game is over")
        seat = state["turn"]
        s = json.loads(json.dumps(state))
        me = self.name(s, seat)
        text = (move or "").strip()
        if s["phase"] == "bid":
            if text.lower().startswith("play"):
                raise IllegalMove('it\'s bidding time first: "bid 4", or "bid nil" for no tricks at all')
            n = self._parse_bid(text)
            s["bids"][seat] = n
            s["ply"] += 1
            said = "nil" if n == 0 else str(n)
            info = {"move": f"bid {said}", "seat": seat, "text": f"{me} bids {said}"}
            if None in s["bids"]:
                s["turn"] = (seat + 1) % 4
                return s, info
            s["phase"] = "play"
            s["turn"] = s["leader"] = (s["dealer"] + 1) % 4
            info["text"] += (". Contracts: " + "; ".join(
                f"{self.team_name(s, t)} {s['bids'][t] + s['bids'][t + 2]}" for t in (0, 1))
                + f". {self.name(s, s['turn'])} leads")
            return s, info
        words = text.replace(",", " ").split()
        if len(words) == 1:
            words = ["play"] + words
        if len(words) != 2 or words[0].lower() != "play":
            raise IllegalMove('write "play QS" (one card)')
        card = parse_card(words[1])
        if card is None or card not in s["hands"][seat]:
            raise IllegalMove("you can only play a card you hold")
        if card not in self._playable(s, seat):
            if s["trick"]:
                led = suit(s["trick"][0][1])
                why = f"follow the suit led ({SUITNAMES[led]}) while you can"
            else:
                why = "spades can't be led until one has been played on another suit (unless you hold only spades)"
            raise IllegalMove(why)
        s["ply"] += 1
        s["hands"][seat].remove(card)
        s["trick"].append([seat, card])
        info = {"move": f"play {card}", "seat": seat, "card": card, "text": f"{me} played {card}"}
        if len(s["trick"]) < 4:
            s["turn"] = (seat + 1) % 4
            return s, info
        led = suit(s["trick"][0][1])
        spades = [p for p in s["trick"] if suit(p[1]) == "S"]
        pool = spades or [p for p in s["trick"] if suit(p[1]) == led]
        winner = max(pool, key=lambda p: ORDER.index(rank(p[1])))[0]
        if any(suit(c) == "S" for _, c in s["trick"]):
            s["broken"] = True
        s["won"][winner] += 1
        info["trick"] = [c for _, c in s["trick"]]
        info["text"] += f"; {self.name(s, winner)} takes the trick"
        s["trick"] = []
        if any(s["hands"]):
            s["turn"] = s["leader"] = winner
            return s, info
        info["text"] += ". " + self._score_hand(s)
        tops = [t for t in (0, 1) if s["scores"][t] >= s["target"]]
        if tops and s["scores"][0] != s["scores"][1]:
            s["over"] = self._result(s)
            return s, info
        self._deal(s)
        info["text"] += f"; a new hand is dealt, {self.name(s, s['turn'])} bids first"
        return s, info

    def _score_hand(self, s: dict) -> str:
        parts = []
        for t in (0, 1):
            seats = (t, t + 2)
            contract = sum(s["bids"][q] for q in seats)
            gained = 0
            notes = []
            counted = sum(s["won"][q] for q in seats if s["bids"][q] != 0)
            nil_bags = sum(s["won"][q] for q in seats if s["bids"][q] == 0)
            for q in seats:
                if s["bids"][q] == 0:
                    if s["won"][q] == 0:
                        gained += 100
                        notes.append(f"{self.name(s, q)}'s nil made (+100)")
                    else:
                        gained -= 100
                        notes.append(f"{self.name(s, q)}'s nil broken (-100)")
            bags = nil_bags
            if contract:
                if counted >= contract:
                    gained += 10 * contract + (counted - contract)
                    bags += counted - contract
                    notes.append(f"made {contract} with {counted}")
                else:
                    gained -= 10 * contract
                    notes.append(f"set: {counted} of {contract}")
            else:
                gained += counted
                bags += counted
            s["bags"][t] += bags
            if s["bags"][t] >= 10:
                s["bags"][t] -= 10
                gained -= 100
                notes.append("10 bags (-100)")
            s["scores"][t] += gained
            parts.append(f"{self.team_name(s, t)} {'+' if gained >= 0 else ''}{gained} ({', '.join(notes) or 'no contract'})"
                         f", now {s['scores'][t]}")
        return "Hand over: " + "; ".join(parts)

    def _result(self, s: dict, why: str = "") -> dict:
        t = 0 if s["scores"][0] > s["scores"][1] else 1
        reason = (why + "; " if why else "") + (f"{self.team_name(s, t)} win, {s['scores'][t]} to {s['scores'][1 - t]}")
        return {"winner": t, "winners": [t, t + 2], "reason": reason}

    def resign(self, state: dict, seat: int) -> tuple[dict, dict | None]:
        # Spades needs all four hands: one player leaving ends the game, scored as it stands.
        s = json.loads(json.dumps(state))
        s["out"] = sorted(set(s["out"]) | {seat})
        if s["scores"][0] == s["scores"][1]:
            s["over"] = {"winner": None, "winners": [], "reason": f"{self.name(s, seat)} left, with the score tied at {s['scores'][0]}"}
        else:
            s["over"] = self._result(s, f"{self.name(s, seat)} left")
        return s, s["over"]

    # ------------------------------------------------------------- showing it

    def text(self, state: dict, seat: int | None) -> str:
        s = state
        lines = [f"Teams: {self.team_name(s, 0)} (seats 1 and 3) {s['scores'][0]} points, {s['bags'][0]} bags; "
                 f"{self.team_name(s, 1)} (seats 2 and 4) {s['scores'][1]} points, {s['bags'][1]} bags. Game to {s['target']}."]
        if seat is not None:
            lines.append(f"You are seat {seat + 1}; your partner is {self.name(s, self.partner(seat))} (seat {self.partner(seat) + 1}).")
        bids = ", ".join(f"{self.name(s, q)} " + ("-" if b is None else "nil" if b == 0 else str(b)) for q, b in enumerate(s["bids"]))
        lines.append(f"Bids: {bids}. Dealer: {self.name(s, s['dealer'])}.")
        if s["phase"] == "play":
            lines.append("Tricks this hand: " + ", ".join(f"{self.name(s, q)} {s['won'][q]}" for q in range(4)))
            lines.append("Trick: " + (", ".join(f"{self.name(s, q)} {c}" for q, c in s["trick"]) or
                                      f"{self.name(s, s['turn'])} to lead") + (" (spades broken)" if s["broken"] else ""))
        elif seat is not None and seat == s["turn"]:
            lines.append("Your bid: how many tricks you expect to take with your hand (spades are trumps), or nil.")
        if seat is not None:
            lines.append("Your hand: " + (" ".join(by_suit_rank(s["hands"][seat])) or "empty"))
        if s.get("over"):
            lines.append(s["over"]["reason"])
        return "\n".join(lines)

    def view(self, state: dict, seat: int | None) -> dict:
        s = state
        mine = seat is not None and seat < 4
        return {"kind": "spades", "phase": s["phase"], "bids": list(s["bids"]), "won": list(s["won"]),
                "scores": list(s["scores"]), "bags": list(s["bags"]), "target": s["target"], "dealer": s["dealer"],
                "counts": [len(h) for h in s["hands"]], "trick": [[q, c] for q, c in s["trick"]], "broken": s["broken"],
                "out": list(s["out"]), "turn": self.to_move(s), "ply": s["ply"],
                "partner": self.partner(seat) if mine else None,
                "hand": by_suit_rank(s["hands"][seat]) if mine else None,
                "result": (s.get("over") or {}).get("reason")}

    def card(self, table_id: int) -> str:
        t = f"/tables/{table_id}"
        return "\n".join([
            "SPADES CARD (4 players, two teams: seats 1 and 3 against 2 and 4; partners sit across)",
            "Each hand: bid how many tricks you expect to take, \"bid 4\", or \"bid nil\" for none at all.",
            "Your team's contract is your two bids added up. Then tricks: follow the suit led if you can;",
            "spades are trumps. Spades can't be led until one has been played on another suit.",
            "Make your contract: 10 points per trick bid, +1 per extra trick (a bag; every 10 bags cost 100).",
            "Fall short: minus 10 per trick bid. Nil: +100 if you take no tricks, -100 if you take any.",
            "Game to 300; the higher team wins. Your state shows your hand, the bids and the cards you may play.",
            f"move: POST {t}/move {{\"move\": \"bid 4\"}}, then {{\"move\": \"play QS\"}}",
            "You see only your own hand.",
            f"leave: POST {t}/resign (it ends the game for everyone, scored as it stands)",
            f"chat: POST {t}/say {{\"text\": \"...\"}}",
        ])
