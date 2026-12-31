// Reads sticker colours from camera frames and sorts all 96 stickers into the six cube colours.

export type Lab = [number, number, number];

export interface PaletteColor {
  name: string;
  hex: string;
  // Rough camera reading of the colour, used as the starting guess.
  camera: [number, number, number];
}

// Colour ids: 0 white, 1 yellow, 2 red, 3 orange, 4 blue, 5 green.
export const PALETTE: PaletteColor[] = [
  { name: 'white', hex: '#f4f4f4', camera: [215, 215, 210] },
  { name: 'yellow', hex: '#ffd500', camera: [215, 205, 50] },
  { name: 'red', hex: '#c41e3a', camera: [175, 30, 40] },
  { name: 'orange', hex: '#ff6a00', camera: [235, 105, 30] },
  { name: 'blue', hex: '#0051ba', camera: [25, 75, 170] },
  { name: 'green', hex: '#009e60', camera: [25, 150, 85] },
];

export function rgbToLab([r, g, b]: [number, number, number]): Lab {
  const lin = (v: number) => {
    v /= 255;
    return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92;
  };
  const [lr, lg, lb] = [lin(r), lin(g), lin(b)];
  const x = (lr * 0.4124 + lg * 0.3576 + lb * 0.1805) / 0.95047;
  const y = lr * 0.2126 + lg * 0.7152 + lb * 0.0722;
  const z = (lr * 0.0193 + lg * 0.1192 + lb * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const [fx, fy, fz] = [f(x), f(y), f(z)];
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

const PROTOTYPES = PALETTE.map((p) => rgbToLab(p.camera));

// Lightness changes a lot with lighting, so it counts for less than hue.
function distance(a: Lab, b: Lab) {
  const dl = (a[0] - b[0]) * 0.5;
  return Math.sqrt(dl * dl + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
}

function nearest(lab: Lab, centres: Lab[]) {
  let best = 0;
  for (let i = 1; i < centres.length; i++) if (distance(lab, centres[i]) < distance(lab, centres[best])) best = i;
  return best;
}

export const guessColor = (lab: Lab) => nearest(lab, PROTOTYPES);

export const labDistance = distance;

// How far a reading is from the closest cube colour.
export const paletteDistance = (lab: Lab) => Math.min(...PROTOTYPES.map((p) => distance(lab, p)));

// Samples a 4x4 grid from the middle of each cell of a square image, using the median to ignore glare.
export function sampleGrid(image: ImageData): Lab[] {
  const cell = image.width / 4;
  const margin = cell * 0.3;
  const labs: Lab[] = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const channels: number[][] = [[], [], []];
      for (let y = Math.floor(r * cell + margin); y < (r + 1) * cell - margin; y += 2) {
        for (let x = Math.floor(c * cell + margin); x < (c + 1) * cell - margin; x += 2) {
          const i = (y * image.width + x) * 4;
          for (let k = 0; k < 3; k++) channels[k].push(image.data[i + k]);
        }
      }
      const median = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1] ?? 0;
      labs.push(rgbToLab([median(channels[0]), median(channels[1]), median(channels[2])]));
    }
  }
  return labs;
}

// Minimum-cost assignment of rows to columns of a square cost matrix (Hungarian method).
function assign(cost: number[][]): number[] {
  const n = cost.length;
  const u = new Array(n + 1).fill(0);
  const v = new Array(n + 1).fill(0);
  const p = new Array(n + 1).fill(0);
  const way = new Array(n + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Array(n + 1).fill(Infinity);
    const used = new Array(n + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = Infinity;
      let j1 = 0;
      for (let j = 1; j <= n; j++) {
        if (used[j]) continue;
        const cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < minv[j]) {
          minv[j] = cur;
          way[j] = j0;
        }
        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }
      for (let j = 0; j <= n; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else {
          minv[j] -= delta;
        }
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0);
  }
  const result = new Array(n).fill(0);
  for (let j = 1; j <= n; j++) result[p[j] - 1] = j - 1;
  return result;
}

// Sorts the stickers into six colours of equal size, refining each colour's centre from what the camera saw.
export function classifyStickers(labs: Lab[]): number[] {
  const perColor = labs.length / PALETTE.length;
  let centres = PROTOTYPES.map((p) => [...p] as Lab);
  let colors: number[] = labs.map((lab) => nearest(lab, centres));
  for (let round = 0; round < 6; round++) {
    const cost = labs.map((lab) => {
      const row: number[] = [];
      for (const centre of centres) {
        const d = distance(lab, centre);
        for (let k = 0; k < perColor; k++) row.push(d);
      }
      return row;
    });
    const next = assign(cost).map((slot) => Math.floor(slot / perColor));
    const same = next.every((c, i) => c === colors[i]);
    colors = next;
    centres = centres.map((_, color) => {
      const members = labs.filter((_, i) => colors[i] === color);
      return [0, 1, 2].map((k) => members.reduce((sum, m) => sum + m[k], 0) / members.length) as Lab;
    });
    if (same && round > 0) break;
  }
  return colors;
}
