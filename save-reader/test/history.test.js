import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import {
  SaveFormatError, belongTogether, countNewRuns, describeHistory, mergeHistories, packHistory, readHistory,
} from '../src/index.js';
import { fakeRun, fakeSave } from './fakeSave.js';

const DAY = 24 * 60 * 60 * 1000;
const FIRST = Date.parse('2026-03-01T20:00:00Z');

/** One run a day, numbered from 1. */
const run = (number, overrides) =>
  fakeRun({ number, startedAt: new Date(FIRST + number * DAY).toISOString().slice(0, 19), details: {}, ...overrides });
const save = (numbers, { character, ...rest } = {}) =>
  readHistory(
    fakeSave({
      runs: numbers.map((number) => run(number)),
      character: { runs: Math.max(0, ...numbers), wins: 1, ...character },
      ...rest,
    }),
  );
const numbersIn = async (history) => (await describeHistory(history)).runs.map(({ number }) => number).reverse();

test('a newer save adds its runs to the ones already kept', async () => {
  const [old, recent] = [await save([1, 2, 3]), await save([3, 4, 5])];
  assert.ok(belongTogether(old, recent));
  assert.equal(countNewRuns(recent, old), 2);
  for (const merged of [mergeHistories(old, recent), mergeHistories(recent, old)]) {
    assert.deepEqual(await numbersIn(merged), [1, 2, 3, 4, 5]);
    const { lifetime, recorded } = await describeHistory(merged);
    assert.equal(lifetime.runs, 5, 'lifetime numbers come from the save that is further along');
    assert.equal(recorded.runs, 5);
  }
});

test('merging the same save again changes nothing', async () => {
  const history = await save([1, 2, 3]);
  assert.deepEqual(mergeHistories(history, await save([1, 2, 3])), history);
  assert.equal(countNewRuns(history, history), 0);
});

test('a run keeps its details when a later save no longer has them', async () => {
  const old = await save([1]);
  const recent = await readHistory(fakeSave({ runs: [run(1, { details: undefined, pinned: true })], character: { runs: 2 } }));
  const [merged] = (await describeHistory(mergeHistories(old, recent))).runs;
  assert.ok(merged.details);
  assert.equal(merged.pinned, true);
});

test('saves of someone else, or from before starting over, are not mixed', async () => {
  const mine = await save([1, 2, 3, 4]);
  assert.equal(belongTogether(mine, await save([5, 6], { steamId: 2n })), false, 'another player');

  const later = (number) => run(number, { startedAt: `2027-01-0${number}T20:00:00` });
  const startedOver = await readHistory(fakeSave({ runs: [later(1), later(2)] }));
  assert.equal(belongTogether(mine, startedOver), false, 'the same numbers at other times');
  const [{ record }] = startedOver.runs;
  assert.equal(belongTogether({ ...mine, runs: mine.runs.slice(2) }, { ...startedOver, runs: [{ record, detail: null }] }), false,
    'a low number after a high one');
});

test('flying west does not make a player look like someone else', async () => {
  const before = await readHistory(fakeSave({ runs: [run(1, { startedAt: '2026-03-02T20:00:00' })] }));
  const after = await readHistory(fakeSave({ runs: [run(2, { startedAt: '2026-03-02T12:00:00' })] }));
  assert.ok(belongTogether(before, after));
});

test('a backup gives back exactly what went in', async () => {
  const history = mergeHistories(await save([1, 2]), await readHistory(fakeSave({ runs: [run(3, { details: undefined })], character: { runs: 3 } })));
  assert.deepEqual(await readHistory(await packHistory(history)), history);
  const empty = await save([]);
  assert.deepEqual(await readHistory(await packHistory(empty)), empty);
});

test('rejects files that are not intact backups', async () => {
  const good = Buffer.from(await packHistory(await save([1, 2])));
  const packed = (header, body = '') => gzipSync(`${JSON.stringify(header)}\n${body}`);
  const format = 'nightreign-hub-history';
  const badFiles = {
    truncated: good.subarray(0, good.length - 50),
    'some other gzip': gzipSync('hello'),
    'some other JSON': packed({ hello: 1 }),
    'null as JSON': packed(null),
    'a future version': packed({ format, version: 99 }),
    'no runs': packed({ format, version: 1, owner: '1', character: 3 }, 'abc'),
    'parts longer than the file': packed({ format, version: 1, owner: '1', character: 999, runs: [] }, 'abc'),
    'negative length': packed({ format, version: 1, owner: '1', character: -1, runs: [] }, 'abc'),
    'a character that is not one': packed({ format, version: 1, owner: '1', character: 3, runs: [] }, 'abc'),
    'runs that are not lists': packed({ format, version: 1, owner: '1', character: 3, runs: [7] }, 'abc'),
  };
  for (const [label, file] of Object.entries(badFiles)) await assert.rejects(readHistory(file), SaveFormatError, label);
});
