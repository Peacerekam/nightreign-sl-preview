import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SaveFormatError } from '../src/container.js';
import { unpackCoordinate } from '../src/details.js';
import { parseSave } from '../src/profile.js';
import { fakeRun, fakeSave } from './fakeSave.js';

async function detailsOf(details) {
  const { runs } = await parseSave(fakeSave({ runs: [fakeRun({ number: 7, details })] }));
  return runs[0].details;
}

test('unpacks 12-bit float coordinates', () => {
  // Exponent and mantissa -> metres: 2^(e+3) * (1 + m/256) - 8, plus half a step.
  assert.equal(unpackCoordinate(0x000), 0);
  assert.equal(unpackCoordinate(0x550), 329);
  assert.equal(unpackCoordinate(0x719), 1118);
});

test('reads the map, the circles, routes and events of a run', async () => {
  const details = await detailsOf({
    mapId: 4,
    circles: [
      [0, 0, 700, 768, 768, 0, 271_604],
      [0, 1, 367.7, 682.3, 521.2, 260_900, 440_982],
    ],
    routes: [
      [
        [1_919, 0x550, 0x719], [3_839, 0x550, 0x719], [5_764, 0x551, 0x708], [7_668, 0x551, 0x708],
        [9_600, 0, 0], [11_500, 0, 0],
        [13_400, 0x550, 0x719], [15_300, 0x550, 0x719], [17_200, 0x551, 0x708],
      ],
      [[4_804, 0x557, 0x70b]],
    ],
    events: [
      [0, 9100],
      [119_044, 5005, 5, 3, 519.7, 839.9],
    ],
  });
  assert.equal(details.mapId, 4);
  assert.deepEqual(details.circles, [{ day: 1, stage: 1, radius: 368, x: 682, y: 521, from: 260_900, to: 440_982 }]);
  // Of repeated points only the last is kept: it says until when they stood there. 0,0 means "no position", not a place.
  assert.deepEqual(details.routes[0], [
    [2, 329, 1118, 4, 329, 1118, 6, 330, 1050, 8, 330, 1050],
    [13, 329, 1118, 15, 329, 1118, 17, 330, 1050],
  ]);
  assert.deepEqual(details.routes[1], [[5, 336, 1062]]);
  assert.deepEqual(details.routes[2], []);
  assert.deepEqual(details.events[0].x, null);
  assert.deepEqual(details.events[1], { at: 119_044, type: 5005, subject: 'player', subjectId: 3, x: 520, y: 840 });
});

test('shows each marker once, as it looked at the end of the run', async () => {
  const { markers } = await detailsOf({
    markers: [
      [101, 0x550, 0x719, 3],
      [602, 0x551, 0x708, 5, 31],
      [2101, 0x550, 0x719, 0],
    ],
  });
  assert.deepEqual(markers, [
    { icon: 3, x: 329, y: 1118 },
    { icon: 31, x: 330, y: 1050 },
  ]);
});

test('a run without a detail file still loads', async () => {
  assert.equal(await detailsOf(undefined), null);
});

test('refuses detail files that are damaged or inflate to something huge', async () => {
  await assert.rejects(detailsOf({ raw: Buffer.alloc(8 * 1024 * 1024) }), SaveFormatError);
  const cutShort = Buffer.alloc(12);
  cutShort.writeUInt32LE(7, 4); // The run it belongs to.
  await assert.rejects(detailsOf({ raw: cutShort }), SaveFormatError);
});
