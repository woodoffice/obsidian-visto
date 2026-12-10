import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extractPalette } from '../src/palette.ts';

function image(parts: [number, [number, number, number]][]): Uint8ClampedArray {
  const total = parts.reduce((n, [count]) => n + count, 0);
  const data = new Uint8ClampedArray(total * 4);
  let i = 0;
  for (const [count, [r, g, b]] of parts) for (let k = 0; k < count; k++) data.set([r, g, b, 255], 4 * i++);
  return data;
}

void test('a small vivid accent survives next to a large field', () => {
  const palette = extractPalette(image([[900, [110, 150, 210]], [80, [200, 60, 40]], [20, [240, 220, 140]]]), 3);
  const hexes = palette.map(s => s.hex);
  assert.ok(hexes.includes('#6e96d2'));
  assert.ok(hexes.includes('#c83c28'));
  assert.ok(hexes.includes('#f0dc8c'));
});

void test('returns at most the requested number of distinct colours', () => {
  const palette = extractPalette(image([[50, [0, 0, 0]], [50, [255, 255, 255]], [50, [255, 0, 0]], [50, [0, 0, 255]], [50, [0, 255, 0]], [50, [255, 255, 0]]]), 5);
  assert.equal(palette.length, 5);
  assert.equal(new Set(palette.map(s => s.hex)).size, 5);
  for (const s of palette) assert.match(s.hex, /^#[0-9a-f]{6}$/);
});

void test('transparent pixels are ignored and a flat image gives one colour', () => {
  const data = image([[100, [10, 20, 30]]]);
  const transparent = new Uint8ClampedArray([255, 0, 0, 0]);
  const merged = new Uint8ClampedArray(data.length + 4);
  merged.set(data);
  merged.set(transparent, data.length);
  assert.deepEqual(extractPalette(merged).map(s => s.hex), ['#0a141e']);
  assert.deepEqual(extractPalette(new Uint8ClampedArray(0)), []);
});
