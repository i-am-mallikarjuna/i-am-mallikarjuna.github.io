import { START, faceCamera, facingFace, suggestTurn, toFaceLayout, turn } from './orientation';

const cells = Array.from({ length: 16 }, (_, i) => i);

describe('cube orientation', () => {
  it('follows turns to the side now facing the camera', () => {
    expect(facingFace(START)).toBe(2);
    expect(facingFace(turn(START, 'left'))).toBe(1);
    expect(facingFace(turn(START, 'right'))).toBe(4);
    expect(facingFace(turn(START, 'down'))).toBe(0);
    expect(facingFace(turn(START, 'up'))).toBe(3);
    expect(facingFace(turn(turn(START, 'left'), 'left'))).toBe(5);
  });

  it('keeps sides seen the usual way as they are', () => {
    for (const o of [START, turn(START, 'left'), turn(turn(START, 'left'), 'left'), turn(START, 'down'), turn(START, 'up')]) {
      expect(toFaceLayout(cells, o)).toEqual(cells);
    }
  });

  it('rotates a side seen at an angle into its scan layout', () => {
    // Top seen after tipping it toward the camera from the right side: the left edge is at the top of the picture.
    const top = toFaceLayout(cells, turn(turn(START, 'left'), 'down'));
    expect(facingFace(turn(turn(START, 'left'), 'down'))).toBe(0);
    expect(top[12]).toBe(0);
    expect(top[0]).toBe(3);
    expect(top[15]).toBe(12);
  });

  it('keeps the top up when told which side is showing', () => {
    for (const [face, expected] of [
      [1, turn(START, 'left')],
      [0, turn(START, 'down')],
    ] as const) {
      const o = faceCamera(START, face);
      expect(facingFace(o)).toBe(face);
      expect(toFaceLayout(cells, o)).toEqual(toFaceLayout(cells, expected));
    }
  });

  it('suggests a turn to a side not yet captured', () => {
    expect(suggestTurn(START, [2])).toBe('left');
    expect(facingFace(turn(START, suggestTurn(START, [2, 1]) as 'left'))).not.toBe(1);
    expect(suggestTurn(START, [0, 1, 2, 3, 4])).toBe('over');
    expect(suggestTurn(START, [0, 1, 2, 3, 4, 5])).toBeUndefined();
  });
});
