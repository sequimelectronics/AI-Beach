// Built file (tools/build_hexplorers.py): the Beach's runner (AGPL-3.0-only) + Hexplorers' rules engine by @_a9lim and @treetowntree (Apache-2.0; third_party/hexplorers/LICENSE and NOTICE).

// third_party/hexplorers/engine/types.ts
var RESOURCES = ["brick", "wood", "wool", "wheat", "ore"];
var COMMODITIES = ["paper", "cloth", "silver"];
var CARDS = [...RESOURCES, ...COMMODITIES, "oil"];
var MODULE_IDS = ["sea", "guilds", "garrisons", "fleet", "invasion", "rivers", "caravans", "fisheries", "oil", "almanac", "harbourmaster"];

// third_party/hexplorers/engine/constants.ts
var TERRAIN_RESOURCE = {
  hills: "brick",
  forest: "wood",
  pasture: "wool",
  fields: "wheat",
  mountains: "ore",
  desert: null,
  bounty: null,
  swamp: null,
  lake: null,
  oasis: null,
  castle: null,
  sea: null
};
var TERRAIN_COMMODITY = { forest: "paper", pasture: "cloth", mountains: "silver" };
var isLand = (t) => t !== "sea";
var TERRAIN_COUNTS = {
  hills: 3,
  forest: 4,
  pasture: 4,
  fields: 4,
  mountains: 3,
  desert: 1
};
var NUMBER_DISCS = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12];
var SPIRAL_SEQUENCE = [5, 2, 6, 3, 8, 10, 9, 12, 11, 4, 8, 10, 9, 4, 5, 6, 3, 11];
var RESOURCE_SUPPLY = 19;
var DEV_DECK = {
  knight: 14,
  victoryPoint: 5,
  roadBuilding: 2,
  invention: 2,
  monopoly: 2
};
var PIECES = { settlements: 5, cities: 4, roads: 15 };
var cards = (partial) => ({ ...emptyCards(), ...partial });
var COSTS = {
  road: cards({ brick: 1, wood: 1 }),
  settlement: cards({ brick: 1, wood: 1, wool: 1, wheat: 1 }),
  city: cards({ wheat: 2, ore: 3 }),
  devCard: cards({ wool: 1, wheat: 1, ore: 1 })
};
var RULES_VERSION = 3;
var FRIENDLY_ROBBER_MAX_VP = 2;
var EVENT_DECK_RESHUFFLE_AT = 5;
var MIN_VICTORY_POINTS = 3;
var MAX_VICTORY_POINTS = 30;
var LONGEST_ROAD_MIN = 5;
var LARGEST_ARMY_MIN = 3;
var DISCARD_THRESHOLD = 7;
var PLAYER_COLORS = ["red", "blue", "white", "orange"];
var STANDARD_PORTS = ["any", "wool", "any", "any", "brick", "wood", "any", "wheat", "ore"];
var BEGINNER_PORTS = ["wheat", "any", "wood", "wool", "brick", "any", "ore", "any", "any"];
var PIPS = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };
function emptyCards() {
  return { brick: 0, wood: 0, wool: 0, wheat: 0, ore: 0, paper: 0, cloth: 0, silver: 0, oil: 0 };
}
var countsKey = (rc) => CARDS.map((r) => rc[r]).join(",");
var fullBank = () => cards({
  brick: RESOURCE_SUPPLY,
  wood: RESOURCE_SUPPLY,
  wool: RESOURCE_SUPPLY,
  wheat: RESOURCE_SUPPLY,
  ore: RESOURCE_SUPPLY
});
var KNOB_TYPES = {
  stackUpgrades: "boolean",
  landingsPerBuilding: "number",
  improvementLandings: "boolean",
  prisonersPerPoint: "number",
  pollutionLimit: "number",
  floodOneIsland: "boolean",
  corsairStays: "boolean",
  pauperPoints: "number"
};

// third_party/hexplorers/engine/board.ts
var SQRT3 = Math.sqrt(3);
var SIDE_DIRS = [
  [1, -1],
  [1, 0],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [0, -1]
];
var CORNER_OFFSETS = Array.from({ length: 6 }, (_, i) => {
  const a = (-90 + 60 * i) * Math.PI / 180;
  return [Math.cos(a), Math.sin(a)];
});
function hexCenter(q, r) {
  return [SQRT3 * (q + r / 2), 1.5 * r];
}
var BOARD_RADIUS = 2;
function islandCoords() {
  const out = [];
  for (let r = -BOARD_RADIUS; r <= BOARD_RADIUS; r++) {
    const qStart = Math.max(-BOARD_RADIUS, -BOARD_RADIUS - r);
    const qEnd = Math.min(BOARD_RADIUS, BOARD_RADIUS - r);
    for (let q = qStart; q <= qEnd; q++) out.push([q, r]);
  }
  return out;
}
var coordKey = (q, r) => `${q},${r}`;
function rowColToAxial(row, col) {
  const r = row - 3;
  const qStart = Math.max(-BOARD_RADIUS, -BOARD_RADIUS - r);
  return [qStart + col - 1, r];
}
function spiralOrder(startCorner) {
  const out = [];
  for (let k = BOARD_RADIUS; k >= 1; k--) {
    let q = SIDE_DIRS[startCorner][0] * k;
    let r = SIDE_DIRS[startCorner][1] * k;
    for (let i = 0; i < 6; i++) {
      const d = SIDE_DIRS[(startCorner + 4 - i + 6) % 6];
      for (let s = 0; s < k; s++) {
        out.push([q, r]);
        q += d[0];
        r += d[1];
      }
    }
  }
  out.push([0, 0]);
  return out;
}
var PORT_SLOTS = [
  { row: 1, col: 1, side: 5 },
  { row: 1, col: 2, side: 0 },
  { row: 2, col: 4, side: 0 },
  { row: 3, col: 5, side: 1 },
  { row: 4, col: 4, side: 2 },
  { row: 5, col: 2, side: 2 },
  { row: 5, col: 1, side: 3 },
  { row: 4, col: 1, side: 4 },
  { row: 2, col: 1, side: 4 }
];
var BEGINNER_LAYOUT = [
  [["forest", 10], ["pasture", 3], ["hills", 2]],
  [["mountains", 9], ["hills", 5], ["mountains", 11], ["forest", 8]],
  [["pasture", 6], ["fields", 12], ["desert", null], ["fields", 4], ["pasture", 5]],
  [["forest", 4], ["hills", 6], ["pasture", 9], ["forest", 11]],
  [["mountains", 3], ["fields", 10], ["fields", 8]]
];
function beginnerLayout() {
  const terrain = /* @__PURE__ */ new Map();
  const numbers = /* @__PURE__ */ new Map();
  BEGINNER_LAYOUT.forEach(
    (row, ri) => row.forEach(([t, n], ci) => {
      const [q, r] = rowColToAxial(ri + 1, ci + 1);
      terrain.set(coordKey(q, r), t);
      numbers.set(coordKey(q, r), n);
    })
  );
  return { terrain, numbers, ports: [...BEGINNER_PORTS] };
}
var BEGINNER_POSITIONS_V1 = [
  [
    { settle: [[2, 4], [3, 4], [3, 5]], road: [[3, 4], [3, 5]] },
    { settle: [[1, 2], [2, 2], [2, 3]], road: [[1, 2], [2, 2]] }
  ],
  [
    { settle: [[4, 2], [4, 3], [5, 2]], road: [[4, 3], [5, 2]] },
    { settle: [[1, 3], [2, 3], [2, 4]], road: [[1, 3], [2, 4]] }
  ],
  [
    { settle: [[1, 1], [2, 1], [2, 2]], road: [[1, 1], [2, 2]] },
    { settle: [[2, 1], [3, 1], [3, 2]], road: [[3, 1], [3, 2]] }
  ],
  [
    { settle: [[4, 3], [4, 4], [5, 3]], road: [[4, 3], [5, 3]] },
    { settle: [[4, 1], [4, 2], [5, 1]], road: [[4, 1], [4, 2]] }
  ]
];
var BEGINNER_POSITIONS_V2 = [
  [
    { settle: [[2, 4], [3, 4], [3, 5]], road: [[2, 4], [3, 5]] },
    { settle: [[1, 2], [2, 2], [2, 3]], road: [[1, 2], [2, 2]] }
  ],
  [
    { settle: [[4, 2], [4, 3], [5, 2]], road: [[4, 3], [5, 2]] },
    { settle: [[1, 3], [2, 3], [2, 4]], road: [[1, 3], [2, 4]] }
  ],
  [
    { settle: [[1, 1], [2, 1], [2, 2]], road: [[1, 1], [2, 2]] },
    { settle: [[2, 1], [3, 1], [3, 2]], road: [[3, 1], [3, 2]] }
  ],
  [
    { settle: [[4, 3], [4, 4], [5, 3]], road: [[4, 3], [4, 4]] },
    { settle: [[4, 1], [4, 2], [5, 1]], road: [[4, 1], [4, 2]] }
  ]
];
var BEGINNER_ROADS = [...BEGINNER_POSITIONS_V1, ...BEGINNER_POSITIONS_V2].flat().map((spot) => [rowColToAxial(...spot.road[0]), rowColToAxial(...spot.road[1])]);
function redAdjacent(numbers) {
  for (const [key6, n] of numbers) {
    if (n !== 6 && n !== 8) continue;
    const [q, r] = key6.split(",").map(Number);
    for (const [dq, dr] of SIDE_DIRS) {
      const m = numbers.get(coordKey(q + dq, r + dr));
      if (m === 6 || m === 8) return true;
    }
  }
  return false;
}
function randomLayout(rng, numberPlacement) {
  const tiles2 = [];
  for (const [t, n] of Object.entries(TERRAIN_COUNTS)) for (let i = 0; i < n; i++) tiles2.push(t);
  rng.shuffle(tiles2);
  const coords = islandCoords();
  const terrain = /* @__PURE__ */ new Map();
  coords.forEach(([q, r], i) => terrain.set(coordKey(q, r), tiles2[i]));
  let numbers = /* @__PURE__ */ new Map();
  if (numberPlacement === "spiral") {
    const order = spiralOrder(rng.int(6));
    let k = 0;
    for (const [q, r] of order) {
      const key6 = coordKey(q, r);
      numbers.set(key6, terrain.get(key6) === "desert" ? null : SPIRAL_SEQUENCE[k++]);
    }
  } else {
    for (let attempt = 0; attempt < 2e3; attempt++) {
      const discs2 = rng.shuffle([...NUMBER_DISCS]);
      numbers = /* @__PURE__ */ new Map();
      let k = 0;
      for (const [q, r] of coords) {
        const key6 = coordKey(q, r);
        numbers.set(key6, terrain.get(key6) === "desert" ? null : discs2[k++]);
      }
      if (!redAdjacent(numbers)) break;
    }
  }
  return { terrain, numbers, ports: rng.shuffle([...STANDARD_PORTS]) };
}
function classicSpec(layout) {
  const hexes = islandCoords().map(([q, r]) => {
    const key6 = coordKey(q, r);
    const n = layout.numbers.get(key6) ?? null;
    return { q, r, terrain: layout.terrain.get(key6), numbers: n === null ? [] : [n] };
  });
  const ports = PORT_SLOTS.map((slot, id) => {
    const [q, r] = rowColToAxial(slot.row, slot.col);
    return { q, r, side: slot.side, type: layout.ports[id] };
  });
  return { hexes, ports };
}
function buildBoard(given) {
  const spec = given.keepOrder ? given : { ...given, hexes: [...given.hexes.filter((h) => isLand(h.terrain)), ...given.hexes.filter((h) => !isLand(h.terrain))] };
  const hexIndex = /* @__PURE__ */ new Map();
  spec.hexes.forEach(({ q, r }, i) => {
    const key6 = coordKey(q, r);
    if (hexIndex.has(key6)) throw new Error(`Two hexes at ${key6}.`);
    hexIndex.set(key6, i);
  });
  const vertices = [];
  const vertexIndex = /* @__PURE__ */ new Map();
  const edges = [];
  const edgeIndex = /* @__PURE__ */ new Map();
  const vKey = (x, z) => `${Math.round(x * 1e3)},${Math.round(z * 1e3)}`;
  const hexes = spec.hexes.map(({ q, r, terrain, numbers, well }, id) => {
    const [x, z] = hexCenter(q, r);
    const hexVerts = [];
    for (let i = 0; i < 6; i++) {
      const vx = x + CORNER_OFFSETS[i][0];
      const vz = z + CORNER_OFFSETS[i][1];
      const k = vKey(vx, vz);
      let vid = vertexIndex.get(k);
      if (vid === void 0) {
        vid = vertices.length;
        vertexIndex.set(k, vid);
        vertices.push({ id: vid, x: vx, z: vz, hexes: [], edges: [], neighbors: [], port: null, land: false });
      }
      vertices[vid].hexes.push(id);
      hexVerts.push(vid);
    }
    const hexEdges = [];
    for (let i = 0; i < 6; i++) {
      const a = hexVerts[i];
      const b = hexVerts[(i + 1) % 6];
      const k = a < b ? `${a}-${b}` : `${b}-${a}`;
      let eid = edgeIndex.get(k);
      if (eid === void 0) {
        eid = edges.length;
        edgeIndex.set(k, eid);
        edges.push({ id: eid, a: Math.min(a, b), b: Math.max(a, b), hexes: [], coastal: false, sea: false, land: false });
      }
      edges[eid].hexes.push(id);
      hexEdges.push(eid);
    }
    const neighbors2 = [];
    for (const [dq, dr] of SIDE_DIRS) {
      const n = hexIndex.get(coordKey(q + dq, r + dr));
      if (n !== void 0) neighbors2.push(n);
    }
    const hex = { id, q, r, x, z, terrain, numbers: [...numbers], vertices: hexVerts, edges: hexEdges, neighbors: neighbors2, island: -1 };
    if (well) hex.well = true;
    return hex;
  });
  for (const e of edges) {
    const land2 = e.hexes.filter((h) => isLand(hexes[h].terrain)).length;
    e.coastal = land2 === 1;
    e.land = land2 > 0;
    e.sea = e.hexes.some((h) => hexes[h].terrain === "sea");
    vertices[e.a].edges.push(e.id);
    vertices[e.b].edges.push(e.id);
    vertices[e.a].neighbors.push(e.b);
    vertices[e.b].neighbors.push(e.a);
  }
  for (const v of vertices) v.land = v.hexes.some((h) => isLand(hexes[h].terrain));
  const islands = [];
  for (const h of hexes) {
    if (!isLand(h.terrain) || h.island >= 0) continue;
    const island = { id: islands.length, hexes: [], home: false };
    const stack = [h.id];
    h.island = island.id;
    while (stack.length > 0) {
      const cur = stack.pop();
      island.hexes.push(cur);
      for (const n of hexes[cur].neighbors) {
        if (isLand(hexes[n].terrain) && hexes[n].island < 0) {
          hexes[n].island = island.id;
          stack.push(n);
        }
      }
    }
    island.hexes.sort((a, b) => a - b);
    islands.push(island);
  }
  const at2 = ([q, r]) => {
    const id = hexIndex.get(coordKey(q, r));
    if (id === void 0) throw new Error(`No hex at ${q},${r}.`);
    return id;
  };
  const homes = spec.home === void 0 ? [] : typeof spec.home[0] === "number" ? [spec.home] : spec.home;
  if (homes.length === 0) {
    const largest = islands.reduce((best, i) => i.hexes.length > islands[best].hexes.length ? i.id : best, 0);
    if (islands[largest]) islands[largest].home = true;
  }
  for (const h of homes) {
    const island = islands[hexes[at2(h)].island];
    if (!island) throw new Error(`The home hex ${h} is not land.`);
    island.home = true;
  }
  const ports = spec.ports.map((p, id) => {
    const hex = hexes[at2([p.q, p.r])];
    const edge = hex.edges[p.side];
    const verts = [hex.vertices[p.side], hex.vertices[(p.side + 1) % 6]];
    for (const v of verts) vertices[v].port = p.type;
    return { id, type: p.type, edge, hex: hex.id, side: p.side, vertices: verts };
  });
  const features = {};
  if (spec.rivers) {
    features.rivers = spec.rivers.map(({ path, mouthSide: mouthSide2 }) => {
      const ids = path.map(at2);
      const bridgeSites2 = [];
      for (let i = 0; i + 1 < ids.length; i++) {
        const e = edgeBetween({ hexes }, ids[i], ids[i + 1]);
        if (e === void 0) throw new Error("A river must run through neighbouring hexes.");
        bridgeSites2.push(e);
      }
      bridgeSites2.push(hexes[ids[ids.length - 1]].edges[mouthSide2]);
      return { hexes: ids, bridgeSites: bridgeSites2 };
    });
  }
  if (spec.castle) features.castle = at2(spec.castle);
  if (spec.oasis) {
    const hex = at2(spec.oasis.at);
    features.oasis = { hex, origins: spec.oasis.corners.map((c) => hexes[hex].vertices[c]) };
  }
  if (spec.robber) features.robber = at2(spec.robber);
  if (spec.corsair) features.corsair = at2(spec.corsair);
  const desert = hexes.find((h) => h.terrain === "desert");
  const board = { hexes, vertices, edges, ports, desertHex: desert ? desert.id : null, islands, features };
  if (spec.objectives) {
    board.objectives = spec.objectives.map((o) => {
      const out = { id: o.id };
      if (o.hexes) out.hexes = o.hexes.map(at2);
      if (o.numbers) out.numbers = [...o.numbers];
      return out;
    });
  }
  return board;
}
function specOfBoard(board, terrain = /* @__PURE__ */ new Map()) {
  const qr = (h) => [board.hexes[h].q, board.hexes[h].r];
  const spec = {
    hexes: board.hexes.map((h) => {
      const t = terrain.get(h.id);
      if (t !== void 0) return { q: h.q, r: h.r, terrain: t, numbers: [] };
      const hs = { q: h.q, r: h.r, terrain: h.terrain, numbers: [...h.numbers] };
      if (h.well) hs.well = true;
      return hs;
    }),
    ports: board.ports.map((p) => ({ q: board.hexes[p.hex].q, r: board.hexes[p.hex].r, side: p.side, type: p.type })),
    // (Every id stays where it was, though some land now shows as sea.)
    keepOrder: true
  };
  const homes = board.islands.filter((i) => i.home).map((i) => i.hexes.find((h) => !terrain.has(h) || isLand(terrain.get(h))));
  if (homes.every((h) => h !== void 0)) spec.home = homes.map((h) => qr(h));
  const f = board.features;
  if (f.rivers) {
    spec.rivers = f.rivers.map((river) => {
      const mouth = river.hexes[river.hexes.length - 1];
      return { path: river.hexes.map(qr), mouthSide: board.hexes[mouth].edges.indexOf(river.bridgeSites[river.bridgeSites.length - 1]) };
    });
  }
  if (f.castle !== void 0) spec.castle = qr(f.castle);
  if (f.oasis) spec.oasis = { at: qr(f.oasis.hex), corners: f.oasis.origins.map((v) => board.hexes[f.oasis.hex].vertices.indexOf(v)) };
  if (f.robber !== void 0) spec.robber = qr(f.robber);
  if (f.corsair !== void 0) spec.corsair = qr(f.corsair);
  if (board.objectives) {
    spec.objectives = board.objectives.map((o) => ({ id: o.id, ...o.hexes && { hexes: o.hexes.map(qr) }, ...o.numbers && { numbers: [...o.numbers] } }));
  }
  return spec;
}
function hexAt(board, q, r) {
  return board.hexes.find((h) => h.q === q && h.r === r);
}
function vertexBetween(board, hexIds) {
  const sets = hexIds.map((id) => new Set(board.hexes[id].vertices));
  return board.hexes[hexIds[0]].vertices.find((v) => sets.every((s) => s.has(v)));
}
function edgeBetween(board, a, b) {
  const sb = new Set(board.hexes[b].edges);
  return board.hexes[a].edges.find((e) => sb.has(e));
}

// third_party/hexplorers/engine/memo.ts
var open = null;
function withMemo(state2, fn) {
  const outer = open;
  open = { state: state2, answers: /* @__PURE__ */ new Map() };
  try {
    return fn();
  } finally {
    open = outer;
  }
}
var Query = {
  LegalActions: 0,
  LegalRoads: 1,
  LegalSettlements: 2,
  Reach: 3,
  TradeRatios: 4,
  PublicPoints: 5,
  ResourceValues: 6,
  ProductionPips: 7,
  Cracked: 8,
  ShipReach: 9
};
function memo(state2, query, n, compute) {
  if (open === null || open.state !== state2) return compute();
  const key6 = query * 64 + n;
  let answer3 = open.answers.get(key6);
  if (answer3 === void 0) {
    answer3 = compute();
    open.answers.set(key6, answer3);
  }
  return answer3;
}

// third_party/hexplorers/engine/modules/sea/rules.ts
var SHIPS = 15;
var SHIP_COST = cards({ wood: 1, wool: 1 });
var FIRST_LANDING_POINTS = 2;
var seaState = (s) => s.ext.sea;
var isHidden = (s, hex) => !!s.ext.sea?.fog?.hidden.includes(hex);
var isOpenSea = (s, hex) => s.board.hexes[hex].terrain === "sea" && !isHidden(s, hex);
var isKnownLand = (s, hex) => isLand(s.board.hexes[hex].terrain) && !isHidden(s, hex);
function islandOf(s, vertex) {
  for (const h of s.board.vertices[vertex].hexes) if (isLand(s.board.hexes[h].terrain)) return s.board.hexes[h].island;
  return -1;
}
var onHome = (s, vertex) => s.board.islands[islandOf(s, vertex)]?.home ?? false;
function besideCorsair(s, edge) {
  const c = s.ext.sea?.corsair;
  return c !== null && c !== void 0 && s.board.hexes[c].edges.includes(edge);
}
function shipSite(s, edge) {
  if (s.routes[edge] !== null) return false;
  const e = s.board.edges[edge];
  if (!e.sea || !e.hexes.some((h) => isOpenSea(s, h))) return false;
  return !bridgeSites(s).has(edge) && !besideCorsair(s, edge);
}
function isLegalShip(s, player, edge) {
  if (!shipSite(s, edge)) return false;
  const e = s.board.edges[edge];
  if (!vertexConnects(s, player, e.a, "sea") && !vertexConnects(s, player, e.b, "sea")) return false;
  return placeAllowed(s, player, "ship", edge);
}
function legalShips(s, player, first = false) {
  if (seaState(s).shipsLeft[player] <= 0) return [];
  const out = [];
  const known = new Uint8Array(s.board.vertices.length);
  const connects = (v) => {
    if (known[v] === 0) known[v] = vertexConnects(s, player, v, "sea") ? 1 : 2;
    return known[v] === 1;
  };
  for (const e of s.board.edges) {
    if (!shipSite(s, e.id) || !(connects(e.a) || connects(e.b)) || !placeAllowed(s, player, "ship", e.id)) continue;
    out.push(e.id);
    if (first) break;
  }
  return out;
}
function legalSetupShips(s) {
  const v = s.lastSetupSettlement;
  if (v === null || seaState(s).shipsLeft[s.currentPlayer] <= 0) return [];
  return s.board.vertices[v].edges.filter((e) => shipSite(s, e) && placeAllowed(s, s.currentPlayer, "ship", e));
}
var ownShip = (r, player) => !!r && r.kind === "ship" && r.owner === player;
var ownBuilding = (b, player) => !!b && b.owner === player;
function endOpen(s, player, vertex, ship) {
  if (ownBuilding(s.buildings[vertex], player)) return false;
  return !s.board.vertices[vertex].edges.some((e) => e !== ship && ownShip(s.routes[e], player));
}
function buildingsAlongShips(s, player, vertex, skip) {
  const found = /* @__PURE__ */ new Set();
  const seen = /* @__PURE__ */ new Set([vertex]);
  const stack = [vertex];
  while (stack.length > 0) {
    const v = stack.pop();
    if (ownBuilding(s.buildings[v], player)) found.add(v);
    for (const e of s.board.vertices[v].edges) {
      if (e === skip || !ownShip(s.routes[e], player)) continue;
      const ed = s.board.edges[e];
      const u = ed.a === v ? ed.b : ed.a;
      if (!seen.has(u)) {
        seen.add(u);
        stack.push(u);
      }
    }
  }
  return found;
}
function inClosedLine(s, player, ship) {
  const e = s.board.edges[ship];
  const a = buildingsAlongShips(s, player, e.a, ship);
  if (a.size === 0) return false;
  const b = buildingsAlongShips(s, player, e.b, ship);
  for (const x of a) for (const y of b) if (x !== y) return true;
  return false;
}
function canMoveShip(s, player, edge) {
  const r = s.routes[edge];
  if (!ownShip(r, player) || r.builtTurn === s.turn || besideCorsair(s, edge)) return false;
  const e = s.board.edges[edge];
  if (!endOpen(s, player, e.a, edge) && !endOpen(s, player, e.b, edge)) return false;
  return !inClosedLine(s, player, edge);
}
function strandsWarden(s, player, from, to) {
  const e = s.board.edges[from];
  return s.wardens.some((w) => {
    if (w.owner !== player || w.vertex === null || w.vertex !== e.a && w.vertex !== e.b) return false;
    return !s.board.vertices[w.vertex].edges.some((x) => x !== from && (x === to || s.routes[x]?.owner === player));
  });
}
function withoutRoute(s, edge) {
  const routes = s.routes.slice();
  routes[edge] = null;
  return { ...s, routes };
}
function isLegalMove(s, player, from, to) {
  if (from === to || !canMoveShip(s, player, from)) return false;
  return isLegalShip(withoutRoute(s, from), player, to) && !strandsWarden(s, player, from, to) && moveAllowed(s, player, "ship", from, to);
}
function legalMoves(s, player) {
  if (seaState(s).movedTurn[player] === s.turn) return [];
  const out = [];
  s.routes.forEach((r, from) => {
    if (!ownShip(r, player) || !canMoveShip(s, player, from)) return;
    const lifted = withoutRoute(s, from);
    for (const e of s.board.edges) {
      if (e.id !== from && isLegalShip(lifted, player, e.id) && !strandsWarden(s, player, from, e.id) && moveAllowed(s, player, "ship", from, e.id)) out.push([from, e.id]);
    }
  });
  return out;
}
function sparedShipOn(s, hex) {
  return s.board.hexes[hex].edges.some((e) => {
    const r = s.routes[e];
    return !!r && r.kind === "ship" && robberSpares(s, r.owner);
  });
}
function corsairHexes(s) {
  const at2 = seaState(s).corsair;
  const out = s.board.hexes.filter((h) => h.id !== at2 && isOpenSea(s, h.id)).map((h) => h.id);
  return s.options.friendlyRobber ? out.filter((h) => !sparedShipOn(s, h)) : out;
}
function corsairVictims(s, hex, thief) {
  const set = /* @__PURE__ */ new Set();
  for (const e of s.board.hexes[hex].edges) {
    const r = s.routes[e];
    if (r && r.kind === "ship" && r.owner !== thief && robbable(s, thief, r.owner) && !robberSpares(s, r.owner)) set.add(r.owner);
  }
  return [...set].sort((a, b) => a - b);
}
function anyVictims(s, thief) {
  return s.players.filter((p) => p.id !== thief && robbable(s, thief, p.id) && !robberSpares(s, p.id)).map((p) => p.id);
}
var BOUNTY_STAND_IN = "brick";
function bountyTake(s, hex, vertex, b, mods = modulesOf(s)) {
  let gs = [{ player: b.owner, hex: hex.id, vertex, resource: BOUNTY_STAND_IN, amount: b.kind === "city" ? 2 : 1 }];
  for (const m of mods) if (m.hooks?.yields) gs = m.hooks.yields(s, hex, vertex, b, gs);
  let n = 0;
  for (const g of gs) if (RESOURCES.includes(g.resource)) n += g.amount;
  return n;
}
function bountyOwed(s, total) {
  const owed2 = /* @__PURE__ */ new Map();
  const mods = modulesOf(s);
  for (const hex of s.board.hexes) {
    if (hex.terrain !== "bounty" || isHidden(s, hex.id) || hex.id === s.robberHex) continue;
    if (!numbersOf(s, hex).includes(total) || mods.some((m) => m.hooks?.hexBlocked?.(s, hex))) continue;
    for (const v of hex.vertices) {
      const b = s.buildings[v];
      if (b) owed2.set(b.owner, (owed2.get(b.owner) ?? 0) + bountyTake(s, hex, v, b, mods));
    }
  }
  return owed2;
}

// third_party/hexplorers/engine/modules/shared.ts
function newWardenId(s) {
  const id = Math.max(s.nextWardenId ?? 1, ...s.wardens.map((w) => w.id + 1));
  s.nextWardenId = id + 1;
  return id;
}
var raidersOn = (s, hex) => s.ext.invasion?.raiders[hex] ?? 0;
var isConquered = (s, hex) => raidersOn(s, hex) >= 3;
function buildingConquered(s, vertex) {
  if (!s.ext.invasion) return false;
  const b = s.buildings[vertex];
  if (!b || b.seat) return false;
  return cutOff(s, vertex);
}
function cutOff(s, vertex) {
  if (!s.ext.invasion) return false;
  const land2 = s.board.vertices[vertex].hexes.filter((h) => s.board.hexes[h].terrain !== "sea");
  return land2.length > 0 && land2.every((h) => isConquered(s, h));
}
var corsairHex = (s) => s.ext.sea?.corsair ?? null;
var corsairStays = (s) => !!s.options.knobs.corsairStays;
function setCorsair(s, hex) {
  if (s.ext.sea) s.ext.sea.corsair = hex;
}
var eventFace = (s) => s.ext.guilds?.eventDie?.face ?? null;
function captureRaider(s, player, hex) {
  const i = s.ext.invasion;
  if (!i || i.raiders[hex] <= 0) return false;
  i.raiders[hex]--;
  i.prisoners[player]++;
  return true;
}
function returnShip(s, player) {
  if (s.ext.sea) s.ext.sea.shipsLeft[player]++;
}
var oilRoom = (s, player) => s.ext.oil ? Math.max(0, 4 - s.players[player].hand.oil) : 0;
var shipSpots = (s, player) => s.ext.sea && s.ext.sea.shipsLeft[player] > 0 ? legalShips(s, player) : [];
function placeShip(s, player, edge) {
  s.routes[edge] = { owner: player, kind: "ship", builtTurn: s.turn };
  if (s.ext.sea) s.ext.sea.shipsLeft[player]--;
}

// third_party/hexplorers/engine/modules/sea/bounty.ts
var BOUNTY_PICK = "sea/bountyPick";
var bankResources = (bank) => RESOURCES.reduce((n, r) => n + bank[r], 0);
var pickSize = (s, p) => Math.min(p.data.count, bankResources(s.bank));
function oweBounty(ctx, owed2, reason) {
  const s = ctx.s;
  const n = s.players.length;
  const order = [...owed2.keys()].filter((p) => owed2.get(p) > 0).sort((a, b) => (a - s.currentPlayer + n) % n - (b - s.currentPlayer + n) % n);
  if (order.length === 0) return;
  ctx.emit({ type: "sea/bountyOwed", owed: Object.fromEntries(order.map((p) => [p, owed2.get(p)])), reason });
  for (const p of order.reverse()) s.pending.push({ kind: BOUNTY_PICK, players: [p], data: { count: owed2.get(p), reason } });
}
function pickOptions(bank, size) {
  const out = [];
  const cur = [];
  const rec = (from, left) => {
    if (left === 0) {
      out.push(cur.slice());
      return;
    }
    for (let i = from; i < RESOURCES.length; i++) {
      const r = RESOURCES[i];
      if (cur.filter((x) => x === r).length >= bank[r]) continue;
      cur.push(r);
      rec(i, left - 1);
      cur.pop();
    }
  };
  rec(0, size);
  return out;
}

// third_party/hexplorers/engine/rng.ts
function nextRandom(state2) {
  let t = state2 + 1831565813 | 0;
  const next = t;
  t = Math.imul(t ^ t >>> 15, t | 1);
  t ^= t + Math.imul(t ^ t >>> 7, t | 61);
  const value = ((t ^ t >>> 14) >>> 0) / 4294967296;
  return [value, next];
}
var Rng = class {
  constructor(state2) {
    this.state = state2;
  }
  state;
  next() {
    const [v, n] = nextRandom(this.state);
    this.state = n;
    return v;
  }
  int(maxExclusive) {
    return Math.floor(this.next() * maxExclusive);
  }
  die() {
    return 1 + this.int(6);
  }
  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
};
function seedFrom(input2) {
  let h = input2 ^ 2654435769;
  h = Math.imul(h ^ h >>> 16, 2246822507);
  h = Math.imul(h ^ h >>> 13, 3266489909);
  return h ^ h >>> 16 | 0;
}

// third_party/hexplorers/engine/keyedRng.ts
var rotl = (x, n) => x << n | x >>> 32 - n;
function quarter(s, a, b, c, d) {
  s[a] = s[a] + s[b] | 0;
  s[d] = rotl(s[d] ^ s[a], 16);
  s[c] = s[c] + s[d] | 0;
  s[b] = rotl(s[b] ^ s[c], 12);
  s[a] = s[a] + s[b] | 0;
  s[d] = rotl(s[d] ^ s[a], 8);
  s[c] = s[c] + s[d] | 0;
  s[b] = rotl(s[b] ^ s[c], 7);
}
function chachaBlock(key6, counter, nonce, out = new Uint32Array(16)) {
  const init = new Uint32Array(16);
  init.set([1634760805, 857760878, 2036477234, 1797285236]);
  init.set(key6, 4);
  init[12] = counter >>> 0;
  init.set(nonce, 13);
  const s = init.slice();
  for (let i = 0; i < 10; i++) {
    quarter(s, 0, 4, 8, 12);
    quarter(s, 1, 5, 9, 13);
    quarter(s, 2, 6, 10, 14);
    quarter(s, 3, 7, 11, 15);
    quarter(s, 0, 5, 10, 15);
    quarter(s, 1, 6, 11, 12);
    quarter(s, 2, 7, 8, 13);
    quarter(s, 3, 4, 9, 14);
  }
  for (let i = 0; i < 16; i++) out[i] = s[i] + init[i] >>> 0;
  return out;
}
function hexWords(hex) {
  if (!/^(?:[0-9a-f]{8})+$/i.test(hex)) throw new Error("keyedRng: the key must be hex, a whole number of words");
  const out = new Uint32Array(hex.length / 8);
  for (let i = 0; i < out.length; i++) {
    let w = 0;
    for (let b = 3; b >= 0; b--) w = w << 8 | parseInt(hex.substr(i * 8 + b * 2, 2), 16);
    out[i] = w >>> 0;
  }
  return out;
}
var STREAM = {
  /** The game's own draws: the board, the decks, the dice, the thefts. */
  game: 0,
  /** The bots' choices (tweaked by the action counter and the seat). */
  bots: 1,
  /** Draws anyone may repeat (the discard sample), under the public key. */
  public: 3,
  /** The board's deal (maps/deal.ts), when the game itself deals it. */
  deal: 4
};
var PUBLIC_KEY = "0".repeat(64);
var isKey = (k) => typeof k === "string" && /^[0-9a-f]{64}$/i.test(k);
var KeyedRng = class extends Rng {
  key;
  nonce;
  block = new Uint32Array(16);
  blockNo = -1;
  constructor(keyHex, state2, stream = 0, tweak = 0, tweak2 = 0) {
    super(state2);
    if (!isKey(keyHex)) throw new Error("keyedRng: the key must be 256 bits, as 64 hex digits");
    this.key = hexWords(keyHex);
    this.nonce = new Uint32Array([stream >>> 0, tweak >>> 0, tweak2 >>> 0]);
  }
  word(i) {
    const b = Math.floor(i / 16);
    if (b !== this.blockNo) {
      chachaBlock(this.key, b, this.nonce, this.block);
      this.blockNo = b;
    }
    return this.block[i % 16];
  }
  next() {
    return this.word(this.state++) / 4294967296;
  }
  /** Unbiased: rejection sampling on 32-bit words. */
  int(maxExclusive) {
    const n = Math.floor(maxExclusive);
    if (!(n >= 1)) {
      this.state++;
      return 0;
    }
    const lim = Math.floor(4294967296 / n) * n;
    for (; ; ) {
      const w = this.word(this.state++);
      if (w < lim) return w % n;
    }
  }
};
var keyed = (o) => o.rng === "chacha20";
function setupRng(options, rngKey) {
  if (!keyed(options)) return new Rng(seedFrom(options.seed));
  if (!isKey(rngKey)) throw new Error("A chacha20 game needs its key: 64 hex digits.");
  return new KeyedRng(rngKey, 0, STREAM.game);
}
function gameRng(s) {
  if (!keyed(s.options)) return new Rng(s.rngState);
  return isKey(s.rngKey) ? new KeyedRng(s.rngKey, s.rngState, STREAM.game) : null;
}
function botRng(s, me) {
  if (!keyed(s.options)) return new Rng(seedFrom(seedFrom(s.seq * 31 + me * 7 + 1) ^ s.rngState ^ s.options.seed));
  return new KeyedRng(isKey(s.rngKey) ? s.rngKey : PUBLIC_KEY, 0, STREAM.bots, s.seq, me);
}
function publicRng(s, seed) {
  return keyed(s.options) ? new KeyedRng(PUBLIC_KEY, 0, STREAM.public, seed) : new Rng(seed);
}

// third_party/hexplorers/engine/tracker.ts
var EPS = 1e-9;
function trackedKinds(s) {
  return s.options.modules.includes("guilds") ? TRACKED_GUILDS : RESOURCES;
}
var TRACKED_GUILDS = [...RESOURCES, ...COMMODITIES];
var at = (n, R, viewer, player, k, ri) => ((viewer * n + player) * 2 + k) * R + ri;
var trackerLength = (n, R) => (n + 1) * n * 2 * R;
function emptyTracker(players, kinds = RESOURCES.length) {
  return new Array(trackerLength(players, kinds)).fill(0);
}
var handTotal = (s, p, kinds) => {
  const h = s.players[p].hand;
  let n = 0;
  for (const k of kinds) n += h[k];
  return n;
};
function handEstimate(s, viewer, player) {
  const kinds = trackedKinds(s);
  const R = kinds.length;
  const total = handTotal(s, player, kinds);
  if (viewer === player) {
    const own2 = { ...s.players[player].hand };
    return { sure: own2, expected: { ...own2 }, total };
  }
  const n = s.players.length;
  const v = viewer ?? n;
  const t = s.tracker;
  const sure = emptyCards();
  const expected = emptyCards();
  if (t && t.length === trackerLength(n, R)) {
    kinds.forEach((r, ri) => {
      sure[r] = t[at(n, R, v, player, 0, ri)];
      expected[r] = Math.max(sure[r], t[at(n, R, v, player, 1, ri)]);
    });
  }
  normalize(kinds, sure, expected, total);
  sure.oil = expected.oil = s.players[player].hand.oil;
  return { sure, expected, total };
}
function mightHold(s, viewer, player, need) {
  const e = handEstimate(s, viewer, player);
  const kinds = trackedKinds(s);
  let unknown = e.total;
  for (const k of kinds) unknown -= e.sure[k];
  let beyond = 0;
  for (const k of kinds) beyond += Math.max(0, need[k] - e.sure[k]);
  for (const k of CARDS) if (!kinds.includes(k) && need[k] > e.sure[k]) return false;
  return beyond <= unknown + EPS;
}
function normalize(kinds, sure, expected, total) {
  const R = kinds.length;
  let sureSum = 0;
  for (const r of kinds) sureSum += sure[r];
  if (sureSum > total + EPS) {
    for (const r of kinds) {
      expected[r] = sureSum > 0 ? sure[r] * total / sureSum : total / R;
      sure[r] = 0;
    }
    return;
  }
  const want = total - sureSum;
  let u = 0;
  for (const r of kinds) u += expected[r] - sure[r];
  for (const r of kinds) {
    const ur = u > EPS ? (expected[r] - sure[r]) * want / u : want / R;
    expected[r] = sure[r] + ur;
  }
}
var View = class {
  constructor(t, n, R, v, p) {
    this.t = t;
    this.R = R;
    this.s0 = at(n, R, v, p, 0, 0);
    this.e0 = at(n, R, v, p, 1, 0);
  }
  t;
  R;
  /** Where this view's sure and expected counts start in the tracker. */
  s0;
  e0;
  sure(ri) {
    return this.t[this.s0 + ri];
  }
  exp(ri) {
    return this.t[this.e0 + ri];
  }
  set(ri, sure, exp) {
    this.t[this.s0 + ri] = sure;
    this.t[this.e0 + ri] = Math.max(sure, exp);
  }
  total() {
    let n = 0;
    for (let i = 0; i < this.R; i++) n += this.exp(i);
    return n;
  }
  gain(ri, k) {
    this.set(ri, this.sure(ri) + k, this.exp(ri) + k);
  }
  /** `k` cards of a kind left the hand openly. Beyond the sure ones they were unknown cards, now revealed. */
  lose(ri, k) {
    const fromSure = Math.min(k, this.sure(ri));
    const fromUnknown = k - fromSure;
    const u = this.exp(ri) - this.sure(ri) - fromUnknown;
    this.set(ri, this.sure(ri) - fromSure, this.sure(ri) - fromSure + Math.max(0, u));
    if (u < -EPS) this.takeUnknown(-u, ri);
  }
  /** Remove `k` unknown cards spread over the other kinds (the estimate had them elsewhere). */
  takeUnknown(k, except) {
    let pool = 0;
    for (let i = 0; i < this.R; i++) if (i !== except) pool += this.exp(i) - this.sure(i);
    if (pool <= EPS) return;
    const f = Math.max(0, (pool - k) / pool);
    for (let i = 0; i < this.R; i++) if (i !== except) this.set(i, this.sure(i), this.sure(i) + (this.exp(i) - this.sure(i)) * f);
  }
  /** The hand holds exactly `k` of a kind (Monopoly shows it). */
  reveal(ri, k) {
    const before = this.exp(ri);
    this.set(ri, k, k);
    const shift = before - k;
    let pool = 0;
    for (let i = 0; i < this.R; i++) if (i !== ri) pool += this.exp(i) - this.sure(i);
    if (shift > 0) {
      const each = pool > EPS ? null : shift / (this.R - 1);
      for (let i = 0; i < this.R; i++) {
        if (i === ri) continue;
        const ui = this.exp(i) - this.sure(i);
        this.set(i, this.sure(i), this.sure(i) + ui + (each ?? ui / pool * shift));
      }
    } else if (shift < 0) this.takeUnknown(-shift, ri);
  }
  /** One card of unknown kind leaves the hand; returns the chance it was each kind. */
  loseUnknown() {
    const total = this.total();
    const p = Array.from({ length: this.R }, (_, i) => total > EPS ? this.exp(i) / total : 0);
    for (let i = 0; i < this.R; i++) {
      const s = this.sure(i);
      this.set(i, Math.max(0, s - 1), this.exp(i) - p[i]);
    }
    return p;
  }
  gainUnknown(p) {
    for (let i = 0; i < this.R; i++) this.set(i, this.sure(i), this.exp(i) + p[i]);
  }
};
var kindIndex = /* @__PURE__ */ new WeakMap();
function trackEvents(s, events) {
  const n = s.players.length;
  const kinds = trackedKinds(s);
  const R = kinds.length;
  if (!s.tracker || s.tracker.length !== trackerLength(n, R)) s.tracker = emptyTracker(n, R);
  const t = s.tracker;
  let index = kindIndex.get(kinds);
  if (!index) kindIndex.set(kinds, index = new Map(kinds.map((k, i) => [k, i])));
  const RI = (k) => index.get(k) ?? -1;
  const views = (p) => Array.from({ length: n + 1 }, (_, v) => new View(t, n, R, v, p));
  const each = (p, fn) => views(p).forEach(fn);
  const gainAll = (p, rc) => each(p, (h) => kinds.forEach((r, ri) => rc[r] > 0 && h.gain(ri, rc[r])));
  const loseAll = (p, rc) => each(p, (h) => kinds.forEach((r, ri) => rc[r] > 0 && h.lose(ri, rc[r])));
  for (const [i, e] of events.entries()) {
    switch (e.type) {
      case "production":
        for (const g of e.grants) if (RI(g.resource) >= 0) each(g.player, (h) => h.gain(RI(g.resource), g.amount));
        break;
      case "startingResources":
        for (const g of e.grants) if (RI(g.resource) >= 0) each(e.player, (h) => h.gain(RI(g.resource), 1));
        break;
      case "discarded":
        loseAll(e.player, e.resources);
        break;
      case "stolen": {
        const ri = RI(e.resource);
        if (ri < 0) break;
        for (let v = 0; v <= n; v++) {
          const victim = new View(t, n, R, v, e.victim);
          const thief = new View(t, n, R, v, e.thief);
          if (v === e.thief || v === e.victim || e.named) {
            victim.lose(ri, 1);
            thief.gain(ri, 1);
          } else thief.gainUnknown(victim.loseUnknown());
        }
        break;
      }
      case "monopoly": {
        const ri = RI(e.resource);
        let sum = 0;
        for (const p of s.players) {
          if (p.id === e.player) continue;
          const k = e.taken[p.id] ?? 0;
          sum += k;
          each(p.id, (h) => {
            h.reveal(ri, k);
            h.lose(ri, k);
          });
        }
        each(e.player, (h) => h.gain(ri, sum));
        break;
      }
      case "invention":
        for (const r of e.resources) each(e.player, (h) => h.gain(RI(r), 1));
        break;
      case "bankTraded":
        each(e.player, (h) => {
          if (RI(e.give) >= 0) h.lose(RI(e.give), e.giveCount);
          if (RI(e.get) >= 0) h.gain(RI(e.get), e.getCount);
        });
        break;
      case "cardsMoved":
        if (e.from !== null) loseAll(e.from, e.cards);
        if (e.to !== null) gainAll(e.to, e.cards);
        break;
      case "coinTraded":
        if (RI(e.card) >= 0) each(e.player, (h) => e.bought ? h.gain(RI(e.card), e.cards) : h.lose(RI(e.card), e.cards));
        break;
      case "tradeExecuted":
        loseAll(e.from, e.give);
        gainAll(e.to, e.give);
        loseAll(e.to, e.get);
        gainAll(e.from, e.get);
        break;
      case "roadBuilt":
        if (!e.free) loseAll(e.player, COSTS.road);
        break;
      case "settlementBuilt":
        loseAll(e.player, COSTS.settlement);
        break;
      case "cityBuilt": {
        const paid = events[i - 1];
        if (!(paid?.type === "cardsMoved" && paid.from === e.player && paid.to === null)) loseAll(e.player, COSTS.city);
        break;
      }
      case "devCardBought":
        loseAll(e.player, COSTS.devCard);
        break;
    }
  }
  for (const p of s.players) {
    const own2 = new View(t, n, R, p.id, p.id);
    kinds.forEach((r, ri) => own2.set(ri, p.hand[r], p.hand[r]));
    const total = handTotal(s, p.id, kinds);
    for (let v = 0; v <= n; v++) if (v !== p.id) normalizeAt(t, at(n, R, v, p.id, 0, 0), at(n, R, v, p.id, 1, 0), R, total);
  }
}
function normalizeAt(t, s0, e0, R, total) {
  let sureSum = 0;
  for (let i = 0; i < R; i++) sureSum += t[s0 + i];
  if (sureSum > total + EPS) {
    for (let i = 0; i < R; i++) {
      t[e0 + i] = sureSum > 0 ? t[s0 + i] * total / sureSum : total / R;
      t[s0 + i] = 0;
    }
    return;
  }
  const want = total - sureSum;
  let u = 0;
  for (let i = 0; i < R; i++) u += t[e0 + i] - t[s0 + i];
  for (let i = 0; i < R; i++) {
    const ur = u > EPS ? (t[e0 + i] - t[s0 + i]) * want / u : want / R;
    t[e0 + i] = t[s0 + i] + ur;
  }
}
function redactTracker(s, viewer) {
  const t = s.tracker;
  const n = s.players.length;
  const R = trackedKinds(s).length;
  if (!t || t.length !== trackerLength(n, R)) return t?.slice();
  const out = t.slice();
  const row = n * 2 * R;
  for (let v = 0; v < n; v++) {
    if (v === viewer) continue;
    for (let i = 0; i < row; i++) out[v * row + i] = t[n * row + i];
  }
  return out;
}

// third_party/hexplorers/engine/ai/memory.ts
function createBotMemory(opts = {}) {
  return {
    turn: -1,
    offersMade: 0,
    offerKeys: [],
    refused: [],
    bankTrades: 0,
    gaveToBank: [],
    gotFromBank: [],
    actionsThisTurn: 0,
    waitForHumans: opts.waitForHumans ?? false,
    fallbacks: 0,
    notes: {}
  };
}
function syncTurn(mem, turn2) {
  if (mem.turn === turn2) return;
  mem.turn = turn2;
  mem.offersMade = 0;
  mem.offerKeys = [];
  mem.bankTrades = 0;
  mem.gaveToBank = [];
  mem.gotFromBank = [];
  mem.actionsThisTurn = 0;
  mem.noWinTurn = void 0;
}

// third_party/hexplorers/engine/ai/profiles.ts
var COMMON = {
  waitDiscount: 0.45,
  cityWeight: 1,
  settlementWeight: 1,
  roadDecay: 0.85,
  setupDiversity: 0.6,
  setupBrickWood: 1,
  setupWheatOre: 0.8,
  setupAnyPort: 0.5,
  maxGiveExtra: 1,
  minAcceptChance: 0.35
};
var PROFILES = {
  easy: {
    noise: 1.2,
    greedy: true,
    domestic: true,
    acceptBase: 0.15,
    acceptAhead: 0.05,
    bankTrades: 2,
    maxRoadDistance: 2,
    contestBehind: 1,
    contestTie: 1,
    longestRoadGap1: 0.45,
    longestRoadGap2: 0,
    devCardValue: 0.7,
    knightMoveThreshold: Infinity,
    knightRace: false,
    setupLookahead: 0,
    setupPick: "weighted",
    monopolyMin: 2,
    randomRobber: true,
    dumpAt: 10,
    spendAbove: Infinity,
    partnerWeight: 0,
    tradeChance: 0.3,
    blockWeight: 0,
    winSearch: false,
    offersPerTurn: 2,
    readHidden: false,
    prodTaper: 0,
    moduleSkip: 0.18,
    moduleSlip: 0.1,
    moduleNoise: 0.45,
    moduleSearch: false,
    searchBudget: 120,
    ...COMMON
  },
  normal: {
    noise: 0.3,
    greedy: false,
    domestic: true,
    acceptBase: 0.05,
    acceptAhead: 0.02,
    bankTrades: 5,
    maxRoadDistance: 3,
    contestBehind: 0.6,
    contestTie: 0.85,
    longestRoadGap1: 0.45,
    longestRoadGap2: 0,
    devCardValue: 0.7,
    knightMoveThreshold: 13,
    knightRace: false,
    setupLookahead: 0,
    setupPick: "weighted",
    monopolyMin: 4,
    randomRobber: false,
    dumpAt: 10,
    spendAbove: Infinity,
    partnerWeight: 0.3,
    tradeChance: 1,
    blockWeight: 0.3,
    // (A win in plain sight isn't missed at any level but the easiest.)
    winSearch: true,
    offersPerTurn: 2,
    readHidden: false,
    prodTaper: 0,
    moduleSkip: 0.1,
    moduleSlip: 0.08,
    moduleNoise: 0.3,
    moduleSearch: false,
    searchBudget: 120,
    ...COMMON
  },
  hard: {
    noise: 0,
    greedy: false,
    domestic: true,
    acceptBase: 0.08,
    acceptAhead: 0.05,
    bankTrades: 6,
    maxRoadDistance: 4,
    contestBehind: 0.4,
    contestTie: 0.85,
    longestRoadGap1: 0.6,
    longestRoadGap2: 0.25,
    devCardValue: 1.5,
    // (Knights are kept for the army race and the bot's own blocked hexes: spent on a robber move
    // alone, they won fewer games in the bots' own matches.)
    knightMoveThreshold: Infinity,
    knightRace: true,
    setupLookahead: 0.15,
    setupPick: "best",
    monopolyMin: 4,
    randomRobber: false,
    dumpAt: 8,
    spendAbove: 7,
    partnerWeight: 0.5,
    tradeChance: 1,
    blockWeight: 0.5,
    winSearch: true,
    offersPerTurn: 3,
    readHidden: true,
    prodTaper: 1,
    moduleSkip: 0,
    moduleSlip: 0,
    moduleNoise: 0,
    moduleSearch: true,
    searchBudget: 120,
    ...COMMON
  }
};

// third_party/hexplorers/engine/ai/context.ts
var BASE_VALUE = cards({ brick: 1, wood: 1, wool: 0.8, wheat: 1.05, ore: 1 });
var WIN_BONUS = 50;
var INF = 1 << 20;
var add = (a, b, k = 1) => {
  const out = emptyCards();
  for (const r of RESOURCES) out[r] = a[r] + b[r] * k;
  return out;
};
var sub = (a, b) => add(a, b, -1);
var missingFor = (hand, cost) => {
  const out = emptyCards();
  for (const r of RESOURCES) out[r] = Math.max(0, cost[r] - hand[r]);
  return out;
};
function boardPips(s) {
  const out = emptyCards();
  for (const h of s.board.hexes) {
    const r = TERRAIN_RESOURCE[h.terrain];
    if (r) out[r] += hexPips(s, h);
  }
  return out;
}
function resourceValues(s) {
  const bp = boardPips(s);
  const avg = RESOURCES.reduce((n, r) => n + bp[r], 0) / RESOURCES.length;
  const out = emptyCards();
  for (const r of RESOURCES) {
    const scarcity = Math.min(1.4, Math.max(0.8, Math.sqrt(avg / Math.max(1, bp[r]))));
    out[r] = BASE_VALUE[r] * scarcity;
  }
  return out;
}
function productionPips(s) {
  const out = s.players.map(() => emptyCards());
  s.buildings.forEach((b, v) => {
    if (!b) return;
    const mult = b.kind === "city" ? 2 : 1;
    for (const h of s.board.vertices[v].hexes) {
      const hex = s.board.hexes[h];
      const r = TERRAIN_RESOURCE[hex.terrain];
      if (!r) continue;
      out[b.owner][r] += hexPips(s, hex) * mult * (h === s.robberHex ? 0.4 : 1);
    }
  });
  return out;
}
var roadSite = (s, player, e) => s.board.edges[e].land && !bridgeSites(s).has(e) && placeAllowed(s, player, "road", e);
function computeReach(s, player) {
  const n = s.board.vertices.length;
  const dist = new Array(n).fill(INF);
  const first = new Array(n).fill(-1);
  const queue = [];
  for (let v = 0; v < n; v++) {
    if (vertexConnectsForRoad(s, player, v)) {
      dist[v] = 0;
      queue.push(v);
    }
  }
  for (let qi = 0; qi < queue.length; qi++) {
    const v = queue[qi];
    if (dist[v] > 0 && s.buildings[v]) continue;
    for (const e of s.board.vertices[v].edges) {
      if (s.routes[e] !== null || !roadSite(s, player, e)) continue;
      const ed = s.board.edges[e];
      const u = ed.a === v ? ed.b : ed.a;
      if (dist[u] <= dist[v] + 1) continue;
      dist[u] = dist[v] + 1;
      first[u] = dist[v] === 0 ? e : first[v];
      queue.push(u);
    }
  }
  return { dist, first };
}
function moduleSpotValue(ctx, v) {
  let x = 0;
  if (ctx.s.options.modules.length > 0) {
    for (const m of modulesOf(ctx.s)) if (m.bot?.spotValue) x += m.bot.spotValue(ctx, v);
  }
  return x;
}
function moduleSpotBonus(ctx, v) {
  let bonus = 0;
  if (ctx.s.options.modules.length > 0) {
    for (const m of modulesOf(ctx.s)) if (m.bot?.spotBonus) bonus += m.bot.spotBonus(ctx, v);
  }
  return bonus;
}
function hiddenPointsOf(s, me, o) {
  const held = s.players[o].devCards.length;
  if (held === 0) return 0;
  const mine = s.players[me].devCards.filter((c) => c.type === "victoryPoint").length;
  let unseen = s.devDeck.length;
  for (const p of s.players) if (p.id !== me) unseen += p.devCards.length;
  if (unseen <= 0) return 0;
  return held * Math.min(1, Math.max(0, DEV_DECK.victoryPoint - mine) / unseen);
}
function roadLengthWith(s, player, edge) {
  const routes = s.routes.slice();
  routes[edge] = { owner: player, kind: "road", builtTurn: s.turn };
  return longestRoadFor({ ...s, routes }, player);
}
var BotCtx = class _BotCtx {
  s;
  me;
  prof;
  mem;
  rng;
  target;
  hand;
  ratios;
  vp;
  publicVp;
  /** Each player's points as this bot reckons them: the public ones, and for the others the hidden victory-point cards they likely hold. */
  seenVp;
  /** What production counts for at this stage of the game: more early, when it pays out for longer, less near the end. */
  prodScale;
  resVal;
  prod;
  /** True for a model of another player built from what this bot can see (no hidden cards). */
  observed;
  optionCache = null;
  ownIncome = null;
  noiseCache = [];
  fuzzSalt = null;
  estimates = /* @__PURE__ */ new Map();
  models = /* @__PURE__ */ new Map();
  /** `seen`: model player `me` as another seat would, from this estimate of their hand. */
  constructor(s, me, diff, mem, prof = PROFILES[diff], seen) {
    this.s = s;
    this.me = me;
    this.prof = prof;
    this.mem = mem;
    this.observed = !!seen;
    this.rng = botRng(s, me);
    this.target = victoryTarget(s, me);
    this.hand = seen ?? s.players[me].hand;
    this.ratios = memo(s, Query.TradeRatios, me, () => tradeRatios(s, me));
    this.vp = seen ? publicVictoryPoints(s, me) : totalVictoryPoints(s, me);
    this.publicVp = memo(s, Query.PublicPoints, 0, () => s.players.map((p) => publicVictoryPoints(s, p.id)));
    const progress = Math.min(1, Math.max(...this.publicVp) / this.target);
    this.prodScale = 1 + prof.prodTaper * (0.5 - progress);
    this.seenVp = prof.readHidden ? this.publicVp.map((v, o) => o === me ? v : v + hiddenPointsOf(s, me, o)) : this.publicVp;
    this.resVal = memo(s, Query.ResourceValues, 0, () => resourceValues(s));
    this.prod = memo(s, Query.ProductionPips, 0, () => productionPips(s));
  }
  get player() {
    return this.s.players[this.me];
  }
  /** What this bot can know about `o`'s hand (the card tracker; never the hand itself). */
  estimate(o) {
    let e = this.estimates.get(o);
    if (!e) {
      e = handEstimate(this.s, this.me, o);
      this.estimates.set(o, e);
    }
    return e;
  }
  /** Chance that `o` holds `need`, judged from the tracker. */
  holdChance(o, need) {
    const e = this.estimate(o);
    let unknown = e.total;
    for (const r of RESOURCES) unknown -= e.sure[r];
    let p = 1;
    for (const r of RESOURCES) {
      if (need[r] <= e.sure[r]) continue;
      if (need[r] > e.sure[r] + unknown + 1e-9) return 0;
      p *= Math.min(1, e.expected[r] / need[r]);
    }
    return p;
  }
  /** `o` as this bot sees them: their plans scored on the estimate of their hand. */
  model(o) {
    let m = this.models.get(o);
    if (!m) {
      m = new _BotCtx(this.s, o, "normal", createBotMemory(), { ...this.prof, blockWeight: 0 }, this.estimate(o).expected);
      this.models.set(o, m);
    }
    return m;
  }
  /** How much `o` would gain (in their own hand score) by giving `oGives` for `oGets`. */
  gainFor(o, oGives, oGets) {
    const m = this.model(o);
    const h = m.hand;
    const after = add(sub(h, oGives), oGets);
    for (const r of RESOURCES) if (after[r] < 0) after[r] = 0;
    return m.scoreHand(after) - m.scoreHand(h);
  }
  /** What helping `o` costs this bot per unit of their gain (more for a leader). */
  partnerCost(o) {
    return this.prof.partnerWeight * Math.min(2, this.threat(o) / 1.6);
  }
  get opponents() {
    return this.s.players.filter((p) => p.id !== this.me).map((p) => p.id);
  }
  reach(player) {
    return memo(this.s, Query.Reach, player, () => computeReach(this.s, player));
  }
  /** Expected cards per full round of turns, per resource. */
  income(player = this.me) {
    if (player === this.me) return this.ownIncome ??= this.incomeOf(player);
    return this.incomeOf(player);
  }
  incomeOf(player) {
    const out = emptyCards();
    const n = this.s.players.length;
    for (const r of RESOURCES) out[r] = this.prod[player][r] * n / 36;
    return out;
  }
  /** Estimated rounds until `cost` is affordable from `hand`, counting maritime trades of surplus. */
  rounds(cost, hand = this.hand) {
    const inc = this.income();
    const totalInc = RESOURCES.reduce((n, r) => n + inc[r], 0);
    const miss = emptyCards();
    let missing = 0;
    let trades = 0;
    for (const r of RESOURCES) {
      const m = cost[r] - hand[r];
      if (m > 0) {
        miss[r] = m;
        missing += m;
      } else trades += Math.floor(-m / this.ratios[r]);
    }
    if (missing === 0) return 0;
    const rate = (r) => inc[r] + 0.5 * (totalInc - inc[r]) / 4 + 0.03;
    let used = 0;
    while (trades > 0 && missing > 0) {
      let worst = "brick";
      let worstT = -1;
      for (const r of RESOURCES) {
        if (miss[r] <= 0) continue;
        const t2 = miss[r] / rate(r);
        if (t2 > worstT) {
          worstT = t2;
          worst = r;
        }
      }
      miss[worst]--;
      missing--;
      trades--;
      used++;
    }
    let t = 0;
    for (const r of RESOURCES) if (miss[r] > 0) t = Math.max(t, miss[r] / rate(r));
    return t + 0.2 * used;
  }
  /** Port worth for this player, given the pips a new building there would add. */
  portValue(port, addedPips) {
    if (!port) return 0;
    const prod = this.prod[this.me];
    if (port === "any") {
      if (RESOURCES.every((r) => this.ratios[r] <= 3)) return 0;
      const total = RESOURCES.reduce((n, r) => n + prod[r] + addedPips[r], 0);
      return 0.15 + Math.min(0.3, total * 0.015);
    }
    if (this.ratios[port] <= 2) return 0;
    return Math.min(0.6, 0.06 * (prod[port] + addedPips[port]));
  }
  /** Value (in VP equivalents, excluding the settlement's own VP) of settling intersection `v`. */
  spotValue(v) {
    const s = this.s;
    const prod = this.prod[this.me];
    const added = emptyCards();
    let val = 0;
    const fresh = /* @__PURE__ */ new Set();
    for (const h of s.board.vertices[v].hexes) {
      const hex = s.board.hexes[h];
      const r = TERRAIN_RESOURCE[hex.terrain];
      if (!r) continue;
      const p = hexPips(s, hex) * (h === s.robberHex ? 0.7 : 1);
      added[r] += p;
      const marginal = this.resVal[r] * (1.25 - 0.45 * Math.min(1, prod[r] / 10));
      val += p * marginal;
      if (prod[r] === 0 && p > 0) fresh.add(r);
    }
    val += moduleSpotValue(this, v);
    return 0.1 * this.prodScale * val + 0.12 * fresh.size + this.portValue(s.board.vertices[v].port, added) + moduleSpotBonus(this, v);
  }
  cityValue(v) {
    const s = this.s;
    let val = 0;
    for (const h of s.board.vertices[v].hexes) {
      const hex = s.board.hexes[h];
      const r = TERRAIN_RESOURCE[hex.terrain];
      if (!r) continue;
      val += hexPips(s, hex) * this.resVal[r] * (h === s.robberHex ? 0.6 : 1);
    }
    val += moduleSpotValue(this, v);
    return 1 + 0.1 * this.prodScale * val;
  }
  /** Discount for a target an opponent can reach sooner (or as soon) as we can. */
  contest(v, d) {
    let f = 1;
    for (const o of this.opponents) {
      if (this.s.players[o].settlementsLeft <= 0) continue;
      const od = this.reach(o).dist[v];
      if (od < d) f = Math.min(f, this.prof.contestBehind);
      else if (od === d) f = Math.min(f, this.prof.contestTie);
    }
    return f;
  }
  /** Worth of taking `v` before an opponent who is heading there (in VP equivalents). */
  denial(v) {
    if (this.prof.blockWeight <= 0) return 0;
    let worth2 = 0;
    for (const h of this.s.board.vertices[v].hexes) {
      const hex = this.s.board.hexes[h];
      const r = TERRAIN_RESOURCE[hex.terrain];
      if (r) worth2 += hexPips(this.s, hex) * this.resVal[r];
    }
    let best = 0;
    for (const o of this.opponents) {
      if (this.s.players[o].settlementsLeft <= 0) continue;
      const d = this.reach(o).dist[v];
      if (d > 2) continue;
      best = Math.max(best, Math.min(2, this.threat(o) / 1.6) * Math.pow(0.6, d));
    }
    return this.prof.blockWeight * 0.06 * worth2 * best;
  }
  /** Worth of a settlement at `v` cutting an opponent's long route (chiefly the Longest Route holder's). */
  routeBreak(v) {
    if (this.prof.blockWeight <= 0) return 0;
    const s = this.s;
    let val = 0;
    for (const o of this.opponents) {
      const len = s.players[o].longestRoad;
      if (len < 4 || !s.board.vertices[v].edges.some((e) => s.routes[e]?.owner === o)) continue;
      const buildings = s.buildings.slice();
      buildings[v] = { owner: this.me, kind: "settlement" };
      const after = longestRoadFor({ ...s, buildings }, o);
      if (after >= len) continue;
      const holder = s.longestRoadHolder === o;
      val += Math.min(3, len - after) / 3 * (holder ? 1.5 : 0.4) * Math.min(2, this.threat(o) / 1.6);
    }
    return this.prof.blockWeight * val;
  }
  /** Longest Route consequences of building one road on `edge` (0 if irrelevant). */
  longestRoadGain(edge, myLen, others) {
    const s = this.s;
    const newLen = roadLengthWith(s, this.me, edge);
    if (newLen <= myLen) return 0;
    if (s.longestRoadHolder === this.me) return others >= myLen - 1 ? 0.45 : 0;
    const need = Math.max(LONGEST_ROAD_MIN, others + 1);
    if (newLen >= need) return 2 + (this.vp + 2 >= this.target ? WIN_BONUS : 0);
    const gap = need - newLen;
    if (gap === 1) return this.prof.longestRoadGap1;
    if (gap === 2) return this.prof.longestRoadGap2;
    return 0;
  }
  /** Every candidate goal for this player right now. */
  options() {
    if (this.optionCache) return this.optionCache;
    const s = this.s;
    const me = this.me;
    const p = this.player;
    const out = [];
    const winByOne = this.vp + 1 >= this.target ? WIN_BONUS : 0;
    for (const v of legalCities(s, me)) {
      out.push({ kind: "city", value: this.prof.cityWeight * this.cityValue(v) + winByOne, cost: COSTS.city, stepCost: COSTS.city, step: { type: "buildCity", vertex: v }, vertex: v, dist: 0 });
    }
    if (p.settlementsLeft > 0) {
      for (const v of legalSettlements(s, me)) {
        out.push({
          kind: "settlement",
          value: this.prof.settlementWeight * (1 + this.spotValue(v)) + this.denial(v) + this.routeBreak(v) + winByOne,
          cost: COSTS.settlement,
          stepCost: COSTS.settlement,
          step: { type: "buildSettlement", vertex: v },
          vertex: v,
          dist: 0
        });
      }
      if (p.roadsLeft > 0) {
        const reach2 = this.reach(me);
        const maxD = Math.min(p.roadsLeft, this.prof.maxRoadDistance);
        const targets = [];
        const roadOk = s.options.modules.length > 0 ? new Set(legalRoads(s, me)) : null;
        for (let w = 0; w < s.board.vertices.length; w++) {
          const d = reach2.dist[w];
          if (d < 1 || d > maxD || !satisfiesDistanceRule(s, w) || !placeAllowed(s, me, "settlement", w)) continue;
          if (roadOk && !roadOk.has(reach2.first[w])) continue;
          const value = (this.prof.settlementWeight * (1 + this.spotValue(w)) + this.denial(w)) * Math.pow(this.prof.roadDecay, d) * this.contest(w, d);
          targets.push({
            kind: "settlement",
            value,
            cost: add(COSTS.settlement, COSTS.road, d),
            stepCost: COSTS.road,
            step: { type: "buildRoad", edge: reach2.first[w] },
            vertex: w,
            dist: d
          });
        }
        targets.sort((a, b) => b.value - a.value);
        out.push(...targets.slice(0, 3));
      }
    }
    if (p.roadsLeft > 0) {
      const myLen = p.longestRoad;
      const others = Math.max(0, ...this.opponents.map((o) => s.players[o].longestRoad));
      const need = Math.max(LONGEST_ROAD_MIN, others + 1);
      const worthChecking = s.longestRoadHolder === me ? others >= myLen - 1 : need - (myLen + 1) <= 2;
      if (worthChecking) {
        let best = null;
        for (const e of legalRoads(s, me)) {
          const value = this.longestRoadGain(e, myLen, others);
          if (value > 0 && (!best || value > best.value)) {
            best = { kind: "longestRoad", value, cost: COSTS.road, stepCost: COSTS.road, step: { type: "buildRoad", edge: e } };
          }
        }
        if (best) out.push(best);
      }
    }
    if (s.devDeck.length > 0) {
      let value = this.prof.devCardValue;
      if (!out.some((o) => o.kind === "settlement")) value += 0.2;
      if (this.vp >= this.target - 3) value += 0.15;
      const myArmy = p.playedKnights + (this.observed ? 0 : p.devCards.filter((c) => c.type === "knight").length);
      const maxOpp = Math.max(0, ...this.opponents.map((o) => s.players[o].playedKnights));
      if (s.largestArmyHolder !== me && myArmy + 1 >= Math.max(LARGEST_ARMY_MIN, maxOpp + 1)) value += 0.25;
      out.push({ kind: "devCard", value, cost: COSTS.devCard, stepCost: COSTS.devCard, step: { type: "buyDevCard" } });
    }
    this.optionCache = out;
    return out;
  }
  /**
   * Noise on a module judge's valuation of the thing named by `key` (a card, a place), as a
   * multiplier near 1: wide for easy bots, slight for normal, none for hard. The same key gets the
   * same factor throughout one decision, so a judge compares like with like.
   */
  fuzz(key6) {
    const spread = this.prof.moduleNoise;
    if (spread <= 0) return 1;
    this.fuzzSalt ??= Math.floor(botRng(this.s, this.me).next() * 4294967296);
    let h = Math.imul(this.fuzzSalt ^ Math.imul(key6 + 1, 2654435761), 2246822507);
    h = Math.imul(h ^ h >>> 15, 3266489909);
    h ^= h >>> 13;
    return 1 - spread / 2 + spread * ((h >>> 0) / 4294967296);
  }
  /** Per-option multiplicative noise (easy bots are erratic, normal somewhat, hard not at all). */
  noise(i) {
    while (this.noiseCache.length <= i) {
      const spread = this.prof.noise;
      this.noiseCache.push(1 - spread / 2 + spread * this.rng.next());
    }
    return this.noiseCache[i];
  }
  /** Options ordered by urgency-discounted value for the given hand. */
  rankedOptions(hand = this.hand) {
    return this.options().map((option, i) => ({ option, score: option.value * this.noise(i) / (1 + this.prof.waitDiscount * this.rounds(option.cost, hand)) })).sort((a, b) => b.score - a.score);
  }
  /** How good a hand is for this player's plans; differences drive trades, discards and the picks cards and ventures ask for. */
  scoreHand(hand) {
    let best = 0;
    let second = 0;
    for (const option of this.options()) {
      const v = Math.min(option.value, 5) / (1 + this.prof.waitDiscount * this.rounds(option.cost, hand));
      if (v > best) {
        second = best;
        best = v;
      } else if (v > second) second = v;
    }
    let generic = 0;
    for (const r of RESOURCES) generic += this.resVal[r] * 0.25 * (1 - Math.pow(0.8, hand[r]));
    const total = totalCards(hand);
    const risk = total > 7 ? 0.05 * (total - 7) : 0;
    let extra = 0;
    for (const m of modulesOf(this.s)) if (m.bot?.handValue) extra += m.bot.handValue(this, hand);
    return best + 0.3 * second + 0.2 * generic - risk + extra;
  }
  /** Strongest opponent by public points (ties: more cards). */
  leader() {
    let best = null;
    for (const o of this.opponents) {
      if (best === null) best = o;
      else {
        const a = this.seenVp[o];
        const b = this.seenVp[best];
        if (a > b || a === b && totalCards(this.s.players[o].hand) > totalCards(this.s.players[best].hand)) best = o;
      }
    }
    return best;
  }
  /** How much harming `o` is worth relative to an average opponent. */
  threat(o) {
    const vp2 = this.seenVp[o];
    let t = 0.6 + 0.25 * vp2;
    if (vp2 >= this.target - 2) t += 1;
    if (o === this.leader()) t += 0.4;
    return t;
  }
};

// third_party/hexplorers/engine/ai/robber.ts
function ownBlockedPips(ctx) {
  const s = ctx.s;
  if (s.robberHex === null) return 0;
  const hex = s.board.hexes[s.robberHex];
  let n = 0;
  for (const v of hex.vertices) {
    const b = s.buildings[v];
    if (b && b.owner === ctx.me) n += hexPips(s, hex) * (b.kind === "city" ? 2 : 1);
  }
  return n;
}
function victimScore(ctx, o) {
  const cards2 = totalCards(ctx.s.players[o].hand);
  return 2 * ctx.seenVp[o] + 0.4 * Math.min(cards2, 10) + (o === ctx.leader() ? 1 : 0);
}
function robberHexScore(ctx, h) {
  const s = ctx.s;
  const hex = s.board.hexes[h];
  const r = TERRAIN_RESOURCE[hex.terrain];
  const pips = hexPips(s, hex);
  const value = r ? ctx.resVal[r] : 0;
  let score = 0;
  let own2 = false;
  for (const v of hex.vertices) {
    const b = s.buildings[v];
    if (!b) continue;
    const mult = b.kind === "city" ? 2 : 1;
    if (b.owner === ctx.me) {
      own2 = true;
      score -= pips * mult * 1.5 + 2;
    } else {
      score += pips * mult * value * ctx.threat(b.owner);
    }
  }
  const victims = stealCandidates(s, h, ctx.me);
  if (victims.length > 0) score += 1.5 + 0.15 * Math.max(...victims.map((o) => Math.min(10, totalCards(s.players[o].hand))));
  if (own2) score -= 30;
  if (!r) score -= 20;
  return score;
}
function chooseRobberHex(ctx) {
  const s = ctx.s;
  const legal5 = legalRobberHexes(s);
  const hexes = legal5.length > 0 ? legal5 : s.board.hexes.filter((h) => h.id !== s.robberHex).map((h) => h.id);
  const scored = hexes.map((hex) => ({ hex, score: robberHexScore(ctx, hex) })).sort((a, b) => b.score - a.score);
  if (ctx.prof.randomRobber) {
    const good = scored.filter((x) => x.score > 0).slice(0, 5);
    if (good.length > 0) return { type: "moveRobber", hex: good[ctx.rng.int(good.length)].hex };
  }
  return { type: "moveRobber", hex: scored[0].hex };
}
function chooseVictim(ctx) {
  const c = ctx.s.stealCandidates;
  let best = c[0];
  if (ctx.prof.randomRobber) best = c[ctx.rng.int(c.length)];
  else for (const o of c) if (victimScore(ctx, o) > victimScore(ctx, best)) best = o;
  return nameOil(ctx, best) ? { type: "steal", victim: best, oil: true } : { type: "steal", victim: best };
}
var nameOil = (ctx, victim) => canTakeOil(ctx.s, ctx.me, victim) && (stealableCount(ctx.s, victim) === 0 || ctx.player.hand.oil < 2);
function chooseDiscard(ctx, count) {
  const hand = { ...ctx.hand };
  const out = emptyCards();
  for (let i = 0; i < count; i++) {
    let pick2 = null;
    let bestScore = -Infinity;
    for (const r of cardKinds(ctx.s)) {
      if (hand[r] <= 0) continue;
      let score;
      if (ctx.prof.greedy) score = hand[r] + ctx.rng.next();
      else {
        hand[r]--;
        score = ctx.scoreHand(hand);
        hand[r]++;
      }
      if (score > bestScore) {
        bestScore = score;
        pick2 = r;
      }
    }
    hand[pick2]--;
    out[pick2]++;
  }
  return { type: "discard", resources: out };
}

// third_party/hexplorers/engine/actions.ts
var DISCARD_ENUMERATION_LIMIT = 120;
function countDiscardCombinations(hand, count, kinds = RESOURCES) {
  let ways = new Array(count + 1).fill(0);
  ways[0] = 1;
  for (const r of kinds) {
    const next = new Array(count + 1).fill(0);
    for (let j = 0; j <= count; j++) {
      if (ways[j] === 0) continue;
      for (let k = 0; k <= hand[r] && j + k <= count; k++) next[j + k] += ways[j];
    }
    ways = next;
  }
  return ways[count];
}
function discardOptions(hand, count, seed, limit = DISCARD_ENUMERATION_LIMIT, kinds = RESOURCES) {
  if (count <= 0 || count > totalCards(hand)) return [];
  if (countDiscardCombinations(hand, count, kinds) <= limit) {
    const out2 = [];
    const cur = emptyCards();
    const rec = (i, left) => {
      if (i === kinds.length) {
        if (left === 0) out2.push({ ...cur });
        return;
      }
      const r = kinds[i];
      let later = 0;
      for (let j = i + 1; j < kinds.length; j++) later += hand[kinds[j]];
      for (let k = Math.max(0, left - later); k <= Math.min(hand[r], left); k++) {
        cur[r] = k;
        rec(i + 1, left - k);
      }
      cur[r] = 0;
    };
    rec(0, count);
    return out2;
  }
  const rng = typeof seed === "number" ? new Rng(seed) : seed;
  const cards2 = [];
  for (const r of kinds) for (let i = 0; i < hand[r]; i++) cards2.push(r);
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (let attempt = 0; attempt < limit * 8 && out.length < limit; attempt++) {
    const pool = rng.shuffle([...cards2]);
    const pick2 = emptyCards();
    for (let i = 0; i < count; i++) pick2[pool[i]]++;
    const k = countsKey(pick2);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(pick2);
  }
  return out;
}
function inventionOptions(bank) {
  const want = Math.min(2, RESOURCES.reduce((n, r) => n + bank[r], 0));
  if (want === 0) return [[]];
  if (want === 1) return RESOURCES.filter((r) => bank[r] > 0).map((r) => [r]);
  const out = [];
  for (let i = 0; i < RESOURCES.length; i++) {
    for (let j = i; j < RESOURCES.length; j++) {
      const a = RESOURCES[i];
      const b = RESOURCES[j];
      if (a === b ? bank[a] >= 2 : bank[a] >= 1 && bank[b] >= 1) out.push([a, b]);
    }
  }
  return out;
}
function devCardActions(state2, player) {
  const out = [];
  const types = new Set(playableDevCards(state2, player).map((c) => c.type));
  if (types.has("knight")) out.push({ type: "playKnight" });
  if (types.has("roadBuilding") && freeRouteOpen(state2, player)) out.push({ type: "playRoadBuilding" });
  if (types.has("invention")) for (const resources of inventionOptions(state2.bank)) out.push({ type: "playInvention", resources });
  if (types.has("monopoly")) for (const resource of RESOURCES) out.push({ type: "playMonopoly", resource });
  return out;
}
function tradeResponseActions(state2, player) {
  const t = state2.trade;
  if (!t || t.proposer === player) return [];
  if (t.to.length > 0 && !t.to.includes(player)) return [];
  const out = [{ type: "respondTrade", accept: false }];
  if (!isOpenOffer(t) && hasResources(state2.players[player].hand, t.get)) out.unshift({ type: "respondTrade", accept: true });
  return out;
}
function mainPhaseActions(state2, player) {
  const out = [];
  const me = state2.players[player];
  if (canAfford(state2, player, "city")) for (const vertex of legalCities(state2, player)) out.push({ type: "buildCity", vertex });
  if (canAfford(state2, player, "settlement")) for (const vertex of legalSettlements(state2, player)) out.push({ type: "buildSettlement", vertex });
  if (canAfford(state2, player, "road")) for (const edge of legalRoads(state2, player)) out.push({ type: "buildRoad", edge });
  if (state2.devDeck.length > 0 && canAfford(state2, player, "devCard")) out.push({ type: "buyDevCard" });
  out.push(...devCardActions(state2, player));
  const ratios = tradeRatios(state2, player);
  const kinds = cardKinds(state2);
  for (const give of kinds) {
    if (!Number.isFinite(ratios[give]) || me.hand[give] < ratios[give]) continue;
    for (const get of kinds) if (get !== give && get !== "oil" && state2.bank[get] >= 1) out.push({ type: "bankTrade", give, get, times: 1 });
  }
  if (usesCoins(state2)) {
    if (state2.coinBuys < COIN_BUYS_PER_TURN && me.coins >= COINS_PER_RESOURCE) {
      for (const get of RESOURCES) if (state2.bank[get] >= 1) out.push({ type: "buyWithCoins", get });
    }
    for (const give of kinds) if (Number.isFinite(ratios[give]) && me.hand[give] >= ratios[give]) out.push({ type: "sellForCoins", give, times: 1 });
  }
  const t = state2.trade;
  if (t) {
    if (t.proposer === player) {
      const ready = tradeReadiness(state2);
      for (const partner of ready.accepted) out.push({ type: "acceptTrade", partner });
      for (const partner of ready.counters) out.push({ type: "acceptTrade", partner, counter: true });
    }
    out.push({ type: "cancelTrade" });
  }
  out.push({ type: "endTurn" });
  return out;
}
function tradeReadiness(state2) {
  const t = state2.trade;
  if (!t) return { accepted: [], counters: [] };
  if (t.readiness) return { accepted: t.readiness.accepted.slice(), counters: t.readiness.counters.slice() };
  const canPay = (partner, give, get) => hasResources(state2.players[t.proposer].hand, give) && hasResources(state2.players[partner].hand, get) && tradeFits(state2, t.proposer, partner, give, get);
  return {
    accepted: Object.entries(t.responses).flatMap(([pid, response]) => {
      const partner = Number(pid);
      return response === "accepted" && canPay(partner, t.give, t.get) ? [partner] : [];
    }),
    counters: Object.entries(t.counters).flatMap(([pid, counter]) => {
      const partner = Number(pid);
      return partner !== t.proposer && canPay(partner, counter.get, counter.give) ? [partner] : [];
    })
  };
}
function tradeFits(state2, a, b, aGives, bGives) {
  const mods = modulesOf(state2);
  if (!mods.some((m) => m.hooks?.handAllowed)) return true;
  const ha = { ...state2.players[a].hand };
  const hb = { ...state2.players[b].hand };
  for (const k of cardKinds(state2)) {
    ha[k] += bGives[k] - aGives[k];
    hb[k] += aGives[k] - bGives[k];
  }
  return mods.every((m) => (m.hooks?.handAllowed?.(state2, a, ha) ?? true) && (m.hooks?.handAllowed?.(state2, b, hb) ?? true));
}
function legalActions(state2, player) {
  if (state2.phase === "gameOver" || !Number.isInteger(player) || player < 0 || player >= state2.players.length) return [];
  return memo(state2, Query.LegalActions, player, () => enumerate(state2, player)).slice();
}
function enumerate(state2, player) {
  const mods = modulesOf(state2);
  const top = state2.pending[state2.pending.length - 1];
  if (top) {
    const owner = mods.find((m) => top.kind.startsWith(`${m.id}/`));
    return owner?.legal?.(state2, player) ?? [];
  }
  const base = baseLegalActions(state2, player);
  if (mods.length === 0) return base;
  return [...base, ...mods.flatMap((m) => m.legal?.(state2, player) ?? [])];
}
function baseLegalActions(state2, player) {
  const current = state2.currentPlayer === player;
  switch (state2.phase) {
    case "setupSettlement":
      return current ? legalSetupSettlements(state2).map((vertex) => ({ type: "placeSetupSettlement", vertex })) : [];
    case "setupRoad":
      return current ? legalSetupRoads(state2).map((edge) => ({ type: "placeSetupRoad", edge })) : [];
    case "roll":
      return current ? [{ type: "rollDice" }, ...devCardActions(state2, player)] : [];
    case "discard": {
      const need = state2.pendingDiscards[player];
      if (need === void 0) return [];
      const seed = seedFrom(state2.seq * 7 + player * 104729 + (state2.options.rules < 3 ? state2.rngState : 0));
      return discardOptions(state2.players[player].hand, need, publicRng(state2, seed), DISCARD_ENUMERATION_LIMIT, cardKinds(state2)).map((resources) => ({ type: "discard", resources }));
    }
    case "moveRobber":
      return current ? legalRobberHexes(state2).map((hex) => ({ type: "moveRobber", hex })) : [];
    case "steal":
      return current ? state2.stealCandidates.flatMap((victim) => [
        ...theftChoices(state2, player, victim).map((t) => ({ type: "steal", ...t }))
      ]) : [];
    case "roadBuilding": {
      if (!current) return [];
      const out = legalRoads(state2, player).map((edge) => ({ type: "placeFreeRoad", edge }));
      if (out.length === 0 && !freeRouteOpen(state2, player)) out.push({ type: "skipFreeRoads" });
      return out;
    }
    case "main":
      return current ? mainPhaseActions(state2, player) : tradeResponseActions(state2, player);
    case "endOfTurn":
    case "gameOver":
      return [];
  }
}

// third_party/hexplorers/engine/ai/trade.ts
var REFUSED_ROUNDS = 2;
function bankPlan(ctx, need, reserve) {
  const h = { ...ctx.hand };
  const bank = { ...ctx.s.bank };
  const steps = [];
  for (const r of RESOURCES) {
    while (h[r] < need[r]) {
      if (bank[r] < 1 || ctx.mem.gaveToBank.includes(r)) return null;
      let best = null;
      for (const g of RESOURCES) {
        if (g === r || ctx.mem.gotFromBank.includes(g)) continue;
        if (h[g] - Math.max(reserve[g], need[g]) < ctx.ratios[g]) continue;
        if (!best || ctx.ratios[g] < ctx.ratios[best] || ctx.ratios[g] === ctx.ratios[best] && h[g] - reserve[g] > h[best] - reserve[best] || ctx.ratios[g] === ctx.ratios[best] && h[g] - reserve[g] === h[best] - reserve[best] && ctx.resVal[g] < ctx.resVal[best])
          best = g;
      }
      if (!best) return null;
      h[best] -= ctx.ratios[best];
      bank[best] += ctx.ratios[best];
      h[r]++;
      bank[r]--;
      steps.push({ give: best, get: r, ratio: ctx.ratios[best] });
    }
  }
  return steps;
}
function bankAction(step) {
  return { type: "bankTrade", give: step.give, get: step.get, times: 1 };
}
var DECLINES_BEFORE_BACKOFF = 2;
var BACKOFF_ROUNDS = 3;
function backedOff(ctx, o) {
  if (ctx.s.players[o].isBot) return false;
  const notes = ctx.mem.notes;
  if ((notes[`declines${o}`] ?? 0) < DECLINES_BEFORE_BACKOFF) return false;
  if (ctx.s.turn - (notes[`declinedAt${o}`] ?? -Infinity) <= BACKOFF_ROUNDS * ctx.s.players.length) return true;
  notes[`declines${o}`] = 0;
  return false;
}
function noteAnswers(ctx, eligible) {
  const t = ctx.s.trade;
  for (const o of eligible) {
    if (ctx.s.players[o].isBot) continue;
    if (t.responses[o] === "rejected" && !t.counters[o]) {
      ctx.mem.notes[`declines${o}`] = (ctx.mem.notes[`declines${o}`] ?? 0) + 1;
      ctx.mem.notes[`declinedAt${o}`] = ctx.s.turn;
    } else if (t.responses[o] === "accepted" || t.counters[o]) ctx.mem.notes[`declines${o}`] = 0;
  }
}
function tradePartners(ctx) {
  return ctx.opponents.filter((o) => ctx.seenVp[o] < ctx.target - 2 && !backedOff(ctx, o));
}
function inTheMood(ctx) {
  return ctx.prof.domestic && (ctx.prof.tradeChance >= 1 || ctx.rng.next() < ctx.prof.tradeChance);
}
var lopsided = (ctx, gives, gets) => totalCards(gives) > totalCards(gets) + ctx.prof.maxGiveExtra;
function takeChance(ctx, o, oGives, oGets, ourGain) {
  const has2 = ctx.holdChance(o, oGives);
  if (has2 <= 0 || lopsided(ctx, oGives, oGets)) return 0;
  const theirs = ctx.gainFor(o, oGives, oGets);
  const net = theirs - 0.4 * Math.max(0, ourGain);
  return has2 * (net > 0.05 ? 1 : theirs > 0.05 ? 0.4 : theirs > 0 ? 0.15 : 0.03);
}
function proposeOffer(ctx, goal) {
  if (!ctx.prof.domestic || ctx.mem.offersMade >= ctx.prof.offersPerTurn) return null;
  const need = missingFor(ctx.hand, goal.stepCost);
  const missing = totalCards(need);
  if (missing === 0 || missing > 2) return null;
  let spare = emptyCards();
  for (const r of RESOURCES) spare[r] = Math.max(0, ctx.hand[r] - goal.cost[r]);
  if (totalCards(spare) === 0) for (const r of RESOURCES) spare[r] = Math.max(0, ctx.hand[r] - goal.stepCost[r]);
  if (totalCards(spare) === 0) return null;
  const partners = tradePartners(ctx).filter((o) => ctx.holdChance(o, need) > 0);
  if (partners.length === 0 || !inTheMood(ctx)) return null;
  const candidates = [];
  const spareTypes = RESOURCES.filter((r) => spare[r] > 0 && need[r] === 0);
  if (missing === 1) {
    const r = RESOURCES.find((x) => need[x] > 0);
    const get = { ...emptyCards(), [r]: 1 };
    for (const g of spareTypes) {
      candidates.push({ give: { ...emptyCards(), [g]: 1 }, get });
      if (ctx.mem.offersMade > 0 && spare[g] >= 2) candidates.push({ give: { ...emptyCards(), [g]: 2 }, get });
      for (const g2 of spareTypes) if (g2 > g && ctx.mem.offersMade > 0) candidates.push({ give: { ...emptyCards(), [g]: 1, [g2]: 1 }, get });
    }
  } else {
    const get = { ...need };
    for (const g of spareTypes) {
      if (spare[g] >= 2) candidates.push({ give: { ...emptyCards(), [g]: 2 }, get });
      for (const g2 of spareTypes) if (g2 > g) candidates.push({ give: { ...emptyCards(), [g]: 1, [g2]: 1 }, get });
    }
  }
  const base = ctx.scoreHand(ctx.hand);
  const window = REFUSED_ROUNDS * ctx.s.players.length;
  ctx.mem.refused = ctx.mem.refused.filter((r) => ctx.s.turn - r.turn <= window);
  let best = null;
  for (const c of candidates) {
    if (!hasResources(ctx.hand, c.give)) continue;
    const key6 = countsKey(c.give) + ">" + countsKey(c.get);
    if (ctx.mem.offerKeys.includes(key6) || ctx.mem.refused.some((r) => r.key === key6)) continue;
    const delta = ctx.scoreHand(add(sub(ctx.hand, c.give), c.get)) - base;
    if (delta <= 0.1) continue;
    const chances = partners.map((o) => ({ o, p: takeChance(ctx, o, c.get, c.give, delta) }));
    const to2 = chances.filter((x) => x.p >= ctx.prof.minAcceptChance).map((x) => x.o);
    if (to2.length === 0) continue;
    const likely = 1 - chances.reduce((q, x) => q * (1 - x.p), 1);
    const adj = delta * (0.6 + 0.4 * likely) - 0.02 * totalCards(c.give);
    if (!best || adj > best.delta) best = { ...c, delta: adj, to: to2 };
  }
  if (!best) return null;
  ctx.mem.offersMade++;
  ctx.mem.offerKeys.push(countsKey(best.give) + ">" + countsKey(best.get));
  const to = best.to.length === ctx.opponents.length ? [] : best.to;
  return { type: "offerTrade", give: best.give, get: best.get, to };
}
function wantsTrade(ctx) {
  const t = ctx.s.trade;
  if (!ctx.prof.domestic || isOpenOffer(t)) return false;
  if (!hasResources(ctx.hand, t.get)) return false;
  if (ctx.seenVp[t.proposer] >= ctx.target - 2) return false;
  if (ctx.prof.tradeChance < 1 && ctx.rng.next() >= ctx.prof.tradeChance) return false;
  return dealValue(ctx, t.proposer, t.get, t.give) > threshold(ctx, t.proposer);
}
function threshold(ctx, o) {
  const ahead = Math.max(0, ctx.seenVp[o] - ctx.publicVp[ctx.me]);
  return ctx.prof.acceptBase + ctx.prof.acceptAhead * ahead;
}
function dealValue(ctx, o, gives, gets) {
  if (lopsided(ctx, gives, gets)) return -Infinity;
  const own2 = ctx.scoreHand(add(sub(ctx.hand, gives), gets)) - ctx.scoreHand(ctx.hand);
  if (ctx.prof.partnerWeight <= 0) return own2;
  return own2 - ctx.partnerCost(o) * Math.max(0, ctx.gainFor(o, gets, gives));
}
function proposeCounter(ctx) {
  const t = ctx.s.trade;
  if (!ctx.prof.domestic || ctx.s.players[t.proposer].isBot) return null;
  if (ctx.seenVp[t.proposer] >= ctx.target - 2) return null;
  if (ctx.prof.tradeChance < 1 && ctx.rng.next() >= ctx.prof.tradeChance) return null;
  const n = totalCards(t.get);
  const candidates = [];
  if (isOpenOffer(t)) {
    const most = Math.min(totalCards(t.give) + 1, 4);
    for (const r of RESOURCES) {
      if (t.give[r] > 0) continue;
      for (let k = 1; k <= Math.min(most, ctx.hand[r]); k++) candidates.push({ give: { ...emptyCards(), [r]: k }, get: t.give });
      for (const q of RESOURCES) if (q > r && t.give[q] === 0 && most >= 2) candidates.push({ give: { ...emptyCards(), [r]: 1, [q]: 1 }, get: t.give });
    }
  }
  for (const r of isOpenOffer(t) ? [] : RESOURCES) {
    if (t.get[r] === 0 && ctx.prod[t.proposer][r] > 0) candidates.push({ give: t.get, get: { ...t.give, [r]: t.give[r] + 1 } });
    if (t.get[r] > 0 && n > 1) candidates.push({ give: { ...t.get, [r]: t.get[r] - 1 }, get: t.give });
    if (t.give[r] === 0 && t.get[r] < n) candidates.push({ give: { ...emptyCards(), [r]: n }, get: t.give });
  }
  const bar = threshold(ctx, t.proposer);
  let best = null;
  for (const c of candidates) {
    if (!hasResources(ctx.hand, c.give) || RESOURCES.some((r) => c.give[r] > 0 && c.get[r] > 0)) continue;
    const delta = dealValue(ctx, t.proposer, c.give, c.get);
    if (delta > bar && (!best || delta < best.delta)) best = { ...c, delta };
  }
  return best ? { type: "counterTrade", give: { ...best.give }, get: { ...best.get } } : null;
}
function resolveOwnOffer(ctx) {
  const s = ctx.s;
  const t = s.trade;
  const eligible = t.to.length > 0 ? t.to : ctx.opponents;
  const waiting = eligible.filter(
    (o) => t.responses[o] === void 0 && t.counters[o] === void 0 && (s.players[o].isBot || ctx.mem.waitForHumans && mightHold(s, ctx.me, o, t.get))
  );
  if (waiting.length > 0) return null;
  noteAnswers(ctx, eligible);
  const base = ctx.scoreHand(ctx.hand);
  const gain = (give, get) => ctx.scoreHand(add(sub(ctx.hand, give), get)) - base;
  const own2 = gain(t.give, t.get);
  let best = null;
  for (const o of eligible) {
    const other = s.players[o].hand;
    if (t.responses[o] === "accepted" && hasResources(ctx.hand, t.give) && hasResources(other, t.get) && tradeFits(s, ctx.me, o, t.give, t.get)) {
      const score = own2 - 0.1 * ctx.seenVp[o];
      if (!best || score > best.score) best = { action: { type: "acceptTrade", partner: o }, score };
    }
    const c = t.counters[o];
    if (c && ctx.prof.domestic && ctx.seenVp[o] < ctx.target - 2 && hasResources(ctx.hand, c.get) && hasResources(other, c.give) && tradeFits(s, ctx.me, o, c.get, c.give)) {
      const g = dealValue(ctx, o, c.get, c.give);
      const asGood = RESOURCES.every((r) => c.give[r] >= t.get[r] && c.get[r] <= t.give[r]);
      if (asGood || g > threshold(ctx, o)) {
        const score = Math.max(g, asGood ? own2 : -Infinity) - 0.1 * ctx.seenVp[o];
        if (!best || score > best.score) best = { action: { type: "acceptTrade", partner: o, counter: true }, score };
      }
    }
  }
  if (best) return best.action;
  ctx.mem.refused.push({ key: countsKey(t.give) + ">" + countsKey(t.get), turn: s.turn });
  return { type: "cancelTrade" };
}

// third_party/hexplorers/engine/ctx.ts
var RuleError = class extends Error {
};
function fail(msg) {
  throw new RuleError(msg);
}
function assert(cond, msg) {
  if (!cond) fail(msg);
}
var KEYLESS_DRAW = "Only the server can draw from this game\u2019s keyed stream: a view holds no key.";
var KeylessRng = class extends Rng {
  next() {
    return fail(KEYLESS_DRAW);
  }
};
var Ctx = class {
  constructor(s) {
    this.s = s;
    this.rng = gameRng(s) ?? new KeylessRng(s.rngState);
  }
  s;
  events = [];
  /** The game's stream (every draw, the dice included). */
  rng;
  /** Something hidden came to light (a face-down hex turned up): the action can't be taken back. */
  revealed = false;
  /** What the turn's roll draws from: the game's stream. */
  get dice() {
    return this.rng;
  }
  emit(e) {
    this.events.push(e);
  }
};
var isOver = (s) => s.phase === "gameOver";
var validIndex = (v, n) => Number.isInteger(v) && v >= 0 && v < n;
function readCounts(rc) {
  if (!rc || typeof rc !== "object" || Array.isArray(rc)) return null;
  const out = emptyCards();
  for (const [k, v] of Object.entries(rc)) {
    if (!CARDS.includes(k) || !Number.isInteger(v) || v < 0) return null;
    out[k] = v;
  }
  return out;
}
function transfer(from, to, amounts) {
  for (const r of CARDS) {
    from[r] -= amounts[r];
    to[r] += amounts[r];
  }
}
function pay(s, player, cost) {
  transfer(s.players[player].hand, s.bank, cost);
}
function moveCards(ctx, from, to, cards2, reason) {
  if (!CARDS.some((r) => cards2[r] > 0)) return;
  const s = ctx.s;
  transfer(from === null ? s.bank : s.players[from].hand, to === null ? s.bank : s.players[to].hand, cards2);
  ctx.emit({ type: "cardsMoved", from, to, cards: { ...cards2 }, reason });
}
function addCoins(ctx, player, amount, reason, detail = {}) {
  if (amount === 0) return;
  const p = ctx.s.players[player];
  p.coins += amount;
  ctx.emit({ type: "coins", player, amount, reason, ...detail });
}

// third_party/hexplorers/engine/reducer.ts
function updateLongestRoad(ctx) {
  const s = ctx.s;
  const lengths = s.players.map((p) => longestRoadFor(s, p.id));
  s.players.forEach((p, i) => p.longestRoad = lengths[i]);
  const holder = s.longestRoadHolder;
  const max = Math.max(...lengths);
  let next;
  if (holder !== null && lengths[holder] >= LONGEST_ROAD_MIN && lengths[holder] === max) {
    next = holder;
  } else {
    const top = s.players.filter((p) => lengths[p.id] === max).map((p) => p.id);
    next = max >= LONGEST_ROAD_MIN && top.length === 1 ? top[0] : null;
  }
  if (next !== holder) {
    s.longestRoadHolder = next;
    ctx.emit({ type: "longestRoadChanged", from: holder, to: next, length: next === null ? 0 : lengths[next] });
  }
}
function updateLargestArmy(ctx) {
  const s = ctx.s;
  const holder = s.largestArmyHolder;
  const holderKnights = holder === null ? LARGEST_ARMY_MIN - 1 : s.players[holder].playedKnights;
  const challengers = s.players.filter((p) => p.id !== holder && p.playedKnights > holderKnights);
  if (challengers.length === 0) return;
  const best = Math.max(...challengers.map((p) => p.playedKnights));
  const top = challengers.filter((p) => p.playedKnights === best);
  if (top.length !== 1) return;
  s.largestArmyHolder = top[0].id;
  ctx.emit({ type: "largestArmyChanged", from: holder, to: top[0].id, knights: best });
}
var endOfTurnVictory = (s) => modulesOf(s).some((m) => m.endOfTurnVictory);
function refreshAwards(ctx) {
  const mods = modulesOf(ctx.s);
  if (mods.length === 0) return;
  updateLongestRoad(ctx);
  for (const m of mods) m.hooks?.awards?.(ctx);
}
function checkVictory(ctx, atEndOfTurn = false) {
  const s = ctx.s;
  if (isOver(s)) return;
  if (endOfTurnVictory(s) && !atEndOfTurn) return;
  refreshAwards(ctx);
  const vp2 = totalVictoryPoints(s, s.currentPlayer);
  if (vp2 >= victoryTarget(s, s.currentPlayer)) {
    s.phase = "gameOver";
    s.winner = s.currentPlayer;
    s.trade = null;
    s.pending = [];
    ctx.emit({ type: "gameWon", player: s.currentPlayer, points: vp2 });
  }
}
function loseGame(ctx, reason) {
  const s = ctx.s;
  if (isOver(s)) return;
  s.phase = "gameOver";
  s.winner = null;
  s.trade = null;
  s.pending = [];
  ctx.emit({ type: "gameLost", reason });
}
function startTurn(ctx, player) {
  const s = ctx.s;
  s.currentPlayer = player;
  s.phase = "roll";
  s.hasRolled = false;
  s.dice = null;
  s.devCardPlayedThisTurn = false;
  s.resumePhase = null;
  s.trade = null;
  s.freeRoadsLeft = 0;
  s.stealCandidates = [];
  s.endStep = 0;
  s.coinBuys = 0;
  ctx.emit({ type: "turnStarted", player, turn: s.turn });
  for (const m of modulesOf(s)) m.hooks?.turnStarted?.(ctx);
  checkVictory(ctx);
}
function passTurn(ctx) {
  const s = ctx.s;
  if (endOfTurnVictory(s)) {
    checkVictory(ctx, true);
    if (isOver(s)) return;
  }
  ctx.emit({ type: "turnEnded", player: s.currentPlayer });
  s.turn++;
  startTurn(ctx, (s.currentPlayer + 1) % s.players.length);
}
function endSteps(s) {
  const steps = [];
  for (const m of modulesOf(s)) for (const st of m.hooks?.endOfTurn ?? []) steps.push(st);
  return steps.map((st, i) => ({ st, i })).sort((a, b) => a.st.rank - b.st.rank || a.i - b.i).map((x) => x.st);
}
function runEndOfTurn(ctx) {
  const s = ctx.s;
  const steps = endSteps(s);
  while (s.phase === "endOfTurn" && s.pending.length === 0 && s.endStep < steps.length) steps[s.endStep++].run(ctx);
  if (s.phase === "endOfTurn" && s.pending.length === 0 && s.endStep >= steps.length) passTurn(ctx);
}
function finishRobber(ctx) {
  const s = ctx.s;
  s.phase = s.resumePhase ?? "main";
  s.resumePhase = null;
  s.stealCandidates = [];
}
function doSteal(ctx, thief, victim, oil2 = false, by) {
  const s = ctx.s;
  const hand = s.players[victim].hand;
  if (oil2) {
    hand.oil--;
    s.players[thief].hand.oil++;
    ctx.emit({ type: "stolen", thief, victim, resource: "oil", named: true, ...by && { by } });
    return;
  }
  const cards2 = [];
  for (const r of stealableKinds(s)) for (let i = 0; i < hand[r]; i++) cards2.push(r);
  if (cards2.length === 0) {
    ctx.emit({ type: "nothingToSteal", player: thief });
    return;
  }
  const resource = cards2[ctx.rng.int(cards2.length)];
  hand[resource]--;
  s.players[thief].hand[resource]++;
  ctx.emit({ type: "stolen", thief, victim, resource, ...by && { by } });
}
function rollGrants(s, total) {
  const mods = modulesOf(s);
  const grants = [];
  const blockedHexes = [];
  for (const hex of s.board.hexes) {
    if (!numbersOf(s, hex).includes(total)) continue;
    if (!TERRAIN_RESOURCE[hex.terrain] && mods.length === 0) continue;
    if (hexBlocked(s, hex.id)) {
      blockedHexes.push(hex.id);
      continue;
    }
    grants.push(...hexGrants(s, hex.id));
  }
  return { grants, blockedHexes };
}
function hexBlocked(s, hex) {
  const h = s.board.hexes[hex];
  return hex === s.robberHex || modulesOf(s).some((m) => m.hooks?.hexBlocked?.(s, h));
}
function hexGrants(s, hex) {
  const mods = modulesOf(s);
  const h = s.board.hexes[hex];
  const resource = TERRAIN_RESOURCE[h.terrain];
  const grants = [];
  for (const v of h.vertices) {
    const b = s.buildings[v];
    if (!b) continue;
    let gs = resource ? [{ player: b.owner, hex, vertex: v, resource, amount: b.kind === "city" ? 2 : 1 }] : [];
    for (const m of mods) if (m.hooks?.yields) gs = m.hooks.yields(s, h, v, b, gs);
    grants.push(...gs);
  }
  return grants;
}
function produce(ctx, total) {
  const s = ctx.s;
  const mods = modulesOf(s);
  const { grants, blockedHexes } = rollGrants(s, total);
  const shortages = [];
  const final = [];
  for (const r of cardKinds(s)) {
    const rGrants = grants.filter((g) => g.resource === r);
    if (rGrants.length === 0) continue;
    const demand = rGrants.reduce((n, g) => n + g.amount, 0);
    if (demand <= s.bank[r]) {
      final.push(...rGrants);
      continue;
    }
    shortages.push(r);
    const recipients = new Set(rGrants.map((g) => g.player));
    if (recipients.size === 1) {
      let left = s.bank[r];
      for (const g of rGrants) {
        if (left <= 0) break;
        const amt = Math.min(g.amount, left);
        left -= amt;
        final.push({ ...g, amount: amt });
      }
    }
  }
  for (const g of final) {
    s.bank[g.resource] -= g.amount;
    s.players[g.player].hand[g.resource] += g.amount;
  }
  if (final.length === 0 && blockedHexes.length === 0 && shortages.length === 0) {
    ctx.emit({ type: "noProduction", total });
  } else {
    ctx.emit({ type: "production", total, grants: final, blockedHexes, shortages });
  }
  const received = new Set(final.filter((g) => g.amount > 0).map((g) => g.player));
  const base = s.pending.length;
  for (const m of mods) for (const p of m.hooks?.afterProduction?.(ctx, total, final) ?? []) received.add(p);
  const owed2 = s.pending.length;
  for (const m of mods) m.hooks?.productionFallback?.(ctx, total, received);
  if (s.pending.length > owed2 && owed2 > base) {
    const fallbacks = s.pending.splice(owed2);
    s.pending.splice(base, 0, ...fallbacks);
  }
}
function drawEventCard(ctx) {
  const s = ctx.s;
  if (!s.eventCards || s.eventCards.length <= EVENT_DECK_RESHUFFLE_AT) s.eventCards = ctx.rng.shuffle(Array.from({ length: 36 }, (_, i) => i));
  const card = s.eventCards.pop();
  return [1 + Math.floor(card / 6), 1 + card % 6];
}
function finishRoll(ctx, total) {
  if (total === 7) {
    resolveSeven(ctx);
  } else {
    produce(ctx, total);
    ctx.s.phase = "main";
  }
}
function handLimit(s, player) {
  let limit = DISCARD_THRESHOLD;
  for (const m of modulesOf(s)) if (m.hooks?.handLimit) limit = m.hooks.handLimit(s, player, limit);
  return limit;
}
function enterRobberPhase(ctx, cause = "seven") {
  const s = ctx.s;
  const mods = modulesOf(s);
  if (mods.some((m) => m.hooks?.blockersWaiting?.(s))) {
    ctx.emit({ type: "nothingToSteal", player: s.currentPlayer });
    finishRobber(ctx);
    return;
  }
  for (const m of mods) if (m.hooks?.robberStep?.(ctx, cause)) return;
  if (legalRobberHexes(s).length === 0) {
    ctx.emit({ type: "nothingToSteal", player: s.currentPlayer });
    finishRobber(ctx);
    return;
  }
  s.phase = "moveRobber";
}
function resolveSeven(ctx) {
  const s = ctx.s;
  const pending3 = {};
  for (const p of s.players) {
    const n = totalCards(p.hand);
    if (n > handLimit(s, p.id)) pending3[p.id] = Math.floor(n / 2);
  }
  s.resumePhase = "main";
  if (Object.keys(pending3).length > 0) {
    s.pendingDiscards = pending3;
    s.phase = "discard";
    ctx.emit({ type: "discardRequired", players: { ...pending3 } });
  } else {
    enterRobberPhase(ctx);
  }
}
function requireCurrent(s, player) {
  assert(player === s.currentPlayer, "It is not your turn.");
}
function requirePhase(s, ...phases) {
  assert(phases.includes(s.phase), `Not allowed during ${s.phase}.`);
}
function afterBuild(ctx, player, piece, at2, stage) {
  for (const m of modulesOf(ctx.s)) m.hooks?.afterBuild?.(ctx, player, piece, at2, stage);
}
function built(ctx, player, piece, at2, routeChanged) {
  afterBuild(ctx, player, piece, at2, "reward");
  if (routeChanged) updateLongestRoad(ctx);
  afterBuild(ctx, player, piece, at2, "award");
  afterBuild(ctx, player, piece, at2, "threat");
  checkVictory(ctx);
}
function moved(ctx, player, piece, from, to) {
  for (const m of modulesOf(ctx.s)) m.hooks?.afterMove?.(ctx, player, piece, from, to);
  updateLongestRoad(ctx);
  checkVictory(ctx);
}
function finishSetupPlacement(ctx) {
  const s = ctx.s;
  s.lastSetupSettlement = null;
  s.setupIndex++;
  updateLongestRoad(ctx);
  if (s.setupIndex >= s.setupOrder.length) {
    s.turn = 1;
    startTurn(ctx, s.firstPlayer);
  } else {
    s.setupRound = s.setupIndex < s.players.length ? 1 : 2;
    s.currentPlayer = s.setupOrder[s.setupIndex];
    s.phase = "setupSettlement";
  }
}
function handAllowed(s, player, hand) {
  return modulesOf(s).every((m) => m.hooks?.handAllowed?.(s, player, hand) ?? true);
}
function handle(ctx, player, action) {
  const s = ctx.s;
  assert(s.phase !== "gameOver", "The game is over.");
  assert(player >= 0 && player < s.players.length, "Unknown player.");
  const slash = action.type.indexOf("/");
  if (slash > 0) {
    const id = action.type.slice(0, slash);
    assert(MODULE_IDS.includes(id) && s.options.modules.includes(id), "That is not part of this game.");
    const top = s.pending[s.pending.length - 1];
    assert(!top || top.kind.startsWith(`${id}/`), "Another decision has to be made first.");
    const m = MODULES[id];
    assert(m.handle, "That is not part of this game.");
    m.handle(ctx, player, action);
    return;
  }
  assert(s.pending.length === 0, "Another decision has to be made first.");
  assert(s.phase !== "endOfTurn", "The turn is ending.");
  handleBase(ctx, player, action);
}
function handleBase(ctx, player, action) {
  const s = ctx.s;
  const me = s.players[player];
  switch (action.type) {
    // ----------------------------------------------------------------- setup
    case "placeSetupSettlement": {
      requirePhase(s, "setupSettlement");
      requireCurrent(s, player);
      const v = action.vertex;
      assert(Number.isInteger(v) && v >= 0 && v < s.board.vertices.length, "Invalid intersection.");
      assert(satisfiesDistanceRule(s, v), "Houses must be at least two edges from every other building.");
      assert(placeAllowed(s, player, "settlement", v), "You cannot start there.");
      let kind = "settlement";
      if (s.setupRound === 2) for (const m of modulesOf(s)) kind = m.hooks?.setupSecondKind?.(s) ?? kind;
      s.buildings[v] = { owner: player, kind };
      if (kind === "city") me.citiesLeft--;
      else me.settlementsLeft--;
      s.lastSetupSettlement = v;
      ctx.emit({ type: "setupSettlementPlaced", player, vertex: v });
      if (s.setupRound === 2) {
        const grants = [];
        for (const h of s.board.vertices[v].hexes) {
          const res = TERRAIN_RESOURCE[s.board.hexes[h].terrain];
          if (res && s.bank[res] > 0) {
            s.bank[res]--;
            me.hand[res]++;
            grants.push({ hex: h, resource: res });
          }
        }
        ctx.emit({ type: "startingResources", player, vertex: v, grants });
        for (const m of modulesOf(s)) m.hooks?.startingGrants?.(ctx, player, v);
      }
      for (const m of modulesOf(s)) m.hooks?.afterSetupPiece?.(ctx, player, kind, v);
      s.phase = "setupRoad";
      return;
    }
    case "placeSetupRoad": {
      requirePhase(s, "setupRoad");
      requireCurrent(s, player);
      assert(legalSetupRoads(s).includes(action.edge), "Your starting road must touch the house you just placed.");
      s.routes[action.edge] = { owner: player, kind: "road", builtTurn: s.turn };
      me.roadsLeft--;
      ctx.emit({ type: "setupRoadPlaced", player, edge: action.edge });
      for (const m of modulesOf(s)) m.hooks?.afterSetupPiece?.(ctx, player, "road", action.edge);
      finishSetupPlacement(ctx);
      return;
    }
    // ------------------------------------------------------------ production
    case "rollDice": {
      requirePhase(s, "roll");
      requireCurrent(s, player);
      let rolled;
      for (const m of modulesOf(s)) if (m.hooks?.rollDice) rolled = m.hooks.rollDice(ctx, rolled);
      if (!rolled) {
        const dice2 = s.options.eventDeck ? drawEventCard(ctx) : [ctx.dice.die(), ctx.dice.die()];
        rolled = { dice: dice2, total: dice2[0] + dice2[1] };
      }
      const { dice, total } = rolled;
      s.dice = dice;
      s.hasRolled = true;
      ctx.emit({ type: "diceRolled", player, dice: [dice[0], dice[1]], total });
      for (const m of modulesOf(s)) {
        m.hooks?.afterRoll?.(ctx, total);
        if (isOver(s)) return;
      }
      if (s.pending.length > 0) {
        s.productionOwed = total;
        return;
      }
      finishRoll(ctx, total);
      return;
    }
    case "discard": {
      requirePhase(s, "discard");
      const need = s.pendingDiscards[player];
      assert(need !== void 0, "You do not need to discard.");
      const cards2 = readCounts(action.resources);
      assert(cards2, "Invalid discard.");
      assert(totalCards(cards2) === need, `You must discard exactly ${need} cards.`);
      assert(hasResources(me.hand, cards2), "You do not have those cards.");
      transfer(me.hand, s.bank, cards2);
      delete s.pendingDiscards[player];
      ctx.emit({ type: "discarded", player, resources: { ...cards2 } });
      if (Object.keys(s.pendingDiscards).length === 0) enterRobberPhase(ctx);
      return;
    }
    case "moveRobber": {
      requirePhase(s, "moveRobber");
      requireCurrent(s, player);
      const h = action.hex;
      assert(Number.isInteger(h) && h >= 0 && h < s.board.hexes.length, "Invalid hex.");
      if (!legalRobberHexes(s).includes(h)) {
        assert(h !== s.robberHex, "The robber must move to a different hex.");
        fail(s.options.friendlyRobber ? "The friendly robber spares players with 2 points or fewer." : "The robber stays on land.");
      }
      const from = s.robberHex;
      s.robberHex = h;
      ctx.emit({ type: "robberMoved", player, from, to: h });
      const candidates = stealCandidates(s, h, player);
      if (candidates.length === 0) {
        ctx.emit({ type: "nothingToSteal", player });
        finishRobber(ctx);
      } else if (candidates.length === 1 && !canTakeOil(s, player, candidates[0])) {
        doSteal(ctx, player, candidates[0]);
        finishRobber(ctx);
      } else {
        s.stealCandidates = candidates;
        s.phase = "steal";
      }
      return;
    }
    case "steal": {
      requirePhase(s, "steal");
      requireCurrent(s, player);
      assert(s.stealCandidates.includes(action.victim), "You cannot rob that player.");
      assert(!action.oil || canTakeOil(s, player, action.victim), "You have no room for their oil.");
      const unblocked = s.robberHex === null && (s.ext.sea?.corsair ?? null) === null;
      doSteal(ctx, player, action.victim, !!action.oil, unblocked ? "seven" : void 0);
      finishRobber(ctx);
      return;
    }
    // -------------------------------------------------------------- building
    case "buildRoad": {
      requirePhase(s, "main");
      requireCurrent(s, player);
      assert(validIndex(action.edge, s.board.edges.length), "Invalid edge.");
      assert(me.roadsLeft > 0, "You have no roads left.");
      assert(canAfford(s, player, "road"), "You cannot afford a road.");
      assert(isLegalRoad(s, player, action.edge), "A road must connect to your own road or building.");
      pay(s, player, COSTS.road);
      s.routes[action.edge] = { owner: player, kind: "road", builtTurn: s.turn };
      me.roadsLeft--;
      ctx.emit({ type: "roadBuilt", player, edge: action.edge, free: false });
      built(ctx, player, "road", action.edge, true);
      return;
    }
    case "buildSettlement": {
      requirePhase(s, "main");
      requireCurrent(s, player);
      assert(validIndex(action.vertex, s.board.vertices.length), "Invalid intersection.");
      assert(me.settlementsLeft > 0, "You have no houses left. Upgrade one to a town first.");
      assert(canAfford(s, player, "settlement"), "You cannot afford a house.");
      assert(isLegalSettlement(s, player, action.vertex), "That intersection is not available.");
      pay(s, player, COSTS.settlement);
      s.buildings[action.vertex] = { owner: player, kind: "settlement" };
      me.settlementsLeft--;
      ctx.emit({ type: "settlementBuilt", player, vertex: action.vertex });
      built(ctx, player, "settlement", action.vertex, true);
      return;
    }
    case "buildCity": {
      requirePhase(s, "main");
      requireCurrent(s, player);
      assert(validIndex(action.vertex, s.board.vertices.length), "Invalid vertex.");
      const b = s.buildings[action.vertex];
      assert(b && b.owner === player && b.kind === "settlement", "Towns must replace one of your houses.");
      assert(me.citiesLeft > 0 || b.lying, "You have no towns left.");
      assert(canAfford(s, player, "city"), "You cannot afford a town.");
      assert(legalCities(s, player).includes(action.vertex), b.lying ? "Not allowed here." : "Rebuild your fallen town first.");
      pay(s, player, COSTS.city);
      b.kind = "city";
      if (b.lying) delete b.lying;
      else {
        me.settlementsLeft++;
        me.citiesLeft--;
      }
      ctx.emit({ type: "cityBuilt", player, vertex: action.vertex });
      built(ctx, player, "city", action.vertex, false);
      return;
    }
    case "buyDevCard": {
      requirePhase(s, "main");
      requireCurrent(s, player);
      assert(s.devDeck.length > 0, "The development deck is empty.");
      assert(canAfford(s, player, "devCard"), "You cannot afford a development card.");
      pay(s, player, COSTS.devCard);
      const card = s.devDeck.pop();
      me.devCards.push({ type: card, boughtTurn: s.turn });
      ctx.emit({ type: "devCardBought", player, card });
      checkVictory(ctx);
      return;
    }
    // ------------------------------------------------------ development cards
    case "playKnight":
    case "playRoadBuilding":
    case "playInvention":
    case "playMonopoly": {
      requirePhase(s, "roll", "main");
      requireCurrent(s, player);
      assert(!s.devCardPlayedThisTurn, "One development card a turn.");
      const cardType = action.type === "playKnight" ? "knight" : action.type === "playRoadBuilding" ? "roadBuilding" : action.type === "playInvention" ? "invention" : "monopoly";
      const idx = me.devCards.findIndex((c) => c.type === cardType && c.boughtTurn < s.turn);
      assert(idx >= 0, me.devCards.some((c) => c.type === cardType) ? "You cannot play a card on the turn you built it." : "You do not have that card.");
      if (action.type === "playInvention") {
        assert(Array.isArray(action.resources) && Array.from(action.resources).every((r) => RESOURCES.includes(r)), "Invalid resources.");
        const bankTotal = RESOURCES.reduce((n, r) => n + s.bank[r], 0);
        const want = Math.min(2, bankTotal);
        assert(action.resources.length === want, `Choose ${want} resource${want === 1 ? "" : "s"}.`);
        const req = emptyCards();
        for (const r of action.resources) req[r]++;
        assert(hasResources(s.bank, req), "The supply does not have those resources.");
      }
      if (action.type === "playMonopoly") assert(RESOURCES.includes(action.resource), "Invalid resource.");
      if (action.type === "playRoadBuilding") assert(freeRouteOpen(s, player), "You have nowhere to build a road.");
      me.devCards.splice(idx, 1);
      me.playedDevCards.push(cardType);
      s.devCardPlayedThisTurn = true;
      ctx.emit({ type: "devCardPlayed", player, card: cardType });
      if (action.type === "playKnight") {
        me.playedKnights++;
        updateLargestArmy(ctx);
        checkVictory(ctx);
        if (isOver(s)) return;
        s.resumePhase = s.hasRolled ? "main" : "roll";
        enterRobberPhase(ctx, "knight");
      } else if (action.type === "playRoadBuilding") {
        s.freeRoadsLeft = 2;
        s.resumePhase = s.hasRolled ? "main" : "roll";
        s.phase = "roadBuilding";
        if (!modulesOf(s).some((m) => m.hooks?.canPlaceFreeRoute)) s.freeRoadsLeft = Math.min(2, me.roadsLeft);
      } else if (action.type === "playInvention") {
        for (const r of action.resources) {
          s.bank[r]--;
          me.hand[r]++;
        }
        ctx.emit({ type: "invention", player, resources: [...action.resources] });
      } else {
        const taken = {};
        for (const p of s.players) {
          if (p.id === player) continue;
          const n = p.hand[action.resource];
          if (n > 0) {
            taken[p.id] = n;
            p.hand[action.resource] = 0;
            me.hand[action.resource] += n;
          }
        }
        ctx.emit({ type: "monopoly", player, resource: action.resource, taken });
      }
      return;
    }
    case "placeFreeRoad": {
      requirePhase(s, "roadBuilding");
      requireCurrent(s, player);
      assert(validIndex(action.edge, s.board.edges.length), "Invalid edge.");
      assert(me.roadsLeft > 0, "You have no roads left.");
      assert(isLegalRoad(s, player, action.edge), "A road must connect to your own road or building.");
      s.routes[action.edge] = { owner: player, kind: "road", builtTurn: s.turn };
      me.roadsLeft--;
      s.freeRoadsLeft--;
      ctx.emit({ type: "roadBuilt", player, edge: action.edge, free: true });
      built(ctx, player, "road", action.edge, true);
      if (isOver(s)) return;
      finishFreeRoute(ctx, player);
      return;
    }
    case "skipFreeRoads": {
      requirePhase(s, "roadBuilding");
      requireCurrent(s, player);
      assert(!freeRouteOpen(s, player), "Place your free roads: there is still room for one.");
      s.freeRoadsLeft = 0;
      s.phase = s.resumePhase ?? "main";
      s.resumePhase = null;
      ctx.emit({ type: "freeRoadsFinished", player });
      return;
    }
    // ---------------------------------------------------------------- trading
    case "bankTrade": {
      requirePhase(s, "main");
      requireCurrent(s, player);
      const times2 = action.times ?? 1;
      assert(Number.isInteger(times2) && times2 >= 1, "Invalid trade amount.");
      const kinds = cardKinds(s);
      assert(kinds.includes(action.give) && kinds.includes(action.get), "Invalid resource.");
      assert(action.give !== action.get, "You must receive a different resource.");
      assert(action.get !== "oil", "The bank never sells oil.");
      const ratio = tradeRatios(s, player)[action.give];
      assert(Number.isFinite(ratio), `The bank does not take ${action.give}.`);
      const giveCount = ratio * times2;
      assert(me.hand[action.give] >= giveCount, `You need ${giveCount} ${action.give}.`);
      assert(s.bank[action.get] >= times2, `The supply has no ${action.get} left.`);
      me.hand[action.give] -= giveCount;
      s.bank[action.give] += giveCount;
      s.bank[action.get] -= times2;
      me.hand[action.get] += times2;
      ctx.emit({ type: "bankTraded", player, give: action.give, giveCount, get: action.get, getCount: times2 });
      return;
    }
    case "offerTrade": {
      requirePhase(s, "main");
      requireCurrent(s, player);
      const [give, get] = validateTradeShape(s, action.give, action.get, true);
      assert(hasResources(me.hand, give), "You do not have the cards you are offering.");
      assert(action.to === void 0 || Array.isArray(action.to), "Invalid trade recipients.");
      const to = action.to === void 0 ? [] : Array.from(action.to);
      assert(
        to.every((p, i) => validIndex(p, s.players.length) && p !== player && to.indexOf(p) === i),
        "Invalid trade recipients."
      );
      s.trade = {
        id: s.nextTradeId++,
        proposer: player,
        give,
        get,
        to: to.slice(),
        responses: {},
        counters: {}
      };
      ctx.emit({ type: "tradeOffered", offer: cloneTrade(s.trade) });
      return;
    }
    case "respondTrade": {
      requirePhase(s, "main");
      requireOffer(s, action.offer);
      const t = s.trade;
      assert(t, "There is no trade offer.");
      assert(player !== t.proposer, "You cannot respond to your own offer.");
      assert(t.to.length === 0 || t.to.includes(player), "This offer is not addressed to you.");
      assert(typeof action.accept === "boolean", "Invalid response.");
      if (action.accept) assert(!isOpenOffer(t), "This offer asks what you would give: answer it with a counter-offer.");
      if (action.accept) assert(hasResources(me.hand, t.get), "You do not have the requested cards.");
      t.responses[player] = action.accept ? "accepted" : "rejected";
      ctx.emit({ type: "tradeResponded", player, accept: action.accept });
      return;
    }
    case "counterTrade": {
      requirePhase(s, "main");
      requireOffer(s, action.offer);
      const t = s.trade;
      assert(t, "There is no trade offer to counter.");
      assert(player !== t.proposer, "You cannot counter your own offer.");
      assert(t.to.length === 0 || t.to.includes(player), "This offer is not addressed to you.");
      const [give, get] = validateTradeShape(s, action.give, action.get);
      assert(hasResources(me.hand, give), "You do not have the cards you are offering.");
      t.counters[player] = { give, get };
      delete t.responses[player];
      ctx.emit({ type: "tradeCountered", player, give: { ...give }, get: { ...get } });
      return;
    }
    case "acceptTrade": {
      requirePhase(s, "main");
      requireCurrent(s, player);
      requireOffer(s, action.offer);
      const t = s.trade;
      assert(t && t.proposer === player, "There is no offer of yours to accept.");
      const partner = action.partner;
      assert(partner !== player && validIndex(partner, s.players.length), "Invalid trading partner.");
      assert(action.counter === void 0 || typeof action.counter === "boolean", "Invalid trade acceptance.");
      const other = s.players[partner];
      let give;
      let get;
      if (action.counter) {
        const c = t.counters[partner];
        assert(c, "That player has not made a counter-offer.");
        give = c.get;
        get = c.give;
      } else {
        assert(t.responses[partner] === "accepted", "That player has not accepted the offer.");
        give = t.give;
        get = t.get;
      }
      assert(hasResources(me.hand, give), "You no longer have the offered cards.");
      assert(hasResources(other.hand, get), `${other.name} no longer has the requested cards.`);
      const mine = { ...me.hand };
      const theirs = { ...other.hand };
      transfer(mine, theirs, give);
      transfer(theirs, mine, get);
      assert(handAllowed(s, player, mine) && handAllowed(s, partner, theirs), "That would leave someone holding more oil than they may.");
      transfer(me.hand, other.hand, give);
      transfer(other.hand, me.hand, get);
      s.trade = null;
      ctx.emit({ type: "tradeExecuted", from: player, to: partner, give: { ...give }, get: { ...get } });
      return;
    }
    case "cancelTrade": {
      requirePhase(s, "main");
      requireCurrent(s, player);
      requireOffer(s, action.offer);
      assert(s.trade, "There is no trade offer.");
      s.trade = null;
      ctx.emit({ type: "tradeCancelled", player });
      return;
    }
    case "undo": {
      const u = s.undo;
      assert(u && u.player === player, "Nothing to take back.");
      const b = u.before;
      const refund = emptyCards();
      const returned = emptyCards();
      for (const r of CARDS) {
        const d = b.players[player].hand[r] - me.hand[r];
        if (d > 0) refund[r] = d;
        else returned[r] = -d;
      }
      ctx.s = { ...cloneState(b), seq: s.seq, trade: s.trade && cloneTrade(s.trade), nextTradeId: s.nextTradeId };
      let at2 = s.routes.findIndex((r, e) => (r?.owner ?? null) !== (b.routes[e]?.owner ?? null));
      let kind = "road";
      if (at2 < 0) {
        at2 = s.buildings.findIndex((x, v) => x?.kind !== b.buildings[v]?.kind);
        kind = b.buildings[at2] ? "city" : "settlement";
      }
      if (at2 < 0) {
        const give = CARDS.find((r) => returned[r] > 0);
        const get = CARDS.find((r) => refund[r] > 0);
        ctx.emit({ type: "bankTraded", player, give, giveCount: returned[give], get, getCount: refund[get], undo: true });
        return;
      }
      ctx.emit({ type: "undone", player, kind, at: at2, refund, returned });
      if (s.longestRoadHolder !== b.longestRoadHolder) {
        const to = b.longestRoadHolder;
        ctx.emit({ type: "longestRoadChanged", from: s.longestRoadHolder, to, length: to === null ? 0 : b.players[to].longestRoad });
      }
      return;
    }
    case "buyWithCoins": {
      requirePhase(s, "main");
      requireCurrent(s, player);
      assert(usesCoins(s), "There are no coins in this game.");
      assert(RESOURCES.includes(action.get), "Coins buy resources only.");
      assert(s.coinBuys < COIN_BUYS_PER_TURN, `Coins buy at most ${COIN_BUYS_PER_TURN} resources a turn.`);
      assert(me.coins >= COINS_PER_RESOURCE, `A resource costs ${COINS_PER_RESOURCE} coins.`);
      assert(s.bank[action.get] >= 1, `The supply has no ${action.get} left.`);
      me.coins -= COINS_PER_RESOURCE;
      s.bank[action.get]--;
      me.hand[action.get]++;
      s.coinBuys++;
      ctx.emit({ type: "coinTraded", player, card: action.get, cards: 1, coins: COINS_PER_RESOURCE, bought: true });
      return;
    }
    case "sellForCoins": {
      requirePhase(s, "main");
      requireCurrent(s, player);
      assert(usesCoins(s), "There are no coins in this game.");
      const times2 = action.times ?? 1;
      assert(Number.isInteger(times2) && times2 >= 1, "Invalid trade amount.");
      assert(cardKinds(s).includes(action.give), "Invalid card.");
      const ratio = tradeRatios(s, player)[action.give];
      assert(Number.isFinite(ratio), `The bank does not take ${action.give}.`);
      const giveCount = ratio * times2;
      assert(me.hand[action.give] >= giveCount, `You need ${giveCount} ${action.give}.`);
      me.hand[action.give] -= giveCount;
      s.bank[action.give] += giveCount;
      me.coins += times2;
      ctx.emit({ type: "coinTraded", player, card: action.give, cards: giveCount, coins: times2, bought: false });
      return;
    }
    case "endTurn": {
      requirePhase(s, "main");
      requireCurrent(s, player);
      if (endSteps(s).length > 0) {
        s.trade = null;
        s.phase = "endOfTurn";
        s.endStep = 0;
        runEndOfTurn(ctx);
        return;
      }
      passTurn(ctx);
      return;
    }
    default: {
      const never = action;
      fail(`Unknown action ${never.type}`);
    }
  }
}
function finishFreeRoute(ctx, player) {
  const s = ctx.s;
  if (s.freeRoadsLeft <= 0 || !freeRouteOpen(s, player)) {
    s.freeRoadsLeft = 0;
    s.phase = s.resumePhase ?? "main";
    s.resumePhase = null;
    ctx.emit({ type: "freeRoadsFinished", player });
  }
}
function requireOffer(s, offer) {
  if (offer === void 0) return;
  assert(Number.isInteger(offer), "Invalid offer id.");
  assert(s.trade?.id === offer, s.trade ? `That offer was replaced: offer ${s.trade.id} is open now.` : "That offer is no longer open.");
}
function validateTradeShape(s, give, get, open2 = false) {
  const g = readCounts(give);
  const w = readCounts(get);
  assert(g && w, "Invalid trade.");
  const kinds = cardKinds(s);
  assert(CARDS.every((k) => kinds.includes(k) || g[k] === 0 && w[k] === 0), "Invalid trade.");
  assert(totalCards(g) > 0 && (open2 || totalCards(w) > 0), "Both sides of a trade must include at least one card.");
  assert(CARDS.every((r) => g[r] === 0 || w[r] === 0), "You may not trade a resource for the same resource.");
  return [g, w];
}
function cloneTrade(t) {
  return {
    ...t,
    give: { ...t.give },
    get: { ...t.get },
    to: t.to.slice(),
    responses: { ...t.responses },
    counters: Object.fromEntries(Object.entries(t.counters).map(([k, c]) => [k, { give: { ...c.give }, get: { ...c.get } }])),
    ...t.readiness && { readiness: { accepted: t.readiness.accepted.slice(), counters: t.readiness.counters.slice() } }
  };
}
function cloneState(s) {
  return {
    ...s,
    players: s.players.map((p) => ({ ...p, hand: { ...p.hand }, devCards: p.devCards.map((c) => ({ ...c })), playedDevCards: p.playedDevCards.slice() })),
    buildings: s.buildings.map((b) => b ? { ...b } : null),
    routes: s.routes.map((r) => r ? { ...r } : null),
    bank: { ...s.bank },
    devDeck: s.devDeck.slice(),
    dice: s.dice ? [s.dice[0], s.dice[1]] : null,
    pendingDiscards: { ...s.pendingDiscards },
    stealCandidates: s.stealCandidates.slice(),
    trade: s.trade && cloneTrade(s.trade),
    eventCards: s.eventCards?.slice(),
    tracker: s.tracker?.slice(),
    pending: s.pending.length === 0 ? [] : clonePlain(s.pending),
    wardens: s.wardens.map((w) => ({ ...w })),
    ext: s.options.modules.length === 0 ? {} : clonePlain(s.ext)
  };
}
function clonePlain(v, seen = /* @__PURE__ */ new Map()) {
  if (typeof v !== "object" || v === null) return v;
  const done = seen.get(v);
  if (done !== void 0) return done;
  const proto = Object.getPrototypeOf(v);
  if (proto === Array.prototype) {
    const a = v;
    const out2 = new Array(a.length);
    seen.set(v, out2);
    for (let i = 0; i < a.length; i++) if (i in a) out2[i] = clonePlain(a[i], seen);
    return out2;
  }
  if (proto === Object.prototype) {
    const o = v;
    const out2 = {};
    seen.set(v, out2);
    for (const k of Object.keys(o)) out2[k] = clonePlain(o[k], seen);
    return out2;
  }
  const out = structuredClone(v);
  seen.set(v, out);
  return out;
}
function applyAction(state2, player, action) {
  if (!action || typeof action !== "object" || typeof action.type !== "string") return { ok: false, error: "Invalid action." };
  if (!Number.isInteger(player) || player < 0 || player >= state2.players.length) return { ok: false, error: "Invalid player." };
  const ctx = new Ctx(cloneState(state2));
  try {
    handle(ctx, player, action);
    if (ctx.s.productionOwed !== void 0 && ctx.s.pending.length === 0 && !isOver(ctx.s)) {
      const total = ctx.s.productionOwed;
      delete ctx.s.productionOwed;
      finishRoll(ctx, total);
    }
    if (ctx.s.phase === "endOfTurn" && ctx.s.pending.length === 0) runEndOfTurn(ctx);
    const mods = modulesOf(ctx.s);
    if (mods.length > 0 && isOver(ctx.s)) refreshAwards(ctx);
    if (mods.length > 0 && !isOver(ctx.s)) {
      for (const m of mods) m.hooks?.afterAction?.(ctx);
      const check = ctx.s.phase !== "setupSettlement" && ctx.s.phase !== "setupRoad";
      if (!check || isOver(ctx.s) || endOfTurnVictory(ctx.s)) refreshAwards(ctx);
      if (check) checkVictory(ctx);
    }
  } catch (e) {
    if (e instanceof RuleError) return { ok: false, error: e.message };
    throw e;
  }
  ctx.s.rngState = ctx.rng.state;
  ctx.s.seq++;
  if (action.type !== "undo") trackEvents(ctx.s, ctx.events);
  if (UNDOABLE.has(action.type) && !isOver(ctx.s) && ctx.rng.state === state2.rngState && ctx.s.pending.length === 0 && !ctx.revealed) ctx.s.undo = { player, before: state2 };
  else if (action.type !== "undo" && !KEEPS_UNDO.has(action.type)) ctx.s.undo = null;
  return { ok: true, state: ctx.s, events: ctx.events };
}
var UNDOABLE = /* @__PURE__ */ new Set(["buildRoad", "buildSettlement", "buildCity", "placeSetupSettlement", "bankTrade"]);
var KEEPS_UNDO = /* @__PURE__ */ new Set(["offerTrade", "respondTrade", "counterTrade", "cancelTrade"]);

// third_party/hexplorers/engine/modules/sea/fog.ts
var takesNumber = (t) => TERRAIN_RESOURCE[t] !== null || t === "bounty";
function revealBeside(ctx, player, edge) {
  const s = ctx.s;
  const fog = seaState(s).fog;
  if (!fog || fog.hidden.length === 0) return;
  const e = s.board.edges[edge];
  const found = /* @__PURE__ */ new Set();
  for (const v of [e.a, e.b]) for (const h of s.board.vertices[v].hexes) if (isHidden(s, h)) found.add(h);
  if (found.size > 0) ctx.revealed = true;
  let picks = 0;
  for (const hex of [...found].sort((a, b) => a - b)) {
    fog.hidden = fog.hidden.filter((h) => h !== hex);
    const terrain = s.board.hexes[hex].terrain;
    let number = null;
    let grant2 = null;
    if (isLand(terrain) && takesNumber(terrain)) {
      number = fog.pool.pop() ?? null;
      if (number !== null) fog.drawn[hex] = number;
      const res = TERRAIN_RESOURCE[terrain];
      if (res && s.bank[res] > 0) {
        moveCards(ctx, null, player, cards({ [res]: 1 }), "found");
        grant2 = res;
      } else if (terrain === "bounty") picks++;
    }
    ctx.emit({ type: "sea/hexRevealed", player, hex, terrain, number, grant: grant2 });
  }
  if (picks > 0) oweBounty(ctx, /* @__PURE__ */ new Map([[player, picks]]), "fog");
}
var seenBoards = /* @__PURE__ */ new WeakMap();
function seenBoard(board, hidden) {
  let byKey = seenBoards.get(board);
  if (!byKey) {
    byKey = /* @__PURE__ */ new Map();
    seenBoards.set(board, byKey);
  }
  const key6 = hidden.slice().sort((a, b) => a - b).join(",");
  let seen = byKey.get(key6);
  if (!seen) {
    seen = buildBoard(specOfBoard(board, new Map(hidden.map((h) => [h, "sea"]))));
    seen.objectives = seen.objectives?.map((o) => o.numbers ? { ...o, numbers: o.numbers.map(() => 0) } : o);
    const down = new Set(hidden);
    const showing = (p) => !board.edges[p.edge].hexes.some((h) => down.has(h));
    if (!seen.ports.every(showing)) {
      seen.ports = seen.ports.filter(showing);
      for (const v of seen.vertices) v.port = null;
      for (const p of seen.ports) for (const v of p.vertices) seen.vertices[v].port = p.type;
    }
    if (seen.features.robber !== void 0 && down.has(seen.features.robber)) delete seen.features.robber;
    if (seen.features.corsair !== void 0 && down.has(seen.features.corsair)) delete seen.features.corsair;
    byKey.set(key6, seen);
  }
  return seen;
}
var foggedOptions = /* @__PURE__ */ new WeakMap();
function seenOptions(options, board, hidden) {
  const map = options.custom;
  if (!map || hidden.length === 0) return options;
  let byKey = foggedOptions.get(options);
  if (!byKey) {
    byKey = /* @__PURE__ */ new Map();
    foggedOptions.set(options, byKey);
  }
  const key6 = hidden.slice().sort((a, b) => a - b).join(",");
  let seen = byKey.get(key6);
  if (!seen) {
    seen = { ...options, custom: seenMap(map, new Set(hidden.map((h) => `${board.hexes[h].q},${board.hexes[h].r}`))) };
    byKey.set(key6, seen);
  }
  return seen;
}
function seenMap(map, faceDown) {
  const down = (q, r) => faceDown.has(`${q},${r}`);
  const out = {
    ...map,
    hexes: map.hexes.map((h) => h.hidden && down(h.q, h.r) ? { q: h.q, r: h.r, terrain: "sea", hidden: true } : h),
    ports: map.ports.filter((p) => !down(p.q, p.r) && !down(p.q + SIDE_DIRS[p.side][0], p.r + SIDE_DIRS[p.side][1]))
  };
  const rivers2 = map.rivers?.filter((rv) => !rv.path.some(([q, r]) => down(q, r)));
  if (rivers2?.length) out.rivers = rivers2;
  else delete out.rivers;
  const home = map.home?.filter(([q, r]) => !down(q, r));
  if (home?.length) out.home = home;
  else delete out.home;
  if (map.robber && down(...map.robber)) delete out.robber;
  if (map.corsair && down(...map.corsair)) delete out.corsair;
  return out;
}

// third_party/hexplorers/engine/modules/sea/handle.ts
var BLOCKER = "sea/blocker";
function offerBlockers(ctx, cause, opts = {}) {
  const s = ctx.s;
  if (corsairHexes(s).length === 0) return false;
  const robber = (opts.robber ?? true) && legalRobberHexes(s).length > 0;
  s.phase = "moveRobber";
  s.pending.push({ kind: BLOCKER, players: [s.currentPlayer], data: { cause, robber, victims: opts.victims ?? "ships" } });
  return true;
}
function rob(ctx, thief, candidates) {
  const s = ctx.s;
  if (candidates.length === 0) {
    ctx.emit({ type: "nothingToSteal", player: thief });
    finishRobber(ctx);
  } else if (candidates.length === 1 && !canTakeOil(s, thief, candidates[0])) {
    doSteal(ctx, thief, candidates[0]);
    finishRobber(ctx);
  } else {
    s.stealCandidates = candidates;
    s.phase = "steal";
  }
}
function corsairRaid(ctx, player, hex, victims = "ships") {
  const s = ctx.s;
  const st = seaState(s);
  const from = st.corsair;
  st.corsair = hex;
  ctx.emit({ type: "sea/corsairMoved", player, from, to: hex });
  rob(ctx, player, victims === "ships" ? corsairVictims(s, hex, player) : anyVictims(s, player));
}
function requireTurn(ctx, player, phase) {
  assert(ctx.s.phase === phase, `Not allowed during ${ctx.s.phase}.`);
  assert(player === ctx.s.currentPlayer, "It is not your turn.");
}
function owed(ctx, player, kind) {
  const top = ctx.s.pending[ctx.s.pending.length - 1];
  assert(top && top.kind === kind, "That decision is not owed now.");
  assert(top.players.includes(player), "That decision is not yours.");
  return top;
}
function placeShip2(ctx, player, edge, free, setup) {
  const s = ctx.s;
  s.routes[edge] = { owner: player, kind: "ship", builtTurn: s.turn };
  seaState(s).shipsLeft[player]--;
  ctx.emit({ type: "sea/shipBuilt", player, edge, free, setup });
}
function handleSea(ctx, player, action) {
  const s = ctx.s;
  const st = seaState(s);
  const a = action;
  switch (a.type) {
    case "sea/buildShip": {
      assert(s.pending.length === 0, "Another decision has to be made first.");
      requireTurn(ctx, player, "main");
      assert(validIndex(a.edge, s.board.edges.length), "Invalid edge.");
      assert(st.shipsLeft[player] > 0, "You have no ships left.");
      assert(hasResources(s.players[player].hand, SHIP_COST), "You cannot afford a ship.");
      assert(isLegalShip(s, player, a.edge), "A ship must join your own ship or building, on open water clear of the corsair.");
      moveCards(ctx, player, null, SHIP_COST, "ship");
      placeShip2(ctx, player, a.edge, false, false);
      built(ctx, player, "ship", a.edge, true);
      return;
    }
    case "sea/moveShip": {
      assert(s.pending.length === 0, "Another decision has to be made first.");
      requireTurn(ctx, player, "main");
      assert(validIndex(a.from, s.board.edges.length) && validIndex(a.to, s.board.edges.length), "Invalid edge.");
      assert(st.movedTurn[player] !== s.turn, "One ship move a turn.");
      assert(isLegalMove(s, player, a.from, a.to), "That ship cannot move there.");
      s.routes[a.to] = s.routes[a.from];
      s.routes[a.from] = null;
      st.movedTurn[player] = s.turn;
      ctx.emit({ type: "sea/shipMoved", player, from: a.from, to: a.to });
      revealBeside(ctx, player, a.to);
      moved(ctx, player, "ship", a.from, a.to);
      return;
    }
    case "sea/placeFreeShip": {
      assert(s.pending.length === 0, "Another decision has to be made first.");
      requireTurn(ctx, player, "roadBuilding");
      assert(validIndex(a.edge, s.board.edges.length), "Invalid edge.");
      assert(s.freeRoadsLeft > 0, "No free pieces left.");
      assert(st.shipsLeft[player] > 0, "You have no ships left.");
      assert(isLegalShip(s, player, a.edge), "A ship must join your own ship or building, on open water clear of the corsair.");
      s.freeRoadsLeft--;
      placeShip2(ctx, player, a.edge, true, false);
      built(ctx, player, "ship", a.edge, true);
      if (s.phase === "gameOver") return;
      finishFreeRoute(ctx, player);
      return;
    }
    case "sea/placeSetupShip": {
      assert(s.pending.length === 0, "Another decision has to be made first.");
      requireTurn(ctx, player, "setupRoad");
      assert(legalSetupShips(s).includes(a.edge), "A starting ship goes on open water beside the building you just placed.");
      placeShip2(ctx, player, a.edge, false, true);
      for (const m of modulesOf(s)) m.hooks?.afterSetupPiece?.(ctx, player, "ship", a.edge);
      finishSetupPlacement(ctx);
      return;
    }
    case "sea/moveRobber": {
      const top = owed(ctx, player, BLOCKER);
      const data = top.data;
      assert(data.robber, "The robber cannot move now.");
      assert(Number.isInteger(a.hex) && legalRobberHexes(s).includes(a.hex), "The robber cannot go there.");
      s.pending.pop();
      const from = s.robberHex;
      s.robberHex = a.hex;
      ctx.emit({ type: "robberMoved", player, from, to: a.hex });
      rob(ctx, player, stealCandidates(s, a.hex, player));
      return;
    }
    case "sea/moveCorsair": {
      const top = owed(ctx, player, BLOCKER);
      assert(Number.isInteger(a.hex) && corsairHexes(s).includes(a.hex), "The corsair cannot go there.");
      s.pending.pop();
      corsairRaid(ctx, player, a.hex, top.data.victims);
      return;
    }
    case "sea/pickBounty": {
      const top = owed(ctx, player, BOUNTY_PICK);
      const data = top.data;
      assert(Array.isArray(a.resources) && Array.from(a.resources).every((r) => RESOURCES.includes(r)), "A bounty pick is resources only.");
      const size = pickSize(s, top);
      assert(a.resources.length === size, `Choose ${size} resource${size === 1 ? "" : "s"}.`);
      const want = /* @__PURE__ */ new Map();
      for (const r of a.resources) want.set(r, (want.get(r) ?? 0) + 1);
      for (const [r, k] of want) assert(s.bank[r] >= k, `The supply has too little ${r}.`);
      const got = emptyCards();
      for (const r of a.resources) got[r]++;
      moveCards(ctx, null, player, got, "bounty");
      s.pending.pop();
      ctx.emit({ type: "sea/bountyPicked", player, resources: [...a.resources], reason: data.reason });
      return;
    }
    default:
      fail(`Unknown action ${a.type}`);
  }
}

// third_party/hexplorers/engine/modules/sea/bot.ts
var INF2 = 1 << 20;
var SHIP_DECAY = 0.85;
var MAX_SHIPS = 6;
var FIND_VALUE = 1;
var PROSPECT_VALUE = 1;
function shipReach(s, player) {
  return memo(s, Query.ShipReach, player, () => sail(s, player));
}
function sail(s, player) {
  const n = s.board.vertices.length;
  const dist = new Array(n).fill(INF2);
  const first = new Array(n).fill(-1);
  const site = /* @__PURE__ */ new Map();
  const open2 = (e) => {
    let ok = site.get(e);
    if (ok === void 0) {
      ok = shipSite(s, e) && placeAllowed(s, player, "ship", e);
      site.set(e, ok);
    }
    return ok;
  };
  const queue = [];
  for (let v = 0; v < n; v++) {
    if (vertexConnects(s, player, v, "sea")) {
      dist[v] = 0;
      queue.push(v);
    }
  }
  for (let qi = 0; qi < queue.length; qi++) {
    const v = queue[qi];
    if (dist[v] > 0 && (s.buildings[v] || breaksRoute(s, player, v))) continue;
    for (const e of s.board.vertices[v].edges) {
      const ed = s.board.edges[e];
      const u = ed.a === v ? ed.b : ed.a;
      if (dist[u] <= dist[v] + 1 || !open2(e)) continue;
      dist[u] = dist[v] + 1;
      first[u] = dist[v] === 0 ? e : first[v];
      queue.push(u);
    }
  }
  return { dist, first };
}
function landingValue(ctx, v) {
  const s = ctx.s;
  const landed = seaState(s).landed?.[ctx.me];
  if (!landed) return 0;
  const island = islandOf(s, v);
  if (island < 0 || s.board.islands[island].home || landed.includes(island)) return 0;
  return FIRST_LANDING_POINTS + (ctx.vp + 1 + FIRST_LANDING_POINTS >= ctx.target ? WIN_BONUS : 0);
}
function bountyValue(ctx, v) {
  const s = ctx.s;
  const best = Math.max(...RESOURCES.map((r) => ctx.resVal[r]));
  let val = 0;
  for (const h of s.board.vertices[v].hexes) {
    const hex = s.board.hexes[h];
    if (hex.terrain === "bounty" && !isHidden(s, h)) val += hexPips(s, hex) * best * 1.3 * (h === s.robberHex ? 0.7 : 1);
  }
  return 0.1 * val;
}
function settleValue(ctx, v) {
  return ctx.prof.settlementWeight * (1 + ctx.spotValue(v)) + bountyValue(ctx, v);
}
function findValue(ctx, v) {
  const s = ctx.s;
  let k = 0;
  for (const h of s.board.vertices[v].hexes) if (isHidden(s, h)) k++;
  if (k === 0) return 0;
  const prospect = ctx.player.settlementsLeft > 0 && satisfiesDistanceRule(s, v) ? PROSPECT_VALUE : 0;
  return FIND_VALUE * k + prospect;
}
var times = (c, k) => add(emptyCards(), c, k);
function shipPlan(ctx) {
  const s = ctx.s;
  const me = ctx.me;
  const left = seaState(s).shipsLeft[me];
  if (left <= 0) return null;
  const reach2 = shipReach(s, me);
  const roads = ctx.reach(me).dist;
  const canSettle = ctx.player.settlementsLeft > 0;
  let best = null;
  for (let v = 0; v < s.board.vertices.length; v++) {
    const d = reach2.dist[v];
    if (d < 1 || d > Math.min(left, MAX_SHIPS)) continue;
    let value = 0;
    let cost = times(SHIP_COST, d);
    if (canSettle && roads[v] > d && satisfiesDistanceRule(s, v) && placeAllowed(s, me, "settlement", v)) {
      value = settleValue(ctx, v);
      cost = add(cost, COSTS.settlement);
    }
    const find = findValue(ctx, v);
    if (find > value) {
      value = find;
      cost = times(SHIP_COST, d);
    }
    if (value <= 0) continue;
    const score = value * Math.pow(SHIP_DECAY, d) / (1 + ctx.prof.waitDiscount * ctx.rounds(cost)) * ctx.fuzz(v);
    if (!best || score > best.score) best = { target: v, dist: d, first: reach2.first[v], value, score };
  }
  return best;
}
function shiftShip(ctx, plan) {
  const s = ctx.s;
  const me = ctx.me;
  if (seaState(s).movedTurn[me] === s.turn) return null;
  const before = longestRoadFor(s, me);
  for (let from = 0; from < s.routes.length; from++) {
    const r = s.routes[from];
    if (!r || r.kind !== "ship" || r.owner !== me || !canMoveShip(s, me, from)) continue;
    const lifted = withoutRoute(s, from);
    const reach2 = shipReach(lifted, me);
    if (reach2.dist[plan.target] > plan.dist) continue;
    const to = reach2.first[plan.target];
    if (to < 0 || !isLegalMove(s, me, from, to)) continue;
    const routes = lifted.routes.slice();
    routes[to] = r;
    if (longestRoadFor({ ...s, routes }, me) < before && (before >= 4 || s.longestRoadHolder === me)) continue;
    return { type: "sea/moveShip", from, to };
  }
  return null;
}
function landNow(ctx) {
  if (!hasResources(ctx.hand, COSTS.settlement)) return null;
  let best = null;
  for (const v of legalSettlements(ctx.s, ctx.me)) {
    if (landingValue(ctx, v) <= 0 && bountyValue(ctx, v) <= 0.2) continue;
    const value = settleValue(ctx, v);
    if (!best || value > best.value) best = { v, value };
  }
  return best ? { type: "buildSettlement", vertex: best.v } : null;
}
function spareShip(ctx, goal) {
  return RESOURCES.every((r) => ctx.hand[r] >= SHIP_COST[r] && ctx.hand[r] - SHIP_COST[r] >= Math.min(ctx.hand[r], goal[r]));
}
function main(ctx) {
  const land2 = landNow(ctx);
  if (land2) return land2;
  const plan = shipPlan(ctx);
  if (!plan) return null;
  const shift = shiftShip(ctx, plan);
  if (shift) return shift;
  const top = ctx.rankedOptions()[0];
  if (top && top.score > plan.score) return plan.score >= 0.4 * top.score && spareShip(ctx, top.option.cost) ? { type: "sea/buildShip", edge: plan.first } : null;
  if (hasResources(ctx.hand, SHIP_COST)) return { type: "sea/buildShip", edge: plan.first };
  if (ctx.mem.bankTrades >= ctx.prof.bankTrades) return null;
  const trade = bankPlan(ctx, SHIP_COST, SHIP_COST);
  if (trade && trade.length > 0 && trade.every((t) => t.ratio <= 3)) return bankAction(trade[0]);
  return null;
}
function setupShip(ctx, roadScore) {
  const s = ctx.s;
  const ships = legalSetupShips(s);
  if (ships.length === 0) return null;
  const reach2 = shipReach(s, ctx.me);
  const worth2 = (d, value) => value * Math.pow(SHIP_DECAY, d) / (1 + ctx.prof.waitDiscount * (1.2 * d + 1.5));
  const road = worth2(1, 1 + 0.1 * roadScore);
  let best = null;
  for (let v = 0; v < s.board.vertices.length; v++) {
    const d = reach2.dist[v];
    if (d < 1 || d > 3 || !ships.includes(reach2.first[v])) continue;
    const settles = satisfiesDistanceRule(s, v) && placeAllowed(s, ctx.me, "settlement", v);
    const special = landingValue(ctx, v) > 0 || bountyValue(ctx, v) > 0.2;
    const value = Math.max(settles && special ? settleValue(ctx, v) : 0, findValue(ctx, v));
    if (value <= 0) continue;
    const score = worth2(d, value) * ctx.fuzz(v);
    if (!best || score > best.score) best = { edge: reach2.first[v], score };
  }
  return best && best.score > road ? { type: "sea/placeSetupShip", edge: best.edge } : null;
}
function freeRoute(ctx) {
  const s = ctx.s;
  const ships = legalShips(s, ctx.me);
  if (ships.length === 0) return null;
  const roads = ctx.player.roadsLeft > 0 ? legalRoads(s, ctx.me) : [];
  const plan = shipPlan(ctx);
  if (plan && (roads.length === 0 || plan.score >= (ctx.rankedOptions()[0]?.score ?? 0))) return { type: "sea/placeFreeShip", edge: plan.first };
  if (roads.length > 0) return null;
  let edge = ships[0];
  let len = -1;
  for (const e of ships) {
    const routes = s.routes.slice();
    routes[e] = { owner: ctx.me, kind: "ship", builtTurn: s.turn };
    const l = longestRoadFor({ ...s, routes }, ctx.me);
    if (l > len) {
      len = l;
      edge = e;
    }
  }
  return { type: "sea/placeFreeShip", edge };
}
function robberScore(ctx, h) {
  const s = ctx.s;
  const hex = s.board.hexes[h];
  if (hex.terrain !== "bounty") return robberHexScore(ctx, h);
  const value = Math.max(...RESOURCES.map((r) => ctx.resVal[r]));
  const pips = hexPips(s, hex);
  let score = 0;
  for (const v of hex.vertices) {
    const b = s.buildings[v];
    if (!b) continue;
    const mult = b.kind === "city" ? 2 : 1;
    score += b.owner === ctx.me ? -(pips * mult * 1.5 + 2) - 30 : pips * mult * value * ctx.threat(b.owner);
  }
  const victims = stealCandidates(s, h, ctx.me);
  if (victims.length > 0) score += 1.5 + 0.15 * Math.max(...victims.map((o) => Math.min(10, totalCards(s.players[o].hand))));
  return score;
}
var LANE_REACH = 3;
function laneOf(s, player) {
  const st = seaState(s);
  if (st.shipsLeft[player] <= 0) return null;
  const { dist } = shipReach(s, player);
  const goals = [];
  for (let v = 0; v < dist.length; v++) {
    if (dist[v] < 1 || dist[v] > LANE_REACH) continue;
    if (s.board.vertices[v].hexes.some((h) => isHidden(s, h))) {
      goals.push(v);
      continue;
    }
    const island = islandOf(s, v);
    if (st.landed && island >= 0 && !s.board.islands[island].home && !st.landed[player].includes(island) && satisfiesDistanceRule(s, v)) goals.push(v);
  }
  return goals.length > 0 ? { player, dist, goals, need: Math.min(...goals.map((v) => dist[v])) } : null;
}
function rivalLanes(ctx) {
  const out = [];
  for (const o of ctx.opponents) {
    const lane = laneOf(ctx.s, o);
    if (lane) out.push(lane);
  }
  return out;
}
function laneDelay(s, h, lane) {
  if (!s.board.hexes[h].vertices.some((v) => lane.dist[v] <= lane.need)) return 0;
  const moved2 = { ...s, ext: { ...s.ext, sea: { ...seaState(s), corsair: h } } };
  const { dist } = shipReach(moved2, lane.player);
  return Math.min(2, Math.min(...lane.goals.map((v) => dist[v])) - lane.need);
}
function corsairBurden(ctx, hex) {
  const s = ctx.s;
  const clear = { ...s, ext: { ...s.ext, sea: { ...seaState(s), corsair: null } } };
  let cost = 0;
  for (const e of s.board.hexes[hex].edges) {
    const r = s.routes[e];
    if (r?.kind === "ship" && r.owner === ctx.me) cost += 1.5;
    else if (!r && isLegalShip(clear, ctx.me, e)) cost += 1.5;
  }
  const lane = laneOf(clear, ctx.me);
  if (lane) cost += 3 * laneDelay(clear, hex, lane);
  return cost;
}
function corsairScore(ctx, h, victims, lanes) {
  const s = ctx.s;
  const hex = s.board.hexes[h];
  let score = 0;
  for (const lane of lanes) score += 3 * ctx.threat(lane.player) * laneDelay(s, h, lane);
  for (const e of hex.edges) {
    const r = s.routes[e];
    if (r?.kind === "ship") score += r.owner === ctx.me ? -1.5 : 0.5 * ctx.threat(r.owner);
    if (!r) {
      if (isLegalShip(s, ctx.me, e)) score -= 1.5;
      for (const o of ctx.opponents) if (isLegalShip(s, o, e)) score += 2 * ctx.threat(o);
    }
  }
  if (victims === "ships") {
    const vs = corsairVictims(s, h, ctx.me);
    if (vs.length > 0) score += 1.5 + 0.15 * Math.max(...vs.map((o) => Math.min(10, totalCards(s.players[o].hand))));
  }
  return score;
}
function blocker(ctx, p) {
  const data = p.data;
  const s = ctx.s;
  let best = null;
  let bestScore = -Infinity;
  const consider = (action, score) => {
    if (score > bestScore) {
      best = action;
      bestScore = score;
    }
  };
  const blocked = ownBlockedPips(ctx);
  const relief = blocked > 0 ? blocked * 1.5 + 2 : 0;
  if (data.robber) for (const h of legalRobberHexes(s)) consider({ type: "sea/moveRobber", hex: h }, robberScore(ctx, h) + relief);
  const lanes = rivalLanes(ctx);
  for (const h of corsairHexes(s)) consider({ type: "sea/moveCorsair", hex: h }, corsairScore(ctx, h, data.victims, lanes));
  return best;
}
function bountyPick(ctx, p) {
  const size = pickSize(ctx.s, p);
  let best = null;
  for (const pick2 of pickOptions(ctx.s.bank, size)) {
    const hand = { ...ctx.hand };
    for (const r of pick2) hand[r]++;
    const score = ctx.scoreHand(hand) + 0.01 * pick2.reduce((n, r) => n + ctx.resVal[r], 0);
    if (!best || score > best.score) best = { pick: pick2, score };
  }
  return { type: "sea/pickBounty", resources: best?.pick ?? [] };
}
var seaBot = {
  // A first landing counts wherever a settlement is weighed: the base planner then saves and
  // trades for one the bot's ships already reach, as for any other settlement.
  spotBonus: landingValue,
  pending(ctx, p) {
    if (p.kind === BLOCKER) return blocker(ctx, p);
    if (p.kind === BOUNTY_PICK) return bountyPick(ctx, p);
    return null;
  },
  main,
  freeRoute,
  setupRoute: setupShip
};

// third_party/hexplorers/engine/modules/sea/index.ts
function legal(s, player) {
  const st = seaState(s);
  const top = s.pending[s.pending.length - 1];
  if (top) {
    if (!top.players.includes(player)) return [];
    if (top.kind === BLOCKER) {
      const out = [];
      if (top.data.robber) for (const hex of legalRobberHexes(s)) out.push({ type: "sea/moveRobber", hex });
      for (const hex of corsairHexes(s)) out.push({ type: "sea/moveCorsair", hex });
      return out;
    }
    if (top.kind === BOUNTY_PICK) return pickOptions(s.bank, pickSize(s, top)).map((resources) => ({ type: "sea/pickBounty", resources }));
    return [];
  }
  if (player !== s.currentPlayer) return [];
  switch (s.phase) {
    case "setupRoad":
      return legalSetupShips(s).map((edge) => ({ type: "sea/placeSetupShip", edge }));
    case "roadBuilding":
      return s.freeRoadsLeft > 0 ? legalShips(s, player).map((edge) => ({ type: "sea/placeFreeShip", edge })) : [];
    case "main": {
      const out = [];
      const hand = s.players[player].hand;
      if (st.shipsLeft[player] > 0 && hand.wood >= SHIP_COST.wood && hand.wool >= SHIP_COST.wool) {
        for (const edge of legalShips(s, player)) out.push({ type: "sea/buildShip", edge });
      }
      for (const [from, to] of legalMoves(s, player)) out.push({ type: "sea/moveShip", from, to });
      return out;
    }
    default:
      return [];
  }
}
function invariants(s) {
  const st = s.ext.sea;
  if (!st) return ["no sea state"];
  const out = [];
  const ships = s.players.map(() => 0);
  s.routes.forEach((r, e) => {
    if (r?.kind !== "ship") return;
    ships[r.owner]++;
    if (!s.board.edges[e].sea) out.push(`a ship on land edge ${e}`);
  });
  s.players.forEach((p) => {
    if (st.shipsLeft[p.id] < 0 || st.shipsLeft[p.id] + ships[p.id] !== SHIPS) out.push(`player ${p.id} ships ${st.shipsLeft[p.id]}+${ships[p.id]}`);
    if (st.movedTurn[p.id] > s.turn) out.push(`player ${p.id} moved a ship in a later turn`);
  });
  if (st.corsair !== null && !isOpenSea(s, st.corsair)) out.push(`the corsair on ${st.corsair}, not open water`);
  if (st.landed) {
    st.landed.forEach((islands, p) => {
      if (new Set(islands).size !== islands.length) out.push(`player ${p} landed twice on an island`);
      if (islands.some((i) => !s.board.islands[i] || s.board.islands[i].home)) out.push(`player ${p} landed on home`);
    });
  }
  if (st.fog) {
    const f = st.fog;
    if (f.pool.length + Object.keys(f.drawn).length !== f.discs) out.push("fog number discs not conserved");
    for (const h of f.hidden) {
      if (f.drawn[h] !== void 0) out.push(`face-down hex ${h} has a number`);
      for (const v of s.board.hexes[h].vertices) if (s.buildings[v]) out.push(`a building beside face-down hex ${h}`);
    }
  }
  return out;
}
var sea = {
  id: "sea",
  rulesVersion: 1,
  init(s) {
    const objectives = s.board.objectives ?? [];
    const st = {
      corsair: s.board.features.corsair ?? null,
      shipsLeft: s.players.map(() => SHIPS),
      movedTurn: s.players.map(() => -1)
    };
    if (objectives.some((o) => o.id === "firstLanding")) st.landed = s.players.map(() => []);
    const fog = objectives.find((o) => o.id === "fog");
    if (fog) st.fog = { hidden: [...fog.hexes ?? []], pool: [...fog.numbers ?? []], drawn: {}, discs: fog.numbers?.length ?? 0 };
    s.ext.sea = st;
  },
  handle: handleSea,
  legal,
  hooks: {
    afterSetupPiece(ctx, player, piece, at2) {
      if (piece === "road" || piece === "ship" || piece === "bridge") revealBeside(ctx, player, at2);
    },
    numbersOf(s, hex, numbers) {
      const drawn = s.ext.sea?.fog?.drawn[hex.id];
      return drawn === void 0 ? numbers : [...numbers, drawn];
    },
    afterProduction(ctx, total) {
      const owed2 = bountyOwed(ctx.s, total);
      oweBounty(ctx, owed2, "production");
      return [...owed2.keys()].filter((p) => owed2.get(p) > 0);
    },
    afterYields(s, player, total) {
      const picks = bountyOwed(s, total).get(player) ?? 0;
      return picks > 0 ? { picks } : void 0;
    },
    robberStep(ctx, cause) {
      if (ctx.s.options.modules.includes("invasion")) return corsairStays(ctx.s) && offerBlockers(ctx, cause, { robber: false, victims: "anyone" });
      return offerBlockers(ctx, cause);
    },
    robberHexes(s, hexes) {
      return s.ext.sea?.fog ? hexes.filter((h) => !isHidden(s, h)) : hexes;
    },
    placeReason: (s, _player, piece, _at) => s.phase === "setupSettlement" ? "Place your starting house on a home island" : piece === "ship" ? "A ship needs open water in view" : "Explore the neighbouring fog before building here",
    canPlace(s, _player, piece, at2) {
      if (s.phase === "setupSettlement" && (piece === "settlement" || piece === "city") && !onHome(s, at2)) return false;
      if (!s.ext.sea?.fog) return true;
      if (piece === "settlement" || piece === "city") return !s.board.vertices[at2].hexes.some((h) => isHidden(s, h));
      const hexes = s.board.edges[at2].hexes;
      if (piece === "ship") return hexes.some((h) => isOpenSea(s, h));
      return hexes.some((h) => isKnownLand(s, h));
    },
    afterBuild(ctx, player, piece, at2, stage) {
      if (stage !== "reward") return;
      if (piece === "road" || piece === "ship" || piece === "bridge") revealBeside(ctx, player, at2);
      const st = seaState(ctx.s);
      if (piece === "settlement" && st.landed) {
        const island = islandOf(ctx.s, at2);
        if (island >= 0 && !ctx.s.board.islands[island].home && !st.landed[player].includes(island)) {
          st.landed[player].push(island);
          ctx.emit({ type: "sea/firstLanding", player, island, vertex: at2, points: FIRST_LANDING_POINTS });
        }
      }
    },
    canPlaceFreeRoute(s, player) {
      return legalShips(s, player, true).length > 0;
    },
    victoryPoints(s, player) {
      return (s.ext.sea?.landed?.[player].length ?? 0) * FIRST_LANDING_POINTS;
    },
    redact(s) {
      const fog = s.ext.sea?.fog;
      if (!fog) return;
      s.options = seenOptions(s.options, s.board, fog.hidden);
      s.board = seenBoard(s.board, fog.hidden);
      fog.pool = fog.pool.map(() => 0);
    }
  },
  bot: seaBot,
  invariants
};

// third_party/hexplorers/engine/modules/guilds/rules.ts
var TRACKS = ["learning", "commerce", "statecraft"];
var TRACK_COMMODITY = { learning: "paper", commerce: "cloth", statecraft: "silver" };
var COMMODITY_SUPPLY = 12;
var MAX_LEVEL = 5;
var ABILITY_LEVEL = 3;
var SEAT_LEVEL = 4;
var SEAT_POINTS = 2;
var TRADER_POINTS = 1;
var VENTURE_LIMIT = 4;
var PREFERRED_RATE = 2;
var EVENT_FACES = ["ship", "ship", "ship", "learning", "commerce", "statecraft"];
var covers = (level, red) => level > 0 && red <= level + 1;
var levelCost = (level) => level;
var guildsOf = (s) => s.ext.guilds;
var levelOf = (s, player, track) => s.ext.guilds?.levels[player]?.[track] ?? 0;
function citiesOf(s, player) {
  const out = [];
  s.buildings.forEach((b, v) => {
    if (b && b.owner === player && b.kind === "city") out.push(v);
  });
  return out;
}
function seatVertex(s, track) {
  const v = s.buildings.findIndex((b) => b?.seat === track);
  return v < 0 ? null : v;
}
function seatHolder(s, track) {
  const v = seatVertex(s, track);
  return v === null ? null : s.buildings[v].owner;
}
function seatSites(s, player) {
  const stack = !!s.options.knobs.stackUpgrades;
  return citiesOf(s, player).filter((v) => {
    const b = s.buildings[v];
    return !b.seat && (stack || !b.foundry) && !cutOff(s, v);
  });
}
function trackFrozen(s, player, track) {
  const v = seatVertex(s, track);
  return v !== null && s.buildings[v].owner === player && cutOff(s, v);
}
var RESOURCE_TERRAIN = /* @__PURE__ */ new Set(["hills", "forest", "pasture", "fields", "mountains"]);
function traderHexes(s, player) {
  const g = guildsOf(s);
  return s.board.hexes.filter(
    (h) => RESOURCE_TERRAIN.has(h.terrain) && !isConquered(s, h.id) && !(g.trader && g.trader.owner === player && g.trader.hex === h.id) && h.vertices.some((v) => s.buildings[v]?.owner === player)
  ).map((h) => h.id);
}
function owe(s, player, d) {
  s.pending.push({ kind: d.kind, players: [player], data: d });
}
function owedBy(s, player, kind) {
  const top = s.pending[s.pending.length - 1];
  if (!top || top.kind !== kind || !top.players.includes(player)) return null;
  return top.data;
}
var guildsPending = (p) => !!p && p.kind.startsWith("guilds/");

// third_party/hexplorers/engine/modules/garrisons/wardens.ts
var WARDEN_PIECES = 2;
var WALL_LIMIT = 3;
var WALL_HAND_BONUS = 2;
var garrisonsOf = (s) => s.ext.garrisons;
var invaded = (s) => s.options.modules.includes("invasion");
var wardenById = (s, id) => s.wardens.find((w) => w.id === id);
var wardenAt = (s, vertex) => s.wardens.find((w) => w.vertex === vertex);
var wardensOf = (s, player) => s.wardens.filter((w) => w.owner === player);
function freePieces(s, player, rank) {
  let n = 0;
  for (const w of s.wardens) if (w.owner === player && w.rank === rank) n++;
  return WARDEN_PIECES - n;
}
function musteredStrength(s, player) {
  let n = 0;
  for (const w of s.wardens) if (w.owner === player && w.mustered) n += w.rank;
  return n;
}
function wallsOf(s, player) {
  let n = 0;
  for (const b of s.buildings) if (b?.wall && b.owner === player) n++;
  return n;
}
function countingWalls(s, player) {
  let n = 0;
  s.buildings.forEach((b, v) => {
    if (b?.wall && b.owner === player && !buildingConquered(s, v)) n++;
  });
  return n;
}
function wallSites(s, player) {
  if (wallsOf(s, player) >= WALL_LIMIT) return [];
  const out = [];
  s.buildings.forEach((b, v) => {
    if (b && b.owner === player && b.kind === "city" && !b.wall) out.push(v);
  });
  return out;
}
var empty = (s, v) => !s.buildings[v] && !wardenAt(s, v);
var touchesRoute = (s, player, v) => s.board.vertices[v].edges.some((e) => s.routes[e]?.owner === player);
function recruitSpots(s, player) {
  const out = [];
  for (const v of s.board.vertices) if (empty(s, v.id) && touchesRoute(s, player, v.id)) out.push(v.id);
  return out;
}
function castleEdges(s) {
  const castle = s.board.features.castle;
  if (castle === void 0) return [];
  return s.board.hexes[castle].edges.filter((e) => !s.wardens.some((w) => w.edge === e));
}
function onCastle(s, edge) {
  const castle = s.board.features.castle;
  return edge !== null && castle !== void 0 && s.board.hexes[castle].edges.includes(edge);
}
function placeWarden(s, player, rank, at2, mustered = false) {
  const w = { id: newWardenId(s), owner: player, rank, mustered, vertex: at2.vertex, edge: at2.edge, musteredTurn: mustered ? s.turn : 0 };
  s.wardens.push(w);
  return w;
}
function wardensChanged(ctx) {
  if (!invaded(ctx.s)) updateLongestRoad(ctx);
}
function promoteBlocker(s, player, w) {
  if (!w || w.owner !== player) return "That is not your warden.";
  if (w.vertex === null && w.edge === null) return "That warden is not on the board.";
  if (w.rank >= 3) return "Champions are the highest rank.";
  const next = w.rank + 1;
  if (freePieces(s, player, next) <= 0) return "You have no free warden of the next rank.";
  if (next === 3 && levelOf(s, player, "statecraft") < ABILITY_LEVEL) return "Champions need Statecraft level 3.";
  if (garrisonsOf(s).promoted.includes(w.id)) return "A warden may be promoted once a turn.";
  return null;
}
function promote(ctx, w, free) {
  w.rank = w.rank + 1;
  garrisonsOf(ctx.s).promoted.push(w.id);
  ctx.emit({ type: "garrisons/promoted", player: w.owner, warden: w.id, rank: w.rank, free });
}
function canMuster(s, player, w) {
  if (!w || w.owner !== player || w.mustered) return false;
  if (w.vertex === null && w.edge === null) return false;
  return !(invaded(s) && onCastle(s, w.edge));
}
function muster(s, w) {
  w.mustered = true;
  w.musteredTurn = s.turn;
}
function reach(s, player, from) {
  const stops = /* @__PURE__ */ new Set();
  const foes = /* @__PURE__ */ new Set();
  const seen = /* @__PURE__ */ new Set();
  const queue = [[from, null]];
  seen.add(`${from}`);
  for (let qi = 0; qi < queue.length; qi++) {
    const [v, fam] = queue[qi];
    const own2 = s.buildings[v]?.owner === player;
    for (const e of s.board.vertices[v].edges) {
      const r = s.routes[e];
      if (!r || r.owner !== player) continue;
      const f = routeFamily(r.kind);
      if (fam !== null && f !== fam && !own2) continue;
      const ed = s.board.edges[e];
      const u = ed.a === v ? ed.b : ed.a;
      if (u === from) continue;
      const w = wardenAt(s, u);
      if (w && w.owner !== player) {
        foes.add(w.id);
        continue;
      }
      const b = s.buildings[u];
      if (b && b.owner !== player) continue;
      if (!b && !w) stops.add(u);
      const key6 = `${u}:${f}`;
      if (seen.has(key6) || !b && !w && breaksRoute(s, player, u)) continue;
      seen.add(key6);
      queue.push([u, f]);
    }
  }
  return { stops: [...stops].sort((a, b) => a - b), foes: [...foes].sort((a, b) => a - b) };
}
var canAct = (s, w) => !invaded(s) && w.mustered && w.musteredTurn < s.turn && w.vertex !== null;
function displaceTargets(s, w) {
  return reach(s, w.owner, w.vertex).foes.filter((id) => wardenById(s, id).rank < w.rank);
}
function unseat(ctx, w) {
  const s = ctx.s;
  const from = w.vertex;
  w.vertex = null;
  const { stops } = reach(s, w.owner, from);
  if (stops.length === 0) {
    s.wardens = s.wardens.filter((x) => x.id !== w.id);
    ctx.emit({ type: "garrisons/removed", player: w.owner, warden: w.id, reason: "noRetreat" });
    return;
  }
  const d = { kind: "garrisons/retreat", warden: w.id, from };
  s.pending.push({ kind: d.kind, players: [w.owner], data: d });
}
function retreatSpots(s, d) {
  const w = wardenById(s, d.warden);
  if (!w) return [];
  return reach(s, w.owner, d.from).stops;
}
function chaseOptions(s, w, blocker2) {
  if (w.vertex === null) return [];
  if (blocker2 === "robber") {
    const h = s.robberHex;
    if (h === null || !s.board.hexes[h].vertices.includes(w.vertex)) return [];
    return legalRobberHexes(s).map((hex) => ({ hex, victims: stealCandidates(s, hex, w.owner) }));
  }
  const c = corsairHex(s);
  if (c === null || !s.board.hexes[c].vertices.includes(w.vertex)) return [];
  return corsairHexes(s).map((hex) => ({ hex, victims: corsairVictims(s, hex, w.owner) }));
}

// third_party/hexplorers/engine/modules/guilds/ventures.ts
var newVentures = (s) => (s.options.moduleRules.guilds ?? 1) >= 3;
var ventureCopies = (s, def) => {
  const mods = s.options.modules;
  if (def.needs && !def.needs.every((m) => mods.includes(m))) return 0;
  if (def.without?.some((m) => mods.includes(m))) return 0;
  return newVentures(s) ? def.count : def.was;
};
var ventureKinds = (s) => cardKinds(s).filter((k) => k !== "oil");
function ventureCards(s, player) {
  let n = 0;
  for (const k of ventureKinds(s)) n += s.players[player].hand[k];
  return n;
}
var points = (s, p) => totalVictoryPoints(s, p);
function othersFrom(s, player) {
  const n = s.players.length;
  return Array.from({ length: n - 1 }, (_, i) => (player + 1 + i) % n);
}
function moveKind(ctx, from, to, kind, n, reason) {
  if (n > 0) moveCards(ctx, from, to, cards({ [kind]: n }), reason);
}
function hexesBeside(s, player, terrain) {
  return s.board.hexes.filter((h) => h.terrain === terrain && h.vertices.some((v) => s.buildings[v]?.owner === player)).map((h) => h.id);
}
function harvest(ctx, player, terrain, r, reason) {
  const want = 2 * hexesBeside(ctx.s, player, terrain).length;
  moveKind(ctx, null, player, r, Math.min(want, ctx.s.bank[r]), reason);
}
function takeFromEach(ctx, player, kind, n, reason) {
  for (const o of othersFrom(ctx.s, player)) moveKind(ctx, o, player, kind, Math.min(n, ctx.s.players[o].hand[kind]), reason);
}
var currentNumbers = (s, hex) => guildsOf(s).numbers[hex] ?? s.board.hexes[hex].numbers;
var inner = (s, hex) => {
  const h = s.board.hexes[hex];
  return h.neighbors.length === 6 && h.neighbors.every((n) => s.board.hexes[n].terrain !== "sea");
};
function swappable(s, hex) {
  const h = s.board.hexes[hex];
  if (h.terrain === "sea" || h.terrain === "lake") return null;
  const nums = numbersOf(s, h);
  if (nums.length !== 1 || (newVentures(s) ? [5, 6, 8, 9] : [2, 6, 8, 12]).includes(nums[0]) || !currentNumbers(s, hex).includes(nums[0])) return null;
  if (s.options.modules.includes("invasion") && !inner(s, hex)) return null;
  return nums[0];
}
function replaceOne(nums, from, to) {
  const out = nums.slice();
  out[out.indexOf(from)] = to;
  return out;
}
function resurveyed(s, a, b) {
  const da = swappable(s, a);
  const db = swappable(s, b);
  return { [a]: replaceOne(currentNumbers(s, a), da, db), [b]: replaceOne(currentNumbers(s, b), db, da) };
}
var coastal = (s, vertex) => {
  const hexes = s.board.vertices[vertex].hexes;
  return hexes.length < 3 || hexes.some((h) => s.board.hexes[h].terrain === "sea");
};
var coastBuildings = (s, player) => s.buildings.filter((b, v) => b?.owner === player && coastal(s, v)).length;
var townCost = (s) => cards(newVentures(s) ? { wheat: 2, ore: 1 } : { wheat: 1, ore: 2 });
var dowryOwed = (s, p, giver) => !newVentures(s) || points(s, giver) - points(s, p) >= 2 ? 2 : 1;
var unrestLoss = (s, n) => newVentures(s) ? Math.ceil(n / 3) : Math.floor(n / 2);
var unrestFloor = (s) => newVentures(s) ? 3 : 2;
function lightHexes(s, player) {
  const lit = guildsOf(s).lit ?? [];
  return s.board.hexes.filter((h) => isLand(h.terrain) && h.vertices.some((v) => s.buildings[v]?.owner === player) && !lit.some((l) => l.owner === player && l.hex === h.id)).map((h) => h.id);
}
function riverEdge(s, edge) {
  const rivers2 = s.board.features.rivers;
  if (!rivers2) return false;
  return s.board.edges[edge].hexes.some((h) => rivers2.some((r) => r.hexes.includes(h)));
}
function openRoad(s, edge) {
  const r = s.routes[edge];
  if (!r || r.kind === "bridge") return false;
  const ed = s.board.edges[edge];
  return [ed.a, ed.b].some(
    (v) => s.buildings[v]?.owner !== r.owner && !s.wardens.some((w) => w.vertex === v && w.owner === r.owner) && !s.board.vertices[v].edges.some((e) => e !== edge && s.routes[e]?.owner === r.owner)
  );
}
function taxed(s, hex, player) {
  const out = /* @__PURE__ */ new Set();
  for (const v of s.board.hexes[hex].vertices) {
    const b = s.buildings[v];
    if (b && b.owner !== player && !buildingConquered(s, v) && stealableCount(s, b.owner) > 0) out.add(b.owner);
  }
  return [...out].sort((a, c) => a - c);
}
function forgeChoices(s, player) {
  const ok = wardensOf(s, player).filter((w) => promoteBlocker(s, player, w) === null);
  const out = ok.map((w) => [w.id]);
  for (const a of ok) {
    const g = garrisonsOf(s);
    const after = {
      ...s,
      wardens: s.wardens.map((w) => w.id === a.id ? { ...w, rank: w.rank + 1 } : w),
      ext: { ...s.ext, garrisons: { ...g, promoted: [...g.promoted, a.id] } }
    };
    for (const b of wardensOf(after, player)) {
      if ((s.options.moduleRules.guilds < 2 ? b.id > a.id : b.id !== a.id) && promoteBlocker(after, player, b) === null) out.push([a.id, b.id]);
    }
  }
  return out;
}
var plantRanks = (s, player, rank) => [1, 2, 3].filter((r) => r <= rank && freePieces(s, player, r) > 0);
function plantSpots(s, player, edge) {
  if (invaded(s)) return edge !== null && !s.wardens.some((w) => w.edge === edge) ? [edge] : [];
  return recruitSpots(s, player);
}
function treacheryRemove(ctx, thief, wardenId) {
  const s = ctx.s;
  const w = wardenById(s, wardenId);
  s.wardens = s.wardens.filter((x) => x.id !== w.id);
  ctx.emit({ type: "garrisons/removed", player: w.owner, warden: w.id, reason: "treachery" });
  wardensChanged(ctx);
  if (plantRanks(s, thief, w.rank).length > 0 && plantSpots(s, thief, w.edge).length > 0) {
    owe(s, thief, { kind: "guilds/plant", rank: w.rank, mustered: w.mustered, edge: invaded(s) ? w.edge : null });
  }
}
var dicePairFor = (t) => {
  const a = Math.max(1, t - 6);
  return [a, t - a];
};
var VENTURES = {
  // ------------------------------------------------------------- Learning
  augury: {
    track: "learning",
    count: 1,
    was: 2,
    name: "Augury",
    text: "Before you roll, name the production dice. The event die is rolled as usual.",
    beforeRoll: true,
    options: () => Array.from({ length: 11 }, (_, i) => ({ dice: dicePairFor(i + 2) })),
    validate: (_s, _p, { dice }) => Array.isArray(dice) && dice.length === 2 && dice.every((d) => Number.isInteger(d) && d >= 1 && d <= 6) ? null : "Name two dice from 1 to 6.",
    play: (ctx, _p, { dice }) => {
      guildsOf(ctx.s).settled = [dice[0], dice[1]];
    }
  },
  hoist: {
    track: "learning",
    count: 3,
    was: 2,
    name: "Hoist",
    text: "Your next improvement costs one commodity less (a first level can cost nothing). One hoist to an improvement."
  },
  masonry: {
    track: "learning",
    count: 1,
    was: 1,
    name: "Masonry",
    text: "Raise a wall under one of your towns for free.",
    needs: ["garrisons"],
    options: (s, p) => wallSites(s, p).map((vertex) => ({ vertex })),
    play: (ctx, p, { vertex }) => {
      ctx.s.buildings[vertex].wall = true;
      ctx.emit({ type: "garrisons/wall", player: p, vertex, free: true });
    }
  },
  resurvey: {
    track: "learning",
    count: 2,
    was: 2,
    name: "Resurvey",
    text: "Swap two number discs, neither of them a 5, 6, 8 or 9. The robber stays where it is.",
    options: (s) => {
      const hexes = s.board.hexes.map((h) => h.id).filter((h) => swappable(s, h) !== null);
      const out = [];
      for (const a of hexes) for (const b of hexes) if (a < b && swappable(s, a) !== swappable(s, b)) out.push({ hexes: [a, b] });
      return out;
    },
    play: (ctx, p, { hexes }) => {
      const s = ctx.s;
      const [a, b] = hexes;
      Object.assign(guildsOf(s).numbers, resurveyed(s, a, b));
      ctx.emit({ type: "guilds/numbersSwapped", player: p, hexes: [a, b] });
    }
  },
  waterworks: {
    track: "learning",
    count: 2,
    was: 2,
    name: "Waterworks",
    text: "Take 2 wheat for each fields hex beside at least one of your buildings.",
    options: () => [{}],
    play: (ctx, p) => harvest(ctx, p, "fields", "wheat", "waterworks")
  },
  townPlanning: {
    track: "learning",
    count: 2,
    was: 2,
    name: "Town Planning",
    text: "Raise one of your houses to a town for 2 wheat and 1 ore.",
    options: (s, p) => hasResources(s.players[p].hand, townCost(s)) ? legalCities(s, p).map((vertex) => ({ vertex })) : [],
    play: (ctx, p, { vertex }) => {
      const s = ctx.s;
      const me = s.players[p];
      const b = s.buildings[vertex];
      moveCards(ctx, p, null, townCost(s), "charter");
      b.kind = "city";
      if (b.lying) delete b.lying;
      else {
        me.settlementsLeft++;
        me.citiesLeft--;
      }
      ctx.emit({ type: "cityBuilt", player: p, vertex });
      built(ctx, p, "city", vertex, false);
    }
  },
  // (Retired with the guilds' third rules, for the salvage: kept for games recorded before.)
  deepSeams: {
    track: "learning",
    count: 0,
    was: 2,
    name: "Deep Seams",
    text: "Take 2 ore for each mountains hex beside at least one of your buildings.",
    options: () => [{}],
    play: (ctx, p) => harvest(ctx, p, "mountains", "ore", "deepSeams")
  },
  // (Retired with the guilds' third rules, for the pilot: kept for games recorded before.)
  pathfinders: {
    track: "learning",
    count: 0,
    was: 2,
    name: "Pathfinders",
    text: "Build two roads for free (with Sea Lanes, ships too; never bridges).",
    options: (s, p) => freeRouteOpen(s, p) ? [{}] : [],
    play: (ctx, p) => {
      const s = ctx.s;
      s.freeRoadsLeft = modulesOf(s).some((m) => m.hooks?.canPlaceFreeRoute) ? 2 : Math.min(2, s.players[p].roadsLeft);
      s.resumePhase = "main";
      s.phase = "roadBuilding";
    }
  },
  forge: {
    track: "learning",
    count: 1,
    was: 2,
    name: "Forge",
    text: "Promote up to two of your wardens for free, each no more than once this turn.",
    needs: ["garrisons"],
    options: (s, p) => forgeChoices(s, p).map((wardens) => ({ wardens })),
    play: (ctx, p, { wardens }) => {
      for (const id of wardens) {
        const w = wardenById(ctx.s, id);
        const why = promoteBlocker(ctx.s, p, w);
        assert(why === null, why ?? "");
        promote(ctx, w, true);
      }
    }
  },
  encyclopaedia: {
    track: "learning",
    count: 1,
    was: 1,
    name: "Encyclopaedia",
    text: "A victory point, shown as soon as it is drawn.",
    victory: true
  },
  salvage: {
    track: "learning",
    count: 2,
    was: 0,
    name: "Salvage",
    text: "Wreckage washes up: take a resource of your choice from the supply for each of your buildings on the coast, at most three.",
    options: (s, p) => coastBuildings(s, p) > 0 && RESOURCES.some((r) => s.bank[r] > 0) ? [{}] : [],
    play: (ctx, p) => {
      for (let i = 0; i < Math.min(3, coastBuildings(ctx.s, p)); i++) owe(ctx.s, p, { kind: "guilds/pick", salvage: true });
    }
  },
  pilot: {
    track: "learning",
    count: 1,
    was: 0,
    name: "Pilot",
    text: "Build a road for free (with Sea Lanes, a ship; never a bridge), and take 1 brick and 1 wood from the supply.",
    options: (s, p) => freeRouteOpen(s, p) ? [{}] : [],
    play: (ctx, p) => {
      const s = ctx.s;
      for (const r of ["brick", "wood"]) moveKind(ctx, null, p, r, Math.min(1, s.bank[r]), "pilot");
      s.freeRoadsLeft = modulesOf(s).some((m) => m.hooks?.canPlaceFreeRoute) ? 1 : Math.min(1, s.players[p].roadsLeft);
      s.resumePhase = "main";
      s.phase = "roadBuilding";
    }
  },
  // ------------------------------------------------------------- Commerce
  barter: {
    track: "commerce",
    count: 2,
    was: 2,
    name: "Barter",
    text: "Offer each other player one of your resources: each must give you a commodity of their choice for it. Anyone with no commodity keeps the trade off.",
    options: (s, p) => {
      const mine = RESOURCES.some((r) => s.players[p].hand[r] > 0);
      const theirs = COMMODITIES.some((c) => s.bank[c] + s.players[p].hand[c] < COMMODITY_SUPPLY);
      return mine && theirs ? [{}] : [];
    },
    play: (ctx, p) => {
      const s = ctx.s;
      const queue = othersFrom(s, p).filter((o) => COMMODITIES.some((c) => s.players[o].hand[c] > 0));
      owe(s, p, { kind: "guilds/barter", queue });
    }
  },
  tribute: {
    track: "commerce",
    count: 2,
    was: 2,
    name: "Tribute",
    text: "Look at the hand of a player with more points than you, and take any two of their cards.",
    options: (s, p) => othersFrom(s, p).filter((o) => points(s, o) > points(s, p) && ventureCards(s, o) > 0).map((target) => ({ target })),
    play: (ctx, p, { target }) => {
      const s = ctx.s;
      const seen = cards({});
      for (const k of ventureKinds(s)) seen[k] = s.players[target].hand[k];
      owe(s, p, { kind: "guilds/tribute", target, left: Math.min(2, ventureCards(s, target)), seen });
    }
  },
  trader: {
    track: "commerce",
    count: 4,
    was: 6,
    name: "The Trader",
    text: "Put the trader on a hex beside one of your buildings. While you hold it, it's worth a point and you trade that hex's resource 2:1.",
    options: (s, p) => traderHexes(s, p).map((hex) => ({ hex })),
    play: (ctx, p, { hex }) => {
      guildsOf(ctx.s).trader = { hex, owner: p };
      ctx.emit({ type: "guilds/trader", player: p, hex });
    }
  },
  // (Retired with the guilds' third rules, for the trade wind: kept for games recorded before.)
  charterFleet: {
    track: "commerce",
    count: 0,
    was: 2,
    name: "Charter Fleet",
    text: "Name a resource or commodity: until your turn ends, you trade it with the bank 2:1.",
    options: (s) => ventureKinds(s).filter((k) => !guildsOf(s).charter.includes(k)).map((kind) => ({ kind })),
    play: (ctx, p, { kind }) => {
      guildsOf(ctx.s).charter.push(kind);
      ctx.emit({ type: "guilds/charter", player: p, card: kind });
    }
  },
  cornerMarket: {
    track: "commerce",
    count: 3,
    was: 4,
    name: "Corner the Market",
    text: "Name a resource (or oil, with Oil): every other player gives you two of it, or the one they have.",
    options: (s) => [...RESOURCES, ...s.ext.oil ? ["oil"] : []].map((kind) => ({ kind })),
    play: (ctx, p, { kind }) => {
      if (kind !== "oil") return takeFromEach(ctx, p, kind, 2, "cornerMarket");
      const others = othersFrom(ctx.s, p);
      const taken = others.map(() => 0);
      let room = oilRoom(ctx.s, p);
      for (let round = 0; round < 2; round++) {
        others.forEach((o, k) => {
          if (room > 0 && ctx.s.players[o].hand.oil > taken[k]) {
            taken[k]++;
            room--;
          }
        });
      }
      others.forEach((o, k) => moveKind(ctx, o, p, "oil", taken[k], "cornerMarket"));
    }
  },
  // (Retired with the guilds' third rules, for customs: kept for games recorded before.)
  cartel: {
    track: "commerce",
    count: 0,
    was: 2,
    name: "Cartel",
    text: "Name a commodity: every other player gives you one of it.",
    options: () => COMMODITIES.map((kind) => ({ kind })),
    play: (ctx, p, { kind }) => takeFromEach(ctx, p, kind, 1, "cartel")
  },
  tradeWind: {
    track: "commerce",
    count: 2,
    was: 0,
    name: "Trade Wind",
    text: "Until your turn ends, every trade you make with the bank costs one card fewer (4:1 becomes 3:1, 3:1 becomes 2:1, never better than 2:1).",
    options: (s) => guildsOf(s).wind ? [] : [{}],
    play: (ctx) => {
      guildsOf(ctx.s).wind = true;
    }
  },
  customs: {
    track: "commerce",
    count: 2,
    was: 0,
    name: "Customs",
    text: "Name a resource or commodity: every other player holding two or more of it hands you one.",
    options: (s) => ventureKinds(s).map((kind) => ({ kind })),
    play: (ctx, p, { kind }) => {
      for (const o of othersFrom(ctx.s, p)) if (ctx.s.players[o].hand[kind] >= 2) moveKind(ctx, o, p, kind, 1, "customs");
    }
  },
  stockpile: {
    track: "commerce",
    count: 2,
    was: 0,
    name: "Stockpile",
    text: "Take one of each commodity from the supply (as many as it has).",
    options: (s) => COMMODITIES.some((c) => s.bank[c] > 0) ? [{}] : [],
    play: (ctx, p) => {
      for (const c of COMMODITIES) moveKind(ctx, null, p, c, Math.min(1, ctx.s.bank[c]), "stockpile");
    }
  },
  // ------------------------------------------------------------- Statecraft
  rightOfWay: {
    track: "statecraft",
    count: 1,
    was: 2,
    name: "Right of Way",
    text: "Remove an open road or ship (never a bridge). If it was yours, you may build one of the same kind for free. Taking one off a river costs a coin.",
    options: (s, p) => s.routes.map((_, edge) => edge).filter((edge) => openRoad(s, edge) && (!riverEdge(s, edge) || s.players[p].coins >= 1)).map((edge) => ({ edge })),
    play: (ctx, p, { edge }) => {
      const s = ctx.s;
      const { owner, kind } = s.routes[edge];
      if (riverEdge(s, edge)) addCoins(ctx, p, -1, "rightOfWay");
      s.routes[edge] = null;
      if (kind === "ship") returnShip(s, owner);
      else s.players[owner].roadsLeft++;
      ctx.emit({ type: "guilds/routeRemoved", player: p, owner, edge, kind: kind === "ship" ? "ship" : "road" });
      updateLongestRoad(ctx);
      if (owner === p) owe(s, p, { kind: "guilds/rebuild", ship: kind === "ship" });
    }
  },
  rally: {
    track: "statecraft",
    count: 2,
    was: 2,
    name: "Rally",
    text: "Muster all your wardens for free.",
    needs: ["garrisons"],
    options: (s, p) => wardensOf(s, p).some((w) => canMuster(s, p, w)) ? [{}] : [],
    play: (ctx, p) => {
      const ids = [];
      for (const w of wardensOf(ctx.s, p)) {
        if (!canMuster(ctx.s, p, w)) continue;
        muster(ctx.s, w);
        ids.push(w.id);
      }
      ctx.emit({ type: "garrisons/mustered", player: p, wardens: ids, free: true });
    }
  },
  spymaster: {
    track: "statecraft",
    count: 2,
    was: 3,
    name: "Spymaster",
    text: "Look at another player's ventures and take one.",
    options: (s, p) => othersFrom(s, p).filter((o) => guildsOf(s).hands[o].length > 0).map((target) => ({ target })),
    play: (ctx, p, { target }) => owe(ctx.s, p, { kind: "guilds/spy", target, seen: guildsOf(ctx.s).hands[target].slice() })
  },
  agitators: {
    track: "statecraft",
    count: 2,
    was: 2,
    name: "Agitators",
    text: "Displace an opponent's warden standing beside your routes, without a warden of your own. Its owner moves it away. Under Invasion, capture a raider from any hex instead.",
    needs: ["garrisons"],
    options: (s, p) => invaded(s) ? s.board.hexes.filter((h) => raidersOn(s, h.id) > 0).map((h) => ({ hex: h.id })) : s.wardens.filter((w) => w.owner !== p && w.vertex !== null && touchesRoute(s, p, w.vertex)).map((w) => ({ warden: w.id })),
    play: (ctx, p, { warden, hex }) => {
      if (hex !== void 0) {
        captureRaider(ctx.s, p, hex);
        ctx.emit({ type: "guilds/raiderCaptured", player: p, hex });
        return;
      }
      const w = wardenById(ctx.s, warden);
      ctx.emit({ type: "garrisons/displaced", player: p, warden: null, target: w.id, targetOwner: w.owner, from: w.vertex });
      unseat(ctx, w);
      wardensChanged(ctx);
    }
  },
  unrest: {
    track: "statecraft",
    count: 2,
    was: 2,
    name: "Unrest",
    text: "Every player with at least as many points as you discards a third of their cards, rounded up (nobody with fewer than three).",
    options: () => [{}],
    play: (ctx, p) => {
      const s = ctx.s;
      const hit = othersFrom(s, p).filter((o) => points(s, o) >= points(s, p) && ventureCards(s, o) >= unrestFloor(s));
      for (let i = hit.length - 1; i >= 0; i--) owe(s, hit[i], { kind: "guilds/discard", left: unrestLoss(s, ventureCards(s, hit[i])) });
    }
  },
  taxCollectors: {
    track: "statecraft",
    count: 2,
    was: 2,
    name: "Tax Collectors",
    text: "Move the robber to a new hex and take a card from each player with a building there. Under Invasion, with no robber, choose any land hex instead.",
    options: (s, p) => s.robberHex !== null ? legalRobberHexes(s).map((hex) => ({ hex })) : s.options.modules.includes("invasion") ? s.board.hexes.filter((h) => isLand(h.terrain) && taxed(s, h.id, p).length > 0).map((h) => ({ hex: h.id })) : [],
    play: (ctx, p, { hex }) => {
      const s = ctx.s;
      if (s.robberHex === null) {
        for (const v of taxed(s, hex, p)) doSteal(ctx, p, v, false, "venture");
        return;
      }
      const from = s.robberHex;
      s.robberHex = hex;
      ctx.emit({ type: "robberMoved", player: p, from, to: hex });
      const victims = stealCandidates(s, hex, p).filter((v) => stealableCount(s, v) > 0);
      if (victims.length === 0) ctx.emit({ type: "nothingToSteal", player: p });
      for (const v of victims) doSteal(ctx, p, v, false, "venture");
    }
  },
  treachery: {
    track: "statecraft",
    count: 1,
    was: 2,
    name: "Treachery",
    text: "Another player gives up a warden of their choice. You may put one of yours of the same rank or lower in play, mustered or resting as theirs was.",
    needs: ["garrisons"],
    options: (s, p) => othersFrom(s, p).filter((o) => wardensOf(s, o).some((w) => w.vertex !== null || w.edge !== null)).map((target) => ({ target })),
    play: (ctx, p, { target }) => {
      const s = ctx.s;
      const theirs = wardensOf(s, target).filter((w) => w.vertex !== null || w.edge !== null);
      if (theirs.length === 1) treacheryRemove(ctx, p, theirs[0].id);
      else owe(s, target, { kind: "guilds/surrender", thief: p });
    }
  },
  grandCharter: {
    track: "statecraft",
    count: 1,
    was: 1,
    name: "Grand Charter",
    text: "A victory point, shown as soon as it is drawn.",
    victory: true
  },
  dowry: {
    track: "statecraft",
    count: 1,
    was: 2,
    name: "Dowry",
    text: "Every player with more points than you gives you a card of their choice, or two if they lead you by two points or more.",
    options: () => [{}],
    play: (ctx, p) => {
      const s = ctx.s;
      const givers = othersFrom(s, p).filter((o) => points(s, o) > points(s, p) && ventureCards(s, o) > 0);
      for (let i = givers.length - 1; i >= 0; i--) {
        owe(s, givers[i], { kind: "guilds/give", to: p, left: Math.min(dowryOwed(s, p, givers[i]), ventureCards(s, givers[i])), only: "cards", reason: "dowry" });
      }
    }
  },
  lighthouse: {
    track: "statecraft",
    count: 2,
    was: 0,
    name: "Lighthouse",
    without: ["invasion"],
    text: "Light a lighthouse on a land hex beside one of your buildings: until your next turn begins, the robber cannot be sent there. One lighthouse at a time for you.",
    options: (s, p) => lightHexes(s, p).map((hex) => ({ hex })),
    play: (ctx, p, { hex }) => {
      const g = guildsOf(ctx.s);
      g.lit = [...(g.lit ?? []).filter((l) => l.owner !== p), { hex, owner: p }];
      ctx.emit({ type: "guilds/lit", player: p, hex });
    }
  }
};
function paramsKey(p) {
  return ["dice", "vertex", "hexes", "hex", "kind", "target", "edge", "wardens", "warden"].filter((k) => p[k] !== void 0).map((k) => `${k}=${JSON.stringify(p[k])}`).join("|");
}
function paramsOf(a) {
  const out = {};
  for (const k of ["dice", "vertex", "hexes", "hex", "kind", "target", "edge", "wardens", "warden"]) if (a[k] !== void 0) out[k] = a[k];
  return out;
}

// third_party/hexplorers/engine/modules/guilds/deck.ts
function buildDecks(s, rng) {
  const decks = { learning: [], commerce: [], statecraft: [] };
  for (const [id, def] of Object.entries(VENTURES)) {
    for (let i = 0; i < ventureCopies(s, def); i++) decks[def.track].push(id);
  }
  for (const t of TRACKS) rng.shuffle(decks[t]);
  return decks;
}
function returnVenture(s, card) {
  guildsOf(s).decks[VENTURES[card].track].unshift(card);
}
function takeFromHand(s, player, card) {
  const hand = guildsOf(s).hands[player];
  hand.splice(hand.indexOf(card), 1);
}
function drawVenture(ctx, player, track) {
  const s = ctx.s;
  const g = guildsOf(s);
  const card = g.decks[track].pop();
  if (!card) return null;
  if (VENTURES[card].victory) {
    g.shown[player].push(card);
    ctx.emit({ type: "guilds/shown", player, card });
  } else {
    g.hands[player].push(card);
    ctx.emit({ type: "guilds/drew", player, track, card });
    if (player !== s.currentPlayer) checkVentureLimit(s, player);
  }
  return card;
}
function checkVentureLimit(s, player) {
  if (guildsOf(s).hands[player].length <= VENTURE_LIMIT) return;
  if (s.pending.some((p) => p.kind === "guilds/ventureLimit" && p.players.includes(player))) return;
  owe(s, player, { kind: "guilds/ventureLimit" });
}
var anyDeck = (s) => TRACKS.some((t) => guildsOf(s).decks[t].length > 0);
function oweVentureChoice(s, players) {
  if (!anyDeck(s)) return;
  for (let i = players.length - 1; i >= 0; i--) owe(s, players[i], { kind: "guilds/drawChoice" });
}

// third_party/hexplorers/engine/modules/guilds/improve.ts
function seatChange(s, player, track, level) {
  if (level < SEAT_LEVEL) return "none";
  const holder = seatHolder(s, track);
  if (level === SEAT_LEVEL) return holder === null ? "take" : "none";
  if (guildsOf(s).seatsForGood.includes(track)) return "none";
  return holder === player ? "keep" : "take";
}
var improveCost = (s, player, track, hoist) => Math.max(0, levelCost(guildsOf(s).levels[player][track] + 1) - (hoist ? 1 : 0));
function improveError(s, player, a) {
  const g = guildsOf(s);
  const { track, hoist, vertex } = a;
  if (!TRACKS.includes(track)) return "Unknown track.";
  const level = g.levels[player][track];
  if (level >= MAX_LEVEL) return "That track is complete.";
  if (citiesOf(s, player).length === 0) return "Improvements need a town.";
  if (trackFrozen(s, player, track)) return "That track's seat is cut off.";
  if (hoist !== void 0 && typeof hoist !== "boolean") return "Invalid hoist.";
  if (hoist && !g.hands[player].includes("hoist")) return "You have no hoist.";
  const cost = improveCost(s, player, track, !!hoist);
  if (s.players[player].hand[TRACK_COMMODITY[track]] < cost) return `You need ${cost} ${TRACK_COMMODITY[track]}.`;
  const change = seatChange(s, player, track, level + 1);
  if (level + 1 >= SEAT_LEVEL && change !== "keep") {
    const sites = seatSites(s, player);
    if (sites.length === 0) return "You need a town that could hold a seat.";
    if (change === "take" && (vertex === void 0 || !sites.includes(vertex))) return "Choose a town for the seat.";
  }
  if (change !== "take" && vertex !== void 0) return "There is no seat to place.";
  return null;
}
function improveOptions(s, player) {
  const out = [];
  const g = guildsOf(s);
  const hoists = g.hands[player].includes("hoist") ? [false, true] : [false];
  for (const track of TRACKS) {
    const level = g.levels[player][track];
    if (level >= MAX_LEVEL) continue;
    const vertices = seatChange(s, player, track, level + 1) === "take" ? seatSites(s, player) : [void 0];
    for (const hoist of hoists) {
      for (const vertex of vertices) {
        const a = { type: "guilds/improve", track };
        if (hoist) a.hoist = true;
        if (vertex !== void 0) a.vertex = vertex;
        if (improveError(s, player, a) === null) out.push(a);
      }
    }
  }
  return out;
}
function improve(ctx, player, a) {
  const s = ctx.s;
  const g = guildsOf(s);
  const err = improveError(s, player, a);
  assert(err === null, err ?? "");
  const c = TRACK_COMMODITY[a.track];
  const cost = improveCost(s, player, a.track, !!a.hoist);
  moveCards(ctx, player, null, cards({ [c]: cost }), "improvement");
  if (a.hoist) {
    takeFromHand(s, player, "hoist");
    returnVenture(s, "hoist");
    ctx.emit({ type: "guilds/played", player, card: "hoist" });
  }
  const level = ++g.levels[player][a.track];
  ctx.emit({ type: "guilds/improved", player, track: a.track, level });
  const change = seatChange(s, player, a.track, level);
  const forGood = level === MAX_LEVEL;
  if (change === "take") {
    const from = seatVertex(s, a.track);
    const was = from === null ? null : s.buildings[from].owner;
    if (from !== null) delete s.buildings[from].seat;
    s.buildings[a.vertex].seat = a.track;
    if (forGood) g.seatsForGood.push(a.track);
    ctx.emit({ type: "guilds/seat", player, track: a.track, vertex: a.vertex, from, was, forGood });
  } else if (change === "keep") {
    g.seatsForGood.push(a.track);
    const at2 = seatVertex(s, a.track);
    ctx.emit({ type: "guilds/seat", player, track: a.track, vertex: at2, from: at2, was: player, forGood: true });
  }
}

// third_party/hexplorers/engine/modules/guilds/actions.ts
var resolved = (s) => s.pending.pop();
function requireMain(s, player) {
  assert(s.pending.length === 0, "Another decision has to be made first.");
  assert(player === s.currentPlayer, "It is not your turn.");
  assert(s.phase === "main", `Not allowed during ${s.phase}.`);
}
var givable = (s, only) => only === "commodities" ? [...COMMODITIES] : ventureKinds(s);
var holdsAny = (s, p, kinds) => kinds.some((k) => s.players[p].hand[k] > 0);
var distinct = (hand) => [...new Set(hand)].filter((c) => c !== "hidden");
function handleGuilds(ctx, player, a) {
  const s = ctx.s;
  const g = guildsOf(s);
  switch (a.type) {
    case "guilds/improve":
      requireMain(s, player);
      improve(ctx, player, a);
      return;
    case "guilds/play": {
      const def = VENTURES[a.card];
      assert(def && def.play, "You cannot play that card on its own.");
      assert(s.pending.length === 0, "Another decision has to be made first.");
      assert(player === s.currentPlayer, "It is not your turn.");
      assert(s.phase === (def.beforeRoll ? "roll" : "main"), def.beforeRoll ? "Play it before you roll." : "Ventures are played after the roll.");
      assert(g.hands[player].includes(a.card), "You do not have that card.");
      const params = paramsOf(a);
      const err = def.validate ? def.validate(s, player, params) : def.options(s, player).some((o) => paramsKey(o) === paramsKey(params)) ? null : "You cannot play that card like that.";
      assert(err === null, err ?? "");
      takeFromHand(s, player, a.card);
      returnVenture(s, a.card);
      ctx.emit({ type: "guilds/played", player, card: a.card });
      def.play(ctx, player, params);
      return;
    }
    case "guilds/discardVenture": {
      assert(owedBy(s, player, "guilds/ventureLimit"), "You do not need to discard a venture.");
      assert(g.hands[player].includes(a.card), "You do not have that card.");
      takeFromHand(s, player, a.card);
      returnVenture(s, a.card);
      ctx.emit({ type: "guilds/ventureDiscarded", player, track: VENTURES[a.card].track });
      if (g.hands[player].length <= VENTURE_LIMIT) resolved(s);
      return;
    }
    case "guilds/give": {
      const d = owedBy(s, player, "guilds/give");
      assert(d, "You owe nobody a card.");
      const kinds = givable(s, d.only);
      assert(kinds.includes(a.card) && s.players[player].hand[a.card] > 0, "You cannot give that.");
      moveKind(ctx, player, d.to, a.card, 1, d.reason);
      d.left--;
      if (d.left <= 0 || !holdsAny(s, player, kinds)) resolved(s);
      return;
    }
    case "guilds/discardCard": {
      const d = owedBy(s, player, "guilds/discard");
      assert(d, "You do not need to discard.");
      assert(ventureKinds(s).includes(a.card) && s.players[player].hand[a.card] > 0, "You cannot discard that.");
      moveKind(ctx, player, null, a.card, 1, "unrest");
      d.left--;
      if (d.left <= 0 || ventureCards(s, player) === 0) resolved(s);
      return;
    }
    case "guilds/take": {
      const d = owedBy(s, player, "guilds/tribute");
      assert(d, "There is nothing for you to take.");
      assert(ventureKinds(s).includes(a.card) && s.players[d.target].hand[a.card] > 0, "They do not have that.");
      moveKind(ctx, d.target, player, a.card, 1, "tribute");
      d.seen[a.card]--;
      d.left--;
      if (d.left <= 0 || ventureCards(s, d.target) === 0) resolved(s);
      return;
    }
    case "guilds/takeVenture": {
      const d = owedBy(s, player, "guilds/spy");
      assert(d, "There is nothing for you to take.");
      if (a.card !== null) {
        assert(g.hands[d.target].includes(a.card), "They do not have that card.");
        takeFromHand(s, d.target, a.card);
        g.hands[player].push(a.card);
        ctx.emit({ type: "guilds/ventureTaken", thief: player, victim: d.target, card: a.card });
      }
      resolved(s);
      return;
    }
    case "guilds/pick": {
      const d = owedBy(s, player, "guilds/pick");
      assert(d, "There is nothing for you to pick.");
      if (a.resource === null) assert(RESOURCES.every((r) => s.bank[r] === 0), "Pick a resource.");
      else {
        assert(RESOURCES.includes(a.resource) && s.bank[a.resource] > 0, "The supply has none of that.");
        moveKind(ctx, null, player, a.resource, 1, d.salvage ? "salvage" : "learning");
      }
      resolved(s);
      return;
    }
    case "guilds/draw": {
      assert(owedBy(s, player, "guilds/drawChoice"), "You have no venture to draw.");
      if (a.track === null) assert(!anyDeck(s), "Choose a deck.");
      else assert(TRACKS.includes(a.track) && g.decks[a.track].length > 0, "That deck is empty.");
      resolved(s);
      if (a.track !== null) drawVenture(ctx, player, a.track);
      return;
    }
    case "guilds/offer": {
      const d = owedBy(s, player, "guilds/barter");
      assert(d, "You have no barter to make.");
      const to = d.queue[0];
      if (a.resource !== null) {
        assert(RESOURCES.includes(a.resource) && s.players[player].hand[a.resource] > 0, "You do not have that.");
        assert(holdsAny(s, to, COMMODITIES), "They have no commodity to give.");
      }
      d.queue.shift();
      if (d.queue.length === 0) resolved(s);
      if (a.resource !== null) {
        moveKind(ctx, player, to, a.resource, 1, "barter");
        owe(s, to, { kind: "guilds/give", to: player, left: 1, only: "commodities", reason: "barter" });
      }
      return;
    }
    case "guilds/rebuild": {
      const d = owedBy(s, player, "guilds/rebuild");
      assert(d, "You have no road to rebuild.");
      if (a.edge !== null) {
        assert(validIndex(a.edge, s.board.edges.length), "Invalid edge.");
        if (d.ship) assert(shipSpots(s, player).includes(a.edge), "A ship must join your own ship or building, on open water.");
        else assert(s.players[player].roadsLeft > 0 && isLegalRoad(s, player, a.edge), "A road must connect to your own road or building.");
      }
      resolved(s);
      if (a.edge !== null && d.ship) {
        placeShip(s, player, a.edge);
        ctx.emit({ type: "sea/shipBuilt", player, edge: a.edge, free: true, setup: false });
        built(ctx, player, "ship", a.edge, true);
      } else if (a.edge !== null) {
        s.routes[a.edge] = { owner: player, kind: "road", builtTurn: s.turn };
        s.players[player].roadsLeft--;
        ctx.emit({ type: "roadBuilt", player, edge: a.edge, free: true });
        built(ctx, player, "road", a.edge, true);
      }
      return;
    }
    case "guilds/surrender": {
      const d = owedBy(s, player, "guilds/surrender");
      assert(d, "You have no warden to give up.");
      const w = wardenById(s, a.warden);
      assert(w && w.owner === player && (w.vertex !== null || w.edge !== null), "That is not one of your wardens on the board.");
      resolved(s);
      treacheryRemove(ctx, d.thief, w.id);
      return;
    }
    case "guilds/plant": {
      const d = owedBy(s, player, "guilds/plant");
      assert(d, "You have no warden to place.");
      if (a.rank === 0) {
        assert(a.vertex === null, "Invalid placement.");
        resolved(s);
        return;
      }
      assert(plantRanks(s, player, d.rank).includes(a.rank), "You cannot place a warden of that rank.");
      const spots = plantSpots(s, player, d.edge);
      if (invaded(s)) assert(a.vertex === null && spots.length > 0, "Your warden takes the edge the other left.");
      else assert(a.vertex !== null && spots.includes(a.vertex), "Your warden must stand on an empty intersection beside your routes.");
      resolved(s);
      const w = placeWarden(s, player, a.rank, invaded(s) ? { vertex: null, edge: d.edge } : { vertex: a.vertex, edge: null }, d.mustered);
      ctx.emit({ type: "garrisons/placed", player, warden: w.id, rank: w.rank, vertex: w.vertex, edge: w.edge });
      wardensChanged(ctx);
      return;
    }
    default: {
      const never = a;
      fail(`Unknown action ${never.type}`);
    }
  }
}
function answers(s, player, d) {
  const g = guildsOf(s);
  const hand = s.players[player].hand;
  switch (d.kind) {
    case "guilds/ventureLimit":
      return distinct(g.hands[player]).map((card) => ({ type: "guilds/discardVenture", card }));
    case "guilds/give":
      return givable(s, d.only).filter((k) => hand[k] > 0).map((card) => ({ type: "guilds/give", card }));
    case "guilds/discard":
      return ventureKinds(s).filter((k) => hand[k] > 0).map((card) => ({ type: "guilds/discardCard", card }));
    // (What the venture let the player see, which a view redacted for them still carries; the
    // target's own hand is hidden there.)
    case "guilds/tribute":
      return ventureKinds(s).filter((k) => d.seen[k] > 0).map((card) => ({ type: "guilds/take", card }));
    case "guilds/spy":
      return [...distinct(d.seen).map((card) => ({ type: "guilds/takeVenture", card })), { type: "guilds/takeVenture", card: null }];
    case "guilds/pick": {
      const open2 = RESOURCES.filter((r) => s.bank[r] > 0);
      return open2.length > 0 ? open2.map((resource) => ({ type: "guilds/pick", resource })) : [{ type: "guilds/pick", resource: null }];
    }
    case "guilds/drawChoice": {
      const open2 = TRACKS.filter((t) => g.decks[t].length > 0);
      return open2.length > 0 ? open2.map((track) => ({ type: "guilds/draw", track })) : [{ type: "guilds/draw", track: null }];
    }
    case "guilds/barter": {
      const out = [{ type: "guilds/offer", resource: null }];
      for (const r of RESOURCES) if (hand[r] > 0) out.push({ type: "guilds/offer", resource: r });
      return out;
    }
    case "guilds/rebuild": {
      const out = [{ type: "guilds/rebuild", edge: null }];
      if (d.ship) for (const edge of shipSpots(s, player)) out.push({ type: "guilds/rebuild", edge });
      else if (s.players[player].roadsLeft > 0) for (const edge of legalRoads(s, player)) out.push({ type: "guilds/rebuild", edge });
      return out;
    }
    case "guilds/surrender":
      return wardensOf(s, player).filter((w) => w.vertex !== null || w.edge !== null).map((w) => ({ type: "guilds/surrender", warden: w.id }));
    case "guilds/plant": {
      const out = [{ type: "guilds/plant", rank: 0, vertex: null }];
      const spots = plantSpots(s, player, d.edge);
      for (const rank of plantRanks(s, player, d.rank)) {
        if (freePieces(s, player, rank) <= 0) continue;
        if (invaded(s)) {
          if (spots.length > 0) out.push({ type: "guilds/plant", rank, vertex: null });
        } else for (const vertex of spots) out.push({ type: "guilds/plant", rank, vertex });
      }
      return out;
    }
  }
}
function ventureActions(s, player) {
  const out = [];
  const before = s.phase === "roll";
  for (const card of distinct(guildsOf(s).hands[player])) {
    const def = VENTURES[card];
    if (!def.play || !!def.beforeRoll !== before) continue;
    for (const params of def.options(s, player)) out.push({ type: "guilds/play", card, ...params });
  }
  return out;
}
function legalGuilds(s, player) {
  const top = s.pending[s.pending.length - 1];
  if (top) return guildsPending(top) && top.players.includes(player) ? answers(s, player, top.data) : [];
  if (player !== s.currentPlayer) return [];
  if (s.phase === "roll") return ventureActions(s, player);
  if (s.phase === "main") return [...improveOptions(s, player), ...ventureActions(s, player)];
  return [];
}

// third_party/hexplorers/engine/modules/fleet/bot.ts
function pending(ctx, p) {
  if (p.kind !== "fleet/pillage") return null;
  if (ctx.s.options.modules.includes("rivers") && ctx.player.coins >= 5) return { type: "fleet/ransom" };
  const cities = p.data.cities;
  let best = cities[0];
  for (const v of cities) if (ctx.cityValue(v) < ctx.cityValue(best)) best = v;
  return { type: "fleet/yield", vertex: best };
}
var fleetBot = { pending };

// third_party/hexplorers/engine/modules/fleet/index.ts
var FLEET_STEPS = 7;
var RANSOM = 5;
var fleetOf = (s) => s.ext.fleet;
function fleetStrength(s) {
  let n = 0;
  for (const b of s.buildings) if (b?.kind === "city") n++;
  return n;
}
function pillageable(s, player) {
  const out = [];
  s.buildings.forEach((b, v) => {
    if (b && b.owner === player && b.kind === "city" && !b.seat && !b.foundry) out.push(v);
  });
  return out;
}
var canRansom = (s, player) => s.options.modules.includes("rivers") && s.players[player].coins >= RANSOM;
function pillage(ctx, vertex) {
  const s = ctx.s;
  const b = s.buildings[vertex];
  const me = s.players[b.owner];
  delete b.wall;
  b.kind = "settlement";
  let lying = false;
  if (me.settlementsLeft > 0) {
    me.settlementsLeft--;
    me.citiesLeft++;
  } else {
    b.lying = true;
    lying = true;
  }
  ctx.emit({ type: "fleet/pillaged", player: b.owner, vertex, lying });
}
function landing(s) {
  const n = s.players.length;
  const strength = fleetStrength(s);
  const contributions = s.players.map((p) => musteredStrength(s, p.id));
  const defence = contributions.reduce((a, b) => a + b, 0);
  const won2 = defence >= strength;
  const order = Array.from({ length: n }, (_, i) => (s.currentPlayer + i) % n);
  const out = { strength, defence, contributions, won: won2, losers: [], token: null, tied: [] };
  if (!won2) {
    const levels = [...new Set(contributions)].sort((a, b) => a - b);
    for (const level of levels) {
      out.losers = order.filter((p) => contributions[p] === level && pillageable(s, p).length > 0);
      if (out.losers.length) break;
    }
  } else {
    const best = Math.max(...contributions);
    const top = order.filter((p) => contributions[p] === best);
    if (best > 0 && top.length === 1) out.token = top[0];
    else if (best > 0) out.tied = top;
  }
  return out;
}
function attack(ctx) {
  const s = ctx.s;
  const f = fleetOf(s);
  const l = landing(s);
  ctx.emit({ type: "fleet/attack", strength: l.strength, defence: l.defence, contributions: l.contributions, won: l.won });
  if (!l.won) {
    const choosing = [];
    for (const p of l.losers) {
      const cities = pillageable(s, p);
      if (cities.length === 1 && !canRansom(s, p)) pillage(ctx, cities[0]);
      else choosing.push(p);
    }
    for (let i = choosing.length - 1; i >= 0; i--) {
      const d = { kind: "fleet/pillage", cities: pillageable(s, choosing[i]) };
      s.pending.push({ kind: d.kind, players: [choosing[i]], data: d });
    }
  } else if (l.token !== null) {
    f.tokens[l.token]++;
    ctx.emit({ type: "fleet/token", player: l.token });
  } else if (l.tied.length) {
    ctx.emit({ type: "fleet/tied", players: l.tied });
    oweVentureChoice(s, l.tied);
  }
  for (const w of s.wardens) w.mustered = false;
  f.position = 0;
  f.attacks++;
  if (f.attacks === 1) {
    const held = (b) => modulesOf(s).some((m) => m.hooks?.blockerHeld?.(s, b));
    if (!held("robber")) s.robberHex = refugeHex(s);
    if (f.corsairStart !== null && !held("corsair")) setCorsair(s, f.corsairStart);
    ctx.emit({ type: "fleet/blockersIn", robber: s.robberHex, corsair: corsairHex(s) });
  }
}
function handle2(ctx, player, a) {
  const s = ctx.s;
  const top = s.pending[s.pending.length - 1];
  assert(top && top.kind === "fleet/pillage" && top.players.includes(player), "The raiders want nothing of you.");
  const d = top.data;
  switch (a.type) {
    case "fleet/yield":
      assert(d.cities.includes(a.vertex), "The raiders can only take one of these towns.");
      s.pending.pop();
      pillage(ctx, a.vertex);
      return;
    case "fleet/ransom":
      assert(canRansom(s, player), `Keeping your town costs ${RANSOM} coins.`);
      s.pending.pop();
      addCoins(ctx, player, -RANSOM, "ransom");
      ctx.emit({ type: "fleet/ransomed", player });
      return;
    default: {
      const never = a;
      fail(`Unknown action ${never.type}`);
    }
  }
}
function legal2(s, player) {
  const top = s.pending[s.pending.length - 1];
  if (!top || top.kind !== "fleet/pillage" || !top.players.includes(player)) return [];
  const out = top.data.cities.map((vertex) => ({ type: "fleet/yield", vertex }));
  if (canRansom(s, player)) out.push({ type: "fleet/ransom" });
  return out;
}
var fleet = {
  id: "fleet",
  rulesVersion: 1,
  requires: ["guilds", "garrisons"],
  excludes: ["invasion"],
  init(s) {
    s.robberHex = null;
    const corsairStart = corsairHex(s);
    setCorsair(s, null);
    s.ext.fleet = { position: 0, attacks: 0, tokens: s.players.map(() => 0), corsairStart };
  },
  handle: (ctx, player, action) => handle2(ctx, player, action),
  legal: legal2,
  hooks: {
    afterRoll(ctx) {
      if (eventFace(ctx.s) !== "ship") return;
      const f = fleetOf(ctx.s);
      f.position++;
      ctx.emit({ type: "fleet/advanced", position: f.position, steps: FLEET_STEPS });
      if (f.position >= FLEET_STEPS) attack(ctx);
    },
    // Before the first attack a 7 moves no blocker and robs nobody (the discards still happen).
    // The engine holds every module's robber step back on this (rule 4), so Sea Lanes, whose hooks
    // run first, can't offer the robber or the corsair early.
    blockersWaiting: (s) => fleetOf(s).attacks === 0,
    victoryPoints: (s, player) => fleetOf(s).tokens[player]
  },
  bot: fleetBot,
  invariants(s) {
    const f = s.ext.fleet;
    if (!f) return ["no fleet state"];
    const out = [];
    if (!(f.position >= 0 && f.position < FLEET_STEPS)) out.push(`fleet at ${f.position}`);
    if (f.attacks === 0 && s.robberHex !== null) out.push("the robber is on the board before the first attack");
    if (f.tokens.some((t) => t < 0)) out.push("negative defence tokens");
    return out;
  }
};

// third_party/hexplorers/engine/modules/invasion/topology.ts
var cache = /* @__PURE__ */ new WeakMap();
function topology(board) {
  let t = cache.get(board);
  if (!t) {
    t = build(board);
    cache.set(board, t);
  }
  return t;
}
function build(board) {
  const home = board.islands.find((i) => i.home)?.id ?? 0;
  const onHome2 = (h) => isLand(board.hexes[h].terrain) && board.hexes[h].island === home;
  const homeHexes = board.hexes.filter((h) => onHome2(h.id));
  const castle = board.features.castle ?? null;
  const coastal2 = board.hexes.map((h) => onHome2(h.id) && h.terrain !== "lake" && h.edges.some((e) => board.edges[e].coastal));
  const cx = homeHexes.reduce((n, h) => n + h.x, 0) / Math.max(1, homeHexes.length);
  const cz = homeHexes.reduce((n, h) => n + h.z, 0) / Math.max(1, homeHexes.length);
  const angle = (h) => Math.atan2(board.hexes[h].z - cz, board.hexes[h].x - cx);
  const start = castle !== null ? angle(castle) : -Math.PI / 2;
  const turn2 = (h) => {
    let a = angle(h) - start;
    while (a < -1e-9) a += 2 * Math.PI;
    if (a > 2 * Math.PI - 1e-9) a = 0;
    return a;
  };
  const coast = homeHexes.filter((h) => coastal2[h.id] && h.id !== castle).map((h) => h.id).sort((a, b) => turn2(a) - turn2(b) || a - b);
  const wardenEdge = board.edges.map((e) => e.hexes.some(onHome2));
  const castleEdge = board.edges.map(() => false);
  if (castle !== null) for (const e of board.hexes[castle].edges) castleEdge[e] = true;
  const next = board.edges.map((e) => {
    if (!wardenEdge[e.id]) return [];
    const out = /* @__PURE__ */ new Set();
    for (const v of [e.a, e.b]) for (const f of board.vertices[v].edges) if (f !== e.id && wardenEdge[f]) out.add(f);
    return [...out].sort((a, b) => a - b);
  });
  return { home, castle, coast, coastal: coastal2, wardenEdge, castleEdge, next };
}
var withinCache = /* @__PURE__ */ new WeakMap();
function edgesWithin(board, from, max) {
  let byBoard = withinCache.get(board);
  if (!byBoard) withinCache.set(board, byBoard = /* @__PURE__ */ new Map());
  const key6 = max * 1048576 + from;
  let dist = byBoard.get(key6);
  if (!dist) byBoard.set(key6, dist = within(board, from, max));
  return dist;
}
function within(board, from, max) {
  const t = topology(board);
  const dist = /* @__PURE__ */ new Map([[from, 0]]);
  let frontier = [from];
  for (let d = 1; d <= max && frontier.length > 0; d++) {
    const nextFrontier = [];
    for (const e of frontier) {
      for (const f of t.next[e]) {
        if (dist.has(f)) continue;
        dist.set(f, d);
        nextFrontier.push(f);
      }
    }
    frontier = nextFrontier;
  }
  return dist;
}
var orientationOf = (die) => die === 1 || die === 6 ? 2 : die === 2 || die === 5 ? 0 : 1;
function sideOrientation(board, hex, edge) {
  const i = board.hexes[hex].edges.indexOf(edge);
  return i < 0 ? -1 : i % 3;
}

// third_party/hexplorers/engine/modules/invasion/raids.ts
var RAIDERS = 36;
var BATTLE_COINS = 3;
var inv = (s) => s.ext.invasion;
var withGuilds = (s) => s.options.modules.includes("guilds");
var withGarrisons = (s) => s.options.modules.includes("garrisons");
var unlimitedRaiders = withGuilds;
var musterDeckInPlay = (s) => !withGuilds(s);
function landingsPerBuilding(s) {
  const k = s.options.knobs.landingsPerBuilding;
  return k === void 0 ? 3 : Math.min(10, Math.max(0, Math.floor(k)));
}
var improvementLandings = (s) => s.options.knobs.improvementLandings ?? true;
function prisonersPerPoint(s) {
  const k = s.options.knobs.prisonersPerPoint ?? (withGuilds(s) ? 3 : 2);
  return Math.max(1, Math.floor(k));
}
function prisonerPoints(s, player) {
  const i = inv(s);
  return Math.floor(i.prisoners[player] / prisonersPerPoint(s)) + i.tokens[player];
}
function landingHex(s, number) {
  const raiders = inv(s).raiders;
  let best = null;
  for (const h of topology(s.board).coast) {
    if (raiders[h] >= 3 || !numbersOf(s, s.board.hexes[h]).includes(number)) continue;
    if (best === null || raiders[h] < raiders[best]) best = h;
  }
  return best;
}
var raiderAvailable = (s) => unlimitedRaiders(s) || inv(s).supply > 0;
function takeRaider(ctx) {
  const s = ctx.s;
  const i = inv(s);
  if (i.supply <= 0) {
    if (!unlimitedRaiders(s)) return false;
    const n = s.players.length;
    const point = prisonersPerPoint(s);
    let donor = null;
    for (let k = 0; k < n; k++) {
      const p = (s.currentPlayer + k) % n;
      if (i.prisoners[p] >= point && (donor === null || i.prisoners[p] > i.prisoners[donor])) donor = p;
    }
    if (donor !== null) {
      i.prisoners[donor] -= point;
      i.tokens[donor]++;
      i.supply += point;
      ctx.emit({ type: "invasion/prisonersTraded", player: donor });
    } else {
      i.extra++;
      i.supply++;
    }
  }
  i.supply--;
  return true;
}
function land(ctx, player, cause, dice, number) {
  const s = ctx.s;
  const hex = number === 7 ? null : landingHex(s, number);
  if (hex !== null && !takeRaider(ctx)) {
    ctx.emit({ type: "invasion/supplyEmpty", player });
    return;
  }
  if (hex !== null) inv(s).raiders[hex]++;
  ctx.emit({ type: "invasion/landed", player, cause, dice, number, hex, raiders: hex === null ? 0 : inv(s).raiders[hex] });
}
function buildingLandings(ctx, player) {
  const s = ctx.s;
  const rolled = [];
  for (let k = 0; k < landingsPerBuilding(s); k++) {
    if (!raiderAvailable(s)) {
      ctx.emit({ type: "invasion/supplyEmpty", player });
      return;
    }
    let dice;
    do
      dice = [ctx.rng.die(), ctx.rng.die()];
    while (dice[0] + dice[1] === 7 || rolled.includes(dice[0] + dice[1]));
    rolled.push(dice[0] + dice[1]);
    land(ctx, player, "build", dice, dice[0] + dice[1]);
  }
}
var raidersOnBoard = (s) => inv(s).raiders.reduce((a, b) => a + b, 0);

// third_party/hexplorers/engine/modules/invasion/wardens.ts
var WARDENS_PER_PLAYER = 6;
var RANK_PIECES = 2;
var STRIDE = 3;
var LONG_STRIDE = 5;
var DISPLACE_REACH = 3;
var wardenOn = (s, edge) => s.wardens.find((w) => w.edge === edge);
var fights = (s, w) => !withGarrisons(s) || w.mustered;
var strengthOf = (w) => w.rank;
function fightersOn(s, hex) {
  const edges = s.board.hexes[hex].edges;
  return s.wardens.filter((w) => w.edge !== null && edges.includes(w.edge) && fights(s, w));
}
var canAct2 = (s, w) => w.edge !== null && !(withGarrisons(s) && w.mustered && w.musteredTurn === s.turn);
function strideOf(s, w) {
  if (withGarrisons(s)) {
    const n = w.mustered ? LONG_STRIDE : STRIDE;
    return { free: n, max: n };
  }
  return { free: STRIDE, max: LONG_STRIDE };
}
function restingPlace(s, edge) {
  const t = topology(s.board);
  return t.wardenEdge[edge] && !t.castleEdge[edge] && !wardenOn(s, edge);
}
function walkTargets(s, w) {
  const out = /* @__PURE__ */ new Map();
  if (!canAct2(s, w)) return out;
  const { free, max } = strideOf(s, w);
  const reach2 = s.players[w.owner].hand.wheat > 0 ? max : free;
  for (const [e, d] of edgesWithin(s.board, w.edge, reach2)) if (d > 0 && restingPlace(s, e)) out.set(e, d);
  return out;
}
function displaceTargets2(s, w) {
  if (!withGarrisons(s) || !w.mustered || !canAct2(s, w)) return [];
  const t = topology(s.board);
  const out = [];
  for (const [e, d] of edgesWithin(s.board, w.edge, DISPLACE_REACH)) {
    if (d === 0 || t.castleEdge[e]) continue;
    const v = wardenOn(s, e);
    if (v && v.owner !== w.owner && v.rank < w.rank) out.push(e);
  }
  return out;
}
function retreatTargets(s, from) {
  const out = [];
  for (const [e, d] of edgesWithin(s.board, from, DISPLACE_REACH)) if (d > 0 && restingPlace(s, e)) out.push(e);
  return out;
}
var mustWalk = (s, w) => w.edge !== null && topology(s.board).castleEdge[w.edge] && walkTargets(s, w).size > 0;
function marchers(s, player, acted) {
  return s.wardens.filter((w) => w.owner === player && !acted.includes(w.id) && (walkTargets(s, w).size > 0 || displaceTargets2(s, w).length > 0));
}
function startMarch(ctx) {
  const s = ctx.s;
  if (marchers(s, s.currentPlayer, []).length === 0) return;
  s.pending.push({ kind: "invasion/march", players: [s.currentPlayer], data: { acted: [] } });
}
function maybeEndMarch(ctx) {
  const s = ctx.s;
  const top = s.pending[s.pending.length - 1];
  if (top?.kind !== "invasion/march") return;
  const player = top.players[0];
  const acted = top.data.acted;
  if (marchers(s, player, acted).length > 0) return;
  s.pending.pop();
  ctx.emit({ type: "invasion/halted", player, marched: acted.length > 0 });
}
function owedRetreat(ctx, victim, from) {
  const s = ctx.s;
  if (retreatTargets(s, from).length === 0) {
    s.wardens = s.wardens.filter((w) => w.id !== victim.id);
    ctx.emit({ type: "invasion/retreated", player: victim.owner, warden: victim.id, to: null });
    return;
  }
  victim.edge = null;
  s.pending.push({ kind: "invasion/retreat", players: [victim.owner], data: { warden: victim.id, from } });
}
function stepDown(s, w) {
  if (withGarrisons(s)) {
    for (let r = w.rank - 1; r >= 1; r--) {
      const used = s.wardens.filter((x) => x.owner === w.owner && x.id !== w.id && x.rank === r).length;
      if (used < RANK_PIECES) {
        w.rank = r;
        return r;
      }
    }
  }
  s.wardens = s.wardens.filter((x) => x.id !== w.id);
  return null;
}
function rollFor(ctx, players, slots, rolls) {
  const won2 = [];
  let pool = players.slice();
  let need = slots;
  while (need > 0 && pool.length > need) {
    const thrown = pool.map((player) => ({ player, die: ctx.rng.die() }));
    rolls.push(...thrown);
    const faces = [...new Set(thrown.map((t) => t.die))].sort((a, b) => b - a);
    let next = [];
    for (const f of faces) {
      const group = thrown.filter((t) => t.die === f).map((t) => t.player);
      if (group.length <= need) {
        won2.push(...group);
        need -= group.length;
        if (need === 0) break;
      } else {
        next = group;
        break;
      }
    }
    pool = next;
  }
  if (need > 0) won2.push(...pool.slice(0, need));
  return won2;
}
function fightBattles(ctx) {
  const s = ctx.s;
  const i = inv(s);
  const n = s.players.length;
  const turnOrder = (ps) => [...ps].sort((a, b) => (a - s.currentPlayer + n) % n - (b - s.currentPlayer + n) % n);
  for (const hex of topology(s.board).coast) {
    const raiders = i.raiders[hex];
    if (raiders < 1) continue;
    const fighters = fightersOn(s, hex);
    if (fighters.length === 0) continue;
    const strengthBy = /* @__PURE__ */ new Map();
    for (const w of fighters) strengthBy.set(w.owner, (strengthBy.get(w.owner) ?? 0) + strengthOf(w));
    const strength = [...strengthBy.values()].reduce((a, b) => a + b, 0);
    const participants = turnOrder(strengthBy.keys());
    if (strength <= raiders) continue;
    const prisoners = {};
    const coins = {};
    const rolls = [];
    i.raiders[hex] = 0;
    const give = (p, k) => prisoners[p] = (prisoners[p] ?? 0) + k;
    const pay2 = (p) => coins[p] = (coins[p] ?? 0) + BATTLE_COINS;
    if (participants.length === 1) give(participants[0], raiders);
    else if (raiders >= participants.length) {
      for (const p of participants) give(p, 1);
      const left = raiders - participants.length;
      if (left > 0) {
        const top = Math.max(...strengthBy.values());
        const tied = participants.filter((p) => strengthBy.get(p) === top);
        const winner = tied.length === 1 ? tied[0] : rollFor(ctx, tied, 1, rolls)[0];
        give(winner, left);
        for (const p of tied) if (p !== winner) pay2(p);
      }
    } else {
      const lucky = rollFor(ctx, participants, raiders, rolls);
      for (const p of participants) {
        if (lucky.includes(p)) give(p, 1);
        else pay2(p);
      }
    }
    for (const [p, k] of Object.entries(prisoners)) i.prisoners[Number(p)] += k;
    ctx.emit({ type: "invasion/battle", hex, raiders, conquered: raiders >= 3, strength, participants, prisoners, coins, rolls });
    for (const [p, k] of Object.entries(coins)) addCoins(ctx, Number(p), k, "battle");
    const die = ctx.rng.die();
    const side = orientationOf(die);
    const lost = [];
    for (const w of fighters) {
      if (sideOrientation(s.board, hex, w.edge) !== side) continue;
      const rank = w.rank;
      lost.push({ warden: w.id, owner: w.owner, rank, to: stepDown(s, w) });
    }
    ctx.emit({ type: "invasion/losses", hex, die, wardens: lost });
    for (const l of lost) addCoins(ctx, l.owner, BATTLE_COINS, "wardenLost");
  }
  checkVictory(ctx);
}

// third_party/hexplorers/engine/modules/fisheries/types.ts
var BOOT = 0;
var HIDDEN = -1;
var TOKEN_COUNTS = { 1: 12, 2: 9, 3: 7 };
var FIRST_TOKEN_COUNTS = { 1: 11, 2: 10, 3: 8 };
var newFisheries = (s) => (s.options.moduleRules.fisheries ?? 1) >= 2;
var tokenCounts = (s) => newFisheries(s) ? TOKEN_COUNTS : FIRST_TOKEN_COUNTS;
var FISH_LIMIT = 7;
var LAKE_NUMBERS = [2, 3, 11, 12];
var GROUND_NUMBERS = [4, 5, 6, 8, 9, 10];
var FISH_COSTS = {
  /** The robber (or the corsair) leaves the board. */
  blocker: 2,
  /** Steal a random card from a player. */
  steal: 3,
  /** Take a resource of your choice from the supply. */
  take: 4,
  /** A free road (or ship). */
  route: 6,
  /** A free development card (or the top venture card of a deck you choose). */
  card: 7
};
var FIRST_FISH_COSTS = { ...FISH_COSTS, route: 5 };
var fishCosts = (s) => newFisheries(s) ? FISH_COSTS : FIRST_FISH_COSTS;

// third_party/hexplorers/engine/modules/fisheries/fish.ts
var fisheriesOf = (s) => s.ext.fisheries;
var fishOf = (tokens) => tokens.reduce((n, t) => n + t, 0);
var isFishHex = (hex) => hex.terrain === "lake" || hex.terrain === "sea" && hex.numbers.length > 0;
function touchesFish(s, vertex) {
  return s.board.vertices[vertex].hexes.some((h) => isFishHex(s.board.hexes[h]) && numbersOf(s, s.board.hexes[h]).length > 0);
}
var tokensFor = (b) => b.foundry ? 3 : b.kind === "city" ? 2 : 1;
function freshSupply(s, shuffle) {
  const out = [];
  const counts = tokenCounts(s);
  for (const v of [1, 2, 3]) for (let i = 0; i < counts[v]; i++) out.push(v);
  out.push(BOOT);
  return shuffle(out);
}
function addToken(hand, t) {
  let i = 0;
  while (i < hand.length && hand[i] >= t) i++;
  hand.splice(i, 0, t);
}
function removeToken(hand, t) {
  hand.splice(hand.indexOf(t), 1);
}
function drawOne(ctx, player) {
  const f = fisheriesOf(ctx.s);
  if (f.supply.length === 0) {
    if (f.discard.length === 0) return false;
    f.supply = ctx.rng.shuffle(f.discard);
    f.discard = [];
    ctx.emit({ type: "fisheries/reshuffled", tokens: f.supply.length });
  }
  const t = f.supply.pop();
  if (t === BOOT) {
    f.boot = player;
    ctx.emit({ type: "fisheries/bootDrawn", player });
  } else {
    addToken(f.tokens[player], t);
    ctx.emit({ type: "fisheries/drew", player, value: t });
  }
  return true;
}
function dropDraws(f, player) {
  const before = f.queue.length;
  f.queue = f.queue.filter((p) => p !== player);
  return before - f.queue.length;
}
function runQueue(ctx) {
  const s = ctx.s;
  const f = fisheriesOf(s);
  while (f.queue.length > 0) {
    const p = f.queue[0];
    if (f.tokens[p].length >= FISH_LIMIT) {
      ctx.emit({ type: "fisheries/full", player: p, missed: dropDraws(f, p) });
      if (f.swapTurn[p] !== s.turn && f.supply.length + f.discard.length > 0) {
        s.pending.push({ kind: "fisheries/swap", players: [p] });
        return;
      }
      continue;
    }
    f.queue.shift();
    if (!drawOne(ctx, p)) ctx.emit({ type: "fisheries/supplyEmpty", player: p, missed: 1 + dropDraws(f, p) });
  }
}
function payments(hand, cost) {
  const have = [0, 0, 0, 0];
  for (const t of hand) if (t >= 1 && t <= 3) have[t]++;
  const out = [];
  for (let a3 = 0; a3 <= have[3]; a3++) {
    for (let a2 = 0; a2 <= have[2]; a2++) {
      for (let a1 = 0; a1 <= have[1]; a1++) {
        const sum = a1 + 2 * a2 + 3 * a3;
        const least = a1 > 0 ? 1 : a2 > 0 ? 2 : a3 > 0 ? 3 : 0;
        if (least === 0 || sum < cost || sum - least >= cost) continue;
        out.push([...Array(a3).fill(3), ...Array(a2).fill(2), ...Array(a1).fill(1)]);
      }
    }
  }
  return out;
}
function cheapestPay(pays) {
  let best = null;
  for (const pay2 of pays) {
    if (!best || fishOf(pay2) < fishOf(best) || fishOf(pay2) === fishOf(best) && pay2.length > best.length) best = pay2;
  }
  return best;
}
function validPayment(hand, pay2, cost) {
  if (!Array.isArray(pay2) || pay2.length === 0) return false;
  const tokens = Array.from(pay2);
  if (!tokens.every((t) => t === 1 || t === 2 || t === 3)) return false;
  const sum = fishOf(tokens);
  if (sum < cost || sum - Math.min(...tokens) >= cost) return false;
  const left = [...hand];
  for (const t of tokens) {
    const i = left.indexOf(t);
    if (i < 0) return false;
    left.splice(i, 1);
  }
  return true;
}
function spend(ctx, player, pay2, buy2) {
  const f = fisheriesOf(ctx.s);
  for (const t of pay2) {
    removeToken(f.tokens[player], t);
    f.discard.push(t);
  }
  ctx.emit({ type: "fisheries/spent", player, paid: [...pay2].sort((a, b) => b - a), buy: buy2 });
}
function tokenProblems(s) {
  const f = s.ext.fisheries;
  if (!f) return ["no fisheries state"];
  const out = [];
  const seen = { 0: 0, 1: 0, 2: 0, 3: 0 };
  const count = (t, where) => {
    if (!Number.isInteger(t) || t < 0 || t > 3) out.push(`bad token ${t} in ${where}`);
    else seen[t]++;
  };
  f.supply.forEach((t) => count(t, "supply"));
  f.discard.forEach((t) => count(t, "discard"));
  f.tokens.forEach((hand, p) => {
    hand.forEach((t) => count(t, `player ${p}'s hand`));
    if (hand.includes(BOOT)) out.push(`player ${p} holds the boot as a token`);
    if (hand.length > FISH_LIMIT) out.push(`player ${p} holds ${hand.length} tokens`);
  });
  if (f.discard.includes(BOOT)) out.push("the boot is on the discard pile");
  for (const v of [1, 2, 3]) if (seen[v] !== tokenCounts(s)[v]) out.push(`${v}-fish tokens: ${seen[v]} (want ${tokenCounts(s)[v]})`);
  const boots = seen[0] + (f.boot === null ? 0 : 1);
  if (boots !== 1) out.push(`${boots} boots`);
  if (f.boot !== null && (f.boot < 0 || f.boot >= s.players.length)) out.push(`boot held by ${f.boot}`);
  if (f.tokens.length !== s.players.length || f.swapTurn.length !== s.players.length) out.push("per-player lists the wrong length");
  if (s.phase !== "gameOver" && f.queue.length > 0 && !s.pending.some((p) => p.kind === "fisheries/swap")) out.push("draws owed with no swap pending");
  if (s.robberHex !== null && s.board.hexes[s.robberHex].terrain === "sea") out.push("the robber is at sea");
  return out;
}
var fishes = (s, vertex) => !!s.buildings[vertex] && !cutOff(s, vertex);

// third_party/hexplorers/engine/modules/garrisons/actions.ts
var RECRUIT_COST = cards({ wool: 1, ore: 1 });
var PROMOTE_COST = cards({ wool: 1, ore: 1 });
var MUSTER_COST = cards({ wheat: 1 });
var WALL_COST = cards({ brick: 2 });
var has = (s, p, cost) => ["brick", "wool", "wheat", "ore"].every((k) => s.players[p].hand[k] >= cost[k]);
function requireMain2(s, player) {
  assert(s.pending.length === 0, "Another decision has to be made first.");
  assert(player === s.currentPlayer, "It is not your turn.");
  assert(s.phase === "main", `Not allowed during ${s.phase}.`);
}
function actor(s, player, id) {
  const w = wardenById(s, id);
  assert(w && w.owner === player, "That is not your warden.");
  assert(!invaded(s), "Wardens march at the end of the turn in this game.");
  assert(canAct(s, w), w.mustered ? "A warden mustered this turn cannot act yet." : "Only a mustered warden can act.");
  return w;
}
function handleGarrisons(ctx, player, a) {
  const s = ctx.s;
  if (a.type === "garrisons/retreat") {
    const top = s.pending[s.pending.length - 1];
    assert(top && top.kind === "garrisons/retreat" && top.players.includes(player), "You have no warden to move.");
    const d = top.data;
    assert(validIndex(a.vertex, s.board.vertices.length) && retreatSpots(s, d).includes(a.vertex), "Your warden must retreat along your routes to an empty intersection.");
    const w = wardenById(s, d.warden);
    s.pending.pop();
    w.vertex = a.vertex;
    ctx.emit({ type: "garrisons/retreated", player, warden: w.id, from: d.from, to: a.vertex });
    wardensChanged(ctx);
    return;
  }
  requireMain2(s, player);
  switch (a.type) {
    case "garrisons/recruit": {
      assert(freePieces(s, player, 1) > 0, "You have no recruit left: promote one first.");
      assert(has(s, player, RECRUIT_COST), "A recruit costs a wool and an ore.");
      let at2;
      if (invaded(s)) {
        assert(a.vertex === void 0 && a.edge !== void 0 && castleEdges(s).includes(a.edge), "Recruits muster on an empty edge of the castle.");
        at2 = { vertex: null, edge: a.edge };
      } else {
        assert(a.edge === void 0 && a.vertex !== void 0 && recruitSpots(s, player).includes(a.vertex), "A recruit stands on an empty intersection beside your routes.");
        at2 = { vertex: a.vertex, edge: null };
      }
      moveCards(ctx, player, null, RECRUIT_COST, "recruit");
      const w = placeWarden(s, player, 1, at2);
      ctx.emit({ type: "garrisons/recruited", player, warden: w.id, vertex: w.vertex, edge: w.edge });
      wardensChanged(ctx);
      return;
    }
    case "garrisons/promote": {
      const w = wardenById(s, a.warden);
      const why = promoteBlocker(s, player, w);
      assert(why === null, why ?? "");
      assert(has(s, player, PROMOTE_COST), "Promotion costs a wool and an ore.");
      moveCards(ctx, player, null, PROMOTE_COST, "promotion");
      promote(ctx, w, false);
      return;
    }
    case "garrisons/muster": {
      const w = wardenById(s, a.warden);
      assert(canMuster(s, player, w), "That warden cannot be mustered.");
      assert(has(s, player, MUSTER_COST), "Mustering costs a wheat.");
      moveCards(ctx, player, null, MUSTER_COST, "muster");
      muster(s, w);
      ctx.emit({ type: "garrisons/mustered", player, wardens: [w.id], free: false });
      return;
    }
    case "garrisons/wall": {
      assert(validIndex(a.vertex, s.board.vertices.length) && wallSites(s, player).includes(a.vertex), `A wall goes under one of your towns without one (at most ${WALL_LIMIT}).`);
      assert(has(s, player, WALL_COST), "A wall costs two brick.");
      moveCards(ctx, player, null, WALL_COST, "wall");
      s.buildings[a.vertex].wall = true;
      ctx.emit({ type: "garrisons/wall", player, vertex: a.vertex, free: false });
      return;
    }
    case "garrisons/march": {
      const w = actor(s, player, a.warden);
      assert(validIndex(a.vertex, s.board.vertices.length) && reach(s, player, w.vertex).stops.includes(a.vertex), "Wardens march along your routes to an empty intersection.");
      const from = w.vertex;
      w.vertex = a.vertex;
      w.mustered = false;
      ctx.emit({ type: "garrisons/marched", player, warden: w.id, from, to: a.vertex });
      wardensChanged(ctx);
      return;
    }
    case "garrisons/displace": {
      const w = actor(s, player, a.warden);
      assert(displaceTargets(s, w).includes(a.target), "You can only displace a weaker warden you can reach along your routes.");
      const t = wardenById(s, a.target);
      const from = w.vertex;
      const at2 = t.vertex;
      w.vertex = at2;
      w.mustered = false;
      ctx.emit({ type: "garrisons/displaced", player, warden: w.id, target: t.id, targetOwner: t.owner, from: at2 });
      unseat(ctx, t);
      ctx.emit({ type: "garrisons/marched", player, warden: w.id, from, to: at2 });
      wardensChanged(ctx);
      return;
    }
    case "garrisons/chase": {
      const w = actor(s, player, a.warden);
      assert(a.blocker === "robber" || a.blocker === "corsair", "Unknown blocker.");
      const opt = chaseOptions(s, w, a.blocker).find((o) => o.hex === a.hex);
      assert(opt, a.blocker === "robber" ? "Your warden must stand beside the robber, and send it to another hex." : "Your warden must stand beside the corsair, and send it to another sea hex.");
      if (opt.victims.length > 0) {
        assert(a.victim !== void 0 && opt.victims.includes(a.victim), "Choose whom to rob.");
        assert(a.oil ? canTakeOil(s, player, a.victim) : stealableCount(s, a.victim) > 0, a.oil ? "You have no room for their oil." : "They have no card to take.");
      } else assert(a.victim === void 0 && !a.oil, "There is nobody to rob there.");
      const from = a.blocker === "robber" ? s.robberHex : corsairHex(s);
      if (a.blocker === "robber") {
        s.robberHex = a.hex;
        ctx.emit({ type: "robberMoved", player, from, to: a.hex });
      } else setCorsair(s, a.hex);
      ctx.emit({ type: "garrisons/chased", player, warden: w.id, blocker: a.blocker, from, to: a.hex });
      w.mustered = false;
      if (a.victim !== void 0) doSteal(ctx, player, a.victim, !!a.oil, "warden");
      else ctx.emit({ type: "nothingToSteal", player });
      return;
    }
    default: {
      const never = a;
      fail(`Unknown action ${never.type}`);
    }
  }
}
function legalGarrisons(s, player) {
  const top = s.pending[s.pending.length - 1];
  if (top) {
    if (top.kind !== "garrisons/retreat" || !top.players.includes(player)) return [];
    return retreatSpots(s, top.data).map((vertex) => ({ type: "garrisons/retreat", vertex }));
  }
  if (player !== s.currentPlayer || s.phase !== "main") return [];
  const out = [];
  const mine = wardensOf(s, player);
  if (has(s, player, WALL_COST)) for (const vertex of wallSites(s, player)) out.push({ type: "garrisons/wall", vertex });
  if (has(s, player, RECRUIT_COST) && freePieces(s, player, 1) > 0) {
    if (invaded(s)) for (const edge of castleEdges(s)) out.push({ type: "garrisons/recruit", edge });
    else for (const vertex of recruitSpots(s, player)) out.push({ type: "garrisons/recruit", vertex });
  }
  if (has(s, player, PROMOTE_COST)) {
    for (const w of mine) if (promoteBlocker(s, player, w) === null) out.push({ type: "garrisons/promote", warden: w.id });
  }
  if (has(s, player, MUSTER_COST)) {
    for (const w of mine) if (canMuster(s, player, w)) out.push({ type: "garrisons/muster", warden: w.id });
  }
  for (const w of mine) {
    if (!canAct(s, w)) continue;
    for (const vertex of reach(s, player, w.vertex).stops) out.push({ type: "garrisons/march", warden: w.id, vertex });
    for (const target of displaceTargets(s, w)) out.push({ type: "garrisons/displace", warden: w.id, target });
    for (const blocker2 of ["robber", "corsair"]) {
      for (const { hex, victims } of chaseOptions(s, w, blocker2)) {
        if (victims.length === 0) out.push({ type: "garrisons/chase", warden: w.id, blocker: blocker2, hex });
        else for (const victim of victims) for (const t of theftChoices(s, player, victim)) out.push({ type: "garrisons/chase", warden: w.id, blocker: blocker2, hex, ...t });
      }
    }
  }
  return out;
}

// third_party/hexplorers/engine/modules/garrisons/bot.ts
var wantedSpots = (ctx) => new Set(ctx.options().filter((o) => o.kind === "settlement" && o.vertex !== void 0).map((o) => o.vertex));
function spotScore(ctx, v, wanted) {
  const s = ctx.s;
  let score = wanted.has(v) ? -5 : 0;
  for (const e of s.board.vertices[v].edges) {
    const r = s.routes[e];
    if (r && r.owner !== ctx.me) score += 1;
  }
  return score;
}
function bestOf(xs, score) {
  let out = null;
  let top = -Infinity;
  for (const x of xs) {
    const sc = score(x);
    if (sc > top) {
      top = sc;
      out = x;
    }
  }
  return out;
}
function threat(ctx) {
  const s = ctx.s;
  const f = s.ext.fleet;
  if (!f) return null;
  const contrib = s.players.map((p) => musteredStrength(s, p.id));
  const others = contrib.filter((_, p) => p !== ctx.me);
  const defence = contrib.reduce((a, b) => a + b, 0);
  const exposed = pillageable(s, ctx.me).length > 0;
  let share = 0;
  for (const b of s.buildings) if (b?.owner === ctx.me && b.kind === "city") share++;
  return {
    steps: FLEET_STEPS - f.position,
    share,
    // The fleet would win and the bot is (one of) the least defenders.
    atRisk: exposed && defence < fleetStrength(s) && contrib[ctx.me] <= Math.min(...others),
    mine: contrib[ctx.me],
    least: Math.min(...others),
    /** Rank of all the bot's wardens, mustered or not. */
    total: wardensOf(s, ctx.me).reduce((n, w) => n + w.rank, 0)
  };
}
var wardenGoal = (cost) => ({ kind: "devCard", value: 1, cost, stepCost: cost, step: { type: "endTurn" } });
var DANGER = [0, 0.12, 0.4, 1];
var PROGRESS = 0.35;
var MIN_WORTH = 0.12;
function stakeIn(s, p, hex) {
  const h = s.board.hexes[hex];
  const pips = hexPips(s, h);
  let stake = 0;
  for (const v of h.vertices) {
    const b = s.buildings[v];
    if (!b || b.owner !== p) continue;
    const mult = b.kind === "city" ? 2 : 1;
    stake += 0.08 * pips * mult;
    if (b.seat) continue;
    const land2 = s.board.vertices[v].hexes.filter((x) => isLand(s.board.hexes[x].terrain));
    if (land2.every((x) => x === hex || isConquered(s, x))) stake += mult;
  }
  return stake;
}
var sieges = /* @__PURE__ */ new WeakMap();
function siegeOf(ctx) {
  let sg = sieges.get(ctx);
  if (sg) return sg;
  const s = ctx.s;
  const raiders = inv(s).raiders;
  const fronts = /* @__PURE__ */ new Map();
  let exposure = 0;
  let pressing = 0;
  for (const hex of topology(s.board).coast) {
    const r = raiders[hex];
    const stake = stakeIn(s, ctx.me, hex);
    if (r === 0 && stake === 0) continue;
    const edges = s.board.hexes[hex].edges;
    let fighting = 0;
    let mine = 0;
    for (const w of s.wardens) {
      if (w.edge === null || !edges.includes(w.edge) || !fights(s, w)) continue;
      fighting += w.rank;
      if (w.owner === ctx.me) mine += w.rank;
    }
    fronts.set(hex, { hex, raiders: r, fighting, mine, stake });
    if (r > 0 && stake > 0) {
      exposure += stake * DANGER[Math.min(3, r + 1)];
      pressing += Math.min(3, r);
    }
  }
  const rank = wardensOf(s, ctx.me).reduce((n, w) => n + w.rank, 0);
  const pv = 1 / prisonersPerPoint(s);
  let prize = 0;
  for (const f of fronts.values()) {
    if (f.raiders === 0) continue;
    const points2 = f.raiders * pv;
    const need = Math.max(1, f.raiders + 1 - f.fighting);
    prize = Math.max(prize, (points2 + (ctx.vp + points2 >= ctx.target ? WIN_BONUS : 0)) / need);
  }
  sg = { fronts, pv, exposure, pressing, rank, prize };
  sieges.set(ctx, sg);
  return sg;
}
function victory(sg, f, k) {
  const total = f.fighting + k;
  if (f.raiders === 0 || total <= f.raiders) return 0;
  return f.stake * DANGER[Math.min(3, f.raiders)] + f.raiders * sg.pv * (f.mine + k) / total;
}
function addedAt(sg, f, k) {
  const r = f.raiders;
  if (r === 0) return 0;
  if (f.fighting > r) return victory(sg, f, k) - victory(sg, f, 0);
  if (f.fighting + k > r) return victory(sg, f, k);
  const need = r + 1 - f.fighting;
  return PROGRESS * victory(sg, f, need) * k / need;
}
function addedOn(ctx, sg, edge, k) {
  let v = 0;
  for (const h of ctx.s.board.edges[edge].hexes) {
    const f = sg.fronts.get(h);
    if (f) v += addedAt(sg, f, k);
  }
  return v;
}
function recruitWorth(sg) {
  const trailing = Math.max(0, sg.pressing + 1 - sg.rank);
  return 0.2 + 0.12 * Math.min(3, trailing) + Math.min(0.5, 0.5 * sg.exposure) - 0.06 * Math.max(0, sg.rank - 3) + 0.5 * sg.prize;
}
function promoteWorth(ctx, sg, w) {
  const now = w.edge === null ? 0 : addedOn(ctx, sg, w.edge, 1) * (w.mustered ? 1 : 0.5);
  return now + 0.7 * recruitWorth(sg);
}
var musterWorth = (ctx, sg, w) => w.edge === null ? 0 : addedOn(ctx, sg, w.edge, w.rank);
function rallyWorth(ctx) {
  const s = ctx.s;
  if (!invaded(s) || !s.ext.invasion) return 0;
  const sg = siegeOf(ctx);
  let v = 0;
  for (const w of wardensOf(s, ctx.me)) if (canMuster(s, ctx.me, w)) v += musterWorth(ctx, sg, w);
  return v;
}
function spares(hand, cost, goal) {
  for (const r of RESOURCES) {
    if (hand[r] < cost[r]) return false;
    if (hand[r] - cost[r] < Math.min(hand[r], goal[r])) return false;
  }
  return true;
}
function siegeMove(ctx, legal5) {
  const s = ctx.s;
  if (!s.ext.invasion) return null;
  const sg = siegeOf(ctx);
  const cands = [];
  for (const a of legal5) {
    if (a.type === "garrisons/muster") cands.push({ action: a, worth: musterWorth(ctx, sg, wardenById(s, a.warden)), cost: MUSTER_COST });
    else if (a.type === "garrisons/promote") cands.push({ action: a, worth: promoteWorth(ctx, sg, wardenById(s, a.warden)), cost: PROMOTE_COST });
  }
  const recruits = legal5.filter((a) => a.type === "garrisons/recruit");
  if (recruits.length > 0) {
    let target = null;
    for (const f of sg.fronts.values()) if (f.raiders > 0 && (!target || f.stake * DANGER[Math.min(3, f.raiders + 1)] > target.stake * DANGER[Math.min(3, target.raiders + 1)])) target = f;
    const near = (e) => {
      if (!target) return 0;
      const within2 = edgesWithin(s.board, e, 12);
      let d = Infinity;
      for (const t of s.board.hexes[target.hex].edges) d = Math.min(d, within2.get(t) ?? Infinity);
      return -d;
    };
    cands.push({ action: bestOf(recruits, (a) => near(a.edge)), worth: recruitWorth(sg), cost: RECRUIT_COST });
  }
  const goal = ctx.rankedOptions()[0];
  let best = null;
  for (const c of cands) if (c.worth >= MIN_WORTH && (!best || c.worth > best.worth)) best = c;
  if (best && (!goal || spares(ctx.hand, best.cost, goal.option.cost) || best.worth >= goal.score)) return best.action;
  if (recruits.length === 0 && freePieces(s, ctx.me, 1) > 0 && (ctx.hand.wool === 0 || ctx.hand.ore === 0)) {
    const want = recruitWorth(sg);
    if (want >= 0.5 && (!goal || want >= goal.score) && ctx.mem.bankTrades < ctx.prof.bankTrades) {
      const plan = bankPlan(ctx, RECRUIT_COST, goal ? goal.option.stepCost : RECRUIT_COST);
      if (plan && plan.length > 0) return bankAction(plan[0]);
    }
  }
  if (ctx.hand.wheat === 0) {
    let want = 0;
    for (const w of wardensOf(s, ctx.me)) if (canMuster(s, ctx.me, w)) want = Math.max(want, musterWorth(ctx, sg, w));
    if (want >= 0.4 && (!goal || want >= goal.score)) {
      if (ctx.mem.bankTrades < ctx.prof.bankTrades) {
        const plan = bankPlan(ctx, MUSTER_COST, goal ? goal.option.stepCost : MUSTER_COST);
        if (plan && plan.length > 0) return bankAction(plan[0]);
      }
      const offer = proposeOffer(ctx, wardenGoal(MUSTER_COST));
      if (offer) return offer;
    }
  }
  return null;
}
function siegeHandValue(ctx, hand) {
  const s = ctx.s;
  const sg = siegeOf(ctx);
  let muster2 = 0;
  for (const w of wardensOf(s, ctx.me)) if (canMuster(s, ctx.me, w)) muster2 = Math.max(muster2, musterWorth(ctx, sg, w));
  let v = 0;
  if (muster2 >= MIN_WORTH) v += Math.min(0.6, 0.5 * muster2) * Math.min(1, hand.wheat);
  const recruit = freePieces(s, ctx.me, 1) > 0 ? recruitWorth(sg) : 0;
  if (recruit >= 0.4) v += (recruit - 0.2) * (0.3 * Math.min(1, hand.wool) + 0.3 * Math.min(1, hand.ore) + (hand.wool >= 1 && hand.ore >= 1 ? 0.4 : 0));
  return v;
}
function handValue(ctx, hand) {
  if (invaded(ctx.s)) return ctx.s.ext.invasion ? siegeHandValue(ctx, hand) : 0;
  const t = threat(ctx);
  if (!t || t.share === 0) return 0;
  const urgency = t.steps <= 5 ? 1 : 0.5;
  let v = 0;
  if (t.total < t.share && freePieces(ctx.s, ctx.me, 1) > 0) v += 0.25 * Math.min(1, hand.wool) + 0.25 * Math.min(1, hand.ore) + (hand.wool >= 1 && hand.ore >= 1 ? 0.3 : 0);
  const resting = wardensOf(ctx.s, ctx.me).filter((w) => !w.mustered).length;
  if (resting > 0 && t.mine < t.share) v += 0.3 * Math.min(hand.wheat, resting);
  return urgency * v;
}
var CHASE_BURDEN = 3;
function fishingBurden(ctx, hex) {
  const s = ctx.s;
  const h = s.board.hexes[hex];
  if (!s.ext.fisheries || !isFishHex(h)) return 0;
  let pips = 0;
  for (const v of h.vertices) {
    const b = s.buildings[v];
    if (b?.owner === ctx.me) pips += hexPips(s, h) * (b.kind === "city" ? 2 : 1);
  }
  return 0.8 * pips;
}
var REST_COST = 0.2;
var MIN_MOVE = 0.15;
var without = (s, id) => ({ ...s, wardens: s.wardens.filter((w) => w.id !== id) });
function routeRegained(ctx, id) {
  const s = ctx.s;
  const before = ctx.player.longestRoad;
  const after = longestRoadFor(without(s, id), ctx.me);
  if (after <= before) return 0;
  const others = Math.max(0, ...ctx.opponents.map((o) => s.players[o].longestRoad));
  const need = Math.max(LONGEST_ROAD_MIN, others + 1);
  return 0.2 * (after - before) + (s.longestRoadHolder !== ctx.me && before < need && after >= need ? 2 : 0);
}
function fleetNear(ctx) {
  const t = threat(ctx);
  return !!t && t.share > 0 && t.steps <= 5 && t.mine <= t.share;
}
function reposition(ctx, legal5) {
  const s = ctx.s;
  if (fleetNear(ctx)) return null;
  const mine = wardensOf(s, ctx.me).filter((w) => canAct(s, w));
  if (mine.length === 0) return null;
  let best = null;
  const consider = (action, worth2, key6) => {
    const net = worth2 * ctx.fuzz(key6) - REST_COST;
    if (net >= MIN_MOVE && (!best || net > best.worth)) best = { action, worth: net };
  };
  for (const a of legal5) {
    if (a.type !== "garrisons/displace") continue;
    consider(a, routeRegained(ctx, a.target) + 0.05 * ctx.threat(wardenById(s, a.target).owner), a.target);
  }
  const top = Math.max(0, ...ctx.options().filter((o) => o.kind === "settlement").map((o) => o.value));
  const soon = ctx.rounds(COSTS.settlement) <= 1.5 && ctx.player.settlementsLeft > 0;
  const spots = /* @__PURE__ */ new Map();
  for (const w of mine) {
    const v = w.vertex;
    if (!soon || s.buildings[v] || !satisfiesDistanceRule(s, v) || !touchesRoute(s, ctx.me, v)) continue;
    spots.set(w.id, ctx.prof.settlementWeight * (1 + ctx.spotValue(v)));
  }
  const wanted = wantedSpots(ctx);
  for (const a of legal5) {
    if (a.type !== "garrisons/march") continue;
    const w = wardenById(s, a.warden);
    const stand = spots.get(w.id);
    let worth2 = 0;
    if (stand !== void 0 && stand > top * 1.1) worth2 += stand - top * 0.5 + (wanted.has(a.vertex) ? -5 : 0);
    if (cutsRoute(ctx, w) === 0) worth2 += ctx.routeBreak(a.vertex);
    if (worth2 > 0) consider(a, worth2, a.vertex);
  }
  return best ? best.action : null;
}
function cutsRoute(ctx, w) {
  const s = ctx.s;
  const rest = without(s, w.id);
  let cut = 0;
  for (const o of ctx.opponents) {
    const len = s.players[o].longestRoad;
    if (len >= 4) cut = Math.max(cut, longestRoadFor(rest, o) - len);
  }
  return cut;
}
function main2(ctx) {
  const s = ctx.s;
  if (s.phase !== "main") return null;
  const legal5 = legalGarrisons(s, ctx.me);
  const of = (type) => legal5.filter((a) => a.type === type);
  const wanted = wantedSpots(ctx);
  const walls = of("garrisons/wall");
  if (walls.length > 0 && totalCards(ctx.hand) >= handLimit(s, ctx.me) - 1) return bestOf(walls, (a) => ctx.cityValue(a.vertex));
  if (invaded(s)) return siegeMove(ctx, legal5);
  const t = threat(ctx);
  if (t && t.share > 0) {
    const want = Math.max(t.share, t.atRisk ? t.least + 1 : 0);
    if (t.steps <= 4 && t.mine < want) {
      const muster2 = of("garrisons/muster");
      if (muster2.length > 0) return bestOf(muster2, (a) => wardenById(s, a.warden).rank);
    }
    if (t.total < t.share) {
      const recruit = of("garrisons/recruit");
      if (recruit.length > 0) return bestOf(recruit, (a) => spotScore(ctx, a.vertex, wanted));
      const promote2 = of("garrisons/promote");
      if (promote2.length > 0) return bestOf(promote2, (a) => (wardenById(s, a.warden).mustered ? 1 : 0) - wardenById(s, a.warden).rank * 0.1);
    }
    const mine = wardensOf(s, ctx.me);
    const resting = mine.some((w) => !w.mustered);
    const short = t.total < t.share || resting && t.mine < want;
    if (short && t.steps <= 5) {
      const need = resting && t.steps <= 3 ? MUSTER_COST : freePieces(s, ctx.me, 1) > 0 ? RECRUIT_COST : PROMOTE_COST;
      if (ctx.mem.bankTrades < ctx.prof.bankTrades) {
        const plan = bankPlan(ctx, need, need);
        if (plan && plan.length > 0) return bankAction(plan[0]);
      }
      const offer = proposeOffer(ctx, wardenGoal(need));
      if (offer) return offer;
    }
    if (t.total < t.share + 1 && ctx.hand.wool >= 2 && ctx.hand.ore >= 3) {
      const promote2 = of("garrisons/promote");
      if (promote2.length > 0) return bestOf(promote2, (a) => (wardenById(s, a.warden).mustered ? 1 : 0) - wardenById(s, a.warden).rank * 0.1);
    }
  }
  const chases = of("garrisons/chase");
  const theft = (a) => a.victim !== void 0 ? 0.1 * totalCards(s.players[a.victim].hand) : 0;
  if (s.robberHex !== null && s.board.hexes[s.robberHex].vertices.some((v) => s.buildings[v]?.owner === ctx.me)) {
    const best = bestOf(
      chases.filter((a) => a.blocker === "robber"),
      (a) => robberHexScore(ctx, a.hex) + theft(a)
    );
    if (best) return best;
  }
  const corsair = corsairHex(s);
  const away = chases.filter((a) => a.blocker === "corsair");
  if (corsair !== null && away.length > 0) {
    const burden = corsairBurden(ctx, corsair) + fishingBurden(ctx, corsair);
    if (burden >= CHASE_BURDEN) {
      const lanes = rivalLanes(ctx);
      let best = null;
      let top = -Infinity;
      for (const a of away) {
        const sc = corsairScore(ctx, a.hex, "ships", lanes) + theft(a);
        if (sc > top) {
          top = sc;
          best = a;
        }
      }
      if (best && burden + top > 0) return best;
    }
  }
  return reposition(ctx, legal5);
}
function pending2(ctx, p) {
  if (p.kind !== "garrisons/retreat") return null;
  const legal5 = legalGarrisons(ctx.s, ctx.me).filter((a) => a.type === "garrisons/retreat");
  const wanted = wantedSpots(ctx);
  return bestOf(legal5, (a) => spotScore(ctx, a.vertex, wanted));
}
var garrisonsBot = { main: main2, pending: pending2, handValue };

// third_party/hexplorers/engine/modules/guilds/bot.ts
function fleetDistance(s) {
  const f = s.ext.fleet;
  return f ? FLEET_STEPS - f.position : Infinity;
}
var KEEP_VALUE = {
  augury: 1.2,
  hoist: 1,
  masonry: 0.8,
  resurvey: 0.5,
  waterworks: 1.1,
  townPlanning: 1.6,
  deepSeams: 1.1,
  pathfinders: 1.1,
  forge: 0.7,
  encyclopaedia: 5,
  barter: 0.8,
  tribute: 1.4,
  trader: 2.5,
  charterFleet: 0.7,
  cornerMarket: 1.6,
  cartel: 0.9,
  rightOfWay: 0.4,
  rally: 0.7,
  spymaster: 1,
  agitators: 0.4,
  unrest: 1,
  taxCollectors: 1,
  treachery: 0.7,
  grandCharter: 5,
  dowry: 1.2,
  salvage: 1.2,
  pilot: 1.1,
  tradeWind: 0.8,
  customs: 1.1,
  stockpile: 1.3,
  lighthouse: 0.6
};
function levelValue(ctx, track, level) {
  const s = ctx.s;
  let v = 0.35;
  if (level === ABILITY_LEVEL) {
    if (track === "learning") v += 0.5;
    if (track === "commerce") v += 0.6;
    if (track === "statecraft") v += s.options.modules.includes("garrisons") ? 0.4 : 0.1;
  }
  const change = seatChange(s, ctx.me, track, level);
  if (change === "take") v += 2.5;
  else if (change === "keep") v += 1;
  else if (level >= SEAT_LEVEL) v += 0.3;
  return v;
}
function commodityWorth(ctx, hand) {
  const g = guildsOf(ctx.s);
  let v = 0;
  for (const t of TRACKS) {
    const c = TRACK_COMMODITY[t];
    const level = g.levels[ctx.me][t];
    const need = level < MAX_LEVEL ? level + 1 : 0;
    const spare = 1 / (ctx.ratios[c] ?? 4);
    const n = hand[c];
    v += 0.28 * Math.min(n, need) + 0.5 * spare * Math.max(0, n - need);
  }
  return v;
}
function cheapest(ctx, kinds) {
  let best = null;
  let bestScore = -Infinity;
  const hand = { ...ctx.hand };
  for (const k of kinds) {
    if (hand[k] <= 0) continue;
    hand[k]--;
    const score = ctx.scoreHand(hand);
    hand[k]++;
    if (score > bestScore) {
      bestScore = score;
      best = k;
    }
  }
  return best;
}
function dearest(ctx, kinds) {
  let best = null;
  let bestScore = -Infinity;
  const hand = { ...ctx.hand };
  for (const k of kinds) {
    hand[k]++;
    const score = ctx.scoreHand(hand);
    hand[k]--;
    if (score > bestScore) {
      bestScore = score;
      best = k;
    }
  }
  return best;
}
var idle = (s, hex) => hex === s.robberHex || isConquered(s, hex);
function incomeOn(s, player, total) {
  let n = 0;
  for (const h of s.board.hexes) {
    if (idle(s, h.id) || !numbersOf(s, h).includes(total)) continue;
    for (const v of h.vertices) {
      const b = s.buildings[v];
      if (b?.owner === player && !cutOff(s, v)) n += b.kind === "city" ? 2 : 1;
    }
  }
  return n;
}
function pipsFor(s, player) {
  let n = 0;
  s.buildings.forEach((b, v) => {
    if (!b || b.owner !== player || cutOff(s, v)) return;
    for (const h of s.board.vertices[v].hexes) {
      const hex = s.board.hexes[h];
      if (idle(s, h) || !TERRAIN_RESOURCE[hex.terrain]) continue;
      n += hexPips(s, hex) * (b.kind === "city" ? 2 : 1);
    }
  });
  return n;
}
var plays = (ctx, card) => ventureActions(ctx.s, ctx.me).filter((a) => a.type === "guilds/play" && a.card === card);
var vp = (s, p) => totalVictoryPoints(s, p);
function judge(ctx, card) {
  const s = ctx.s;
  const me = ctx.me;
  const options = plays(ctx, card);
  if (options.length === 0) return null;
  const best = (xs, score, min = -Infinity) => {
    let out = null;
    let top = min;
    let i = 0;
    for (const x of xs) {
      const sc = score(x) * ctx.fuzz(i++);
      if (sc > top) {
        top = sc;
        out = x;
      }
    }
    return out;
  };
  switch (card) {
    case "trader": {
      if (guildsOf(s).trader?.owner === me) return null;
      return best(options, (a) => {
        const r = TERRAIN_RESOURCE[s.board.hexes[a.hex].terrain];
        return ctx.prod[me][r] + 0.1 * hexPips(s, s.board.hexes[a.hex]);
      });
    }
    case "townPlanning":
      return best(options, (a) => ctx.cityValue(a.vertex));
    case "waterworks":
    case "deepSeams": {
      const r = card === "waterworks" ? "wheat" : "ore";
      const terrain = card === "waterworks" ? "fields" : "mountains";
      const hexes = s.board.hexes.filter((h) => h.terrain === terrain && h.vertices.some((v) => s.buildings[v]?.owner === me)).length;
      return hexes >= 1 && s.bank[r] >= 2 ? options[0] : null;
    }
    case "cornerMarket":
      return best(options, (a) => ctx.opponents.reduce((n, o) => n + Math.min(2, ctx.estimate(o).expected[a.kind]), 0) * (ctx.resVal[a.kind] ?? 1), 2.2);
    case "cartel":
      return best(options, (a) => ctx.opponents.reduce((n, o) => n + Math.min(1, ctx.estimate(o).expected[a.kind]), 0), 1.4);
    case "tribute":
      return best(options, (a) => ventureCards(s, a.target), 1.5);
    case "spymaster":
      return best(options, (a) => guildsOf(s).hands[a.target].length, 0.5);
    case "dowry": {
      const givers = ctx.opponents.filter((o) => vp(s, o) > vp(s, me) && ventureCards(s, o) > 0);
      return givers.length > 0 ? options[0] : null;
    }
    case "unrest": {
      const lost = ctx.opponents.filter((o) => vp(s, o) >= vp(s, me) && ventureCards(s, o) >= unrestFloor(s)).reduce((n, o) => n + unrestLoss(s, ventureCards(s, o)), 0);
      return lost >= 3 ? options[0] : null;
    }
    case "barter":
      return RESOURCES.some((r) => ctx.hand[r] >= 2) ? options[0] : null;
    case "charterFleet":
      return best(options, (a) => ctx.hand[a.kind], 3.5);
    case "pathfinders":
    case "pilot": {
      const useful = ctx.options().some((o) => o.kind === "settlement" && (o.dist ?? 0) >= 1 && (o.dist ?? 0) <= 2 || o.kind === "longestRoad" && o.value >= 0.45);
      return useful ? options[0] : null;
    }
    case "salvage":
    case "stockpile":
      return options[0];
    case "customs":
      return best(options, (a) => ctx.opponents.reduce((n, o) => n + (ctx.estimate(o).expected[a.kind] >= 2 ? 1 : 0), 0) * (ctx.resVal[a.kind] ?? 0.8), 1.4);
    case "tradeWind": {
      const goal = ctx.rankedOptions()[0]?.option;
      if (!goal || !RESOURCES.some((r) => goal.cost[r] > ctx.hand[r] && s.bank[r] > 0)) return null;
      const ratios = ctx.ratios;
      const near = [...RESOURCES, ...TRACKS.map((t) => TRACK_COMMODITY[t])].some((k) => ratios[k] > 2 && ctx.hand[k] - (goal.cost[k] ?? 0) === ratios[k] - 1);
      return near ? options[0] : null;
    }
    case "lighthouse": {
      if (guildsOf(s).lit?.some((l) => l.owner === me)) return null;
      const worth2 = (hex) => {
        const h = s.board.hexes[hex];
        if (hex === s.robberHex || !TERRAIN_RESOURCE[h.terrain]) return 0;
        return h.vertices.reduce((n, v) => n + (s.buildings[v]?.owner === me ? s.buildings[v].kind === "city" ? 2 : 1 : 0), 0) * hexPips(s, h);
      };
      return best(options, (a) => worth2(a.hex), 4);
    }
    case "taxCollectors":
      return best(options, (a) => robberHexScore(ctx, a.hex), 3);
    case "masonry":
      return options[0];
    case "forge": {
      const two = options.find((a) => a.wardens.length === 2);
      if (two) return two;
      return fleetDistance(s) <= 3 ? options[0] : null;
    }
    case "rally":
      return fleetDistance(s) <= 1 || rallyWorth(ctx) >= 0.4 ? options[0] : null;
    case "treachery":
      return s.ext.fleet ? best(options, (a) => ctx.threat(a.target)) : null;
    case "agitators": {
      if (options.some((a) => a.hex !== void 0)) {
        const mine = (hex) => s.board.hexes[hex].vertices.filter((v) => s.buildings[v]?.owner === me).length;
        return best(options, (a) => raidersOn(s, a.hex) * (1 + mine(a.hex)), 1);
      }
      const wanted = new Set(ctx.options().filter((o) => o.kind === "settlement" && o.vertex !== void 0).map((o) => o.vertex));
      return options.find((a) => {
        const w = s.wardens.find((x) => x.id === a.warden);
        return !!w && w.vertex !== null && (wanted.has(w.vertex) || s.board.vertices[w.vertex].neighbors.some((n) => wanted.has(n)));
      }) ?? null;
    }
    case "rightOfWay": {
      const holder = s.longestRoadHolder;
      if (holder === null || holder === me) return null;
      return options.find((a) => s.routes[a.edge]?.owner === holder) ?? null;
    }
    case "resurvey": {
      const before = pipsFor(s, me);
      return best(
        options,
        (a) => {
          const [x, y] = a.hexes;
          const g = guildsOf(s);
          const swapped = { ...s, ext: { ...s.ext, guilds: { ...g, numbers: { ...g.numbers, ...resurveyed(s, x, y) } } } };
          const gain = pipsFor(swapped, me) - before;
          const hurt = Math.max(0, ...ctx.opponents.map((o) => pipsFor(swapped, o) - pipsFor(s, o)));
          return gain - 0.5 * hurt;
        },
        2.5
      );
    }
    default:
      return null;
  }
}
function chooseImprovement(ctx) {
  const g = guildsOf(ctx.s);
  let best = null;
  let top = -Infinity;
  for (const a of improveOptions(ctx.s, ctx.me)) {
    const level = g.levels[ctx.me][a.track] + 1;
    const hoistUse = a.hoist ? level >= 3 ? 0.2 : -0.5 : 0;
    let seatSpot = 0;
    if (a.vertex !== void 0) seatSpot = -0.01 * ctx.cityValue(a.vertex);
    const score = (levelValue(ctx, a.track, level) - 0.04 * level + hoistUse + seatSpot) * ctx.fuzz(TRACKS.indexOf(a.track) + 100);
    if (score > top) {
      top = score;
      best = a;
    }
  }
  return best;
}
function tradeCommodities(ctx) {
  if (ctx.mem.bankTrades >= ctx.prof.bankTrades) return null;
  const goal = ctx.rankedOptions()[0]?.option;
  if (!goal) return null;
  const short = RESOURCES.filter((r) => goal.cost[r] > ctx.hand[r] && ctx.s.bank[r] > 0 && !ctx.mem.gaveToBank.includes(r));
  if (short.length === 0) return null;
  const g = guildsOf(ctx.s);
  const ratios = ctx.ratios;
  for (const t of TRACKS) {
    const c = TRACK_COMMODITY[t];
    const level = g.levels[ctx.me][t];
    const keep = level < MAX_LEVEL ? level + 1 : 0;
    if (ctx.hand[c] - keep >= ratios[c] && !ctx.mem.gotFromBank.includes(c)) {
      const get = short.sort((a, b) => goal.cost[b] - ctx.hand[b] - (goal.cost[a] - ctx.hand[a]))[0];
      return { type: "bankTrade", give: c, get, times: 1 };
    }
  }
  return null;
}
function augury(ctx) {
  const options = plays(ctx, "augury");
  if (options.length === 0) return null;
  let best = null;
  let top = 2.5;
  for (const a of options) {
    const t = a.dice[0] + a.dice[1];
    if (t === 7) continue;
    const mine = incomeOn(ctx.s, ctx.me, t);
    const theirs = Math.max(0, ...ctx.opponents.map((o) => incomeOn(ctx.s, o, t)));
    const score = mine - 0.4 * theirs;
    if (score > top) {
      top = score;
      best = a;
    }
  }
  return best;
}
function keepValue(ctx, card) {
  if (card === "trader" && guildsOf(ctx.s).trader?.owner === ctx.me) return 0.3;
  return KEEP_VALUE[card];
}
function leastVenture(ctx, cards2) {
  return [...cards2].sort((a, b) => keepValue(ctx, a) - keepValue(ctx, b))[0];
}
function preferredDeck(ctx) {
  const g = guildsOf(ctx.s);
  const open2 = TRACKS.filter((t) => g.decks[t].length > 0);
  const order = ["commerce", "learning", "statecraft"];
  return order.find((t) => open2.includes(t)) ?? open2[0];
}
function answer(ctx, p) {
  const s = ctx.s;
  const d = p.data;
  const legal5 = legalGuilds(s, ctx.me);
  const pick2 = (match) => legal5.find(match) ?? legal5[0] ?? null;
  switch (d.kind) {
    case "guilds/ventureLimit": {
      const card = leastVenture(ctx, guildsOf(s).hands[ctx.me]);
      return pick2((a) => a.type === "guilds/discardVenture" && a.card === card);
    }
    case "guilds/give":
    case "guilds/discard": {
      const kinds = legal5.map((a) => a.card);
      const card = cheapest(ctx, kinds);
      return pick2((a) => a.card === card);
    }
    case "guilds/tribute": {
      const kinds = legal5.map((a) => a.card);
      const card = dearest(ctx, kinds);
      return pick2((a) => a.card === card);
    }
    case "guilds/spy": {
      const cards2 = legal5.map((a) => a.card).filter((c) => c !== null);
      if (cards2.length === 0) return pick2(() => true);
      const card = [...cards2].sort((a, b) => keepValue(ctx, b) - keepValue(ctx, a))[0];
      return pick2((a) => a.type === "guilds/takeVenture" && a.card === card);
    }
    case "guilds/pick": {
      const kinds = legal5.map((a) => a.resource).filter((r2) => r2 !== null);
      const r = dearest(ctx, kinds);
      return pick2((a) => a.type === "guilds/pick" && a.resource === r);
    }
    case "guilds/drawChoice": {
      const t = preferredDeck(ctx);
      return pick2((a) => a.type === "guilds/draw" && a.track === t);
    }
    case "guilds/barter": {
      const offers = legal5.filter((a) => a.type === "guilds/offer" && a.resource !== null).map((a) => a.resource);
      const r = cheapest(ctx, offers);
      return pick2((a) => a.type === "guilds/offer" && a.resource === r);
    }
    case "guilds/rebuild": {
      const wanted = ctx.options().filter((o) => o.step.type === "buildRoad").sort((a, b) => b.value - a.value);
      for (const o of wanted) {
        const edge = o.step.edge;
        const a = legal5.find((x) => x.type === "guilds/rebuild" && x.edge === edge);
        if (a) return a;
      }
      return pick2((a) => a.type === "guilds/rebuild" && a.edge === null);
    }
    case "guilds/surrender": {
      const mine = s.wardens.filter((w2) => w2.owner === ctx.me && (w2.vertex !== null || w2.edge !== null));
      const w = [...mine].sort((a, b) => a.rank - b.rank || Number(a.mustered) - Number(b.mustered))[0];
      return pick2((a) => a.type === "guilds/surrender" && a.warden === w?.id);
    }
    case "guilds/plant": {
      const wanted = new Set(ctx.options().filter((o) => o.kind === "settlement" && o.vertex !== void 0).map((o) => o.vertex));
      const places = legal5.filter((a) => a.type === "guilds/plant" && a.rank > 0);
      places.sort((a, b) => b.rank - a.rank || Number(wanted.has(a.vertex ?? -1)) - Number(wanted.has(b.vertex ?? -1)));
      return places[0] ?? pick2(() => true);
    }
  }
}
var guildsBot = {
  pending: (ctx, p) => answer(ctx, p),
  beforeRoll: (ctx) => augury(ctx),
  main(ctx) {
    const s = ctx.s;
    if (s.phase !== "main") return null;
    const imp = chooseImprovement(ctx);
    if (imp) return imp;
    for (const card of new Set(guildsOf(s).hands[ctx.me])) {
      if (card === "hidden") continue;
      const a = judge(ctx, card);
      if (a) return a;
    }
    return tradeCommodities(ctx);
  },
  handValue: (ctx, hand) => commodityWorth(ctx, hand)
};

// third_party/hexplorers/engine/modules/guilds/index.ts
var levelsZero = () => ({ learning: 0, commerce: 0, statecraft: 0 });
var guilds = {
  id: "guilds",
  rulesVersion: 3,
  init(s, rng) {
    s.devDeck = [];
    for (const c of COMMODITIES) s.bank[c] = COMMODITY_SUPPLY;
    s.ext.guilds = {
      eventDie: null,
      levels: s.players.map(levelsZero),
      seatsForGood: [],
      decks: buildDecks(s, rng),
      hands: s.players.map(() => []),
      shown: s.players.map(() => []),
      trader: null,
      charter: [],
      settled: null,
      augured: false,
      numbers: {},
      // (Games recorded under the earlier rules carry neither.)
      ...s.options.moduleRules.guilds >= 3 && { wind: false, lit: [] }
    };
  },
  handle: (ctx, player, action) => handleGuilds(ctx, player, action),
  legal: legalGuilds,
  hooks: {
    // The second set-up round places a city; its starting cards are resources only (the base hands them out).
    setupSecondKind: () => "city",
    turnStarted(ctx) {
      const g = guildsOf(ctx.s);
      g.charter = [];
      g.eventDie = null;
      if (g.wind) g.wind = false;
      if (g.lit?.some((l) => l.owner === ctx.s.currentPlayer)) g.lit = g.lit.filter((l) => l.owner !== ctx.s.currentPlayer);
    },
    rollDice(ctx, settled) {
      const g = guildsOf(ctx.s);
      if (!g.settled) return settled;
      const dice = g.settled;
      g.settled = null;
      g.augured = true;
      return { dice, total: dice[0] + dice[1] };
    },
    afterRoll(ctx) {
      const s = ctx.s;
      const g = guildsOf(s);
      const face = EVENT_FACES[ctx.dice.int(EVENT_FACES.length)];
      const separate = (s.options.eventDeck || s.options.modules.includes("almanac")) && !g.augured;
      const red = separate ? ctx.dice.die() : s.dice[0];
      g.augured = false;
      g.eventDie = { face, red };
      ctx.emit({ type: "guilds/eventDie", player: s.currentPlayer, face, red, independentRed: separate });
      if (face === "ship") return;
      const n = s.players.length;
      for (let i = 0; i < n; i++) {
        const p = (s.currentPlayer + i) % n;
        if (covers(g.levels[p][face], red)) drawVenture(ctx, p, face);
      }
    },
    numbersOf: (s, hex, nums) => s.ext.guilds.numbers[hex.id] ?? nums,
    yields(s, hex, vertex, b, grants) {
      if (b.seat && cutOff(s, vertex)) return [];
      const c = TERRAIN_COMMODITY[hex.terrain];
      if (!c || b.kind !== "city") return grants;
      const r = TERRAIN_RESOURCE[hex.terrain];
      const out = [];
      for (const g of grants) {
        if (g.resource === r && g.amount >= 2) out.push({ ...g, amount: g.amount - 1 }, { ...g, resource: c, amount: 1 });
        else out.push(g);
      }
      return out;
    },
    productionFallback(ctx, _total, received) {
      const s = ctx.s;
      if (!RESOURCES.some((r) => s.bank[r] > 0)) return;
      const g = guildsOf(s);
      const n = s.players.length;
      for (let i = n - 1; i >= 0; i--) {
        const p = (s.currentPlayer + i) % n;
        if (g.levels[p].learning >= ABILITY_LEVEL && !received.has(p)) owe(s, p, { kind: "guilds/pick" });
      }
    },
    // Rule 3: anything that grants a development card (seven fish) grants the top card of a venture
    // deck of the taker's choice. It's drawn as any venture is: a victory venture is shown at once,
    // and a hand over the limit is put right at once off your turn, or by the end of your actions on it.
    freeCardDecks: (s) => TRACKS.filter((t) => guildsOf(s).decks[t].length > 0),
    dealFreeCard(ctx, player, deck) {
      drawVenture(ctx, player, deck);
    },
    buildingWorth: (s, vertex, worth2) => s.buildings[vertex]?.seat ? worth2 + SEAT_POINTS : worth2,
    victoryPoints(s, player) {
      const g = guildsOf(s);
      return g.shown[player].length + (g.trader?.owner === player ? TRADER_POINTS : 0);
    },
    tradeRatios(s, player, ratios) {
      const g = guildsOf(s);
      const out = { ...ratios };
      const better = (k) => out[k] = Math.min(out[k], PREFERRED_RATE);
      if (g.levels[player].commerce >= ABILITY_LEVEL) for (const c of COMMODITIES) better(c);
      if (player === s.currentPlayer) for (const k of g.charter) better(k);
      if (player === s.currentPlayer && g.wind) {
        for (const k of Object.keys(out)) if (out[k] > PREFERRED_RATE && Number.isFinite(out[k])) out[k]--;
      }
      if (g.trader?.owner === player) {
        const r = TERRAIN_RESOURCE[s.board.hexes[g.trader.hex].terrain];
        if (r) better(r);
      }
      return out;
    },
    // A lit hex is closed to the robber (unless that would leave it nowhere to go).
    robberHexes(s, hexes) {
      const lit = s.ext.guilds?.lit;
      if (!lit?.length) return hexes;
      const open2 = hexes.filter((h) => !lit.some((l) => l.hex === h));
      return open2.length > 0 ? open2 : hexes;
    },
    awards(ctx) {
      const g = guildsOf(ctx.s);
      if (g.trader && isConquered(ctx.s, g.trader.hex)) {
        g.trader = null;
        ctx.emit({ type: "guilds/trader", player: null, hex: null });
      }
    },
    endOfTurn: [
      {
        // You have until the end of your actions to get back to the venture limit.
        rank: 5,
        run(ctx) {
          checkVentureLimit(ctx.s, ctx.s.currentPlayer);
        }
      },
      {
        // (And again once every other step has run, in case one of them handed out a venture.)
        rank: 95,
        run(ctx) {
          checkVentureLimit(ctx.s, ctx.s.currentPlayer);
        }
      }
    ],
    redact(s, viewer) {
      const g = guildsOf(s);
      g.hands = g.hands.map((h, p) => p === viewer ? h : h.map(() => "hidden"));
      for (const t of TRACKS) g.decks[t] = g.decks[t].map(() => "hidden");
      for (const p of s.pending) {
        if (!p.kind.startsWith("guilds/") || viewer !== null && p.players.includes(viewer)) continue;
        const d = p.data;
        if (d.kind === "guilds/spy") d.seen = d.seen.map(() => "hidden");
        if (d.kind === "guilds/tribute") d.seen = emptyCards();
      }
    }
  },
  bot: guildsBot,
  invariants(s) {
    const out = [];
    const g = s.ext.guilds;
    if (!g) return ["no guilds state"];
    if (s.devDeck.length > 0) out.push("the development deck is in play");
    const count = /* @__PURE__ */ new Map();
    const tally = (c) => count.set(c, (count.get(c) ?? 0) + 1);
    for (const t of TRACKS) g.decks[t].forEach(tally);
    g.hands.forEach((h) => h.forEach(tally));
    g.shown.forEach((h) => h.forEach(tally));
    for (const [id, def] of Object.entries(VENTURES)) {
      const want = ventureCopies(s, def);
      if ((count.get(id) ?? 0) !== want) out.push(`venture ${id}: ${count.get(id) ?? 0} of ${want}`);
    }
    for (const t of TRACKS) for (const c of g.decks[t]) if (c !== "hidden" && VENTURES[c].track !== t) out.push(`${c} in the ${t} deck`);
    g.hands.forEach((h, p) => {
      if (h.some((c) => c !== "hidden" && VENTURES[c].victory)) out.push(`player ${p} holds a victory venture`);
      const owesDiscard = s.pending.some((x) => x.kind === "guilds/ventureLimit" && x.players.includes(p));
      if (h.length > VENTURE_LIMIT && p !== s.currentPlayer && !owesDiscard && s.phase !== "gameOver") out.push(`player ${p} holds ${h.length} ventures off their turn`);
    });
    g.levels.forEach((l, p) => {
      for (const t of TRACKS) if (!(l[t] >= 0 && l[t] <= MAX_LEVEL)) out.push(`player ${p} ${t} level ${l[t]}`);
    });
    for (const t of TRACKS) {
      const at2 = s.buildings.filter((b) => b?.seat === t);
      if (at2.length > 1) out.push(`${at2.length} ${t} seats`);
      const v = seatVertex(s, t);
      if (v !== null) {
        const b = s.buildings[v];
        if (b.kind !== "city") out.push(`the ${t} seat is not on a town`);
        if (g.levels[b.owner][t] < 4) out.push(`the ${t} seat is held below level 4`);
        if (g.seatsForGood.includes(t) && g.levels[b.owner][t] < MAX_LEVEL) out.push(`the ${t} seat is held for good below level 5`);
      } else if (g.seatsForGood.includes(t)) out.push(`the ${t} seat is held for good but stands nowhere`);
      if (v !== null && !s.options.knobs.stackUpgrades && s.buildings[v].foundry) out.push(`the ${t} seat shares a town with a foundry`);
    }
    if (g.trader) {
      const h = s.board.hexes[g.trader.hex];
      if (!h || !TERRAIN_RESOURCE[h.terrain]) out.push("the trader stands on a hex without a resource");
    }
    return out;
  }
};

// third_party/hexplorers/engine/modules/garrisons/index.ts
var garrisons = {
  id: "garrisons",
  rulesVersion: 1,
  requires: ["guilds"],
  init(s) {
    s.ext.garrisons = { promoted: [] };
  },
  handle: (ctx, player, action) => handleGarrisons(ctx, player, action),
  legal: legalGarrisons,
  hooks: {
    turnStarted(ctx) {
      garrisonsOf(ctx.s).promoted = [];
    },
    // Each wall raises its owner's hand limit by two.
    handLimit: (s, player, limit) => limit + WALL_HAND_BONUS * countingWalls(s, player),
    // A warden takes its intersection: nobody builds there.
    placeReason: () => "A warden occupies that corner: move it before building here",
    canPlace: (s, _player, piece, at2) => !((piece === "settlement" || piece === "city") && wardenAt(s, at2)),
    // An opponent's warden breaks a route like an opponent's building.
    breaksRoute: (s, player, vertex) => s.wardens.some((w) => w.vertex === vertex && w.owner !== player)
  },
  bot: garrisonsBot,
  invariants(s) {
    const out = [];
    if (!s.ext.garrisons) return ["no garrisons state"];
    const lifted = new Set(s.pending.filter((p) => p.kind === "garrisons/retreat" || p.kind === "invasion/retreat").map((p) => p.data.warden));
    const ids = /* @__PURE__ */ new Set();
    const vertices = /* @__PURE__ */ new Set();
    const edges = /* @__PURE__ */ new Set();
    for (const w of s.wardens) {
      if (ids.has(w.id)) out.push(`warden id ${w.id} twice`);
      ids.add(w.id);
      if (w.id >= (s.nextWardenId ?? 1)) out.push(`warden id ${w.id} beyond the counter`);
      if (![1, 2, 3].includes(w.rank)) out.push(`warden ${w.id} rank ${w.rank}`);
      const placed = (w.vertex !== null ? 1 : 0) + (w.edge !== null ? 1 : 0);
      if (placed !== 1 && !(placed === 0 && lifted.has(w.id))) out.push(`warden ${w.id} stands at ${w.vertex}/${w.edge}`);
      if (w.vertex !== null) {
        if (vertices.has(w.vertex)) out.push(`two wardens at ${w.vertex}`);
        vertices.add(w.vertex);
        if (s.buildings[w.vertex]) out.push(`warden ${w.id} on a building`);
        if (invaded(s)) out.push(`warden ${w.id} on an intersection under Invasion`);
      }
      if (w.edge !== null) {
        if (edges.has(w.edge)) out.push(`two wardens on edge ${w.edge}`);
        edges.add(w.edge);
      }
    }
    for (const p of s.players) {
      for (const r of [1, 2, 3]) if (freePieces(s, p.id, r) < 0) out.push(`player ${p.id} has more than ${WARDEN_PIECES} of rank ${r}`);
      let walls = 0;
      s.buildings.forEach((b) => {
        if (b?.wall && b.owner === p.id) walls++;
      });
      if (walls > WALL_LIMIT) out.push(`player ${p.id} has ${walls} walls`);
    }
    s.buildings.forEach((b, v) => {
      if (b?.wall && b.kind !== "city") out.push(`a wall under a house at ${v}`);
    });
    for (const id of lifted) if (!ids.has(id)) out.push(`retreat owed for a missing warden ${id}`);
    return out;
  }
};

// third_party/hexplorers/engine/modules/invasion/muster.ts
var MUSTER_DECK = { levy: 14, outrider: 4, ambush: 4, turncoat: 4 };
var MUSTER_TOTAL = Object.values(MUSTER_DECK).reduce((a, b) => a + b, 0);
var TURNCOAT_COINS = 2;
var TURNCOAT_RAIDERS = 2;
function newMusterDeck(rng) {
  const deck = [];
  for (const [card, n] of Object.entries(MUSTER_DECK)) for (let k = 0; k < n; k++) deck.push(card);
  return rng.shuffle(deck);
}
var freeWardens = (s, player) => WARDENS_PER_PLAYER - s.wardens.filter((w) => w.owner === player).length;
function levyEdges(s) {
  const t = topology(s.board);
  if (t.castle === null) return [];
  return s.board.hexes[t.castle].edges.filter((e) => !wardenOn(s, e));
}
function outriderEdges(s) {
  const t = topology(s.board);
  return s.board.edges.filter((e) => t.wardenEdge[e.id] && !wardenOn(s, e.id)).map((e) => e.id);
}
var ambushHexes = (s) => topology(s.board).coast.filter((h) => inv(s).raiders[h] > 0);
function combinations(items, k) {
  if (k === 0) return [[]];
  const out = [];
  items.forEach((x, i) => {
    for (const rest of combinations(items.slice(i + 1), k - 1)) out.push([x, ...rest]);
  });
  return out;
}
function turncoatOptions(s) {
  const t = topology(s.board);
  const raiders = inv(s).raiders;
  const raided = t.coast.filter((h) => raiders[h] > 0);
  const spare = unlimitedRaiders(s) ? TURNCOAT_RAIDERS : Math.min(TURNCOAT_RAIDERS, inv(s).supply);
  for (let n = TURNCOAT_RAIDERS; n >= 1; n--) {
    const k = Math.min(n, raided.length);
    if (n - k > spare) continue;
    const out = [];
    for (const src of combinations(raided, k)) {
      const dests = t.coast.filter((h) => raiders[h] < 3 && !src.includes(h));
      const from = [...src, ...Array(n - k).fill(null)];
      for (const to of combinations(dests, n)) out.push({ from, to });
    }
    if (out.length > 0) return out;
  }
  return [];
}
var optionKey = (from, to) => `${from.map((h) => h === null ? "supply" : h).sort().join(",")}>${to.slice().sort((a, b) => a - b).join(",")}`;
function cardUsable(s, player, card) {
  switch (card) {
    case "levy":
      return freeWardens(s, player) > 0 && levyEdges(s).length > 0;
    case "outrider":
      return freeWardens(s, player) > 0 && outriderEdges(s).length > 0;
    case "ambush":
      return ambushHexes(s).length > 0;
    case "turncoat":
      return true;
  }
}
function draw(ctx) {
  const i = inv(ctx.s);
  if (i.deck.length === 0) {
    i.deck = ctx.rng.shuffle(i.discard);
    i.discard = [];
  }
  return i.deck.pop();
}
var MUSTER = "muster";
var musterLeft = (s) => inv(s).deck.length + inv(s).discard.length > 0;
function buy(ctx, player) {
  const s = ctx.s;
  assert(musterLeft(s), "The muster deck is empty.");
  assert(canAfford(s, player, "devCard"), "You cannot afford a muster card.");
  moveCards(ctx, player, null, COSTS.devCard, "muster card");
  ctx.emit({ type: "invasion/bought", player });
  dealMuster(ctx, player);
}
function dealMuster(ctx, player) {
  const s = ctx.s;
  const i = inv(s);
  for (let k = 0; k < MUSTER_TOTAL; k++) {
    const card = draw(ctx);
    const usable = cardUsable(s, player, card);
    ctx.emit({ type: "invasion/drew", player, card, wasted: !usable });
    if (!usable) {
      i.discard.push(card);
      continue;
    }
    if (card === "turncoat" && turncoatOptions(s).length === 0) {
      i.discard.push(card);
      addCoins(ctx, player, TURNCOAT_COINS, "turncoat");
      ctx.emit({ type: "invasion/raidersLed", player, moves: [] });
      return;
    }
    s.pending.push({ kind: "invasion/card", players: [player], data: { card } });
    return;
  }
}
function cardAnswers(s, card) {
  switch (card) {
    case "levy":
      return levyEdges(s).map((edge) => ({ type: "invasion/levy", edge }));
    case "outrider":
      return outriderEdges(s).map((edge) => ({ type: "invasion/outrider", edge }));
    case "ambush":
      return ambushHexes(s).map((hex) => ({ type: "invasion/ambush", hex }));
    case "turncoat":
      return turncoatOptions(s).map((o) => ({ type: "invasion/turncoat", moves: o.from.map((from, k) => ({ from, to: o.to[k] })) }));
  }
}
function raiseWarden(ctx, player, edge, card) {
  const s = ctx.s;
  const id = newWardenId(s);
  s.wardens.push({ id, owner: player, rank: 1, mustered: true, vertex: null, edge, musteredTurn: 0 });
  ctx.emit({ type: "invasion/wardenRaised", player, warden: id, edge, card });
}
function playCard(ctx, player, action) {
  const s = ctx.s;
  const i = inv(s);
  const top = s.pending[s.pending.length - 1];
  assert(top?.kind === "invasion/card" && top.players.includes(player), "There is no muster card of yours to play.");
  const card = top.data.card;
  assert(action.type === `invasion/${card}`, `Play your ${card}.`);
  switch (action.type) {
    case "invasion/levy": {
      const edge = action.edge;
      assert(validIndex(edge, s.board.edges.length) && levyEdges(s).includes(edge), "Choose an empty edge of the castle.");
      raiseWarden(ctx, player, edge, "levy");
      break;
    }
    case "invasion/outrider": {
      const edge = action.edge;
      assert(validIndex(edge, s.board.edges.length) && outriderEdges(s).includes(edge), "Choose an empty edge on the home island.");
      raiseWarden(ctx, player, edge, "outrider");
      break;
    }
    case "invasion/ambush": {
      const hex = action.hex;
      assert(validIndex(hex, s.board.hexes.length) && ambushHexes(s).includes(hex), "Choose a coastal hex with a raider on it.");
      i.raiders[hex]--;
      i.prisoners[player]++;
      ctx.emit({ type: "invasion/captured", player, hex });
      break;
    }
    case "invasion/turncoat": {
      const moves = action.moves;
      assert(Array.isArray(moves), "Invalid moves.");
      const list = Array.from(moves);
      assert(
        list.every((m) => !!m && typeof m === "object" && (m.from === null || validIndex(m.from, s.board.hexes.length)) && validIndex(m.to, s.board.hexes.length)),
        "Invalid moves."
      );
      const ms = list;
      const key6 = optionKey(
        ms.map((m) => m.from),
        ms.map((m) => m.to)
      );
      if (!turncoatOptions(s).some((o) => optionKey(o.from, o.to) === key6)) fail("Lead two raiders from two coastal hexes to two others not yet conquered.");
      addCoins(ctx, player, TURNCOAT_COINS, "turncoat");
      for (const m of ms) {
        if (m.from === null) takeRaider(ctx);
        else i.raiders[m.from]--;
        i.raiders[m.to]++;
      }
      ctx.emit({ type: "invasion/raidersLed", player, moves: ms.map((m) => ({ from: m.from, to: m.to })) });
      break;
    }
  }
  s.pending.pop();
  i.discard.push(card);
}

// third_party/hexplorers/engine/modules/invasion/bot.ts
var DANGER2 = [0, 0.12, 0.4, 1];
var LATER = 0.4;
var TRAVEL = 0.5;
function fallCost(s, p, hex) {
  const h = s.board.hexes[hex];
  const pips = hexPips(s, h);
  let cost = 0;
  for (const v of h.vertices) {
    const b = s.buildings[v];
    if (!b || b.owner !== p) continue;
    const mult = b.kind === "city" ? 2 : 1;
    cost += 0.08 * pips * mult;
    if (b.seat) continue;
    const land2 = s.board.vertices[v].hexes.filter((x) => isLand(s.board.hexes[x].terrain));
    if (land2.every((x) => x === hex || isConquered(s, x))) cost += mult;
  }
  return cost;
}
var Judge = class {
  constructor(ctx) {
    this.ctx = ctx;
    this.s = ctx.s;
    this.me = ctx.me;
    this.pv = 1 / prisonersPerPoint(this.s);
    this.oppWeight = this.s.players.map((p) => p.id === this.me ? 0 : 0.35 * Math.min(2, ctx.threat(p.id) / 1.6));
  }
  ctx;
  s;
  me;
  /** Points per prisoner. */
  pv;
  oppWeight;
  fall = /* @__PURE__ */ new Map();
  reach = /* @__PURE__ */ new Map();
  /** attraction() by hex, strength and the warden left out (worth() asks it of every coastal hex for every edge). */
  pull = /* @__PURE__ */ new Map();
  fallCost(p, hex) {
    const key6 = p * 4096 + hex;
    let c = this.fall.get(key6);
    if (c === void 0) {
      c = fallCost(this.s, p, hex);
      this.fall.set(key6, c);
    }
    return c;
  }
  /** The bot's stake in `hex` holding `r` raiders: its own losses against, its opponents' for. */
  threat(hex, r) {
    const d = DANGER2[Math.min(3, r)];
    if (d === 0) return 0;
    let u = -this.fallCost(this.me, hex) * d;
    for (const p of this.s.players) if (p.id !== this.me) u += this.oppWeight[p.id] * this.fallCost(p.id, hex) * d;
    return u;
  }
  /** The bot's worth from `hex` with `r` raiders when the fighting strength there is `total`, `mine` of it the bot's. */
  battle(hex, r, total, mine) {
    if (r === 0) {
      const chance = Math.min(0.6, 0.08 * hexPips(this.s, this.s.board.hexes[hex]));
      const headedOff = total >= 2 ? this.threat(hex, 0) - this.threat(hex, 2) : 0;
      return 0.5 * chance * (this.battle(hex, 1, total, mine) + 0.5 * headedOff);
    }
    if (total > r) return (mine > 0 ? r * this.pv * mine / total : 0) + this.threat(hex, 0) - this.threat(hex, r);
    return mine > 0 ? 0.25 * r * this.pv * mine / (r + 1) : 0;
  }
  /** Fighting strength on `hex`: everyone's and the bot's, leaving out one warden. */
  strength(hex, without2) {
    const edges = this.s.board.hexes[hex].edges;
    let total = 0;
    let mine = 0;
    for (const w of this.s.wardens) {
      if (w.id === without2 || w.edge === null || !edges.includes(w.edge) || !fights(this.s, w)) continue;
      total += w.rank;
      if (w.owner === this.me) mine += w.rank;
    }
    return { total, mine };
  }
  /** What one more warden of strength `k` on `hex` is worth (`without`: a warden to leave out of the count). */
  gain(hex, k, without2) {
    const r = inv(this.s).raiders[hex];
    const { total, mine } = this.strength(hex, without2);
    return this.battle(hex, r, total + k, mine + k) - this.battle(hex, r, total, mine);
  }
  /** Coastal hexes beside `edge`. */
  coastOf(edge) {
    const t = topology(this.s.board);
    return this.s.board.edges[edge].hexes.filter((h) => t.coastal[h]);
  }
  /** Distance in edges from each warden edge to the nearest edge of `hex`. */
  distTo(hex) {
    let d = this.reach.get(hex);
    if (!d) {
      d = /* @__PURE__ */ new Map();
      for (const e of this.s.board.hexes[hex].edges) {
        for (const [f, k] of edgesWithin(this.s.board, e, 12)) if ((d.get(f) ?? Infinity) > k) d.set(f, k);
      }
      this.reach.set(hex, d);
    }
    return d;
  }
  /**
   * What freeing `hex` is worth to the bot per point of strength still needed there: what pulls
   * wardens towards it from afar, before any one of them could win it alone.
   */
  attraction(hex, k, without2) {
    const key6 = (((without2 ?? -1) + 1) * 16 + k) * 4096 + hex;
    let a = this.pull.get(key6);
    if (a === void 0) {
      a = this.attractionNow(hex, k, without2);
      this.pull.set(key6, a);
    }
    return a;
  }
  attractionNow(hex, k, without2) {
    const r = inv(this.s).raiders[hex];
    if (r === 0) return 0;
    const { total, mine } = this.strength(hex, without2);
    if (total > r) return 0;
    const need = r + 1 - total;
    const win = this.battle(hex, r, r + 1, mine + need) - this.battle(hex, r, total, mine);
    return win * Math.min(k, need) / need;
  }
  /** A warden of strength `k` standing on `edge`: what it adds now (times `now`), and what it could reach later. */
  worth(edge, k, now, without2) {
    let v = 0;
    for (const h of this.coastOf(edge)) v += now * this.gain(h, k, without2);
    let later = 0;
    for (const h of topology(this.s.board).coast) {
      if (inv(this.s).raiders[h] === 0) continue;
      const d = this.distTo(h).get(edge);
      if (d === void 0) continue;
      later = Math.max(later, this.attraction(h, k, without2) * Math.pow(0.6, Math.ceil(d / STRIDE)));
    }
    return (v + TRAVEL * later) * this.ctx.fuzz(edge);
  }
};
var SHOVE = 0.08;
var wheatCost = (ctx) => 0.3 * ctx.resVal.wheat;
function battlePlan(ctx, j, acted) {
  const s = ctx.s;
  const t = topology(s.board);
  const raiders = inv(s).raiders;
  const mine = s.wardens.filter((w) => w.owner === ctx.me && !acted.includes(w.id) && w.edge !== null);
  const reach2 = new Map(mine.map((w) => [w.id, walkTargets(s, w)]));
  let best = null;
  for (const h of t.coast) {
    const r = raiders[h];
    if (r === 0) continue;
    const here = j.strength(h, null);
    if (here.total > r) continue;
    const sides = s.board.hexes[h].edges;
    const edges = sides.filter((e) => restingPlace(s, e));
    const walkers = mine.filter((w) => !sides.includes(w.edge));
    const nearest = (w, taken2) => {
      let pick2 = null;
      for (const e of edges) {
        const d = reach2.get(w.id).get(e);
        if (d !== void 0 && !taken2.has(e) && (!pick2 || d < pick2.d)) pick2 = { edge: e, d };
      }
      return pick2;
    };
    const order = walkers.map((w) => ({ w, d: nearest(w, /* @__PURE__ */ new Set())?.d })).filter((o) => o.d !== void 0).sort((a, b) => Number(a.d > STRIDE) - Number(b.d > STRIDE) || a.d - b.d || a.w.id - b.w.id);
    let need = r + 1 - here.total;
    const taken = /* @__PURE__ */ new Set();
    const sent = [];
    let cost = 0;
    for (const { w } of order) {
      if (need <= 0) break;
      const pick2 = nearest(w, taken);
      if (!pick2) continue;
      taken.add(pick2.edge);
      sent.push({ w, ...pick2 });
      need -= w.rank;
      if (!t.castleEdge[w.edge]) cost += j.worth(w.edge, w.rank, 1, w.id);
      if (pick2.d > STRIDE) cost += wheatCost(ctx);
    }
    if (need > 0 || sent.length === 0) continue;
    const added = sent.reduce((n, o) => n + o.w.rank, 0);
    const value = j.battle(h, r, here.total + added, here.mine + added) - j.battle(h, r, here.total, here.mine) - cost;
    if (!best || value > best.value) best = { first: { type: "invasion/march", warden: sent[0].w.id, edge: sent[0].edge }, value };
  }
  return best;
}
function marchMove(ctx, data) {
  const s = ctx.s;
  const t = topology(s.board);
  const j = new Judge(ctx);
  const garrisons2 = withGarrisons(s);
  if (!garrisons2) {
    const plan = battlePlan(ctx, j, data.acted);
    if (plan && plan.value > 0.05) return plan.first;
  }
  let best = null;
  for (const w of s.wardens) {
    if (w.owner !== ctx.me || data.acted.includes(w.id) || w.edge === null) continue;
    const targets = walkTargets(s, w);
    const shoves = garrisons2 ? displaceTargets2(s, w) : [];
    if (targets.size === 0 && shoves.length === 0) continue;
    const forced = t.castleEdge[w.edge];
    const stay = forced ? 0 : j.worth(w.edge, w.rank, fights(s, w) ? 1 : LATER, w.id);
    for (const e of shoves) {
      let gain = j.worth(e, w.rank, LATER, w.id) - stay + SHOVE;
      if (forced) gain += 100;
      if (!best || gain > best.gain) best = { action: { type: "invasion/displace", warden: w.id, edge: e }, gain };
    }
    for (const [e, d] of targets) {
      let gain = j.worth(e, w.rank, garrisons2 ? LATER : 1, w.id) - stay;
      if (!garrisons2 && d > STRIDE) gain -= wheatCost(ctx);
      if (forced) gain += 100;
      if (!best || gain > best.gain) best = { action: { type: "invasion/march", warden: w.id, edge: e }, gain };
    }
  }
  return best && best.gain > 0.02 ? best.action : { type: "invasion/halt" };
}
function bestEdge(ctx, edges, pick2) {
  const j = new Judge(ctx);
  let best = edges[0];
  let score = -Infinity;
  for (const e of edges) {
    const v = pick2(j, e);
    if (v > score) {
      score = v;
      best = e;
    }
  }
  return best;
}
function cardAnswer(ctx, card) {
  const s = ctx.s;
  const t = topology(s.board);
  switch (card) {
    case "levy": {
      const reach2 = s.players[ctx.me].hand.wheat > 0 ? LONG_STRIDE : STRIDE;
      const edge = bestEdge(ctx, levyEdges(s), (j, c) => {
        let v = 0;
        for (const [e, d] of edgesWithin(s.board, c, reach2)) if (d > 0 && restingPlace(s, e)) v = Math.max(v, j.worth(e, 1, 1, null));
        return v;
      });
      return { type: "invasion/levy", edge };
    }
    case "outrider": {
      const all = outriderEdges(s);
      const open2 = all.filter((e) => !t.castleEdge[e]);
      const edge = bestEdge(ctx, open2.length > 0 ? open2 : all, (j, e) => j.worth(e, 1, 1, null));
      return { type: "invasion/outrider", edge };
    }
    case "ambush": {
      const j = new Judge(ctx);
      const raiders = inv(s).raiders;
      let best = -1;
      let score = -Infinity;
      for (const h of ambushHexes(s)) {
        const r = raiders[h];
        const { total, mine } = j.strength(h, null);
        const v = j.threat(h, r - 1) - j.threat(h, r) + j.battle(h, r - 1, total, mine) - j.battle(h, r, total, mine);
        if (v > score) {
          score = v;
          best = h;
        }
      }
      return { type: "invasion/ambush", hex: best };
    }
    case "turncoat": {
      const j = new Judge(ctx);
      const raiders = inv(s).raiders;
      const opts = turncoatOptions(s);
      let best = opts[0];
      let score = -Infinity;
      for (const o of opts) {
        const after = /* @__PURE__ */ new Map();
        for (const h of o.from) if (h !== null) after.set(h, (after.get(h) ?? raiders[h]) - 1);
        for (const h of o.to) after.set(h, (after.get(h) ?? raiders[h]) + 1);
        let v = 0;
        for (const [h, r] of after) {
          const { total, mine } = j.strength(h, null);
          v += j.threat(h, r) - j.threat(h, raiders[h]) + j.battle(h, r, total, mine) - j.battle(h, raiders[h], total, mine);
        }
        if (v > score) {
          score = v;
          best = o;
        }
      }
      return { type: "invasion/turncoat", moves: best.from.map((from, k) => ({ from, to: best.to[k] })) };
    }
  }
}
function musterValue(ctx) {
  const s = ctx.s;
  const raided = raidersOnBoard(s);
  const pv = 1 / prisonersPerPoint(s);
  const j = new Judge(ctx);
  let exposed = 0;
  for (const h of topology(s.board).coast) if (inv(s).raiders[h] > 0) exposed += Math.max(0, -j.threat(h, inv(s).raiders[h]));
  const own2 = s.wardens.filter((w) => w.owner === ctx.me).length;
  const warden = freeWardens(s, ctx.me) > 0 ? 0.55 + 0.05 * Math.min(8, raided) + Math.min(0.6, 0.3 * exposed) - 0.05 * Math.max(0, own2 - 3) : 0;
  const ambush = raided > 0 ? pv + 0.15 : 0;
  const turncoat = 0.4;
  const n = 26;
  const ev = (14 * warden + 4 * (warden + 0.05) + 4 * ambush + 4 * turncoat) / n;
  return ev * (0.7 + 0.3 * ctx.prof.devCardValue);
}
var MUSTER_COST2 = { brick: 0, wood: 0, wool: 1, wheat: 1, ore: 1, paper: 0, cloth: 0, silver: 0, oil: 0 };
function sparesFor(hand, cost, goal) {
  for (const r of RESOURCES) {
    if (hand[r] < cost[r]) return false;
    if (hand[r] - cost[r] < Math.min(hand[r], goal[r])) return false;
  }
  return true;
}
function coinBuy(ctx, cost) {
  const s = ctx.s;
  if (!cost || !usesCoins(s) || ctx.player.coins < COINS_PER_RESOURCE || s.coinBuys >= COIN_BUYS_PER_TURN) return null;
  let pick2 = null;
  for (const r of RESOURCES) {
    if (cost[r] <= ctx.hand[r] || s.bank[r] < 1) continue;
    if (!pick2 || ctx.resVal[r] > ctx.resVal[pick2]) pick2 = r;
  }
  return pick2 ? { type: "buyWithCoins", get: pick2 } : null;
}
function mainMove(ctx) {
  const s = ctx.s;
  const ranked = ctx.rankedOptions();
  const goal = ranked[0];
  if (musterDeckInPlay(s)) {
    const value = musterValue(ctx);
    const option = { kind: "devCard", value, cost: MUSTER_COST2, stepCost: MUSTER_COST2, step: { type: "invasion/buy" } };
    const score = value / (1 + ctx.prof.waitDiscount * ctx.rounds(MUSTER_COST2));
    const affordable = hasResources(ctx.hand, MUSTER_COST2);
    if (value > 0 && (!goal || score > goal.score)) {
      if (affordable) return option.step;
      const coins = coinBuy(ctx, MUSTER_COST2);
      if (coins) return coins;
      if (ctx.mem.bankTrades >= ctx.prof.bankTrades) return proposeOffer(ctx, option);
      const plan = bankPlan(ctx, MUSTER_COST2, MUSTER_COST2);
      if (plan && plan.length > 0 && plan.every((p) => p.ratio <= 2)) return bankAction(plan[0]);
      const offer = proposeOffer(ctx, option);
      if (offer) return offer;
      if (plan && plan.length > 0) return bankAction(plan[0]);
      return null;
    }
    if (value > 0 && affordable && goal && !hasResources(ctx.hand, goal.option.stepCost) && sparesFor(ctx.hand, MUSTER_COST2, goal.option.cost)) return option.step;
  }
  return coinBuy(ctx, goal?.option.stepCost);
}
var invasionBot = {
  pending(ctx, p) {
    switch (p.kind) {
      case "invasion/card":
        return cardAnswer(ctx, p.data.card);
      case "invasion/march":
        return marchMove(ctx, p.data);
      case "invasion/retreat": {
        const edges = retreatTargets(ctx.s, p.data.from);
        const w = ctx.s.wardens.find((x) => x.id === p.data.warden);
        return { type: "invasion/retreat", edge: bestEdge(ctx, edges, (j, e) => j.worth(e, w?.rank ?? 1, LATER, w?.id ?? null)) };
      }
    }
    return null;
  },
  main(ctx) {
    if (ctx.s.phase !== "main" || ctx.s.pending.length > 0) return null;
    return mainMove(ctx);
  }
};

// third_party/hexplorers/engine/maps/shape.ts
var PLAIN = ["hills", "forest", "pasture", "fields", "mountains"];
var takesNumber2 = (t) => PLAIN.includes(t) || t === "bounty";
var isRed = (n) => n === 6 || n === 8;
var hasRed = (h) => h.numbers.some(isRed);
var pipsOf2 = (h) => h.numbers.reduce((n, x) => n + (PIPS[x] ?? 0), 0);
var key = (q, r) => `${q},${r}`;
var cellKey = (q, r) => Number.isInteger(q) && Number.isInteger(r) && Math.abs(q) < 32768 && Math.abs(r) < 32768 ? (q + 32768) * 65536 + (r + 32768) : key(q, r);
function hexAtIn(spec) {
  const at2 = new Map(spec.hexes.map((h) => [cellKey(h.q, h.r), h]));
  return (q, r) => at2.get(cellKey(q, r));
}
function neighboursIn(spec) {
  const at2 = hexAtIn(spec);
  const known = /* @__PURE__ */ new Map();
  return (h) => {
    let out = known.get(h);
    if (!out) {
      out = [];
      for (const [dq, dr] of SIDE_DIRS) {
        const n = at2(h.q + dq, h.r + dr);
        if (n) out.push(n);
      }
      known.set(h, out);
    }
    return out;
  };
}
var touching = (a, b) => SIDE_DIRS.some(([dq, dr]) => a.q + dq === b.q && a.r + dr === b.r);
var hexDistance = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;
function hiddenKeys(spec) {
  return new Set((spec.objectives ?? []).flatMap((o) => o.hexes ?? []).map(([q, r]) => key(q, r)));
}
function homeIslands(spec) {
  const hidden = hiddenKeys(spec);
  const at2 = hexAtIn(spec);
  const near = neighboursIn(spec);
  const order = new Map(spec.hexes.map((h, i) => [h, i]));
  const onLand = (h) => isLand(h.terrain) && !hidden.has(key(h.q, h.r));
  const islandOf3 = (start) => {
    const seen = /* @__PURE__ */ new Set([start]);
    const stack = [start];
    while (stack.length > 0) {
      for (const n of near(stack.pop())) {
        if (onLand(n) && !seen.has(n)) {
          seen.add(n);
          stack.push(n);
        }
      }
    }
    return [...seen].sort((a, b) => order.get(a) - order.get(b));
  };
  const named = spec.home === void 0 ? [] : typeof spec.home[0] === "number" ? [spec.home] : spec.home;
  if (named.length > 0) {
    return named.map(([q, r]) => {
      const h = at2(q, r);
      if (!h || !onLand(h)) throw new Error(`The home hex ${q},${r} is not land.`);
      return islandOf3(h);
    });
  }
  const land2 = spec.hexes.filter(onLand);
  const claimed = /* @__PURE__ */ new Set();
  let best = [];
  for (const h of land2) {
    if (claimed.has(h)) continue;
    const island = islandOf3(h);
    for (const x of island) claimed.add(x);
    if (island.length > best.length) best = island;
  }
  return best.length > 0 ? [best] : [];
}
function homeLand(spec) {
  const order = new Map(spec.hexes.map((h, i) => [h, i]));
  return homeIslands(spec).flat().sort((a, b) => order.get(a) - order.get(b));
}
function castleCorner(home) {
  if (home.length === 0) return void 0;
  const mine = new Set(home.map((h) => cellKey(h.q, h.r)));
  const open2 = (h) => SIDE_DIRS.filter(([dq, dr]) => !mine.has(cellKey(h.q + dq, h.r + dr))).length;
  const [cx, cz] = home.reduce(([x, z], h) => {
    const [hx, hz] = hexCenter(h.q, h.r);
    return [x + hx / home.length, z + hz / home.length];
  }, [0, 0]);
  const [sx, sz] = hexCenter(...SIDE_DIRS[3]);
  const lowerLeft = (h) => {
    const [x, z] = hexCenter(h.q, h.r);
    return Math.round(((x - cx) * sx + (z - cz) * sz) * 1e6);
  };
  return home.reduce((best, h) => open2(h) > open2(best) || open2(h) === open2(best) && lowerLeft(h) > lowerLeft(best) ? h : best);
}
function featureHexes(spec) {
  const at2 = hexAtIn(spec);
  const out = /* @__PURE__ */ new Set();
  const add2 = (q, r) => {
    const h = at2(q, r);
    if (h) out.add(h);
  };
  for (const river of spec.rivers ?? []) for (const [q, r] of river.path) add2(q, r);
  if (spec.castle) add2(...spec.castle);
  if (spec.oasis) add2(...spec.oasis.at);
  const hidden = hiddenKeys(spec);
  for (const h of spec.hexes) {
    if (h.terrain === "lake" || h.terrain === "castle" || h.terrain === "oasis" || h.terrain === "swamp" || h.well || hidden.has(key(h.q, h.r))) out.add(h);
  }
  return out;
}
function coastOf(spec, island) {
  const mine = new Set(island);
  const near = neighboursIn(spec);
  return (h) => near(h).length < 6 || near(h).some((n) => !mine.has(n));
}
function coastHeld(spec) {
  if (!spec.castle) return null;
  const coast = coastOf(spec, homeLand(spec));
  return (h) => h.terrain !== "lake" && coast(h);
}
function centralHex(home, allowed = () => true) {
  if (home.length === 0) return void 0;
  const [cx, cz] = home.reduce(([x, z], h) => {
    const [hx, hz] = hexCenter(h.q, h.r);
    return [x + hx / home.length, z + hz / home.length];
  }, [0, 0]);
  const far = (h) => {
    const [x, z] = hexCenter(h.q, h.r);
    return Math.round(((x - cx) ** 2 + (z - cz) ** 2) * 1e6);
  };
  return home.filter(allowed).reduce((best, h) => best === void 0 || far(h) < far(best) ? h : best, void 0);
}
function swapTiles(a, b) {
  [a.terrain, b.terrain] = [b.terrain, a.terrain];
  [a.numbers, b.numbers] = [b.numbers, a.numbers];
  const [wa, wb] = [a.well, b.well];
  delete a.well;
  delete b.well;
  if (wb) a.well = true;
  if (wa) b.well = true;
}
function rehome(spec, numbers, avoid = /* @__PURE__ */ new Set()) {
  const near = neighboursIn(spec);
  const coast = coastHeld(spec);
  const home = homeLand(spec);
  const hosts = home.filter((h) => !avoid.has(h) && h.terrain !== "lake" && h.numbers.length > 0);
  const farm = (h) => h.terrain === "pasture" || h.terrain === "fields" ? 0 : 1;
  for (const n of [...numbers].sort((a, b) => (PIPS[a] ?? 0) - (PIPS[b] ?? 0))) {
    const onCoast = coast ? home.filter(coast).some((h) => h.numbers.includes(n)) : false;
    const repeats = (h) => coast && coast(h) && onCoast ? 1 : 0;
    const shore = (h) => coast && !onCoast && !coast(h) ? 1 : 0;
    const fits = (h) => !isRed(n) || !hasRed(h) && !near(h).some(hasRed);
    const ranked = hosts.map((h, i) => ({ h, i })).filter(({ h }) => !h.numbers.includes(n)).sort((a, b) => shore(a.h) - shore(b.h) || a.h.numbers.length - b.h.numbers.length || repeats(a.h) - repeats(b.h) || farm(a.h) - farm(b.h) || pipsOf2(a.h) - pipsOf2(b.h) || a.i - b.i).map(({ h }) => h);
    const target = ranked.find(fits) ?? ranked[0];
    if (target) target.numbers = [...target.numbers, n];
  }
}
function redClashes(hexes, near) {
  let n = 0;
  for (const h of hexes) {
    const reds = h.numbers.filter(isRed).length;
    if (reds === 0) continue;
    if (reds > 1) n++;
    for (const x of near(h)) if (hasRed(x)) n++;
  }
  return n;
}
function deal(spec, rng, slots, discs2) {
  if (discs2.length < slots.length) throw new Error(`${discs2.length} number discs for ${slots.length} hexes.`);
  const coast = coastHeld(spec);
  const near = neighboursIn(spec);
  const count = /* @__PURE__ */ new Map();
  for (const n of discs2) count.set(n, (count.get(n) ?? 0) + 1);
  const spare = [...discs2].sort((a, b) => (coast ? Number(count.get(a) === 1) - Number(count.get(b) === 1) : 0) || (PIPS[a] ?? 0) - (PIPS[b] ?? 0) || a - b).slice(0, discs2.length - slots.length);
  const pool = [...discs2];
  for (const n of spare) pool.splice(pool.indexOf(n), 1);
  const onCoast = coast ? slots.filter(coast) : [];
  const inland = coast ? slots.filter((h) => !coast(h)) : [...slots];
  for (const h of slots) h.numbers = [];
  let best = null;
  let bestClashes = Infinity;
  for (let attempt = 0; attempt < 200 && bestClashes > 0; attempt++) {
    const order = rng.shuffle(pool.slice());
    const first = [];
    const rest = [];
    const coastalOrder = coast ? [...order.filter((n) => !spare.includes(n)), ...order.filter((n) => spare.includes(n))] : order;
    for (const n of coastalOrder) (first.length < onCoast.length && !first.includes(n) ? first : rest).push(n);
    while (first.length < onCoast.length) first.push(rest.shift());
    for (const h of slots) h.numbers = [];
    for (const [side, ds] of [
      [onCoast, first],
      [inland, rest]
    ]) {
      const spots = rng.shuffle(side.slice());
      for (const n of ds.filter(isRed)) {
        const h = spots.find((x) => x.numbers.length === 0 && !near(x).some(hasRed)) ?? spots.find((x) => x.numbers.length === 0);
        h.numbers = [n];
      }
      const others = ds.filter((n) => !isRed(n));
      side.filter((x) => x.numbers.length === 0).forEach((h, i) => h.numbers = [others[i]]);
    }
    const clashes = redClashes(slots, near);
    if (clashes < bestClashes) {
      bestClashes = clashes;
      best = slots.map((h) => h.numbers);
    }
  }
  slots.forEach((h, i) => h.numbers = best[i]);
  rehome(spec, spare);
}
function partReds(spec) {
  const all = neighboursIn(spec);
  const land2 = spec.hexes.filter((h) => h.terrain !== "sea");
  const clashes = () => {
    let n = 0;
    for (const h of land2) {
      const reds = h.numbers.filter(isRed).length;
      if (reds === 0) continue;
      if (reds > 1) n += reds - 1;
      for (const x of all(h)) if (x.terrain !== "sea" && hasRed(x)) n++;
    }
    return n;
  };
  const offshore = () => {
    let n = 0;
    for (const h of land2) if (hasRed(h)) {
      for (const x of all(h)) if (x.terrain === "sea" && hasRed(x)) n++;
    }
    return n;
  };
  const score = () => clashes() + offshore();
  let now = score();
  if (now === 0) return;
  const grounds = offshore();
  const hidden = hiddenKeys(spec);
  const movable = land2.filter((h) => PLAIN.includes(h.terrain) && !h.well && h.numbers.length > 0 && !hidden.has(key(h.q, h.r)));
  const coast = coastHeld(spec);
  const shore = coast ? homeLand(spec).filter(coast) : [];
  const coastal2 = () => {
    const seen = /* @__PURE__ */ new Map();
    for (const h of shore) for (const n of h.numbers) seen.set(n, (seen.get(n) ?? 0) + 1);
    let repeats = 0;
    for (const c of seen.values()) repeats += c - 1;
    return { numbers: new Set(seen.keys()), repeats };
  };
  const before = coastal2();
  const allowed = () => {
    const after = coast ? coastal2() : before;
    return offshore() <= grounds && [...before.numbers].every((n) => after.numbers.has(n)) && after.repeats <= before.repeats;
  };
  const swaps = [];
  for (let i = 0; i < movable.length; i++) {
    for (let j = i + 1; j < movable.length; j++) {
      for (let x = 0; x < movable[i].numbers.length; x++) {
        for (let y = 0; y < movable[j].numbers.length; y++) swaps.push({ a: movable[i], b: movable[j], x, y });
      }
    }
  }
  const flip = ({ a, b, x, y }) => [a.numbers[x], b.numbers[y]] = [b.numbers[y], a.numbers[x]];
  const original = movable.map((h) => [...h.numbers]);
  const fits = ({ a, b, x, y }) => a.numbers[x] !== b.numbers[y] && !a.numbers.includes(b.numbers[y]) && !b.numbers.includes(a.numbers[x]);
  const improve2 = () => {
    for (const swap of swaps) {
      const { a, b, x, y } = swap;
      if (!isRed(a.numbers[x]) && !isRed(b.numbers[y]) || !fits(swap)) continue;
      flip(swap);
      const next = score();
      if (next < now && allowed()) {
        now = next;
        return true;
      }
      flip(swap);
    }
    return false;
  };
  while (now > 0 && improve2()) {
  }
  if (now === 0) return;
  const swapped = movable.map((h) => [...h.numbers]);
  const restore = (to) => movable.forEach((h, i) => h.numbers = [...to[i]]);
  for (const from of [swapped, original]) {
    restore(from);
    if (fitReds(movable, all, new Set(shore)) && score() < now) return;
  }
  restore(swapped);
}
function fitReds(movable, near, shore) {
  const free = new Set(movable);
  const groups2 = [movable.filter((h) => shore.has(h)), movable.filter((h) => !shore.has(h))];
  const original = new Map(movable.map((h) => [h, [...h.numbers]]));
  const redDiscs = groups2.map((hs) => hs.flatMap((h) => h.numbers.filter(isRed)));
  const others = groups2.map((hs) => hs.flatMap((h) => h.numbers.filter((n) => !isRed(n))));
  const candidates = groups2.map((hs) => hs.filter((h) => !near(h).some((n) => !free.has(n) && hasRed(n))));
  const selected = /* @__PURE__ */ new Set();
  const fill = () => {
    for (let side = 0; side < groups2.length; side++) {
      const hs = groups2[side];
      const assigned = new Map(hs.map((h) => [h, []]));
      const capacity = (h) => original.get(h).length - Number(selected.has(h));
      const put = (n, seenNumbers, seenHexes) => {
        if (seenNumbers.has(n)) return false;
        seenNumbers.add(n);
        const order = [...hs].sort((a, b) => Number(!original.get(a).includes(n)) - Number(!original.get(b).includes(n)));
        for (const h of order) {
          const ns = assigned.get(h);
          if (seenHexes.has(h) || ns.includes(n) || capacity(h) === 0) continue;
          seenHexes.add(h);
          if (ns.length < capacity(h)) {
            ns.push(n);
            return true;
          }
          for (let i = 0; i < ns.length; i++) {
            if (put(ns[i], seenNumbers, seenHexes)) {
              ns[i] = n;
              return true;
            }
          }
        }
        return false;
      };
      for (const n of others[side]) if (!put(n, /* @__PURE__ */ new Set(), /* @__PURE__ */ new Set())) return false;
      const reds = [...redDiscs[side]];
      for (const h of hs.filter((h2) => selected.has(h2))) {
        const old = original.get(h).find((n2) => isRed(n2) && reds.includes(n2));
        const n = old ?? reds[0];
        assigned.get(h).push(n);
        reds.splice(reds.indexOf(n), 1);
      }
      for (const h of hs) h.numbers = assigned.get(h);
    }
    return true;
  };
  let budget = 1e5;
  const choose = (side, start, left) => {
    if (--budget < 0) return false;
    if (left === 0) return side === 0 ? choose(1, 0, redDiscs[1].length) : fill();
    const pool = candidates[side];
    for (let i = start; i <= pool.length - left; i++) {
      const h = pool[i];
      if (near(h).some((n) => selected.has(n))) continue;
      selected.add(h);
      if (choose(side, i + 1, left - 1)) return true;
      selected.delete(h);
    }
    return false;
  };
  if (choose(0, 0, redDiscs[0].length)) return true;
  for (const h of movable) h.numbers = original.get(h);
  return false;
}
function redsTouch(spec, hexes = spec.hexes) {
  return redClashes(hexes, neighboursIn(spec)) > 0;
}

// third_party/hexplorers/engine/modules/invasion/island.ts
function homeCoast(spec, rng) {
  const islands = homeIslands(spec);
  if (islands.length !== 1) throw new Error("Invasion needs a single home island.");
  const [home] = islands;
  const taken = featureHexes(spec);
  const near = neighboursIn(spec);
  const mine = new Set(home);
  const coastal2 = coastOf(spec, home);
  const coast = home.filter((h) => coastal2(h) && !taken.has(h));
  const [cx, cz] = home.reduce(([x, z], h) => {
    const [hx, hz] = hexCenter(h.q, h.r);
    return [x + hx / home.length, z + hz / home.length];
  }, [0, 0]);
  const [sx, sz] = hexCenter(...SIDE_DIRS[3]);
  const lowerLeft = (h) => {
    const [x, z] = hexCenter(h.q, h.r);
    return Math.round(((x - cx) * sx + (z - cz) * sz) * 1e6);
  };
  const open2 = (h) => 6 - near(h).filter((n) => mine.has(n)).length;
  const sites = coast.filter((h) => PLAIN.includes(h.terrain) || h.terrain === "desert");
  if (sites.length === 0) throw new Error("The home island has no coast for a castle.");
  const castle = sites.reduce((best, h) => open2(h) > open2(best) || open2(h) === open2(best) && lowerLeft(h) > lowerLeft(best) ? h : best);
  const [kx, kz] = hexCenter(castle.q, castle.r);
  const span = (h) => {
    const [x, z] = hexCenter(h.q, h.r);
    return Math.round(((x - kx) ** 2 + (z - kz) ** 2) * 1e6) * 8 + open2(h);
  };
  const far = () => coast.filter((h) => h !== castle).reduce((best, h) => span(h) > span(best) ? h : best);
  if (castle.terrain === "desert" && coast.length > 1) swapTiles(castle, far());
  const free = home.filter((h) => !taken.has(h));
  const discs2 = free.flatMap((h) => h.numbers);
  castle.terrain = "castle";
  castle.numbers = [];
  spec.castle = [castle.q, castle.r];
  const desert = free.find((h) => h.terrain === "desert");
  if (desert) {
    const away = far();
    if (away !== desert) swapTiles(desert, away);
  }
  const slots = free.filter((h) => h !== castle && takesNumber2(h.terrain));
  bringNumbers(spec, mine, discs2, Math.min(slots.filter(coastal2).length, NUMBERS.length));
  for (const h of free) h.numbers = [];
  deal(spec, rng, slots, discs2);
}
var NUMBERS = [2, 3, 4, 5, 6, 8, 9, 10, 11, 12];
function bringNumbers(spec, home, discs2, want) {
  const near = neighboursIn(spec);
  const hidden = hiddenKeys(spec);
  const red = (n) => n === 6 || n === 8;
  for (const v of NUMBERS) {
    if (new Set(discs2).size >= want) return;
    if (discs2.includes(v)) continue;
    const islet = spec.hexes.find((h) => !home.has(h) && isLand(h.terrain) && !hidden.has(`${h.q},${h.r}`) && h.numbers.length === 1 && h.numbers[0] === v);
    if (!islet) continue;
    const fits = (n) => !red(n) || islet.terrain !== "bounty" && !near(islet).some((x) => x.numbers.some(red));
    const twice = [...new Set(discs2)].filter((n) => discs2.indexOf(n) !== discs2.lastIndexOf(n) && fits(n)).sort((a, b) => Number(red(a)) - Number(red(b)) || Math.abs(PIPS[a] - PIPS[v]) - Math.abs(PIPS[b] - PIPS[v]) || a - b);
    if (twice.length === 0) continue;
    islet.numbers = [twice[0]];
    discs2.splice(discs2.indexOf(twice[0]), 1, v);
  }
}

// third_party/hexplorers/engine/modules/invasion/index.ts
function harbourRatios(s, player, usable) {
  const guilds2 = withGuilds(s);
  const c = guilds2 ? 4 : Infinity;
  const r = { brick: 4, wood: 4, wool: 4, wheat: 4, ore: 4, paper: c, cloth: c, silver: c, oil: Infinity };
  for (const port of s.board.ports) {
    if (!port.vertices.some((v) => s.buildings[v]?.owner === player && usable(v))) continue;
    if (port.type === "any") {
      for (const k of RESOURCES) r[k] = Math.min(r[k], 3);
      if (guilds2) for (const k of COMMODITIES) r[k] = Math.min(r[k], 3);
    } else r[port.type] = Math.min(r[port.type], 2);
  }
  return r;
}
var topPending = (s) => s.pending[s.pending.length - 1];
function marchActions(s, player, data) {
  const out = [];
  let owed2 = false;
  for (const w of s.wardens) {
    if (w.owner !== player || data.acted.includes(w.id)) continue;
    for (const edge of walkTargets(s, w).keys()) out.push({ type: "invasion/march", warden: w.id, edge });
    for (const edge of displaceTargets2(s, w)) out.push({ type: "invasion/displace", warden: w.id, edge });
    if (mustWalk(s, w)) owed2 = true;
  }
  if (!owed2) out.push({ type: "invasion/halt" });
  return out;
}
function marchingWarden(s, player, id) {
  const top = topPending(s);
  assert(top?.kind === "invasion/march" && top.players.includes(player), "You are not marching.");
  const data = top.data;
  const w = s.wardens.find((x) => x.id === id);
  assert(w && w.owner === player, "That is not your warden.");
  assert(!data.acted.includes(w.id), "That warden has already marched.");
  return { w, data };
}
function handle3(ctx, player, action) {
  const s = ctx.s;
  const top = topPending(s);
  switch (action.type) {
    case "invasion/buy":
      assert(musterDeckInPlay(s), "There is no muster deck in this game.");
      assert(!top, "Another decision has to be made first.");
      assert(s.phase === "main", `Not allowed during ${s.phase}.`);
      assert(player === s.currentPlayer, "It is not your turn.");
      buy(ctx, player);
      return;
    case "invasion/levy":
    case "invasion/outrider":
    case "invasion/ambush":
    case "invasion/turncoat":
      playCard(ctx, player, action);
      return;
    case "invasion/march": {
      const { w, data } = marchingWarden(s, player, action.warden);
      assert(validIndex(action.edge, s.board.edges.length), "Invalid edge.");
      const d = walkTargets(s, w).get(action.edge);
      assert(d !== void 0, "A warden walks to an empty edge within reach, and never stops on the castle's.");
      const paid = !withGarrisons(s) && d > STRIDE;
      if (paid) moveCards(ctx, player, null, cards({ wheat: 1 }), "march");
      const from = w.edge;
      w.edge = action.edge;
      if (withGarrisons(s)) w.mustered = false;
      data.acted.push(w.id);
      ctx.emit({ type: "invasion/marched", player, warden: w.id, from, to: action.edge, paid });
      maybeEndMarch(ctx);
      return;
    }
    case "invasion/displace": {
      assert(withGarrisons(s), "Wardens displace one another only with the garrisons.");
      const { w, data } = marchingWarden(s, player, action.warden);
      assert(validIndex(action.edge, s.board.edges.length) && displaceTargets2(s, w).includes(action.edge), "A mustered warden displaces a weaker warden within 3 edges.");
      const victim = wardenOn(s, action.edge);
      w.edge = action.edge;
      w.mustered = false;
      victim.mustered = false;
      data.acted.push(w.id);
      ctx.emit({ type: "invasion/displaced", player, warden: w.id, victim: victim.id, victimOwner: victim.owner, edge: action.edge });
      owedRetreat(ctx, victim, action.edge);
      maybeEndMarch(ctx);
      return;
    }
    case "invasion/retreat": {
      assert(top?.kind === "invasion/retreat" && top.players.includes(player), "You have no warden to retreat.");
      const data = top.data;
      assert(validIndex(action.edge, s.board.edges.length) && retreatTargets(s, data.from).includes(action.edge), "Retreat to an empty edge within 3 that isn't the castle's.");
      const w = s.wardens.find((x) => x.id === data.warden);
      w.edge = action.edge;
      s.pending.pop();
      ctx.emit({ type: "invasion/retreated", player, warden: w.id, to: action.edge });
      maybeEndMarch(ctx);
      return;
    }
    case "invasion/halt": {
      assert(top?.kind === "invasion/march" && top.players.includes(player), "You are not marching.");
      const data = top.data;
      assert(!s.wardens.some((w) => w.owner === player && !data.acted.includes(w.id) && mustWalk(s, w)), "Every warden on a castle edge has to walk off it.");
      s.pending.pop();
      ctx.emit({ type: "invasion/halted", player, marched: data.acted.length > 0 });
      return;
    }
    default:
      fail(`Unknown action ${action.type}`);
  }
}
function legal3(s, player) {
  const top = topPending(s);
  if (top) {
    if (!top.kind.startsWith("invasion/") || !top.players.includes(player)) return [];
    switch (top.kind) {
      case "invasion/card":
        return cardAnswers(s, top.data.card);
      case "invasion/march":
        return marchActions(s, player, top.data);
      case "invasion/retreat":
        return retreatTargets(s, top.data.from).map((edge) => ({ type: "invasion/retreat", edge }));
    }
    return [];
  }
  if (musterDeckInPlay(s) && s.phase === "main" && s.currentPlayer === player && canAfford(s, player, "devCard")) return [{ type: "invasion/buy" }];
  return [];
}
function invariants2(s) {
  const out = [];
  const i = s.ext.invasion;
  if (!i) return ["no invasion state"];
  const t = topology(s.board);
  if (i.raiders.length !== s.board.hexes.length) out.push("raider counts do not match the hexes");
  i.raiders.forEach((r, h) => {
    if (!Number.isInteger(r) || r < 0 || r > 3) out.push(`hex ${h} holds ${r} raiders`);
    if (r > 0 && !t.coastal[h]) out.push(`raiders on hex ${h}, off the home coast`);
  });
  const onBoard = i.raiders.reduce((a, b) => a + b, 0);
  const held = i.prisoners.reduce((a, b) => a + b, 0);
  if (i.prisoners.some((p) => p < 0) || i.tokens.some((p) => p < 0) || i.supply < 0) out.push("negative prisoners, tokens or supply");
  if (onBoard + held + i.supply !== RAIDERS + i.extra) out.push(`raiders not conserved: ${onBoard} on the board, ${held} prisoners, ${i.supply} beside it (${RAIDERS + i.extra})`);
  if (!unlimitedRaiders(s) && (i.extra !== 0 || i.tokens.some((k) => k !== 0))) out.push("raiders from beyond the box in a game where they run out");
  if (s.robberHex !== null) out.push("the robber is on the board");
  if (musterDeckInPlay(s)) {
    if (s.largestArmyHolder !== null) out.push("somebody holds Biggest Army");
    if (s.devDeck.length > 0) out.push("development cards beside the muster deck");
    const counts = {};
    for (const c of [...i.deck, ...i.discard]) counts[c] = (counts[c] ?? 0) + 1;
    for (const p of s.pending) if (p.kind === "invasion/card") counts[p.data.card] = (counts[p.data.card] ?? 0) + 1;
    for (const [c, n] of Object.entries(MUSTER_DECK)) if ((counts[c] ?? 0) !== n) out.push(`muster cards not conserved: ${counts[c] ?? 0} ${c} (want ${n})`);
  } else if (i.deck.length + i.discard.length > 0) out.push("a muster deck alongside the ventures");
  const edges = /* @__PURE__ */ new Set();
  const ids = /* @__PURE__ */ new Set();
  for (const w of s.wardens) {
    if (ids.has(w.id)) out.push(`two wardens numbered ${w.id}`);
    if (w.id >= (s.nextWardenId ?? 1)) out.push(`warden id ${w.id} beyond the counter`);
    ids.add(w.id);
    if (w.vertex !== null) out.push(`warden ${w.id} stands on an intersection`);
    if (w.edge === null) {
      const retreating = s.pending.some((p) => p.kind === "invasion/retreat" && p.data.warden === w.id);
      if (!retreating) out.push(`warden ${w.id} stands nowhere`);
      continue;
    }
    if (!t.wardenEdge[w.edge]) out.push(`warden ${w.id} is off the home island`);
    if (edges.has(w.edge)) out.push(`two wardens on edge ${w.edge}`);
    edges.add(w.edge);
  }
  for (const p of s.players) {
    const mine = s.wardens.filter((w) => w.owner === p.id);
    if (!withGarrisons(s)) {
      if (mine.length > WARDENS_PER_PLAYER) out.push(`player ${p.id} has ${mine.length} wardens`);
      if (mine.some((w) => w.rank !== 1 || !w.mustered)) out.push(`player ${p.id} has a warden of rank or state the muster deck never gives`);
    } else {
      for (const r of [1, 2, 3]) if (mine.filter((w) => w.rank === r).length > RANK_PIECES) out.push(`player ${p.id} has too many rank-${r} wardens`);
    }
  }
  return out;
}
var invasion = {
  id: "invasion",
  rulesVersion: 1,
  excludes: ["fleet"],
  init(s, rng) {
    s.robberHex = null;
    if (!corsairStays(s)) setCorsair(s, null);
    const n = s.players.length;
    const state2 = {
      raiders: s.board.hexes.map(() => 0),
      supply: RAIDERS,
      extra: 0,
      prisoners: Array(n).fill(0),
      tokens: Array(n).fill(0),
      deck: [],
      discard: []
    };
    s.ext.invasion = state2;
    const seeded = /* @__PURE__ */ new Set();
    for (const number of [2, 12]) {
      const h = landingHex(s, number);
      if (h === null || seeded.has(h)) continue;
      seeded.add(h);
      state2.raiders[h]++;
      state2.supply--;
    }
    if (musterDeckInPlay(s)) {
      s.devDeck = [];
      state2.deck = newMusterDeck(rng);
    }
  },
  handle: handle3,
  legal: legal3,
  hooks: {
    shapeMap(spec, _options, rng) {
      homeCoast(spec, rng);
    },
    setupSecondKind: () => "city",
    afterRoll(ctx, total) {
      if (withGuilds(ctx.s) && eventFace(ctx.s) === "ship" && total !== 7) {
        const dice = ctx.s.dice ?? [0, 0];
        land(ctx, ctx.s.currentPlayer, "ship", [dice[0], dice[1]], total);
      }
    },
    hexBlocked: (s, hex) => isConquered(s, hex.id),
    // A building cut off by conquest (a cut-off seat included) produces nothing, from the sea either.
    yields: (s, _hex, vertex, _b, grants) => cutOff(s, vertex) ? [] : grants,
    robberStep(ctx) {
      const s = ctx.s;
      const thief = s.currentPlayer;
      const victims = s.players.filter((p) => p.id !== thief && robbable(s, thief, p.id)).map((p) => p.id);
      if (victims.length === 0) {
        ctx.emit({ type: "nothingToSteal", player: thief });
        finishRobber(ctx);
      } else if (victims.length === 1 && !canTakeOil(s, thief, victims[0])) {
        doSteal(ctx, thief, victims[0], false, "seven");
        finishRobber(ctx);
      } else {
        s.stealCandidates = victims;
        s.phase = "steal";
      }
      return true;
    },
    placeReason: (_s, _player, _piece, _at) => "Free the neighbouring hex from its raiders before building here",
    canPlace(s, _player, piece, at2) {
      if (piece === "road" || piece === "bridge") return !s.board.edges[at2].hexes.some((h) => isConquered(s, h));
      if (piece === "settlement" || piece === "city") return !s.board.vertices[at2].hexes.some((h) => isConquered(s, h));
      return true;
    },
    afterBuild(ctx, player, piece, _at, stage) {
      if (stage === "threat" && (piece === "settlement" || piece === "city")) buildingLandings(ctx, player);
    },
    // Rule 3: the muster deck replaces the development cards (unless the guilds' ventures outrank
    // it), so anything that grants one (seven fish) grants the top muster card, played at once.
    freeCardDecks: (s) => musterDeckInPlay(s) ? musterLeft(s) ? [MUSTER] : [] : void 0,
    dealFreeCard(ctx, player) {
      dealMuster(ctx, player);
    },
    buildingWorth: (s, vertex, worth2) => buildingConquered(s, vertex) ? 0 : worth2,
    victoryPoints: (s, player) => prisonerPoints(s, player),
    tradeRatios(s, player, ratios) {
      const all = harbourRatios(s, player, () => true);
      const kept = harbourRatios(s, player, (v) => !buildingConquered(s, v));
      let out = ratios;
      for (const k of CARDS) {
        if (kept[k] > all[k] && ratios[k] === all[k]) {
          if (out === ratios) out = { ...ratios };
          out[k] = kept[k];
        }
      }
      return out;
    },
    afterAction(ctx) {
      const s = ctx.s;
      if (!withGuilds(s) || !improvementLandings(s)) return;
      const improved = ctx.events.filter((e) => e.type === "guilds/improved");
      for (const e of improved) {
        const dice = [ctx.rng.die(), ctx.rng.die()];
        land(ctx, e.player ?? s.currentPlayer, "improvement", dice, dice[0] + dice[1]);
      }
    },
    endOfTurn: [
      { rank: 10, run: startMarch },
      { rank: 20, run: fightBattles }
    ],
    redact(s) {
      const i = s.ext.invasion;
      if (i) i.deck = i.deck.map(() => "levy");
    }
  },
  bot: invasionBot,
  invariants: invariants2
};

// third_party/hexplorers/engine/modules/rivers/queries.ts
var BRIDGE_COST = cards({ brick: 2, wood: 1 });
var BRIDGES_EACH = 3;
var RIVER_COINS = 1;
var BRIDGE_COINS = 3;
var RICHEST_POINTS = 1;
var PAUPER_POINTS = 1;
var FIRST_PAUPER_POINTS = 2;
var geometryCache = /* @__PURE__ */ new WeakMap();
function riverGeometry(board) {
  let g = geometryCache.get(board);
  if (!g) {
    g = { hexes: /* @__PURE__ */ new Set(), edges: /* @__PURE__ */ new Set(), corners: /* @__PURE__ */ new Set(), swamps: [] };
    for (const river of board.features.rivers ?? []) {
      for (const h of river.hexes) {
        g.hexes.add(h);
        for (const e of board.hexes[h].edges) g.edges.add(e);
        for (const v of board.hexes[h].vertices) g.corners.add(v);
      }
      g.swamps.push(river.hexes[river.hexes.length - 1]);
    }
    geometryCache.set(board, g);
  }
  return g;
}
var onRiverEdge = (s, edge) => riverGeometry(s.board).edges.has(edge);
var onRiverCorner = (s, vertex) => riverGeometry(s.board).corners.has(vertex);
var bridgesLeft = (s, player) => s.ext.rivers?.bridgesLeft[player] ?? 0;
function isLegalBridge(s, player, edge) {
  if (!bridgeSites(s).has(edge) || s.routes[edge] !== null) return false;
  const e = s.board.edges[edge];
  if (!(vertexConnects(s, player, e.a, "land") || vertexConnects(s, player, e.b, "land"))) return false;
  return placeAllowed(s, player, "bridge", edge);
}
function legalBridges(s, player) {
  if (bridgesLeft(s, player) <= 0) return [];
  return [...bridgeSites(s)].filter((e) => isLegalBridge(s, player, e)).sort((a, b) => a - b);
}
function wealthOf(coins) {
  const most = Math.max(...coins);
  const fewest = Math.min(...coins);
  const top = coins.filter((c) => c === most).length;
  return {
    richest: top === 1 ? coins.indexOf(most) : null,
    paupers: coins.flatMap((c, p) => c === fewest ? [p] : [])
  };
}
var coinsOf = (s) => s.players.map((p) => p.coins);
var pauperPoints = (s) => s.options.knobs.pauperPoints ?? ((s.options.moduleRules.rivers ?? 1) >= 2 ? PAUPER_POINTS : FIRST_PAUPER_POINTS);
function wealthPoints(w, player, pauper = PAUPER_POINTS) {
  return (w.richest === player ? RICHEST_POINTS : 0) - (w.paupers.includes(player) ? pauper : 0);
}
function wealthPointsWith(s, player, coins) {
  const all = coinsOf(s);
  all[player] = coins;
  return wealthPoints(wealthOf(all), player, pauperPoints(s));
}

// third_party/hexplorers/engine/modules/rivers/bot.ts
var COIN_WORTH = 0.15;
var BRIDGE_SPARE_MIN = 0.5;
var coinsOf2 = (ctx) => ctx.player.coins;
var nearEnd = (ctx, target) => ctx.vp - wealthPointsWith(ctx.s, ctx.me, coinsOf2(ctx)) + 3 >= target;
var wealthWeight = (ctx, target) => nearEnd(ctx, target) ? 1 : 0.3;
function pointsOf(goal) {
  if (goal.kind === "longestRoad") return goal.value >= 2 ? 2 : 0;
  return goal.kind === "devCard" ? 0 : goal.step.type === "buildRoad" ? 0 : 1;
}
function sellable(ctx, reserve) {
  const ratios = ctx.ratios;
  const out = [];
  for (const k of cardKinds(ctx.s)) {
    const ratio = ratios[k];
    if (!Number.isFinite(ratio) || ctx.mem.gotFromBank.includes(k)) continue;
    const batches = Math.floor(Math.max(0, ctx.hand[k] - reserve[k]) / ratio);
    if (batches > 0) out.push({ kind: k, batches });
  }
  return out;
}
function sell(ctx, options) {
  const ratios = ctx.ratios;
  const cost = (k) => ratios[k] * (ctx.resVal[k] || 1);
  const kind = options.reduce((a, b) => cost(b.kind) < cost(a.kind) ? b : a).kind;
  ctx.mem.gaveToBank.push(kind);
  return { type: "sellForCoins", give: kind, times: 1 };
}
function winByWealth(ctx, target) {
  const now = wealthPointsWith(ctx.s, ctx.me, coinsOf2(ctx));
  const options = sellable(ctx, emptyCards());
  const batches = options.reduce((n, o) => n + o.batches, 0);
  for (let extra = 1; extra <= Math.min(3, batches); extra++) {
    if (ctx.vp - now + wealthPointsWith(ctx.s, ctx.me, coinsOf2(ctx) + extra) >= target) return sell(ctx, options);
  }
  return null;
}
function winningBridge(ctx, sites) {
  for (const edge of sites) {
    const action = { type: "rivers/buildBridge", edge };
    const r = applyAction(ctx.s, ctx.me, action);
    if (r.ok && r.state.winner === ctx.me) return action;
  }
  return null;
}
function buyForGoal(ctx, target) {
  const s = ctx.s;
  const coins = coinsOf2(ctx);
  const buys = COIN_BUYS_PER_TURN - s.coinBuys;
  if (buys <= 0 || coins < COINS_PER_RESOURCE) return null;
  const goal = ctx.rankedOptions()[0]?.option;
  if (!goal) return null;
  const miss = missingFor(ctx.hand, goal.stepCost);
  const need = RESOURCES.reduce((n, r) => n + miss[r], 0);
  if (need === 0 || need > buys || coins < need * COINS_PER_RESOURCE) return null;
  if (RESOURCES.some((r) => miss[r] > s.bank[r] || miss[r] > 0 && ctx.mem.gaveToBank.includes(r))) return null;
  const loss = wealthPointsWith(s, ctx.me, coins - need * COINS_PER_RESOURCE) - wealthPointsWith(s, ctx.me, coins);
  if (loss < 0 && nearEnd(ctx, target) && !(goal.value >= WIN_BONUS && ctx.vp + loss + pointsOf(goal) >= target)) return null;
  const get = RESOURCES.find((r) => miss[r] > 0);
  ctx.mem.gotFromBank.push(get);
  return { type: "buyWithCoins", get };
}
function spareFor(hand, cost, goal) {
  return RESOURCES.every((r) => hand[r] - cost[r] >= Math.min(hand[r], goal[r]));
}
function reachGain(ctx, edge) {
  const s = ctx.s;
  const p = ctx.player;
  if (p.settlementsLeft <= 0) return 0;
  const routes = s.routes.slice();
  routes[edge] = { owner: ctx.me, kind: "bridge", builtTurn: s.turn };
  const after = computeReach({ ...s, routes }, ctx.me);
  const before = ctx.reach(ctx.me);
  const maxD = Math.min(p.roadsLeft, ctx.prof.maxRoadDistance);
  const decay = ctx.prof.roadDecay;
  let gain = 0;
  for (let w = 0; w < s.board.vertices.length; w++) {
    const d = after.dist[w] + 1;
    if (after.dist[w] > maxD || d >= before.dist[w] || !satisfiesDistanceRule(s, w)) continue;
    const worth2 = ctx.prof.settlementWeight * (1 + ctx.spotValue(w));
    const now = worth2 * Math.pow(decay, d) * ctx.contest(w, d);
    const was = before.dist[w] <= maxD ? worth2 * Math.pow(decay, before.dist[w]) * ctx.contest(w, before.dist[w]) : 0;
    gain = Math.max(gain, now - was);
  }
  return gain;
}
function bridgeValue(ctx, edge, target) {
  const s = ctx.s;
  const coins = coinsOf2(ctx);
  const wealth = (wealthPointsWith(s, ctx.me, coins + BRIDGE_COINS) - wealthPointsWith(s, ctx.me, coins)) * wealthWeight(ctx, target);
  const others = Math.max(0, ...ctx.opponents.map((o) => s.players[o].longestRoad));
  const route = ctx.longestRoadGain(edge, ctx.player.longestRoad, others);
  return (BRIDGE_COINS * COIN_WORTH + wealth + route + reachGain(ctx, edge)) * ctx.fuzz(edge);
}
function bridgeStep(ctx, sites, target) {
  let best = null;
  for (const edge of sites) {
    const value = bridgeValue(ctx, edge, target);
    if (!best || value > best.value) best = { edge, value };
  }
  if (!best) return null;
  const top = ctx.rankedOptions()[0];
  const spare = !top || spareFor(ctx.hand, BRIDGE_COST, top.option.cost);
  if (spare && best.value >= BRIDGE_SPARE_MIN || !top || best.value > top.score) return { type: "rivers/buildBridge", edge: best.edge };
  return null;
}
function guardWealth(ctx, target) {
  if (!nearEnd(ctx, target)) return null;
  const coins = coinsOf2(ctx);
  const now = wealthPointsWith(ctx.s, ctx.me, coins);
  const goal = ctx.rankedOptions()[0]?.option;
  const options = sellable(ctx, goal ? goal.cost : emptyCards());
  const batches = options.reduce((n, o) => n + o.batches, 0);
  for (let extra = 1; extra <= Math.min(2, batches); extra++) {
    if (wealthPointsWith(ctx.s, ctx.me, coins + extra) > now) return sell(ctx, options);
  }
  return null;
}
var riversBot = {
  spotBonus(ctx, vertex) {
    return onRiverCorner(ctx.s, vertex) ? RIVER_COINS * COIN_WORTH : 0;
  },
  main(ctx) {
    const s = ctx.s;
    if (s.phase !== "main" || s.currentPlayer !== ctx.me) return null;
    const target = victoryTarget(s, ctx.me);
    const sites = hasResources(ctx.hand, BRIDGE_COST) ? legalBridges(s, ctx.me) : [];
    return winByWealth(ctx, target) ?? winningBridge(ctx, sites) ?? buyForGoal(ctx, target) ?? bridgeStep(ctx, sites, target) ?? guardWealth(ctx, target);
  }
};

// third_party/hexplorers/engine/maps/util.ts
var key2 = (q, r) => `${q},${r}`;
var neighbor = ([q, r], side) => [q + SIDE_DIRS[side][0], r + SIDE_DIRS[side][1]];
var neighbors = (h) => SIDE_DIRS.map((_, i) => neighbor(h, i));
var distance = ([q1, r1], [q2, r2]) => (Math.abs(q1 - q2) + Math.abs(r1 - r2) + Math.abs(q1 + r1 - q2 - r2)) / 2;
function hexagon(radius) {
  const out = [];
  for (let r = -radius; r <= radius; r++) {
    for (let q = Math.max(-radius, -radius - r); q <= Math.min(radius, radius - r); q++) out.push([q, r]);
  }
  return out;
}
function ring(radius) {
  const out = [];
  let h = [SIDE_DIRS[4][0] * radius, SIDE_DIRS[4][1] * radius];
  for (let side = 0; side < 6; side++) {
    for (let i = 0; i < radius; i++) {
      out.push(h);
      h = neighbor(h, side);
    }
  }
  return out;
}
var byRow = (a, b) => a[1] - b[1] || a[0] - b[0];
function seaAround(land2) {
  const taken = /* @__PURE__ */ new Set();
  const all = [];
  for (const h of land2) {
    all.push(h);
    taken.add(key2(...h));
  }
  const sea2 = /* @__PURE__ */ new Map();
  for (const h of all) {
    for (const n of neighbors(h)) {
      const k = key2(...n);
      if (!taken.has(k)) sea2.set(k, n);
    }
  }
  return [...sea2.values()].sort(byRow);
}
var isRed2 = (n) => n === 6 || n === 8;
function placeNumbers(rng, hexes, discs2, noRed = /* @__PURE__ */ new Set()) {
  if (hexes.length !== discs2.length) throw new Error(`${discs2.length} number discs for ${hexes.length} hexes.`);
  const reds = discs2.filter(isRed2);
  const rest = discs2.filter((n) => !isRed2(n));
  for (let attempt = 0; attempt < 200; attempt++) {
    const order = rng.shuffle(hexes.slice());
    const red = /* @__PURE__ */ new Set();
    for (const h of order) {
      if (red.size === reds.length) break;
      const k = key2(...h);
      if (noRed.has(k) || neighbors(h).some((n) => red.has(key2(...n)))) continue;
      red.add(k);
    }
    if (red.size < reds.length) continue;
    const out = /* @__PURE__ */ new Map();
    const redDiscs = rng.shuffle(reds.slice());
    const restDiscs = rng.shuffle(rest.slice());
    for (const h of hexes) {
      const k = key2(...h);
      out.set(k, red.has(k) ? redDiscs.pop() : restDiscs.pop());
    }
    return out;
  }
  throw new Error("No layout keeps the red numbers apart.");
}
function slotCorners({ at: at2, side }) {
  const [x, z] = hexCenter(...at2);
  return [side, (side + 1) % 6].map((c) => {
    const a = (-90 + 60 * c) * Math.PI / 180;
    return `${Math.round((x + Math.cos(a)) * 1e3)},${Math.round((z + Math.sin(a)) * 1e3)}`;
  });
}
function crowds(slot, taken) {
  const mine = slotCorners(slot);
  return taken.some((t) => slotCorners(t).some((c) => mine.includes(c)));
}
function coastSlots(land2, sea2) {
  const out = [];
  for (const at2 of land2) for (let side = 0; side < 6; side++) if (sea2.has(key2(...neighbor(at2, side)))) out.push({ at: at2, side });
  return out;
}
function spreadSlots(rng, slots, count, taken = []) {
  if (slots.length === 0) return [];
  const centre = slots.reduce(([sx, sz], s) => {
    const [x, z] = hexCenter(...s.at);
    return [sx + x / slots.length, sz + z / slots.length];
  }, [0, 0]);
  const bearing = (s) => {
    const [x, z] = hexCenter(...s.at);
    const a = (-60 + 60 * s.side) * Math.PI / 180;
    return Math.atan2(z + Math.sin(a) - centre[1], x + Math.cos(a) - centre[0]);
  };
  const start = rng.next() * 2 * Math.PI;
  const chosen = [];
  for (let i = 0; i < count; i++) {
    const aim = start + 2 * Math.PI * i / count;
    const gap = (s) => {
      const d = Math.abs(bearing(s) - aim) % (2 * Math.PI);
      return Math.min(d, 2 * Math.PI - d);
    };
    const free = slots.filter((s) => !crowds(s, [...taken, ...chosen]));
    if (free.length === 0) break;
    chosen.push(free.reduce((best, s) => gap(s) < gap(best) ? s : best));
  }
  return chosen;
}
function harbourTypes(rng, count) {
  const types = [...RESOURCES];
  while (types.length < count) types.push("any");
  return rng.shuffle(types.slice(0, count));
}
function tiles(counts) {
  const out = [];
  for (const [t, n] of Object.entries(counts)) for (let i = 0; i < n; i++) out.push(t);
  return out;
}
function discs(counts) {
  const out = [];
  for (const [n, c] of Object.entries(counts)) for (let i = 0; i < c; i++) out.push(Number(n));
  return out;
}

// third_party/hexplorers/engine/maps/place.ts
var DEG = 180 / Math.PI;
var turn = (a, b) => {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d);
};
function middle(hexes) {
  return hexes.reduce(
    ([x, z], h) => {
      const [hx, hz] = hexCenter(h.q, h.r);
      return [x + hx / hexes.length, z + hz / hexes.length];
    },
    [0, 0]
  );
}
function seaward(at2, hidden) {
  return (h, side) => {
    const n = at2(h.q + SIDE_DIRS[side][0], h.r + SIDE_DIRS[side][1]);
    return !n || n.terrain === "sea" && !hidden.has(`${n.q},${n.r}`);
  };
}
function stampRivers(lake, fallback2, keep = []) {
  return (spec, islands, room, rng) => {
    const at2 = hexAtIn(spec);
    const near = neighboursIn(spec);
    const open2 = new Set(room);
    const sea2 = seaward(at2, hiddenKeys(spec));
    const home = new Set(islands.flat());
    const islandOf3 = /* @__PURE__ */ new Map();
    islands.forEach((island, i) => island.forEach((h) => islandOf3.set(h, i)));
    const inland = (h) => near(h).length === 6 && near(h).every((n) => home.has(n));
    const harbour = (h, side) => islands.length > 1 && spec.ports.some((p) => p.q === h.q && p.r === h.r && p.side === side);
    const kept = new Set(keep.flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]));
    const crosses = (a, b) => kept.has(`${a.q},${a.r}|${b.q},${b.r}`);
    const stamps = (length) => {
      const out = [];
      for (const source of room) {
        for (let d = 0; d < 6; d++) {
          const path = [source];
          for (let i = 1; i < length; i++) {
            const last = path[i - 1];
            const next = at2(last.q + SIDE_DIRS[d][0], last.r + SIDE_DIRS[d][1]);
            if (!next || !open2.has(next) || crosses(last, next)) break;
            path.push(next);
          }
          if (path.length < length) continue;
          const mouth = path[length - 1];
          for (const side of [(d + 1) % 6, (d + 5) % 6]) if (sea2(mouth, side) && !harbour(mouth, side)) out.push({ path, mouthSide: side });
        }
      }
      return out;
    };
    const longs = stamps(4);
    const shorts = stamps(3);
    const lakeRoom = room.filter(inland);
    let best = [];
    let bestScore = -Infinity;
    for (const a of longs) {
      const beside = /* @__PURE__ */ new Set();
      for (const x of a.path) {
        beside.add(cellKey(x.q, x.r));
        for (const [dq, dr] of SIDE_DIRS) beside.add(cellKey(x.q + dq, x.r + dr));
      }
      for (const b of shorts) {
        if (b.path.some((h) => beside.has(cellKey(h.q, h.r)))) continue;
        const used = /* @__PURE__ */ new Set([...a.path, ...b.path]);
        const leaves = !lake || lakeRoom.some((h) => !used.has(h)) ? 100 : 0;
        const gap = Math.min(...a.path.flatMap((x) => b.path.map((h) => hexDistance(x, h))));
        const apart2 = islands.length > 1 && islandOf3.get(a.path[0]) !== islandOf3.get(b.path[0]) ? 10 : 0;
        const score = leaves + apart2 + Math.min(gap, 4) + Number(inland(a.path[0])) + Number(inland(b.path[0]));
        if (score > bestScore) {
          bestScore = score;
          best = [[a, b]];
        } else if (score === bestScore) best.push([a, b]);
      }
    }
    return best.length > 0 ? best[rng.int(best.length)] : fallback2(spec, islands, room, rng);
  };
}
function placeGrounds(spec, numbers, rng) {
  const islands = homeIslands(spec);
  if (islands.length !== 1) return false;
  const [home] = islands;
  const mine = new Set(home.map((h) => cellKey(h.q, h.r)));
  const at2 = hexAtIn(spec);
  const hidden = hiddenKeys(spec);
  const corsair = spec.corsair ? cellKey(...spec.corsair) : void 0;
  const [cx, cz] = middle(home);
  const cells = /* @__PURE__ */ new Map();
  for (const h of home) {
    for (const [dq, dr] of SIDE_DIRS) {
      const [q, r] = [h.q + dq, h.r + dr];
      const k = cellKey(q, r);
      if (mine.has(k) || cells.has(k) || k === corsair) continue;
      const there = at2(q, r);
      if (there && (there.terrain !== "sea" || there.numbers.length > 0 || hidden.has(`${q},${r}`))) continue;
      const shore = SIDE_DIRS.filter(([eq, er]) => mine.has(cellKey(q + eq, r + er))).length;
      const [x, z] = hexCenter(q, r);
      cells.set(k, { q, r, shore, bearing: Math.atan2(z - cz, x - cx) * DEG });
    }
  }
  const water = [...cells.values()];
  if (water.length < 6) throw new Error("The home island has no room for six fishing grounds.");
  let best = [];
  let worst = Infinity;
  for (let attempt = 0; attempt < 12 && worst > 15; attempt++) {
    const start = rng.next() * 360;
    const chosen = [];
    for (let i = 0; i < 6; i++) {
      const aim = start + 60 * i;
      const free = water.filter((c) => !chosen.includes(c));
      const tier = Math.max(...free.map((c) => Math.min(c.shore, 2)));
      chosen.push(free.filter((c) => Math.min(c.shore, 2) === tier).reduce((b, c) => turn(c.bearing, aim) < turn(b.bearing, aim) ? c : b));
    }
    const round = [...chosen].sort((a, b) => a.bearing - b.bearing);
    const off = Math.max(...round.map((c, i) => Math.abs(turn(c.bearing, round[(i + 1) % 6].bearing) - 60)));
    if (off < worst) {
      worst = off;
      best = round;
    }
  }
  const first = rng.int(3);
  const half = [0, 1, 2].map((i) => (first + i) % 6);
  const rest = [3, 4, 5].map((i) => (first + i) % 6);
  rng.shuffle(half);
  rng.shuffle(rest);
  const dealt = [];
  const pairs = [...numbers].sort((a, b) => a - b);
  const twins = [0, 1, 2].map((i) => [pairs[i], pairs[5 - i]]);
  for (const [i, [a, b]] of twins.entries()) {
    const [mineN, theirs] = rng.next() < 0.5 ? [a, b] : [b, a];
    dealt[half[i]] = mineN;
    dealt[rest[i]] = theirs;
  }
  best.forEach((c, i) => {
    const there = at2(c.q, c.r);
    if (there) there.numbers = [dealt[i]];
    else spec.hexes.push({ q: c.q, r: c.r, terrain: "sea", numbers: [dealt[i]] });
  });
  return true;
}
function placeHarbours(spec, rng) {
  const at2 = hexAtIn(spec);
  const sea2 = seaward(at2, hiddenKeys(spec));
  const castle = spec.castle ? at2(...spec.castle) : void 0;
  const mouths = new Set((spec.rivers ?? []).map((rv) => `${rv.path[rv.path.length - 1].join()}:${rv.mouthSide}`));
  const slots = [];
  for (const h of homeLand(spec)) {
    if (h === castle) continue;
    for (let side = 0; side < 6; side++) {
      if (!sea2(h, side) || mouths.has(`${h.q},${h.r}:${side}`)) continue;
      const facing = at2(h.q + SIDE_DIRS[side][0], h.r + SIDE_DIRS[side][1]);
      if (facing && facing.numbers.length > 0) continue;
      slots.push({ at: [h.q, h.r], side });
    }
  }
  const count = spec.ports.length;
  let chosen = [];
  for (let attempt = 0; attempt < 8 && chosen.length < count; attempt++) {
    const tried = spreadSlots(rng, slots, count);
    if (tried.length > chosen.length) chosen = tried;
  }
  const types = harbourTypes(rng, chosen.length);
  spec.ports = chosen.map((s, i) => ({ q: s.at[0], r: s.at[1], side: s.side, type: types[i] }));
}

// third_party/hexplorers/engine/modules/rivers/map.ts
var RIVER_TERRAIN = [
  ["mountains", "hills", "pasture", "swamp"],
  ["mountains", "hills", "swamp"]
];
var key3 = (q, r) => `${q},${r}`;
function shapeRivers(spec, options, rng) {
  shapeHomeIsland(spec, rng, stampRivers(options.modules.includes("fisheries"), bendingRivers, options.layout === "beginner" ? BEGINNER_ROADS : []));
}
var SENT_BACK = ["desert", "hills", "hills", "pasture", "pasture", "mountains", "mountains", "fields"];
function sendBack(bag, count) {
  for (const t of SENT_BACK) {
    if (count === 0) return;
    const i = bag.indexOf(t);
    if (i < 0) continue;
    bag.splice(i, 1);
    count--;
  }
  for (; count > 0; count--) {
    const most = PLAIN.reduce((best, t) => bag.filter((x) => x === t).length > bag.filter((x) => x === best).length ? t : best);
    bag.splice(bag.indexOf(most), 1);
  }
}
var bendingRivers = (spec, islands, free, rng) => {
  const at2 = hexAtIn(spec);
  const near = neighboursIn(spec);
  const hidden = hiddenKeys(spec);
  const home = new Set(islands.flat());
  const islandOf3 = /* @__PURE__ */ new Map();
  islands.forEach((island, i) => island.forEach((h) => islandOf3.set(h, i)));
  const open2 = new Set(free);
  const harbour = (h, side) => spec.ports.some((p) => p.q === h.q && p.r === h.r && p.side === side);
  const toSea = (h) => SIDE_DIRS.flatMap(([dq, dr], side) => {
    const n = at2(h.q + dq, h.r + dr);
    return !n || n.terrain === "sea" && !hidden.has(key3(n.q, n.r)) ? [side] : [];
  });
  const sideTo = (a, b) => SIDE_DIRS.findIndex(([dq, dr]) => a.q + dq === b.q && a.r + dr === b.r);
  const chains = (length) => {
    const out = [];
    const walk = (path) => {
      const last = path[path.length - 1];
      if (path.length === length) {
        const heading = sideTo(path[path.length - 2], last);
        const turn2 = (s) => Math.min((s - heading + 6) % 6, (heading - s + 6) % 6);
        const sides = toSea(last).sort((a, b) => Number(harbour(last, a)) - Number(harbour(last, b)) || turn2(a) - turn2(b) || a - b);
        if (sides.length > 0) out.push({ path: [...path], mouthSide: sides[0] });
        return;
      }
      for (const n of near(last)) {
        if (!open2.has(n) || path.includes(n) || path.slice(0, -1).some((p) => touching(p, n))) continue;
        path.push(n);
        walk(path);
        path.pop();
      }
    };
    for (const h of free) walk([h]);
    return out;
  };
  const inland = (h) => near(h).filter((n) => home.has(n)).length === 6 ? 1 : 0;
  const clear = (rv) => harbour(rv.path[rv.path.length - 1], rv.mouthSide) ? 0 : 1;
  const merit = (rv) => inland(rv.path[0]) + clear(rv);
  const shorts = chains(3);
  const shortMerit = shorts.map(merit);
  let best = [];
  let bestScore = -1;
  for (const a of chains(4)) {
    const beside = /* @__PURE__ */ new Set();
    for (const x of a.path) for (const [dq, dr] of SIDE_DIRS) beside.add(cellKey(x.q + dq, x.r + dr));
    const meritA = merit(a);
    for (const [j, b] of shorts.entries()) {
      if (b.path.some((h) => a.path.includes(h) || beside.has(cellKey(h.q, h.r)))) continue;
      const gap = Math.min(...a.path.flatMap((x) => b.path.map((h) => hexDistance(x, h))));
      const apart2 = islands.length > 1 && islandOf3.get(a.path[0]) !== islandOf3.get(b.path[0]) ? 10 : 0;
      const score = apart2 + Math.min(gap, 4) + meritA + shortMerit[j];
      if (score > bestScore) {
        bestScore = score;
        best = [[a, b]];
      } else if (score === bestScore) best.push([a, b]);
    }
  }
  return best.length > 0 ? best[rng.int(best.length)] : null;
};
function shapeHomeIsland(spec, rng, find) {
  const islands = homeIslands(spec);
  const home = homeLand(spec);
  const taken = featureHexes(spec);
  const free = home.filter((h) => !taken.has(h));
  const centre = centralHex(home, (h) => !taken.has(h));
  const room = free.filter((h) => h !== centre);
  const rivers2 = find(spec, islands, room, rng);
  if (!rivers2) throw new Error("The home island has no room for two rivers.");
  const discs2 = free.flatMap((h) => h.numbers);
  const bag = free.map((h) => h.terrain);
  sendBack(bag, rivers2[0].path.length + rivers2[1].path.length);
  const onRiver = new Set(rivers2.flatMap((rv) => rv.path));
  rivers2.forEach((rv, i) => rv.path.forEach((h, j) => h.terrain = RIVER_TERRAIN[i][j]));
  rng.shuffle(bag);
  free.filter((h) => !onRiver.has(h)).forEach((h, i) => h.terrain = bag[i]);
  for (const h of free) h.numbers = [];
  spec.rivers = rivers2.map((rv) => ({ path: rv.path.map((h) => [h.q, h.r]), mouthSide: rv.mouthSide }));
  deal(spec, rng, free.filter((h) => takesNumber2(h.terrain)), discs2);
  if (spec.robber) {
    const swamp = rivers2[1].path[rivers2[1].path.length - 1];
    spec.robber = [swamp.q, swamp.r];
  }
}

// third_party/hexplorers/engine/modules/rivers/index.ts
var state = (s) => s.ext.rivers;
var sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
function syncWealth(ctx) {
  const r = state(ctx.s);
  const w = wealthOf(coinsOf(ctx.s));
  if (w.richest === r.richest && sameSet(w.paupers, r.paupers)) return;
  ctx.emit({ type: "rivers/wealthChanged", richest: w.richest, paupers: w.paupers.slice(), was: { richest: r.richest, paupers: r.paupers.slice() } });
  r.richest = w.richest;
  r.paupers = w.paupers;
}
function setupCoin(ctx, player, piece, at2) {
  if ((piece === "settlement" || piece === "city") && onRiverCorner(ctx.s, at2)) addCoins(ctx, player, RIVER_COINS, "river", { piece, setup: true });
  else if ((piece === "road" || piece === "ship") && onRiverEdge(ctx.s, at2)) addCoins(ctx, player, RIVER_COINS, "river", { piece, setup: true });
}
var inSetup = (s) => s.phase === "setupSettlement" || s.phase === "setupRoad";
var rivers = {
  id: "rivers",
  rulesVersion: 2,
  init(s) {
    s.ext.rivers = {
      bridgesLeft: s.players.map(() => BRIDGES_EACH),
      richest: null,
      // Everyone starts with no coins, so everyone starts with a Pauper tile.
      paupers: s.players.map((p) => p.id),
      startCoinsOwed: s.options.layout === "beginner"
    };
    const swamps = riverGeometry(s.board).swamps;
    const delayed = s.options.modules.includes("fleet") || s.options.modules.includes("invasion");
    if (swamps.length > 0 && s.board.desertHex === null && s.robberHex === null && !delayed) s.robberHex = swamps[swamps.length - 1];
  },
  handle(ctx, player, action) {
    const s = ctx.s;
    switch (action.type) {
      case "rivers/buildBridge": {
        assert(s.phase === "main", `Not allowed during ${s.phase}.`);
        assert(player === s.currentPlayer, "It is not your turn.");
        assert(validIndex(action.edge, s.board.edges.length), "Invalid edge.");
        assert(bridgesLeft(s, player) > 0, "You have no bridges left.");
        assert(hasResources(s.players[player].hand, BRIDGE_COST), "A bridge costs 2 brick and 1 wood.");
        assert(bridgeSites(s).has(action.edge), "Bridges go only where a river crosses an edge or meets the sea.");
        assert(isLegalBridge(s, player, action.edge), "A bridge must join your own road, bridge or building.");
        moveCards(ctx, player, null, BRIDGE_COST, "bridge");
        s.routes[action.edge] = { owner: player, kind: "bridge", builtTurn: s.turn };
        state(s).bridgesLeft[player]--;
        ctx.emit({ type: "rivers/bridgeBuilt", player, edge: action.edge });
        built(ctx, player, "bridge", action.edge, true);
        return;
      }
      default:
        assert(false, `Unknown action ${action.type}`);
    }
  },
  legal(s, player) {
    if (s.phase !== "main" || s.currentPlayer !== player || !hasResources(s.players[player].hand, BRIDGE_COST)) return [];
    return legalBridges(s, player).map((edge) => ({ type: "rivers/buildBridge", edge }));
  },
  hooks: {
    shapeMap: shapeRivers,
    afterSetupPiece(ctx, player, piece, at2) {
      setupCoin(ctx, player, piece, at2);
      syncWealth(ctx);
    },
    placeReason: (_s, _player, _piece, _at) => "A river crossing needs a bridge",
    canPlace(s, _player, piece, at2) {
      return piece === "bridge" || piece === "settlement" || piece === "city" || !bridgeSites(s).has(at2);
    },
    afterBuild(ctx, player, piece, at2, stage) {
      if (stage === "reward") {
        if (piece === "bridge") addCoins(ctx, player, BRIDGE_COINS, "bridge");
        else if (piece === "settlement" && onRiverCorner(ctx.s, at2)) addCoins(ctx, player, RIVER_COINS, "river", { piece });
        else if ((piece === "road" || piece === "ship") && onRiverEdge(ctx.s, at2)) addCoins(ctx, player, RIVER_COINS, "river", { piece });
      } else if (stage === "award") syncWealth(ctx);
    },
    canMove(s, player, piece, from, to) {
      if (bridgeSites(s).has(to)) return false;
      return piece !== "ship" || !onRiverEdge(s, from) || s.players[player].coins >= RIVER_COINS;
    },
    afterMove(ctx, player, piece, from) {
      if (piece === "ship" && onRiverEdge(ctx.s, from)) addCoins(ctx, player, -RIVER_COINS, "riverLeft", { piece });
    },
    victoryPoints(s, player) {
      return wealthPoints(wealthOf(coinsOf(s)), player, pauperPoints(s));
    },
    afterAction(ctx) {
      const s = ctx.s;
      const r = state(s);
      if (r.startCoinsOwed && !inSetup(s)) {
        r.startCoinsOwed = false;
        s.buildings.forEach((b, v) => b && setupCoin(ctx, b.owner, b.kind, v));
        s.routes.forEach((rt, e) => rt && setupCoin(ctx, rt.owner, rt.kind, e));
      }
    },
    awards: syncWealth
  },
  bot: riversBot,
  invariants(s) {
    const out = [];
    const r = s.ext.rivers;
    if (!r) return ["no rivers state"];
    const sites = bridgeSites(s);
    const onBoard = s.players.map(() => 0);
    s.routes.forEach((rt, e) => {
      if (!rt) return;
      if (rt.kind === "bridge") {
        onBoard[rt.owner]++;
        if (!sites.has(e)) out.push(`bridge on edge ${e}, which is no bridge site`);
      } else if (sites.has(e)) out.push(`${rt.kind} on bridge site ${e}`);
    });
    s.players.forEach((p) => {
      if (r.bridgesLeft[p.id] < 0 || r.bridgesLeft[p.id] + onBoard[p.id] !== BRIDGES_EACH) out.push(`player ${p.id} bridges ${r.bridgesLeft[p.id]}+${onBoard[p.id]}`);
      if (!Number.isInteger(p.coins) || p.coins < 0) out.push(`player ${p.id} coins ${p.coins}`);
    });
    if (s.phase !== "gameOver" && !r.startCoinsOwed) {
      const w = wealthOf(coinsOf(s));
      if (w.richest !== r.richest || !sameSet(w.paupers, r.paupers)) out.push(`wealth tiles ${r.richest}/${r.paupers} behind the coins ${coinsOf(s)}`);
    }
    return out;
  }
};

// third_party/hexplorers/engine/modules/caravans/trains.ts
var WAGONS = 22;
var caravansOf = (s) => s.ext.caravans;
function wagonEdges(s) {
  const out = /* @__PURE__ */ new Set();
  for (const t of s.ext.caravans?.trains ?? []) for (const e of t.edges) out.add(e);
  return out;
}
function hasWagon(s, edge) {
  const trains = s.ext.caravans?.trains;
  if (!trains) return false;
  for (const t of trains) if (t.edges.includes(edge)) return true;
  return false;
}
function wagonsAt(s, vertex, wagons) {
  let n = 0;
  for (const e of s.board.vertices[vertex].edges) if (wagons ? wagons.has(e) : hasWagon(s, e)) n++;
  return n;
}
function wagonPoint(s, vertex) {
  return !!s.buildings[vertex] && wagonsAt(s, vertex) >= 2 && !buildingConquered(s, vertex);
}
function oasisRing(s) {
  const oasis = s.board.features.oasis;
  return new Set(oasis ? s.board.hexes[oasis.hex].edges : []);
}
function wagonAllowed(s, edge, wagons) {
  if (wagons.has(edge)) return false;
  if (bridgeSites(s).has(edge) && s.routes[edge]?.kind !== "bridge") return false;
  return !s.board.edges[edge].hexes.some((h) => isConquered(s, h));
}
function isOpen(s, train, wagons) {
  return wagonsAt(s, train.head, wagons) === (train.edges.length === 0 ? 0 : 1);
}
function growthEdges(s, train, wagons = wagonEdges(s)) {
  if (!isOpen(s, train, wagons)) return [];
  let edges = s.board.vertices[train.head].edges;
  if (train.edges.length === 0) {
    const ring2 = oasisRing(s);
    edges = edges.filter((e) => !ring2.has(e));
  }
  return edges.filter((e) => wagonAllowed(s, e, wagons));
}
function placements(s) {
  const st = s.ext.caravans;
  if (!st) return [];
  const wagons = wagonEdges(s);
  const out = [];
  for (const t of st.trains) for (const e of growthEdges(s, t, wagons)) if (!out.includes(e)) out.push(e);
  return out;
}
function trainFor(s, edge, wagons = wagonEdges(s)) {
  const trains = caravansOf(s).trains;
  const order = trains.map((_, i) => i).sort((a, b) => Number(trains[b].edges.length > 0) - Number(trains[a].edges.length > 0) || a - b);
  return order.find((i) => growthEdges(s, trains[i], wagons).includes(edge)) ?? -1;
}
function addWagon(s, edge) {
  const st = caravansOf(s);
  const wagons = wagonEdges(s);
  const train = trainFor(s, edge, wagons);
  if (train < 0) throw new Error(`No train can grow onto edge ${edge}.`);
  const t = st.trains[train];
  const e = s.board.edges[edge];
  t.head = e.a === t.head ? e.b : e.a;
  const joined = wagonsAt(s, t.head, wagons) > 0;
  t.edges.push(edge);
  st.supply--;
  return { train, joined };
}
function frontsAt(s, player) {
  const st = s.ext.caravans;
  if (!st) return 0;
  const wagons = wagonEdges(s);
  let n = 0;
  for (const t of st.trains) {
    if (t.edges.length === 0 || !isOpen(s, t, wagons)) continue;
    const b = s.buildings[t.head];
    if (b && b.owner === player && !buildingConquered(s, t.head)) n++;
  }
  return n;
}

// third_party/hexplorers/engine/modules/caravans/auction.ts
var BID = "caravans/bid";
var VOTE = "caravans/vote";
var PLACE = "caravans/place";
var bidKinds = (s) => s.options.modules.includes("guilds") ? ["brick", "wood"] : ["wool", "wheat"];
var fromActive = (s) => s.players.map((_, i) => (s.currentPlayer + i) % s.players.length);
var proposals = (a) => [...new Set(a.bids.flatMap((b) => b.proposal === null ? [] : [b.proposal]))];
var ask = (ctx, kind, player) => ctx.s.pending.push({ kind, players: [player] });
function openAuction(ctx) {
  const s = ctx.s;
  const st = caravansOf(s);
  if (!st.owed) return;
  st.owed = false;
  const player = s.currentPlayer;
  if (st.supply <= 0) {
    ctx.emit({ type: "caravans/auctionSkipped", player, reason: "noWagons" });
    return;
  }
  const where = placements(s);
  if (where.length === 0) {
    ctx.emit({ type: "caravans/auctionSkipped", player, reason: "nowhere" });
    return;
  }
  st.auction = { stage: "bids", queue: fromActive(s), bids: [], choices: null };
  ctx.emit({ type: "caravans/auctionOpened", player, placements: where });
  ask(ctx, BID, player);
}
function handleAuction(ctx, player, action) {
  const s = ctx.s;
  const a = caravansOf(s).auction;
  const top = s.pending[s.pending.length - 1];
  assert(a && top && top.kind.startsWith("caravans/"), "There is no wagon auction under way.");
  assert(top.players.includes(player), "It is not your turn in the auction.");
  switch (action.type) {
    case "caravans/bid": {
      assert(top.kind === BID, "The bidding is over.");
      const bid2 = readCounts(action.cards);
      assert(bid2, "Invalid bid.");
      const kinds = bidKinds(s);
      assert(CARDS.every((k) => kinds.includes(k) || bid2[k] === 0), `Bids are made in ${kinds[0]} and ${kinds[1]}.`);
      const votes = totalCards(bid2);
      assert(votes > 0, "Bid at least one card, or pass.");
      assert(hasResources(s.players[player].hand, bid2), "You do not have those cards.");
      const proposal = action.proposal ?? null;
      assert(proposal === null || validIndex(proposal, s.board.edges.length) && placements(s).includes(proposal), "The wagon cannot go there.");
      a.bids.push({ player, cards: bid2, votes, proposal, ballot: null });
      ctx.emit({ type: "caravans/bid", player, cards: { ...bid2 }, proposal });
      nextBid(ctx, a);
      return;
    }
    case "caravans/pass": {
      assert(top.kind === BID, "The bidding is over.");
      ctx.emit({ type: "caravans/passed", player });
      nextBid(ctx, a);
      return;
    }
    case "caravans/vote": {
      assert(top.kind === VOTE, "This is not the ballot.");
      const bid2 = a.bids.find((b) => b.player === player);
      assert(proposals(a).includes(action.edge), "Back one of the proposed placements.");
      bid2.ballot = action.edge;
      ctx.emit({ type: "caravans/voted", player, edge: action.edge, votes: bid2.votes });
      s.pending.pop();
      a.queue.shift();
      if (a.queue.length > 0) ask(ctx, VOTE, a.queue[0]);
      else closeBallots(ctx, a);
      return;
    }
    case "caravans/place": {
      assert(top.kind === PLACE, "The wagon is not yours to place yet.");
      const choices = a.choices ?? placements(s);
      assert(validIndex(action.edge, s.board.edges.length) && choices.includes(action.edge), "The wagon cannot go there.");
      s.pending.pop();
      settle(ctx, action.edge, player);
      return;
    }
    default:
      fail(`Unknown action ${action.type}.`);
  }
}
function nextBid(ctx, a) {
  ctx.s.pending.pop();
  a.queue.shift();
  if (a.queue.length > 0) ask(ctx, BID, a.queue[0]);
  else closeBids(ctx, a);
}
function closeBids(ctx, a) {
  const s = ctx.s;
  const total = a.bids.reduce((n, b) => n + b.votes, 0);
  if (total === 0) return toPlace(ctx, a, s.currentPlayer, null, "nobodyBid");
  const major = a.bids.find((b) => 2 * b.votes > total);
  if (major) return toPlace(ctx, a, major.player, null, "majority");
  const offered = proposals(a);
  if (offered.length === 1) return settle(ctx, offered[0], null);
  if (offered.length === 0) return breakTie(ctx, a, placements(s));
  a.stage = "ballots";
  a.queue = a.bids.map((b) => b.player);
  ask(ctx, VOTE, a.queue[0]);
}
function closeBallots(ctx, a) {
  const tally = /* @__PURE__ */ new Map();
  for (const b of a.bids) tally.set(b.ballot, (tally.get(b.ballot) ?? 0) + b.votes);
  const best = Math.max(...tally.values());
  const tied = [...tally].filter(([, v]) => v === best).map(([e]) => e).sort((x, y) => x - y);
  if (tied.length === 1) return settle(ctx, tied[0], null);
  breakTie(ctx, a, tied);
}
function breakTie(ctx, a, tied) {
  const most = Math.max(...a.bids.map((b) => b.votes));
  const top = a.bids.filter((b) => b.votes === most);
  if (top.length === 1) toPlace(ctx, a, top[0].player, tied, "mostVotes");
  else toPlace(ctx, a, ctx.s.currentPlayer, tied, "activePlayer");
}
function toPlace(ctx, a, player, choices, reason) {
  a.stage = "place";
  a.queue = [player];
  a.choices = choices;
  ctx.emit({ type: "caravans/toPlace", player, choices: choices && [...choices], reason });
  ask(ctx, PLACE, player);
}
function settle(ctx, edge, by) {
  const s = ctx.s;
  const st = caravansOf(s);
  const a = st.auction;
  const { train, joined } = addWagon(s, edge);
  ctx.emit({ type: "caravans/wagonPlaced", edge, train, joined, by, left: st.supply });
  if (a.bids.length > 0) {
    for (const b of a.bids) moveCards(ctx, b.player, null, b.cards, "auction");
    ctx.emit({ type: "caravans/bidsPaid", bids: a.bids.map((b) => ({ player: b.player, cards: { ...b.cards } })) });
  }
  st.lastAuction = { turn: s.turn, edge, by, bids: a.bids.map((b) => ({ player: b.player, cards: { ...b.cards }, votes: b.votes })) };
  st.auction = null;
  updateLongestRoad(ctx);
  checkVictory(ctx);
}
function auctionActions(s, player) {
  const a = s.ext.caravans?.auction;
  const top = s.pending[s.pending.length - 1];
  if (!a || !top || !top.kind.startsWith("caravans/") || !top.players.includes(player)) return [];
  switch (top.kind) {
    case BID: {
      const out = [{ type: "caravans/pass" }];
      const [x, y] = bidKinds(s);
      const hand = s.players[player].hand;
      const where = placements(s);
      for (let i = 0; i <= hand[x]; i++) {
        for (let j = 0; j <= hand[y]; j++) {
          if (i + j === 0) continue;
          out.push({ type: "caravans/bid", cards: bidCards(s, i, j) });
          for (const proposal of where) out.push({ type: "caravans/bid", cards: bidCards(s, i, j), proposal });
        }
      }
      return out;
    }
    case VOTE:
      return proposals(a).map((edge) => ({ type: "caravans/vote", edge }));
    case PLACE:
      return (a.choices ?? placements(s)).map((edge) => ({ type: "caravans/place", edge }));
    default:
      return [];
  }
}
function bidCards(s, first, second) {
  const [x, y] = bidKinds(s);
  return cards({ [x]: first, [y]: second });
}

// third_party/hexplorers/engine/modules/caravans/bot.ts
var ROUTE = 0.1;
var FRONT = 0.4;
var HARM = 0.5;
var MIN_STAKE = 0.3;
var BUDGET = 0.8;
var CARD_FLOOR = 0.06;
function worth(s, edge) {
  const before = s.players.map((p) => publicVictoryPoints(s, p.id));
  const fronts = s.players.map((p) => frontsAt(s, p.id));
  const ctx = new Ctx({ ...s, players: s.players.map((p) => ({ ...p })), ext: { ...s.ext, caravans: clonePlain(caravansOf(s)) } });
  addWagon(ctx.s, edge);
  updateLongestRoad(ctx);
  const t = ctx.s;
  return s.players.map(
    (p) => publicVictoryPoints(t, p.id) - before[p.id] + ROUTE * (t.players[p.id].longestRoad - p.longestRoad) + FRONT * (frontsAt(t, p.id) - fronts[p.id])
  );
}
function appraise(ctx, edges) {
  const s = ctx.s;
  const harm = s.players.map((p) => p.id === ctx.me || ctx.prof.greedy ? 0 : HARM * Math.min(2, ctx.threat(p.id) / 1.6));
  const w = /* @__PURE__ */ new Map();
  const net = /* @__PURE__ */ new Map();
  for (const e of edges) {
    const g = worth(s, e);
    w.set(e, g);
    net.set(e, (g[ctx.me] - g.reduce((n, x, o) => n + harm[o] * x, 0)) * ctx.fuzz(e));
  }
  return { worth: w, net };
}
function bestOf2(edges, score) {
  let best = edges[0];
  for (const e of edges) if (score(e) > score(best) || score(e) === score(best) && e < best) best = e;
  return best;
}
function cheapest2(ctx, n) {
  const [x, y] = bidKinds(ctx.s);
  const hand = { ...ctx.hand };
  if (hand[x] + hand[y] < n) return null;
  const pick2 = emptyCards();
  for (let i = 0; i < n; i++) {
    let r = x;
    if (hand[x] === 0) r = y;
    else if (hand[y] > 0) {
      if (ctx.prof.greedy) r = hand[y] > hand[x] ? y : x;
      else {
        hand[x]--;
        const lessX = ctx.scoreHand(hand);
        hand[x]++;
        hand[y]--;
        const lessY = ctx.scoreHand(hand);
        hand[y]++;
        r = lessY > lessX ? y : x;
      }
    }
    hand[r]--;
    pick2[r]++;
  }
  const cost = ctx.scoreHand(ctx.hand) - ctx.scoreHand(hand) + CARD_FLOOR * n;
  return { cards: bidCards(ctx.s, pick2[x], pick2[y]), cost };
}
function bid(ctx) {
  const s = ctx.s;
  const a = caravansOf(s).auction;
  const pass = { type: "caravans/pass" };
  const where = placements(s);
  const { worth: w, net } = appraise(ctx, where);
  const val = (e) => net.get(e);
  const mine = bestOf2(where, val);
  const placedBy = (p) => {
    const top = Math.max(...where.map((e) => w.get(e)[p]));
    const liked = where.filter((e) => w.get(e)[p] >= top - 1e-9);
    return liked.reduce((n, e) => n + val(e), 0) / liked.length;
  };
  const lead = a.bids.reduce((m, b) => !m || b.votes > m.votes ? b : m, null);
  let stake;
  if (lead) stake = val(mine) - (lead.proposal === null ? placedBy(lead.player) : val(lead.proposal));
  else if (s.currentPlayer !== ctx.me) stake = val(mine) - placedBy(s.currentPlayer);
  else stake = 0.5 * (val(mine) - Math.min(...ctx.opponents.map(placedBy)));
  if (stake < MIN_STAKE) return pass;
  const total = a.bids.reduce((n, b) => n + b.votes, 0);
  const most = lead?.votes ?? 0;
  for (const want of [total + 1, most + 1]) {
    const pick2 = cheapest2(ctx, want);
    if (pick2 && pick2.cost <= BUDGET * stake) return { type: "caravans/bid", cards: pick2.cards, proposal: mine };
  }
  return pass;
}
var caravansBot = {
  pending(ctx, p) {
    const s = ctx.s;
    const a = caravansOf(s).auction;
    if (!a) return null;
    switch (p.kind) {
      case BID:
        return bid(ctx);
      case VOTE: {
        const offered = proposals(a);
        const { net } = appraise(ctx, offered);
        return { type: "caravans/vote", edge: bestOf2(offered, (e) => net.get(e)) };
      }
      case PLACE: {
        const choices = a.choices ?? placements(s);
        const { net } = appraise(ctx, choices);
        return { type: "caravans/place", edge: bestOf2(choices, (e) => net.get(e)) };
      }
    }
    return null;
  },
  /** A settlement between two wagons is worth a point more: take such a spot when it's affordable. */
  main(ctx) {
    const s = ctx.s;
    if (!canAfford(s, ctx.me, "settlement")) return null;
    const wagons = wagonEdges(s);
    const spots = legalSettlements(s, ctx.me).filter((v) => wagonsAt(s, v, wagons) >= 2);
    if (spots.length === 0) return null;
    return { type: "buildSettlement", vertex: bestOf2(spots, (v) => ctx.spotValue(v)) };
  }
};

// third_party/hexplorers/engine/modules/caravans/map.ts
var ORIGIN_CORNERS = [5, 1, 3];
function shapeOasis(spec, rng) {
  const home = homeLand(spec);
  const taken = featureHexes(spec);
  const centre = centralHex(home, (h) => !taken.has(h));
  if (!centre) return;
  const near = neighboursIn(spec);
  const coastal2 = coastOf(spec, home);
  const desert = home.find((h) => h.terrain === "desert" && !(spec.castle && coastal2(h)));
  if (desert && desert !== centre) {
    [desert.terrain, centre.terrain] = [centre.terrain, desert.terrain];
    [desert.numbers, centre.numbers] = [centre.numbers, desert.numbers];
    if (hasRed(desert) && near(desert).some(hasRed)) {
      const ok = home.filter((h) => h !== desert && !taken.has(h) && h.numbers.length === 1 && !hasRed(h) && !near(h).some((n) => n !== desert && hasRed(n)));
      if (ok.length > 0) {
        const other = ok[rng.int(ok.length)];
        [desert.numbers, other.numbers] = [other.numbers, desert.numbers];
      }
    }
  } else if (!desert && centre.numbers.length > 0) {
    const displaced = centre.numbers;
    centre.numbers = [];
    rehome(spec, displaced, /* @__PURE__ */ new Set([centre]));
  }
  centre.terrain = "oasis";
  centre.numbers = [];
  spec.oasis = { at: [centre.q, centre.r], corners: [...ORIGIN_CORNERS] };
}

// third_party/hexplorers/engine/modules/caravans/index.ts
var caravans = {
  id: "caravans",
  rulesVersion: 1,
  init(s) {
    const origins = s.board.features.oasis?.origins ?? [];
    s.ext.caravans = { supply: WAGONS, trains: origins.map((o) => ({ origin: o, edges: [], head: o })), owed: false, auction: null, lastAuction: null };
    s.robberHex = null;
  },
  handle: handleAuction,
  legal: auctionActions,
  hooks: {
    shapeMap(spec, _options, rng) {
      shapeOasis(spec, rng);
    },
    turnStarted(ctx) {
      caravansOf(ctx.s).owed = false;
    },
    afterBuild(ctx, player, piece, _at, stage) {
      if (stage === "reward" && (piece === "settlement" || piece === "city") && player === ctx.s.currentPlayer) caravansOf(ctx.s).owed = true;
    },
    routeBonus(s, player, edge) {
      return s.routes[edge]?.owner === player && hasWagon(s, edge) ? 1 : 0;
    },
    buildingWorth(s, vertex, worth2) {
      return wagonPoint(s, vertex) ? worth2 + 1 : worth2;
    },
    endOfTurn: [{ rank: 30, run: openAuction }]
  },
  bot: caravansBot,
  invariants(s) {
    const st = s.ext.caravans;
    if (!st) return ["no caravans state"];
    const out = [];
    const oasis = s.board.features.oasis;
    const ring2 = new Set(oasis ? s.board.hexes[oasis.hex].edges : []);
    const sites = bridgeSites(s);
    const seen = /* @__PURE__ */ new Set();
    st.trains.forEach((t, i) => {
      if (oasis && !oasis.origins.includes(t.origin)) out.push(`train ${i} starts off the oasis`);
      let v = t.origin;
      t.edges.forEach((e, j) => {
        if (!validIndex(e, s.board.edges.length)) {
          out.push(`train ${i} has a wagon on no edge (${e})`);
          return;
        }
        if (seen.has(e)) out.push(`two wagons on edge ${e}`);
        seen.add(e);
        if (j === 0 && ring2.has(e)) out.push(`train ${i} starts along the oasis`);
        if (sites.has(e) && s.routes[e]?.kind !== "bridge") out.push(`a wagon fords the river at edge ${e}`);
        const ed = s.board.edges[e];
        if (ed.a !== v && ed.b !== v) out.push(`train ${i} breaks before its wagon ${j}`);
        v = ed.a === v ? ed.b : ed.a;
      });
      if (t.head !== v) out.push(`train ${i}'s front is at ${t.head}, its last wagon at ${v}`);
    });
    if (st.supply < 0 || st.supply + seen.size !== WAGONS) out.push(`wagons not conserved: ${st.supply} beside the board, ${seen.size} on it`);
    if (st.lastAuction && !validIndex(st.lastAuction.edge, s.board.edges.length)) out.push(`the last auction's wagon went on no edge (${st.lastAuction.edge})`);
    if (s.phase !== "gameOver") {
      const top = s.pending[s.pending.length - 1];
      const mine = s.pending.filter((p) => p.kind.startsWith("caravans/"));
      const a = st.auction;
      if (!a && mine.length > 0) out.push("a wagon decision is owed with no auction");
      if (a) {
        if (s.phase !== "endOfTurn") out.push(`an auction outside the end of the turn (${s.phase})`);
        if (mine.length !== 1 || top !== mine[0]) out.push("an auction without its decision on top");
        else {
          const want = { bids: BID, ballots: VOTE, place: PLACE }[a.stage];
          if (top.kind !== want || top.players.length !== 1 || top.players[0] !== a.queue[0]) out.push(`the auction (${a.stage}, ${a.queue}) and its decision (${top.kind}, ${top.players}) disagree`);
        }
        for (const b of a.bids) {
          for (const [k, n] of Object.entries(b.cards)) if (n > s.players[b.player].hand[k]) out.push(`player ${b.player} bid ${k} they no longer hold`);
        }
      }
    }
    return out;
  }
};

// third_party/hexplorers/engine/modules/fisheries/actions.ts
function deckReplacer(s) {
  for (const m of modulesOf(s)) {
    const decks = m.hooks?.freeCardDecks?.(s);
    if (decks !== void 0) return { module: m, decks };
  }
  return null;
}
function cardChoices(s) {
  const r = deckReplacer(s);
  if (r) return r.decks;
  return s.devDeck.length > 0 ? [void 0] : [];
}
function blockersOnBoard(s) {
  const out = [];
  if (s.robberHex !== null) out.push("robber");
  if (hasModule(s, "sea") && corsairHex(s) !== null) out.push("corsair");
  return out;
}
function fishVictims(s, player) {
  return s.players.filter((p) => p.id !== player && robbable(s, player, p.id)).map((p) => p.id);
}
function bootTakers(s, player) {
  const mine = publicVictoryPoints(s, player);
  const strict = newFisheries(s);
  return s.players.filter((p) => p.id !== player && (strict ? publicVictoryPoints(s, p.id) > mine : publicVictoryPoints(s, p.id) >= mine)).map((p) => p.id);
}
function onOwnTurn(s, player) {
  return player === s.currentPlayer && (s.phase === "roll" || s.phase === "main") && s.pending.length === 0;
}
function legalFisheries(s, player) {
  const f = fisheriesOf(s);
  const top = s.pending[s.pending.length - 1];
  if (top) {
    if (top.kind !== "fisheries/swap" || top.players[0] !== player) return [];
    const out2 = [{ type: "fisheries/swap", give: null }];
    for (const v of new Set(f.tokens[player])) out2.push({ type: "fisheries/swap", give: v });
    return out2;
  }
  if (!onOwnTurn(s, player)) return [];
  const out = [];
  if (f.boot === player) for (const to of bootTakers(s, player)) out.push({ type: "fisheries/passBoot", to });
  const hand = f.tokens[player];
  const pays = (cost) => payments(hand, cost);
  const costs = fishCosts(s);
  for (const pay2 of pays(costs.blocker)) for (const blocker2 of blockersOnBoard(s)) out.push({ type: "fisheries/blocker", pay: pay2, blocker: blocker2 });
  for (const pay2 of pays(costs.steal)) for (const victim of fishVictims(s, player)) for (const t of theftChoices(s, player, victim)) out.push({ type: "fisheries/steal", pay: pay2, ...t });
  for (const pay2 of pays(costs.take)) for (const resource of RESOURCES) if (s.bank[resource] > 0) out.push({ type: "fisheries/take", pay: pay2, resource });
  const routePays = pays(costs.route);
  if (routePays.length > 0 && freeRouteOpen(s, player)) for (const pay2 of routePays) out.push({ type: "fisheries/route", pay: pay2 });
  for (const pay2 of pays(costs.card)) {
    for (const deck of cardChoices(s)) out.push(deck === void 0 ? { type: "fisheries/card", pay: pay2 } : { type: "fisheries/card", pay: pay2, deck });
  }
  return out;
}
function handleFisheries(ctx, player, action) {
  const s = ctx.s;
  const f = fisheriesOf(s);
  const a = action;
  if (a.type === "fisheries/swap") {
    const top = s.pending[s.pending.length - 1];
    assert(top?.kind === "fisheries/swap" && top.players[0] === player, "You have no fish to swap.");
    if (a.give !== null) {
      assert(f.tokens[player].includes(a.give), "You do not have that token.");
      removeToken(f.tokens[player], a.give);
      f.discard.push(a.give);
      f.swapTurn[player] = s.turn;
      ctx.emit({ type: "fisheries/swapped", player, returned: a.give });
      drawOne(ctx, player);
    }
    s.pending.pop();
    runQueue(ctx);
    return;
  }
  assert(player === s.currentPlayer, "It is not your turn.");
  assert(s.pending.length === 0, "Another decision has to be made first.");
  assert(s.phase === "roll" || s.phase === "main", `Not allowed during ${s.phase}.`);
  if (a.type === "fisheries/passBoot") {
    assert(f.boot === player, "You do not have the Soggy Boot.");
    assert(validIndex(a.to, s.players.length) && a.to !== player, "Invalid player.");
    assert(bootTakers(s, player).includes(a.to), newFisheries(s) ? "The boot goes only to a player with more points than you." : "The boot goes only to a player with at least as many points as you.");
    f.boot = a.to;
    ctx.emit({ type: "fisheries/bootPassed", from: player, to: a.to });
    return;
  }
  const buy2 = a.type.slice("fisheries/".length);
  assert(Object.prototype.hasOwnProperty.call(FISH_COSTS, buy2), "That is not part of this game.");
  const cost = fishCosts(s)[buy2];
  assert(validPayment(f.tokens[player], a.pay, cost), `Pay ${cost} fish from your tokens, with none to spare.`);
  const tokens = [...a.pay];
  switch (a.type) {
    case "fisheries/blocker": {
      assert(blockersOnBoard(s).includes(a.blocker), a.blocker === "robber" ? "The robber is not on the board." : "The corsair is not on the board.");
      spend(ctx, player, tokens, "blocker");
      let from;
      if (a.blocker === "robber") {
        from = s.robberHex;
        s.robberHex = null;
      } else {
        from = corsairHex(s);
        setCorsair(s, null);
      }
      ctx.emit({ type: "fisheries/blockerRemoved", player, blocker: a.blocker, from });
      return;
    }
    case "fisheries/steal": {
      assert(validIndex(a.victim, s.players.length) && fishVictims(s, player).includes(a.victim), "You cannot steal from that player.");
      assert(a.oil ? canTakeOil(s, player, a.victim) : stealableCount(s, a.victim) > 0, a.oil ? "You have no room for their oil." : "They have no card to take.");
      spend(ctx, player, tokens, "steal");
      doSteal(ctx, player, a.victim, !!a.oil, "fish");
      return;
    }
    case "fisheries/take": {
      assert(RESOURCES.includes(a.resource), "Choose a resource.");
      assert(s.bank[a.resource] > 0, `The supply has no ${a.resource} left.`);
      spend(ctx, player, tokens, "take");
      moveCards(ctx, null, player, cards({ [a.resource]: 1 }), "fish");
      ctx.emit({ type: "fisheries/took", player, resource: a.resource });
      return;
    }
    case "fisheries/route": {
      assert(freeRouteOpen(s, player), "You have nowhere to build a road.");
      spend(ctx, player, tokens, "route");
      s.freeRoadsLeft = 1;
      s.resumePhase = s.hasRolled ? "main" : "roll";
      s.phase = "roadBuilding";
      return;
    }
    case "fisheries/card": {
      const r = deckReplacer(s);
      if (r) {
        assert(typeof a.deck === "string" && r.decks.includes(a.deck), "Choose a deck that still has cards.");
        spend(ctx, player, tokens, "card");
        r.module.hooks.dealFreeCard(ctx, player, a.deck);
        return;
      }
      assert(a.deck === void 0, "There is only the one deck.");
      assert(s.devDeck.length > 0, "The development deck is empty.");
      spend(ctx, player, tokens, "card");
      const card = s.devDeck.pop();
      s.players[player].devCards.push({ type: card, boughtTurn: s.turn });
      ctx.emit({ type: "fisheries/card", player, card });
      return;
    }
    default:
      fail(`Unknown action ${action.type}`);
  }
}

// third_party/hexplorers/engine/modules/fisheries/bot.ts
var TOKEN_WORTH = 0.55;
function spotValue(ctx, v) {
  const s = ctx.s;
  const corsair = corsairHex(s);
  let pips = 0;
  for (const h of s.board.vertices[v].hexes) {
    const hex = s.board.hexes[h];
    if (!isFishHex(hex)) continue;
    pips += hexPips(s, hex) * (h === s.robberHex || h === corsair ? 0.6 : 1);
  }
  if (pips === 0) return 0;
  const held = fisheriesOf(s).tokens[ctx.me].length;
  return pips * TOKEN_WORTH * (held >= FISH_LIMIT - 1 ? 0.5 : 1);
}
function blockedPips(ctx) {
  const s = ctx.s;
  if (s.robberHex === null) return 0;
  const hex = s.board.hexes[s.robberHex];
  let n = 0;
  for (const v of hex.vertices) {
    const b = s.buildings[v];
    if (b && b.owner === ctx.me) n += hexPips(s, hex) * (b.kind === "city" ? 2 : 1);
  }
  return n;
}
function cheapest3(acts) {
  const pay2 = cheapestPay(acts.map((a) => a.pay));
  return acts.find((a) => a.pay === pay2) ?? null;
}
var DECK_RANK = { commerce: 3, learning: 2, statecraft: 1 };
function bestCard(acts) {
  let deck;
  let rank = -Infinity;
  for (const a of acts) {
    const r = a.deck === void 0 ? 0 : DECK_RANK[a.deck] ?? 0;
    if (r > rank) {
      rank = r;
      deck = a.deck;
    }
  }
  return cheapest3(acts.filter((a) => a.deck === deck));
}
function buying(acts, buy2) {
  return acts.filter((a) => a.type === `fisheries/${buy2}`);
}
function mostLacking(ctx, cost, acts) {
  let best = null;
  let bestScore = 0;
  for (const r of RESOURCES) {
    const lack = cost[r] - ctx.hand[r];
    if (lack <= 0 || !acts.some((a) => a.resource === r)) continue;
    const score = lack * ctx.resVal[r];
    if (score > bestScore) {
      bestScore = score;
      best = r;
    }
  }
  return best;
}
function worthyTheft(ctx, steals) {
  const base = ctx.scoreHand(ctx.hand);
  let best = null;
  for (const victim of new Set(steals.map((a) => a.victim))) {
    const e = ctx.estimate(victim);
    if (e.total < 3) continue;
    let gain = 0;
    for (const r of RESOURCES) gain += e.expected[r] / e.total * (ctx.scoreHand({ ...ctx.hand, [r]: ctx.hand[r] + 1 }) - base);
    const worth2 = gain + 0.05 * Math.min(2, ctx.threat(victim) / 1.6) + 0.01 * e.total;
    if (!best || worth2 > best.worth) best = { victim, worth: worth2 };
  }
  if (!best || best.worth < 0.18 * ctx.fuzz(best.victim)) return null;
  const oil2 = nameOil(ctx, best.victim);
  return cheapest3(steals.filter((a) => a.victim === best.victim && !!a.oil === oil2));
}
function spendFish(ctx, acts, beforeRoll) {
  const tokens = fisheriesOf(ctx.s).tokens[ctx.me];
  if (fishOf(tokens) < fishCosts(ctx.s).steal) return null;
  const full = tokens.length >= FISH_LIMIT - 1;
  if (beforeRoll && !full) return null;
  const goal = ctx.rankedOptions()[0]?.option;
  const take = buying(acts, "take");
  if (goal && goal.step.type === "buildRoad" && !hasResources(ctx.hand, goal.stepCost)) {
    const a = cheapest3(buying(acts, "route"));
    if (a) return a;
  }
  if (goal) {
    let lacking = 0;
    for (const r3 of RESOURCES) lacking += Math.max(0, goal.stepCost[r3] - ctx.hand[r3]);
    const r2 = lacking === 1 ? mostLacking(ctx, goal.stepCost, take) : null;
    if (r2) {
      const a = cheapest3(take.filter((x) => x.resource === r2));
      if (a) return a;
    }
  }
  const card = bestCard(buying(acts, "card"));
  if (card) return card;
  if (!full) {
    if (tokens.length >= FISH_LIMIT - 3) return worthyTheft(ctx, buying(acts, "steal"));
    return null;
  }
  const r = goal ? mostLacking(ctx, goal.cost, take) : null;
  if (r) {
    const a = cheapest3(take.filter((x) => x.resource === r));
    if (a) return a;
  }
  const steals = buying(acts, "steal");
  if (steals.length > 0) {
    let victim = steals[0].victim;
    for (const a of steals) if (ctx.threat(a.victim) > ctx.threat(victim)) victim = a.victim;
    const oil2 = nameOil(ctx, victim);
    return cheapest3(steals.filter((a) => a.victim === victim && !!a.oil === oil2));
  }
  return null;
}
function bootPass(ctx, passes, from) {
  const mine = ctx.publicVp[ctx.me];
  const better = (a, b) => ctx.publicVp[a] > ctx.publicVp[b] || ctx.publicVp[a] === ctx.publicVp[b] && ctx.threat(a) > ctx.threat(b);
  const ahead = passes.filter((a) => ctx.publicVp[a.to] > mine);
  const level = ctx.vp + 2 >= ctx.target ? passes.filter((a) => ctx.publicVp[a.to] === mine && a.to !== from) : [];
  const pool = ahead.length > 0 ? ahead : level;
  if (pool.length === 0) return null;
  let to = pool[0].to;
  for (const a of pool) if (better(a.to, to)) to = a.to;
  return { type: "fisheries/passBoot", to };
}
function bootGiver(ctx) {
  const s = ctx.s;
  const notes = ctx.mem.notes;
  const holder = fisheriesOf(s).boot ?? -1;
  if (notes.bootTurn !== s.turn) {
    const seen = notes.bootSeen ?? -1;
    notes.bootFrom = holder === ctx.me && seen !== ctx.me ? seen : -1;
    notes.bootTurn = s.turn;
  }
  notes.bootSeen = holder;
  return notes.bootFrom;
}
function wish(ctx, beforeRoll) {
  const from = ctx.s.currentPlayer === ctx.me ? bootGiver(ctx) : -1;
  const acts = legalFisheries(ctx.s, ctx.me);
  if (acts.length === 0) return null;
  const passes = acts.filter((a) => a.type === "fisheries/passBoot");
  if (passes.length > 0) {
    const pass = bootPass(ctx, passes, from);
    if (pass) {
      ctx.mem.notes.bootSeen = pass.to;
      return pass;
    }
  }
  const blockers = buying(acts, "blocker");
  if (blockedPips(ctx) >= 5) {
    const a = cheapest3(blockers.filter((x) => x.blocker === "robber"));
    if (a) return a;
  }
  const corsair = corsairHex(ctx.s);
  if (corsair !== null && isFishHex(ctx.s.board.hexes[corsair]) && ctx.s.board.hexes[corsair].vertices.some((v) => ctx.s.buildings[v]?.owner === ctx.me)) {
    const a = cheapest3(blockers.filter((x) => x.blocker === "corsair"));
    if (a) return a;
  }
  return spendFish(ctx, acts, beforeRoll);
}
var fisheriesBot = {
  pending(ctx, p) {
    if (p.kind !== "fisheries/swap") return null;
    const f = fisheriesOf(ctx.s);
    const bootRisk = f.boot === null && f.supply.length + f.discard.length < 10;
    return { type: "fisheries/swap", give: f.tokens[ctx.me].includes(1) && !bootRisk ? 1 : null };
  },
  beforeRoll: (ctx) => wish(ctx, true),
  main: (ctx) => wish(ctx, false),
  spotValue
};

// third_party/hexplorers/engine/modules/fisheries/map.ts
function makeLake(h) {
  h.terrain = "lake";
  h.numbers = [...LAKE_NUMBERS];
  delete h.well;
}
function lakeSites(spec) {
  const taken = featureHexes(spec);
  const home = homeLand(spec);
  const mine = new Set(home);
  const near = neighboursIn(spec);
  const inland = (h) => near(h).filter((n) => mine.has(n)).length;
  const free = home.filter((h) => !taken.has(h));
  const most = Math.max(0, ...free.filter((h) => PLAIN.includes(h.terrain) || h.terrain === "desert").map(inland));
  return free.filter((h) => inland(h) === most);
}
function placeLake(spec, options, rng) {
  const inner2 = lakeSites(spec);
  const home = homeLand(spec);
  const coastal2 = coastOf(spec, home);
  const desert = home.find((h) => h.terrain === "desert" && !(spec.castle && coastal2(h)));
  if (desert) {
    if (options.layout === "beginner" && inner2.includes(desert)) {
      makeLake(desert);
      return;
    }
    let sites2 = inner2.filter((h) => h === desert || PLAIN.includes(h.terrain));
    if (options.numberPlacement === "balanced" || options.map !== "classic") {
      const calm = sites2.filter((h) => {
        const trial = { ...spec, hexes: spec.hexes.map((x) => ({ ...x, numbers: [...x.numbers] })) };
        const at2 = hexAtIn(trial);
        const [d, s] = [at2(desert.q, desert.r), at2(h.q, h.r)];
        swapTiles(d, s);
        makeLake(s);
        return !redsTouch(trial, [d, s]);
      });
      if (calm.length > 0) sites2 = calm;
    }
    if (sites2.length === 0) {
      makeLake(desert);
      return;
    }
    const site2 = sites2[rng.int(sites2.length)];
    if (site2 !== desert) swapTiles(desert, site2);
    makeLake(site2);
    return;
  }
  const sites = inner2.filter((h) => PLAIN.includes(h.terrain));
  if (sites.length === 0) return;
  const site = sites[rng.int(sites.length)];
  const displaced = site.numbers;
  site.numbers = [];
  rehome(spec, displaced, /* @__PURE__ */ new Set([site]));
  makeLake(site);
}
function groundSpots(spec, rng) {
  const near = neighboursIn(spec);
  const hidden = hiddenKeys(spec);
  const at2 = hexAtIn(spec);
  const harbourWater = new Set(spec.ports.map((p) => at2(p.q + SIDE_DIRS[p.side][0], p.r + SIDE_DIRS[p.side][1])));
  const corsair = spec.corsair ? at2(...spec.corsair) : void 0;
  const islands = homeIslands(spec);
  const homes = new Set(islands.flat());
  const share = (total, k) => Math.floor(total * (k + 1) / islands.length) - Math.floor(total * k / islands.length);
  const reds = GROUND_NUMBERS.filter(isRed).length;
  const red = [];
  const rest = [];
  islands.forEach((island, k) => {
    const mine = new Set(island);
    const want = share(GROUND_NUMBERS.length, k);
    const redAims = share(reds, k);
    const water = spec.hexes.filter((h) => h.terrain === "sea" && h.numbers.length === 0 && h !== corsair && !hidden.has(`${h.q},${h.r}`) && near(h).some((n) => mine.has(n)));
    const rank = (h) => {
      const shore = near(h).filter((n) => mine.has(n)).length;
      const islet = near(h).some((n) => n.terrain !== "sea" && !homes.has(n));
      return (harbourWater.has(h) ? 4 : 0) + (islet ? 2 : 0) + (shore >= 2 ? 0 : 1);
    };
    const [cx, cz] = island.reduce(([x, z], h) => {
      const [hx, hz] = hexCenter(h.q, h.r);
      return [x + hx / island.length, z + hz / island.length];
    }, [0, 0]);
    const bearing = (h) => {
      const [x, z] = hexCenter(h.q, h.r);
      return Math.atan2(z - cz, x - cx);
    };
    const start = rng.next() * 2 * Math.PI;
    const redAt = new Set(Array.from({ length: redAims }, (_, j) => Math.floor(j * want / redAims)));
    const aims = Array.from({ length: want }, (_, i) => i).sort((a, b) => Number(!redAt.has(a)) - Number(!redAt.has(b)) || a - b);
    for (const i of aims) {
      const aim = start + 2 * Math.PI * i / want;
      const gap = (h) => {
        const d = Math.abs(bearing(h) - aim) % (2 * Math.PI);
        return Math.min(d, 2 * Math.PI - d);
      };
      let free = water.filter((h) => !red.includes(h) && !rest.includes(h));
      if (redAt.has(i)) {
        const calm = free.filter((h) => !near(h).some((n) => n.numbers.some(isRed) || red.includes(n)));
        if (calm.length > 0) free = calm;
      }
      if (free.length === 0) break;
      const tier = Math.min(...free.map(rank));
      (redAt.has(i) ? red : rest).push(free.filter((h) => rank(h) === tier).reduce((best, h) => gap(h) < gap(best) - 1e-9 ? h : best));
    }
  });
  return { red, rest };
}
function shareGrounds(spec, rng) {
  const { red, rest } = groundSpots(spec, rng);
  const reds = rng.shuffle(GROUND_NUMBERS.filter(isRed));
  const others = rng.shuffle(GROUND_NUMBERS.filter((n) => !isRed(n)));
  red.forEach((h, i) => h.numbers = [reds[i]]);
  rest.forEach((h, i) => h.numbers = [others[i]]);
}
function shapeFishingMap(spec, options, rng) {
  placeLake(spec, options, rng);
  if (!placeGrounds(spec, GROUND_NUMBERS, rng)) shareGrounds(spec, rng);
}

// third_party/hexplorers/engine/modules/fisheries/index.ts
var fisheries = {
  id: "fisheries",
  rulesVersion: 2,
  init(s, rng) {
    s.robberHex = null;
    setCorsair(s, null);
    s.ext.fisheries = {
      supply: freshSupply(s, (a) => rng.shuffle(a)),
      discard: [],
      tokens: s.players.map(() => []),
      boot: null,
      queue: [],
      sevenSeen: false,
      swapTurn: s.players.map(() => -1)
    };
  },
  handle: handleFisheries,
  legal: legalFisheries,
  hooks: {
    shapeMap: shapeFishingMap,
    // A second set-up building on the lake or a fishing ground brings a token with its cards.
    startingGrants(ctx, player, vertex) {
      if (!touchesFish(ctx.s, vertex)) return;
      fisheriesOf(ctx.s).queue.push(player);
      runQueue(ctx);
    },
    afterRoll(ctx, total) {
      if (total === 7) ctx.s.ext.fisheries.sevenSeen = true;
    },
    // (Until the first 7 or Knight card, even when the fleet's first attack would bring them in.)
    blockerHeld: (s) => !s.ext.fisheries?.sevenSeen && !s.players.some((p) => p.playedKnights > 0),
    // The corsair blocks a fishing ground it stops on, as the robber blocks the lake.
    hexBlocked: (s, hex) => isFishHex(hex) && hex.terrain === "sea" && corsairHex(s) === hex.id,
    // Each building on a producing lake or fishing ground draws its tokens: the roller's first, then
    // clockwise, each player's one at a time.
    afterProduction(ctx, total) {
      const s = ctx.s;
      const mods = modulesOf(s);
      const due = s.players.map(() => 0);
      for (const hex of s.board.hexes) {
        if (!isFishHex(hex) || !numbersOf(s, hex).includes(total)) continue;
        if (hex.id === s.robberHex || mods.some((m) => m.hooks?.hexBlocked?.(s, hex))) continue;
        for (const v of hex.vertices) if (fishes(s, v)) due[s.buildings[v].owner] += tokensFor(s.buildings[v]);
      }
      const f = fisheriesOf(s);
      const n = s.players.length;
      for (let i = 0; i < n; i++) {
        const p = (s.currentPlayer + i) % n;
        for (let k = 0; k < due[p]; k++) f.queue.push(p);
      }
      runQueue(ctx);
    },
    // The boot's holder needs one point more.
    victoryTarget: (s, player, target) => s.ext.fisheries?.boot === player ? target + 1 : target,
    // Tokens are face down: other hands show only how many, and the supply only its size.
    redact(s, viewer) {
      const f = s.ext.fisheries;
      if (!f) return;
      f.supply = f.supply.map(() => HIDDEN);
      f.tokens = f.tokens.map((hand, p) => p === viewer ? hand : hand.map(() => HIDDEN));
    }
  },
  bot: fisheriesBot,
  invariants: tokenProblems
};

// third_party/hexplorers/engine/modules/oil/rules.ts
var OIL_SUPPLY = 15;
var OIL_LIMIT = 4;
var TRACK_MAX = 5;
var FOUNDRIES = 4;
var FOUNDRY_COST = cards({ brick: 1, wheat: 1, ore: 1, oil: 2 });
var FOUNDRY_TRACK = 2;
var BURN_YIELD = 2;
var SEQUESTER_PER_POINT = 3;
var STEWARD_AT = 3;
var WELL_LOSS = 3;
var DEFAULT_POLLUTION_LIMIT = 5;
var oilOf = (s) => s.ext.oil;
var pollutionLimit = (s) => s.options.knobs.pollutionLimit ?? DEFAULT_POLLUTION_LIMIT;
var floodsOneIsland = (s) => s.options.knobs.floodOneIsland ?? s.board.islands.length > 1;
var oilRoom2 = (s, player) => Math.max(0, OIL_LIMIT - s.players[player].hand.oil);
var isCoastal = (s, vertex) => s.board.vertices[vertex].edges.some((e) => s.board.edges[e].coastal);
var foundriesBuilt = (s) => s.buildings.reduce((n, b) => n + (b?.foundry ? 1 : 0), 0);
function oilPoints(s, player) {
  const st = oilOf(s);
  return Math.floor(st.sequestered[player] / SEQUESTER_PER_POINT) + (st.steward === player ? 1 : 0);
}
function canUseOil(s, player, step) {
  const st = oilOf(s);
  return s.phase === "main" && s.currentPlayer === player && s.pending.length === 0 && !st.sequesteredThisTurn && st.track + step <= TRACK_MAX;
}
function foundrySites(s, player) {
  const out = [];
  const stack = !!s.options.knobs.stackUpgrades;
  s.buildings.forEach((b, v) => {
    if (b && b.owner === player && b.kind === "city" && !b.foundry && (stack || !b.seat) && !buildingConquered(s, v)) out.push(v);
  });
  return out;
}
function canBuildFoundry(s, player) {
  return canUseOil(s, player, FOUNDRY_TRACK) && foundriesBuilt(s) < FOUNDRIES && hasResources(s.players[player].hand, FOUNDRY_COST) && foundrySites(s, player).length > 0;
}
function canSequester(s, player) {
  const st = oilOf(s);
  return s.phase === "main" && s.currentPlayer === player && s.pending.length === 0 && !st.usedThisTurn && !st.sequesteredThisTurn && s.players[player].hand.oil > 0;
}

// third_party/hexplorers/engine/modules/oil/actions.ts
var isResource = (x) => RESOURCES.includes(x);
function handleOil(ctx, player, action) {
  const s = ctx.s;
  const st = oilOf(s);
  const me = s.players[player];
  const a = action;
  switch (a.type) {
    case "oil/burn": {
      assert(s.phase === "main" && s.currentPlayer === player, "You can burn oil only on your turn, after rolling.");
      assert(isResource(a.get), "Burning oil buys a resource.");
      assert(me.hand.oil > 0, "You have no oil.");
      assert(!st.sequesteredThisTurn, "You sequestered oil this turn: you cannot burn any.");
      assert(st.track + 1 <= TRACK_MAX, "The disaster track is full: no more oil can be burned this turn.");
      assert(s.bank[a.get] >= BURN_YIELD, `The supply has fewer than ${BURN_YIELD} ${a.get}.`);
      moveCards(ctx, player, null, cards({ oil: 1 }), "burn");
      moveCards(ctx, null, player, cards({ [a.get]: BURN_YIELD }), "burn");
      st.track++;
      st.usedThisTurn = true;
      ctx.emit({ type: "oil/burned", player, get: a.get, track: st.track });
      return;
    }
    case "oil/foundry": {
      assert(s.phase === "main" && s.currentPlayer === player, "You can build a foundry only on your turn, after rolling.");
      assert(validIndex(a.vertex, s.board.vertices.length), "Invalid intersection.");
      const b = s.buildings[a.vertex];
      assert(b && b.owner === player && b.kind === "city", "A foundry goes under one of your towns.");
      assert(!b.foundry, "That town already has a foundry.");
      assert(foundrySites(s, player).includes(a.vertex), b.seat ? "A town holds a seat or a foundry, not both." : "Not allowed here.");
      assert(foundriesBuilt(s) < FOUNDRIES, "Every foundry is built.");
      assert(hasResources(me.hand, FOUNDRY_COST), "A foundry costs a brick, a wheat, an ore and 2 oil.");
      assert(!st.sequesteredThisTurn, "You sequestered oil this turn: you cannot use any.");
      assert(st.track + FOUNDRY_TRACK <= TRACK_MAX, "A foundry would take the disaster track past 5.");
      moveCards(ctx, player, null, FOUNDRY_COST, "foundry");
      b.foundry = true;
      st.track += FOUNDRY_TRACK;
      st.usedThisTurn = true;
      ctx.emit({ type: "oil/foundryBuilt", player, vertex: a.vertex, track: st.track });
      return;
    }
    case "oil/sequester": {
      assert(s.phase === "main" && s.currentPlayer === player, "You can sequester oil only on your turn, after rolling.");
      assert(me.hand.oil > 0, "You have no oil.");
      assert(!st.sequesteredThisTurn, "One oil a turn may be sequestered.");
      assert(!st.usedThisTurn, "You used oil this turn: you cannot sequester any.");
      me.hand.oil--;
      st.sequestered[player]++;
      st.sequesteredThisTurn = true;
      ctx.emit({ type: "oil/sequestered", player, total: st.sequestered[player] });
      const holder = st.steward;
      const mine = st.sequestered[player];
      if (holder !== player && mine >= STEWARD_AT && (holder === null || mine > st.sequestered[holder])) {
        st.steward = player;
        ctx.emit({ type: "oil/stewardChanged", from: holder, to: player });
      }
      return;
    }
    case "oil/monopoly": {
      playCard2(s, player, "monopoly");
      ctx.emit({ type: "devCardPlayed", player, card: "monopoly" });
      const taken = {};
      const n = s.players.length;
      const others = Array.from({ length: n - 1 }, (_, i) => (player + 1 + i) % n);
      const left = s.players.map((p) => p.hand.oil);
      let room = oilRoom2(s, player);
      let moved2 = true;
      while (moved2 && room > 0) {
        moved2 = false;
        for (const o of others) {
          if (room === 0) break;
          if (left[o] === 0) continue;
          left[o]--;
          room--;
          taken[o] = (taken[o] ?? 0) + 1;
          moved2 = true;
        }
      }
      for (const o of others) if (taken[o]) moveCards(ctx, o, player, cards({ oil: taken[o] }), "monopoly");
      ctx.emit({ type: "oil/monopoly", player, taken });
      return;
    }
    case "oil/invention": {
      assert(Array.isArray(a.cards) && Array.from(a.cards).every((c) => c === "oil" || isResource(c)), "Invalid cards.");
      const want = inventionCount(s, player);
      assert(a.cards.length === want, `Choose ${want} card${want === 1 ? "" : "s"}.`);
      const req = emptyCards();
      for (const c of a.cards) req[c]++;
      assert(req.oil > 0, "Name oil, or play Invention as usual.");
      assert(req.oil <= oilRoom2(s, player), `You may hold at most ${OIL_LIMIT} oil.`);
      assert(hasResources(s.bank, req), "The supply does not have those cards.");
      playCard2(s, player, "invention");
      ctx.emit({ type: "devCardPlayed", player, card: "invention" });
      moveCards(ctx, null, player, req, "invention");
      ctx.emit({ type: "oil/invention", player, cards: [...a.cards] });
      return;
    }
    default:
      fail(`Unknown action ${a.type}`);
  }
}
function playCard2(s, player, type) {
  const me = s.players[player];
  assert(s.phase === "roll" || s.phase === "main", `Not allowed during ${s.phase}.`);
  assert(player === s.currentPlayer, "It is not your turn.");
  assert(!s.devCardPlayedThisTurn, "One development card a turn.");
  const idx = me.devCards.findIndex((c) => c.type === type && c.boughtTurn < s.turn);
  assert(idx >= 0, me.devCards.some((c) => c.type === type) ? "You cannot play a card on the turn you built it." : "You do not have that card.");
  me.devCards.splice(idx, 1);
  me.playedDevCards.push(type);
  s.devCardPlayedThisTurn = true;
}
function inventionCount(s, player) {
  let open2 = Math.min(s.bank.oil, oilRoom2(s, player));
  for (const r of RESOURCES) open2 += s.bank[r];
  return Math.min(2, open2);
}
function cardPlayable(s, player, type) {
  if (s.currentPlayer !== player || s.devCardPlayedThisTurn || s.phase !== "roll" && s.phase !== "main") return false;
  return s.players[player].devCards.some((c) => c.type === type && c.boughtTurn < s.turn);
}
function legalOil(s, player) {
  if (s.phase === "gameOver" || s.pending.length > 0 || s.currentPlayer !== player) return [];
  const out = [];
  const me = s.players[player];
  if (s.phase === "moveRobber") {
    return out;
  }
  if (s.phase === "main") {
    if (me.hand.oil > 0 && canUseOil(s, player, 1)) {
      for (const get of RESOURCES) if (s.bank[get] >= BURN_YIELD) out.push({ type: "oil/burn", get });
    }
    if (canBuildFoundry(s, player)) for (const vertex of foundrySites(s, player)) out.push({ type: "oil/foundry", vertex });
    if (canSequester(s, player)) out.push({ type: "oil/sequester" });
  }
  if (cardPlayable(s, player, "monopoly")) out.push({ type: "oil/monopoly" });
  if (cardPlayable(s, player, "invention")) {
    const want = inventionCount(s, player);
    const oil2 = Math.min(s.bank.oil, oilRoom2(s, player));
    if (want >= 1 && oil2 >= 1) {
      if (want === 1) out.push({ type: "oil/invention", cards: ["oil"] });
      else {
        if (oil2 >= 2) out.push({ type: "oil/invention", cards: ["oil", "oil"] });
        for (const r of RESOURCES) if (s.bank[r] >= 1) out.push({ type: "oil/invention", cards: ["oil", r] });
      }
    }
  }
  return out;
}

// third_party/hexplorers/engine/ai/search.ts
var SEARCHED = /* @__PURE__ */ new Set(["buildCity", "buildSettlement", "buildRoad", "bankTrade", "playKnight", "moveRobber", "playRoadBuilding", "placeFreeRoad", "skipFreeRoads", "playInvention"]);
var budgetFor = (ctx) => ctx.s.options.modules.length > 0 ? Math.ceil(ctx.prof.searchBudget / 2) : ctx.prof.searchBudget;
var MAX_DEPTH = 5;
var MODULE_MOVES = /* @__PURE__ */ new Set(["sea/buildShip", "sea/moveShip", "sea/placeFreeShip", "rivers/buildBridge", "guilds/improve", "oil/foundry", "oil/sequester", "oil/burn", "buyWithCoins", "sellForCoins"]);
var MODULE_LINES = 14;
var won = (s, me) => s.winner === me || s.phase !== "gameOver" && endOfTurnVictory(s) && totalVictoryPoints(s, me) >= victoryTarget(s, me);
function roadWorthTrying(s, me, edge, len) {
  const ed = s.board.edges[edge];
  for (const v of [ed.a, ed.b]) {
    if (!s.buildings[v] && satisfiesDistanceRule(s, v)) return true;
    for (const u of s.board.vertices[v].neighbors) if (!s.buildings[u] && satisfiesDistanceRule(s, u)) return true;
  }
  const routes = s.routes.slice();
  routes[edge] = { owner: me, kind: "road", builtTurn: s.turn };
  return longestRoadFor({ ...s, routes }, me) > len;
}
function payWith(s, me, cost) {
  const hand = { ...s.players[me].hand };
  const bank = { ...s.bank };
  const ratios = tradeRatios(s, me);
  const out = [];
  for (const r of RESOURCES) {
    while (hand[r] < cost[r]) {
      if (bank[r] < 1) return null;
      let give = null;
      for (const g of RESOURCES) {
        if (g === r || hand[g] - cost[g] < ratios[g]) continue;
        if (!give || ratios[g] < ratios[give] || ratios[g] === ratios[give] && hand[g] - cost[g] > hand[give] - cost[give]) give = g;
      }
      if (!give) return null;
      hand[give] -= ratios[give];
      bank[give] += ratios[give];
      hand[r]++;
      bank[r]--;
      out.push({ type: "bankTrade", give, get: r, times: 1 });
    }
  }
  return out;
}
function linesFrom(ctx, s) {
  const me = ctx.me;
  if (s.phase === "moveRobber") return [[chooseRobberHex(new BotCtx(s, me, "hard", ctx.mem, ctx.prof))]];
  const len = longestRoadFor(s, me);
  if (s.phase === "roadBuilding") {
    const roads = legalRoads(s, me).filter((e) => roadWorthTrying(s, me, e, len));
    return [...roads.map((edge) => [{ type: "placeFreeRoad", edge }]), [{ type: "skipFreeRoads" }]];
  }
  if (s.phase !== "main") return [];
  const out = [];
  const build2 = (cost, a) => {
    const pay2 = payWith(s, me, cost);
    if (pay2) out.push([...pay2, a]);
  };
  for (const vertex of legalCities(s, me)) build2(COSTS.city, { type: "buildCity", vertex });
  for (const vertex of legalSettlements(s, me)) build2(COSTS.settlement, { type: "buildSettlement", vertex });
  const cards2 = new Set(playableDevCards(s, me).map((c) => c.type));
  if (cards2.has("knight")) out.push([{ type: "playKnight" }]);
  if (cards2.has("roadBuilding") && s.players[me].roadsLeft > 0) out.push([{ type: "playRoadBuilding" }]);
  if (cards2.has("invention")) {
    for (const resources of inventionOptions(s.bank)) if (resources.length > 0) out.push([{ type: "playInvention", resources }]);
  }
  for (const edge of legalRoads(s, me)) if (roadWorthTrying(s, me, edge, len)) build2(COSTS.road, { type: "buildRoad", edge });
  if (ctx.prof.moduleSearch && s.options.modules.length > 0) {
    let tried = 0;
    for (const m of modulesOf(s)) {
      for (const a of m.legal?.(s, me) ?? []) {
        if (tried >= MODULE_LINES) break;
        if (MODULE_MOVES.has(a.type)) {
          out.push([a]);
          tried++;
        }
      }
    }
  }
  return out;
}
function keyOf(s, me) {
  const p = s.players[me];
  let mine = "";
  s.routes.forEach((r, e) => r?.owner === me && (mine += e + ","));
  s.buildings.forEach((b, v) => b?.owner === me && (mine += (b.kind === "city" ? "c" : "s") + v + ","));
  return `${s.phase}|${Object.values(p.hand).join(",")}|${p.devCards.length}|${s.robberHex}|${s.freeRoadsLeft}|${mine}`;
}
function pointsWithin(ctx) {
  const s = ctx.s;
  const p = ctx.player;
  const playable2 = s.devCardPlayedThisTurn ? [] : p.devCards.filter((c) => c.boughtTurn < s.turn).map((c) => c.type);
  let cards2 = 0;
  for (const r of Object.keys(ctx.hand)) cards2 += ctx.hand[r];
  const free = s.phase === "roadBuilding" ? s.freeRoadsLeft : playable2.includes("roadBuilding") ? 2 : 0;
  if (playable2.includes("invention")) cards2 += 2;
  let pts = Math.floor(cards2 / 4);
  if (s.longestRoadHolder !== ctx.me && p.roadsLeft > 0) {
    const others = Math.max(0, ...ctx.opponents.map((o) => s.players[o].longestRoad));
    const need = Math.max(LONGEST_ROAD_MIN, others + 1) - p.longestRoad;
    if (need <= Math.floor(cards2 / 2) + free) pts += 2;
  }
  if (playable2.includes("knight") && s.largestArmyHolder !== ctx.me) pts += 2;
  if (s.options.modules.length > 0) pts += 1;
  return pts;
}
function winningMove(ctx, reach2 = 4) {
  const s0 = ctx.s;
  const me = ctx.me;
  if (s0.currentPlayer !== me || ctx.observed || ctx.vp + reach2 < ctx.target || ctx.vp + pointsWithin(ctx) < ctx.target) return null;
  if (ctx.mem.noWinTurn === s0.turn) return null;
  const seen = /* @__PURE__ */ new Set();
  let budget = budgetFor(ctx);
  let first = null;
  const search = (s, depth) => {
    if (depth === 0) return false;
    for (const line of linesFrom(ctx, s)) {
      if (budget-- <= 0) return false;
      let next = s;
      for (const a of line) {
        const r = applyAction(next, me, a);
        if (!r.ok) {
          next = null;
          break;
        }
        next = r.state;
      }
      if (!next) continue;
      if (won(next, me)) return first = line[0], true;
      if (next.phase === "steal") continue;
      const k = keyOf(next, me);
      if (seen.has(k)) continue;
      seen.add(k);
      if (search(next, depth - 1)) return first = line[0], true;
    }
    return false;
  };
  if (!search(s0, MAX_DEPTH)) {
    ctx.mem.noWinTurn = s0.turn;
    return null;
  }
  return first;
}

// third_party/hexplorers/engine/ai/turn.ts
function playable(ctx) {
  return new Set(playableDevCards(ctx.s, ctx.me).map((c) => c.type));
}
function knightTakesArmy(ctx) {
  const s = ctx.s;
  if (s.largestArmyHolder === ctx.me) return false;
  const mine = ctx.player.playedKnights + 1;
  const holderKnights = s.largestArmyHolder === null ? LARGEST_ARMY_MIN - 1 : s.players[s.largestArmyHolder].playedKnights;
  return mine > holderKnights;
}
function shouldPlayKnight(ctx, beforeRoll) {
  const takesArmy = knightTakesArmy(ctx);
  if (takesArmy && ctx.vp + 2 >= ctx.target) return true;
  const blocked = ownBlockedPips(ctx);
  if (ctx.prof.greedy) return blocked >= 3 && ctx.rng.next() < 0.5;
  if (blocked >= 2) return true;
  if (takesArmy) return true;
  const bestMove = Math.max(-Infinity, ...legalRobberHexes(ctx.s).map((h) => robberHexScore(ctx, h)));
  if (bestMove >= ctx.prof.knightMoveThreshold) return true;
  if (ctx.prof.knightRace && !beforeRoll) {
    const knightsInHand = ctx.player.devCards.filter((c) => c.type === "knight").length;
    const maxOpp = Math.max(0, ...ctx.opponents.map((o) => ctx.s.players[o].playedKnights));
    if (knightsInHand >= 2 || maxOpp >= ctx.player.playedKnights + 1) return bestMove >= 4;
  }
  return false;
}
function rollPhase(ctx) {
  if (!ctx.s.devCardPlayedThisTurn && playable(ctx).has("knight") && shouldPlayKnight(ctx, true)) return { type: "playKnight" };
  return { type: "rollDice" };
}
function chooseFreeRoad(ctx) {
  const s = ctx.s;
  const win = ctx.prof.winSearch ? winningMove(ctx) : null;
  if (win) return win;
  const roads = legalRoads(s, ctx.me);
  if (roads.length === 0 || ctx.player.roadsLeft <= 0) return { type: "skipFreeRoads" };
  let best = null;
  for (const o of ctx.options()) {
    if (o.step.type !== "buildRoad") continue;
    if (!best || o.value > best.value) best = { edge: o.step.edge, value: o.value };
  }
  if (best) return { type: "placeFreeRoad", edge: best.edge };
  let edge = roads[0];
  let len = -1;
  for (const e of roads) {
    const l = roadLengthWith(s, ctx.me, e);
    if (l > len) {
      len = l;
      edge = e;
    }
  }
  return { type: "placeFreeRoad", edge };
}
function roadBuildingUseful(ctx) {
  if (legalRoads(ctx.s, ctx.me).length === 0) return false;
  return ctx.options().some((o) => o.kind === "settlement" && (o.dist ?? 0) >= 1 && (o.dist ?? 0) <= 2 || o.kind === "longestRoad" && o.value >= 0.45);
}
function bestInvention(ctx) {
  if (totalCards(ctx.s.bank) === 0) return null;
  const base = ctx.scoreHand(ctx.hand);
  let best = null;
  for (const res of inventionOptions(ctx.s.bank)) {
    const h = { ...ctx.hand };
    for (const r of res) h[r]++;
    const gain = ctx.scoreHand(h) - base;
    if (!best || gain > best.gain) best = { res, gain };
  }
  return best;
}
function inventionChoice(ctx) {
  const best = bestInvention(ctx);
  if (!best) return null;
  const card = ctx.player.devCards.find((c) => c.type === "invention" && c.boughtTurn < ctx.s.turn);
  const heldLong = !!card && ctx.s.turn - card.boughtTurn >= 6;
  if (ctx.prof.greedy || best.gain >= 0.25 || heldLong) return best.res;
  return null;
}
function bestMonopoly(ctx) {
  const base = ctx.scoreHand(ctx.hand);
  let best = null;
  for (const r of RESOURCES) {
    const taken = ctx.opponents.reduce((n, o) => n + ctx.estimate(o).expected[r], 0);
    const h = { ...ctx.hand, [r]: ctx.hand[r] + taken };
    const gain = ctx.scoreHand(h) - base;
    const score = ctx.prof.greedy ? taken : gain + 0.12 * taken + 0.15 * taken / ctx.ratios[r];
    if (!best || score > best.score) best = { r, score, taken };
  }
  return best;
}
function monopolyChoice(ctx) {
  const best = bestMonopoly(ctx);
  if (!best) return null;
  if (ctx.prof.greedy) return best.taken >= ctx.prof.monopolyMin - 1e-6 ? best.r : null;
  return best.taken >= ctx.prof.monopolyMin - 1e-6 || best.taken >= 2 && best.score >= 0.6 ? best.r : null;
}
function devCardPlay(ctx) {
  if (ctx.s.devCardPlayedThisTurn) return null;
  const types = playable(ctx);
  if (types.size === 0) return null;
  if (types.has("knight") && shouldPlayKnight(ctx, false)) return { type: "playKnight" };
  if (types.has("monopoly")) {
    const r = monopolyChoice(ctx);
    if (r) return { type: "playMonopoly", resource: r };
  }
  if (types.has("invention")) {
    const res = inventionChoice(ctx);
    if (res) return { type: "playInvention", resources: res };
  }
  if (types.has("roadBuilding") && roadBuildingUseful(ctx)) return { type: "playRoadBuilding" };
  return null;
}
function affordableAround(ctx, option, goal) {
  for (const r of RESOURCES) {
    const have = ctx.hand[r];
    if (have < option.stepCost[r]) return false;
    if (have - option.stepCost[r] < Math.min(have, goal.cost[r])) return false;
  }
  return true;
}
function tradeTowards(ctx, goal) {
  if (ctx.mem.bankTrades >= ctx.prof.bankTrades) return proposeOffer(ctx, goal);
  const plan = bankPlan(ctx, goal.stepCost, goal.cost) ?? bankPlan(ctx, goal.stepCost, goal.stepCost);
  if (plan && plan.length > 0 && plan.every((p) => p.ratio <= 2)) return bankAction(plan[0]);
  const offer = proposeOffer(ctx, goal);
  if (offer) return offer;
  if (plan && plan.length > 0) return bankAction(plan[0]);
  return null;
}
function dumpBigHand(ctx, goal) {
  if (!goal || totalCards(ctx.hand) < ctx.prof.dumpAt || ctx.mem.bankTrades >= ctx.prof.bankTrades) return null;
  for (const r of RESOURCES) {
    if (ctx.hand[r] >= goal.cost[r] || ctx.s.bank[r] < 1 || ctx.mem.gaveToBank.includes(r)) continue;
    for (const g of RESOURCES) {
      if (g === r || ctx.mem.gotFromBank.includes(g)) continue;
      if (ctx.hand[g] - goal.cost[g] >= ctx.ratios[g]) return { type: "bankTrade", give: g, get: r, times: 1 };
    }
  }
  return null;
}
function mainPhase(ctx) {
  const win = ctx.prof.winSearch ? winningMove(ctx) : null;
  if (win) return win;
  const dev = devCardPlay(ctx);
  if (dev) return dev;
  const ranked = ctx.rankedOptions();
  const goal = ranked[0]?.option;
  if (ctx.prof.greedy) {
    const affordable = ranked.find((x) => hasResources(ctx.hand, x.option.stepCost));
    if (affordable) return affordable.option.step;
    if (goal) {
      const t = tradeTowards(ctx, goal);
      if (t) return t;
    }
    return { type: "endTurn" };
  }
  if (goal) {
    if (hasResources(ctx.hand, goal.stepCost)) return goal.step;
    const t = tradeTowards(ctx, goal);
    if (t) return t;
    for (const { option } of ranked.slice(1)) {
      if (affordableAround(ctx, option, goal)) return option.step;
    }
    const dump = dumpBigHand(ctx, goal);
    if (dump) return dump;
    if (totalCards(ctx.hand) > ctx.prof.spendAbove) {
      const any = ranked.find((x) => hasResources(ctx.hand, x.option.stepCost));
      if (any) return any.option.step;
    }
  }
  return { type: "endTurn" };
}

// third_party/hexplorers/engine/modules/oil/bot.ts
var PIP_WORTH = 0.08;
function disasterHarm(ctx) {
  const s = ctx.s;
  const n = s.players.length;
  const flood2 = new Array(n).fill(0);
  s.buildings.forEach((b, v) => {
    if (!b || !isCoastal(s, v)) return;
    if (b.kind === "settlement") flood2[b.owner] += 1;
    else if (!b.foundry && !b.seat) flood2[b.owner] += b.wall ? 0.3 : 1;
  });
  const floodShare = floodsOneIsland(s) ? 1 / Math.max(1, s.board.islands.length) : 1;
  const pollution = new Array(n).fill(0);
  for (let total = 2; total <= 12; total++) {
    if (total === 7) continue;
    const hit = s.board.hexes.filter((h) => numbersOf(s, h).includes(total));
    if (hit.length === 0) continue;
    const chance = PIPS[total] / 36 / hit.length;
    for (const hex of hit) {
      if (hex.well) continue;
      const lost = PIPS[total];
      for (const v of hex.vertices) {
        const b = s.buildings[v];
        if (b) pollution[b.owner] += chance * lost * (b.kind === "city" ? b.foundry ? 3 : 2 : 1) * PIP_WORTH;
      }
    }
  }
  return flood2.map((f, p) => 1 / 6 * f * floodShare + pollution[p]);
}
function disasterAcceptable(ctx, step) {
  const s = ctx.s;
  const st = oilOf(s);
  if (st.track + step < TRACK_MAX) return true;
  if (st.lost.length >= pollutionLimit(s) - 1 && !ctx.prof.greedy) return false;
  const harm = disasterHarm(ctx);
  const others = ctx.opponents.map((o) => harm[o]);
  const avg = others.reduce((a, b) => a + b, 0) / Math.max(1, others.length);
  return harm[ctx.me] <= avg + 0.15;
}
function foundryHope(ctx) {
  const s = ctx.s;
  return foundriesBuilt(s) < FOUNDRIES && foundrySites(s, ctx.me).length > 0 && oilOf(s).track + FOUNDRY_TRACK <= TRACK_MAX;
}
function burnsFor(ctx, missing) {
  let n = 0;
  for (const r of RESOURCES) {
    if (missing[r] <= 0) continue;
    const k = Math.ceil(missing[r] / BURN_YIELD);
    if (ctx.s.bank[r] < k * BURN_YIELD) return Infinity;
    n += k;
  }
  return n;
}
function burnTarget(ctx, missing) {
  let best = null;
  for (const r of RESOURCES) {
    if (missing[r] <= 0 || ctx.s.bank[r] < BURN_YIELD) continue;
    if (!best || missing[r] > missing[best] || missing[r] === missing[best] && ctx.resVal[r] > ctx.resVal[best]) best = r;
  }
  return best;
}
var FOUNDRY_RESOURCES = cards({ brick: 1, wheat: 1, ore: 1 });
function burnAction(ctx) {
  const s = ctx.s;
  const st = oilOf(s);
  const oil2 = ctx.hand.oil;
  if (oil2 === 0 || !canUseOil(s, ctx.me, 1)) return null;
  const hope = foundryHope(ctx);
  if (hope && oil2 > 2) {
    const missing2 = missingFor(ctx.hand, FOUNDRY_RESOURCES);
    const k2 = burnsFor(ctx, missing2);
    if (k2 >= 1 && k2 <= oil2 - 2 && st.track + k2 + FOUNDRY_TRACK <= TRACK_MAX && disasterAcceptable(ctx, k2 + FOUNDRY_TRACK)) {
      const r2 = burnTarget(ctx, missing2);
      if (r2) return { type: "oil/burn", get: r2 };
    }
  }
  const goal = ctx.rankedOptions()[0]?.option;
  if (!goal) return null;
  const missing = missingFor(ctx.hand, goal.stepCost);
  const k = burnsFor(ctx, missing);
  const spare = hope ? oil2 - 2 : oil2;
  if (k < 1 || k > spare || st.track + k > TRACK_MAX || !disasterAcceptable(ctx, k)) return null;
  const r = burnTarget(ctx, missing);
  return r ? { type: "oil/burn", get: r } : null;
}
function wantsToSequester(ctx) {
  const s = ctx.s;
  if (!canSequester(s, ctx.me)) return false;
  const st = oilOf(s);
  const mine = st.sequestered[ctx.me];
  const point = (mine + 1) % SEQUESTER_PER_POINT === 0;
  const steward = mine + 1 >= STEWARD_AT && st.steward !== ctx.me && (st.steward === null || mine + 1 > st.sequestered[st.steward]);
  if (point || steward) return true;
  if (foundryHope(ctx) && ctx.hand.oil <= 2) return false;
  return st.track >= 3 || ctx.hand.oil >= 3;
}
var OIL_WORTH = 0.35;
function oilCard(ctx) {
  const s = ctx.s;
  const legal5 = legalOil(s, ctx.me);
  const hope = foundryHope(ctx) ? 1.15 : 1;
  if (legal5.some((a) => a.type === "oil/monopoly")) {
    const taken = Math.min(oilRoom2(s, ctx.me), ctx.opponents.reduce((n, o) => n + s.players[o].hand.oil, 0));
    const score = OIL_WORTH * hope * taken;
    const plain3 = bestMonopoly(ctx);
    if (taken >= 2 && score >= 0.7 && (!plain3 || plain3.taken < ctx.prof.monopolyMin || score > plain3.score)) return { type: "oil/monopoly" };
  }
  const base = ctx.scoreHand(ctx.hand);
  const plain2 = bestInvention(ctx);
  let best = null;
  for (const a of legal5) {
    if (a.type !== "oil/invention") continue;
    const h = { ...ctx.hand };
    let oil2 = 0;
    for (const c of a.cards) {
      if (c === "oil") oil2++;
      else h[c]++;
    }
    const gain = ctx.scoreHand(h) - base + OIL_WORTH * hope * oil2;
    if (!best || gain > best.gain) best = { action: a, gain };
  }
  if (best && best.gain >= 0.5 && (!plain2 || best.gain > plain2.gain)) return best.action;
  return null;
}
var oilBot = {
  main(ctx) {
    const s = ctx.s;
    if (s.phase !== "main" || s.currentPlayer !== ctx.me) return null;
    if (canBuildFoundry(s, ctx.me) && disasterAcceptable(ctx, FOUNDRY_TRACK)) {
      let best = -1;
      let bestValue = -Infinity;
      for (const v of foundrySites(s, ctx.me)) {
        let value = 0;
        for (const h of s.board.vertices[v].hexes) value += hexPips(s, s.board.hexes[h]);
        if (value > bestValue) {
          bestValue = value;
          best = v;
        }
      }
      if (best >= 0) return { type: "oil/foundry", vertex: best };
    }
    const burn = burnAction(ctx);
    if (burn) return burn;
    if (wantsToSequester(ctx)) return { type: "oil/sequester" };
    return oilCard(ctx);
  }
};

// third_party/hexplorers/engine/modules/oil/disaster.ts
function disasterStep(ctx) {
  const s = ctx.s;
  const st = oilOf(s);
  if (st.track < TRACK_MAX) return;
  const dice = [ctx.rng.die(), ctx.rng.die()];
  const total = dice[0] + dice[1];
  ctx.emit({ type: "oil/disaster", player: s.currentPlayer, dice, total });
  st.track = 0;
  if (total === 7) flood(ctx);
  else pollute(ctx, total);
}
var islandOf2 = (s, vertex) => {
  const h = s.board.vertices[vertex].hexes.find((x) => isLand(s.board.hexes[x].terrain));
  return h === void 0 ? -1 : s.board.hexes[h].island;
};
function islandsBearing(s, n) {
  return s.board.islands.filter((isl) => isl.hexes.some((h) => isLand(s.board.hexes[h].terrain) && numbersOf(s, s.board.hexes[h]).includes(n))).map((isl) => isl.id);
}
function flood(ctx) {
  const s = ctx.s;
  let island = null;
  let number = null;
  if (floodsOneIsland(s)) {
    do
      number = ctx.rng.die() + ctx.rng.die();
    while (number === 7);
    const candidates = islandsBearing(s, number);
    if (candidates.length === 0) {
      ctx.emit({ type: "oil/flood", island: null, number, washed: [], dropped: [], lying: [], walls: [], owners: {} });
      return;
    }
    island = candidates.length === 1 ? candidates[0] : candidates[ctx.rng.int(candidates.length)];
  }
  const hit = [];
  s.buildings.forEach((b, v) => {
    if (b && isCoastal(s, v) && (island === null || islandOf2(s, v) === island)) hit.push(v);
  });
  const washed = [];
  const dropped = [];
  const lying = [];
  const walls = [];
  const owners = {};
  for (const v of hit) owners[v] = s.buildings[v].owner;
  for (const v of hit) {
    const b = s.buildings[v];
    if (b.kind !== "settlement") continue;
    const owner = s.players[b.owner];
    if (b.lying) owner.citiesLeft++;
    else owner.settlementsLeft++;
    s.buildings[v] = null;
    washed.push(v);
  }
  for (const v of hit) {
    const b = s.buildings[v];
    if (!b || b.kind !== "city" || b.foundry || b.seat) continue;
    if (b.wall) {
      delete b.wall;
      walls.push(v);
      continue;
    }
    const owner = s.players[b.owner];
    b.kind = "settlement";
    if (owner.settlementsLeft > 0) {
      owner.settlementsLeft--;
      owner.citiesLeft++;
    } else {
      b.lying = true;
      lying.push(v);
    }
    dropped.push(v);
  }
  const hurt = /* @__PURE__ */ new Set([...washed, ...dropped, ...walls]);
  ctx.emit({ type: "oil/flood", island, number, washed, dropped, lying, walls, owners: Object.fromEntries(Object.entries(owners).filter(([v]) => hurt.has(Number(v)))) });
  if (washed.length > 0) updateLongestRoad(ctx);
}
function pollute(ctx, total) {
  const s = ctx.s;
  const st = oilOf(s);
  const candidates = s.board.hexes.filter((h) => numbersOf(s, h).includes(total));
  if (candidates.length === 0) {
    ctx.emit({ type: "oil/spared", number: total });
    return;
  }
  const hex = candidates.length === 1 ? candidates[0] : candidates[ctx.rng.int(candidates.length)];
  if (hex.well) {
    const fromSupply = Math.min(WELL_LOSS, s.bank.oil);
    s.bank.oil -= fromSupply;
    let left = WELL_LOSS - fromSupply;
    const fromHands = {};
    const n = s.players.length;
    let moved2 = true;
    while (left > 0 && moved2) {
      moved2 = false;
      for (let i = 0; i < n && left > 0; i++) {
        const p = (s.currentPlayer + i) % n;
        if (s.players[p].hand.oil === 0) continue;
        s.players[p].hand.oil--;
        fromHands[p] = (fromHands[p] ?? 0) + 1;
        left--;
        moved2 = true;
      }
    }
    st.destroyed += WELL_LOSS - left;
    ctx.emit({ type: "oil/wellPolluted", hex: hex.id, fromSupply, fromHands });
    return;
  }
  st.lost.push({ hex: hex.id, number: total });
  ctx.emit({ type: "oil/polluted", hex: hex.id, number: total, lost: st.lost.length });
  if (st.lost.length >= pollutionLimit(s)) {
    ctx.emit({ type: "oil/islandLost", steward: st.steward });
    loseGame(ctx, "The island is lost to pollution.");
  }
}
function destroyedHex(s, hex) {
  const lost = s.ext.oil?.lost;
  if (!lost || !lost.some((l) => l.hex === hex)) return false;
  return numbersOf(s, s.board.hexes[hex]).length === 0;
}
function survivingNumbers(s, hexId, numbers) {
  const lost = s.ext.oil?.lost;
  if (!lost || lost.length === 0) return numbers;
  let out = numbers;
  for (const l of lost) {
    if (l.hex !== hexId) continue;
    const i = out.indexOf(l.number);
    if (i >= 0) out = [...out.slice(0, i), ...out.slice(i + 1)];
  }
  return out;
}

// third_party/hexplorers/engine/modules/oil/map.ts
var DESERT_WELL_NUMBERS = [5, 9];
var isRed3 = (h) => h.numbers.some((n) => n === 6 || n === 8);
function redPairs(hexes) {
  let n = 0;
  for (let i = 0; i < hexes.length; i++) {
    if (!isRed3(hexes[i])) continue;
    for (let j = i + 1; j < hexes.length; j++) if (isRed3(hexes[j]) && touching(hexes[i], hexes[j])) n++;
  }
  return n;
}
var pick = (xs, rng) => xs.length === 1 ? xs[0] : xs[rng.int(xs.length)];
function spotsFor(home, terrain, likeliestFirst, sameSide) {
  const group = home.filter((h) => h.terrain === terrain && !h.well);
  if (group.length === 0) return [];
  const ranked = [...group].sort((a, b) => likeliestFirst ? pipsOf2(b) - pipsOf2(a) : pipsOf2(a) - pipsOf2(b));
  const want = pipsOf2(ranked[Math.min(1, ranked.length - 1)]);
  const holders = group.filter((h) => pipsOf2(h) === want);
  const out = [];
  for (const tile of group) {
    if (pipsOf2(tile) === want) out.push({ tile, swap: null });
    else for (const h of holders) if (sameSide(tile, h)) out.push({ tile, swap: h });
  }
  return out;
}
var swapNumbers = (a, b) => [a.numbers, b.numbers] = [b.numbers, a.numbers];
function compare(a, b) {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}
function spareWell(spec, home, rng) {
  const taken = featureHexes(spec);
  const free = home.filter((h) => !taken.has(h) && h.numbers.length > 0);
  const plain2 = free.filter((h) => h.terrain === "hills" || h.terrain === "fields" || h.terrain === "mountains");
  const pool = plain2.length > 0 ? plain2 : free;
  if (pool.length === 0) return void 0;
  const wells = home.filter((h) => h.well);
  const rank = (h) => (wells.some((w) => touching(w, h)) ? 2 : 0) + (h.numbers.some((n) => DESERT_WELL_NUMBERS.includes(n)) ? 0 : 1);
  const best = Math.min(...pool.map(rank));
  const well = pick(pool.filter((h) => rank(h) === best), rng);
  well.well = true;
  return well;
}
function numberedWell(spec, home, rng) {
  const firstSwamp = spec.rivers?.[0]?.path.at(-1);
  const swamp = home.find((h) => firstSwamp && h.q === firstSwamp[0] && h.r === firstSwamp[1] && h.terrain === "swamp") ?? home.find((h) => h.terrain === "swamp");
  const site = home.find((h) => h.terrain === "desert") ?? swamp;
  if (site) {
    const beside = spec.hexes.filter((h) => touching(h, site));
    const coast = spec.castle ? home.filter(coastOf(spec, home)) : [];
    const fresh = DESERT_WELL_NUMBERS.filter((n) => !beside.some((h) => h.numbers.includes(n)));
    const freshest = fresh.filter((n) => !coast.some((h) => h.numbers.includes(n)));
    site.numbers = [pick(freshest.length > 0 ? freshest : fresh.length > 0 ? fresh : DESERT_WELL_NUMBERS, rng)];
    site.well = true;
    return site;
  }
  return spareWell(spec, home, rng);
}
function placeWells(spec, rng, calm = false) {
  const home = homeLand(spec);
  const coastal2 = spec.castle ? coastOf(spec, home) : null;
  const sameSide = (a, b) => !coastal2 || coastal2(a) === coastal2(b);
  const first = numberedWell(spec, home, rng);
  const pastures = spotsFor(home, "pasture", true, sameSide);
  const forests = spotsFor(home, "forest", false, sameSide);
  if (pastures.length === 0) pastures.push(null);
  if (forests.length === 0) forests.push(null);
  let best = [];
  let bestKey = [];
  const hexes = spec.hexes;
  const reds = redPairs(hexes);
  const keepCalm = calm || reds === 0 && (!!spec.castle || hexes.some((h) => h.terrain === "sea" && h.numbers.length > 0));
  for (const p2 of pastures) {
    for (const f2 of forests) {
      const wells = [first, p2?.tile, f2?.tile].filter((h) => !!h);
      let touching2 = 0;
      for (let i = 0; i < wells.length; i++) for (let j = i + 1; j < wells.length; j++) if (touching(wells[i], wells[j])) touching2++;
      const swaps = (p2?.swap ? 1 : 0) + (f2?.swap ? 1 : 0);
      if (p2?.swap) swapNumbers(p2.tile, p2.swap);
      if (f2?.swap) swapNumbers(f2.tile, f2.swap);
      const redder = redPairs(hexes) > reds ? 1 : 0;
      if (f2?.swap) swapNumbers(f2.tile, f2.swap);
      if (p2?.swap) swapNumbers(p2.tile, p2.swap);
      const key6 = keepCalm ? [redder, touching2, swaps] : [touching2, swaps, redder];
      const cmp = bestKey.length === 0 ? -1 : compare(key6, bestKey);
      if (cmp < 0) {
        best = [{ p: p2, f: f2 }];
        bestKey = key6;
      } else if (cmp === 0) best.push({ p: p2, f: f2 });
    }
  }
  const { p, f } = pick(best, rng);
  for (const spot of [p, f]) {
    if (!spot) continue;
    if (spot.swap) swapNumbers(spot.tile, spot.swap);
    spot.tile.well = true;
  }
  for (const spot of [p, f]) if (!spot) spareWell(spec, home, rng);
}

// third_party/hexplorers/engine/modules/oil/production.ts
var oilYield = (b) => b.kind === "city" ? b.foundry ? 3 : 2 : 1;
function foundryYields(_s, _hex, vertex, b, grants) {
  if (!b.foundry || b.kind !== "city") return grants;
  return grants.map((g) => g.vertex === vertex && RESOURCES.includes(g.resource) ? { ...g, amount: g.amount + 1 } : g);
}
function oilOwed(s, total) {
  const mods = modulesOf(s);
  const owed2 = [];
  for (const hex of s.board.hexes) {
    if (!hex.well || !numbersOf(s, hex).includes(total)) continue;
    if (hex.id === s.robberHex || mods.some((m) => m.hooks?.hexBlocked?.(s, hex))) continue;
    for (const v of hex.vertices) {
      const b = s.buildings[v];
      if (!b) continue;
      let gs = [{ player: b.owner, hex: hex.id, vertex: v, resource: "oil", amount: oilYield(b) }];
      for (const m of mods) if (m.hooks?.yields) gs = m.hooks.yields(s, hex, v, b, gs);
      owed2.push(...gs.filter((g) => g.resource === "oil" && g.amount > 0));
    }
  }
  return owed2;
}
function produceOil(ctx, total) {
  const s = ctx.s;
  const owed2 = oilOwed(s, total);
  if (owed2.length === 0) return [];
  const n = s.players.length;
  const left = new Array(n).fill(0);
  for (const g of owed2) left[g.player] += g.amount;
  const got = new Array(n).fill(0);
  let moved2 = true;
  while (moved2 && s.bank.oil > 0) {
    moved2 = false;
    for (let i = 0; i < n && s.bank.oil > 0; i++) {
      const p = (s.currentPlayer + i) % n;
      if (left[p] === 0 || oilRoom2(s, p) === 0) continue;
      s.bank.oil--;
      s.players[p].hand.oil++;
      left[p]--;
      got[p]++;
      moved2 = true;
    }
  }
  const short = left.some((k, p) => k > 0 && oilRoom2(s, p) > 0);
  const grants = [];
  for (const g of owed2) {
    const amount = Math.min(g.amount, got[g.player]);
    if (amount <= 0) continue;
    got[g.player] -= amount;
    grants.push({ ...g, amount });
  }
  ctx.emit({ type: "oil/produced", total, grants, short });
  return [...new Set(grants.map((g) => g.player))];
}
function startingOil(ctx, player, vertex) {
  const s = ctx.s;
  const wells = s.board.vertices[vertex].hexes.filter((h) => s.board.hexes[h].well).length;
  const amount = Math.min(wells, s.bank.oil, oilRoom2(s, player));
  if (amount <= 0) return;
  s.bank.oil -= amount;
  s.players[player].hand.oil += amount;
  ctx.emit({ type: "oil/startingOil", player, vertex, amount });
}

// third_party/hexplorers/engine/modules/oil/index.ts
var oil = {
  id: "oil",
  rulesVersion: 1,
  endOfTurnVictory: true,
  init(s) {
    s.bank.oil = OIL_SUPPLY;
    s.robberHex = null;
    setCorsair(s, null);
    s.ext.oil = {
      track: 0,
      sequestered: s.players.map(() => 0),
      steward: null,
      destroyed: 0,
      lost: [],
      usedThisTurn: false,
      sequesteredThisTurn: false,
      sevenSeen: false
    };
  },
  handle: handleOil,
  legal: legalOil,
  hooks: {
    shapeMap(spec, options, rng) {
      partReds(spec);
      placeWells(spec, rng, options.map !== "classic");
    },
    startingGrants: startingOil,
    turnStarted(ctx) {
      const st = oilOf(ctx.s);
      st.usedThisTurn = false;
      st.sequesteredThisTurn = false;
    },
    afterRoll(ctx, total) {
      if (total === 7) ctx.s.ext.oil.sevenSeen = true;
    },
    blockerHeld: (s) => !s.ext.oil?.sevenSeen && !s.players.some((p) => p.playedKnights > 0),
    numbersOf: (s, hex, numbers) => survivingNumbers(s, hex.id, numbers),
    // The robber may not be moved onto a hex pollution has destroyed. (With nowhere left for it,
    // a 7 or a Knight leaves it where it is, as the engine does whenever no hex is legal.)
    robberHexes: (s, hexes) => hexes.filter((h) => !destroyedHex(s, h)),
    yields: foundryYields,
    afterProduction: (ctx, total) => produceOil(ctx, total),
    // (Within the four a player may hold, as produceOil hands it out.)
    afterYields(s, player, total) {
      const owed2 = oilOwed(s, total).reduce((n, g) => n + (g.player === player ? g.amount : 0), 0);
      const oil2 = Math.min(owed2, oilRoom2(s, player));
      return oil2 > 0 ? { cards: { oil: oil2 } } : void 0;
    },
    handAllowed: (_s, _player, hand) => hand.oil <= OIL_LIMIT,
    // A foundry adds a point to its city, unless conquest has taken the city's worth.
    buildingWorth(s, vertex, worth2) {
      const b = s.buildings[vertex];
      return b?.foundry && b.kind === "city" && !buildingConquered(s, vertex) ? worth2 + 1 : worth2;
    },
    victoryPoints: oilPoints,
    endOfTurn: [{ rank: 40, run: disasterStep }]
  },
  bot: oilBot,
  invariants(s) {
    const out = [];
    const st = s.ext.oil;
    if (!st) return ["no oil state"];
    const sequestered = st.sequestered.reduce((a, b) => a + b, 0);
    const held = s.bank.oil + s.players.reduce((n, p) => n + p.hand.oil, 0);
    if (held + sequestered + st.destroyed !== OIL_SUPPLY) out.push(`oil not conserved: ${held} held, ${sequestered} sequestered, ${st.destroyed} destroyed`);
    for (const p of s.players) if (p.hand.oil > OIL_LIMIT) out.push(`player ${p.id} holds ${p.hand.oil} oil`);
    if (st.track < 0 || st.track > TRACK_MAX) out.push(`disaster track at ${st.track}`);
    if (foundriesBuilt(s) > FOUNDRIES) out.push(`${foundriesBuilt(s)} foundries`);
    s.buildings.forEach((b, v) => {
      if (!b?.foundry) return;
      if (b.kind !== "city") out.push(`foundry at ${v} on a ${b.kind}`);
      if (b.seat && !s.options.knobs.stackUpgrades) out.push(`foundry and seat together at ${v}`);
    });
    if (st.lost.length > pollutionLimit(s) || st.lost.length === pollutionLimit(s) && s.phase !== "gameOver") out.push(`${st.lost.length} numbers lost`);
    const best = Math.max(...st.sequestered);
    if (st.steward === null ? best >= STEWARD_AT : st.sequestered[st.steward] < STEWARD_AT || st.sequestered[st.steward] < best) out.push(`Steward with ${st.steward} (sequestered ${st.sequestered.join("/")})`);
    if (st.sequestered.some((k) => k < 0 || !Number.isInteger(k))) out.push("bad sequestered count");
    return out;
  }
};

// third_party/hexplorers/engine/modules/almanac/happenings.ts
function fromCurrent(s) {
  const n = s.players.length;
  return Array.from({ length: n }, (_, i) => (s.currentPlayer + i) % n);
}
var leftOf = (s, p) => (p + 1) % s.players.length;
var giftKinds = (s) => stealableKinds(s);
var canGive = (s, p) => giftKinds(s).some((k) => s.players[p].hand[k] > 0);
function crackable(s, p) {
  const out = [];
  s.routes.forEach((r, e) => {
    if (r && r.owner === p && r.kind === "road" && !r.cracked) out.push(e);
  });
  return out;
}
var REPAIR_COST = cards({ brick: 1, wood: 1 });
function crackedRoads(s, p) {
  const out = [];
  s.routes.forEach((r, e) => {
    if (r && r.owner === p && r.cracked) out.push(e);
  });
  return out;
}
var hasCracked = (s, p) => (
  // (Every route piece's legality asks this, so a bot's look at the board remembers it.)
  memo(s, Query.Cracked, p, () => s.routes.some((r) => !!r && r.owner === p && !!r.cracked))
);
var bankResources2 = (s) => RESOURCES.filter((r) => s.bank[r] > 0);
var wardenArmies = (s) => s.options.modules.includes("garrisons") || s.options.modules.includes("invasion");
function armyOf(s, p) {
  if (!wardenArmies(s)) return s.players[p].playedKnights;
  const garrisons2 = s.options.modules.includes("garrisons");
  let n = 0;
  for (const w of s.wardens) {
    if (w.owner !== p || w.vertex === null && w.edge === null) continue;
    if (garrisons2) n += w.mustered ? w.rank : 0;
    else n++;
  }
  return n;
}
function strongest(s) {
  const armies = s.players.map((p) => armyOf(s, p.id));
  const best = Math.max(...armies);
  return best > 0 ? fromCurrent(s).filter((p) => armies[p] === best) : [];
}
function armyLeader(s) {
  if (!wardenArmies(s) && s.largestArmyHolder !== null) return s.largestArmyHolder;
  const top = strongest(s);
  return top.length === 1 ? top[0] : null;
}
function harbourBuildings(s, p) {
  let n = 0;
  s.buildings.forEach((b, v) => {
    if (b && b.owner === p && s.board.vertices[v].port && !buildingConquered(s, v)) n++;
  });
  return n;
}
function harbourLeaders(s) {
  const counts = s.players.map((p) => harbourBuildings(s, p.id));
  const best = Math.max(...counts);
  return best > 0 ? fromCurrent(s).filter((p) => counts[p] === best) : [];
}
var victimsOf = (s, thief) => s.players.filter((p) => p.id !== thief && robbable(s, thief, p.id)).map((p) => p.id);
function owe2(ctx, kind, players, data) {
  ctx.s.pending.push({ kind, players, data });
}
function nothing(ctx, happening) {
  ctx.emit({ type: "almanac/nothing", happening });
}
function grant(ctx, happening, players) {
  if (players.length === 0 || bankResources2(ctx.s).length === 0) return nothing(ctx, happening);
  owe2(ctx, "almanac/take", players, { happening });
}
function rob2(ctx, happening, thief) {
  if (thief === null) return nothing(ctx, happening);
  const victims = victimsOf(ctx.s, thief);
  if (victims.length === 0) return nothing(ctx, happening);
  if (victims.length === 1 && !canTakeOil(ctx.s, thief, victims[0])) return doSteal(ctx, thief, victims[0], false, "almanac");
  owe2(ctx, "almanac/rob", [thief], { happening, victims });
}
function crack(ctx, player, edge) {
  ctx.s.routes[edge].cracked = true;
  ctx.emit({ type: "almanac/cracked", player, edge });
}
function quake(ctx) {
  const s = ctx.s;
  const asked = [];
  let forced = 0;
  for (const p of fromCurrent(s)) {
    const roads = crackable(s, p);
    if (roads.length === 1) {
      crack(ctx, p, roads[0]);
      forced++;
    } else if (roads.length > 1) asked.push(p);
  }
  if (asked.length > 0) owe2(ctx, "almanac/quake", asked, { happening: "quake" });
  else if (forced === 0) nothing(ctx, "quake");
}
function gifts(ctx) {
  const givers = fromCurrent(ctx.s).filter((p) => canGive(ctx.s, p));
  if (givers.length === 0) return nothing(ctx, "gifts");
  owe2(ctx, "almanac/gift", givers, { happening: "gifts" });
}
function helpingHand(ctx) {
  const s = ctx.s;
  const pts = s.players.map((p) => publicVictoryPoints(s, p.id));
  const best = Math.max(...pts);
  const recipients = fromCurrent(s).filter((p) => pts[p] < best);
  const givers = fromCurrent(s).filter((p) => pts[p] === best && canGive(s, p));
  if (recipients.length === 0 || givers.length === 0) return nothing(ctx, "helpingHand");
  owe2(ctx, "almanac/gift", givers, { happening: "helpingHand", recipients });
}
function robberFlees(ctx) {
  const s = ctx.s;
  if (s.options.modules.includes("invasion")) {
    const from2 = corsairHex(s);
    if (from2 === null) return nothing(ctx, "robberFlees");
    setCorsair(s, null);
    ctx.emit({ type: "almanac/corsairFled", from: from2 });
    return;
  }
  const from = s.robberHex;
  if (from === null) return nothing(ctx, "robberFlees");
  const to = refugeHex(s);
  if (to === from) return nothing(ctx, "robberFlees");
  s.robberHex = to;
  ctx.emit({ type: "almanac/robberFled", from, to });
}
function resolveHappening(ctx, happening) {
  const s = ctx.s;
  switch (happening) {
    case "fairDay":
    // (The thieves are the card's 7, which the base game resolves.)
    case "thieves":
    // (A sickness acts on production itself: see the yields hook.)
    case "sickness":
      return;
    case "calmSeas":
      return grant(ctx, happening, harbourLeaders(s));
    case "harvest":
      return grant(ctx, happening, fromCurrent(s));
    case "tournament":
      return grant(ctx, happening, strongest(s));
    case "quarrel":
      return rob2(ctx, happening, armyLeader(s));
    case "windfall":
      return rob2(ctx, happening, s.longestRoadHolder);
    case "quake":
      return quake(ctx);
    case "gifts":
      return gifts(ctx);
    case "helpingHand":
      return helpingHand(ctx);
    case "robberFlees":
      return robberFlees(ctx);
  }
}
function topDecision(s) {
  const top = s.pending[s.pending.length - 1];
  return top && top.kind.startsWith("almanac/") ? top : null;
}
function canAnswer(s, d, p) {
  switch (d.kind) {
    case "almanac/quake":
      return crackable(s, p).length > 0;
    case "almanac/take":
      return bankResources2(s).length > 0;
    case "almanac/gift":
      return canGive(s, p);
    case "almanac/rob":
      return (d.data.victims ?? []).some((v) => robbable(s, p, v));
  }
}
function answered(s, p) {
  const d = topDecision(s);
  if (!d) return;
  d.players = d.players.filter((q) => q !== p && canAnswer(s, d, q));
  if (d.players.length === 0) s.pending.pop();
}

// third_party/hexplorers/engine/modules/almanac/bot.ts
function scoreWith(ctx, kind, k) {
  const hand = { ...ctx.hand };
  hand[kind] += k;
  return ctx.scoreHand(hand);
}
function crackHarm(ctx, edge) {
  const s = ctx.s;
  const ed = s.board.edges[edge];
  let harm = 0;
  for (const v of [ed.a, ed.b]) if (satisfiesDistanceRule(s, v)) harm += 1 + ctx.spotValue(v);
  return harm;
}
function chooseCrack(ctx) {
  let best = null;
  for (const edge of crackable(ctx.s, ctx.me)) {
    const harm = crackHarm(ctx, edge);
    if (!best || harm < best.harm) best = { edge, harm };
  }
  return best && { type: "almanac/crack", edge: best.edge };
}
function chooseTake(ctx) {
  let best = null;
  for (const resource of bankResources2(ctx.s)) {
    const score = scoreWith(ctx, resource, 1) + 0.01 * ctx.resVal[resource];
    if (!best || score > best.score) best = { resource, score };
  }
  return best && { type: "almanac/take", resource: best.resource };
}
function chooseGiftCard(ctx) {
  const base = ctx.scoreHand(ctx.hand);
  let best = null;
  for (const card of giftKinds(ctx.s)) {
    if (ctx.hand[card] <= 0) continue;
    const loss = RESOURCES.includes(card) ? base - scoreWith(ctx, card, -1) : 0.35 - 0.05 * Math.min(4, ctx.hand[card]);
    if (!best || loss < best.loss) best = { card, loss };
  }
  return best?.card ?? null;
}
function chooseGift(ctx, d) {
  const card = chooseGiftCard(ctx);
  if (!card) return null;
  if (d.happening === "gifts") return { type: "almanac/give", card, to: leftOf(ctx.s, ctx.me) };
  let to = null;
  for (const o of d.recipients ?? []) if (to === null || ctx.threat(o) < ctx.threat(to)) to = o;
  return to === null ? null : { type: "almanac/give", card, to };
}
function chooseVictim2(ctx, d) {
  const s = ctx.s;
  const leader = ctx.leader();
  let best = null;
  for (const o of d.victims ?? []) {
    if (!robbable(s, ctx.me, o)) continue;
    const score = 2 * ctx.publicVp[o] + 0.4 * Math.min(totalCards(s.players[o].hand), 10) + (o === leader ? 1 : 0);
    if (!best || score > best.score) best = { victim: o, score };
  }
  return best && (nameOil(ctx, best.victim) ? { type: "almanac/rob", victim: best.victim, oil: true } : { type: "almanac/rob", victim: best.victim });
}
function repair(ctx) {
  const s = ctx.s;
  const cracked = crackedRoads(s, ctx.me);
  if (cracked.length === 0 || !hasResources(ctx.hand, REPAIR_COST)) return null;
  if (ctx.player.settlementsLeft > 0 && canAfford(s, ctx.me, "settlement") && legalSettlements(s, ctx.me).length > 0) return null;
  const open2 = (e) => [s.board.edges[e].a, s.board.edges[e].b].some((v) => satisfiesDistanceRule(s, v));
  if (ctx.player.roadsLeft <= 0 && !cracked.some(open2)) return null;
  let best = cracked[0];
  let worth2 = -1;
  for (const e of cracked) {
    const w = crackHarm(ctx, e);
    if (w > worth2) {
      worth2 = w;
      best = e;
    }
  }
  return { type: "almanac/repair", edge: best };
}
var almanacBot = {
  pending(ctx, p) {
    const d = p.data;
    switch (p.kind) {
      case "almanac/quake":
        return chooseCrack(ctx);
      case "almanac/take":
        return chooseTake(ctx);
      case "almanac/gift":
        return chooseGift(ctx, d);
      case "almanac/rob":
        return chooseVictim2(ctx, d);
    }
    return null;
  },
  main: repair
};

// third_party/hexplorers/engine/modules/almanac/deck.ts
var NEW_YEAR = 36;
var UNDER_NEW_YEAR = 5;
var cardDice = (card) => [1 + Math.floor(card / 6), 1 + card % 6];
var LOW_HALF = {
  2: ["fairDay"],
  3: ["fairDay", "harvest"],
  4: ["fairDay", "calmSeas", "tournament"],
  5: ["fairDay", "helpingHand", "quarrel", "windfall"],
  6: ["fairDay", "sickness", "quake", "gifts", "robberFlees"]
};
var HAPPENINGS = Array.from({ length: 36 }, (_, card) => {
  const [a, b] = cardDice(card);
  const total = a + b;
  if (total === 7) return "thieves";
  return total < 7 ? LOW_HALF[total][a - 1] : LOW_HALF[14 - total][7 - a - 1];
});
function buildDeck(shuffle) {
  const cards2 = shuffle(Array.from({ length: 36 }, (_, i) => i));
  return [...cards2.slice(0, UNDER_NEW_YEAR), NEW_YEAR, ...cards2.slice(UNDER_NEW_YEAR)];
}
function drawCard(ctx) {
  const st = ctx.s.ext.almanac;
  for (; ; ) {
    const card = st.deck.pop();
    if (card !== NEW_YEAR) return card;
    st.deck = buildDeck((cards2) => ctx.rng.shuffle(cards2));
    ctx.emit({ type: "almanac/newYear" });
  }
}

// third_party/hexplorers/engine/modules/almanac/index.ts
function recipientsFor(s, player) {
  const d = topDecision(s);
  return d.data.happening === "gifts" ? [leftOf(s, player)] : d.data.recipients ?? [];
}
function handle4(ctx, player, action) {
  const s = ctx.s;
  const a = action;
  const me = s.players[player];
  if (a.type === "almanac/repair") {
    assert(s.pending.length === 0, "Another decision has to be made first.");
    assert(s.phase === "main" && s.currentPlayer === player, "You can mend a road only on your own turn.");
    assert(validIndex(a.edge, s.board.edges.length), "Invalid edge.");
    const r = s.routes[a.edge];
    assert(r && r.owner === player && r.cracked, "That is not a cracked road of yours.");
    assert(hasResources(me.hand, REPAIR_COST), "Mending a road costs 1 brick and 1 wood.");
    moveCards(ctx, player, null, REPAIR_COST, "repair");
    delete r.cracked;
    ctx.emit({ type: "almanac/repaired", player, edge: a.edge });
    return;
  }
  const d = topDecision(s);
  assert(d && d.players.includes(player), "There is nothing for you to decide.");
  switch (a.type) {
    case "almanac/crack": {
      assert(d.kind === "almanac/quake", "That does not answer this.");
      assert(crackable(s, player).includes(a.edge), "Choose one of your roads that is not already cracked.");
      crack(ctx, player, a.edge);
      break;
    }
    case "almanac/take": {
      assert(d.kind === "almanac/take", "That does not answer this.");
      assert(RESOURCES.includes(a.resource), "Choose a resource.");
      assert(s.bank[a.resource] > 0, `The supply has no ${a.resource} left.`);
      moveCards(ctx, null, player, cards({ [a.resource]: 1 }), d.data.happening);
      ctx.emit({ type: "almanac/took", player, resource: a.resource, happening: d.data.happening });
      break;
    }
    case "almanac/give": {
      assert(d.kind === "almanac/gift", "That does not answer this.");
      assert(giftKinds(s).includes(a.card), "You may give a resource or a commodity.");
      assert(me.hand[a.card] > 0, `You have no ${a.card}.`);
      assert(recipientsFor(s, player).includes(a.to), d.data.happening === "gifts" ? "Gifts go to the player on your left." : "Give to a player with fewer points.");
      moveCards(ctx, player, a.to, cards({ [a.card]: 1 }), d.data.happening);
      ctx.emit({ type: "almanac/gave", from: player, to: a.to, card: a.card, happening: d.data.happening });
      break;
    }
    case "almanac/rob": {
      assert(d.kind === "almanac/rob", "That does not answer this.");
      assert((d.data.victims ?? []).includes(a.victim) && robbable(s, player, a.victim), "You cannot rob that player.");
      assert(a.oil ? canTakeOil(s, player, a.victim) : stealableCount(s, a.victim) > 0, a.oil ? "You have no room for their oil." : "They have no card to take.");
      doSteal(ctx, player, a.victim, !!a.oil, "almanac");
      break;
    }
    default:
      fail("That is not part of this game.");
  }
  answered(s, player);
}
function legal4(s, player) {
  const d = topDecision(s);
  if (!d) {
    if (s.pending.length > 0 || s.phase !== "main" || s.currentPlayer !== player) return [];
    if (!hasResources(s.players[player].hand, REPAIR_COST)) return [];
    return crackedRoads(s, player).map((edge) => ({ type: "almanac/repair", edge }));
  }
  if (!d.players.includes(player) || !canAnswer(s, d, player)) return [];
  const hand = s.players[player].hand;
  switch (d.kind) {
    case "almanac/quake":
      return crackable(s, player).map((edge) => ({ type: "almanac/crack", edge }));
    case "almanac/take":
      return bankResources2(s).map((resource) => ({ type: "almanac/take", resource }));
    case "almanac/gift": {
      const out = [];
      for (const card of giftKinds(s)) if (hand[card] > 0) for (const to of recipientsFor(s, player)) out.push({ type: "almanac/give", card, to });
      return out;
    }
    case "almanac/rob":
      return (d.data.victims ?? []).flatMap((v) => theftChoices(s, player, v).map((t) => ({ type: "almanac/rob", ...t })));
  }
}
var almanac = {
  id: "almanac",
  rulesVersion: 1,
  init(s, rng) {
    s.ext.almanac = { deck: buildDeck((c) => rng.shuffle(c)), card: null, happening: null };
  },
  handle: handle4,
  legal: legal4,
  hooks: {
    turnStarted(ctx) {
      const st = ctx.s.ext.almanac;
      st.card = null;
      st.happening = null;
    },
    rollDice(ctx, settled) {
      const st = ctx.s.ext.almanac;
      const card = drawCard(ctx);
      const dice = cardDice(card);
      const total = dice[0] + dice[1];
      st.card = card;
      st.happening = settled && total === 7 ? null : HAPPENINGS[card];
      ctx.emit({ type: "almanac/drawn", player: ctx.s.currentPlayer, card, dice: [dice[0], dice[1]], happening: st.happening, settled: !!settled });
      return settled ?? { dice, total };
    },
    afterRoll(ctx) {
      const h = ctx.s.ext.almanac.happening;
      if (h) resolveHappening(ctx, h);
    },
    yields(s, _hex, _vertex, b, grants) {
      if (s.ext.almanac?.happening !== "sickness" || b.kind !== "city") return grants;
      let resource = false;
      const out = [];
      for (const g of grants) {
        if (RESOURCES.includes(g.resource)) {
          if (!resource) out.push({ ...g, amount: Math.min(1, g.amount) });
          resource = true;
        } else if (g.resource === "oil") out.push({ ...g, amount: Math.min(1, g.amount) });
      }
      return out;
    },
    placeReason: (_s, _player, piece, _at) => piece === "settlement" ? "Mend the cracked road before settling beside it" : "Mend your cracked road before building another route",
    canPlace(s, player, piece, at2) {
      if (piece === "road" || piece === "ship" || piece === "bridge") return !hasCracked(s, player);
      if (piece === "settlement") return !s.board.vertices[at2].edges.some((e) => s.routes[e]?.cracked);
      return true;
    },
    redact(s) {
      const st = s.ext.almanac;
      if (st) st.deck = st.deck.map((c) => c === NEW_YEAR ? NEW_YEAR : -1);
    }
  },
  bot: almanacBot,
  invariants(s) {
    const out = [];
    const st = s.ext.almanac;
    if (!st) return ["no almanac state"];
    const seen = /* @__PURE__ */ new Set();
    for (const c of st.deck) {
      if (!Number.isInteger(c) || c < 0 || c > NEW_YEAR) out.push(`unknown card ${c}`);
      if (seen.has(c)) out.push(`card ${c} twice in the deck`);
      seen.add(c);
    }
    if (st.deck[UNDER_NEW_YEAR] !== NEW_YEAR) out.push("the new year is not on the five cards dealt under it");
    if (st.happening !== null && st.card === null) out.push("a happening without a card");
    s.routes.forEach((r, e) => {
      if (r?.cracked && r.kind !== "road") out.push(`a cracked ${r.kind} on edge ${e}`);
    });
    for (const d of s.pending) {
      if (!d.kind.startsWith("almanac/")) continue;
      if (d.players.length === 0) out.push(`${d.kind} owed by nobody`);
      if (d === topDecision(s)) {
        for (const p of d.players) if (!canAnswer(s, topDecision(s), p)) out.push(`${d.kind}: player ${p} owes it but cannot answer`);
      }
    }
    if (s.productionOwed !== void 0 && s.pending.length === 0 && s.phase !== "gameOver") out.push("production owed with no decision pending");
    return out;
  }
};

// third_party/hexplorers/engine/modules/harbourmaster/points.ts
var HARBOUR_AWARD_POINTS = 2;
var HARBOUR_AWARD_MIN = 3;
var harbourCache = /* @__PURE__ */ new WeakMap();
function harbourVertices(board) {
  let out = harbourCache.get(board);
  if (!out) {
    out = board.vertices.filter((v) => v.port !== null).map((v) => v.id);
    harbourCache.set(board, out);
  }
  return out;
}
function harbourPoints(s, player) {
  let n = 0;
  for (const v of harbourVertices(s.board)) if (s.buildings[v]?.owner === player) n += buildingWorth(s, v);
  return n;
}
function harbourHolder(s) {
  const pts = s.players.map((p) => harbourPoints(s, p.id));
  const best = Math.max(...pts);
  const holder = s.ext.harbourmaster?.holder ?? null;
  if (holder !== null && pts[holder] >= HARBOUR_AWARD_MIN && pts[holder] === best) return holder;
  const top = s.players.filter((p) => pts[p.id] === best);
  return best >= HARBOUR_AWARD_MIN && top.length === 1 ? top[0].id : null;
}

// third_party/hexplorers/engine/modules/harbourmaster/bot.ts
function pointWorth(ctx) {
  const s = ctx.s;
  const mine = harbourPoints(s, ctx.me);
  const others = Math.max(0, ...ctx.opponents.map((o) => harbourPoints(s, o)));
  const after = mine + 1;
  if (s.ext.harbourmaster?.holder === ctx.me) return others >= mine ? 0.6 : others === mine - 1 ? 0.3 : 0.05;
  if (after >= HARBOUR_AWARD_MIN && after > others) return HARBOUR_AWARD_POINTS;
  return 0.12 * Math.min(after, HARBOUR_AWARD_MIN - 1) * (after >= others ? 1 : 0.4);
}
function takesAward(ctx) {
  const s = ctx.s;
  if (s.ext.harbourmaster?.holder === ctx.me) return false;
  const after = harbourPoints(s, ctx.me) + 1;
  return after >= HARBOUR_AWARD_MIN && ctx.opponents.every((o) => harbourPoints(s, o) < after);
}
var harbourmasterBot = {
  spotBonus(ctx, v) {
    return ctx.s.board.vertices[v].port ? pointWorth(ctx) : 0;
  },
  main(ctx) {
    const s = ctx.s;
    if (!takesAward(ctx)) return null;
    let best = null;
    if (canAfford(s, ctx.me, "settlement")) {
      for (const v of legalSettlements(s, ctx.me)) {
        if (!s.board.vertices[v].port) continue;
        const value = 1 + ctx.spotValue(v);
        if (!best || value > best.value) best = { action: { type: "buildSettlement", vertex: v }, value };
      }
    }
    if (canAfford(s, ctx.me, "city")) {
      for (const v of legalCities(s, ctx.me)) {
        if (!s.board.vertices[v].port) continue;
        const value = ctx.cityValue(v) + HARBOUR_AWARD_POINTS;
        if (!best || value > best.value) best = { action: { type: "buildCity", vertex: v }, value };
      }
    }
    return best?.action ?? null;
  }
};

// third_party/hexplorers/engine/modules/harbourmaster/index.ts
function update(ctx) {
  const st = ctx.s.ext.harbourmaster;
  const next = harbourHolder(ctx.s);
  if (next === st.holder) return;
  ctx.emit({ type: "harbourmaster/changed", from: st.holder, to: next, points: next === null ? 0 : harbourPoints(ctx.s, next) });
  st.holder = next;
}
var harbourmaster = {
  id: "harbourmaster",
  rulesVersion: 1,
  init(s) {
    s.ext.harbourmaster = { holder: null };
  },
  hooks: {
    // Awards are recalculated after the builder's rewards, before threats and the victory check (rule 7)...
    afterBuild(ctx, _player, _piece, _at, stage) {
      if (stage === "award") update(ctx);
    },
    // ...and after anything else that could move them (conquest, a flood, a wagon placed).
    awards: update,
    victoryPoints(s, player) {
      return s.ext.harbourmaster?.holder === player ? HARBOUR_AWARD_POINTS : 0;
    }
  },
  bot: harbourmasterBot,
  invariants(s) {
    const st = s.ext.harbourmaster;
    if (!st) return ["no harbourmaster state"];
    const want = harbourHolder(s);
    return want === st.holder ? [] : [`the award is with ${st.holder}, but belongs with ${want}`];
  }
};

// third_party/hexplorers/engine/modules/index.ts
var MODULES = { sea, guilds, garrisons, fleet, invasion, rivers, caravans, fisheries, oil, almanac, harbourmaster };
var NONE = Object.freeze([]);
var listCache = /* @__PURE__ */ new WeakMap();
var lastIds = null;
var lastList = NONE;
function modulesOf(s) {
  const ids = s.options.modules;
  if (ids === lastIds && ids.length === lastList.length) return lastList;
  if (ids.length === 0) return NONE;
  let mods = listCache.get(ids);
  if (!mods || mods.length !== ids.length) {
    mods = Object.freeze(ids.map((id) => MODULES[id]));
    listCache.set(ids, mods);
  }
  lastIds = ids;
  lastList = mods;
  return mods;
}
var hasModule = (s, id) => s.options.modules.includes(id);

// third_party/hexplorers/engine/rules.ts
var kindsCache = /* @__PURE__ */ new WeakMap();
function cardKinds(s) {
  let kinds = kindsCache.get(s.options);
  if (!kinds) {
    kinds = [...RESOURCES];
    if (s.options.modules.includes("guilds")) kinds.push(...COMMODITIES);
    if (s.options.modules.includes("oil")) kinds.push("oil");
    kindsCache.set(s.options, kinds);
  }
  return kinds;
}
function stealableKinds(s) {
  return cardKinds(s).filter((k) => k !== "oil");
}
var totalCards = (rc) => {
  let n = 0;
  for (const k of CARDS) n += rc[k];
  return n;
};
var usesCoins = (s) => s.options.modules.includes("rivers") || s.options.modules.includes("invasion");
var COIN_BUYS_PER_TURN = 2;
var COINS_PER_RESOURCE = 2;
function stealableCount(s, player) {
  const hand = s.players[player].hand;
  let n = 0;
  for (const k of stealableKinds(s)) n += hand[k];
  return n;
}
function hasResources(have, need) {
  return CARDS.every((r) => have[r] >= need[r]);
}
var isOpenOffer = (t) => CARDS.every((r) => t.get[r] === 0);
function canAfford(state2, player, kind) {
  return hasResources(state2.players[player].hand, COSTS[kind]);
}
function numbersOf(s, hex) {
  let nums = hex.numbers;
  for (const m of modulesOf(s)) if (m.hooks?.numbersOf) nums = m.hooks.numbersOf(s, hex, nums);
  return nums;
}
var pipsOf = (n) => n ? PIPS[n] ?? 0 : 0;
function hexPips(s, hex) {
  let p = 0;
  for (const n of numbersOf(s, hex)) p += pipsOf(n);
  return p;
}
var bridgeCache = /* @__PURE__ */ new WeakMap();
var NO_SITES = /* @__PURE__ */ new Set();
function bridgeSites(s) {
  if (!s.options.modules.includes("rivers")) return NO_SITES;
  let set = bridgeCache.get(s.board);
  if (!set) {
    set = new Set((s.board.features.rivers ?? []).flatMap((r) => r.bridgeSites));
    bridgeCache.set(s.board, set);
  }
  return set;
}
function placeAllowed(s, player, piece, at2) {
  for (const m of modulesOf(s)) if (m.hooks?.canPlace && !m.hooks.canPlace(s, player, piece, at2)) return false;
  return true;
}
function moveAllowed(s, player, piece, from, to) {
  for (const m of modulesOf(s)) if (m.hooks?.canMove && !m.hooks.canMove(s, player, piece, from, to)) return false;
  return true;
}
function satisfiesDistanceRule(state2, vertex) {
  if (state2.buildings[vertex] || !state2.board.vertices[vertex].land) return false;
  return state2.board.vertices[vertex].neighbors.every((n) => !state2.buildings[n]);
}
function legalSetupSettlements(state2) {
  return state2.board.vertices.filter((v) => satisfiesDistanceRule(state2, v.id) && placeAllowed(state2, state2.currentPlayer, "settlement", v.id)).map((v) => v.id);
}
function legalSetupRoads(state2) {
  const v = state2.lastSetupSettlement;
  if (v === null) return [];
  const sites = bridgeSites(state2);
  return state2.board.vertices[v].edges.filter(
    (e) => state2.routes[e] === null && state2.board.edges[e].land && !sites.has(e) && placeAllowed(state2, state2.currentPlayer, "road", e)
  );
}
var routeFamily = (kind) => kind === "ship" ? "sea" : "land";
function breaksRoute(state2, player, v) {
  const b = state2.buildings[v];
  if (b) return b.owner !== player;
  for (const m of modulesOf(state2)) if (m.hooks?.breaksRoute?.(state2, player, v)) return true;
  return false;
}
function vertexConnects(state2, player, v, family) {
  const b = state2.buildings[v];
  if (b && b.owner !== player) return false;
  if (b && (state2.options.modules.length === 0 || buildingWorth(state2, v) > 0)) return true;
  const own2 = state2.board.vertices[v].edges.some((e) => {
    const r = state2.routes[e];
    return !!r && r.owner === player && routeFamily(r.kind) === family;
  });
  return own2 && (!!b || !breaksRoute(state2, player, v));
}
function vertexConnectsForRoad(state2, player, v) {
  return vertexConnects(state2, player, v, "land");
}
function isLegalRoad(state2, player, edge) {
  if (state2.routes[edge] !== null) return false;
  const e = state2.board.edges[edge];
  if (!e.land || bridgeSites(state2).has(edge)) return false;
  if (!(vertexConnectsForRoad(state2, player, e.a) || vertexConnectsForRoad(state2, player, e.b))) return false;
  return placeAllowed(state2, player, "road", edge);
}
function legalRoads(state2, player) {
  if (state2.players[player].roadsLeft <= 0) return [];
  return memo(state2, Query.LegalRoads, player, () => roadSites(state2, player, false)).slice();
}
function roadSites(state2, player, first) {
  const out = [];
  const sites = bridgeSites(state2);
  const known = new Uint8Array(state2.board.vertices.length);
  const connects = (v) => {
    if (known[v] === 0) known[v] = vertexConnectsForRoad(state2, player, v) ? 1 : 2;
    return known[v] === 1;
  };
  for (const e of state2.board.edges) {
    if (state2.routes[e.id] !== null || !e.land || sites.has(e.id)) continue;
    if (!(connects(e.a) || connects(e.b)) || !placeAllowed(state2, player, "road", e.id)) continue;
    out.push(e.id);
    if (first) break;
  }
  return out;
}
function freeRouteOpen(state2, player) {
  if (state2.players[player].roadsLeft > 0 && roadSites(state2, player, true).length > 0) return true;
  return modulesOf(state2).some((m) => m.hooks?.canPlaceFreeRoute?.(state2, player));
}
function isLegalSettlement(state2, player, vertex) {
  if (!satisfiesDistanceRule(state2, vertex)) return false;
  if (!state2.board.vertices[vertex].edges.some((e) => state2.routes[e]?.owner === player)) return false;
  return placeAllowed(state2, player, "settlement", vertex);
}
function legalSettlements(state2, player) {
  if (state2.players[player].settlementsLeft <= 0) return [];
  return memo(state2, Query.LegalSettlements, player, () => state2.board.vertices.filter((v) => isLegalSettlement(state2, player, v.id)).map((v) => v.id)).slice();
}
function legalCities(state2, player) {
  const out = [];
  let lying = -1;
  state2.buildings.forEach((b, v) => {
    if (b && b.owner === player && b.kind === "settlement" && placeAllowed(state2, player, "city", v)) {
      out.push(v);
      if (b.lying) lying = v;
    }
  });
  if (lying >= 0) return [lying];
  return state2.players[player].citiesLeft <= 0 ? [] : out;
}
function robberSpares(state2, player) {
  return !!state2.options.friendlyRobber && publicVictoryPoints(state2, player) <= FRIENDLY_ROBBER_MAX_VP;
}
function touchesSpared(state2, hex) {
  return state2.board.hexes[hex].vertices.some((v) => {
    const b = state2.buildings[v];
    return !!b && robberSpares(state2, b.owner);
  });
}
function legalRobberHexes(state2) {
  let others = state2.board.hexes.filter((h) => h.id !== state2.robberHex && isLand(h.terrain)).map((h) => h.id);
  for (const m of modulesOf(state2)) if (m.hooks?.robberHexes) others = m.hooks.robberHexes(state2, others);
  if (!state2.options.friendlyRobber) return others;
  const ok = others.filter((h) => !touchesSpared(state2, h));
  if (ok.length > 0) return ok;
  const home = refugeHex(state2);
  return home === null ? [] : [home];
}
function refugeHex(state2) {
  const bare = (h) => h.numbers.length === 0;
  const d = state2.board.desertHex;
  if (d !== null && bare(state2.board.hexes[d])) return d;
  return state2.board.hexes.find((h) => h.terrain === "swamp" && bare(h))?.id ?? null;
}
function canTakeOil(s, thief, victim) {
  if (thief === victim || !s.options.modules.includes("oil") || s.players[victim].hand.oil <= 0) return false;
  const hand = { ...s.players[thief].hand, oil: s.players[thief].hand.oil + 1 };
  return modulesOf(s).every((m) => m.hooks?.handAllowed?.(s, thief, hand) ?? true);
}
var robbable = (s, thief, victim) => stealableCount(s, victim) > 0 || canTakeOil(s, thief, victim);
function theftChoices(s, thief, victim) {
  const out = [];
  if (stealableCount(s, victim) > 0) out.push({ victim });
  if (canTakeOil(s, thief, victim)) out.push({ victim, oil: true });
  return out;
}
function stealCandidates(state2, hex, thief) {
  const set = /* @__PURE__ */ new Set();
  for (const v of state2.board.hexes[hex].vertices) {
    const b = state2.buildings[v];
    if (b && b.owner !== thief && robbable(state2, thief, b.owner) && !robberSpares(state2, b.owner)) set.add(b.owner);
  }
  return [...set].sort((a, b) => a - b);
}
function tradeRatios(state2, player) {
  const guilds2 = state2.options.modules.includes("guilds");
  const c = guilds2 ? 4 : Infinity;
  let ratios = { brick: 4, wood: 4, wool: 4, wheat: 4, ore: 4, paper: c, cloth: c, silver: c, oil: Infinity };
  for (const port of state2.board.ports) {
    const owns = port.vertices.some((v) => state2.buildings[v]?.owner === player);
    if (!owns) continue;
    if (port.type === "any") {
      for (const r of RESOURCES) ratios[r] = Math.min(ratios[r], 3);
      if (guilds2) for (const k of COMMODITIES) ratios[k] = Math.min(ratios[k], 3);
    } else {
      ratios[port.type] = Math.min(ratios[port.type], 2);
    }
  }
  for (const m of modulesOf(state2)) if (m.hooks?.tradeRatios) ratios = m.hooks.tradeRatios(state2, player, ratios);
  return ratios;
}
function playableDevCards(state2, player) {
  const p = state2.players[player];
  if (state2.currentPlayer !== player || state2.devCardPlayedThisTurn) return [];
  if (state2.phase !== "roll" && state2.phase !== "main") return [];
  return p.devCards.filter((c) => c.type !== "victoryPoint" && c.boughtTurn < state2.turn);
}
function routeWeight(state2, player, edge) {
  let w = 1;
  for (const m of modulesOf(state2)) if (m.hooks?.routeBonus) w += m.hooks.routeBonus(state2, player, edge);
  return w;
}
function longestRoadFor(state2, player) {
  return longestRoute(state2, player).length;
}
function longestRoute(state2, player) {
  const { edges, vertices } = state2.board;
  const mine = [];
  for (const e of edges) if (state2.routes[e.id]?.owner === player) mine.push(e.id);
  if (mine.length === 0) return { length: 0, edges: [] };
  const weight = new Float64Array(edges.length);
  const family = new Uint8Array(edges.length);
  for (const e of mine) {
    weight[e] = routeWeight(state2, player, e);
    family[e] = state2.routes[e].kind === "ship" ? 1 : 0;
  }
  const breaks = new Uint8Array(vertices.length);
  const used = [];
  const usedSet = new Uint8Array(edges.length);
  let best = 0;
  let bestEdges = [];
  const blocked = (v) => {
    if (breaks[v] === 0) breaks[v] = breaksRoute(state2, player, v) ? 1 : 2;
    return breaks[v] === 1;
  };
  const joinsAt = new Uint8Array(vertices.length);
  const joins = (v) => {
    if (joinsAt[v] === 0) {
      const b = state2.buildings[v];
      joinsAt[v] = b?.owner === player && (state2.options.modules.length === 0 || buildingWorth(state2, v) > 0) ? 1 : 2;
    }
    return joinsAt[v] === 1;
  };
  const dfs = (v, length, f0) => {
    if (length > best) {
      best = length;
      bestEdges = used.slice();
    }
    if (blocked(v)) return;
    for (const e of vertices[v].edges) {
      if (usedSet[e] === 1) continue;
      const r = state2.routes[e];
      if (!r || r.owner !== player) continue;
      const f = family[e];
      if (f !== f0 && !joins(v)) continue;
      used.push(e);
      usedSet[e] = 1;
      const ed = edges[e];
      dfs(ed.a === v ? ed.b : ed.a, length + weight[e], f);
      used.pop();
      usedSet[e] = 0;
    }
  };
  for (const e of mine) {
    const ed = edges[e];
    for (const end of [ed.a, ed.b]) {
      used.push(e);
      usedSet[e] = 1;
      dfs(end, weight[e], family[e]);
      used.pop();
      usedSet[e] = 0;
    }
  }
  return { length: best, edges: bestEdges };
}
function buildingWorth(state2, vertex) {
  const b = state2.buildings[vertex];
  if (!b) return 0;
  let worth2 = b.kind === "city" ? 2 : 1;
  for (const m of modulesOf(state2)) if (m.hooks?.buildingWorth) worth2 = m.hooks.buildingWorth(state2, vertex, worth2);
  return worth2;
}
function modulePoints(state2, player) {
  let vp2 = 0;
  for (const m of modulesOf(state2)) if (m.hooks?.victoryPoints) vp2 += m.hooks.victoryPoints(state2, player);
  return vp2;
}
function publicVictoryPoints(state2, player) {
  let vp2 = 0;
  state2.buildings.forEach((b, v) => {
    if (b && b.owner === player) vp2 += buildingWorth(state2, v);
  });
  if (state2.longestRoadHolder === player) vp2 += 2;
  if (state2.largestArmyHolder === player) vp2 += 2;
  return vp2 + modulePoints(state2, player);
}
function hiddenVictoryPoints(state2, player) {
  return state2.players[player].devCards.filter((c) => c.type === "victoryPoint").length;
}
function totalVictoryPoints(state2, player) {
  return publicVictoryPoints(state2, player) + hiddenVictoryPoints(state2, player);
}
function victoryTarget(state2, player) {
  let t = state2.options.victoryPoints;
  for (const m of modulesOf(state2)) if (m.hooks?.victoryTarget) t = m.hooks.victoryTarget(state2, player, t);
  return t;
}

// third_party/hexplorers/engine/maps/index.ts
var MAP_INFO = {
  // (The classic island is laid out by board.ts, not built here, but it is a map like the others.)
  classic: { name: "Classic island", called: "the classic island", about: "the familiar island of nineteen hexes", needs: [], target: 10 },
  longIsle: { name: "Long Isle", called: "Long Isle", about: "nineteen hexes in three long rows: more coast and harbours within reach, and roads racing along it", needs: [], target: 10 },
  isthmus: { name: "The Isthmus", called: "the Isthmus", about: "two lobes joined by a neck of two hexes, where the longest route is won or cut", needs: [], target: 10 },
  horseshoe: { name: "Horseshoe", called: "the Horseshoe", about: "a ring of land round a bay, with an inner coast and an outer one", needs: [], target: 10 },
  wild: { name: "Wild island", called: "a wild island", about: "nineteen hexes grown from the middle, a new shape every game", needs: [], target: 10 },
  archipelago: { name: "Archipelago", called: "the archipelago", about: "three islets across the water, a new spread every game, played for First Landing", play: "landing", needs: ["sea"], target: 14 },
  strait: { name: "The Strait", called: "the Strait", about: "one large islet across a strait, holding both bounty fields, played for First Landing", play: "landing", needs: ["sea"], target: 12 },
  twinIsles: { name: "Twin Isles", called: "Twin Isles", about: "two islets of four on either hand, played for First Landing", play: "landing", needs: ["sea"], target: 13 },
  fogBank: { name: "Fog Bank", called: "the Fog Bank", about: "a bank of fog across the far half of the sea, found by ships, played for Fog", play: "fog", needs: ["sea"], target: 12 },
  lostSea: { name: "The Lost Sea", called: "the Lost Sea", about: "patches of fog all round the island, played for Fog", play: "fog", needs: ["sea"], target: 12 },
  allHands: { name: "All Hands", called: "the All Hands archipelago", about: "islets of three, five and three on the far sides, played for First Landing", play: "landing", needs: ["sea"], target: 14 }
};

// third_party/hexplorers/engine/maps/anneal.ts
var STEPS = 3e3;
var HARD = 100;
var T_START = 10;
var T_END = 0.05;
var LANDINGS = [2, 3, 4, 5, 6, 8, 9, 10, 11, 12];
var PAIRS = [
  [4, 10],
  [5, 9],
  [6, 8]
];
var DEG2 = 180 / Math.PI;
var isRed4 = (n) => n === 6 || n === 8;
function anneal(spec, modules, rng, steps = STEPS) {
  const hexes = spec.hexes;
  const index = new Map(hexes.map((h, i) => [h, i]));
  const at2 = hexAtIn(spec);
  const neighbours2 = neighboursIn(spec);
  const near = hexes.map((h) => neighbours2(h).map((n) => index.get(n)));
  const hidden = hiddenKeys(spec);
  const shown = hexes.map((h) => !hidden.has(`${h.q},${h.r}`));
  const home = homeIslands(spec).flat();
  const isHome = hexes.map(() => false);
  for (const h of home) isHome[index.get(h)] = true;
  const coastal2 = coastOf(spec, home);
  const lake = hexes.map((h) => h.terrain === "lake");
  const all = hexes.map((_, i) => i);
  const onRiver = new Set((spec.rivers ?? []).flatMap((rv) => rv.path.map(([q, r]) => index.get(at2(q, r)))));
  const terr = hexes.map((h) => h.terrain);
  const nums = hexes.map((h) => h.numbers);
  const kinds = spec.ports.map((p) => p.type);
  const oil2 = modules.includes("oil");
  const wells = all.filter((i) => hexes[i].well);
  let kept = oil2 ? wells.find((i) => terr[i] === "desert" || terr[i] === "swamp") ?? -1 : -1;
  const wantPasture = oil2 && wells.some((i) => terr[i] === "pasture");
  const wantForest = oil2 && wells.some((i) => terr[i] === "forest");
  const spares2 = oil2 ? wells.length - Number(kept >= 0) - Number(wantPasture) - Number(wantForest) : 0;
  const pinned = new Set(oil2 ? [kept].filter((i) => i >= 0) : wells);
  const robber = spec.robber ? index.get(at2(...spec.robber)) : void 0;
  const swamps = kept >= 0 && terr[kept] === "swamp" ? all.filter((i) => isHome[i] && terr[i] === "swamp" && i !== robber) : [];
  if (swamps.length !== 2) swamps.length = 0;
  const tiles2 = all.filter((i) => shown[i] && PLAIN.includes(terr[i]) && !onRiver.has(i) && !pinned.has(i));
  const discs2 = all.filter((i) => shown[i] && isLand(terr[i]) && nums[i].length > 0 && !lake[i] && !pinned.has(i));
  const grounds = all.filter((i) => shown[i] && terr[i] === "sea" && nums[i].length > 0);
  const numbered2 = all.filter((i) => shown[i] && (nums[i].length > 0 || swamps.includes(i)));
  const pairs = [];
  for (const i of numbered2) for (const j of near[i]) if (j > i && numbered2.includes(j)) pairs.push([i, j]);
  const bounty = all.filter((i) => shown[i] && terr[i] === "bounty");
  const shownLand = all.filter((i) => shown[i] && isLand(terr[i]));
  const homeIdx = all.filter((i) => isHome[i]);
  const shore = homeIdx.filter((i) => coastal2(hexes[i]) && !lake[i]);
  const invasion2 = modules.includes("invasion") && !!spec.castle;
  const islets = [];
  const seen = /* @__PURE__ */ new Set();
  for (const i of shownLand) {
    if (isHome[i] || seen.has(i)) continue;
    const group = [i];
    seen.add(i);
    for (let g = 0; g < group.length; g++) for (const j of near[group[g]]) if (shown[j] && isLand(terr[j]) && !isHome[j] && !seen.has(j)) seen.add(j), group.push(j);
    islets.push(group);
  }
  const [cx, cz] = home.reduce(([x, z], h) => {
    const [hx, hz] = hexCenter(h.q, h.r);
    return [x + hx / home.length, z + hz / home.length];
  }, [0, 0]);
  const bearing = (x, z) => Math.atan2(z - cz, x - cx) * DEG2;
  const splitting = modules.includes("fisheries") && grounds.length === 6 && homeIslands(spec).length === 1;
  const round = [...grounds].sort((a, b) => bearing(...hexCenter(hexes[a].q, hexes[a].r)) - bearing(...hexCenter(hexes[b].q, hexes[b].r)));
  const board = buildBoard(spec);
  const idOf = (id) => index.get(at2(board.hexes[id].q, board.hexes[id].r));
  const spots = board.vertices.map((v) => ({ v, hs: v.hexes.map(idOf) })).filter(({ hs }) => hs.some((i) => isHome[i] && terr[i] !== "castle")).map(({ v, hs }) => ({
    hs,
    halves: [0, 60, 120].map((a) => {
      const d = (v.x - cx) * Math.cos(a / DEG2) + (v.z - cz) * Math.sin(a / DEG2);
      return d > 1e-6 ? 1 : d < -1e-6 ? -1 : 0;
    })
  }));
  const harbours = board.ports.map((p) => [...new Set(p.vertices.flatMap((v) => board.vertices[v].hexes.map(idOf)))]);
  const river = Uint8Array.from(all, (i) => onRiver.has(i) ? 1 : 0);
  const ground = Uint8Array.from(all, (i) => grounds.includes(i) ? 1 : 0);
  const pip = new Float64Array(hexes.length);
  const reds = new Uint8Array(hexes.length);
  const well = new Uint8Array(hexes.length);
  const coastCount = new Uint8Array(13);
  const res = new Float64Array(RESOURCES.length);
  const top = new Float64Array(10);
  const halfTop = new Float64Array(18);
  const live = all.filter((i) => shown[i] && (isLand(terr[i]) || grounds.includes(i)));
  const RES = Object.fromEntries(Object.entries(TERRAIN_RESOURCE).map(([t, r]) => [t, r ? RESOURCES.indexOf(r) : -1]));
  const rc = Int8Array.from(all, (i) => RES[terr[i]]);
  const isBounty = Uint8Array.from(all, (i) => terr[i] === "bounty" ? 1 : 0);
  const keep = (into, from, size, w) => {
    for (let k = from; k < from + size; k++) {
      if (w > into[k]) {
        for (let m = from + size - 1; m > k; m--) into[m] = into[m - 1];
        into[k] = w;
        return;
      }
    }
  };
  const wantPips = (terrain, likeliest) => {
    let first = NaN;
    let second = NaN;
    for (const i of homeIdx) {
      if (terr[i] !== terrain) continue;
      const p = likeliest ? pip[i] : -pip[i];
      if (Number.isNaN(first) || p > first) [first, second] = [p, first];
      else if (Number.isNaN(second) || p > second) second = p;
    }
    const want = Number.isNaN(second) ? first : second;
    return likeliest ? want : -want;
  };
  const SPARE = ["hills", "fields", "mountains"];
  const findWells = () => {
    const ranked = (terrain, likeliest) => {
      const want = wantPips(terrain, likeliest);
      return homeIdx.filter((i) => terr[i] === terrain && pip[i] === want);
    };
    const ps = wantPasture ? ranked("pasture", true) : [];
    const fs = wantForest ? ranked("forest", false) : [];
    const touching2 = (ws) => {
      let t = 0;
      for (let x = 0; x < ws.length; x++) for (let y = x + 1; y < ws.length; y++) if (near[ws[x]].includes(ws[y])) t++;
      return t;
    };
    const plain59 = (i) => nums[i].some((n) => n === 5 || n === 9) ? 0 : 1;
    let best2 = { wells: [], touching: Infinity, key: Infinity };
    for (const p of ps.length > 0 ? ps : [-1]) {
      for (const f of fs.length > 0 ? fs : [-1]) {
        const ranked2 = [kept, p, f].filter((i) => i >= 0);
        const chosen = [...ranked2];
        for (let k = 0; k < spares2; k++) {
          let pick2 = -1;
          let key7 = Infinity;
          for (const i of homeIdx) {
            if (!SPARE.includes(terr[i]) || onRiver.has(i) || nums[i].length === 0 || chosen.includes(i)) continue;
            const t2 = chosen.filter((w) => near[w].includes(i)).length * 2 + plain59(i);
            if (t2 < key7) key7 = t2, pick2 = i;
          }
          if (pick2 >= 0) chosen.push(pick2);
        }
        const t = touching2(chosen);
        const key6 = t * 100 + chosen.slice(ranked2.length).reduce((n, i) => n + plain59(i), 0);
        if (key6 < best2.key) best2 = { wells: chosen, touching: t, key: key6 };
      }
    }
    return { wells: best2.wells, touching: best2.touching + wells.length - best2.wells.length };
  };
  const score = () => {
    for (const i of live) {
      let p = 0;
      let r = 0;
      for (const n of nums[i]) {
        p += PIPS[n] ?? 0;
        if (isRed4(n)) r++;
      }
      pip[i] = p;
      reds[i] = r;
    }
    let hard = 0;
    for (const i of numbered2) if (reds[i] > 1) hard++;
    for (const [i, j] of pairs) {
      if (reds[i] && reds[j]) hard++;
      if (lake[i] || lake[j]) continue;
      for (const n of nums[i]) {
        if (nums[j].includes(n)) {
          hard++;
          break;
        }
      }
    }
    for (const i of bounty) if (reds[i]) hard++;
    let repeats = 0;
    if (invasion2) {
      coastCount.fill(0);
      for (const i of shore) for (const n of nums[i]) coastCount[n]++;
      for (const n of LANDINGS) {
        if (coastCount[n] === 0) hard++;
        else repeats += coastCount[n] - 1;
      }
    }
    if (splitting) {
      let split = false;
      for (let s = 0; s < 3 && !split; s++) {
        split = PAIRS.every(([a, b]) => {
          let ina = false;
          let inb = false;
          for (let k = 0; k < 3; k++) {
            const g = nums[round[(s + k) % 6]];
            if (g.includes(a)) ina = true;
            if (g.includes(b)) inb = true;
          }
          return ina !== inb;
        });
      }
      if (!split) hard++;
    }
    well.fill(0);
    let found = { wells, touching: 0 };
    if (oil2) {
      found = findWells();
      hard += found.touching;
    }
    for (const i of found.wells) well[i] = 1;
    res.fill(0);
    for (const i of shownLand) if (rc[i] >= 0) res[rc[i]] += pip[i];
    let most = -Infinity;
    let least = Infinity;
    for (const x of res) most = Math.max(most, x), least = Math.min(least, x);
    let isletGap = 0;
    if (islets.length > 1) {
      let hi = -Infinity;
      let lo = Infinity;
      for (const g of islets) {
        let t = 0;
        for (const i of g) t += pip[i];
        hi = Math.max(hi, t / g.length);
        lo = Math.min(lo, t / g.length);
      }
      isletGap = hi - lo;
    }
    top.fill(-1);
    halfTop.fill(-1);
    for (const s of spots) {
      let w = 0;
      for (const i of s.hs) {
        if (rc[i] >= 0 || isBounty[i]) w += pip[i];
        if (well[i]) w += 0.6 * pip[i];
        if (lake[i]) w += 2.4;
        if (ground[i]) w += 0.4 * pip[i];
        if (river[i]) w += 0.5;
      }
      keep(top, 0, 10, w);
      for (let a = 0; a < 3; a++) if (s.halves[a] !== 0) keep(halfTop, (a * 2 + (s.halves[a] > 0 ? 0 : 1)) * 3, 3, w);
    }
    const mean3 = (from) => {
      let t = 0;
      let c = 0;
      for (let k = from; k < from + 3; k++) if (halfTop[k] >= 0) t += halfTop[k], c++;
      return t / Math.max(1, c);
    };
    let sides = 0;
    for (let a = 0; a < 3; a++) sides = Math.max(sides, Math.abs(mean3(a * 6) - mean3(a * 6 + 3)));
    const runaway = spots.length >= 10 ? top[0] - top[9] : 0;
    let clumps = 0;
    for (const i of homeIdx) if (rc[i] >= 0) {
      for (const j of near[i]) if (j > i && isHome[j] && rc[j] === rc[i]) clumps++;
    }
    let rich = 0;
    for (let k = 0; k < kinds.length; k++) {
      const kind = RESOURCES.indexOf(kinds[k]);
      if (kind < 0) continue;
      for (const i of harbours[k]) {
        if (rc[i] === kind && nums[i].some((n) => (PIPS[n] ?? 0) >= 4)) {
          rich++;
          break;
        }
      }
    }
    const soft = 3 * (most - least) + 6 * isletGap + 2 * sides + 1.5 * clumps + 2 * Math.max(0, runaway - 2) + 2 * Math.max(0, top[0] - 13) + 30 * repeats + 2 * rich;
    return { hard, soft, wells: found.wells };
  };
  const swapping = (xs, same = () => false) => (a, b) => {
    if (same(a, b)) return null;
    const undo = () => [xs[a], xs[b]] = [xs[b], xs[a]];
    undo();
    return undo;
  };
  const homeTiles = tiles2.filter((i) => isHome[i]);
  const isletTiles = tiles2.filter((i) => !isHome[i]);
  const tile = (a, b) => {
    if (terr[a] === terr[b]) return null;
    const undo = () => ([terr[a], terr[b]] = [terr[b], terr[a]], [rc[a], rc[b]] = [rc[b], rc[a]]);
    undo();
    return undo;
  };
  const candidates = [
    { weight: 4, pool: homeTiles, make: tile },
    { weight: 1, pool: isletTiles, make: tile },
    { weight: 4, pool: discs2, make: swapping(nums, (a, b) => nums[a].join() === nums[b].join()) },
    // (A hex's second disc handed on to a hex bearing one, as rule 5 moves a displaced number on:
    // a crowded coast can then still bear every landing number.)
    {
      weight: discs2.some((i) => nums[i].length > 1) ? 1 : 0,
      pool: discs2,
      make: (a, b) => {
        const [from, to] = [nums[a], nums[b]];
        if (from.length < 2 || to.length !== 1) return null;
        const k = rng.int(from.length);
        if (to.includes(from[k])) return null;
        nums[a] = from.filter((_, i) => i !== k);
        nums[b] = [...to, from[k]];
        return () => (nums[a] = from, nums[b] = to);
      }
    },
    // (One disc of a pair traded for another hex's: a pair stuck on Invasion's coast can then
    // come away without a landing number leaving the coast on the way.)
    {
      weight: discs2.some((i) => nums[i].length > 1) ? 1 : 0,
      pool: discs2,
      make: (a, b) => {
        const [x, y] = [nums[a], nums[b]];
        if (x.length < 2 && y.length < 2) return null;
        const [i, j] = [rng.int(x.length), rng.int(y.length)];
        if (x[i] === y[j] || x.includes(y[j]) || y.includes(x[i])) return null;
        nums[a] = x.map((n, k) => k === i ? y[j] : n);
        nums[b] = y.map((n, k) => k === j ? x[i] : n);
        return () => (nums[a] = x, nums[b] = y);
      }
    },
    { weight: 1, pool: grounds, make: swapping(nums) },
    { weight: 1, pool: kinds.map((_, k) => k), make: swapping(kinds, (a, b) => kinds[a] === kinds[b]) },
    // (The numbered well and its discs, from one river mouth's swamp to the other.)
    {
      weight: 1,
      pool: swamps,
      make: (a, b) => {
        const undo = () => ([nums[a], nums[b]] = [nums[b], nums[a]], kept = kept === a ? b : a);
        undo();
        return undo;
      }
    }
  ];
  const moves = candidates.filter((m) => m.pool.length >= 2 && m.weight > 0);
  const total = moves.reduce((t, m) => t + m.weight, 0);
  const best = { hard: Infinity, soft: Infinity, wells, terr: [...terr], nums: [...nums], kinds: [...kinds], kept };
  const remember = (found) => {
    Object.assign(best, found, { kept });
    for (const i of all) best.terr[i] = terr[i], best.nums[i] = nums[i];
    kinds.forEach((k, i) => best.kinds[i] = k);
  };
  const cost = (s) => HARD * s.hard + s.soft;
  const run = (steps2, hot) => {
    let now = score();
    if (now.hard < best.hard || now.hard === best.hard && now.soft < best.soft) remember(now);
    for (let step = 0; step < steps2 && moves.length > 0; step++) {
      let pick2 = rng.next() * total;
      const move = moves.find((m) => (pick2 -= m.weight) < 0) ?? moves[moves.length - 1];
      const a = move.pool[rng.int(move.pool.length)];
      const b = move.pool[rng.int(move.pool.length)];
      const undo = a === b ? null : move.make(a, b);
      if (!undo) continue;
      const next = score();
      const t = hot * Math.pow(T_END / hot, step / steps2);
      const delta = cost(next) - cost(now);
      if (delta <= 0 || rng.next() < Math.exp(-delta / t)) {
        now = next;
        if (next.hard < best.hard || next.hard === best.hard && next.soft < best.soft) remember(next);
      } else undo();
    }
  };
  run(steps, T_START);
  for (let again = 0; again < 5 && best.hard > 0; again++) {
    for (const i of all) terr[i] = best.terr[i], rc[i] = RES[terr[i]], nums[i] = best.nums[i];
    best.kinds.forEach((k, i) => kinds[i] = k);
    kept = best.kept;
    run(steps, T_START);
  }
  const twelve = spec.robber ? at2(...spec.robber) : void 0;
  const robberOnTwelve = !!twelve && twelve.numbers.includes(12);
  hexes.forEach((h, i) => {
    h.terrain = best.terr[i];
    h.numbers = best.nums[i];
  });
  spec.ports.forEach((p, k) => p.type = best.kinds[k]);
  if (oil2) {
    for (const i of wells) delete hexes[i].well;
    for (const i of best.wells) hexes[i].well = true;
  }
  if (robberOnTwelve) {
    const on = hexes.find((h) => isLand(h.terrain) && h.numbers.includes(12) && !hidden.has(`${h.q},${h.r}`));
    if (on) spec.robber = [on.q, on.r];
  }
  return { hard: best.hard, soft: best.soft };
}

// third_party/hexplorers/engine/maps/archipelago.ts
var HOME_TILES = {
  4: tiles({ hills: 3, forest: 4, pasture: 4, fields: 4, mountains: 3, desert: 1 }),
  3: tiles({ hills: 3, forest: 3, pasture: 3, fields: 3, mountains: 3, desert: 1 })
};
var ISLET_TILES = {
  4: tiles({ hills: 2, forest: 1, pasture: 1, fields: 1, mountains: 2 }),
  3: tiles({ hills: 1, pasture: 2, fields: 1, mountains: 1 })
};
var ISLET_SIZES = {
  4: [
    [3, 3, 3],
    [2, 3, 4],
    [4, 3, 2],
    [3, 2, 4]
  ],
  3: [
    [2, 2, 3],
    [2, 3, 2],
    [3, 2, 2]
  ]
};
var DISCS = {
  4: discs({ 2: 2, 3: 3, 4: 3, 5: 3, 6: 3, 8: 3, 9: 3, 10: 3, 11: 3, 12: 1 }),
  3: discs({ 2: 1, 3: 2, 4: 3, 5: 3, 6: 2, 8: 3, 9: 2, 10: 3, 11: 2, 12: 1 })
};
var ISLET_RING = 4;
function farIslets(rng, sizes, home) {
  const hexes = home.map(([q, r]) => ({ q, r, terrain: "hills", numbers: [] }));
  const corner = castleCorner(hexes);
  const [cx, cz] = hexes.reduce(([x, z], h) => {
    const [hx, hz] = hexCenter(h.q, h.r);
    return [x + hx / hexes.length, z + hz / hexes.length];
  }, [0, 0]);
  const bearing = ([q, r]) => {
    const [x, z] = hexCenter(q, r);
    return Math.atan2(z - cz, x - cx) * 180 / Math.PI;
  };
  const turn2 = (a, b) => Math.min(Math.abs(a - b) % 360, 360 - Math.abs(a - b) % 360);
  const away = bearing([corner.q, corner.r]);
  const around = ring(ISLET_RING);
  const far = around.map((h) => turn2(bearing(h), away) >= 90);
  const begin = far.findIndex((f, i) => f && !far[(i + around.length - 1) % around.length]);
  const arc = Array.from({ length: far.filter(Boolean).length }, (_, i) => around[(begin + i) % around.length]);
  const bulges = sizes.map((size) => size >= 3 && rng.next() < 0.5);
  const lengths = sizes.map((size, k) => bulges[k] ? size - 1 : size);
  const gaps = [0, 1, 1, 0];
  for (let slack = arc.length - lengths.reduce((a, b) => a + b, 0) - 2; slack > 0; slack--) gaps[rng.int(4)]++;
  let at2 = gaps[0];
  return sizes.map((_, k) => {
    const hexes2 = arc.slice(at2, at2 + lengths[k]);
    at2 += lengths[k] + gaps[k + 1];
    if (bulges[k]) {
      const i = rng.int(hexes2.length - 1);
      const out = neighbors(hexes2[i]).find((n) => distance(n, [0, 0]) === ISLET_RING + 1 && distance(n, hexes2[i + 1]) === 1);
      if (out) hexes2.push(out);
    }
    return hexes2;
  });
}
function apart(groups2) {
  for (let a = 0; a < groups2.length; a++) {
    for (let b = a + 1; b < groups2.length; b++) {
      if (groups2[a].some((h) => groups2[b].some((g) => distance(h, g) <= 1))) return false;
    }
  }
  return true;
}
function archipelago(options, rng) {
  const n = options.playerCount === 3 ? 3 : 4;
  let home = hexagon(2);
  if (n === 3) {
    const turn2 = rng.int(2);
    const corners = [0, 2, 4].map((i) => key2(...neighbor(neighbor([0, 0], (i + turn2) % 6), (i + turn2) % 6)));
    home = home.filter((h) => !corners.includes(key2(...h)));
  }
  const sizes = ISLET_SIZES[n][rng.int(ISLET_SIZES[n].length)];
  const lay = () => farIslets(rng, rng.shuffle(sizes.slice()), home);
  let islets = lay();
  for (let tries = 0; !apart([home, ...islets]); tries++) {
    if (tries > 50) throw new Error("The islets would not keep apart.");
    islets = lay();
  }
  const terrain = /* @__PURE__ */ new Map();
  const homeTiles = rng.shuffle(HOME_TILES[n].slice());
  home.forEach((h, i) => terrain.set(key2(...h), homeTiles[i]));
  const withBounty = rng.shuffle([0, 1, 2]).slice(0, 2);
  const isletTiles = rng.shuffle(ISLET_TILES[n].slice());
  islets.forEach((islet, k) => {
    const bountyAt = withBounty.includes(k) ? rng.int(islet.length) : -1;
    islet.forEach((h, i) => terrain.set(key2(...h), i === bountyAt ? "bounty" : isletTiles.pop()));
  });
  const land2 = [...home, ...islets.flat()];
  const numbered2 = land2.filter((h) => terrain.get(key2(...h)) !== "desert");
  const bounty = new Set(land2.filter((h) => terrain.get(key2(...h)) === "bounty").map((h) => key2(...h)));
  const numbers = placeNumbers(rng, numbered2, DISCS[n], bounty);
  const sea2 = seaAround(land2);
  const seaKeys = new Set(sea2.map((h) => key2(...h)));
  const desert = home.find((h) => terrain.get(key2(...h)) === "desert");
  const homeSlots = coastSlots(home, seaKeys).filter((s) => key2(...s.at) !== key2(...desert));
  const slots = spreadSlots(rng, homeSlots, 9);
  const types = harbourTypes(rng, slots.length);
  const ports = slots.map((s, i) => ({ q: s.at[0], r: s.at[1], side: s.side, type: types[i] }));
  const far = Math.max(...sea2.map((h) => distance(h, [0, 0])));
  const outer = sea2.filter((h) => distance(h, [0, 0]) === far);
  const corsair = outer[rng.int(outer.length)];
  const hex = (h) => {
    const t = terrain.get(key2(...h)) ?? "sea";
    const num = numbers.get(key2(...h));
    return { q: h[0], r: h[1], terrain: t, numbers: num === void 0 ? [] : [num] };
  };
  return {
    hexes: [...home.slice().sort(byRow), ...islets.flatMap((i) => i.slice().sort(byRow)), ...sea2].map(hex),
    ports,
    home: [0, 0],
    corsair,
    objectives: [{ id: "firstLanding" }]
  };
}

// third_party/hexplorers/engine/maps/atlas.ts
var DRAWN = {
  // The classic island's nineteen hexes in three long rows: two more coastal hexes than the
  // classic island, so more harbours within reach and the roads racing along its length.
  longIsle: {
    art: `
 o o o o o o
o o o o o o o
 o o o o o o
`
  },
  // Two lobes joined by a neck of two hexes, where the longest route is won or cut.
  isthmus: {
    art: `
 o o o
o o o o
 o o o o o o
      o o o o
       o o o
`
  },
  // A ring of land round a bay open to the south: an inner coast and an outer one.
  horseshoe: {
    art: `
  o o o o o
 o o o o o o
o o o     o o
 o o       o
`
  },
  // One large islet across a strait to the north-east, holding both bounty fields.
  strait: {
    art: `
     i i
    i i i i
         i
  o o o
 o o o o
o o o o o
 o o o o
  o o o
`
  },
  // Two islets of four, one to the north-west and one to the east.
  twinIsles: {
    art: `
 i
i i
 i
    o o o
   o o o o   i i
  o o o o o   i i
   o o o o
    o o o
`
  },
  // A bank of fog across the far half of the sea, a sea hex off the home coast.
  fogBank: {
    art: `
  ? ? ? ? ? ?
 ?           ?
?   o o o   ? ?
   o o o o   ?
  o o o o o   ?
   o o o o   ?
    o o o   ?
`
  },
  // Patches of fog all round the island, open water between them.
  lostSea: {
    art: `
    ? ?     ?
             ?
      o o o
 ?   o o o o
?   o o o o o   ?
     o o o o   ?
      o o o
   ?
    ?     ? ?
`
  },
  // The All Hands map (docs/all-hands.md): the classic island, and islets of three, five and three
  // to the north, east and south-east.
  allHands: {
    art: `
   i
  i i
         i
  o o o   i
 o o o o   i
o o o o o   i
 o o o o   i
  o o o
         i i
          i
`
  }
};

// third_party/hexplorers/engine/maps/custom.ts
var CUSTOM_TERRAINS = ["forest", "pasture", "fields", "hills", "mountains", "desert", "sea"];
var FEATURE_TERRAINS = ["bounty", "lake", "swamp", "oasis", "castle"];
var TERRAINS = [...CUSTOM_TERRAINS, ...FEATURE_TERRAINS, "random"];
var PORT_TYPES = ["any", "brick", "wood", "wool", "wheat", "ore", "random"];
var CUSTOM_NUMBERS = [2, 3, 4, 5, 6, 8, 9, 10, 11, 12];
var LAKE_NUMBERS2 = [2, 3, 11, 12];
var OASIS_CORNERS = [5, 1, 3];
var MAX_LAND = 61;
var MAX_REACH = 16;
var MAX_HEXES = 600;
var MAX_HOMES = 4;
var MAX_RIVERS = 4;
var MAX_RIVER_LEN = 8;
var V2_REACH = 5;
var V2_LAND = 37;
var key4 = (q, r) => `${q},${r}`;
var hexDistance2 = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
var numbered = (t) => t !== "random" && (TERRAIN_RESOURCE[t] !== null || t === "bounty");
var neighbours = (q, r) => SIDE_DIRS.map(([dq, dr]) => [q + dq, r + dr]);
var isRed5 = (n) => n === 6 || n === 8;
function versionOf(hexes) {
  const land2 = hexes.filter((h) => h.terrain !== "sea").length;
  return land2 > V2_LAND || hexes.some((h) => hexDistance2(h.q, h.r) > V2_REACH) ? 3 : 2;
}
function parseCustomMap(x) {
  if (!x || typeof x !== "object") return null;
  const m = x;
  if (m.v !== 1 && m.v !== 2 && m.v !== 3 || typeof m.name !== "string" || !Array.isArray(m.hexes) || !Array.isArray(m.ports)) return null;
  const isInt2 = (n) => Number.isInteger(n);
  const isQR = (x2) => Array.isArray(x2) && x2.length === 2 && isInt2(x2[0]) && isInt2(x2[1]);
  if (m.hexes.length > MAX_HEXES) return null;
  const seen = /* @__PURE__ */ new Set();
  const hexes = [];
  for (const h of m.hexes) {
    if (!h || typeof h !== "object") return null;
    const { q, r, terrain, number, well, hidden } = h;
    if (!isInt2(q) || !isInt2(r) || hexDistance2(q, r) > MAX_REACH) return null;
    if (!TERRAINS.includes(terrain)) return null;
    if (seen.has(key4(q, r))) return null;
    seen.add(key4(q, r));
    const out2 = { q, r, terrain };
    if (number !== void 0) {
      if (!isInt2(number) || !CUSTOM_NUMBERS.includes(number)) return null;
      if (numbered(terrain) || terrain === "sea") out2.number = number;
    }
    if (well === true && terrain !== "sea") out2.well = true;
    if (hidden === true) out2.hidden = true;
    hexes.push(out2);
  }
  const ports = [];
  for (const p of m.ports) {
    if (!p || typeof p !== "object") return null;
    const { q, r, side, type } = p;
    if (!isInt2(q) || !isInt2(r) || !isInt2(side) || side < 0 || side > 5 || !PORT_TYPES.includes(type)) return null;
    ports.push({ q, r, side, type });
  }
  const out = { v: versionOf(hexes), name: m.name.slice(0, 40), hexes, ports };
  if (m.robber !== void 0) {
    if (!isQR(m.robber)) return null;
    out.robber = [m.robber[0], m.robber[1]];
  }
  if (m.corsair !== void 0) {
    if (!isQR(m.corsair)) return null;
    out.corsair = [m.corsair[0], m.corsair[1]];
  }
  if (m.home !== void 0) {
    if (!Array.isArray(m.home) || !m.home.every(isQR) || m.home.length > MAX_HOMES) return null;
    if (m.home.length) out.home = m.home.map(([q, r]) => [q, r]);
  }
  if (m.rivers !== void 0) {
    if (!Array.isArray(m.rivers) || m.rivers.length > MAX_RIVERS) return null;
    const rivers2 = [];
    for (const rv of m.rivers) {
      const path = rv?.path;
      if (!Array.isArray(path) || path.length < 1 || path.length > MAX_RIVER_LEN || !path.every(isQR)) return null;
      rivers2.push({ path: path.map(([q, r]) => [q, r]) });
    }
    if (rivers2.length) out.rivers = rivers2;
  }
  if (m.bag !== void 0) {
    if (!m.bag || typeof m.bag !== "object") return null;
    const bag = {};
    for (const [t, n] of Object.entries(m.bag)) {
      if (!TERRAINS.includes(t) || t === "random" || !isInt2(n) || n < 0 || n > MAX_HEXES) return null;
      if (n > 0) bag[t] = n;
    }
    out.bag = bag;
  }
  if (m.deal === true) out.deal = true;
  return out;
}
var WEIGHTS = { hills: 3, forest: 4, pasture: 4, fields: 4, mountains: 3 };
function classicBag(n) {
  const deserts = n >= 10 ? Math.max(1, Math.round(n / 19)) : 0;
  const left = n - deserts;
  const total = Object.values(WEIGHTS).reduce((a, b) => a + b, 0);
  const counts = Object.entries(WEIGHTS).map(([t, w]) => ({ t, n: Math.floor(left * w / total), rem: left * w / total % 1 }));
  let short = left - counts.reduce((a, c) => a + c.n, 0);
  for (const c of [...counts].sort((a, b) => b.rem - a.rem)) if (short-- > 0) c.n++;
  const bag = {};
  for (const c of counts) if (c.n) bag[c.t] = c.n;
  if (deserts) bag.desert = deserts;
  return bag;
}
var bagSize = (bag) => Object.values(bag).reduce((a, b) => a + (b ?? 0), 0);
var bagTiles = (bag) => Object.entries(bag).flatMap(([t, n]) => Array(n).fill(t));
var bagOf = (map) => map.bag ?? classicBag(map.hexes.filter((h) => h.terrain === "random").length);
function dealMap(map, rng) {
  const random = map.hexes.filter((h) => h.terrain === "random");
  const tiles2 = random.length ? rng.shuffle(bagTiles(bagOf(map))) : [];
  const terrainOf = new Map(random.map((h, i) => [key4(h.q, h.r), tiles2[i] ?? "pasture"]));
  const hexes = map.hexes.map((h) => {
    const terrain = h.terrain === "random" ? terrainOf.get(key4(h.q, h.r)) : h.terrain;
    const out = { q: h.q, r: h.r, terrain, numbers: [] };
    if (terrain === "lake") out.numbers = [...LAKE_NUMBERS2];
    else if (h.number !== void 0 && (numbered(terrain) || terrain === "sea") && h.terrain !== "random") out.numbers = [h.number];
    if (h.well && isLand(terrain)) out.well = true;
    if (h.hidden) out.hidden = true;
    return out;
  });
  const owed2 = hexes.filter((h) => numbered(h.terrain) && h.numbers.length === 0 && (map.deal || terrainOf.has(key4(h.q, h.r))));
  if (owed2.length) dealInto(hexes, owed2, rng);
  const types = [];
  const wanted = map.ports.filter((p) => p.type === "random").length;
  while (types.length < wanted) types.push(...rng.shuffle(["any", "any", "any", "any", "brick", "wood", "wool", "wheat", "ore"]));
  let t = 0;
  const ports = map.ports.map((p) => ({ q: p.q, r: p.r, side: p.side, type: p.type === "random" ? types[t++] : p.type }));
  return { hexes, ports };
}
function dealInto(all, owed2, rng) {
  const bag = [];
  while (bag.length < owed2.length) bag.push(...NUMBER_DISCS);
  const at2 = new Map(all.map((h) => [key4(h.q, h.r), h]));
  let best = [];
  let bestClash = Infinity;
  for (let attempt = 0; attempt < 300 && bestClash > 0; attempt++) {
    const discs2 = rng.shuffle(bag.slice()).slice(0, owed2.length);
    const by = new Map(owed2.map((h, i) => [key4(h.q, h.r), discs2[i]]));
    const red = (q, r) => {
      const k = key4(q, r);
      if (by.has(k)) return isRed5(by.get(k));
      const h = at2.get(k);
      return !!h && isLand(h.terrain) && h.numbers.some(isRed5);
    };
    let clash = 0;
    for (const h of owed2) if (isRed5(by.get(key4(h.q, h.r)))) {
      for (const [q, r] of neighbours(h.q, h.r)) if (red(q, r)) clash++;
    }
    if (clash < bestClash) {
      bestClash = clash;
      best = discs2;
    }
  }
  owed2.forEach((h, i) => h.numbers = [best[i]]);
}
function carried(map) {
  const out = /* @__PURE__ */ new Set();
  if (map.hexes.some((h) => h.terrain === "lake")) out.add("fisheries");
  if (map.hexes.some((h) => h.well)) out.add("oil");
  if (map.rivers?.length) out.add("rivers");
  if (map.hexes.some((h) => h.terrain === "oasis")) out.add("caravans");
  if (map.hexes.some((h) => h.terrain === "castle")) out.add("invasion");
  return out;
}
function mouthSide(map, path) {
  if (path.length === 0) return -1;
  const at2 = new Map(map.hexes.map((h) => [key4(h.q, h.r), h]));
  const [q, r] = path[path.length - 1];
  const prev = path.length > 1 ? path[path.length - 2] : null;
  const back = prev ? SIDE_DIRS.findIndex(([dq, dr]) => q + dq === prev[0] && r + dr === prev[1]) : -1;
  const order = back < 0 ? [0, 1, 2, 3, 4, 5] : [3, 2, 4, 1, 5].map((d) => (back + d) % 6);
  for (const s of order) {
    const n = at2.get(key4(q + SIDE_DIRS[s][0], r + SIDE_DIRS[s][1]));
    if (!n || !isLand(n.terrain)) return s;
  }
  return -1;
}
function customSpec(map, rng = new Rng(1), fog = true) {
  const dealt = dealMap(map, rng);
  const hidden = fog ? dealt.hexes.filter((h) => h.hidden) : [];
  const pool = rng.shuffle(hidden.flatMap((h) => isLand(h.terrain) ? h.numbers : []));
  const hexes = dealt.hexes.map((h) => {
    const out = { q: h.q, r: h.r, terrain: h.terrain, numbers: h.hidden && fog && isLand(h.terrain) ? [] : [...h.numbers] };
    if (h.well) out.well = true;
    return out;
  });
  const spec = { hexes, ports: dealt.ports };
  if (map.robber) spec.robber = [...map.robber];
  if (map.corsair) spec.corsair = [...map.corsair];
  if (map.home?.length) spec.home = map.home.map(([q, r]) => [q, r]);
  const castle = dealt.hexes.find((h) => h.terrain === "castle");
  if (castle) spec.castle = [castle.q, castle.r];
  const oasis = dealt.hexes.find((h) => h.terrain === "oasis");
  if (oasis) spec.oasis = { at: [oasis.q, oasis.r], corners: [...OASIS_CORNERS] };
  if (map.rivers?.length) spec.rivers = map.rivers.map((rv) => ({ path: rv.path.map(([q, r]) => [q, r]), mouthSide: Math.max(0, mouthSide(dealt, rv.path)) }));
  if (hidden.length) spec.objectives = [{ id: "fog", hexes: hidden.map((h) => [h.q, h.r]), numbers: pool }];
  return spec;
}
function structuralProblems(map) {
  const out = [];
  const landish = (t) => t === "random" || isLand(t);
  const land2 = map.hexes.filter((h) => landish(h.terrain));
  if (land2.length === 0) out.push("The map has no land");
  if (land2.length > MAX_LAND) out.push(`The map has ${land2.length} land hexes; the island holds at most ${MAX_LAND}`);
  if (map.hexes.length > MAX_HEXES) out.push(`The map has ${map.hexes.length} hexes; it holds at most ${MAX_HEXES}`);
  if (map.hexes.some((h) => hexDistance2(h.q, h.r) > MAX_REACH)) out.push(`The map reaches more than ${MAX_REACH} hexes from its middle`);
  const at2 = new Map(map.hexes.map((h) => [key4(h.q, h.r), h]));
  const bag = bagOf(map);
  const seaInBag = (bag.sea ?? 0) > 0;
  for (const p of map.ports) {
    const h = at2.get(key4(p.q, p.r));
    if (!h || !landish(h.terrain)) {
      out.push(`A harbour at ${p.q},${p.r} isn't on land`);
      continue;
    }
    if (h.terrain === "random" && seaInBag) out.push(`A harbour at ${p.q},${p.r} stands on a hex the bag may deal as sea`);
    const n = at2.get(key4(p.q + SIDE_DIRS[p.side][0], p.r + SIDE_DIRS[p.side][1]));
    if (n && landish(n.terrain) && !(n.terrain === "random" && seaInBag)) out.push(`A harbour at ${p.q},${p.r} faces land, not the sea`);
  }
  const onLand = (qr) => !!qr && landish(at2.get(key4(...qr))?.terrain ?? "sea") && at2.get(key4(...qr))?.terrain !== "random";
  if (map.robber && !onLand(map.robber)) out.push("The robber starts off the land (or on a random hex)");
  if (map.corsair && at2.get(key4(...map.corsair))?.terrain !== "sea") out.push("The corsair starts off the open sea");
  for (const h of map.home ?? []) if (!onLand(h)) out.push("A home island\u2019s marker isn\u2019t on fixed land");
  for (const [i, rv] of (map.rivers ?? []).entries()) {
    const name = `River ${i + 1}`;
    if (rv.path.some(([q, r], j) => j > 0 && hexDistance2(q - rv.path[j - 1][0], r - rv.path[j - 1][1]) !== 1)) out.push(`${name} doesn\u2019t run through neighbouring hexes`);
    if (rv.path.some(([q, r]) => !onLand([q, r]))) out.push(`${name} runs off fixed land`);
    else if (mouthSide(map, rv.path) < 0) out.push(`${name}\u2019s mouth doesn\u2019t reach the sea`);
  }
  if (map.bag && map.hexes.some((h) => h.terrain === "random")) {
    const n = map.hexes.filter((h) => h.terrain === "random").length;
    if (bagSize(map.bag) !== n) out.push(`The bag holds ${bagSize(map.bag)} tiles for ${n} random hexes`);
  }
  return out;
}
var ROOM_MAP_MAX_BYTES = 64 * 1024;
var AWARDS = 2 + 2;

// third_party/hexplorers/engine/maps/outline.ts
var SHARE = [
  ["forest", 4],
  ["pasture", 4],
  ["fields", 4],
  ["hills", 3],
  ["mountains", 3]
];
function plain(n, rng) {
  const counts = SHARE.map(([t, w]) => ({ t, n: Math.floor(n * w / 18), rem: n * w / 18 % 1, tie: rng.next() }));
  let short = n - counts.reduce((a, c) => a + c.n, 0);
  for (const c of [...counts].sort((a, b) => b.rem - a.rem || a.tie - b.tie)) if (short-- > 0) c.n++;
  return tiles(Object.fromEntries(counts.map((c) => [c.t, c.n])));
}
function discsFor(n) {
  const order = [6, 8, 5, 9, 4, 10, 3, 11, 2, 12, 5, 9, 4, 10, 3, 11, 6, 8];
  return Array.from({ length: n }, (_, i) => order[i % order.length]);
}
function parseArt(art) {
  const lines = art.split("\n");
  while (lines.length && !lines[0].trim()) lines.shift();
  const cells = [];
  let parity;
  lines.forEach((line, r) => {
    for (let c = 0; c < line.length; c++) {
      const kind = line[c];
      if (!"oi?~".includes(kind)) continue;
      parity ??= c - r & 1;
      if ((c - r & 1) !== parity) throw new Error(`The cell at row ${r}, column ${c} of a drawn map is half a cell out of line.`);
      cells.push({ at: [(c - r - parity) / 2, r], kind });
    }
  });
  const home = cells.filter((c) => c.kind === "o");
  if (home.length === 0) throw new Error("A drawn map has no home island.");
  const [mq, mr] = home.reduce(([q, r], c) => [q + c.at[0] / home.length, r + c.at[1] / home.length], [0, 0]);
  const [dq, dr] = cubeRound(mq, mr);
  const of = (kind) => cells.filter((c) => c.kind === kind).map((c) => [c.at[0] - dq, c.at[1] - dr]);
  return { home: of("o"), islets: of("i"), fog: of("?"), sea: of("~") };
}
function cubeRound(q, r) {
  const s = -q - r;
  let [rq, rr, rs] = [Math.round(q), Math.round(r), Math.round(s)];
  const [eq, er, es] = [Math.abs(rq - q), Math.abs(rr - r), Math.abs(rs - s)];
  if (eq > er && eq > es) rq = -rr - rs;
  else if (er > es) rr = -rq - rs;
  return [rq, rr];
}
function groups(cells) {
  const left = new Map(cells.map((h) => [key2(...h), h]));
  const out = [];
  for (const h of cells) {
    if (!left.delete(key2(...h))) continue;
    const group = [h];
    for (let i = 0; i < group.length; i++) {
      for (const n of neighbors(group[i])) {
        const k = key2(...n);
        const there = left.get(k);
        if (there) {
          left.delete(k);
          group.push(there);
        }
      }
    }
    out.push(group);
  }
  return out;
}
var drawnMap = (outline2, options, rng) => fromCells(parseArt(options.playerCount === 3 && outline2.art3 ? outline2.art3 : outline2.art), outline2.harbours ?? 9, rng);
function fromCells({ home, islets, fog, sea: open2 }, harbours, rng) {
  const terrain = /* @__PURE__ */ new Map();
  const homeTiles = rng.shuffle(["desert", ...plain(home.length - 1, rng)]);
  home.forEach((h, i) => terrain.set(key2(...h), homeTiles[i]));
  const isles = groups(islets);
  const order = rng.shuffle(isles.map((_, i) => i));
  const bounty = /* @__PURE__ */ new Set();
  for (let i = 0; i < Math.min(2, islets.length); i++) {
    const islet = isles[order[i % order.length]];
    const free = islet.filter((h) => !bounty.has(key2(...h)));
    bounty.add(key2(...free[rng.int(free.length)]));
  }
  const isletTiles = rng.shuffle(plain(islets.length - bounty.size, rng));
  for (const h of islets) terrain.set(key2(...h), bounty.has(key2(...h)) ? "bounty" : isletTiles.pop());
  const seaTiles = Math.round(fog.length / 6);
  const bountyTiles = fog.length > 0 ? Math.min(2, fog.length - seaTiles) : 0;
  const stack = rng.shuffle([...tiles({ sea: seaTiles, bounty: bountyTiles }), ...plain(fog.length - seaTiles - bountyTiles, rng)]);
  fog.forEach((h, i) => terrain.set(key2(...h), stack[i]));
  const shown = [...home, ...islets];
  const numbered2 = shown.filter((h) => terrain.get(key2(...h)) !== "desert");
  const numbers = placeNumbers(rng, numbered2, discsFor(numbered2.length), bounty);
  const pool = rng.shuffle(discsFor(fog.filter((h) => terrain.get(key2(...h)) !== "sea").length));
  const land2 = [...shown, ...fog];
  const taken = new Set(land2.map((h) => key2(...h)));
  const sea2 = [...new Map([...seaAround(land2), ...open2.filter((h) => !taken.has(key2(...h)))].map((h) => [key2(...h), h])).values()].sort(byRow);
  const [cx, cz] = home.reduce(([x, z], h) => {
    const [hx, hz] = hexCenter(...h);
    return [x + hx / home.length, z + hz / home.length];
  }, [0, 0]);
  const far = (h) => Math.round(Math.hypot(hexCenter(...h)[0] - cx, hexCenter(...h)[1] - cz) * 1e3);
  const furthest = Math.max(...sea2.map(far));
  const outer = sea2.filter((h) => far(h) === furthest);
  const hex = (h) => {
    const num = numbers.get(key2(...h));
    return { q: h[0], r: h[1], terrain: terrain.get(key2(...h)) ?? "sea", numbers: num === void 0 ? [] : [num] };
  };
  const sorted2 = home.slice().sort(byRow);
  const ports = harbourTypes(rng, harbours).map((type) => ({ q: sorted2[0][0], r: sorted2[0][1], side: 0, type }));
  const hidden = fog.slice().sort(byRow);
  const spec = {
    hexes: [...sorted2, ...isles.flatMap((i) => i.slice().sort(byRow)), ...hidden, ...sea2].map(hex),
    ports,
    home: sorted2[0]
  };
  if (isles.length > 0 || fog.length > 0) spec.corsair = outer[rng.int(outer.length)];
  const objectives = [];
  if (isles.length > 0) objectives.push({ id: "firstLanding" });
  if (fog.length > 0) objectives.push({ id: "fog", hexes: hidden, numbers: pool });
  if (objectives.length) spec.objectives = objectives;
  return spec;
}
function wildIsland(_options, rng) {
  const SIZE = 19;
  const RADIUS = 3;
  for (let tries = 0; tries < 200; tries++) {
    const land2 = new Map([[key2(0, 0), [0, 0]], ...neighbors([0, 0]).map((h) => [key2(...h), h])]);
    while (land2.size < SIZE) {
      const options = /* @__PURE__ */ new Map();
      for (const h of land2.values()) {
        for (const n of neighbors(h)) {
          const k = key2(...n);
          if (!land2.has(k) && distance(n, [0, 0]) <= RADIUS && neighbors(n).filter((m) => land2.has(key2(...m))).length >= 2) options.set(k, n);
        }
      }
      const pick2 = [...options.values()].sort(byRow)[rng.int(options.size)];
      land2.set(key2(...pick2), pick2);
    }
    const cells = [...land2.values()];
    const inland = cells.filter((h) => neighbors(h).every((n) => land2.has(key2(...n)))).length;
    if (SIZE - inland < 12 || SIZE - inland > 15 || inland < 4 || enclosed(land2, RADIUS)) continue;
    return fromCells({ home: cells.sort(byRow), islets: [], fog: [], sea: [] }, 9, rng);
  }
  throw new Error("No wild island grew to shape.");
}
function enclosed(land2, radius) {
  const water = hexagon(radius + 1).filter((h) => !land2.has(key2(...h)));
  const open2 = new Set(water.filter((h) => distance(h, [0, 0]) === radius + 1).map((h) => key2(...h)));
  const stack = [...open2].map((k) => water.find((h) => key2(...h) === k));
  while (stack.length > 0) {
    for (const n of neighbors(stack.pop())) {
      const k = key2(...n);
      if (!open2.has(k) && !land2.has(k) && distance(n, [0, 0]) <= radius + 1) {
        open2.add(k);
        stack.push(n);
      }
    }
  }
  return water.some((h) => !open2.has(key2(...h)));
}

// third_party/hexplorers/engine/maps/deal.ts
var DEAL_SALT = 1835102254;
var classic = (options, rng) => classicSpec(options.layout === "beginner" ? beginnerLayout() : randomLayout(rng, options.numberPlacement));
var GROWN = { classic, archipelago, wild: wildIsland };
function outline(options, rng) {
  const grow = GROWN[options.map];
  if (grow) return grow(options, rng);
  const drawn = DRAWN[options.map];
  if (!drawn) throw new Error(`There's no map called ${options.map}.`);
  return drawnMap(drawn, options, rng);
}
function dealSpec(options, rngKey) {
  const rng = rngKey !== void 0 ? new KeyedRng(rngKey, 0, STREAM.deal) : new Rng(seedFrom(options.seed ^ DEAL_SALT));
  const shape = (spec2, skip = /* @__PURE__ */ new Set()) => {
    for (const id of options.modules) if (!skip.has(id)) MODULES[id].hooks?.shapeMap?.(spec2, options, rng);
  };
  const fixed = options.map === "custom" || options.map === "classic" && (options.layout === "beginner" || options.modules.length === 0);
  if (fixed) {
    const spec2 = options.map === "custom" ? customSpec(options.custom, rng, options.modules.includes("sea")) : classic(options, rng);
    const own2 = options.map === "custom" ? carried(options.custom) : /* @__PURE__ */ new Set();
    if (options.modules.some((id) => !own2.has(id) && MODULES[id].hooks?.shapeMap)) {
      shape(spec2, own2);
      partReds(spec2);
    }
    return spec2;
  }
  const spec = outline(options, rng);
  shape(spec);
  partReds(spec);
  if (homeIslands(spec).length === 1) placeHarbours(spec, rng);
  anneal(spec, options.modules, rng);
  return spec;
}

// third_party/hexplorers/engine/maps/features.ts
var sorted = (xs) => [...xs].sort((a, b) => a - b).join(",");
function missingFeatures(board, modules) {
  const out = [];
  const onHome2 = (h) => isLand(board.hexes[h].terrain) && board.islands[board.hexes[h].island]?.home === true;
  const onCoast = (h) => board.hexes[h].edges.some((e) => board.edges[e].coastal);
  if (modules.includes("fisheries")) {
    const lakes = board.hexes.filter((h) => h.terrain === "lake");
    if (lakes.length !== 1) out.push(`Fisheries needs one lake, and the board has ${lakes.length}`);
    for (const lake of lakes) {
      if (!onHome2(lake.id)) out.push(`Fisheries' lake (hex ${lake.id}) is off the home island`);
      if (sorted(lake.numbers) !== "2,3,11,12") out.push(`Fisheries' lake (hex ${lake.id}) bears ${lake.numbers.join("/")}, not 2, 3, 11 and 12`);
    }
    const grounds = board.hexes.filter((h) => h.terrain === "sea" && h.numbers.length > 0);
    if (grounds.length !== 6) out.push(`Fisheries needs six fishing grounds, and the board has ${grounds.length}`);
    else if (sorted(grounds.flatMap((g) => g.numbers)) !== "4,5,6,8,9,10") out.push("Fisheries\u2019 grounds should bear 4, 5, 6, 8, 9 and 10");
    for (const g of grounds) if (!g.neighbors.some((n) => isLand(board.hexes[n].terrain))) out.push(`Fishing ground ${g.id} touches no land`);
  }
  if (modules.includes("oil")) {
    const wells = board.hexes.filter((h) => h.well);
    if (wells.length !== 3) out.push(`Oil needs three wells, and the board has ${wells.length}`);
    for (const w of wells) if (!onHome2(w.id)) out.push(`Oil's well on hex ${w.id} is off the home island`);
  }
  if (modules.includes("rivers")) {
    const rivers2 = board.features.rivers ?? [];
    if (rivers2.length !== 2) out.push(`Rivers needs two rivers, and the board has ${rivers2.length}`);
    rivers2.forEach((river, i) => {
      const hexes = river.hexes;
      if (hexes.some((h) => !onHome2(h))) out.push(`River ${i} leaves the home island`);
      if (hexes.some((h, j) => j > 0 && !board.hexes[hexes[j - 1]].neighbors.includes(h))) out.push(`River ${i} doesn't run through neighbouring hexes`);
      const mouth = hexes[hexes.length - 1];
      if (board.hexes[mouth].terrain !== "swamp") out.push(`River ${i} ends on ${board.hexes[mouth].terrain}, not a swamp`);
      const site = river.bridgeSites[river.bridgeSites.length - 1];
      if (river.bridgeSites.length !== hexes.length || !board.edges[site].coastal) out.push(`River ${i}'s mouth doesn't meet the sea`);
    });
    if (rivers2.length === 2 && rivers2[0].hexes.some((a) => rivers2[1].hexes.some((b) => a === b || board.hexes[a].neighbors.includes(b)))) out.push("The two rivers touch");
  }
  if (modules.includes("caravans")) {
    const oasis = board.features.oasis;
    if (!oasis) out.push("Wagon Trains needs an oasis");
    else {
      if (board.hexes[oasis.hex].terrain !== "oasis") out.push(`Wagon Trains' oasis (hex ${oasis.hex}) is ${board.hexes[oasis.hex].terrain}`);
      if (!onHome2(oasis.hex)) out.push("Wagon Trains' oasis is off the home island");
      if (oasis.origins.length !== 3) out.push(`Wagon Trains' oasis has ${oasis.origins.length} train origins, not three`);
    }
  }
  if (modules.includes("invasion")) {
    const castle = board.features.castle;
    if (castle === void 0) out.push("Invasion needs a castle");
    else {
      if (board.hexes[castle].terrain !== "castle") out.push(`Invasion's castle (hex ${castle}) is ${board.hexes[castle].terrain}`);
      if (!onHome2(castle) || !onCoast(castle)) out.push("Invasion's castle isn't on the home island's coast");
    }
  }
  return out;
}

// third_party/hexplorers/engine/maps/stored.ts
var TERRAINS2 = new Set(Object.keys(TERRAIN_RESOURCE));
var PORTS = /* @__PURE__ */ new Set([...RESOURCES, "any"]);
var OBJECTIVES = /* @__PURE__ */ new Set(["firstLanding", "fog"]);
var isInt = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
var isNumber = (x) => isInt(x, 2, 12) && x !== 7;
var isCoord = (x) => Array.isArray(x) && x.length === 2 && isInt(x[0], -MAX_REACH, MAX_REACH) && isInt(x[1], -MAX_REACH, MAX_REACH);
var key5 = ([q, r]) => `${q},${r}`;
function boardProblems(x) {
  if (!x || typeof x !== "object") return ["The board is missing"];
  const b = x;
  if (!Array.isArray(b.hexes) || b.hexes.length === 0 || b.hexes.length > MAX_HEXES) return ["The board has no hexes"];
  const out = [];
  const terrain = /* @__PURE__ */ new Map();
  for (const h of b.hexes) {
    if (!h || typeof h !== "object" || !isCoord([h.q, h.r]) || !TERRAINS2.has(h.terrain)) return ["The board has a hex it can\u2019t read"];
    if (!Array.isArray(h.numbers) || h.numbers.length > 4 || !h.numbers.every(isNumber)) out.push(`The hex at ${h.q},${h.r} bears numbers no dice can roll`);
    if (h.well !== void 0 && h.well !== true) out.push(`The hex at ${h.q},${h.r} has a well it can\u2019t read`);
    if (terrain.has(key5([h.q, h.r]))) out.push(`Two hexes at ${h.q},${h.r}`);
    terrain.set(key5([h.q, h.r]), h.terrain);
  }
  const land2 = (c) => isCoord(c) && terrain.has(key5(c)) && isLand(terrain.get(key5(c)));
  const lands = [...terrain.values()].filter(isLand).length;
  if (lands === 0) out.push("The board has no land");
  if (lands > MAX_LAND) out.push(`The board has ${lands} land hexes; the island holds at most ${MAX_LAND}`);
  if (!Array.isArray(b.ports) || b.ports.length > 30) out.push("The board\u2019s harbours can\u2019t be read");
  else {
    for (const p of b.ports) {
      if (!p || !land2([p.q, p.r]) || !isInt(p.side, 0, 5) || !PORTS.has(p.type)) {
        out.push("A harbour isn\u2019t on a side of the land");
        continue;
      }
      const facing = terrain.get(key5([p.q + SIDE_DIRS[p.side][0], p.r + SIDE_DIRS[p.side][1]]));
      if (facing !== void 0 && isLand(facing)) out.push(`The harbour at ${p.q},${p.r} faces land`);
    }
  }
  if (b.home !== void 0) {
    const homes = isCoord(b.home) ? [b.home] : Array.isArray(b.home) ? b.home : null;
    if (!homes || homes.length === 0 || homes.length > MAX_HOMES || !homes.every(land2)) out.push("A home island isn\u2019t on land");
  }
  if (b.rivers !== void 0) {
    if (!Array.isArray(b.rivers) || b.rivers.length > MAX_RIVERS) out.push("The rivers can\u2019t be read");
    else {
      for (const rv of b.rivers) {
        const path = rv?.path;
        if (!Array.isArray(path) || path.length === 0 || path.length > MAX_RIVER_LEN || !path.every(land2) || !isInt(rv.mouthSide, 0, 5)) {
          out.push("A river leaves the land");
          continue;
        }
        const next = path.every((c, i) => i === 0 || SIDE_DIRS.some(([dq, dr]) => path[i - 1][0] + dq === c[0] && path[i - 1][1] + dr === c[1]));
        if (!next) out.push("A river doesn\u2019t run through neighbouring hexes");
      }
    }
  }
  for (const [name, at2] of [["castle", b.castle], ["robber", b.robber]]) if (at2 !== void 0 && !land2(at2)) out.push(`The ${name} isn\u2019t on land`);
  if (b.corsair !== void 0 && !(isCoord(b.corsair) && terrain.get(key5(b.corsair)) === "sea")) out.push("The corsair isn\u2019t at sea");
  if (b.oasis !== void 0 && !(b.oasis && land2(b.oasis.at) && Array.isArray(b.oasis.corners) && b.oasis.corners.length === 3 && b.oasis.corners.every((c) => isInt(c, 0, 5)))) out.push("The oasis can\u2019t be read");
  if (b.objectives !== void 0) {
    const ok = Array.isArray(b.objectives) && b.objectives.every((o) => o && OBJECTIVES.has(o.id) && (o.hexes === void 0 || Array.isArray(o.hexes) && o.hexes.every((c) => isCoord(c) && terrain.has(key5(c)))) && (o.numbers === void 0 || Array.isArray(o.numbers) && o.numbers.every(isNumber)));
    if (!ok) out.push("The board\u2019s objectives can\u2019t be read");
  }
  if (b.keepOrder !== void 0 && typeof b.keepOrder !== "boolean") out.push("The board\u2019s order can\u2019t be read");
  return out;
}

// third_party/hexplorers/engine/setup.ts
var DEFAULT_OPTIONS = {
  playerCount: 4,
  victoryPoints: 10,
  layout: "random",
  numberPlacement: "spiral",
  seed: 1,
  friendlyRobber: false,
  eventDeck: false,
  rules: RULES_VERSION,
  modules: [],
  moduleRules: {},
  map: "classic",
  knobs: {}
};
function validateOptions(o) {
  const bad = (what) => {
    throw new Error(`Invalid game option: ${what}.`);
  };
  if (!Number.isInteger(o.victoryPoints) || o.victoryPoints < MIN_VICTORY_POINTS || o.victoryPoints > MAX_VICTORY_POINTS) bad(`victoryPoints ${o.victoryPoints}`);
  if (o.layout !== "beginner" && o.layout !== "random") bad(`layout ${String(o.layout)}`);
  if (o.numberPlacement !== "spiral" && o.numberPlacement !== "balanced") bad(`numberPlacement ${String(o.numberPlacement)}`);
  if (!Number.isInteger(o.seed) || o.seed < 0 || o.seed > 4294967295) bad(`seed ${o.seed}`);
  if (typeof o.friendlyRobber !== "boolean") bad("friendlyRobber");
  if (typeof o.eventDeck !== "boolean") bad("eventDeck");
  if (!Number.isInteger(o.rules) || o.rules < 1 || o.rules > RULES_VERSION) bad(`rules ${o.rules}`);
  if (!Array.isArray(o.modules) || o.modules.some((m) => !MODULE_IDS.includes(m))) bad(`modules ${String(o.modules)}`);
  const canonical = MODULE_IDS.filter((m) => o.modules.includes(m));
  if (canonical.length !== o.modules.length || canonical.some((m, i) => o.modules[i] !== m)) bad(`modules out of order: ${o.modules.join(",")}`);
  for (const id of o.modules) {
    const m = MODULES[id];
    for (const r of m.requires ?? []) if (!o.modules.includes(r)) bad(`${id} needs ${r}`);
    for (const x of m.excludes ?? []) if (o.modules.includes(x)) bad(`${id} and ${x} can't share a game`);
  }
  if (!o.moduleRules || typeof o.moduleRules !== "object" || Array.isArray(o.moduleRules)) bad("moduleRules");
  for (const [id, v] of Object.entries(o.moduleRules)) {
    if (!o.modules.includes(id)) bad(`moduleRules for ${id}, which isn't in play`);
    if (!Number.isInteger(v) || v < 1 || v > MODULES[id].rulesVersion) bad(`moduleRules ${id} ${v}`);
  }
  for (const id of o.modules) if (o.moduleRules[id] === void 0) bad(`moduleRules missing ${id}`);
  if (o.map !== "custom" && !(o.map in MAP_INFO)) bad(`map ${String(o.map)}`);
  if (o.map === "custom" !== (o.custom !== void 0)) bad('custom: a custom map comes with map "custom", and only then');
  if (o.custom !== void 0) {
    const parsed = parseCustomMap(o.custom);
    if (!parsed) bad("custom: not a map");
    const problems = structuralProblems(parsed);
    if (problems.length > 0) bad(`custom: ${problems[0]}`);
  }
  if (o.layout === "beginner" && o.map !== "classic") bad("layout: the beginner set-up is the classic island's");
  if (o.board !== void 0) {
    const problems = boardProblems(o.board);
    if (problems.length > 0) bad(`board: ${problems[0]}`);
  }
  if (!o.knobs || typeof o.knobs !== "object") bad("knobs");
  for (const [k, v] of Object.entries(o.knobs)) {
    if (!(k in KNOB_TYPES) || typeof v !== KNOB_TYPES[k]) bad(`knob ${k}`);
  }
  if (o.rng !== void 0 && o.rng !== "mulberry32" && o.rng !== "chacha20") bad(`rng ${String(o.rng)}`);
  if (o.rng === "chacha20" && o.rules < 3) bad("rng: a chacha20 game plays rules 3 or later");
}
function checkSecret(o, secret) {
  const bad = (what) => {
    throw new Error(`Invalid game secret: ${what}.`);
  };
  if (o.rng === "chacha20" ? !isKey(secret?.rngKey) : secret?.rngKey !== void 0) bad(o.rng === "chacha20" ? "a chacha20 game needs its key (64 hex digits)" : "only a chacha20 game takes a key");
}
function normalizeColors(players) {
  const used = /* @__PURE__ */ new Set();
  const out = players.map((p) => ({ ...p }));
  for (const p of out) {
    if (p.color && !used.has(p.color)) used.add(p.color);
    else p.color = "";
  }
  for (const p of out) {
    if (!p.color) {
      const c = PLAYER_COLORS.find((x) => !used.has(x));
      p.color = c;
      used.add(c);
    }
  }
  return out;
}
var BEGINNER_V1 = { positions: BEGINNER_POSITIONS_V1, seats3: [0, 1, 3], seats4: [0, 1, 2, 3] };
var BEGINNER_V2 = { positions: BEGINNER_POSITIONS_V2, seats3: [0, 1, 3], seats4: [0, 1, 2, 3] };
var beginnerRotation = (seed, players) => (seedFrom(seed ^ 795561501) >>> 0) % players;
var beginnerSet = (rules) => rules >= 2 ? BEGINNER_V2 : BEGINNER_V1;
function currentModuleRules(o) {
  if (!Array.isArray(o.modules) || !o.moduleRules || typeof o.moduleRules !== "object" || Array.isArray(o.moduleRules)) return o.moduleRules;
  const out = { ...o.moduleRules };
  for (const id of o.modules) if (id in MODULES && out[id] === void 0) out[id] = MODULES[id].rulesVersion;
  return out;
}
function gameOptions(players, opts) {
  const given = Object.fromEntries(Object.entries(opts).filter(([, v]) => v !== void 0));
  const options = { ...DEFAULT_OPTIONS, ...given, playerCount: players };
  options.moduleRules = currentModuleRules(options);
  if (players < 3 || players > 4) throw new Error("A game has 3 or 4 players.");
  validateOptions(options);
  return options;
}
function createGame(setups, opts = {}, secret) {
  const options = gameOptions(setups.length, opts);
  checkSecret(options, secret);
  const rng = setupRng(options, secret?.rngKey);
  const spec = options.board ? JSON.parse(JSON.stringify(options.board)) : dealSpec(options, secret?.rngKey);
  const board = buildBoard(spec);
  const missing = missingFeatures(board, options.modules);
  if (missing.length > 0) throw new Error(`The ${options.map === "custom" ? options.custom.name : options.map} map is missing what its modules need: ${missing.join("; ")}.`);
  const normalized = normalizeColors(setups);
  const players = normalized.map((p, id) => ({
    id,
    name: p.name,
    color: p.color,
    isBot: p.isBot,
    hand: emptyCards(),
    coins: 0,
    devCards: [],
    playedKnights: 0,
    playedDevCards: [],
    settlementsLeft: PIECES.settlements,
    citiesLeft: PIECES.cities,
    roadsLeft: PIECES.roads,
    longestRoad: 0
  }));
  const devDeck = [];
  for (const [type, n2] of Object.entries(DEV_DECK)) for (let i = 0; i < n2; i++) devDeck.push(type);
  rng.shuffle(devDeck);
  const events = [];
  const rounds = [];
  let contenders = players.map((p) => p.id);
  while (contenders.length > 1) {
    const round = contenders.map((pid) => ({ player: pid, dice: [rng.die(), rng.die()] }));
    rounds.push(round);
    const best = Math.max(...round.map((x) => x.dice[0] + x.dice[1]));
    contenders = round.filter((x) => x.dice[0] + x.dice[1] === best).map((x) => x.player);
  }
  const firstPlayer = contenders[0];
  events.push({ type: "firstPlayerChosen", player: firstPlayer, rolls: rounds });
  const n = players.length;
  const setupOrder = [];
  for (let i = 0; i < n; i++) setupOrder.push((firstPlayer + i) % n);
  for (let i = n - 1; i >= 0; i--) setupOrder.push((firstPlayer + i) % n);
  const state2 = {
    version: 1,
    options,
    board,
    players,
    buildings: board.vertices.map(() => null),
    routes: board.edges.map(() => null),
    robberHex: board.features.robber ?? board.desertHex,
    bank: fullBank(),
    devDeck,
    phase: "setupSettlement",
    resumePhase: null,
    currentPlayer: setupOrder[0],
    firstPlayer,
    turn: 0,
    setupRound: 1,
    setupIndex: 0,
    setupOrder,
    lastSetupSettlement: null,
    dice: null,
    hasRolled: false,
    devCardPlayedThisTurn: false,
    pendingDiscards: {},
    stealCandidates: [],
    freeRoadsLeft: 0,
    longestRoadHolder: null,
    largestArmyHolder: null,
    trade: null,
    nextTradeId: 1,
    winner: null,
    rngState: rng.state,
    tracker: emptyTracker(players.length),
    seq: 0,
    undo: null,
    pending: [],
    coinBuys: 0,
    endStep: 0,
    wardens: [],
    ext: {}
  };
  if (secret?.rngKey !== void 0) state2.rngKey = secret.rngKey;
  for (const id of options.modules) MODULES[id].init?.(state2, rng);
  state2.rngState = rng.state;
  if (options.layout === "beginner") {
    const ctx = new Ctx(state2);
    const set = beginnerSet(options.rules);
    const seats = players.length === 3 ? set.seats3 : set.seats4;
    const turn2 = options.rules >= 2 ? beginnerRotation(options.seed, players.length) : 0;
    for (const p of players) {
      set.positions[seats[(p.id + turn2) % players.length]].forEach((pos, i) => {
        const placeOf = ([row, col]) => {
          const [q, r] = rowColToAxial(row, col);
          const h = hexAt(board, q, r);
          if (!h) throw new Error(`The beginner layout's starting places aren't on the ${options.map} map.`);
          return h.id;
        };
        const hexIds = pos.settle.map(placeOf);
        const vertex = vertexBetween(board, hexIds);
        const [ra, rb] = pos.road.map(placeOf);
        const edge = edgeBetween(board, ra, rb);
        let kind = "settlement";
        if (i === 1) for (const id of options.modules) kind = MODULES[id].hooks?.setupSecondKind?.(state2) ?? kind;
        state2.buildings[vertex] = { owner: p.id, kind };
        state2.routes[edge] = { owner: p.id, kind: "road", builtTurn: 0 };
        if (kind === "city") p.citiesLeft--;
        else p.settlementsLeft--;
        p.roadsLeft--;
        events.push({ type: "setupSettlementPlaced", player: p.id, vertex });
        events.push({ type: "setupRoadPlaced", player: p.id, edge });
        if (i === 1) {
          const grants = [];
          for (const h of board.vertices[vertex].hexes) {
            const res = TERRAIN_RESOURCE[board.hexes[h].terrain];
            if (res && state2.bank[res] > 0) {
              state2.bank[res]--;
              p.hand[res]++;
              grants.push({ hex: h, resource: res });
            }
          }
          events.push({ type: "startingResources", player: p.id, vertex, grants });
          for (const id of options.modules) MODULES[id].hooks?.startingGrants?.(ctx, p.id, vertex);
        }
      });
    }
    events.push(...ctx.events);
    state2.rngState = ctx.rng.state;
    for (const p of players) p.longestRoad = longestRoadFor(state2, p.id);
    state2.phase = "roll";
    state2.turn = 1;
    state2.currentPlayer = firstPlayer;
    state2.setupIndex = setupOrder.length;
    state2.setupRound = 2;
    events.push({ type: "turnStarted", player: firstPlayer, turn: 1 });
  }
  trackEvents(state2, events);
  return { state: state2, events };
}

// third_party/hexplorers/engine/view.ts
function redactState(state2, viewer) {
  const s = cloneState(state2);
  if (s.trade) s.trade.readiness = tradeReadiness(state2);
  s.options = publicOptions(s.options);
  delete s.rngKey;
  s.devDeck = s.devDeck.map(() => "knight");
  s.rngState = 0;
  if (s.eventCards) s.eventCards = s.eventCards.map(() => 0);
  s.tracker = redactTracker(state2, viewer);
  const hidden = trackedKinds(state2);
  for (const p of s.players) {
    if (p.id === viewer) continue;
    let total = 0;
    for (const k of hidden) {
      total += p.hand[k];
      p.hand[k] = 0;
    }
    p.hand.ore = total;
    p.devCards = p.devCards.map((c) => ({ type: "knight", boughtTurn: c.boughtTurn === s.turn ? s.turn : 0 })).sort((a, b) => a.boughtTurn - b.boughtTurn);
  }
  for (const m of modulesOf(s)) m.hooks?.redact?.(s, viewer);
  if (s.undo) s.undo = { player: s.undo.player, before: redactState(s.undo.before, viewer) };
  return s;
}
var publicOptionsOf = /* @__PURE__ */ new WeakMap();
function publicOptions(o) {
  const keyed2 = o.rng === "chacha20";
  if ((keyed2 || o.seed === 0) && o.board === void 0) return o;
  let p = publicOptionsOf.get(o);
  if (!p) {
    const { board: _carried, ...rest } = o;
    publicOptionsOf.set(o, p = { ...rest, seed: keyed2 ? o.seed : 0 });
  }
  return p;
}

// third_party/hexplorers/engine/visibility.ts
function omit(e, ...keys) {
  const o = { ...e };
  for (const k of keys) delete o[k];
  return o;
}
var own = (field, who) => (e, viewer) => viewer !== null && who(e).includes(viewer) ? e : omit(e, field);
var VISIBILITY = {
  // ---------------------------------------------------------------- the base game
  firstPlayerChosen: "public",
  setupSettlementPlaced: "public",
  setupRoadPlaced: "public",
  startingResources: "public",
  turnStarted: "public",
  diceRolled: "public",
  production: "public",
  noProduction: "public",
  discardRequired: "public",
  // Discards are face up (R8): the card tracker counts them as public knowledge, and the client
  // shows them face up to everyone.
  discarded: "public",
  robberMoved: "public",
  // Only the thief and the victim know the card taken, unless it was named (oil, openly).
  stolen: (e, viewer) => e.named || viewer === e.thief || viewer === e.victim ? e : omit(e, "resource"),
  nothingToSteal: "public",
  roadBuilt: "public",
  settlementBuilt: "public",
  cityBuilt: "public",
  devCardBought: own("card", (e) => [e.player]),
  devCardPlayed: "public",
  // (Hoarder reveals what each hand held of the kind: by rule.)
  monopoly: "public",
  invention: "public",
  bankTraded: "public",
  tradeOffered: "public",
  tradeResponded: "public",
  tradeCountered: "public",
  tradeExecuted: "public",
  tradeCancelled: "public",
  longestRoadChanged: "public",
  largestArmyChanged: "public",
  freeRoadsFinished: "public",
  turnEnded: "public",
  undone: "public",
  coins: "public",
  coinTraded: "public",
  // Moves in the open: costs, picks from the supply, gifts, tribute, barter, Corner Market, Cartel
  // (a secret move, a theft, is a `stolen` instead).
  cardsMoved: "public",
  gameWon: "public",
  gameLost: "public",
  // ---------------------------------------------------------------- Sea Lanes
  "sea/shipBuilt": "public",
  "sea/shipMoved": "public",
  "sea/corsairMoved": "public",
  "sea/bountyOwed": "public",
  "sea/bountyPicked": "public",
  "sea/firstLanding": "public",
  // (A face-down hex turned up: everyone sees it, and the number it took.)
  "sea/hexRevealed": "public",
  // ---------------------------------------------------------------- Guilds
  "guilds/eventDie": "public",
  "guilds/drew": own("card", (e) => [e.player]),
  "guilds/shown": "public",
  "guilds/improved": "public",
  "guilds/seat": "public",
  "guilds/played": "public",
  // (Put back face down: the event never says which.)
  "guilds/ventureDiscarded": "public",
  "guilds/trader": "public",
  "guilds/charter": "public",
  "guilds/lit": "public",
  "guilds/numbersSwapped": "public",
  "guilds/routeRemoved": "public",
  "guilds/raiderCaptured": "public",
  "guilds/ventureTaken": own("card", (e) => [e.thief, e.victim]),
  // ---------------------------------------------------------------- Garrisons
  "garrisons/recruited": "public",
  "garrisons/promoted": "public",
  "garrisons/mustered": "public",
  "garrisons/wall": "public",
  "garrisons/marched": "public",
  "garrisons/displaced": "public",
  "garrisons/retreated": "public",
  "garrisons/removed": "public",
  "garrisons/chased": "public",
  "garrisons/placed": "public",
  // ---------------------------------------------------------------- the raider fleet
  "fleet/advanced": "public",
  "fleet/attack": "public",
  "fleet/pillaged": "public",
  "fleet/ransomed": "public",
  "fleet/token": "public",
  // (The ventures the tied draw come as guilds/drew, each for its drawer's eyes.)
  "fleet/tied": "public",
  "fleet/blockersIn": "public",
  // ---------------------------------------------------------------- Invasion
  "invasion/landed": "public",
  "invasion/supplyEmpty": "public",
  "invasion/prisonersTraded": "public",
  "invasion/bought": "public",
  // (A muster card is played the moment it's drawn: face up.)
  "invasion/drew": "public",
  "invasion/wardenRaised": "public",
  "invasion/captured": "public",
  "invasion/raidersLed": "public",
  "invasion/marched": "public",
  "invasion/displaced": "public",
  "invasion/retreated": "public",
  "invasion/halted": "public",
  "invasion/battle": "public",
  "invasion/losses": "public",
  // ---------------------------------------------------------------- Rivers
  "rivers/bridgeBuilt": "public",
  "rivers/wealthChanged": "public",
  // ---------------------------------------------------------------- Wagon Trains (bids are face up)
  "caravans/auctionOpened": "public",
  "caravans/auctionSkipped": "public",
  "caravans/bid": "public",
  "caravans/passed": "public",
  "caravans/voted": "public",
  "caravans/toPlace": "public",
  "caravans/bidsPaid": "public",
  "caravans/wagonPlaced": "public",
  // ---------------------------------------------------------------- Fisheries
  "fisheries/drew": own("value", (e) => [e.player]),
  "fisheries/bootDrawn": "public",
  "fisheries/reshuffled": "public",
  "fisheries/supplyEmpty": "public",
  "fisheries/full": "public",
  // (A token returned is turned face up; tokens spent are paid face up.)
  "fisheries/swapped": "public",
  "fisheries/spent": "public",
  "fisheries/blockerRemoved": "public",
  "fisheries/took": "public",
  // (A free development card: its kind is the taker's secret, as when one is bought.)
  "fisheries/card": own("card", (e) => [e.player]),
  "fisheries/bootPassed": "public",
  // ---------------------------------------------------------------- Oil (all face up)
  "oil/produced": "public",
  "oil/startingOil": "public",
  "oil/burned": "public",
  "oil/foundryBuilt": "public",
  "oil/sequestered": "public",
  "oil/stewardChanged": "public",
  "oil/monopoly": "public",
  "oil/invention": "public",
  "oil/disaster": "public",
  "oil/flood": "public",
  "oil/polluted": "public",
  "oil/wellPolluted": "public",
  "oil/spared": "public",
  "oil/islandLost": "public",
  // ---------------------------------------------------------------- the Almanac
  // (The card drawn for the roll is turned face up; gifts and takings are moves in the open.)
  "almanac/drawn": "public",
  "almanac/newYear": "public",
  "almanac/nothing": "public",
  "almanac/took": "public",
  "almanac/gave": "public",
  "almanac/cracked": "public",
  "almanac/repaired": "public",
  "almanac/robberFled": "public",
  "almanac/corsairFled": "public",
  // ---------------------------------------------------------------- Port Captain
  "harbourmaster/changed": "public"
};
function eventsFor(events, viewer) {
  return events.map((e) => {
    const rule = VISIBILITY[e.type];
    if (rule === "public") return e;
    if (rule === void 0) return { type: e.type };
    return rule(e, viewer);
  });
}

// third_party/hexplorers/engine/ai/setup.ts
function spotInfo(ctx, v) {
  const s = ctx.s;
  const pips = emptyCards();
  const numbers = [];
  let value = 0;
  for (const h of s.board.vertices[v].hexes) {
    const hex = s.board.hexes[h];
    const r = TERRAIN_RESOURCE[hex.terrain];
    const nums = numbersOf(s, hex);
    if (!r || nums.length === 0) continue;
    const p = hexPips(s, hex);
    pips[r] += p;
    numbers.push(...nums);
    value += p * ctx.resVal[r];
  }
  value += moduleSpotValue(ctx, v);
  return { pips, numbers, value };
}
function ownSettlements(ctx) {
  const out = [];
  ctx.s.buildings.forEach((b, v) => {
    if (b && b.owner === ctx.me) out.push(v);
  });
  return out;
}
function setupScore(ctx, v, existing) {
  const s = ctx.s;
  const info = spotInfo(ctx, v);
  const combined = existing ? RESOURCES.map((r) => existing.pips[r] + info.pips[r]) : RESOURCES.map((r) => info.pips[r]);
  const has2 = (r) => combined[RESOURCES.indexOf(r)] > 0;
  const distinctHere = RESOURCES.filter((r) => info.pips[r] > 0).length;
  let score = info.value;
  if (!existing) {
    score += ctx.prof.setupDiversity * distinctHere;
    if (info.pips.brick > 0 && info.pips.wood > 0) score += 0.5 * ctx.prof.setupBrickWood;
    if (info.pips.wheat > 0 && info.pips.ore > 0) score += 0.6 * ctx.prof.setupWheatOre;
  } else {
    const before = RESOURCES.filter((r) => existing.pips[r] > 0).length;
    const after = RESOURCES.filter((r) => has2(r)).length;
    score += (ctx.prof.setupDiversity + 0.1) * (after - before) + 0.2 * distinctHere;
    score += has2("brick") && has2("wood") ? ctx.prof.setupBrickWood : -0.6 * ctx.prof.setupBrickWood;
    if (has2("wheat") && has2("ore")) score += ctx.prof.setupWheatOre;
    score -= 0.35 * (RESOURCES.length - after);
    if (info.pips.brick > 0) score += 0.15;
    if (info.pips.wood > 0) score += 0.15;
    for (const n of info.numbers) if (existing.numbers.includes(n)) score -= 0.25;
  }
  const port = s.board.vertices[v].port;
  const totalCombined = combined.reduce((a, b) => a + b, 0);
  if (port === "any") score += ctx.prof.setupAnyPort + 0.03 * totalCombined;
  else if (port) {
    const own2 = combined[RESOURCES.indexOf(port)];
    score += own2 >= 4 ? 0.12 * own2 : 0.1;
  }
  if (ctx.prof.setupLookahead > 0) {
    let best = 0;
    for (const u of s.board.vertices[v].neighbors) {
      for (const w of s.board.vertices[u].neighbors) {
        if (w === v || s.board.vertices[v].neighbors.includes(w)) continue;
        if (!satisfiesDistanceRule(s, w)) continue;
        best = Math.max(best, spotInfo(ctx, w).value);
      }
    }
    score += ctx.prof.setupLookahead * best;
  }
  return score + 10 * moduleSpotBonus(ctx, v);
}
function pickWeighted(ctx, scored) {
  scored.sort((a, b) => b.score - a.score);
  if (ctx.prof.setupPick === "best" || scored.length === 1) return scored[0].item;
  if (ctx.prof.setupPick === "nearBest") {
    const top2 = scored.filter((x) => x.score >= scored[0].score - 0.4).slice(0, 3);
    return top2[ctx.rng.int(top2.length)].item;
  }
  const top = scored.slice(0, 6);
  const weights = top.map((x) => Math.exp((x.score - top[0].score) / 1.5));
  let t = ctx.rng.next() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < top.length; i++) {
    t -= weights[i];
    if (t <= 0) return top[i].item;
  }
  return top[0].item;
}
function chooseSetupSettlement(ctx) {
  const mine = ownSettlements(ctx);
  const existing = mine.length > 0 ? spotInfo(ctx, mine[0]) : null;
  const scored = legalSetupSettlements(ctx.s).map((v) => ({ item: v, score: setupScore(ctx, v, existing) }));
  return { type: "placeSetupSettlement", vertex: pickWeighted(ctx, scored) };
}
function roadScores(ctx) {
  const s = ctx.s;
  const v = s.lastSetupSettlement;
  return legalSetupRoads(s).map((e) => {
    const ed = s.board.edges[e];
    const u = ed.a === v ? ed.b : ed.a;
    let near = 0;
    let far = 0;
    for (const w of s.board.vertices[u].neighbors) {
      if (w === v) continue;
      if (satisfiesDistanceRule(s, w)) near = Math.max(near, spotInfo(ctx, w).value + (s.board.vertices[w].port ? 0.6 : 0));
      for (const x of s.board.vertices[w].neighbors) {
        if (x === u || !satisfiesDistanceRule(s, x)) continue;
        far = Math.max(far, spotInfo(ctx, x).value);
      }
    }
    const openEdges = s.board.vertices[u].edges.filter((x) => s.routes[x] === null).length;
    return { item: e, score: near + 0.35 * far + 0.2 * openEdges };
  });
}
function chooseSetupRoad(ctx) {
  const scored = roadScores(ctx);
  const best = scored.length > 0 ? Math.max(...scored.map((x) => x.score)) : 0;
  for (const m of modulesOf(ctx.s)) {
    const a = m.bot?.setupRoute?.(ctx, best);
    if (a) return a;
  }
  return { type: "placeSetupRoad", edge: pickWeighted(ctx, scored) };
}

// third_party/hexplorers/engine/ai/index.ts
var MAX_ACTIONS_PER_TURN = 60;
function respond(ctx) {
  if (wantsTrade(ctx)) return { type: "respondTrade", accept: true };
  return proposeCounter(ctx) ?? { type: "respondTrade", accept: false };
}
function pendingDecision(ctx) {
  const s = ctx.s;
  const top = s.pending[s.pending.length - 1];
  if (!top || !top.players.includes(ctx.me)) return null;
  const owner = modulesOf(s).find((m) => top.kind.startsWith(`${m.id}/`));
  if (ctx.prof.moduleSlip > 0 && ctx.rng.next() < ctx.prof.moduleSlip) {
    const legal5 = legalActions(s, ctx.me);
    if (legal5.length > 0) return legal5[ctx.rng.int(legal5.length)];
  }
  return owner?.bot?.pending?.(ctx, top) ?? legalActions(s, ctx.me)[0] ?? null;
}
function moduleWish(ctx, when) {
  if (when !== "freeRoute" && ctx.prof.moduleSkip > 0 && ctx.s.options.modules.length > 0 && ctx.rng.next() < ctx.prof.moduleSkip) return null;
  for (const m of modulesOf(ctx.s)) {
    const a = m.bot?.[when]?.(ctx);
    if (a) return a;
  }
  return null;
}
function decide(ctx) {
  const s = ctx.s;
  if (s.pending.length > 0) return pendingDecision(ctx);
  switch (s.phase) {
    case "setupSettlement":
      return chooseSetupSettlement(ctx);
    case "setupRoad":
      return chooseSetupRoad(ctx);
    case "roll":
      return s.currentPlayer === ctx.me && moduleWish(ctx, "beforeRoll") || rollPhase(ctx);
    case "discard":
      return chooseDiscard(ctx, s.pendingDiscards[ctx.me]);
    case "moveRobber":
      return chooseRobberHex(ctx);
    case "steal":
      return chooseVictim(ctx);
    case "roadBuilding":
      return moduleWish(ctx, "freeRoute") ?? chooseFreeRoad(ctx);
    case "main": {
      if (s.currentPlayer !== ctx.me) return respond(ctx);
      if (s.trade && s.trade.proposer === ctx.me) {
        if (ctx.mem.actionsThisTurn >= MAX_ACTIONS_PER_TURN) return { type: "cancelTrade" };
        return resolveOwnOffer(ctx);
      }
      if (ctx.mem.actionsThisTurn >= MAX_ACTIONS_PER_TURN) return { type: "endTurn" };
      return moduleWish(ctx, "main") ?? mainPhase(ctx);
    }
    default:
      return null;
  }
}
function hasWork(state2, player) {
  if (state2.phase === "gameOver") return false;
  const top = state2.pending[state2.pending.length - 1];
  if (top) return top.players.includes(player);
  if (state2.phase === "endOfTurn") return false;
  if (state2.phase === "discard") return state2.pendingDiscards[player] !== void 0;
  if (state2.currentPlayer === player) return true;
  if (state2.phase !== "main" || !state2.trade) return false;
  const t = state2.trade;
  if (t.proposer === player) return false;
  if (t.to.length > 0 && !t.to.includes(player)) return false;
  return t.responses[player] === void 0 && t.counters[player] === void 0;
}
function actionKey(a) {
  const o = a;
  return Object.keys(o).filter((k) => o[k] !== void 0 && k !== "offer").sort().map((k) => `${k}=${JSON.stringify(o[k])}`).join("|");
}
var validCounts = (rc) => CARDS.every((r) => Number.isInteger(rc[r]) && rc[r] >= 0);
var validTrade = (give, get, hand) => validCounts(give) && validCounts(get) && totalCards(give) > 0 && totalCards(get) > 0 && CARDS.every((r) => give[r] === 0 || get[r] === 0) && hasResources(hand, give);
function isLegal(state2, player, action) {
  const me = state2.players[player];
  if (action.type === "offerTrade") {
    return state2.phase === "main" && state2.currentPlayer === player && validTrade(action.give, action.get, me.hand);
  }
  if (action.type === "counterTrade") {
    const t = state2.trade;
    return state2.phase === "main" && !!t && t.proposer !== player && (t.to.length === 0 || t.to.includes(player)) && validTrade(action.give, action.get, me.hand);
  }
  if (action.type === "discard") {
    const need = state2.pendingDiscards[player];
    return state2.phase === "discard" && need !== void 0 && validCounts(action.resources) && totalCards(action.resources) === need && hasResources(me.hand, action.resources);
  }
  const key6 = actionKey(action);
  return legalActions(state2, player).some((a) => a.type === action.type && actionKey(a) === key6);
}
var SAFE_ORDER = ["endTurn", "rollDice", "skipFreeRoads", "cancelTrade", "respondTrade"];
var TRADE_ANSWERS = /* @__PURE__ */ new Set(["respondTrade", "counterTrade", "acceptTrade", "cancelTrade"]);
function fallback(state2, player) {
  const legal5 = legalActions(state2, player);
  if (legal5.length === 0) return null;
  for (const type of SAFE_ORDER) {
    const a = legal5.find((x) => x.type === type && (x.type !== "respondTrade" || !x.accept));
    if (a) return a;
  }
  return legal5[0];
}
function botDecide(state2, player, memory, difficulty, profile = PROFILES[difficulty]) {
  if (!Number.isInteger(player) || player < 0 || player >= state2.players.length || !hasWork(state2, player)) return null;
  return withMemo(state2, () => decideNow(state2, player, memory, difficulty, profile));
}
function decideNow(state2, player, memory, difficulty, profile) {
  syncTurn(memory, state2.turn);
  const ctx = new BotCtx(state2, player, difficulty, memory, profile);
  let action = decide(ctx);
  if (!action) return null;
  if (!isLegal(state2, player, action)) {
    memory.fallbacks++;
    action = fallback(state2, player);
    if (!action) return null;
  }
  if (state2.options.rng === "chacha20" && state2.trade && TRADE_ANSWERS.has(action.type)) action = { ...action, offer: state2.trade.id };
  if (state2.currentPlayer === player) memory.actionsThisTurn++;
  if (memory.noWinTurn !== void 0 && !SEARCHED.has(action.type)) memory.noWinTurn = void 0;
  if (action.type === "bankTrade") {
    memory.bankTrades++;
    memory.gaveToBank.push(action.give);
    memory.gotFromBank.push(action.get);
  }
  return action;
}

// beach/games/hexrunner/runner.ts
var COLORS = ["red", "blue", "white", "orange"];
function answer2(o) {
  process.stdout.write(JSON.stringify(o) + "\n");
}
function trimmed(state2) {
  state2.undo = null;
  return state2;
}
function handle5(req) {
  switch (req && req.op) {
    case "new": {
      const names = req.names;
      const bots = req.bots;
      const setups = names.map((name, i) => ({ name: String(name), color: COLORS[i], isBot: !!bots[i] }));
      const { state: state2, events } = createGame(setups, {
        victoryPoints: req.points,
        seed: req.seed,
        layout: "random",
        friendlyRobber: true
      });
      if (!req.devCards) state2.devDeck = [];
      return { ok: true, state: trimmed(state2), events };
    }
    case "apply": {
      const r = applyAction(req.state, req.player, req.action);
      if (!r.ok) return { ok: false, error: r.error };
      return { ok: true, state: trimmed(r.state), events: r.events };
    }
    case "view": {
      const viewer = req.player === null ? null : req.player;
      const view = trimmed(redactState(req.state, viewer));
      const legal5 = viewer === null ? [] : legalActions(req.state, viewer);
      return { ok: true, view, legal: legal5 };
    }
    case "events":
      return { ok: true, events: eventsFor(req.events, req.player === null ? null : req.player) };
    case "bot": {
      const memory = req.memory || createBotMemory();
      const action = botDecide(req.state, req.player, memory, "easy");
      return { ok: true, action, memory };
    }
    default:
      return { ok: false, error: "unknown request" };
  }
}
var input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  input += chunk;
});
process.stdin.on("end", () => {
  let out;
  try {
    out = handle5(JSON.parse(input));
  } catch (e) {
    out = { ok: false, error: "the engine could not answer" };
  }
  answer2(out);
});
