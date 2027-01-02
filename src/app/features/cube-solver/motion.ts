import type { Turn } from './orientation';

// Side of the small greyscale picture used to follow the cube's movement.
export const MOTION_SIZE = 40;
// Largest movement looked for between two frames, in motion pixels.
const MAX_SHIFT = 10;
// Still frames in a row that end a turn.
const STILL_FRAMES = 2;
// How far the picture must sweep, as a share of the grid, to count as one quarter turn.
const QUARTER = 0.3;
const HALF = 1.3;

// Shrinks a square RGBA image to MOTION_SIZE x MOTION_SIZE grey values with the average brightness removed.
export function greyFrame(image: ImageData): Float32Array {
  const block = image.width / MOTION_SIZE;
  const out = new Float32Array(MOTION_SIZE * MOTION_SIZE);
  for (let y = 0; y < MOTION_SIZE; y++) {
    for (let x = 0; x < MOTION_SIZE; x++) {
      const i = (Math.floor((y + 0.5) * block) * image.width + Math.floor((x + 0.5) * block)) * 4;
      out[y * MOTION_SIZE + x] = image.data[i] * 0.3 + image.data[i + 1] * 0.59 + image.data[i + 2] * 0.11;
    }
  }
  const mean = out.reduce((sum, v) => sum + v, 0) / out.length;
  return out.map((v) => v - mean);
}

// How far the picture moved from one frame to the next, found by trying every shift and keeping the closest match.
export function frameShift(from: Float32Array, to: Float32Array): [number, number] {
  const n = MOTION_SIZE;
  let best: [number, number] = [0, 0];
  let bestCost = Infinity;
  for (const [dx, dy] of shifts()) {
    let cost = 0;
    for (let y = Math.max(0, dy); y < n + Math.min(0, dy); y++) {
      for (let x = Math.max(0, dx); x < n + Math.min(0, dx); x++) cost += Math.abs(to[y * n + x] - from[(y - dy) * n + x - dx]);
    }
    cost /= (n - Math.abs(dx)) * (n - Math.abs(dy));
    if (cost < bestCost) {
      bestCost = cost;
      best = [dx, dy];
    }
  }
  return best;
}

// Shifts from the smallest outward, so a flat picture counts as not moving.
let shiftList: [number, number][] | undefined;
function shifts() {
  if (!shiftList) {
    shiftList = [];
    for (let dy = -MAX_SHIFT; dy <= MAX_SHIFT; dy++) for (let dx = -MAX_SHIFT; dx <= MAX_SHIFT; dx++) shiftList.push([dx, dy]);
    shiftList.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  }
  return shiftList;
}

// Adds up the picture's movement while the cube is being turned and, once it comes to rest, says which way it was turned.
export class TurnTracker {
  private previous?: Float32Array;
  private sweep: [number, number] = [0, 0];
  private still = 0;

  // Returns the quarter turns made since the cube last came to rest, usually none.
  feed(frame: Float32Array): Turn[] {
    const previous = this.previous;
    this.previous = frame;
    if (!previous) return [];
    const [dx, dy] = frameShift(previous, frame);
    if (dx || dy) {
      this.sweep[0] += dx;
      this.sweep[1] += dy;
      this.still = 0;
      return [];
    }
    if (++this.still < STILL_FRAMES) return [];
    const [sx, sy] = this.sweep;
    this.sweep = [0, 0];
    const horizontal = Math.abs(sx) >= Math.abs(sy);
    const amount = Math.max(Math.abs(sx), Math.abs(sy)) / MOTION_SIZE;
    if (amount < QUARTER) return [];
    const t: Turn = horizontal ? (sx < 0 ? 'left' : 'right') : sy < 0 ? 'up' : 'down';
    return amount >= HALF ? [t, t] : [t];
  }

  // Forgets any movement so far.
  reset() {
    this.previous = undefined;
    this.sweep = [0, 0];
    this.still = 0;
  }
}
