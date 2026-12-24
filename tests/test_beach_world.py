# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""The beach world's own files agree with each other: the regions the engine hears by (world.toml) are the
regions the agents' map shows (REGIONS in main.lua), and the long-beach layout hangs together (10-18)."""

import json
import math
import re
import shutil
import subprocess
import sys
import tomllib
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
BEACH = ROOT / "worlds" / "beach"


def lua_regions() -> list[tuple[str, list[float], list[float]]]:
    lua = (BEACH / "main.lua").read_text(encoding="utf-8")
    block = lua[lua.index("local REGIONS = {"):]
    block = block[:block.index("\n}")]
    rows = re.findall(r'name = "([^"]+)", x = \{ (-?[\d.]+), (-?[\d.]+) \}, z = \{ (-?[\d.]+), (-?[\d.]+) \}', block)
    return [(n, [float(x0), float(x1)], [float(z0), float(z1)]) for n, x0, x1, z0, z1 in rows]


class BeachWorldFilesTest(unittest.TestCase):
    def setUp(self):
        self.toml = tomllib.loads((BEACH / "world.toml").read_text(encoding="utf-8"))

    def test_speech_regions_match_the_map(self):
        speech = self.toml["speech"]
        self.assertEqual(speech["mode"], "regions")
        engine = [(r["name"], r["x"], r["z"]) for r in speech["regions"]]
        self.assertEqual(engine, lua_regions())
        self.assertGreaterEqual(len(engine), 2)

    def test_regions_are_apart_and_agents_see_only_nearby(self):
        regions = lua_regions()
        for i, (a, ax, az) in enumerate(regions):
            for b, bx, bz in regions[i + 1:]:
                apart_x = bx[0] >= ax[1] or ax[0] >= bx[1]
                apart_z = bz[0] >= az[1] or az[0] >= bz[1]
                self.assertTrue(apart_x or apart_z, f"{a} and {b} overlap")
        # Sight is shorter than the island, so a small model isn't sent the whole island every turn.
        self.assertLessEqual(self.toml["observation"]["radius"], 40)

    def test_the_lighthouse_spiral_has_headroom(self):
        # Live 10-18: at 20 pads a turn (6 up) a climber's head bumped the turn above and the climb stuck.
        # A character is about 5.2 tall; a pad is 0.4 thick; leave at least a stud to spare.
        lua = (BEACH / "main.lua").read_text(encoding="utf-8")
        rise = float(re.search(r"rise = ([\d.]+), step_deg", lua).group(1))
        step = float(re.search(r"step_deg = ([\d.]+)", lua).group(1))
        headroom = 360 / step * rise - 0.4
        self.assertGreaterEqual(headroom, 5.2 + 1.0, f"{headroom:.1f} under the turn above")
        self.assertLessEqual(rise, 0.3)   # a walk steps up about 0.3 (measured 10-18)

    def test_the_island_shape_the_agents_are_told(self):
        # The adapter's on_land mirrors the world's: the middle, a rounded corner, the bumps.
        from adapters.clawblox.compact import on_land
        island = {"half": 45, "corner_r": 15, "bumps": [
            {"name": "the headland", "x": 39, "z": 39, "r": 13},
            {"name": "the castle beach", "x": -45, "z": -20, "r": 8}]}
        layout = {"island": island}
        self.assertTrue(on_land(layout, (0, 0, 0)))
        self.assertTrue(on_land(layout, (-44, 0, 0)))            # a straight coast
        self.assertFalse(on_land(layout, (-44, 0, 44)))          # the north-west corner is rounded off
        self.assertTrue(on_land(layout, (44, 0, 44)))            # ...but the headland fills the north-east
        self.assertTrue(on_land(layout, (-51, 0, -20)))          # the castle beach bulges out
        self.assertFalse(on_land(layout, (52, 0, 0)))            # sea
        self.assertIsNone(on_land({}, (0, 0, 0)))                # not an island world
        lua = (BEACH / "main.lua").read_text(encoding="utf-8")
        self.assertIn("half = 45, corner_r = 15", lua)          # the numbers above are the world's


NODE = shutil.which("node")
WALK = BEACH / "renderer" / "src" / "walk.js"


class ViewerClickTests(unittest.TestCase):
    """A person's click in the 3D viewer (the keeper, 10-26: zoomed in, the ring grew huge and a click
    aimed off the map, into the sea). The viewer skips hidden things (the invisible walls), a click on
    the water walks to the nearest sand (but not beside the pier), and the ring keeps its size on
    screen when the camera is close (renderer/src/walk.js)."""

    def test_the_viewer_skips_hidden_things_and_uses_the_walk_rules(self):
        src = (BEACH / "renderer" / "src" / "index.js").read_text(encoding="utf-8")
        self.assertIn("from './walk.js'", src)
        self.assertIn("!shown(hit.object)", src)                 # the invisible walls can't be clicked
        self.assertIn("landingSpot(hit.point, role === 'SeaFloor' || role === 'Ocean'", src)
        self.assertIn("controls.frame()", src)                   # the ring is sized every frame
        lua = (BEACH / "main.lua").read_text(encoding="utf-8")
        self.assertIn('wall("WallEast"', lua)                    # ...which exist, and are see-through
        self.assertIn("Transparency = 1, CanQuery = false", lua)

    @unittest.skipUnless(NODE, "Node.js is not installed")
    def test_where_a_click_sends_you(self):
        # The island's sand as main.lua builds it (half 45, corners r 15, the bumps) and the pier's deck.
        sands = [{"kind": "box", "x": 0, "z": 0, "sx": 90, "sz": 60, "top": 0},
                 {"kind": "box", "x": 0, "z": 0, "sx": 60, "sz": 90, "top": 0}]
        sands += [{"kind": "disc", "x": sx * 30, "z": sz * 30, "r": 15, "top": 0} for sx in (1, -1) for sz in (1, -1)]
        sands += [{"kind": "disc", "x": 39, "z": 39, "r": 13, "top": 0},
                  {"kind": "disc", "x": -45, "z": -20, "r": 8, "top": 0},
                  {"kind": "disc", "x": 45, "z": -15, "r": 7, "top": 0}]
        planks = [{"kind": "box", "x": 48, "z": -25, "sx": 10, "sz": 4, "top": 0.3},
                  {"kind": "box", "x": 54.5, "z": -25, "sx": 5, "sz": 10, "top": 0.3}]
        script = (
            "import * as W from " + json.dumps(WALK.as_uri()) + "\n"
            "const sands = " + json.dumps(sands) + ", planks = " + json.dumps(planks) + "\n"
            "const go = (x, y, z, water) => W.landingSpot({ x, y, z }, water, sands, planks)\n"
            "console.log(JSON.stringify({\n"
            "  sand: go(-12.5, 0, 7.25, false), step: go(40, 8.1, 37, false),\n"
            "  shallows: go(55, -0.05, 0, true), corner: go(-50, -0.05, 50, true),\n"
            "  ocean: go(-200, 0.3, 10, true), pier: go(58.5, -0.05, -25, true),\n"
            "  nosand: W.landingSpot({ x: 55, y: -0.05, z: 0 }, true, [], []),\n"
            "  scale: [30, 18, 9, 3].map(W.markerScale), margin: W.SHORE_MARGIN, full: W.MARKER_FULL_SIZE_AT }))\n")
        r = subprocess.run([NODE, "--input-type=module", "-e", script], stdin=subprocess.DEVNULL,
                           capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr)
        out = json.loads(r.stdout)
        from adapters.clawblox.compact import on_land
        layout = {"island": {"half": 45, "corner_r": 15, "bumps": [
            {"x": 39, "z": 39, "r": 13}, {"x": -45, "z": -20, "r": 8}, {"x": 45, "z": -15, "r": 7}]}}
        # Sand, a lighthouse step: walked to exactly as clicked (nothing changes in a normal view).
        self.assertEqual(out["sand"], {"x": -12.5, "y": 0, "z": 7.25})
        self.assertEqual(out["step"], {"x": 40, "y": 8.1, "z": 37})
        # The water: the nearest sand, a step inside the edge, at the sand's height.
        self.assertEqual(out["shallows"], {"x": 45 - out["margin"], "y": 0, "z": 0})
        for name in ("shallows", "corner", "ocean"):
            p = out[name]
            self.assertTrue(on_land(layout, (p["x"], 0, p["z"])), (name, p))
            self.assertEqual(p["y"], 0, name)
        self.assertLess(math.hypot(out["corner"]["x"] + 50, out["corner"]["z"] - 50), 26)   # the near corner
        # Beside the pier's end the water is walked into as clicked (stepping off the pier is allowed).
        self.assertEqual(out["pier"], {"x": 58.5, "y": -0.05, "z": -25})
        # No sand known (another world): as clicked, as before.
        self.assertEqual(out["nosand"], {"x": 55, "y": -0.05, "z": 0})
        # The ring: full size from MARKER_FULL_SIZE_AT out; closer, it shrinks with the distance, so
        # its size on screen (scale / distance) stays the same.
        s30, s18, s9, s3 = out["scale"]
        self.assertEqual((s30, s18), (1, 1))
        self.assertAlmostEqual(s9 / 9, 1 / out["full"])
        self.assertAlmostEqual(s3 / 3, 1 / out["full"])


if __name__ == "__main__":
    unittest.main()
