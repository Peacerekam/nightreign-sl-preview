import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countPasses } from '../src/footprints.js';

const VIEW = { x: 0, y: 0, size: 200 };
const at = ({ size, passes }, x, y) => passes[Math.floor(y / 2) * size + Math.floor(x / 2)];

test('a spot counts once for each time it was passed', () => {
  const eastward = [[100, 20, 101, 110, 120, 101]];
  const once = countPasses([eastward], VIEW);
  const twice = countPasses([eastward, eastward], VIEW);
  assert.ok(at(once, 70, 101) > 0);
  assert.equal(at(twice, 70, 101), 2 * at(once, 70, 101));
  assert.equal(at(once, 70, 151), 0);
});

test('the flight in, warps and gaps between stretches leave no steps', () => {
  const flight = [[0, 20, 100, 20, 120, 100]];
  const warp = [[100, 20, 100, 101, 180, 100]];
  const gap = [[100, 20, 100], [110, 120, 100]];
  for (const route of [flight, warp, gap]) assert.equal(at(countPasses([route], VIEW), 70, 101), 0);
});
