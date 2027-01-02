import { MOTION_SIZE, TurnTracker, frameShift } from './motion';

// A textured picture, moved by (dx, dy) pixels.
const frame = (dx: number, dy: number) => {
  const out = new Float32Array(MOTION_SIZE * MOTION_SIZE);
  for (let y = 0; y < MOTION_SIZE; y++) {
    for (let x = 0; x < MOTION_SIZE; x++) {
      const u = x - dx;
      const v = y - dy;
      out[y * MOTION_SIZE + x] = Math.sin(u * 0.7) * 40 + Math.cos(v * 0.45 + u * 0.2) * 40 + ((Math.floor(u / 5) + Math.floor(v / 5)) % 2) * 30;
    }
  }
  return out;
};

const sweep = (tracker: TurnTracker, dx: number, dy: number, steps: number) => {
  const turns = [];
  for (let i = 0; i <= steps; i++) turns.push(...tracker.feed(frame(dx * i, dy * i)));
  for (let i = 0; i < 3; i++) turns.push(...tracker.feed(frame(dx * steps, dy * steps)));
  return turns;
};

describe('turn tracking', () => {
  it('measures how far the picture moved', () => {
    expect(frameShift(frame(0, 0), frame(-4, 0))).toEqual([-4, 0]);
    expect(frameShift(frame(0, 0), frame(0, 3))).toEqual([0, 3]);
    expect(frameShift(frame(2, 2), frame(2, 2))).toEqual([0, 0]);
  });

  it('reads a sweep across the grid as a quarter turn once the cube comes to rest', () => {
    expect(sweep(new TurnTracker(), -4, 0, 5)).toEqual(['left']);
    expect(sweep(new TurnTracker(), 0, 4, 5)).toEqual(['down']);
  });

  it('ignores small wobbles', () => {
    expect(sweep(new TurnTracker(), 2, 0, 2)).toEqual([]);
  });
});
