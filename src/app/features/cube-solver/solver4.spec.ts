import {
  CENTER_STICKERS,
  IDENTITY,
  applyMoves,
  invertSequence,
  isSolved,
  sequencePerm,
  simplifyMoves,
  solvedState,
  splitMoves,
} from './cube4';
import { ScanError, findScheme, solve4x4 } from './solver4';

const TOKENS = 'U U\' U2 D D\' D2 R R\' R2 L L\' L2 F F\' F2 B B\' B2 u u\' d r l\' f b2 Rw Uw\' Fw2'.split(' ');

function scramble(length: number, seed: number): string[] {
  let x = seed;
  const rand = () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648);
  return Array.from({ length }, () => TOKENS[Math.floor(rand() * TOKENS.length)]);
}

const samePerm = (a: Uint8Array, b: Uint8Array) => a.every((v, i) => v === b[i]);

describe('4x4 cube model', () => {
  it('returns to solved after a sequence and its inverse', () => {
    const moves = scramble(40, 7);
    expect(samePerm(sequencePerm([...moves, ...invertSequence(moves)]), IDENTITY)).toBe(true);
  });

  it('has the usual move orders', () => {
    expect(samePerm(sequencePerm(splitMoves("R U R' U' R U R' U' R U R' U' R U R' U' R U R' U' R U R' U'")), IDENTITY)).toBe(true);
    expect(samePerm(sequencePerm(['r', 'r', 'r', 'r']), IDENTITY)).toBe(true);
    expect(samePerm(sequencePerm(['Rw']), sequencePerm(['R', 'r']))).toBe(true);
  });

  it('simplifies without changing the result', () => {
    const moves = splitMoves("R r R' U U L l' l D' D r2 r2 F");
    const simple = simplifyMoves(moves);
    expect(simple).toEqual(['r', 'U2', 'L', 'F']);
    expect(samePerm(sequencePerm(simple), sequencePerm(moves))).toBe(true);
    expect(simplifyMoves(['R', 'r'])).toEqual(['Rw']);
  });

  it('turns the front face so the top row moves onto the right face', () => {
    const state = applyMoves(solvedState(), ['F']);
    // After F, the right face's left column shows the old top colour.
    expect([0, 4, 8, 12].map((i) => state[16 + i])).toEqual([0, 0, 0, 0]);
  });

  it('keeps centres in place with the parity algorithms', () => {
    for (const alg of ["r2 B2 U2 l U2 r' U2 r U2 F2 r F2 l' B2 r2", 'r2 U2 r2 Uw2 r2 Uw2']) {
      const state = applyMoves(solvedState(), splitMoves(alg));
      expect(CENTER_STICKERS.every((i) => state[i] === solvedState()[i])).toBe(true);
      expect(isSolved(state)).toBe(false);
    }
  });
});

describe('4x4 solver', () => {
  it('solves random scrambles', { timeout: 120_000 }, () => {
    for (let seed = 1; seed <= 12; seed++) {
      const start = applyMoves(solvedState([3, 0, 5, 1, 4, 2]), scramble(60, seed));
      const { stages } = solve4x4(start);
      const all = stages.flatMap((s) => s.moves);
      expect(isSolved(applyMoves(start, all))).toBe(true);
    }
  });

  it('solves a nearly solved cube directly and needs nothing for a solved one', () => {
    const stages = solve4x4(applyMoves(solvedState(), ['U'])).stages;
    expect(stages.map((s) => [s.id, s.moves])).toEqual([['finish', ["U'"]]]);
    expect(solve4x4(solvedState()).stages).toEqual([]);
  });

  it('rejects a scan with a twisted corner', () => {
    const state = solvedState();
    // Twist the U-F-R corner: U(3,3) -> R(0,0) -> F(0,3).
    [state[15], state[16], state[35]] = [state[35], state[15], state[16]];
    expect(() => findScheme(state)).toThrowError(ScanError);
  });

  it('rejects wrong colour counts', () => {
    const state = solvedState();
    state[0] = 1;
    expect(() => findScheme(state)).toThrowError(/16 times/);
  });
});
