/** A colour sampled from an image, with the share of the image it stands for. */
export interface Swatch {
  hex: string;
  rgb: [number, number, number];
  weight: number;
}

type Pixel = [number, number, number];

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
 * Reduce RGBA pixel data to a few representative colours. Pixels are grouped
 * into small colour cells (16 levels per channel), so each cell keeps a pure
 * colour instead of an average of distant ones. The palette then prefers large
 * and vivid cells and skips colours too close to one already chosen, so an
 * accent such as a red shutter survives next to a large sky.
 */
export function extractPalette(data: ArrayLike<number>, count = 5): Swatch[] {
  const cells = new Map<number, { sum: Pixel; n: number }>();
  let total = 0;
  for (let i = 0; i + 3 < data.length; i += 4) {
    if ((data[i + 3] ?? 0) < 128) continue;
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    let cell = cells.get(key);
    if (!cell) {
      cell = { sum: [0, 0, 0], n: 0 };
      cells.set(key, cell);
    }
    cell.sum[0] += r;
    cell.sum[1] += g;
    cell.sum[2] += b;
    cell.n++;
    total++;
  }
  if (!total) return [];
  const candidates = [...cells.values()].map(({ sum, n }) => {
    const rgb: Pixel = [sum[0] / n, sum[1] / n, sum[2] / n];
    const weight = n / total;
    return { rgb, weight, score: Math.sqrt(weight) * (0.15 + saturation(rgb)) };
  }).sort((a, b) => b.score - a.score);
  const chosen: typeof candidates = [];
  for (const minimum of [40, 24, 12, 0]) {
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
