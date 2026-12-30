import { describeMove } from './speech';

describe('describeMove', () => {
  it('describes outer, inner, wide and half-turn moves from the front view', () => {
    expect(describeMove('R')).toBe('Right side up');
    expect(describeMove("U'")).toBe('Top layer to the right');
    expect(describeMove('r')).toBe('Inner slice next to the right side up');
    expect(describeMove("Lw'")).toBe('Left two layers up');
    expect(describeMove('B')).toBe('Back face counter-clockwise, as seen from the front');
    expect(describeMove('D2')).toBe('Bottom layer, turn twice');
  });
});
