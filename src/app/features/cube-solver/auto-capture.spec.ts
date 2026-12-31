import { Lab, PALETTE, rgbToLab } from './color-detect';
import { STEADY_FRAMES, SideWatcher, looksLikeSide } from './auto-capture';

const side = (colors: number[]): Lab[] => colors.map((c) => rgbToLab(PALETTE[c].camera));
const sideA = side([0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5, 0, 1, 2, 3]);
const sideB = side([5, 4, 3, 2, 1, 0, 5, 4, 3, 2, 1, 0, 5, 4, 3, 2]);
const nudge = (labs: Lab[], amount: number): Lab[] => labs.map(([l, a, b]) => [l + amount, a, b]);

const holdFor = (watcher: SideWatcher, labs: Lab[], frames: number) => {
  let progress = 0;
  for (let i = 0; i < frames; i++) progress = watcher.feed(nudge(labs, i % 2));
  return progress;
};

describe('auto capture', () => {
  it('tells a cube side from a plain wall or a dark scene', () => {
    expect(looksLikeSide(sideA)).toBe(true);
    expect(looksLikeSide(side(Array(16).fill(0)))).toBe(false);
    expect(looksLikeSide(Array.from({ length: 16 }, (_, i) => [5, i % 2 ? 3 : -3, 0] as Lab))).toBe(false);
  });

  it('captures a side once it has been held steady', () => {
    const watcher = new SideWatcher();
    expect(holdFor(watcher, sideA, STEADY_FRAMES)).toBeLessThan(1);
    expect(holdFor(watcher, sideA, 1)).toBe(1);
  });

  it('starts over when the cube moves', () => {
    const watcher = new SideWatcher();
    holdFor(watcher, sideA, STEADY_FRAMES - 1);
    expect(watcher.feed(sideB)).toBe(0);
  });

  it('waits for a new side after a capture', () => {
    const watcher = new SideWatcher();
    holdFor(watcher, sideA, STEADY_FRAMES + 1);
    watcher.reset(sideA);
    expect(holdFor(watcher, sideA, STEADY_FRAMES * 3)).toBe(0);
    expect(holdFor(watcher, sideB, STEADY_FRAMES + 1)).toBe(1);
  });
});
