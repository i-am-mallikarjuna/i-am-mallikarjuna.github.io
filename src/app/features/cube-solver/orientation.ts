// Keeps track of how the cube is held in front of the camera while it is turned from side to side.
// Vectors are in the cube's own frame: x toward R, y toward U, z toward F.

export type Vec = [number, number, number];

// The cube directions that point to the right of the picture, to the top of the picture and at the camera.
export type Orientation = [right: Vec, up: Vec, toCamera: Vec];

// Which way the picture moved while the cube was turned, as the camera sees it.
export type Turn = 'left' | 'right' | 'up' | 'down';

// Faces in U R F D L B order, matching the 96-sticker state.
const NORMALS: Vec[] = [
  [0, 1, 0],
  [1, 0, 0],
  [0, 0, 1],
  [0, -1, 0],
  [-1, 0, 0],
  [0, 0, -1],
];

// What is at the top of each face in the scan layout: U with B at the top, D with F at the top, the sides with U at the top.
const FACE_UPS: Vec[] = [
  [0, 0, -1],
  [0, 1, 0],
  [0, 1, 0],
  [0, 0, 1],
  [0, 1, 0],
  [0, 1, 0],
];

const neg = (v: Vec): Vec => [-v[0], -v[1], -v[2]];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// The front facing the camera, top up.
export const START: Orientation = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

export const facingFace = (o: Orientation) => NORMALS.findIndex((n) => dot(n, o[2]) === 1);

// Turning the cube so the picture moves left brings the side on the right round to the camera, and so on.
export function turn([x, y, z]: Orientation, t: Turn): Orientation {
  switch (t) {
    case 'left':
      return [neg(z), y, x];
    case 'right':
      return [z, y, neg(x)];
    case 'down':
      return [x, neg(z), y];
    case 'up':
      return [x, z, neg(y)];
  }
}

// The likeliest way the cube is held when the user says which face is at the camera, keeping the top where it was if possible.
export function faceCamera([, y, z]: Orientation, face: number): Orientation {
  const n = NORMALS[face];
  const d = dot(n, y);
  const up = d === 0 ? y : d === 1 ? neg(z) : z;
  return [cross(up, n), up, n];
}

// Rotates the 16 stickers seen by the camera into the face's scan layout.
export function toFaceLayout<T>(cells: T[], o: Orientation): T[] {
  const face = facingFace(o);
  const up = FACE_UPS[face];
  const right = cross(up, NORMALS[face]);
  const out = new Array<T>(16);
  cells.forEach((cell, i) => {
    const a = (i % 4) - 1.5;
    const b = 1.5 - Math.floor(i / 4);
    const p: Vec = [0, 1, 2].map((k) => a * o[0][k] + b * o[1][k]) as Vec;
    out[(1.5 - dot(p, up)) * 4 + dot(p, right) + 1.5] = cell;
  });
  return out;
}

// A single turn that shows a side not yet captured, or 'over' when only the opposite side is left.
export function suggestTurn(o: Orientation, captured: number[]): Turn | 'over' | undefined {
  for (const t of ['left', 'down', 'up', 'right'] as Turn[]) {
    if (!captured.includes(facingFace(turn(o, t)))) return t;
  }
  return captured.length < 6 && !captured.includes(facingFace(turn(turn(o, 'left'), 'left'))) ? 'over' : undefined;
}
