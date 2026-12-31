import { Lab, guessColor, labDistance, paletteDistance } from './color-detect';

// How many steady frames in a row are needed before a side is captured.
export const STEADY_FRAMES = 5;
// Average sticker colour change between frames that still counts as holding still.
const STILL = 9;
// A side must look this different from the last captured view to count as a new side.
const NEW_SIDE = 18;
// A sticker this far from every cube colour is probably background, a finger or glare.
const NOT_A_STICKER = 55;
// Darker than this is the black plastic or a shadow, not a sticker.
const TOO_DARK = 20;

const meanDistance = (a: Lab[], b: Lab[]) => a.reduce((sum, lab, i) => sum + labDistance(lab, b[i]), 0) / a.length;

// True when the 16 cells look like stickers of a cube side rather than a wall or a hand.
export function looksLikeSide(labs: Lab[]) {
  const stickers = labs.filter((lab) => lab[0] > TOO_DARK && paletteDistance(lab) < NOT_A_STICKER).length;
  const colors = new Set(labs.map(guessColor)).size;
  return stickers >= 14 && colors >= 2;
}

// Watches the live camera samples and says when a new cube side has been held steady in the grid.
export class SideWatcher {
  private previous?: Lab[];
  private reference?: Lab[];
  private steady = 0;

  // Returns how close the side is to being captured, from 0 to 1. At 1 the caller should capture it.
  feed(labs: Lab[]): number {
    const still = !!this.previous && meanDistance(labs, this.previous) < STILL;
    this.previous = labs;
    const isNew = !this.reference || meanDistance(labs, this.reference) > NEW_SIDE;
    this.steady = still && isNew && looksLikeSide(labs) ? this.steady + 1 : 0;
    return Math.min(1, this.steady / STEADY_FRAMES);
  }

  // Remembers what is in view, so the same side is not captured again until the cube is turned.
  reset(current?: Lab[]) {
    this.reference = current ?? this.previous;
    this.steady = 0;
  }

  // Forgets everything, for a fresh scan.
  clear() {
    this.previous = this.reference = undefined;
    this.steady = 0;
  }
}
