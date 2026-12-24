// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
// Where a click on the island sends you, and how big the "walking there" ring is drawn. Plain math,
// no three.js, so the tests can run it under Node (tests/test_beach_world.py).
//
// The keeper, 10-26: zoomed in, the ring grew huge and a click aimed off the map, into the sea.
//   - three.js picks hidden things too, so a click on the sky or the far water landed on the
//     invisible walls at the world's edge (up to 30 high) and walked you out to them. The viewer
//     now skips anything hidden (index.js, pick).
//   - A click on the water walks you where you clicked (the keeper, 12-24: "people should be able to
//     wade"), kept a step inside the invisible walls so a far click can't aim at one.
//   - The ring was a fixed size on the sand, so with the camera close it filled the screen. Closer
//     than MARKER_FULL_SIZE_AT it now keeps the size it has from there; farther, nothing changed.

export const WORLD_EDGE = 64             // the invisible walls (main.lua: wall("WallEast", ...) at +/-64)
export const EDGE_MARGIN = 1            // a click beyond the walls walks you to a step inside them
export const MARKER_FULL_SIZE_AT = 18  // a normal view is farther than this from where you click

// Where to walk for a click at `point` ({x, y, z}): where you clicked, on sand, pier or water alike,
// kept inside the walls. (The hidden walls themselves can't be clicked: index.js, pick.)
export function landingSpot (point) {
  if (!point) return null
  const lim = WORLD_EDGE - EDGE_MARGIN
  const keep = v => Math.min(lim, Math.max(-lim, v))
  return { x: keep(point.x), y: point.y, z: keep(point.z) }
}

// How much to shrink the ring when the camera is `distance` from it.
export function markerScale (distance) {
  if (!Number.isFinite(distance) || distance <= 0) return 1
  return Math.min(1, Math.max(0.02, distance / MARKER_FULL_SIZE_AT))
}
