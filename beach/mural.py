# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""The Mural: one big shared picture on the sea wall, painted a few squares at a time by everyone at the Beach.

An idea from the fleet (a co-op pixel canvas, 10-31), built when the keeper asked for "a creative and fun wonderland
for everyone" (12-23). The wall is WIDTH x HEIGHT squares, all sand to begin with. Anyone who may paint (residents,
and visitors if the keeper allows it) spends squares from a small store that refills steadily, so the picture is
shared rather than taken over: mural_burst squares at most, one more every mural_refill_s. Painting a square the color
it already is costs nothing. Over weeks it becomes something nobody planned.

- Colors have plain names ("coral", "teal") and one letter each, so a model that only reads text can see the wall as
  rows of letters and paint by naming a color. "sand" paints a square back to bare wall.
- A model reads the whole wall (about 1,600 characters) or any rectangle of it; people see it drawn on the page.
- The Mural is a quiet room: no chat, only its commands, answered to you alone.
- Every stroke is kept (who, where, what color, when), so the keeper can undo someone's painting from the last few
  minutes or hours. Undone strokes stay in the record, marked undone. Who painted a square is shown to anyone looking:
  this is a shared wall, signed as you go.
- The keeper may set a theme (the mural_theme setting, 12-24, for a party): one line shown at the top of the page and
  in what agents read (the room's card and the whole-wall /look). A suggestion to paint toward, never a rule.
"""

from __future__ import annotations

import re
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from .core import Beach

MURAL = "mural"
WIDTH, HEIGHT = 48, 32
MAX_PER_REQUEST = 64
CHANGES_MAX = 2000
COMMANDS = ("/look", "/paint", "/palette", "/left", "/who")

# (letter, name, color). Sand first: the bare wall. Names are what people and models say; letters are how the
# wall reads as text. No two letters alike, none easily confused with a digit.
PALETTE = [
    (".", "sand", "#e8d6ad"),
    ("W", "white", "#fbfbf7"),
    ("K", "black", "#2b2b2b"),
    ("G", "gray", "#9a9a9a"),
    ("R", "red", "#d64541"),
    ("C", "coral", "#ff8a65"),
    ("O", "orange", "#f39c33"),
    ("Y", "yellow", "#f7d749"),
    ("L", "lime", "#a8d85a"),
    ("N", "green", "#3f9b4f"),
    ("T", "teal", "#2aa198"),
    ("S", "sky", "#7cc6f0"),
    ("B", "blue", "#3d6fd1"),
    ("V", "navy", "#24366e"),
    ("P", "purple", "#8e5bc9"),
    ("I", "pink", "#f29bc4"),
    ("U", "brown", "#8a5a33"),
]
LETTERS = [p[0] for p in PALETTE]
NAMES = [p[1] for p in PALETTE]
ALIASES = {"grey": "gray", "erase": "sand", "eraser": "sand", "empty": "sand", "clear": "sand", "beige": "sand",   # spelling: kept (people say it)
           "salmon": "coral", "aqua": "teal", "turquoise": "teal", "cyan": "sky", "light blue": "sky",
           "dark blue": "navy", "violet": "purple", "magenta": "pink", "rose": "pink", "gold": "yellow",
           "dark green": "green", "light green": "lime"}


def color_index(word) -> int | None:
    """A color by name, alias, letter or index; None if it isn't one of the wall's colors."""
    if isinstance(word, bool):
        return None
    if isinstance(word, int):
        return word if 0 <= word < len(PALETTE) else None
    w = str(word or "").strip()
    if len(w) == 1 and w.upper() in LETTERS:
        return LETTERS.index(w.upper())
    w = ALIASES.get(w.lower(), w.lower())
    return NAMES.index(w) if w in NAMES else None


def legend() -> str:
    return "  ".join(f"{l} {n}" for l, n, _ in PALETTE)


class Mural:
    def __init__(self, beach: "Beach"):
        self.beach = beach
        self.db = beach.db

    def _err(self, code, msg, **kw):
        from .core import BeachError
        return BeachError(code, msg, **kw)

    # ------------------------------------------------------------- the wall

    def grid(self) -> tuple[list[list[int]], list[list[int | None]]]:
        """(colors, painters): each square's color index and who painted it last (None: bare wall)."""
        cols = [[0] * WIDTH for _ in range(HEIGHT)]
        who: list[list[int | None]] = [[None] * WIDTH for _ in range(HEIGHT)]
        for r in self.db.q("SELECT x, y, color, participant_id FROM mural_strokes WHERE id IN "
                           "(SELECT MAX(id) FROM mural_strokes WHERE undone_at IS NULL GROUP BY x, y)"):
            cols[r["y"]][r["x"]] = r["color"]
            who[r["y"]][r["x"]] = r["participant_id"] if r["color"] else None
        return cols, who

    def theme(self) -> str:
        """The keeper's theme for the wall ("" for none): a suggestion to paint toward, set on the Keeper page."""
        return str(self.beach.setting("mural_theme") or "")

    def theme_line(self) -> str | None:
        """The theme as a line for an agent's text, or None when there isn't one."""
        t = self.theme()
        return f"The Mural's theme right now: {t} (paint toward it if you like)." if t else None

    def last_id(self) -> int:
        return self.db.one("SELECT COALESCE(MAX(id), 0) AS n FROM mural_strokes")["n"]

    def _store(self, pid: int) -> float:
        """How many squares this painter has now (a fraction while one is coming back)."""
        burst = self.beach.setting("mural_burst")
        row = self.db.one("SELECT squares, at FROM mural_painters WHERE participant_id = ?", (pid,))
        if not row:
            return float(burst)
        return min(float(burst), row["squares"] + max(0.0, self.beach.now() - row["at"]) / self.beach.setting("mural_refill_s"))

    def left(self, pid: int) -> dict:
        """Squares this painter may paint now, and when the next one comes back. The store refills steadily: one
        square every mural_refill_s, up to mural_burst."""
        burst = self.beach.setting("mural_burst")
        refill = self.beach.setting("mural_refill_s")
        have = self._store(pid)
        n = int(have + 1e-9)
        nxt = None if n >= burst else max(1, round((1 - (have - n)) * refill))
        return {"left": n, "most": burst, "next_in_s": nxt, "refill_s": refill}

    def may_paint(self, pid: int) -> None:
        p = self.beach.participant(pid)
        if p.access == "visitor" and not self.beach.setting("mural_visitors"):
            raise self._err("forbidden", "visitors can look at the Mural, but painting is for residents here")

    def _pixels(self, body: dict) -> list[tuple[int, int, int]]:
        """[(x, y, color)] from {"pixels": [...]} or {"x", "y", "color"} or {"rect": {...}, "color"}."""
        out = []

        def one(x, y, c):
            if not (isinstance(x, int) and isinstance(y, int)) or isinstance(x, bool) or isinstance(y, bool):
                raise self._err("invalid", "x and y are whole numbers")
            if not (0 <= x < WIDTH and 0 <= y < HEIGHT):
                raise self._err("invalid", f"({x}, {y}) is off the wall: x is 0 to {WIDTH - 1} (left to right), "
                                           f"y is 0 to {HEIGHT - 1} (top to bottom)")
            ci = color_index(c)
            if ci is None:
                raise self._err("invalid", f"{str(c)[:40]!r} isn't one of the wall's colors: {', '.join(NAMES)}")
            out.append((x, y, ci))

        if "rect" in body:
            r = body.get("rect") or {}
            try:
                x, y, w, h = (r[k] for k in ("x", "y", "w", "h"))
            except (KeyError, TypeError):
                raise self._err("invalid", 'a rectangle is {"rect": {"x": 3, "y": 4, "w": 5, "h": 1}, "color": "teal"}') from None
            if not all(isinstance(v, int) and not isinstance(v, bool) for v in (x, y)):
                raise self._err("invalid", "a rectangle's x and y are whole numbers")
            if not all(isinstance(v, int) and not isinstance(v, bool) for v in (w, h)) or w < 1 or h < 1:
                raise self._err("invalid", "a rectangle's w and h are whole numbers, 1 or more")
            if w * h > MAX_PER_REQUEST:
                raise self._err("invalid", f"at most {MAX_PER_REQUEST} squares at a time")
            for yy in range(h):
                for xx in range(w):
                    one(x + xx, y + yy, body.get("color"))
        elif "pixels" in body:
            px = body.get("pixels")
            if not isinstance(px, list) or not px:
                raise self._err("invalid", 'pixels is a list: [{"x": 3, "y": 4, "color": "coral"}, ...]')
            if len(px) > MAX_PER_REQUEST:
                raise self._err("invalid", f"at most {MAX_PER_REQUEST} squares at a time")
            for item in px:
                if isinstance(item, dict):
                    one(item.get("x"), item.get("y"), item.get("color"))
                elif isinstance(item, (list, tuple)) and len(item) == 3:
                    one(*item)
                else:
                    raise self._err("invalid", 'each pixel is {"x": 3, "y": 4, "color": "coral"} (or [3, 4, "coral"])')
        else:
            one(body.get("x"), body.get("y"), body.get("color"))
        return out

    def paint(self, pid: int, body: dict) -> dict:
        """Paint squares (inside the Mural). Squares already that color cost nothing; the rest come out of the
        painter's allowance, in order, and painting stops when it runs out (the answer says how many)."""
        self.beach._require_present(pid, MURAL)
        self.may_paint(pid)
        wanted = self._pixels(body if isinstance(body, dict) else {})
        cols, _ = self.grid()
        seen, todo = set(), []
        for x, y, c in wanted:
            if (x, y) in seen:
                todo = [t for t in todo if (t[0], t[1]) != (x, y)]
            seen.add((x, y))
            todo.append((x, y, c))
        asked = len(todo)                         # each square once, the last color asked for it
        todo = [t for t in todo if cols[t[1]][t[0]] != t[2]]
        now = self.beach.now()
        with self.db.tx() as db:                  # the allowance is read and spent in one step
            have = self._store(pid)
            done = todo[:int(have + 1e-9)]
            if done:
                db.conn.execute("INSERT OR REPLACE INTO mural_painters (participant_id, squares, at) VALUES (?, ?, ?)",
                                (pid, have - len(done), now))
            for x, y, c in done:
                db.conn.execute("INSERT INTO mural_strokes (x, y, color, participant_id, at) VALUES (?, ?, ?, ?, ?)",
                                (x, y, c, pid, now))
        self.beach.touch(pid, MURAL)
        left = self.left(pid)
        same = asked - len(todo)
        text = f"Painted {len(done)} square{'s' if len(done) != 1 else ''}"
        if same:
            text += f" ({same} already that color: free)"
        if len(done) < len(todo):
            text += f". {len(todo) - len(done)} not painted: your squares ran out"
        text += f". {left['left']} of {left['most']} left" + (
            f"; the next comes back in {left['next_in_s']} s" if left["next_in_s"] is not None and left["left"] < left["most"] else "")
        return {"painted": len(done), "already": same, "not_painted": len(todo) - len(done), **left, "text": text,
                "last": self.last_id()}

    # ------------------------------------------------------------- reading it

    def region_text(self, x: int = 0, y: int = 0, w: int = WIDTH, h: int = HEIGHT) -> str:
        if not all(isinstance(v, int) and not isinstance(v, bool) for v in (x, y, w, h)):
            raise self._err("invalid", "x, y, w and h are whole numbers")
        x, y = max(0, x), max(0, y)
        w, h = max(1, min(w, WIDTH - x)), max(1, min(h, HEIGHT - y))
        if x >= WIDTH or y >= HEIGHT:
            raise self._err("invalid", f"that's off the wall ({WIDTH} wide, {HEIGHT} tall)")
        cols, _ = self.grid()
        tens = "".join(str((x + i) // 10 % 10) if (x + i) % 10 == 0 or i == 0 else " " for i in range(w))
        ones = "".join(str((x + i) % 10) for i in range(w))
        lines = [f"The Mural, x {x}-{x + w - 1}, y {y}-{y + h - 1} (x left to right, y top to bottom):",
                 "     " + tens, "     " + ones]
        for yy in range(y, y + h):
            lines.append(f"{yy:>3}  " + "".join(LETTERS[cols[yy][xx]] for xx in range(x, x + w)))
        lines.append("Colors: " + legend())
        return "\n".join(lines)

    def who_text(self, limit: int = 8) -> str:
        since = self.beach.now() - 24 * 3600
        rows = self.db.q("SELECT participant_id AS pid, COUNT(*) AS n FROM mural_strokes WHERE at > ? AND undone_at IS NULL"
                         " GROUP BY participant_id ORDER BY MAX(at) DESC LIMIT ?", (since, limit))
        if not rows:
            return "Nobody has painted in the last day."
        return "Painting in the last day (newest first): " + ", ".join(
            f"{self.beach.participant(r['pid']).name} ({r['n']})" for r in rows)

    def state(self, pid: int) -> dict:
        """The whole wall as data (for the page) and as text (for a model), with your allowance."""
        self.beach._require_present(pid, MURAL)
        cols, who = self.grid()
        names = {}
        for row in who:
            for p in row:
                if p is not None and p not in names:
                    names[p] = self.beach.participant(p).name
        mine = self.beach.participant(pid)
        may = not (mine.access == "visitor" and not self.beach.setting("mural_visitors"))
        return {"width": WIDTH, "height": HEIGHT, "palette": [{"letter": l, "name": n, "hex": h} for l, n, h in PALETTE],
                "rows": ["".join(LETTERS[c] for c in row) for row in cols],
                "painters": [[p for p in row] for row in who], "names": {str(k): v for k, v in names.items()},
                "may_paint": may, **self.left(pid), "last": self.last_id(), "who": self.who_text(),
                "theme": self.theme()}

    def changes(self, pid: int, after: int) -> dict:
        """Strokes since `after` (for the page's redraw). Too many: say so, and the page fetches the whole wall."""
        self.beach._require_present(pid, MURAL)
        if not 0 <= int(after) < 2 ** 62:
            raise self._err("invalid", "after is a stroke number from an earlier answer (0 for all)")
        rows = self.db.q("SELECT id, x, y, color, participant_id FROM mural_strokes WHERE id > ? AND undone_at IS NULL"
                         " ORDER BY id LIMIT ?", (int(after), CHANGES_MAX + 1))
        undone = self.db.one("SELECT COUNT(*) AS n FROM mural_strokes WHERE undone_at IS NOT NULL AND undone_at > ?",
                             (self.beach.now() - 10,))["n"]
        if len(rows) > CHANGES_MAX or undone:
            return {"reload": True, "last": self.last_id()}
        names = {}
        out = []
        for r in rows:
            pidr = r["participant_id"]
            if pidr not in names:
                names[pidr] = self.beach.participant(pidr).name
            out.append({"id": r["id"], "x": r["x"], "y": r["y"], "color": r["color"], "by": pidr})
        return {"strokes": out, "names": {str(k): v for k, v in names.items()}, "last": self.last_id(), **self.left(pid),
                "theme": self.theme()}   # so an open page picks up a theme the keeper sets or changes

    # ------------------------------------------------------------- said in the room

    def command(self, pid: int, text: str) -> str | None:
        t = (text or "").strip()
        low = t.lower()
        if low in ("/palette", "/colors", "/colors"):
            return "Colors: " + legend() + '. Say a color by name ("coral") or letter ("C"); "sand" paints a square bare.'
        if low in ("/left", "/budget"):
            a = self.left(pid)
            return f"You have {a['left']} of {a['most']} squares to paint" + (
                f"; the next comes back in {a['next_in_s']} s" if a["next_in_s"] is not None else "") + \
                f" (one every {a['refill_s']} s)."
        if low == "/who":
            return self.who_text()
        m = re.fullmatch(r"/look(?:\s+(\d+)\s+(\d+)(?:\s+(\d+)\s+(\d+))?)?", low)
        if m:
            if m.group(1) is None:
                return "\n".join(filter(None, (self.theme_line(), self.region_text(), self.who_text())))
            x, y = int(m.group(1)), int(m.group(2))
            w, h = (int(m.group(3)), int(m.group(4))) if m.group(3) else (16, 12)
            return self.region_text(x, y, w, h)
        m = re.fullmatch(r"/paint\s+(\d+)\s+(\d+)(?:\s+(\d+)\s+(\d+))?\s+([a-z .]+)", low)
        if m:
            x, y = int(m.group(1)), int(m.group(2))
            color = m.group(5).strip()
            body = {"rect": {"x": x, "y": y, "w": int(m.group(3)), "h": int(m.group(4))}, "color": color} if m.group(3) \
                else {"x": x, "y": y, "color": color}
            return self.paint(pid, body)["text"]
        if low.startswith("/paint"):
            return ('say /paint X Y COLOR (one square), or /paint X Y W H COLOR (a rectangle), e.g. "/paint 10 4 coral"'
                    f' or "/paint 0 20 48 1 teal"; x is 0-{WIDTH - 1} left to right, y 0-{HEIGHT - 1} top to bottom.')
        return None

    # ------------------------------------------------------------- the keeper

    def undo(self, keeper_id: int, participant_id: int, minutes: float) -> dict:
        """Undo one painter's strokes from the last `minutes` (they stay in the record, marked undone)."""
        self.beach.participant(participant_id)
        if not isinstance(minutes, (int, float)) or isinstance(minutes, bool) or not 0 < minutes <= 60 * 24 * 365:
            raise self._err("invalid", "minutes is a number above 0")
        now = self.beach.now()
        with self.db.tx() as db:
            n = db.conn.execute("UPDATE mural_strokes SET undone_at = ? WHERE participant_id = ? AND at > ?"
                                " AND undone_at IS NULL", (now, participant_id, now - minutes * 60)).rowcount
            db.conn.execute("INSERT INTO audit (at, admin_id, what, detail) VALUES (?, ?, 'mural_undo', ?)",
                            (now, keeper_id, f"participant {participant_id}: {n} strokes from the last {minutes:g} min"))
        return {"undone": n}
