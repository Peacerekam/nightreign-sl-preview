import { asciiBytes, Bytes, utf16Bytes } from './bytes.js';
import {
  CIRCLE_SIZE,
  EVENT_SIZE,
  FIRST_VERSION_WITH_RELICS,
  MARKER_ICON_SIZE,
  MARKER_SIZE,
  PLAYER_NAME_SIZE,
  PLAYERS,
  RELICS,
  RELIC_SIZE,
  ROUTE_POINT_SIZE,
  WEAPON_SIZE,
  decompress,
} from './details.js';
import { CHARACTER, CHARACTER_SIZE, LOG, NAME_BYTES, PLAYER, RECORD, TABLE, TALISMANS, WEAPON } from './profile.js';

/*
 * Makes a history that can be shown to anyone. Saves have Steam IDs in places
 * this project does not know, so nothing is searched for and removed. Instead,
 * everything starts out blank and only the fields the site reads are copied.
 */
export const DEMO_OWNER = 'demo';
export const DEMO_NAME = 'Demo player';
const companionName = (n) => `Companion ${n}`;

const U8 = 1;
const U16 = 2;
const U32 = 4;
const U64 = 8;

const CHARACTER_FIELDS = [
  'rating', 'runs', 'wins', 'currentStreak', 'bestStreak', 'deepCurrentStreak', 'deepBestStreak', 'peakDepth', 'peakRating',
].map((field) => [CHARACTER[field], U32]);
const RECORD_FIELDS = [
  [RECORD.number, U32],
  [RECORD.startedAt, U64],
  [RECORD.durationMs, U32],
  [RECORD.pinned, U32],
  ...['endedIn', 'won', 'mode', 'nightlord', 'everdark', 'matchDepth', 'depthBefore', 'depthAfter'].map((field) => [RECORD[field], U8]),
  [RECORD.partyTotals, 5 * U32],
  [RECORD.ratingBefore, U16],
  [RECORD.ratingAfter, U16],
];
const PLAYER_FIELDS = [
  [PLAYER.seat, U32],
  [PLAYER.hero, U16],
  [PLAYER.level, U32],
  [PLAYER.flaskCharges, U32],
  [PLAYER.runes, U32],
  ...Array.from({ length: WEAPON.count }, (_, i) => PLAYER.weapons + i * WEAPON.size).flatMap((at) => [
    [at, U32],
    [at + WEAPON.quality, U8],
  ]),
  [PLAYER.talismans, TALISMANS * U32],
];

/** The same expeditions, without anything that says whose they are or who came along. */
export async function anonymizeHistory({ character, runs }) {
  const names = new Map();
  const rename = (name, isOwner) => {
    if (isOwner) return DEMO_NAME;
    // One name per person, so that whoever comes along often still does.
    if (!names.has(name)) names.set(name, companionName(names.size + 1));
    return names.get(name);
  };
  return {
    owner: DEMO_OWNER,
    character: anonymizeCharacter(new Bytes(character)),
    runs: await Promise.all(
      runs.map(async ({ record, detail }) => ({
        record: anonymizeRecord(new Bytes(record), rename),
        detail: detail && (await anonymizeDetail(new Bytes(detail))),
      })),
    ),
  };
}

function copyFields(source, target, fields, base = 0) {
  for (const [at, size] of fields) target.set(source.slice(base + at, base + at + size).array, base + at);
}

function anonymizeCharacter(source) {
  const target = new Uint8Array(CHARACTER_SIZE);
  copyFields(source, target, CHARACTER_FIELDS);
  target.set(utf16Bytes(DEMO_NAME));
  for (const table of [CHARACTER.heroTable, CHARACTER.nightlordTable]) {
    const rows = source.u32(table + 8);
    copyFields(source, target, [[table + 4, 2 * U32]]);
    for (let row = table + TABLE.headerSize; row < table + TABLE.headerSize + rows * TABLE.rowSize; row += TABLE.rowSize) {
      // The three bytes after the ID are flags nobody has explained.
      copyFields(source, target, [[row, U8], [row + 4, 2 * U32]]);
    }
  }
  return target;
}

function anonymizeRecord(source, rename) {
  const target = new Uint8Array(LOG.recordSize);
  copyFields(source, target, RECORD_FIELDS);
  for (let i = 0; i < PLAYER.count; i += 1) {
    const base = RECORD.players + i * PLAYER.size;
    const name = source.text(base + PLAYER.name, NAME_BYTES);
    if (!name) continue;
    copyFields(source, target, PLAYER_FIELDS, base);
    target.set(utf16Bytes(rename(name, i === 0)), base + PLAYER.name);
  }
  return target;
}

/** Rebuilds the file part by part. The list of names and Steam IDs is left out, as are weapons and effects nobody reads. */
async function anonymizeDetail(packed) {
  const file = await decompress(packed);
  const parts = [];
  let at = 0;
  const copy = (size) => {
    parts.push(file.slice(at, at + size).array);
    at += size;
  };
  /** Copies only the first `kept` bytes of each item. What follows them is not understood. */
  const copyList = (size, kept = size) => {
    const count = file.u16(at);
    copy(2);
    for (let i = 0; i < count; i += 1) {
      parts.push(file.slice(at, at + kept).array, new Uint8Array(size - kept));
      at += size;
    }
  };
  const skipList = (size) => {
    at += 2 + file.u16(at) * size;
    parts.push(new Uint8Array(2)); // A list of none.
  };

  copy(9 + file.u8(8) * CIRCLE_SIZE);
  parts.push(new Uint8Array(4)); // Seed of the map layout.
  at += 4;
  copy(1);
  copyList(MARKER_SIZE, 8);
  copyList(MARKER_ICON_SIZE, 6);
  for (let i = 0; i < PLAYERS; i += 1) copyList(ROUTE_POINT_SIZE);
  copyList(EVENT_SIZE, 21);
  if (file.u32(0) >= FIRST_VERSION_WITH_RELICS) {
    skipList(WEAPON_SIZE);
    skipList(PLAYER_NAME_SIZE);
    for (let i = 0; i < PLAYERS; i += 1) {
      const [powers, effects] = [file.u16(at), file.u16(at + 2)];
      parts.push(new Uint8Array(4));
      at += 4 + powers * 4 + effects * 5;
      copy(RELICS * RELIC_SIZE);
    }
  }
  return compress(parts);
}

/** Wraps a detail file the way the game does, as far as decompress looks. */
async function compress(parts) {
  const stream = new Blob(parts).stream().pipeThrough(new CompressionStream('deflate'));
  const data = new Uint8Array(await new Response(stream).arrayBuffer());
  const header = new Uint8Array(0x4c);
  header.set(asciiBytes('DCX\0'), 0);
  header.set(asciiBytes('DCS\0'), 0x18);
  new DataView(header.buffer).setUint32(0x20, data.length, false);
  header.set(asciiBytes('DCP\0DFLT'), 0x24);
  header.set(asciiBytes('DCA\0'), 0x44);
  const file = new Uint8Array(header.length + data.length);
  file.set(header);
  file.set(data, header.length);
  return file;
}
