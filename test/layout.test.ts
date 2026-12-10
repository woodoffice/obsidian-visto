import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layout } from '../src/layout.ts';

void test('waterfall fills the shortest column and keeps proportions', () => {
  const result = layout([1, 2, 0.5, 1], 460, 220, 20, 0, 'waterfall');
  assert.equal(result.tiles.length, 4);
  assert.equal(result.tiles[0]?.width, 220);
  assert.equal(result.tiles[1]?.x, 240);
  assert.equal(result.tiles[2]?.x, 240);
  assert.equal(result.tiles[2]?.y, 110 + 20);
  for (const [i, ratio] of [1, 2, 0.5, 1].entries()) assert.ok(Math.abs((result.tiles[i]?.width ?? 0) / (result.tiles[i]?.height ?? 1) - ratio) < 1e-9);
});

void test('justified rows span the width exactly', () => {
  const result = layout([1.5, 1, 0.8, 1.2, 1.5, 1], 900, 200, 10, 0, 'justified');
  const rows = new Map<number, number>();
  for (const tile of result.tiles) rows.set(tile.y, Math.max(rows.get(tile.y) ?? 0, tile.x + tile.width));
  const [first] = rows.values();
  assert.ok(Math.abs((first ?? 0) - 900) < 1e-6);
});

void test('justified holds back an incomplete last row until the group is final', () => {
  const partial = layout([1, 1, 1, 1, 1], 1000, 200, 0, 0, 'justified', false);
  const final = layout([1, 1, 1, 1, 1], 1000, 200, 0, 0, 'justified', true);
  assert.equal(partial.tiles.length, 5);
  assert.equal(layout([1, 1, 1], 1000, 200, 0, 0, 'justified', false).tiles.length, 0);
  assert.equal(final.tiles.length, 5);
});

void test('grid uses the chosen aspect ratio and reserves caption space', () => {
  const result = layout([3, 0.2, 1], 300, 140, 20, 24, 'grid', true, 4 / 3);
  assert.equal(result.tiles.length, 3);
  assert.equal(result.tiles[0]?.width, 140);
  assert.equal(result.tiles[0]?.height, 105);
  assert.equal(result.tiles[2]?.y, 105 + 24 + 20);
  assert.equal(result.height, 2 * (105 + 24) + 20);
});

void test('invalid ratios fall back to square', () => {
  const result = layout([Number.NaN, 0, -1], 100, 100, 0, 0, 'waterfall');
  for (const tile of result.tiles) assert.equal(tile.width, tile.height);
});
