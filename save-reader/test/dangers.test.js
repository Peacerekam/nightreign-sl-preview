import assert from 'node:assert/strict';
import { test } from 'node:test';
import names from '../src/gameNames.json' with { type: 'json' };
import { readProfile } from '../src/index.js';
import { fakePlayer, fakeRun, fakeSave } from './fakeSave.js';

const idOf = (enemy) => Number(Object.keys(names.enemies).find((id) => names.enemies[id] === enemy));
const [FELLED, KILLED, DEFEATED, DAY_1, NIGHT_1] = [11200, 5011, 9500, 9100, 9101];
const party = [fakePlayer(), fakePlayer({ seat: 1, name: 'One' }), fakePlayer({ seat: 3, name: 'Two' })];
const MINUTE = 60_000;

const profile = (...details) =>
  readProfile(fakeSave({ runs: details.map((detail, i) => fakeRun({ number: i + 1, players: party, details: detail })) }));

/** Packed coordinates 0x550 and 0x719 are 329 m and 1118 m. */
const [HERE, THERE] = [0x550, 0x719];
const standing = (x, from = 0, to = 20 * MINUTE) => [[from, x, HERE], [to, x, HERE]];

test('time and deaths near the party are told apart from those far away', async () => {
  const { runs, recorded } = await profile({
    // Off alone from 5:00 to 10:00.
    routes: [[[0, HERE, HERE], [299_000, HERE, HERE], [300_000, THERE, HERE], [600_000, THERE, HERE], [601_000, HERE, HERE], [20 * MINUTE, HERE, HERE]], standing(HERE), standing(HERE)],
    events: [
      [0, DAY_1],
      [2 * MINUTE, KILLED, 1, idOf('Erdtree Avatar'), 329, 329],
      [8 * MINUTE, KILLED, 1, idOf('Erdtree Avatar'), 1118, 329],
      [15 * MINUTE, NIGHT_1],
      [16 * MINUTE, KILLED, 1, idOf('Erdtree Avatar'), 1118, 329],
    ],
  });
  const { spans, ...straying } = runs[0].straying;
  assert.deepEqual(straying, { nearSeconds: 595, awaySeconds: 305, nearDeaths: 1, awayDeaths: 1 }, 'the night does not count');
  assert.deepEqual(spans, [[300, 605]]);
  assert.equal(recorded.straying.isEnough, false, 'two deaths prove nothing');
});

test('straying needs a party of three whose places are known', async () => {
  const { runs } = await profile({ routes: [standing(HERE), standing(THERE)], events: [[0, DAY_1]] });
  assert.equal(runs[0].straying, null);
});

test('the nemesis has the most deaths, and revenge must come later in the same run', async () => {
  const [avatar, sentinel] = [idOf('Erdtree Avatar'), idOf('Draconic Tree Sentinel')];
  const { recorded } = await profile(
    {
      events: [
        [1 * MINUTE, FELLED, 1, sentinel],
        [2 * MINUTE, KILLED, 1, sentinel],
        [3 * MINUTE, KILLED, 1, avatar],
        [4 * MINUTE, KILLED, 1, avatar],
        [5 * MINUTE, FELLED, 1, avatar],
      ],
    },
    { events: [[1 * MINUTE, FELLED, 1, sentinel], [9 * MINUTE, KILLED, 1, avatar], [9 * MINUTE + 4000, DEFEATED, 1, avatar]] },
  );
  const { nemesis, chances, avenged, medianRevengeMs, fastestRevenge } = recorded.nemesis;
  assert.equal(nemesis.name, 'Erdtree Avatar');
  assert.deepEqual([nemesis.deaths, nemesis.felled, nemesis.worstRun.deaths], [3, 1, 2]);
  assert.deepEqual([chances, avenged], [3, 2], 'nothing can be avenged after the run is lost');
  assert.equal(medianRevengeMs, 2 * MINUTE);
  assert.deepEqual(fastestRevenge, { enemy: 'Erdtree Avatar', number: 1, ms: MINUTE });
});

test('two deaths do not make a nemesis', async () => {
  const avatar = idOf('Erdtree Avatar');
  const { recorded } = await profile({ events: [[MINUTE, KILLED, 1, avatar], [2 * MINUTE, KILLED, 1, avatar]] });
  assert.equal(recorded.nemesis.nemesis, null);
  assert.equal(recorded.nemesis.rivals[0].deaths, 2);
});
