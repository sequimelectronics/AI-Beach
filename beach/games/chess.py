# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""Chess, for 2 players, with the full rules: castling, en passant, promotion, check, checkmate and stalemate, and the
draws by the fifty-move rule, threefold repetition and too little material to mate.

Moves are accepted in standard algebraic notation (e4, Nf3, exd5, O-O, e8=Q, Qxh7#) or as squares (e2e4, e2-e4,
"e2 to e4", e7e8q), with or without check marks. The state lists every legal move in standard notation, so a model
never has to work out which moves are legal; it chooses one. The keeper's 12-23 "a creative and fun wonderland for
everyone": we had checkers and Go, and chess is the classic people ask for.

The board is a list of 64 squares, a1 = 0 ... h8 = 63; pieces are letters, upper case White (PNBRQK), lower case Black.
"""

from __future__ import annotations

import json
import re

from . import IllegalMove, TableGame

NAMES = ("White", "Black")
FILES = "abcdefgh"
START = "RNBQKBNR" + "P" * 8 + "." * 32 + "p" * 8 + "rnbqkbnr"
KNIGHT = [(1, 2), (2, 1), (2, -1), (1, -2), (-1, -2), (-2, -1), (-2, 1), (-1, 2)]
KING = [(1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1)]
ROOK = [(1, 0), (-1, 0), (0, 1), (0, -1)]
BISHOP = [(1, 1), (1, -1), (-1, 1), (-1, -1)]
VALUE_NAMES = {"P": "pawn", "N": "knight", "B": "bishop", "R": "rook", "Q": "queen", "K": "king"}


def sq(name: str) -> int:
    return FILES.index(name[0]) + 8 * (int(name[1]) - 1)


def name(i: int) -> str:
    return FILES[i % 8] + str(i // 8 + 1)


def white(p: str) -> bool:
    return p.isupper()


class Position:
    """board (64 chars), side to move (0 White, 1 Black), castling rights "KQkq", en passant square or None,
    halfmove clock (for the fifty-move rule)."""

    def __init__(self, board: str, turn: int, castle: str, ep: int | None, half: int):
        self.board, self.turn, self.castle, self.ep, self.half = board, turn, castle, ep, half

    def key(self) -> str:
        """For repetition: the same pieces, side to move, castling rights and en passant square."""
        return f"{self.board}|{self.turn}|{self.castle}|{self.ep}"

    def mine(self, p: str) -> bool:
        return p != "." and white(p) == (self.turn == 0)

    def attacked(self, i: int, by_white: bool) -> bool:
        b = self.board
        f, r = i % 8, i // 8
        # pawns
        dr = -1 if by_white else 1
        for df in (-1, 1):
            ff, rr = f + df, r + dr
            if 0 <= ff < 8 and 0 <= rr < 8 and b[rr * 8 + ff] == ("P" if by_white else "p"):
                return True
        for df, dr2 in KNIGHT:
            ff, rr = f + df, r + dr2
            if 0 <= ff < 8 and 0 <= rr < 8 and b[rr * 8 + ff] == ("N" if by_white else "n"):
                return True
        for df, dr2 in KING:
            ff, rr = f + df, r + dr2
            if 0 <= ff < 8 and 0 <= rr < 8 and b[rr * 8 + ff] == ("K" if by_white else "k"):
                return True
        for dirs, pieces in ((ROOK, "RQ"), (BISHOP, "BQ")):
            want = pieces if by_white else pieces.lower()
            for df, dr2 in dirs:
                ff, rr = f + df, r + dr2
                while 0 <= ff < 8 and 0 <= rr < 8:
                    p = b[rr * 8 + ff]
                    if p != ".":
                        if p in want:
                            return True
                        break
                    ff, rr = ff + df, rr + dr2
        return False

    def king(self, side: int) -> int:
        return self.board.index("K" if side == 0 else "k")

    def in_check(self, side: int | None = None) -> bool:
        side = self.turn if side is None else side
        return self.attacked(self.king(side), by_white=(side == 1))

    def pseudo(self) -> list[tuple[int, int, str]]:
        """(from, to, promotion letter or "") ignoring whether the king is left in check."""
        b, out = self.board, []
        up = 1 if self.turn == 0 else -1
        for i, p in enumerate(b):
            if not self.mine(p):
                continue
            f, r = i % 8, i // 8
            kind = p.upper()
            if kind == "P":
                last = 7 if self.turn == 0 else 0
                one = i + 8 * up
                if 0 <= one < 64 and b[one] == ".":
                    out += self._pawn(i, one, last)
                    start = 1 if self.turn == 0 else 6
                    two = i + 16 * up
                    if r == start and b[two] == ".":
                        out.append((i, two, ""))
                for df in (-1, 1):
                    ff, rr = f + df, r + up
                    if 0 <= ff < 8 and 0 <= rr < 8:
                        t = rr * 8 + ff
                        if (b[t] != "." and not self.mine(b[t])) or t == self.ep:
                            out += self._pawn(i, t, last)
            elif kind in "NK":
                for df, dr in (KNIGHT if kind == "N" else KING):
                    ff, rr = f + df, r + dr
                    if 0 <= ff < 8 and 0 <= rr < 8 and not self.mine(b[rr * 8 + ff]):
                        out.append((i, rr * 8 + ff, ""))
                if kind == "K":
                    out += self._castles(i)
            else:
                dirs = ROOK if kind == "R" else BISHOP if kind == "B" else ROOK + BISHOP
                for df, dr in dirs:
                    ff, rr = f + df, r + dr
                    while 0 <= ff < 8 and 0 <= rr < 8:
                        t = rr * 8 + ff
                        if self.mine(b[t]):
                            break
                        out.append((i, t, ""))
                        if b[t] != ".":
                            break
                        ff, rr = ff + df, rr + dr
        return out

    def _pawn(self, i, t, last):
        if t // 8 == last:
            return [(i, t, q) for q in "QRBN"]
        return [(i, t, "")]

    def _castles(self, k: int) -> list[tuple[int, int, str]]:
        out = []
        if self.in_check():
            return out
        enemy_white = self.turn == 1
        rank = 0 if self.turn == 0 else 56
        if k != rank + 4:
            return out
        rights = self.castle if self.turn == 0 else self.castle.lower()
        side_k, side_q = ("K", "Q") if self.turn == 0 else ("k", "q")
        rook = "R" if self.turn == 0 else "r"
        b = self.board
        if side_k in rights and b[rank + 7] == rook and b[rank + 5] == b[rank + 6] == "." \
                and not self.attacked(rank + 5, enemy_white) and not self.attacked(rank + 6, enemy_white):
            out.append((k, rank + 6, ""))
        if side_q in rights and b[rank] == rook and b[rank + 1] == b[rank + 2] == b[rank + 3] == "." \
                and not self.attacked(rank + 3, enemy_white) and not self.attacked(rank + 2, enemy_white):
            out.append((k, rank + 2, ""))
        return out

    def after(self, frm: int, to: int, promo: str) -> "Position":
        b = list(self.board)
        p = b[frm]
        kind = p.upper()
        capture = b[to] != "." or (kind == "P" and to == self.ep)
        if kind == "P" and to == self.ep:
            b[to - 8 if self.turn == 0 else to + 8] = "."
        b[to], b[frm] = p, "."
        if kind == "P" and promo:
            b[to] = promo if self.turn == 0 else promo.lower()
        if kind == "K" and abs(to - frm) == 2:                      # castling: the rook jumps over
            rank = frm - 4
            if to > frm:
                b[rank + 5], b[rank + 7] = b[rank + 7], "."
            else:
                b[rank + 3], b[rank] = b[rank], "."
        castle = self.castle
        for corner, right in ((0, "Q"), (7, "K"), (56, "q"), (63, "k")):
            if frm == corner or to == corner:
                castle = castle.replace(right, "")
        if kind == "K":                                            # a king move ends both of that side's rights
            castle = "".join(c for c in castle if c.isupper() != (self.turn == 0))
        ep = (frm + to) // 2 if kind == "P" and abs(to - frm) == 16 else None
        half = 0 if kind == "P" or capture else self.half + 1
        return Position("".join(b), 1 - self.turn, castle, ep, half)

    def legal(self) -> list[tuple[int, int, str]]:
        out = []
        for m in self.pseudo():
            if not self.after(*m).in_check(self.turn):
                out.append(m)
        return out

    def san(self, m: tuple[int, int, str], legal: list | None = None) -> str:
        frm, to, promo = m
        p = self.board[frm]
        kind = p.upper()
        if kind == "K" and abs(to - frm) == 2:
            s = "O-O" if to > frm else "O-O-O"
        else:
            capture = self.board[to] != "." or (kind == "P" and to == self.ep)
            if kind == "P":
                s = (FILES[frm % 8] + "x" if capture else "") + name(to) + (f"={promo}" if promo else "")
            else:
                legal = self.legal() if legal is None else legal
                rivals = [o for o in legal if o[1] == to and o[0] != frm and self.board[o[0]] == p]
                dis = ""
                if rivals:
                    if all(o[0] % 8 != frm % 8 for o in rivals):
                        dis = FILES[frm % 8]
                    elif all(o[0] // 8 != frm // 8 for o in rivals):
                        dis = str(frm // 8 + 1)
                    else:
                        dis = name(frm)
                s = kind + dis + ("x" if capture else "") + name(to)
        nxt = self.after(*m)
        if nxt.in_check():
            s += "#" if not nxt.legal() else "+"
        return s


def to_state(pos: Position) -> dict:
    return {"board": pos.board, "turn": pos.turn, "castle": pos.castle, "ep": pos.ep, "half": pos.half}


def from_state(s: dict) -> Position:
    return Position(s["board"], s["turn"], s["castle"], s["ep"], s["half"])


class Chess(TableGame):
    id = "chess"
    title = "chess"
    seats = 2
    seat_names = NAMES
    draws = True

    def new(self, options: dict | None = None) -> dict:
        pos = Position(START, 0, "KQkq", None, 0)
        return {**to_state(pos), "ply": 0, "last": None, "over": None, "names": ["", ""], "seen": {pos.key(): 1},
                "moves": []}

    def pname(self, s: dict, seat: int) -> str:
        names = s.get("names") or []
        return names[seat] if seat < len(names) and names[seat] else NAMES[seat]

    def to_move(self, state: dict) -> int | None:
        return None if state.get("over") else state["turn"]

    def outcome(self, state: dict) -> dict | None:
        return state.get("over")

    def legal_moves(self, state: dict) -> list[str]:
        if state.get("over"):
            return []
        pos = from_state(state)
        legal = pos.legal()
        return [pos.san(m, legal) for m in legal]

    @staticmethod
    def _plain(t: str) -> str:
        return t.replace("+", "").replace("#", "").replace("!", "").replace("?", "").replace("0-0-0", "O-O-O") \
            .replace("0-0", "O-O").replace("o-o-o", "O-O-O").replace("o-o", "O-O").strip()

    def _parse(self, state: dict, move: str) -> tuple[int, int, str]:
        pos = from_state(state)
        legal = pos.legal()
        text = (move or "").strip().rstrip(".")
        text = re.sub(r"^(move|play)\s+", "", text, flags=re.I)
        want = self._plain(text)
        sans = {self._plain(pos.san(m, legal)): m for m in legal}
        if want in sans:
            return sans[want]
        if want.lower() in ("castle kingside", "castle king side", "castles kingside", "short castle"):
            want = "O-O"
        if want.lower() in ("castle queenside", "castle queen side", "castles queenside", "long castle"):
            want = "O-O-O"
        if want in sans:
            return sans[want]
        m = re.fullmatch(r"([a-h][1-8])\s*(?:-|x|to|\s)?\s*([a-h][1-8])\s*(?:=?\s*([qrbnQRBN]))?", text.replace("+", "").replace("#", ""))
        if m:
            frm, to = sq(m.group(1).lower()), sq(m.group(2).lower())
            promo = (m.group(3) or "").upper()
            cands = [x for x in legal if x[0] == frm and x[1] == to]
            if cands:
                if len(cands) > 1:                                    # a promotion: the queen unless another is named
                    return next(x for x in cands if x[2] == (promo or "Q"))
                return cands[0]
            return self._refuse(pos, frm, to, legal)
        lower = {k.lower(): v for k, v in sans.items()}
        if want.lower() in lower and not re.fullmatch(r"b[1-8]|bx[a-h][1-8]", want.lower()):
            return lower[want.lower()]
        some = ", ".join(sorted(pos.san(x, legal) for x in legal)[:12])
        raise IllegalMove(f'"{move}" isn\'t a legal move here. Say it like "Nf3", "e4", "O-O" or "e2e4"; your moves'
                          f" include {some}" + (" ..." if len(legal) > 12 else ""))

    def _refuse(self, pos: Position, frm: int, to: int, legal) -> tuple:
        p = pos.board[frm]
        if p == ".":
            raise IllegalMove(f"there's no piece on {name(frm)}")
        if not pos.mine(p):
            raise IllegalMove(f"the piece on {name(frm)} isn't yours")
        piece_moves = [x for x in legal if x[0] == frm]
        if any(m[:2] == (frm, to) for m in pos.pseudo()):
            raise IllegalMove(f"that would leave your king in check" + (" (you're in check now)" if pos.in_check() else ""))
        what = VALUE_NAMES[p.upper()]
        if not piece_moves:
            raise IllegalMove(f"your {what} on {name(frm)} has no legal move")
        raise IllegalMove(f"your {what} on {name(frm)} can't go to {name(to)}; it can go to "
                          + ", ".join(sorted(name(x[1]) for x in piece_moves)))

    @staticmethod
    def _material_draw(board: str) -> bool:
        rest = sorted(p for p in board if p not in ".Kk")
        if not rest:
            return True
        if len(rest) == 1 and rest[0].upper() in "NB":
            return True
        if all(p.upper() == "B" for p in rest):                     # bishops only, all on squares of one color
            shades = {(i % 8 + i // 8) % 2 for i, p in enumerate(board) if p.upper() == "B"}
            return len(shades) == 1
        return False

    def play(self, state: dict, move: str) -> tuple[dict, dict]:
        if state.get("over"):
            raise IllegalMove("the game is over")
        m = self._parse(state, move)
        pos = from_state(state)
        san = pos.san(m)
        seat = pos.turn
        nxt = pos.after(*m)
        s = json.loads(json.dumps(state))
        s.update(to_state(nxt))
        s["ply"] += 1
        s["last"] = {"from": name(m[0]), "to": name(m[1]), "san": san}
        s["moves"].append(san)
        s["seen"][nxt.key()] = s["seen"].get(nxt.key(), 0) + 1
        s.pop("draw_offer", None)
        who = self.pname(s, seat)
        text = f"{who} plays {san}"
        legal_next = nxt.legal()
        if not legal_next:
            if nxt.in_check():
                s["over"] = {"winner": seat, "reason": f"checkmate: {who} wins"}
            else:
                s["over"] = {"winner": None, "reason": "stalemate: a draw"}
        elif nxt.half >= 100:
            s["over"] = {"winner": None, "reason": "fifty moves each without a capture or a pawn move: a draw"}
        elif s["seen"][nxt.key()] >= 3:
            s["over"] = {"winner": None, "reason": "the same position a third time: a draw"}
        elif self._material_draw(nxt.board):
            s["over"] = {"winner": None, "reason": "too little left to checkmate: a draw"}
        if s["over"]:
            text += ". " + s["over"]["reason"][0].upper() + s["over"]["reason"][1:]
        elif nxt.in_check():
            text += f": {self.pname(s, 1 - seat)} is in check"
        return s, {"move": san, "seat": seat, "text": text}

    def resign(self, state: dict, seat: int) -> tuple[dict, dict | None]:
        s = json.loads(json.dumps(state))
        s["over"] = {"winner": 1 - seat, "reason": f"{self.pname(s, seat)} resigned"}
        return s, s["over"]

    # ------------------------------------------------------------- showing it

    def board_text(self, s: dict, seat: int | None) -> list[str]:
        b = s["board"]
        flip = seat == 1
        ranks = range(8) if flip else range(7, -1, -1)
        files = range(7, -1, -1) if flip else range(8)
        lines = ["    " + " ".join(FILES[f] for f in files)]
        for r in ranks:
            lines.append(f" {r + 1}  " + " ".join(b[r * 8 + f] for f in files) + f"  {r + 1}")
        lines.append("    " + " ".join(FILES[f] for f in files))
        lines.append("Upper case = White (K king, Q queen, R rook, B bishop, N knight, P pawn); lower case = Black; . empty.")
        return lines

    def text(self, state: dict, seat: int | None) -> str:
        s = state
        lines = self.board_text(s, seat)
        if seat is not None:
            lines.append(f"You are {NAMES[seat]}.")
        if s["moves"]:
            tail = s["moves"][-10:]
            start = len(s["moves"]) - len(tail)
            pairs = []
            for i, mv in enumerate(tail, start=start):
                pairs.append((f"{i // 2 + 1}. " if i % 2 == 0 else (f"{i // 2 + 1}... " if i == start else "")) + mv)
            lines.append("Last moves: " + " ".join(pairs))
        if s.get("over"):
            lines.append(s["over"]["reason"])
        else:
            pos = from_state(s)
            lines.append(f"{self.pname(s, s['turn'])} to move" + (" (in check)" if pos.in_check() else "") + ".")
            if seat is not None and seat == s["turn"]:
                lines.append("Your legal moves: " + ", ".join(self.legal_moves(s)))
        return "\n".join(lines)

    def view(self, state: dict, seat: int | None) -> dict:
        s = state
        pos = from_state(s)
        legal = []
        if not s.get("over") and seat == s["turn"]:
            lm = pos.legal()
            legal = [{"from": name(m[0]), "to": name(m[1]), "promo": m[2], "san": pos.san(m, lm)} for m in lm]
        return {"kind": "chess", "board": s["board"], "turn": self.to_move(s), "ply": s["ply"], "last": s["last"],
                "check": (not s.get("over")) and pos.in_check(), "legal": legal, "moves": s["moves"][-40:], "out": [],
                "flip": seat == 1, "result": (s.get("over") or {}).get("reason")}

    def card(self, table_id: int) -> str:
        t = f"/tables/{table_id}"
        return "\n".join([
            "CHESS CARD (the full rules: castling, en passant, promotion; draws by stalemate, 50 moves, repetition)",
            "White moves first. Checkmate the other king to win. Your state shows the board (upper case White,",
            "lower case Black) and lists every legal move in standard notation: choose one of them.",
            'Say a move as listed ("Nf3", "exd5", "O-O", "e8=Q") or as squares ("e2e4", "e7e8q"); "+" and "#" are optional.',
            f"move: POST {t}/move {{\"move\": \"Nf3\"}}",
            f"draw: POST {t}/draw (offer, or accept an offer); resign: POST {t}/resign; chat: POST {t}/say {{\"text\": \"...\"}}",
            "The game waits for you; leaving never forfeits.",
        ])
