// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
//
// The one thing the Beach runs of Hexplorers: its rules engine (third_party/hexplorers/engine, Apache-2.0, made by
// @_a9lim and @treetowntree), bundled into one file with this runner. One request in, one answer out, then exit:
// the Beach keeps each game's state itself and starts this fresh for every move, so nothing stays running.
//
// It reads ONE line of JSON on stdin and writes ONE line of JSON on stdout. No files, no network, no timers: Node
// runs it with --permission and no --allow-* flags, so it couldn't touch those if it tried (a security review,
// 11-14). Every answer is {"ok": true, ...} or {"ok": false, "error": "..."}.
//
// Requests:
//   {"op":"new", "names":[...], "bots":[bool...], "points":8, "seed":123, "devCards":false}
//   {"op":"apply", "state":{...}, "player":0, "action":{...}}
//   {"op":"view", "state":{...}, "player":0 | null}       the player's own view, and their legal moves
//   {"op":"events", "events":[...], "player":0 | null}    what that player may know of a move's events
//   {"op":"bot", "state":{...}, "player":2, "memory":{...} | null}

import { applyAction, createGame, legalActions, redactState } from '../../../third_party/hexplorers/engine/index';
import { eventsFor } from '../../../third_party/hexplorers/engine/visibility';
import { botDecide, createBotMemory } from '../../../third_party/hexplorers/engine/ai/index';

const COLORS = ['red', 'blue', 'white', 'orange'];

function answer(o: unknown): void {
  process.stdout.write(JSON.stringify(o) + '\n');
}

function trimmed(state: any): any {
  // A take-back holds the whole previous state (hands and all); the Beach offers no take-backs, so it's dropped.
  state.undo = null;
  return state;
}

function handle(req: any): unknown {
  switch (req && req.op) {
    case 'new': {
      const names: string[] = req.names;
      const bots: boolean[] = req.bots;
      const setups = names.map((name, i) => ({ name: String(name), color: COLORS[i], isBot: !!bots[i] }));
      const { state, events } = createGame(setups, {
        victoryPoints: req.points, seed: req.seed, layout: 'random', friendlyRobber: true,
      });
      if (!req.devCards) state.devDeck = [];          // the gentle game: no development cards to buy
      return { ok: true, state: trimmed(state), events };
    }
    case 'apply': {
      const r = applyAction(req.state, req.player, req.action);
      if (!r.ok) return { ok: false, error: r.error };
      return { ok: true, state: trimmed(r.state), events: r.events };
    }
    case 'view': {
      const viewer = req.player === null ? null : req.player;
      const view = trimmed(redactState(req.state, viewer));
      const legal = viewer === null ? [] : legalActions(req.state, viewer);
      return { ok: true, view, legal };
    }
    case 'events':
      return { ok: true, events: eventsFor(req.events, req.player === null ? null : req.player) };
    case 'bot': {
      const memory = req.memory || createBotMemory();
      const action = botDecide(req.state, req.player, memory, 'easy');
      return { ok: true, action, memory };
    }
    default:
      return { ok: false, error: 'unknown request' };
  }
}

let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk: string) => { input += chunk; });
process.stdin.on('end', () => {
  let out: unknown;
  try {
    out = handle(JSON.parse(input));
  } catch (e) {
    out = { ok: false, error: 'the engine could not answer' };
  }
  answer(out);
});
