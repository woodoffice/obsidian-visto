export type LayoutMode = 'waterfall' | 'justified' | 'grid';

export interface TileBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LayoutResult {
  tiles: TileBox[];
  height: number;
}

export function layout(ratios: number[], width: number, size: number, gap: number, caption: number, mode: LayoutMode, final = true, gridRatio = 1): LayoutResult {
  width = Math.max(1, width);
  size = Math.max(1, size);
  gap = Math.max(0, gap);
  const safe = ratios.map(r => (Number.isFinite(r) && r > 0 ? Math.max(0.12, Math.min(8, r)) : 1));
  const tiles: TileBox[] = [];
  if (mode === 'grid') {
    const count = Math.max(1, Math.floor((width + gap) / (size + gap)));
    const w = (width - (count - 1) * gap) / count;
    const ratio = Number.isFinite(gridRatio) && gridRatio > 0 ? Math.max(0.25, Math.min(4, gridRatio)) : 1;
    const h = w / ratio;
    for (let i = 0; i < safe.length; i++) tiles.push({ x: (i % count) * (w + gap), y: Math.floor(i / count) * (h + caption + gap), width: w, height: h });
    const rows = Math.ceil(tiles.length / count);
    return { tiles, height: rows ? rows * (h + caption) + (rows - 1) * gap : 0 };
  }
  if (mode === 'waterfall') {
    const count = Math.max(1, Math.floor((width + gap) / (size + gap)));
    const w = (width - (count - 1) * gap) / count;
    const bottoms: number[] = Array<number>(count).fill(0);
    for (const r of safe) {
      const col = bottoms.indexOf(Math.min(...bottoms));
      const y = bottoms[col] ?? 0;
      const h = w / r;
      tiles.push({ x: col * (w + gap), y, width: w, height: h });
      bottoms[col] = y + h + caption + gap;
    }
    return { tiles, height: Math.max(0, ...bottoms) - (tiles.length ? gap : 0) };
  }
  let start = 0;
  let y = 0;
  while (start < safe.length) {
    let end = start;
    let sum = 0;
    let complete = false;
    while (end < safe.length) {
      sum += safe[end] ?? 1;
      end++;
      if (sum * size + (end - start - 1) * gap >= width) {
        if (end - start > 1) {
          const before = sum - (safe[end - 1] ?? 1);
          const previous = (width - (end - start - 2) * gap) / before;
          const next = (width - (end - start - 1) * gap) / sum;
          if (Math.abs(Math.log(previous / size)) < Math.abs(Math.log(next / size))) {
            end--;
            sum = before;
          }
        }
        complete = true;
        break;
      }
    }
    if (!complete && !final) break;
    const count = end - start;
    const hFit = Math.max(1, (width - (count - 1) * gap) / sum);
    const h = complete ? hFit : Math.min(size, hFit);
    let x = 0;
    for (let i = start; i < end; i++) {
      const w = h * (safe[i] ?? 1);
      tiles.push({ x, y, width: w, height: h });
      x += w + gap;
    }
    y += h + caption + gap;
    start = end;
  }
  return { tiles, height: Math.max(0, y - (tiles.length ? gap : 0)) };
}
