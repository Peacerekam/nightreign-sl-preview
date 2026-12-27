import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { weapon } from '../src/gameData.js';
import { readProfile } from '../src/index.js';
import { parseSave } from '../src/profile.js';

/*
 * Run against your own save after a game patch:
 *   $env:NIGHTREIGN_SAVE = "$env:APPDATA\Nightreign\<steam id>\NR0000.sl2"; npm test
 * Nothing here is specific to one player: a correctly read save must agree with itself.
 */
const path = process.env.NIGHTREIGN_SAVE;
const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);

test('a real save is internally consistent', { skip: path ? false : 'NIGHTREIGN_SAVE is not set' }, async () => {
  const { lifetime, deepOfNight, runs } = await parseSave(await readFile(path));

  assert.equal(sum(lifetime.heroes, 'runs'), lifetime.runs, 'runs per hero add up to all runs');
  assert.equal(sum(lifetime.heroes, 'wins'), lifetime.wins, 'wins per hero add up to all wins');
  assert.equal(sum(lifetime.nightlords, 'wins'), lifetime.wins, 'wins per Nightlord add up to all wins');

  const deep = runs.filter((run) => run.deepOfNight);
  for (const run of deep) {
    const { ratingBefore, ratingAfter } = run.deepOfNight;
    if (run.won) assert.ok(ratingAfter > ratingBefore, `run ${run.number}: a win raises the rating`);
    else assert.ok(ratingAfter <= ratingBefore, `run ${run.number}: a loss never raises it`);
  }
  if (deep.length) assert.equal(deep.at(-1).deepOfNight.ratingAfter, deepOfNight.rating);

  assert.ok(runs.every((run) => run.details), 'every logged run has a detail file');
  for (const { number, won, party, players, details } of runs) {
    const label = `run ${number}`;
    const count = (...types) => details.events.filter((event) => types.includes(event.type)).length;
    assert.ok(count(5001, 5005) <= party.rescues, `${label}: the party made every rescue the owner saw`);
    assert.equal(count(9500, 9501) > 0, !won && count(9500, 9501) > 0, `${label}: nobody wins after "Defeated by"`);
    for (const { seat } of players.slice(1)) assert.ok([1, 2, 3].includes(seat), `${label}: seats are 1-3`);
    for (const event of details.events) {
      if (event.x === null) continue;
      assert.ok(event.x > 0 && event.x < 1536 && event.y > 0 && event.y < 1536, `${label}: events are on the map`);
    }
  }
});

test('the Night closes in on where the player stood', { skip: path ? false : 'NIGHTREIGN_SAVE is not set' }, async () => {
  const { runs } = await parseSave(await readFile(path));
  let [inside, checked] = [0, 0];
  for (const { details } of runs) {
    const route = details.routes[0].flat();
    for (const { stage, radius, x, y, to } of details.circles) {
      const i = route.findIndex((value, at) => at % 3 === 0 && value * 1000 > to);
      if (stage !== 2 || i < 3) continue;
      checked += 1;
      if (Math.hypot(route[i - 2] - x, route[i - 1] - y) <= radius + 10) inside += 1;
    }
  }
  // Someone lying dead or fighting at the edge is fine; a wrong coordinate formula puts nearly all outside.
  assert.ok(inside / checked > 0.8, `${inside} of ${checked} inside the last circle`);
});

test('every death has a cause', { skip: path ? false : 'NIGHTREIGN_SAVE is not set' }, async () => {
  const { recorded } = await readProfile(await readFile(path));
  assert.equal(sum(recorded.survival.killers, 'runs'), recorded.survival.deaths);
});

test('weapon rarity agrees with the event log', { skip: path ? false : 'NIGHTREIGN_SAVE is not set' }, async () => {
  const { runs } = await parseSave(await readFile(path));
  // Events that say "rare", "legendary" and "legendary, made in the Crater". Red finds (1240) keep a rare weapon's ID.
  const expected = { 1220: 'rare', 1230: 'legendary', 1240: 'rare', 1430: 'legendary' };
  for (const { number, details, deepOfNight, players } of runs) {
    for (const { type, subjectId } of details.events) {
      if (type in expected) assert.equal(weapon(subjectId).rarity, expected[type], `run ${number}: ${subjectId}`);
    }
    const reds = players.flatMap(({ weapons }) => weapons).filter(({ red }) => red);
    if (!deepOfNight) assert.equal(reds.length, 0, `run ${number}: red weapons only exist in Deep of Night`);
    for (const { id } of reds) assert.equal(weapon(id).rarity, 'rare', `run ${number}: red ${id}`);
  }
});

test('current streaks match the victories at the end of the log', { skip: path ? false : 'NIGHTREIGN_SAVE is not set' }, async () => {
  const { lifetime, deepOfNight, runs } = await parseSave(await readFile(path));
  const lastWins = (group) => group.length - 1 - group.findLastIndex((run) => !run.won);
  const deep = runs.filter((run) => run.deepOfNight);
  assert.equal(lastWins(deep), deepOfNight.currentStreak);
  // Pinned runs from long ago leave gaps, so the log can only show a streak at least this long.
  assert.ok(lastWins(runs.filter((run) => !run.deepOfNight)) >= Math.min(1, lifetime.currentStreak));
});

test('every relic and its effects have a name', { skip: path ? false : 'NIGHTREIGN_SAVE is not set' }, async () => {
  const { runs } = await readProfile(await readFile(path));
  for (const { number, players } of runs) {
    for (const { name, effects, curses } of players.flatMap(({ relics }) => relics ?? [])) {
      assert.doesNotMatch([name, ...effects, ...curses].join(), /#\d/, `run ${number}`);
    }
  }
});
