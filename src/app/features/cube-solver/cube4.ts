// 4x4 cube model. A state is 96 colour ids, face by face in U R F D L B order, 16 stickers per face,
// row by row as the face is seen in the scan: U with B at the top, D with F at the top, the side faces with U at the top.
// Every move permutation is derived from 3D rotations, so no table is written by hand.

export type Vec = [number, number, number];

export const FACES = ['U', 'R', 'F', 'D', 'L', 'B'] as const;
export type FaceName = (typeof FACES)[number];
export const FACE_NORMALS: Vec[] = [
  [0, 1, 0],
  [1, 0, 0],
  [0, 0, 1],
  [0, -1, 0],
  [-1, 0, 0],
  [0, 0, -1],
];
export const opposite = (face: number) => (face + 3) % 6;

export interface Sticker {
  face: number;
  row: number;
  col: number;
  // Cubie centre in doubled coordinates (-3, -1, 1, 3), so every value stays an integer.
  pos: Vec;
  normal: Vec;
}

function cubiePos(face: number, r: number, c: number): Vec {
  switch (face) {
    case 0: return [-3 + 2 * c, 3, -3 + 2 * r];
    case 1: return [3, 3 - 2 * r, 3 - 2 * c];
    case 2: return [-3 + 2 * c, 3 - 2 * r, 3];
    case 3: return [-3 + 2 * c, -3, 3 - 2 * r];
    case 4: return [-3, 3 - 2 * r, -3 + 2 * c];
    default: return [3 - 2 * c, 3 - 2 * r, -3];
  }
}

export const STICKERS: Sticker[] = [];
for (let f = 0; f < 6; f++) {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      STICKERS.push({ face: f, row: r, col: c, pos: cubiePos(f, r, c), normal: FACE_NORMALS[f] });
    }
  }
}

const key = (p: Vec, n: Vec) => `${p}|${n}`;
const STICKER_INDEX = new Map(STICKERS.map((s, i) => [key(s.pos, s.normal), i]));

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// A quarter turn clockwise, looking at the face along its outward normal n.
function quarter(v: Vec, n: Vec): Vec {
  const c = cross(n, v);
  const d = dot(n, v);
  return [-c[0] + n[0] * d, -c[1] + n[1] * d, -c[2] + n[2] * d];
}

export interface Move {
  face: number;
  // Layers by distance along the face normal: 3 is the outer face, 1 the inner slice next to it.
  depths: number[];
  amount: number;
}

const MOVE_RE = /^(?:([URFDLB])(w?)|([urfdlb]))(2|'|)$/;

export function parseMove(token: string): Move {
  const m = MOVE_RE.exec(token);
  if (!m) throw new Error(`Bad move "${token}"`);
  const letter = (m[1] ?? m[3]).toUpperCase();
  const depths = m[3] ? [1] : m[2] ? [3, 1] : [3];
  const amount = m[4] === '2' ? 2 : m[4] === "'" ? 3 : 1;
  return { face: FACES.indexOf(letter as FaceName), depths, amount };
}

export function formatMove(move: Move): string {
  const letter = FACES[move.face];
  const base = move.depths.length === 2 ? `${letter}w` : move.depths[0] === 1 ? letter.toLowerCase() : letter;
  return base + (move.amount === 2 ? '2' : move.amount === 3 ? "'" : '');
}

export function invertMove(token: string): string {
  const m = parseMove(token);
  return formatMove({ ...m, amount: (4 - m.amount) % 4 });
}

export const invertSequence = (tokens: string[]) => tokens.map(invertMove).reverse();
export const splitMoves = (text: string) => text.trim().split(/\s+/).filter(Boolean);

// perm[i] is the sticker whose colour lands on sticker i.
export type Perm = Uint8Array;

export const IDENTITY: Perm = Uint8Array.from(STICKERS.keys());

const permCache = new Map<string, Perm>();

export function movePerm(token: string): Perm {
  let perm = permCache.get(token);
  if (perm) return perm;
  const { face, depths, amount } = parseMove(token);
  const n = FACE_NORMALS[face];
  perm = Uint8Array.from(IDENTITY);
  STICKERS.forEach((s, i) => {
    if (!depths.includes(dot(s.pos, n))) return;
    let pos = s.pos;
    let normal = s.normal;
    for (let k = 0; k < amount; k++) {
      pos = quarter(pos, n);
      normal = quarter(normal, n);
    }
    perm![STICKER_INDEX.get(key(pos, normal))!] = i;
  });
  permCache.set(token, perm);
  return perm;
}

// Doing a and then b.
export function compose(a: Perm, b: Perm): Perm {
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = a[b[i]];
  return out;
}

export function sequencePerm(tokens: string[]): Perm {
  return tokens.reduce((acc, t) => compose(acc, movePerm(t)), IDENTITY);
}

export function applyPerm(state: Uint8Array, perm: Perm): Uint8Array {
  const out = new Uint8Array(perm.length);
  for (let i = 0; i < perm.length; i++) out[i] = state[perm[i]];
  return out;
}

export const applyMoves = (state: Uint8Array, tokens: string[]) => applyPerm(state, sequencePerm(tokens));

export function solvedState(scheme: number[] = [0, 1, 2, 3, 4, 5]): Uint8Array {
  return Uint8Array.from(STICKERS, (s) => scheme[s.face]);
}

export function isSolved(state: Uint8Array): boolean {
  for (let f = 0; f < 6; f++) {
    for (let i = 1; i < 16; i++) if (state[f * 16 + i] !== state[f * 16]) return false;
  }
  return true;
}

// ---- Pieces ----

const isMiddle = (v: number) => v === 1 || v === 2;
export const CENTER_STICKERS = STICKERS.flatMap((s, i) => (isMiddle(s.row) && isMiddle(s.col) ? [i] : []));
export const EDGE_STICKERS = STICKERS.flatMap((s, i) => (isMiddle(s.row) !== isMiddle(s.col) ? [i] : []));

function groupByCubie(indices: number[]): number[][] {
  const groups = new Map<string, number[]>();
  for (const i of indices) {
    const k = String(STICKERS[i].pos);
    groups.set(k, [...(groups.get(k) ?? []), i]);
  }
  return [...groups.values()];
}

const det3 = (a: Vec, b: Vec, c: Vec) => dot(a, cross(b, c));

// Corner stickers in the cubejs order: the U or D sticker first, then the other two going round the corner.
export const CORNERS: number[][] = groupByCubie(
  STICKERS.flatMap((s, i) => (!isMiddle(s.row) && !isMiddle(s.col) ? [i] : [])),
).map((g) => {
  const first = g.find((i) => STICKERS[i].face === 0 || STICKERS[i].face === 3)!;
  const [a, b] = g.filter((i) => i !== first);
  const n = (i: number) => STICKERS[i].normal;
  return det3(n(first), n(a), n(b)) < 0 ? [first, a, b] : [first, b, a];
});

// Twelve edge slots, each holding two wings. wings[k] lists one wing's two stickers;
// both wings in a slot are listed face for face, so the slot is paired when the colours match index by index.
export interface EdgeSlot {
  wings: [number[], number[]];
}

export const EDGE_SLOTS: EdgeSlot[] = (() => {
  const slots = new Map<string, number[][]>();
  for (const g of groupByCubie(EDGE_STICKERS)) {
    const pos = STICKERS[g[0]].pos;
    const slotKey = String(pos.map((v) => (Math.abs(v) === 3 ? v : 0)));
    slots.set(slotKey, [...(slots.get(slotKey) ?? []), g]);
  }
  return [...slots.values()].map(([w1, w2]) => {
    const sorted2 = w1.map((s) => w2.find((t) => STICKERS[t].face === STICKERS[s].face)!);
    return { wings: [w1, sorted2] as [number[], number[]] };
  });
})();

// Wings never flip in place, so every wing position has a fixed sticker order shared by all wings that can reach it.
// The 24 positions fall into two orbits of 12, and a wing only ever moves within its own orbit.
export const WINGS: { stickers: number[]; orbit: number }[] = (() => {
  const forward = (perm: Perm) => {
    const f = new Uint8Array(perm.length);
    perm.forEach((src, i) => (f[src] = i));
    return f;
  };
  const generators = FACES.flatMap((f) => [f, f.toLowerCase()]).map((t) => forward(movePerm(t)));
  const byKey = new Map<string, { stickers: number[]; orbit: number }>();
  const keyOf = (s: number[]) => String([...s].sort((a, b) => a - b));
  let orbit = 0;
  for (const g of groupByCubie(EDGE_STICKERS)) {
    if (byKey.has(keyOf(g))) continue;
    const queue = [g];
    byKey.set(keyOf(g), { stickers: g, orbit });
    while (queue.length) {
      const cur = queue.pop()!;
      for (const gen of generators) {
        const next = cur.map((s) => gen[s]);
        const seen = byKey.get(keyOf(next));
        if (!seen) {
          byKey.set(keyOf(next), { stickers: next, orbit });
          queue.push(next);
        } else if (seen.stickers.join() !== next.join()) {
          throw new Error('Wing orientation is not fixed');
        }
      }
    }
    orbit++;
  }
  return [...byKey.values()];
})();

// ---- Symmetry ----

type Matrix = Vec[];

function allSymmetries(): Matrix[] {
  const perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  const out: Matrix[] = [];
  for (const p of perms) {
    for (let signs = 0; signs < 8; signs++) {
      out.push(p.map((col, row) => {
        const v: Vec = [0, 0, 0];
        v[col] = signs & (1 << row) ? -1 : 1;
        return v;
      }));
    }
  }
  return out;
}

const mul = (m: Matrix, v: Vec): Vec => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];

// Every rotation and mirror image of a move sequence.
export function symmetricVariants(tokens: string[]): string[][] {
  const seen = new Set<string>();
  const out: string[][] = [];
  for (const m of allSymmetries()) {
    const mirrored = det3(m[0], m[1], m[2]) < 0;
    const variant = tokens.map((t) => {
      const move = parseMove(t);
      const n = mul(m, FACE_NORMALS[move.face]);
      const face = FACE_NORMALS.findIndex((f) => dot(f, n) === 1);
      return formatMove({ face, depths: move.depths, amount: mirrored ? 4 - move.amount : move.amount });
    });
    const k = variant.join(' ');
    if (!seen.has(k)) {
      seen.add(k);
      out.push(variant);
    }
  }
  return out;
}

// ---- Clean-up ----

// Merges neighbouring turns of the same layer and joins an outer turn with its matching inner slice into a wide turn.
export function simplifyMoves(tokens: string[]): string[] {
  // A run can cancel out completely, which brings two runs on one axis together, so repeat until nothing changes.
  let current = tokens;
  for (;;) {
    const next = simplifyOnce(current);
    if (next.join(' ') === current.join(' ')) return next;
    current = next;
  }
}

function simplifyOnce(tokens: string[]): string[] {
  const axisOf = (face: number) => face % 3;
  // Quarter turns about the positive axis, keyed by layer coordinate (3, 1, -1, -3).
  const toLayers = (move: Move) => {
    const sign = move.face < 3 ? 1 : -1;
    const q = sign > 0 ? (4 - move.amount) % 4 : move.amount;
    return move.depths.map((d) => ({ layer: d * sign, q }));
  };
  const out: string[] = [];
  let i = 0;
  const moves = tokens.map(parseMove);
  while (i < moves.length) {
    const axis = axisOf(moves[i].face);
    const net = new Map<number, number>([[3, 0], [1, 0], [-1, 0], [-3, 0]]);
    while (i < moves.length && axisOf(moves[i].face) === axis) {
      for (const { layer, q } of toLayers(moves[i])) net.set(layer, (net.get(layer)! + q) % 4);
      i++;
    }
    for (const side of [1, -1]) {
      const face = side > 0 ? axis : axis + 3;
      const outer = net.get(3 * side)!;
      const inner = net.get(side)!;
      const amountOf = (q: number) => (side > 0 ? (4 - q) % 4 : q);
      if (outer && outer === inner) {
        out.push(formatMove({ face, depths: [3, 1], amount: amountOf(outer) }));
        continue;
      }
      if (outer) out.push(formatMove({ face, depths: [3], amount: amountOf(outer) }));
      if (inner) out.push(formatMove({ face, depths: [1], amount: amountOf(inner) }));
    }
  }
  return out;
}
