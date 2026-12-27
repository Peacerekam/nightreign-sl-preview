import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SaveFormatError } from '../src/container.js';
import { parseSave } from '../src/profile.js';
import { fakePlayer, fakeRun, fakeSave } from './fakeSave.js';

test('reads lifetime counters and Deep of Night standing', async () => {
  const save = await parseSave(
    fakeSave({
      character: {
        rating: 6000, peakRating: 6950, peakDepth: 5,
        runs: 12, wins: 8, currentStreak: 2, bestStreak: 5, deepCurrentStreak: 1, deepBestStreak: 3,
        heroes: { 3: [10, 7], 9: [2, 1] },
        nightlords: { 0: [5, 1], 8: [3, 2] },
      },
    }),
  );
  assert.equal(save.name, 'Tarnished');
  assert.deepEqual(save.deepOfNight, {
    rating: 6000, peakRating: 6950, peakDepth: 5, currentStreak: 1, bestStreak: 3,
  });
  assert.equal(save.lifetime.runs, 12);
  assert.equal(save.lifetime.wins, 8);
  assert.equal(save.lifetime.currentStreak, 2);
  assert.equal(save.lifetime.bestStreak, 5);
  assert.equal(save.lifetime.heroes.length, 10);
  assert.deepEqual(save.lifetime.heroes[2], { id: 3, runs: 10, wins: 7 });
  assert.deepEqual(save.lifetime.nightlords[8], { id: 8, wins: 3, everdarkWins: 2 });
});

test('finds the character wherever the inventory pushes it', async () => {
  for (const namePosition of [0x3001, 0x16720, 0x26358]) {
    const save = await parseSave(fakeSave({ namePosition, character: { runs: 7 } }));
    assert.equal(save.lifetime.runs, 7);
  }
});

test('reads the expedition log oldest first, whatever order the slots are in', async () => {
  const { runs } = await parseSave(
    fakeSave({
      runs: [
        fakeRun({ number: 102, won: false, endedIn: 1 }),
        fakeRun({
          number: 101,
          mode: 2,
          nightlordId: 8,
          everdark: true,
          pinned: true,
          deepOfNight: { matchDepth: 4, before: [5, 6000], after: [5, 6150] },
          players: [
            fakePlayer({ heroId: 9, weapons: [{ id: 5_000_000, red: true }, { id: 34_010_002, red: false }], talismanIds: [1230] }),
            fakePlayer({ seat: 1, name: 'Someone', weapons: [] }),
          ],
        }),
      ],
    }),
  );
  assert.deepEqual(runs.map((run) => run.number), [101, 102]);
  assert.deepEqual(runs[0], {
    number: 101,
    startedAt: '2026-03-01T20:15:00',
    durationMs: 2_400_000,
    pinned: true,
    won: true,
    endedIn: 'nightlord',
    nightlordId: 8,
    everdark: true,
    deepOfNight: { matchDepth: 4, depthBefore: 5, ratingBefore: 6000, depthAfter: 5, ratingAfter: 6150 },
    party: { enemies: 120, greatEnemies: 12, treasure: 40, graces: 10, rescues: 5 },
    players: [
      fakePlayer({ heroId: 9, weapons: [{ id: 5_000_000, red: true }, { id: 34_010_002, red: false }], talismanIds: [1230] }),
      fakePlayer({ seat: 1, name: 'Someone', weapons: [] }),
    ],
    details: null,
  });
  assert.equal(runs[1].endedIn, 'night1');
  assert.equal(runs[1].deepOfNight, null);
});

test('rejects files that are not intact Nightreign saves', async () => {
  const good = fakeSave();
  const badFiles = {
    empty: Buffer.alloc(0),
    'not an archive': Buffer.from('hello, this is not a save file at all'.repeat(10)),
    'header only': good.subarray(0, 0x40),
    truncated: good.subarray(0, good.length - 100),
    'absurd entry count': Buffer.concat([Buffer.from('BND4'), Buffer.alloc(0x100, 0xff)]),
    'no character': fakeSave({ name: '' }),
  };
  for (const [label, file] of Object.entries(badFiles)) {
    await assert.rejects(parseSave(file), SaveFormatError, label);
  }
});

test('rejects a save whose character data was altered after saving', async () => {
  const file = fakeSave();
  file[0x40 + 14 * 0x20 + 0x1000] ^= 0xff;
  await assert.rejects(parseSave(file), /could not be unlocked/);
});

test('bare hands and empty slots are not weapons', async () => {
  const players = [fakePlayer({ weapons: [{ id: 110_000, red: false }, { id: 0, red: false }, { id: 1_000_000, red: false }] })];
  const { runs } = await parseSave(fakeSave({ runs: [fakeRun({ players })] }));
  assert.deepEqual(runs[0].players[0].weapons, [{ id: 1_000_000, red: false }]);
});
