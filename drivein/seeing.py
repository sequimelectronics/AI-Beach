# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""The projector's picture loop: watch the show, and when the picture changes, say what happened.

How it decides (the keeper's design, 11-03): the picture is checked often (a tiny thumbnail compare, nearly free), and
the model is asked only when it really changed: fast action gets many lines, a slow conversation few. Each look shows
the model TWO pictures, the one it last described and the one now, and asks what is happening and what changed, with
the show's words spoken since its last look (each line once, never twice). A still scene still gets a fresh look now and
then, and a watcher's /look gets one at once. Lines go to the screen as "(seen) ...". Pictures stay in memory only.

The PACE (1 calm .. 5 max) is the projectionist's: in projector.json ("pace") and live, with + and - in the projector's
window. Everything model-specific lives in describer.py; this loop needs only:
    grab()                 -> a PIL image of the show right now, or None
    describe(jpeg, detail, context=..., previous=...) -> one line (any describer from describer.make_describer)
    heard()                -> the show's spoken lines as (monotonic time, text) pairs (optional)
    send(lines)            -> put lines on the screen; False when the show has ended
    wants()                -> True when a watcher asked for a look (the Beach's GET /drivein/projector/wants)
"""

from __future__ import annotations

import re
import threading
import time

import describer as _describer
import frames as _frames

# pace: (seconds at least between lines, lines at most per minute, a fresh look at a still scene every N seconds)
PACES = {1: (15, 4, 60), 2: (8, 6, 45), 3: (5, 8, 30), 4: (3, 12, 30), 5: (2, 20, 20)}
PACE_NAMES = {1: "calm", 2: "relaxed", 3: "normal", 4: "busy", 5: "max"}
DEFAULT_PACE = 3
POLL_S = 1                  # how often the picture is checked (a thumbnail compare; the model isn't asked)
GIVE_UP_AFTER = 5           # describer failures in a row before pictures stop for this show (words carry on)
NOTES_WORDS = 25            # the projectionist's show notes: 25 words at most (the keeper, 11-04)

# A line that says nearly the same as the last one isn't posted (a still stretch gave six "the man holds the white
# chicken" lines in a row; Harold's notes from a review stream: one promo line six times). Compared on content words,
# with plurals and -ing folded, so "holds a chicken in his hands" and "is holding a chicken in his hand" match.
REPEAT_SIMILAR = 0.6
REPEAT_WINDOW = 3           # compared with the last few lines posted: a model alternates wordings ("in his hands",
                            # "in his arms", "in his hands" again), so comparing with the last line alone let 13 of 16
                            # lines of one still stretch through
_SMALL = {"the", "and", "while", "with", "his", "her", "their", "its", "him", "them", "they", "she", "now", "still",
          "into", "from", "over", "onto", "this", "that", "are", "was", "has", "have", "who", "one", "two"}


def _content(line: str) -> set[str]:
    words = set()
    for w in re.findall(r"[a-z]+", line.lower()):
        if len(w) < 3 or w in _SMALL:
            continue
        for end in ("ing", "es", "s"):
            if w.endswith(end) and len(w) - len(end) >= 3:
                w = w[: -len(end)]
                break
        words.add(w)
    return words


def similar(a: str, b: str) -> bool:
    """Nearly the same line: most content words shared (Jaccard >= REPEAT_SIMILAR)."""
    sa, sb = _content(a), _content(b)
    if not sa or not sb:
        return a.strip(" .").lower() == b.strip(" .").lower()
    return len(sa & sb) / len(sa | sb) >= REPEAT_SIMILAR


def clip_notes(text: str) -> str:
    """The projectionist's show notes, at most NOTES_WORDS words, on one line."""
    return " ".join(str(text or "").split()[:NOTES_WORDS])


# Scene marks (12-06; asked for by two watchers after an episode where two lines from different scenes ran together and a
# small model took an insult in one scene as a joke about a character in the next). The keeper's worry: a conversation
# cut back and forth between two people in one room must NOT count. So a mark needs a hard cut that then holds steady,
# AND a new shot whose colors match none of the shots of the last minute (two angles of one room share their colors).
SCENE_CUT = 35.0           # mean thumbnail difference (0-255) that counts as a hard cut (CHANGE is 12: any movement)
SCENE_MATCH = 0.5          # color match (0-1) with any recent shot at or above which a cut stays in the same scene
SCENE_MEMORY_S = 60        # how far back a shot counts as recent
SCENE_GAP_S = 20           # at most one mark in this long (a quick montage of places gets one, not ten)


def _difference(a: bytes, b: bytes) -> float:
    return sum(abs(x - y) for x, y in zip(a, b)) / max(1, len(a))


class SceneWatch:
    """Looks at the show about once a second (a thumbnail and a color mix: no model) and says when a new scene starts.
    see() returns (time of the cut, best color match with a recent shot, is a new scene) once a cut has held steady
    for a look, else None. Blank pictures (fades to black, a paused black screen) are skipped by the caller."""

    def __init__(self, match: float = SCENE_MATCH, cut: float = SCENE_CUT, memory_s: float = SCENE_MEMORY_S,
                 gap_s: float = SCENE_GAP_S):
        self.match, self.cut, self.memory_s, self.gap_s = float(match), float(cut), float(memory_s), float(gap_s)
        self.last_thumb: bytes | None = None
        self.pending = None                  # (time, thumb, colors) of a cut waiting to hold steady
        self.shots: list[list] = []          # [last seen, colors] of each recent shot, newest last
        self.last_mark = -1e9

    def see(self, img, now: float):
        th, mix = _frames.thumb(img), _frames.colors(img)
        out = None
        if self.last_thumb is None:
            self.shots = [[now, mix]]
        elif self.pending is not None:
            at, p_thumb, p_mix = self.pending
            if _difference(p_thumb, th) <= _frames.CHANGE:            # the new shot held: a real cut
                self.pending = None
                recent = [s[1] for s in self.shots if now - s[0] <= self.memory_s]
                best = max((_frames.color_match(p_mix, m) for m in recent), default=0.0)
                new = best < self.match and at - self.last_mark >= self.gap_s
                if new:
                    self.last_mark = at
                out = (at, best, new)
                self.shots.append([now, mix])
            elif _difference(self.last_thumb, th) > self.cut:          # another jump at once: start again from here
                self.pending = (now, th, mix)
            else:                                                     # it never settled (a fade, fast movement)
                self.pending = None
        elif _difference(self.last_thumb, th) > self.cut:
            self.pending = (now, th, mix)
        elif self.shots:
            self.shots[-1] = [now, mix]                               # the same shot goes on (light changes slowly)
        self.shots = [s for s in self.shots if now - s[0] <= self.memory_s] or self.shots[-1:]
        self.last_thumb = th
        return out


# Captions read off the picture (the keeper, 12-07: the projectionist already reads words on the screen; "we'd just
# have to have him reading that part of the screen often enough to not miss anything").
CAPTION_POLL_S = 0.5          # the strip is checked twice a second (a mask compare; the model isn't asked)
CAPTION_LIT = 8               # fewer caption-white cells than this: no caption showing, nothing to read
CAPTION_CHANGE = 0.25         # share of the caption's lit cells that must differ for a new reading
CAPTION_GIVE_UP = 5           # failed readings in a row before caption reading stops for this show


def _same_caption(a: str, b: str) -> bool:
    fold = lambda t: re.sub(r"[^a-z0-9]+", " ", t.lower()).strip()  # noqa: E731
    return fold(a) == fold(b)


class CaptionLoop(threading.Thread):
    """Reads the show's captions off the bottom of the picture, a line at a time. on_caption(text, at) gets each new
    caption with the time its picture was taken. read(jpeg) -> the caption text or "" (the describer's read_caption)."""

    def __init__(self, grab, read, on_caption, band: float = _frames.CAPTION_BAND, poll: float = CAPTION_POLL_S,
                 say=print, clock=time.monotonic, sleep=None):
        super().__init__(name="drivein-captions", daemon=True)
        self.grab, self.read, self.on_caption = grab, read, on_caption
        self.band, self.poll, self.say, self.clock = float(band), poll, say, clock
        self.stop_event = threading.Event()
        self._sleep = sleep or self.stop_event.wait
        self.last_mask: bytes | None = None
        self.last_text = ""
        self.failures = 0
        self.reads = 0

    def stop(self) -> None:
        self.stop_event.set()

    def step(self) -> str | None:
        at = self.clock()
        img = self.grab()
        if img is None:
            return None
        strip = _frames.caption_strip(img, self.band)
        mask = _frames.bright_mask(strip)
        if sum(mask) < CAPTION_LIT:                         # no caption showing: the next one is new whatever it says
            self.last_mask, self.last_text = mask, ""
            return None
        if self.last_mask is not None and _frames.mask_change(self.last_mask, mask) < CAPTION_CHANGE:
            return None                                     # the same caption still up
        self.last_mask = mask
        self.reads += 1
        try:
            text = self.read(_frames.to_jpeg(strip))
        except _describer.DescriberError as e:
            self.failures += 1
            self.say(f"(captions: {e})")
            if self.failures >= CAPTION_GIVE_UP:
                self.say("(captions: stopped for this show after repeated failures; the ear's words carry on)")
                self.stop()
            return None
        self.failures = 0
        text = " ".join((text or "").split())
        if not text or (self.last_text and _same_caption(text, self.last_text)):
            return None
        self.last_text = text
        self.on_caption(text, at)
        return text

    def run(self) -> None:
        while not self.stop_event.is_set():
            try:
                self.step()
            except Exception as e:                          # never take the show down with it
                self.say(f"(captions: unexpected trouble, {type(e).__name__}: {e})")
            self._sleep(self.poll)


class PictureLoop(threading.Thread):
    def __init__(self, grab, describer, send, wants=None, allowed_words=(), pace=DEFAULT_PACE, poll=POLL_S,
                 say=print, clock=time.monotonic, sleep=None, heard=None, story=True, genre="", notes="",
                 scenes=None, on_scene=None):
        super().__init__(name="drivein-pictures", daemon=True)
        # Scene marks: a SceneWatch (or None, the default: off) and what to do with each cut it reports.
        self.scenes = scenes
        self.on_scene = on_scene or (lambda at, best, new: None)
        self.grab, self.describer, self.send, self.wants = grab, describer, send, wants or (lambda: False)
        self.heard = heard or (lambda: [])
        self.story = story                   # False: no spoken words and no previous picture (each look on its own)
        self.allowed = {w.strip() for w in allowed_words if str(w).strip()}
        # Names the show has said at any point this show stay allowed through the name net all show (the keeper's
        # title card came out "The Magic of someone" when the narrator had said the name minutes before, not since
        # the last look). The CONTEXT stays since-the-last-look only.
        self.show_names: set[str] = set()
        self.pace = max(1, min(5, int(pace)))
        self.poll, self.say, self.clock = poll, say, clock
        self.stop_event = threading.Event()
        self._sleep = sleep or self.stop_event.wait
        self.last_line = self.last_look = -1e9
        self.last_thumb: bytes | None = None
        self.last_jpeg: bytes | None = None
        self.recent: list[float] = []       # when lines went out (the per-minute cap)
        self.failures = 0
        self.posted = 0
        self.last_texts: list[str] = []      # the last lines posted (to drop near-repeats)
        # The projectionist's optional genre and show notes (the keeper, 11-04): what is ON STAGE, not what happens.
        self.genre = " ".join(str(genre or "").split())
        self.notes = clip_notes(notes)

    def about(self) -> str:
        parts = [f"Genre: {self.genre}."] if self.genre else []
        if self.notes:
            parts.append(f"Show notes: {self.notes}")
        return " ".join(parts)

    def set_notes(self, notes: str) -> str:
        """New show notes (between acts); empty clears them. Says what the model will get."""
        self.notes = clip_notes(notes)
        self.say(f"(pictures: show notes now: {self.notes})" if self.notes else "(pictures: show notes cleared)")
        return self.notes

    # ------------------------------------------------------------------ the projectionist's knob
    def set_pace(self, pace: int) -> int:
        self.pace = max(1, min(5, int(pace)))
        gap, cap, still = PACES[self.pace]
        self.say(f"(pictures: pace {self.pace}, {PACE_NAMES[self.pace]}: a line at most every {gap} s, up to {cap} a "
                 f"minute, a still scene every {still} s)")
        return self.pace

    def stop(self) -> None:
        self.stop_event.set()

    def _spoken_since_last_look(self) -> list[str]:
        """The show's words since the model last looked (the keeper: each line once, never twice or out of order)."""
        try:
            return [str(text) for t, text in (self.heard() or []) if t > self.last_look]
        except Exception:
            return []

    def step(self) -> str | None:
        """One check. Returns the line posted (for tests and the console), or None."""
        now = self.clock()
        gap, cap, still = PACES[self.pace]
        img = None
        if self.scenes is not None:          # scene marks look every check, whatever the pace (no model involved)
            img = self.grab()
            if img is not None and not _frames.looks_blank(img):
                cut = self.scenes.see(img, now)
                if cut is not None:
                    self.on_scene(*cut)
        try:
            asked = bool(self.wants())
        except Exception:                                         # the Beach being slow never stops the pictures
            asked = False
        self.recent = [t for t in self.recent if now - t < 60]
        if not asked and (now - self.last_line < gap or len(self.recent) >= cap):
            return None
        if self.scenes is None:
            img = self.grab()
        if img is None or _frames.looks_blank(img):
            return None
        t = _frames.thumb(img)
        moved = _frames.changed(self.last_thumb, t)
        if not (asked or moved or now - self.last_line >= still):
            return None                                           # nothing new, and not yet time for a fresh look
        jpeg = _frames.to_jpeg(img)
        previous = self.last_jpeg if (self.story and moved and self.last_jpeg) else None
        spoken = self._spoken_since_last_look()
        self.show_names |= _describer.names_in(spoken)
        context = "\n".join(spoken) if self.story else ""
        detail = "change" if previous else ("long" if (asked or not moved) else "short")
        try:
            line = self.describer.describe(jpeg, detail, context=context, previous=previous, about=self.about())
        except _describer.DescriberError as e:
            self.failures += 1
            self.say(f"(pictures: {e})")
            if self.failures >= GIVE_UP_AFTER:
                self.say("(pictures: stopped for this show after repeated failures; the words carry on)")
                self.stop()
            return None
        self.failures = 0
        self.last_look = now
        line = _describer.scrub(line, self.allowed | self.show_names)
        if not line or line.strip(" .").upper() == "SAME":
            return None
        self.last_thumb, self.last_jpeg, self.last_line = t, jpeg, now
        if not asked and any(similar(line, before) for before in self.last_texts):
            return None          # a quiet look: nearly what the screen already says (a watcher's /look always posts)
        self.recent.append(now)
        self.last_texts = (self.last_texts + [line])[-REPEAT_WINDOW:]
        text = "(seen) " + line
        if self.send([text]) is False:
            self.stop()
        self.posted += 1
        return text

    def run(self) -> None:
        while not self.stop_event.is_set():
            try:
                self.step()
            except Exception as e:                                # never take the show down with it
                self.say(f"(pictures: unexpected trouble, {type(e).__name__}: {e})")
            self._sleep(self.poll)
