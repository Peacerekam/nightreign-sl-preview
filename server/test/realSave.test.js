import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { parseSave } from '../src/save/profile.js';

/*
 * Run against your own save after a game patch:
 *   $env:NIGHTREIGN_SAVE = "$env:APPDATA\Nightreign\<steam id>\NR0000.sl2"; npm test
 * Nothing here is specific to one player: a correctly read save must agree with itself.
 */
const path = process.env.NIGHTREIGN_SAVE;
const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);

test('a real save is internally consistent', { skip: path ? false : 'NIGHTREIGN_SAVE is not set' }, async () => {
  const { lifetime, deepOfNight, runs } = parseSave(await readFile(path));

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
});
