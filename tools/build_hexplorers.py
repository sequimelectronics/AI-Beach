# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
"""Bundle Hexplorers' rules engine and the Beach's runner into ONE file the Beach runs (a security review, 11-14).

    py -I tools/build_hexplorers.py --esbuild <path to a pinned esbuild>

Writes beach/games/hexrunner/hexplorers-engine.js and prints its SHA-256: put that in beach/games/hexplorers.py
(ENGINE_SHA256), because the Beach refuses to start any other file. The build stops if the bundle would hold anything but
the engine's own files and the runner: nothing from node_modules, no external or dynamic imports.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ENTRY = ROOT / "beach" / "games" / "hexrunner" / "runner.ts"
OUT = ROOT / "beach" / "games" / "hexrunner" / "hexplorers-engine.js"
META = ROOT / "_local" / "hexplorers-meta.json"
ALLOWED = ("third_party/hexplorers/engine/", "beach/games/hexrunner/runner.ts")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--esbuild", required=True)
    a = ap.parse_args()
    META.parent.mkdir(exist_ok=True)
    cmd = [a.esbuild, str(ENTRY), "--bundle", "--platform=node", "--format=cjs", "--target=node22",
           "--legal-comments=inline", f"--outfile={OUT}", f"--metafile={META}", "--log-level=warning",
           "--banner:js=// Built file (tools/build_hexplorers.py): the Beach's runner (AGPL-3.0-only) + Hexplorers' rules "
           "engine by @_a9lim and @treetowntree (Apache-2.0; third_party/hexplorers/LICENSE and NOTICE)."]
    r = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True)
    if r.returncode:
        print(r.stderr or r.stdout)
        return 1
    meta = json.loads(META.read_text(encoding="utf-8"))
    bad = [i for i in meta["inputs"] if not i.replace("\\", "/").startswith(ALLOWED)]
    # esbuild lists an import it dropped because only type names came through it (`import { type X } from './rng'`)
    # as "external". Those are fine only when they point at another engine file; any package name is refused.
    imports = []
    for name, inp in meta["inputs"].items():
        for imp in inp.get("imports", []):
            if not imp.get("external"):
                continue
            target = (ROOT / name).parent.joinpath(imp["path"]).resolve()
            engine = (ROOT / "third_party" / "hexplorers" / "engine").resolve()
            if not imp["path"].startswith(".") or engine not in (target, *target.parents):
                imports.append((name, imp["path"]))
    if bad or imports:
        OUT.unlink(missing_ok=True)
        print("REFUSED: the bundle would hold", bad or imports)
        return 1
    digest = hashlib.sha256(OUT.read_bytes()).hexdigest()
    print(f"{len(meta['inputs'])} files bundled, all from the engine and the runner")
    print(f"{OUT.relative_to(ROOT)}: {OUT.stat().st_size} bytes")
    print(f"ENGINE_SHA256 = \"{digest}\"")
    return 0


if __name__ == "__main__":
    sys.exit(main())
