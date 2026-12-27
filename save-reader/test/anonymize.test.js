import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DEMO_NAME, DEMO_OWNER, anonymizeHistory } from '../src/anonymize.js';
import { Bytes, utf16Bytes } from '../src/bytes.js';
import { decompress } from '../src/details.js';
import { describeHistory, packHistory, readHistory } from '../src/index.js';
import { fakePlayer, fakeRun, fakeSave } from './fakeSave.js';

const STEAM_ID = 0x0110000112345678n;
const DEMO = new URL('../../client/src/demo.bin', import.meta.url);
const realSave = process.env.NIGHTREIGN_SAVE;

/** Everything in a history, unpacked. */
const partsOf = async ({ character, runs }) => [
  new Bytes(character),
  ...runs.map(({ record }) => new Bytes(record)),
  ...(await Promise.all(runs.filter(({ detail }) => detail).map(({ detail }) => decompress(new Bytes(detail))))),
];
/** The upper half of every personal Steam ID, as it lies in a file. */
const STEAM_ID_MARK = Uint8Array.of(0x01, 0x00, 0x10, 0x01);
const namesIn = ({ name, runs }) => new Set([name, ...runs.flatMap(({ players }) => players.map((player) => player.name))]);

async function assertAnonymous(history) {
  assert.equal(history.owner, DEMO_OWNER);
  for (const part of await partsOf(history)) assert.equal(part.indexOf(STEAM_ID_MARK), -1, 'no Steam ID');
  for (const name of namesIn(await describeHistory(history))) {
    assert.ok(name === DEMO_NAME || /^Companion \d+$/.test(name), 'no real name');
  }
}

/** The profile with every name replaced by the order in which it first turns up. */
function withoutNames(profile) {
  const names = [...namesIn(profile)];
  const plain = structuredClone(profile);
  plain.name = 0;
  for (const run of plain.runs) {
    for (const player of run.players) player.name = names.indexOf(player.name);
    for (const event of run.details?.timeline ?? []) if (event.player !== undefined) event.text = null;
  }
  // Sorted by name among equals, so the order may differ.
  plain.recorded.companions = plain.recorded.companions.map(({ runs, wins }) => `${runs}/${wins}`).sort();
  return plain;
}

test('nothing personal is left, and everything else is', async () => {
  const party = (...names) => names.map((name, i) => fakePlayer({ name, seat: i + 1 }));
  const details = {
    circles: [[0, 1, 200, 700, 700, 1000, 2000]],
    markers: [[1, 0x700, 0x700, 5]],
    routes: [[[0, 0x700, 0x710], [5000, 0x720, 0x730]]],
    events: [[1000, 9100], [3000, 5005, 5, 2]],
    relics: [[[100, [7000000]]]],
  };
  const history = await readHistory(
    fakeSave({
      steamId: STEAM_ID,
      name: 'Secret Owner',
      character: { runs: 3, wins: 2, heroes: { 1: [3, 2] }, nightlords: { 0: [2, 0] } },
      runs: [
        fakeRun({ number: 1, players: party('Secret Owner', 'Secret Friend', 'Stranger'), details }),
        fakeRun({ number: 2, players: party('Secret Owner', 'Secret Friend'), won: false, endedIn: 1 }),
      ],
    }),
  );
  // Whatever this project does not know about must not come along either.
  new DataView(history.character.buffer, history.character.byteOffset).setBigUint64(0x900, STEAM_ID, true);
  new DataView(history.runs[0].record.buffer, history.runs[0].record.byteOffset).setBigUint64(0x1c, STEAM_ID, true);

  const demo = await anonymizeHistory(history);
  await assertAnonymous(demo);
  for (const part of await partsOf(demo)) assert.equal(part.indexOf(utf16Bytes('Secret')), -1);
  const profile = await describeHistory(demo);
  assert.deepEqual(withoutNames(profile), withoutNames(await describeHistory(history)));
  assert.equal(profile.recorded.companions[0].runs, 2, 'someone who came along twice is still one person');
  assert.deepEqual(await readHistory(await packHistory(demo)), demo);
});

test('the demo on the site opens and names nobody', async () => {
  const history = await readHistory(await readFile(DEMO));
  await assertAnonymous(history);
  assert.ok(history.runs.length > 0);
});

test('a real save says the same without its names', { skip: realSave ? false : 'NIGHTREIGN_SAVE is not set' }, async () => {
  const history = await readHistory(await readFile(realSave));
  const demo = await anonymizeHistory(history);
  await assertAnonymous(demo);
  assert.deepEqual(withoutNames(await describeHistory(demo)), withoutNames(await describeHistory(history)));
});
