import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readProfile } from '../src/index.js';
import names from '../src/gameNames.json' with { type: 'json' };
import { fakePlayer, fakeRun, fakeSave } from './fakeSave.js';

const armed = (...ids) => ids.map((id) => ({ id, red: false }));
const me = fakePlayer({ heroId: 3, weapons: armed(41_040_000, 41_750_002, 1_000_000) });
const friend = fakePlayer({ seat: 1, name: 'Friend', weapons: [] });

function profile(runs, character) {
  const numbered = runs.map((run, i) => fakeRun({ number: i + 1, players: [me, friend], ...run }));
  return readProfile(fakeSave({ runs: numbered, character }));
}

const idOf = (enemy) => Number(Object.keys(names.enemies).find((id) => names.enemies[id] === enemy));

/** Nightlords come hardest first, so look them up by ID. */
const at = ({ nightlords }, id) => nightlords.find((matchup) => matchup.id === id);

test('win rate per Nightlord, with Everdark split out', async () => {
  const { recorded } = await profile([
    { nightlordId: 1, won: true },
    { nightlordId: 1, won: false, everdark: true },
    { nightlordId: 1, won: true, everdark: true },
    { nightlordId: 2, won: true },
  ]);
  const adel = at(recorded, 1);
  assert.equal(adel.expedition, 'Gaping Jaw');
  assert.deepEqual([adel.runs, adel.wins], [3, 2]);
  assert.deepEqual(adel.everdark, { runs: 2, wins: 1, winRate: 0.5 });
  assert.equal(at(recorded, 5).winRate, null);
});

test('one unlucky run does not make a Nightlord the toughest', async () => {
  const { recorded } = await profile([
    { nightlordId: 3, won: false },
    ...[true, false, false, false].map((won) => ({ nightlordId: 4, won })),
    ...[true, true, true, false].map((won) => ({ nightlordId: 5, won })),
  ]);
  assert.equal(recorded.toughest.expedition, 'Equilibrious Beast');
  assert.equal(recorded.easiest.expedition, 'Darkdrift Knight');
});

test('counts a weapon type once per run, and companions without the owner', async () => {
  const { recorded } = await profile([{ won: true }, { won: false, endedIn: 1 }]);
  assert.deepEqual(recorded.weaponTypes.map(({ name, runs }) => [name, runs]), [['Bow', 2], ['Dagger', 2]]);
  assert.deepEqual(recorded.weapons.map(({ name }) => name).sort(), ['Dagger', "Ironeye's Bow", 'Serpent Bow']);
  assert.deepEqual(recorded.companions, [{ name: 'Friend', runs: 2, wins: 1, winRate: 0.5 }]);
  assert.deepEqual(recorded.lossesBy, [{ name: 'night1', runs: 1 }]);
});

test('newest run comes first and Deep of Night series stays in order', async () => {
  const deep = (before, after) => ({ mode: 2, deepOfNight: { matchDepth: 3, before, after } });
  const { runs, deepOfNight } = await profile(
    [deep([3, 3800], [4, 4000]), {}, deep([4, 4000], [3, 3750])],
    { rating: 3750, peakRating: 4000, peakDepth: 4 },
  );
  assert.deepEqual(runs.map((run) => run.number), [3, 2, 1]);
  assert.equal(deepOfNight.depth, 3);
  assert.deepEqual(deepOfNight.series.map((point) => point.ratingAfter), [4000, 3750]);
});

test('a brand new character has an empty profile rather than an error', async () => {
  const empty = await readProfile(fakeSave());
  assert.equal(empty.deepOfNight, null);
  assert.equal(empty.lifetime.winRate, null);
  assert.equal(empty.recorded.runs, 0);
  assert.equal(empty.recorded.toughest, null);
  assert.equal(empty.recorded.times.fastestWin, null);
  assert.equal(empty.recorded.longestLosingStreak.length, 0);
  assert.equal(empty.recorded.everdark.possible, 0);
});

test('a losing streak cannot jump the gap left by old pinned runs', async () => {
  const { recorded } = await profile([
    { number: 3, won: false, pinned: true },
    { number: 90, won: false },
    { number: 91, won: false },
    { number: 92, won: true },
    { number: 93, won: false },
  ]);
  assert.equal(recorded.longestLosingStreak.length, 2);
  assert.equal(recorded.olderPinned, 1);
});

test('Everdark odds leave out Nightlords that have no Everdark version', async () => {
  const { recorded } = await profile([
    { nightlordId: 7 },
    { nightlordId: 9 },
    { nightlordId: 0, everdark: true, won: false },
    { nightlordId: 0 },
    { nightlordId: 1, mode: 2, everdark: true, deepOfNight: { matchDepth: 3, before: [3, 2000], after: [3, 2200] } },
  ]);
  assert.equal(recorded.everdark.possible, 3);
  assert.deepEqual(recorded.everdark.everdark, { runs: 2, wins: 1, winRate: 0.5 });
  assert.equal(recorded.everdark.deepOfNight.possible, 1);
});

test('times: fastest, longest and average victory, and the final day on its own', async () => {
  const details = {
    events: [
      [1_800_000, 9104],
      [2_100_000, 10111, 1, 907_610_000],
    ],
  };
  const { recorded, runs } = await profile([
    { nightlordId: 5, durationMs: 2_000_000 },
    { nightlordId: 5, durationMs: 2_200_000, details },
    { nightlordId: 5, durationMs: 900_000, won: false, details },
  ]);
  assert.equal(recorded.times.fastestWin.durationMs, 2_000_000);
  assert.equal(recorded.times.longestWin.durationMs, 2_200_000);
  assert.equal(at(recorded, 5).averageWinMs, 2_100_000);
  assert.equal(at(recorded, 5).averageFinalDayMs, 300_000);
  assert.equal(runs[0].finalDayMs, null);
});

test('deaths, rescues and night bosses come from the event log', async () => {
  const { recorded, runs } = await profile([
    {
      won: false,
      endedIn: 3,
      details: {
        events: [
          [1, 9100],
          [100, 5011, 1, 904_690_000, 10, 20],
          [200, 5013, 0, 0, 10, 20],
          [300, 5001, 5, 1, 10, 20],
          [400, 5005, 5, 1, 10, 20],
          [500, 5005, 5, 1, 10, 20],
          [600, 9101],
          [700, 10111, 1, 905_820_600],
          [800, 9102],
          [900, 9103],
          [900_000, 9500, 1, 907_920_000, 10, 20],
        ],
      },
    },
  ]);
  const [run] = runs;
  assert.equal(run.deaths, 3); // Two along the way and the final defeat.
  assert.deepEqual(run.rescues, { given: 2, received: 1 });
  assert.deepEqual([run.players[1].rescuedYou, run.players[1].rescuedByYou], [1, 2]);
  assert.equal(run.details.timeline[1].text, 'Killed by Grafted Scion');
  assert.equal(run.details.timeline[2].text, 'Killed by environment');
  assert.equal(run.details.timeline[3].text, 'Rescued by Friend');
  assert.deepEqual(recorded.survival.killers, [
    { name: 'Dancer of the Boreal Valley', runs: 1 },
    { name: 'Grafted Scion', runs: 1 },
    { name: 'The environment', runs: 1 },
  ]);
  assert.equal(run.defeatedBy, 'Dancer of the Boreal Valley');
  assert.deepEqual(
    recorded.nightBosses.map(({ name, night, wins }) => [name, night, wins]),
    [['Dancer of the Boreal Valley', 2, 0], ['Great Red Bear', 1, 1]],
  );
});

test('explains what a Deep of Night victory was worth, or keeps quiet when it cannot', async () => {
  const deep = (after, overrides) => ({
    mode: 2,
    deepOfNight: { matchDepth: 4, before: [5, 6000], after: [5, after] },
    details: { events: [[0, 11350]] },
    ...overrides,
  });
  const { runs } = await profile([deep(6250), deep(6999), deep(6000, { won: false })]);
  const [lost, unexplained, won] = runs.map((run) => run.deepOfNight.gains);
  assert.deepEqual(won, [
    { reason: 'victory', points: 200 },
    { reason: 'belowDepth', points: -50 },
    { reason: 'concealedNightlord', points: 100 },
  ]);
  assert.equal(unexplained, null);
  assert.equal(lost, null);
});

test('rarity is the baseline plus upgrades, and red stands apart', async () => {
  const weapons = [
    { id: 41_750_002, red: false }, // Ironeye's Bow, common, upgraded twice
    { id: 19_020_001, red: false }, // Halo Scythe, rare, upgraded in the Crater
    { id: 19_020_000, red: true },
    { id: 21_060_000, red: false }, // Grafted Dragon, always legendary
    { id: 19_999_900, red: false }, // no such weapon
  ];
  const { runs, recorded } = await profile([{ players: [fakePlayer({ weapons })] }]);
  assert.deepEqual(
    runs[0].players[0].weapons.map(({ name, baseline, rarity }) => [name, baseline, rarity]),
    [
      ["Ironeye's Bow", 'common', 'rare'],
      ['Halo Scythe', 'rare', 'legendary'],
      ['Halo Scythe', 'rare', 'unique'],
      ['Grafted Dragon', 'legendary', 'legendary'],
      ['Weapon #19999900', null, null],
    ],
  );
  assert.equal(recorded.weapons.find(({ name }) => name === 'Halo Scythe').baseline, 'rare');
});

test('timeline finds carry their rarity', async () => {
  const events = [
    [1, 1220, 3, 19_020_000],
    [2, 1240, 3, 19_020_000],
    [3, 1430, 3, 19_020_001],
    [4, 11290, 1, 904_690_000],
  ];
  const { runs } = await profile([{ details: { events } }]);
  assert.deepEqual(
    runs[0].details.timeline.map(({ text, rarity }) => [text, rarity]),
    [
      ['Acquired Halo Scythe', 'rare'],
      ['Acquired Halo Scythe', 'unique'],
      ['Specially strengthened Halo Scythe', 'legendary'],
      ['Felled Grafted Scion', undefined],
    ],
  );
});

test('the last one down dies once, although the game logs it twice', async () => {
  const lost = (...events) => ({ won: false, details: { events } });
  const { recorded, runs } = await profile([
    lost([100_000, 5011, 1, 904_690_000], [900_000, 5011, 1, 907_610_000], [903_600, 9500, 1, 907_610_000]),
    lost([900_000, 5012], [903_600, 9500, 1, 907_610_000]),
    lost([700_000, 5012], [903_600, 9500, 1, 907_610_000]),
  ]);
  assert.deepEqual(runs.map((run) => run.deaths), [2, 1, 2]);
  assert.deepEqual(
    recorded.survival.killers.map((killer) => killer.runs),
    [3, 1, 1],
    'the entry that names an enemy is the one that counts',
  );
});

test('only a victory can be deathless', async () => {
  const wiped = { won: false, details: { events: [[900, 9500, 1, 907_610_000]] } };
  const unexplained = { won: false, details: { events: [] } };
  const { recorded, runs } = await profile([wiped, unexplained, { details: { events: [] } }]);
  assert.equal(recorded.survival.deathless, 1);
  assert.equal(recorded.survival.deaths, 1);
  assert.equal(recorded.survival.finalDefeats, 1);
  assert.equal(runs[2].deaths, 1);
});

test('nothing is called toughest without a real comparison', async () => {
  const against = (nightlordId, ...results) => results.map((won) => ({ nightlordId, won }));
  const onlyOne = await profile(against(0, true, false, true, true, true));
  assert.equal(onlyOne.recorded.toughest, null);
  const undefeated = await profile([...against(0, true, true, true, true), ...against(1, true, true, true, true)]);
  assert.equal(undefeated.recorded.toughest, null);
  assert.equal(undefeated.recorded.easiest, null);
});

test('one lost run does not put a Nightlord above those with a real record', async () => {
  const { recorded } = await profile([
    { nightlordId: 3, won: false },
    ...[true, false, false, false].map((won) => ({ nightlordId: 4, won })),
  ]);
  assert.deepEqual(recorded.nightlords.slice(0, 2).map(({ id }) => id), [4, 3]);
});

test('the Demon fight is one night boss, whichever name the game logs', async () => {
  const night = (event) => ({ details: { events: [[0, 9101], event] } });
  const { recorded } = await profile([
    night([10, 10111, 1, idOf('Demon from Below')]),
    { won: false, endedIn: 1, ...night([10, 9500, 1, idOf('Demon in Pain')]) },
  ]);
  assert.deepEqual(recorded.nightBosses.map(({ name, runs, wins }) => [name, runs, wins]), [['Demon from Below', 2, 1]]);
});
