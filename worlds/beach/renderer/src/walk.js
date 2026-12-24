// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
// Where a click on the island sends you, and how big the "walking there" ring is drawn. Plain math,
// no three.js, so the tests can run it under Node (tests/test_beach_world.py).
//
// The keeper, 10-26: zoomed in, the ring grew huge and a click aimed off the map, into the sea.
//   - three.js picks hidden things too, so a click on the sky or the far water landed on the
//     invisible walls at the world's edge (up to 30 high) and walked you out to them. The viewer
//     now skips anything hidden (index.js, pick).
//   - A click on the water walked you into it. Now it walks you to the nearest sand instead, apart
//     from the water right beside the pier (stepping off the pier's end is part of the island).
//   - The ring was a fixed size on the sand, so with the camera close it filled the screen. Closer
//     than MARKER_FULL_SIZE_AT it now keeps the size it has from there; farther, nothing changed.

export const SHORE_MARGIN = 1          // how far inside the sand's edge a click on the water lands
export const PIER_REACH = 3            // water this close to the pier's planks is walked into as clicked
export const MARKER_FULL_SIZE_AT = 18  // a normal view is farther than this from where you click

// A shape is the top of a piece of sand or a plank, seen from above:
//   { kind: 'box', x, z, sx, sz, top }  or  { kind: 'disc', x, z, r, top }

// Is (x, z) over the shape, grown by `grow` all round?
export function overShape (s, x, z, grow = 0) {
  if (s.kind === 'disc') return Math.hypot(x - s.x, z - s.z) <= s.r + grow
  return Math.abs(x - s.x) <= s.sx / 2 + grow && Math.abs(z - s.z) <= s.sz / 2 + grow
}

// The point of the shape, shrunk by `margin` all round, nearest to (x, z).
export function nearestOnShape (s, x, z, margin = 0) {
  if (s.kind === 'disc') {
    const r = Math.max(0, s.r - margin)
    const dx = x - s.x
    const dz = z - s.z
    const d = Math.hypot(dx, dz)
    if (d <= r) return { x, z }
    return { x: s.x + (dx / d) * r, z: s.z + (dz / d) * r }
  }
  const hx = Math.max(0, s.sx / 2 - margin)
  const hz = Math.max(0, s.sz / 2 - margin)
  return { x: Math.min(s.x + hx, Math.max(s.x - hx, x)), z: Math.min(s.z + hz, Math.max(s.z - hz, z)) }
}

// Where to walk for a click at `point` ({x, y, z}). `water` says the click hit the water (the
// shallows or the open sea). Anything else (sand, the pier, a step, the dune) is walked to as
// clicked. With no sand known (another world, or not drawn yet) the click is used as it is.
export function landingSpot (point, water, sands, planks = []) {
  if (!point) return null
  if (!water) return { x: point.x, y: point.y, z: point.z }
  if (planks.some(p => overShape(p, point.x, point.z, PIER_REACH))) return { x: point.x, y: point.y, z: point.z }
  if (!sands || sands.length === 0) return { x: point.x, y: point.y, z: point.z }
  let best = null
  let bestD = Infinity
  for (const s of sands) {
    const q = nearestOnShape(s, point.x, point.z, SHORE_MARGIN)
    const d = Math.hypot(q.x - point.x, q.z - point.z)
    if (d < bestD) { bestD = d; best = { x: q.x, y: s.top, z: q.z } }
  }
  return best
}

// How much to shrink the ring when the camera is `distance` from it.
export function markerScale (distance) {
  if (!Number.isFinite(distance) || distance <= 0) return 1
  return Math.min(1, Math.max(0.02, distance / MARKER_FULL_SIZE_AT))
}
