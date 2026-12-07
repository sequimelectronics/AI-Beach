# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""Pictures of the show for the describer: grab, shrink, and tell whether the picture changed.

- grab_window(pid): the picked program's biggest visible window, through Windows' own PrintWindow (with
  PW_RENDERFULLCONTENT, which also reaches most video and game windows). Memory only: nothing is ever saved to disk.
- to_jpeg(img): the picture shrunk to at most MAX_SIDE pixels on its longest side (vision models look at roughly that
  much anyway; it keeps each request small), as JPEG bytes.
- Thumb / changed(): a 32 x 18 grayscale thumbnail of each picture; a new description only when the picture moved on
  by more than CHANGE (average brightness difference, 0-255), so a talking head gets one line, a magic act many.

Needs Pillow (already used by the Beach's gallery).
"""

from __future__ import annotations

import ctypes
import io
import os
from ctypes import wintypes

MAX_SIDE = 768
THUMB = (32, 18)
CHANGE = 12.0           # mean grayscale difference that counts as "the picture changed" (tuned on the bake-off frames)
PW_RENDERFULLCONTENT = 2


def to_jpeg(img, max_side: int = MAX_SIDE, quality: int = 85) -> bytes:
    img = img.convert("RGB")
    w, h = img.size
    scale = min(1.0, max_side / max(w, h))
    if scale < 1.0:
        img = img.resize((max(1, int(w * scale)), max(1, int(h * scale))))
    out = io.BytesIO()
    img.save(out, "JPEG", quality=quality)
    return out.getvalue()


def thumb(img) -> bytes:
    return img.convert("L").resize(THUMB).tobytes()


def changed(prev: bytes | None, now: bytes, threshold: float = CHANGE) -> bool:
    if prev is None or len(prev) != len(now):
        return True
    return sum(abs(a - b) for a, b in zip(prev, now)) / len(now) > threshold


def colors(img) -> list[float]:
    """The picture's color mix: a 4 x 4 x 4 RGB histogram of a small copy, summing to 1. Two camera angles in the same
    room share their colors even when their framing differs; another place mostly doesn't (the scene marks, 12-06)."""
    small = img.convert("RGB").resize((48, 27))
    counts = [0] * 64
    for r, g, b in small.getdata():
        counts[(r >> 6) * 16 + (g >> 6) * 4 + (b >> 6)] += 1
    total = float(sum(counts)) or 1.0
    return [c / total for c in counts]


def color_match(a: list[float], b: list[float]) -> float:
    """How alike two color mixes are: 1.0 the same, 0.0 nothing in common (histogram intersection)."""
    return sum(min(x, y) for x, y in zip(a, b))


# Captions read off the picture (12-07): subtitles sit in the bottom strip and are near-white. The model is asked to
# read the strip only when the PATTERN of near-white pixels there changes (a new caption line), not whenever anything
# in the strip moves, and not at all when there's no near-white text-like pattern in it.
CAPTION_BAND = 0.25          # the bottom quarter of the picture
MASK = (160, 24)             # cells of the strip's mask: a letter stroke still shows at this size
WORK_WIDTH = 640             # the strip is judged at this width (letters stay sharp; any source size works the same)
BRIGHT = 225                 # grayscale at or above which a pixel counts as caption-white
CELL_LIT = 13                # a cell is lit when at least ~5% of its pixels are caption-white (255 * 0.05)


def caption_strip(img, band: float = CAPTION_BAND):
    w, h = img.size
    return img.crop((0, int(h * (1 - band)), w, h))


def bright_mask(img) -> bytes:
    """Which cells of the strip hold caption-white strokes: one byte (0/1) per cell. White is found at a sharp size
    FIRST and only then shrunk, so thin letters aren't averaged away into gray."""
    from PIL import Image
    g = img.convert("L")
    w, h = g.size
    if w > WORK_WIDTH:
        g = g.resize((WORK_WIDTH, max(1, round(h * WORK_WIDTH / w))))
    white = g.point(lambda v: 255 if v >= BRIGHT else 0)
    small = white.resize(MASK, Image.Resampling.BOX)          # each cell: the share of its pixels that were white
    return bytes(1 if v >= CELL_LIT else 0 for v in small.getdata())


def mask_change(a: bytes, b: bytes) -> float:
    """How different two captions' strokes are: the share of lit cells (in either) that differ. 0 the same caption,
    near 1 another line. Movement elsewhere in the strip doesn't count: only lit cells are compared."""
    lit = sum(1 for x, y in zip(a, b) if x or y)
    return sum(x != y for x, y in zip(a, b)) / lit if lit else 0.0


def looks_blank(img, floor: float = 6.0) -> bool:
    """A black or nearly uniform picture (a paused-at-black video, a minimized window): nothing to describe."""
    t = thumb(img)
    mean = sum(t) / len(t)
    return sum(abs(v - mean) for v in t) / len(t) < floor


# --------------------------------------------------------------------------------------------- Windows window grab

class _BITMAPINFOHEADER(ctypes.Structure):
    _fields_ = [("biSize", wintypes.DWORD), ("biWidth", wintypes.LONG), ("biHeight", wintypes.LONG),
                ("biPlanes", wintypes.WORD), ("biBitCount", wintypes.WORD), ("biCompression", wintypes.DWORD),
                ("biSizeImage", wintypes.DWORD), ("biXPelsPerMeter", wintypes.LONG),
                ("biYPelsPerMeter", wintypes.LONG), ("biClrUsed", wintypes.DWORD), ("biClrImportant", wintypes.DWORD)]


def _windows_of(pids: set[int]) -> list[tuple[int, int]]:
    """(area, hwnd) of each visible, not-minimized top-level window belonging to `pids`, biggest first."""
    user32 = ctypes.windll.user32
    found: list[tuple[int, int]] = []

    @ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    def each(hwnd, _):
        pid = wintypes.DWORD()
        user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
        if pid.value in pids and user32.IsWindowVisible(hwnd) and not user32.IsIconic(hwnd):
            r = wintypes.RECT()
            user32.GetWindowRect(hwnd, ctypes.byref(r))
            area = max(0, r.right - r.left) * max(0, r.bottom - r.top)
            if area >= 160 * 120:
                found.append((area, hwnd))
        return True

    user32.EnumWindows(each, 0)
    return sorted(found, reverse=True)


def grab_window(pids: set[int]):
    """The biggest visible window of these processes as a PIL image, or None (minimized, closed, or not drawable)."""
    if os.name != "nt":
        return None
    from PIL import Image
    user32, gdi32 = ctypes.windll.user32, ctypes.windll.gdi32
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(2)        # true pixel sizes on scaled displays
    except (AttributeError, OSError):
        pass
    wins = _windows_of(pids)
    if not wins:
        return None
    hwnd = wins[0][1]
    r = wintypes.RECT()
    user32.GetClientRect(hwnd, ctypes.byref(r))
    w, h = r.right - r.left, r.bottom - r.top
    if w < 160 or h < 120:
        return None
    hdc = user32.GetDC(hwnd)
    mem = gdi32.CreateCompatibleDC(hdc)
    bmp = gdi32.CreateCompatibleBitmap(hdc, w, h)
    old = gdi32.SelectObject(mem, bmp)
    try:
        # PW_CLIENTONLY (1) | PW_RENDERFULLCONTENT (2): the inside of the window, including GPU-drawn video.
        if not user32.PrintWindow(hwnd, mem, 1 | PW_RENDERFULLCONTENT):
            return None
        bi = _BITMAPINFOHEADER(ctypes.sizeof(_BITMAPINFOHEADER), w, -h, 1, 32, 0, 0, 0, 0, 0, 0)
        buf = ctypes.create_string_buffer(w * h * 4)
        if not gdi32.GetDIBits(mem, bmp, 0, h, buf, ctypes.byref(bi), 0):
            return None
        return Image.frombuffer("RGB", (w, h), buf.raw, "raw", "BGRX", 0, 1)
    finally:
        gdi32.SelectObject(mem, old)
        gdi32.DeleteObject(bmp)
        gdi32.DeleteDC(mem)
        user32.ReleaseDC(hwnd, hdc)
