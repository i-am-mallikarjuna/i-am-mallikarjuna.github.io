import { Lab, PALETTE, classifyStickers, rgbToLab } from './color-detect';

describe('classifyStickers', () => {
  it('sorts noisy, unevenly lit stickers into six groups of 16', () => {
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    const truth: number[] = [];
    const labs: Lab[] = [];
    PALETTE.forEach((color, id) => {
      for (let i = 0; i < 16; i++) {
        // Dimmer light and a warm tint push colours toward their neighbours (orange toward red, white toward yellow).
        const light = 0.65 + 0.35 * Math.abs(random());
        const rgb = color.camera.map((v, k) => Math.max(0, Math.min(255, v * light * [1.05, 0.97, 0.85][k] + random() * 12)));
        truth.push(id);
        labs.push(rgbToLab(rgb as [number, number, number]));
      }
    });
    expect(classifyStickers(labs)).toEqual(truth);
  });
});
