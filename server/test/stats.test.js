import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseSave } from '../src/save/profile.js';
import { buildProfile } from '../src/stats.js';
import { fakeRun, fakeSave } from './fakeSave.js';

const me = { name: 'Tarnished', heroId: 3, level: 15, runes: 1, weaponIds: [41_000_000, 41_010_000, 1_000_000] };
const friend = { name: 'Friend', heroId: 1, level: 15, runes: 1, weaponIds: [] };

function profile(runs, character) {
  const numbered = runs.map((run, i) => fakeRun({ number: i + 1, players: [me, friend], ...run }));
  return buildProfile(parseSave(fakeSave({ runs: numbered, character })));
}

test('win rate per Nightlord, with Everdark split out', () => {
  const { recorded } = profile([
    { nightlordId: 1, won: true },
    { nightlordId: 1, won: false, everdark: true },
    { nightlordId: 1, won: true, everdark: true },
    { nightlordId: 2, won: true },
  ]);
  const adel = recorded.nightlords[1];
  assert.equal(adel.expedition, 'Gaping Jaw');
  assert.deepEqual([adel.runs, adel.wins], [3, 2]);
  assert.deepEqual(adel.everdark, { runs: 2, wins: 1, winRate: 0.5 });
  assert.equal(recorded.nightlords[5].winRate, null);
});

test('one unlucky run does not make a Nightlord the toughest', () => {
  const { recorded } = profile([
    { nightlordId: 3, won: false },
    ...[true, false, false, false].map((won) => ({ nightlordId: 4, won })),
    ...[true, true, true, false].map((won) => ({ nightlordId: 5, won })),
  ]);
  assert.equal(recorded.toughest.expedition, 'Equilibrious Beast');
  assert.equal(recorded.easiest.expedition, 'Darkdrift Knight');
});

test('counts a weapon class once per run, and companions without the owner', () => {
  const { recorded } = profile([{ won: true }, { won: false, endedIn: 1 }]);
  assert.deepEqual(recorded.weaponClasses, [{ name: 'Bow', runs: 2 }, { name: 'Dagger', runs: 2 }]);
  assert.deepEqual(recorded.companions, [{ name: 'Friend', runs: 2, wins: 1, winRate: 0.5 }]);
  assert.deepEqual(recorded.lossesBy, [{ name: 'night1', runs: 1 }]);
});

test('newest run comes first and Deep of Night series stays in order', () => {
  const deep = (before, after) => ({ mode: 2, deepOfNight: { matchDepth: 3, before, after } });
  const { runs, deepOfNight } = profile(
    [deep([3, 3800], [4, 4000]), {}, deep([4, 4000], [3, 3750])],
    { rating: 3750, peakRating: 4000, peakDepth: 4 },
  );
  assert.deepEqual(runs.map((run) => run.number), [3, 2, 1]);
  assert.equal(deepOfNight.depth, 3);
  assert.deepEqual(deepOfNight.series.map((point) => point.ratingAfter), [4000, 3750]);
});

test('a brand new character has an empty profile rather than an error', () => {
  const empty = buildProfile(parseSave(fakeSave()));
  assert.equal(empty.deepOfNight, null);
  assert.equal(empty.lifetime.winRate, null);
  assert.equal(empty.recorded.runs, 0);
  assert.equal(empty.recorded.toughest, null);
  assert.equal(empty.recorded.fastestWin, null);
});
