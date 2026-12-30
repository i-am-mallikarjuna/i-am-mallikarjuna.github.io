import Cube from './vendor/cubejs';
import {
  CENTER_STICKERS,
  CORNERS,
  EDGE_SLOTS,
  EDGE_STICKERS,
  FACES,
  STICKERS,
  WINGS,
  applyMoves,
  isSolved,
  opposite,
  parseMove,
  sequencePerm,
  simplifyMoves,
  splitMoves,
  symmetricVariants,
  type Perm,
} from './cube4';

// Reduction method: solve the centres, pair the edges, fix 4x4 parity, then finish it like a 3x3.

export type StageId = 'centers' | 'edges' | 'parity' | 'finish';

export interface SolveStage {
  id: StageId;
  title: string;
  moves: string[];
}

export interface SolveResult {
  // scheme[face] is the colour that face ends up with.
  scheme: number[];
  stages: SolveStage[];
}

// A scan that cannot be a real cube; the message is shown to the user.
export class ScanError extends Error {}

const OLL_PARITY = splitMoves("r2 B2 U2 l U2 r' U2 r U2 F2 r F2 l' B2 r2");
const PLL_PARITY = splitMoves('r2 U2 r2 Uw2 r2 Uw2');

// ---- Checking the scan and choosing which colour goes on which face ----

function permutations(items: number[]): number[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((x, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((p) => [x, ...p]));
}

const cyclicKey = (c: number[]) => {
  const i = c.indexOf(Math.min(...c));
  return `${c[i]},${c[(i + 1) % 3]},${c[(i + 2) % 3]}`;
};
const sortedKeys = (keys: string[]) => keys.sort().join('|');

export function findScheme(state: Uint8Array): number[] {
  for (let color = 0; color < 6; color++) {
    const count = state.filter((c) => c === color).length;
    if (count !== 16) throw new ScanError(`Each colour must appear 16 times, but one appears ${count} times.`);
  }
  const scannedCorners = sortedKeys(CORNERS.map((c) => cyclicKey(c.map((i) => state[i]))));
  const wingsOf = (colorAt: (i: number) => number) =>
    [0, 1].map((o) => sortedKeys(WINGS.filter((w) => w.orbit === o).map((w) => w.stickers.map(colorAt).join())));
  const scannedWings = wingsOf((i) => state[i]);

  let cornersMatch = false;
  let best: number[] | null = null;
  let bestCenters = -1;
  for (const scheme of permutations([0, 1, 2, 3, 4, 5])) {
    const colorAt = (i: number) => scheme[STICKERS[i].face];
    if (sortedKeys(CORNERS.map((c) => cyclicKey(c.map(colorAt)))) !== scannedCorners) continue;
    cornersMatch = true;
    const solvedWings = wingsOf(colorAt);
    if (solvedWings[0] !== scannedWings[0] || solvedWings[1] !== scannedWings[1]) continue;
    const centers = CENTER_STICKERS.filter((i) => state[i] === colorAt(i)).length;
    if (centers > bestCenters) {
      best = scheme;
      bestCenters = centers;
    }
  }
  if (!cornersMatch) throw new ScanError("The corner colours don't match a real cube. Check the corner stickers.");
  if (!best) throw new ScanError("The edge colours don't match a real cube. Check the edge stickers.");

  const upDown = [best[0], best[3]];
  const twist = CORNERS.reduce((sum, c) => sum + c.findIndex((i) => upDown.includes(state[i])), 0);
  if (twist % 3) throw new ScanError('One corner looks twisted. Check the corner stickers.');
  return best;
}

// ---- Greedy search ----
// Each step tries setup moves followed by one known move pattern (a "macro"), and keeps the
// shortest try that raises the score. Pieces are tracked as restricted sticker lists to keep it fast.

interface Step {
  tokens: string[];
  perm: Uint8Array;
  axis: number;
  layer: number;
}

function restrict(perm: Perm, stickers: number[]): Uint8Array {
  const pos = new Int16Array(96).fill(-1);
  stickers.forEach((s, k) => (pos[s] = k));
  return Uint8Array.from(stickers, (s) => {
    if (pos[perm[s]] < 0) throw new Error('Move leaves the tracked pieces');
    return pos[perm[s]];
  });
}

function makeStep(tokens: string[], stickers: number[]): Step {
  const first = parseMove(tokens[0]);
  return {
    tokens,
    perm: restrict(sequencePerm(tokens), stickers),
    axis: first.face % 3,
    layer: first.face < 3 ? first.depths[0] : -first.depths[0],
  };
}

const QUARTERS = ['', "'", '2'];
const outerTokens = () => FACES.flatMap((f) => QUARTERS.map((q) => f + q));
const innerTokens = () => FACES.flatMap((f) => QUARTERS.map((q) => f.toLowerCase() + q));

function applyRestricted(state: Uint8Array, perm: Uint8Array): Uint8Array {
  const out = new Uint8Array(perm.length);
  for (let i = 0; i < perm.length; i++) out[i] = state[perm[i]];
  return out;
}

function greedyStep(
  state: Uint8Array,
  setups: Step[],
  macros: Step[],
  score: (s: Uint8Array) => number,
  maxDepth: number,
): { tokens: string[]; state: Uint8Array } | null {
  const current = score(state);
  for (let depth = 0; depth <= maxDepth; depth++) {
    const found: { best: { tokens: string[]; state: Uint8Array; score: number; length: number } | null } = { best: null };
    const path: Step[] = [];
    const visit = (s: Uint8Array) => {
      if (path.length === depth) {
        const candidates = depth > 0 ? [null, ...macros] : macros;
        for (const macro of candidates) {
          const next = macro ? applyRestricted(s, macro.perm) : s;
          const value = score(next);
          const length = depth + (macro ? macro.tokens.length : 0);
          const best = found.best;
          if (value > current && (!best || value > best.score || (value === best.score && length < best.length))) {
            found.best = { tokens: [...path.flatMap((p) => p.tokens), ...(macro?.tokens ?? [])], state: next, score: value, length };
          }
        }
        return;
      }
      const prev = path[path.length - 1];
      for (const move of setups) {
        // Turns on one axis commute, so only try them in one order, and never turn one layer twice in a row.
        if (prev && move.axis === prev.axis && move.layer >= prev.layer) continue;
        path.push(move);
        visit(applyRestricted(s, move.perm));
        path.pop();
      }
    };
    visit(state);
    if (found.best) return found.best;
  }
  return null;
}

// ---- Stage 1: centres ----

let centerTables: { moves: Step[]; macros: Step[] } | null = null;

function getCenterTables() {
  if (centerTables) return centerTables;
  const all = [...outerTokens(), ...innerTokens()];
  const moves = all.map((t) => makeStep([t], CENTER_STICKERS));
  const macros: Step[] = [];
  for (const x of innerTokens()) {
    for (const y of outerTokens()) {
      if (parseMove(x).face % 3 === parseMove(y).face % 3) continue;
      const inv = x.endsWith("'") ? x[0] : x.endsWith('2') ? x : `${x}'`;
      const yInv = y.endsWith("'") ? y[0] : y.endsWith('2') ? y : `${y}'`;
      macros.push(makeStep([x, y, inv], CENTER_STICKERS));
      macros.push(makeStep([x, y, inv, yInv], CENTER_STICKERS));
    }
  }
  centerTables = { moves, macros };
  return centerTables;
}

// Faces in the order they get solved: the fullest centre, its opposite, then the sides so the last two are neighbours.
function centerOrder(state: Uint8Array, scheme: number[]): number[] {
  const count = (f: number) => CENTER_STICKERS.filter((i) => STICKERS[i].face === f && state[i] === scheme[f]).length;
  const byCount = (a: number, b: number) => count(b) - count(a);
  const first = [0, 1, 2, 3, 4, 5].sort(byCount)[0];
  const sides = [0, 1, 2, 3, 4, 5].filter((f) => f !== first && f !== opposite(first)).sort(byCount);
  const third = sides[0];
  const fourth = sides.filter((f) => f !== opposite(third)).sort(byCount)[0];
  return [first, opposite(first), third, fourth, opposite(third), opposite(fourth)];
}

function solveCenters(state: Uint8Array, scheme: number[]): string[] {
  const { moves, macros } = getCenterTables();
  const order = centerOrder(state, scheme);
  const weight = CENTER_STICKERS.map((i) => 5 ** (5 - order.indexOf(STICKERS[i].face)));
  const target = CENTER_STICKERS.map((i) => scheme[STICKERS[i].face]);
  const score = (s: Uint8Array) => {
    let v = 0;
    for (let k = 0; k < 24; k++) if (s[k] === target[k]) v += weight[k];
    return v;
  };
  const goal = weight.reduce((a, b) => a + b, 0);
  let s: Uint8Array = Uint8Array.from(CENTER_STICKERS, (i) => state[i]);
  const tokens: string[] = [];
  while (score(s) < goal) {
    const step = greedyStep(s, moves, macros, score, 2);
    if (!step) throw new Error('Could not solve the centres');
    tokens.push(...step.tokens);
    s = step.state;
  }
  return tokens;
}

// ---- Stage 2: edge pairing ----
// Every macro here keeps the solved centres in place, and the setups only turn outer faces,
// so finished centres and paired edges stay put.

const EDGE_MACROS = [
  "u R U R' F R' F' R u'",
  "u' R U R' F R' F' R u",
  "u2 R U R' F R' F' R u2",
  "d R F' U R' F d'",
  "d' R F' U R' F d",
  OLL_PARITY.join(' '),
];

let edgeTables: { moves: Step[]; macros: Step[]; slots: number[][] } | null = null;

function keepsCenters(tokens: string[]): boolean {
  const perm = sequencePerm(tokens);
  return CENTER_STICKERS.every((i) => STICKERS[perm[i]].face === STICKERS[i].face);
}

function getEdgeTables() {
  if (edgeTables) return edgeTables;
  const pos = new Map(EDGE_STICKERS.map((s, k) => [s, k]));
  const moves = outerTokens().map((t) => makeStep([t], EDGE_STICKERS));
  const macros = EDGE_MACROS.flatMap((m) => symmetricVariants(splitMoves(m)))
    .filter(keepsCenters)
    .map((t) => makeStep(t, EDGE_STICKERS))
    .sort((a, b) => a.tokens.length - b.tokens.length);
  const slots = EDGE_SLOTS.map(({ wings }) => [...wings[0], ...wings[1]].map((s) => pos.get(s)!));
  edgeTables = { moves, macros, slots };
  return edgeTables;
}

function pairedCount(s: Uint8Array, slots: number[][]): number {
  let n = 0;
  for (const [a, b, c, d] of slots) if (s[a] === s[c] && s[b] === s[d]) n++;
  return n;
}

function pairEdges(state: Uint8Array): string[] {
  const { moves, macros, slots } = getEdgeTables();
  const score = (s: Uint8Array) => pairedCount(s, slots);
  let s: Uint8Array = Uint8Array.from(EDGE_STICKERS, (i) => state[i]);
  const tokens: string[] = [];
  while (score(s) < 12) {
    const step = greedyStep(s, moves, macros, score, 3);
    if (!step) throw new Error('Could not pair the edges');
    tokens.push(...step.tokens);
    s = step.state;
  }
  return tokens;
}

// ---- Stage 3: parity and the 3x3 finish ----

let solverReady = false;

// Builds the 3x3 solver's tables; takes a few seconds, so call it early from a worker.
export function initSolver() {
  if (solverReady) return;
  Cube.initSolver();
  solverReady = true;
}

function as3x3(state: Uint8Array, scheme: number[]) {
  const faceOf = new Map(scheme.map((color, face) => [color, face]));
  const at = [0, 1, 3];
  let facelets = '';
  for (let f = 0; f < 6; f++) {
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        facelets += r === 1 && c === 1 ? FACES[f] : FACES[faceOf.get(state[f * 16 + at[r] * 4 + at[c]])!];
      }
    }
  }
  return Cube.fromString(facelets);
}

const oddPermutation = (p: number[]) => {
  let odd = false;
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) if (p[i] > p[j]) odd = !odd;
  return odd;
};

export function solve4x4(facelets: ArrayLike<number>): SolveResult {
  initSolver();
  const start = Uint8Array.from(facelets);
  const scheme = findScheme(start);

  const centers = solveCenters(start, scheme);
  let state = applyMoves(start, centers);
  const edges = pairEdges(state);
  state = applyMoves(state, edges);

  const parity: string[] = [];
  if (as3x3(state, scheme).eo.reduce((a, b) => a + b, 0) % 2) {
    parity.push(...OLL_PARITY);
    state = applyMoves(state, OLL_PARITY);
  }
  const cube = as3x3(state, scheme);
  if (oddPermutation(cube.cp) !== oddPermutation(cube.ep)) {
    parity.push(...PLL_PARITY);
    state = applyMoves(state, PLL_PARITY);
  }

  const finish = splitMoves(as3x3(state, scheme).solve());
  state = applyMoves(state, finish);
  if (!isSolved(state)) throw new Error('Solver check failed');

  const stages: SolveStage[] = [
    { id: 'centers' as const, title: 'Solve the centres', moves: simplifyMoves(centers) },
    { id: 'edges' as const, title: 'Pair up the edges', moves: simplifyMoves(edges) },
    { id: 'parity' as const, title: 'Fix 4x4 parity', moves: simplifyMoves(parity) },
    { id: 'finish' as const, title: 'Finish like a 3x3', moves: simplifyMoves(finish) },
  ].filter((s) => s.moves.length);
  return { scheme, stages };
}
