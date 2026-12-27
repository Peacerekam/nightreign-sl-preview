import assert from 'node:assert/strict';
import { test } from 'node:test';
import names from '../src/gameNames.json' with { type: 'json' };
import { readProfile } from '../src/index.js';
import { fakePlayer, fakeRun, fakeSave } from './fakeSave.js';

const idOf = (text) => Number(Object.keys(names.effects).find((id) => names.effects[id] === text));
const [POTS, POTS_1] = [idOf('Improved Throwing Pot Damage'), idOf('Improved Throwing Pot Damage +1')];
const CURSE = idOf('Rot Buildup When Below Max HP');
const [A, B, C, D, E, F, G, H] = Object.keys(names.relics).map(Number).slice(0, 8).map((id) => [id]);

const profile = (runs) =>
  readProfile(
    fakeSave({
      runs: runs.map(({ relics, heroId = 9, ...run }, i) =>
        fakeRun({ number: i + 1, players: [fakePlayer({ heroId }), fakePlayer({ seat: 1, name: 'Friend' })], details: { relics }, ...run }),
      ),
    }),
  );

test('reads what each player wore, leaving out empty slots', async () => {
  const { runs } = await profile([{ relics: [[[A[0], [POTS, POTS_1], [CURSE]], undefined, B], [C]] }]);
  const [mine, theirs] = runs[0].players.map(({ relics }) => relics);
  assert.equal(mine.length, 2);
  assert.equal(mine[0].name, names.relics[A[0]][0]);
  assert.deepEqual(mine[0].effects, ['Improved Throwing Pot Damage', 'Improved Throwing Pot Damage +1']);
  assert.deepEqual(mine[0].curses, ['Rot Buildup When Below Max HP']);
  assert.equal(theirs.length, 1);
});

test('files from before relics were recorded still load', async () => {
  const { runs, recorded } = await profile([{ relics: undefined }]);
  assert.equal(runs[0].players[0].relics, null);
  assert.deepEqual(recorded.builds, []);
});

test('a build survives changing some relics, but not most of them or the Nightfarer', async () => {
  const { recorded } = await profile([
    { relics: [[A, B, C, D, E, F]], won: true },
    { relics: [[A, B, C, D, G, H]], won: false }, // Two changed.
    { relics: [[A, B, C]], won: true }, // A normal expedition takes three.
    { relics: [[A, B, C, D, E, F]], heroId: 3 },
    { relics: [[E, F, G, H, A]] }, // Mostly different by now.
  ]);
  assert.deepEqual(recorded.builds.map(({ hero, runs, wins, relics }) => [hero.id, runs, wins, relics.length]), [
    [9, 3, 2, 6], [3, 1, 1, 6], [9, 1, 1, 5],
  ]);
});

test('a build is named after the effect most of its relics share, whatever its strength', async () => {
  const themed = [[A[0], [POTS]], [B[0], [POTS_1, POTS]], [C[0], [POTS_1]], D];
  const { recorded } = await profile([{ relics: [themed] }]);
  assert.deepEqual(recorded.builds[0].theme, { effect: 'Improved Throwing Pot Damage', relics: 3 });
});
