/** A colour sampled from an image, with the share of the image it stands for. */
export interface Swatch {
  hex: string;
  rgb: [number, number, number];
  weight: number;
}

type Pixel = [number, number, number];

interface Box {
  pixels: Pixel[];
  range: number;
  channel: 0 | 1 | 2;
}

function box(pixels: Pixel[]): Box {
  const min = [255, 255, 255];
  const max = [0, 0, 0];
  for (const p of pixels) for (let c = 0; c < 3; c++) {
    const v = p[c] ?? 0;
    if (v < (min[c] ?? 0)) min[c] = v;
    if (v > (max[c] ?? 0)) max[c] = v;
  }
  const ranges = [0, 1, 2].map(c => (max[c] ?? 0) - (min[c] ?? 0));
  const range = Math.max(...ranges);
  return { pixels, range, channel: ranges.indexOf(range) as 0 | 1 | 2 };
}

function hex([r, g, b]: Pixel): string {
  return '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
}

function saturation([r, g, b]: Pixel): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
}

function distance(a: Pixel, b: Pixel): number {
  // Weighted RGB distance, a cheap stand-in for perceptual difference.
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt(2 * dr * dr + 4 * dg * dg + 3 * db * db) / 3;
}

/**
 * Reduce RGBA pixel data to a few representative colours. Median cut finds the
 * image's colour regions; the palette then prefers large and vivid regions and
 * skips colours too close to one already chosen, so an accent such as a red
 * shutter survives next to a large sky.
 */
export function extractPalette(data: ArrayLike<number>, count = 5, regions = 16): Swatch[] {
  const pixels: Pixel[] = [];
  for (let i = 0; i + 3 < data.length; i += 4) {
    if ((data[i + 3] ?? 0) < 128) continue;
    pixels.push([data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0]);
  }
  if (!pixels.length) return [];
  const boxes = [box(pixels)];
  while (boxes.length < regions) {
    let pick = -1;
    let best = 0;
    boxes.forEach((b, i) => {
      const score = b.range * Math.sqrt(b.pixels.length);
      if (b.pixels.length > 1 && b.range > 0 && score > best) {
        best = score;
        pick = i;
      }
    });
    if (pick < 0) break;
    const target = boxes[pick];
    if (!target) break;
    const c = target.channel;
    const sorted = [...target.pixels].sort((a, b) => a[c] - b[c]);
    const mid = Math.floor(sorted.length / 2);
    boxes.splice(pick, 1, box(sorted.slice(0, mid)), box(sorted.slice(mid)));
  }
  const candidates = boxes.map(b => {
    const sum: Pixel = [0, 0, 0];
    for (const p of b.pixels) {
      sum[0] += p[0];
      sum[1] += p[1];
      sum[2] += p[2];
    }
    const n = b.pixels.length;
    const rgb: Pixel = [sum[0] / n, sum[1] / n, sum[2] / n];
    const weight = n / pixels.length;
    return { rgb, weight, score: Math.sqrt(weight) * (0.3 + saturation(rgb)) };
  }).sort((a, b) => b.score - a.score);
  const chosen: typeof candidates = [];
  for (const minimum of [48, 28, 12, 0]) {
    for (const candidate of candidates) {
      if (chosen.length >= count) break;
      if (chosen.includes(candidate)) continue;
      if (chosen.every(other => distance(other.rgb, candidate.rgb) >= minimum)) chosen.push(candidate);
    }
    if (chosen.length >= count) break;
  }
  return chosen.map(({ rgb, weight }) => {
    const rounded: Pixel = [Math.round(rgb[0]), Math.round(rgb[1]), Math.round(rgb[2])];
    return { hex: hex(rounded), rgb: rounded, weight };
  });
}
