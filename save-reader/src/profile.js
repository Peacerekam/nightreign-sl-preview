import { asciiBytes, Bytes, utf16Bytes } from './bytes.js';
import { EXPECTED_ENTRIES, SaveFormatError, openSave } from './container.js';
import { extractDetails, parseDetail } from './details.js';

/*
 * Field offsets inside the decrypted entries. How each one was worked out and
 * verified is written down in docs/save-format.md.
 */

/** Entry 0: the character. Offsets are relative to the character's name. */
export const CHARACTER = {
  rating: 0x104,
  runs: 0xdbb5,
  wins: 0xdbb9,
  currentStreak: 0xdbbd,
  bestStreak: 0xdbc1,
  deepCurrentStreak: 0xdbc5,
  deepBestStreak: 0xdbc9,
  peakDepth: 0xdbd1,
  peakRating: 0xdbd5,
  heroTable: 0x2a77d,
  nightlordTable: 0x2b939,
};
export const TABLE = { headerSize: 12, capacity: 1024, rowSize: 12, maxRows: 64 };
/** From the name to the end of the last table: everything we read about the character. */
export const CHARACTER_SIZE = CHARACTER.nightlordTable + TABLE.headerSize + TABLE.maxRows * TABLE.rowSize;

/** Entry 10: the menu profile, with the character name and the expedition log. */
const MENU = { entry: 10, steamId: 0x08, name: 0x1962 };
export const NAME_BYTES = 0x22;
const CHARACTER_ENTRY = 0;
const DETAILS_ENTRY = 12;

export const LOG = { magic: 'RSCL', firstRecord: 0x1c, recordSize: 0x750, records: 100 };
export const RECORD = {
  number: 0x04,
  startedAt: 0x08,
  durationMs: 0x10,
  pinned: 0x18,
  endedIn: 0x28,
  won: 0x2c,
  mode: 0x2d,
  nightlord: 0x2e,
  everdark: 0x2f,
  partyTotals: 0x30,
  matchDepth: 0x44,
  players: 0x58,
  depthBefore: 0x748,
  ratingBefore: 0x749,
  depthAfter: 0x74c,
  ratingAfter: 0x74d,
};
export const PLAYER = {
  size: 0x250,
  count: 3,
  seat: 0x00,
  name: 0x04,
  hero: 0x26,
  level: 0x28,
  flaskCharges: 0x2c,
  runes: 0x30,
  weapons: 0x48,
  talismans: 0x228,
};
export const WEAPON = { size: 0x50, count: 6, quality: 0x1e };
/** The red armaments of Deep of Night. 2 means an ordinary armament with a demerit. */
const QUALITY_RED = 3;
export const TALISMANS = 2;
/** What an empty slot holds: nothing, zero, or bare hands. */
const EMPTY_SLOTS = [0xffffffff, 0, 110_000];
/** Talisman IDs carry the game's "accessory" category in their top bits. */
const ITEM_ID_MASK = 0x0fffffff;

const MODE_DEEP_OF_NIGHT = 2;
const ENDINGS = ['day1', 'night1', 'day2', 'night2', 'nightlord'];

const FILETIME_UNIX_EPOCH = 116444736000000000n;

/**
 * Takes out of an NR0000.sl2 file only what this project reads, still in the
 * game's own format: { owner, character, runs: [{ record, detail }] }. That is
 * a few MB less than the file, and can be parsed again whenever the parser
 * learns to read more. `detail` is null when the game has none for a run.
 * Throws SaveFormatError when the file is not a readable Nightreign save.
 */
export async function extractHistory(file) {
  const save = openSave(file);
  if (save.count !== EXPECTED_ENTRIES) {
    throw new SaveFormatError(
      'This looks like a save from another FromSoftware game. Nightreign’s is called NR0000.sl2.',
    );
  }
  return explainingRangeErrors(async () => {
    const [character, menu, detailsEntry] = await Promise.all(
      [CHARACTER_ENTRY, MENU.entry, DETAILS_ENTRY].map((entry) => save.read(entry)),
    );
    const name = menu.text(MENU.name, NAME_BYTES);
    if (!name) throw new SaveFormatError('This save has no character in it yet.');
    const details = await extractDetails(detailsEntry);
    return {
      owner: menu.u64(MENU.steamId).toString(),
      // Copies, because these are slices that would keep the whole decrypted entry in memory.
      character: findCharacter(character, name).array.slice(),
      runs: extractRecords(menu).map((record) => ({
        record: record.array.slice(),
        detail: details.get(record.u32(RECORD.number))?.array.slice() ?? null,
      })),
    };
  });
}

/** Turns what extractHistory returned, or several of those merged, into plain data. */
export async function parseHistory({ character, runs }) {
  return explainingRangeErrors(async () => ({
    ...readCharacter(new Bytes(character)),
    runs: await Promise.all(
      runs.map(async ({ record, detail }) => ({
        ...readRun(new Bytes(record)),
        details: detail && (await parseDetail(new Bytes(detail))),
      })),
    ),
  }));
}

/** A whole file at once. */
export const parseSave = async (file) => parseHistory(await extractHistory(file));

/** What tells one run from another, without parsing the rest. */
export function identifyRun({ record }) {
  const bytes = new Bytes(record);
  return { number: bytes.u32(RECORD.number), startedAt: readLocalTime(bytes, RECORD.startedAt) };
}

export const countLifetimeRuns = ({ character }) => new Bytes(character).u32(CHARACTER.runs);

async function explainingRangeErrors(read) {
  try {
    return await read();
  } catch (error) {
    // Reading past the end of an entry means the layout is not the one we know.
    if (error instanceof RangeError) {
      throw new SaveFormatError('This save is laid out in a way this site does not know yet. The game may have been updated.');
    }
    throw error;
  }
}

/**
 * Everything before the name varies in length (it holds the inventory), so we
 * find the name first, then confirm we have the right spot by checking that the
 * two per-ID tables are where they should be.
 */
function findCharacter(entry, name) {
  const needle = utf16Bytes(`${name}\0`);
  for (let at = entry.indexOf(needle); at !== -1; at = entry.indexOf(needle, at + 1)) {
    const character = entry.slice(at, at + CHARACTER_SIZE);
    if (readTable(character, CHARACTER.heroTable) && readTable(character, CHARACTER.nightlordTable)) return character;
  }
  throw new SaveFormatError(
    'Found the character but not their statistics. The game may have been updated since this was written.',
  );
}

function readCharacter(character) {
  const u32 = (offset) => character.u32(offset);
  const heroes = readTable(character, CHARACTER.heroTable);
  const nightlords = readTable(character, CHARACTER.nightlordTable);
  if (!heroes || !nightlords) throw new SaveFormatError('The character’s statistics are damaged.');
  return {
    name: character.text(0, NAME_BYTES),
    lifetime: {
      runs: u32(CHARACTER.runs),
      wins: u32(CHARACTER.wins),
      currentStreak: u32(CHARACTER.currentStreak),
      bestStreak: u32(CHARACTER.bestStreak),
      heroes: heroes.map(({ id, a, b }) => ({ id, runs: a, wins: b })),
      nightlords: nightlords.map(({ id, a, b }) => ({ id, wins: a, everdarkWins: b })),
    },
    deepOfNight: {
      rating: u32(CHARACTER.rating),
      peakRating: u32(CHARACTER.peakRating),
      peakDepth: u32(CHARACTER.peakDepth),
      currentStreak: u32(CHARACTER.deepCurrentStreak),
      bestStreak: u32(CHARACTER.deepBestStreak),
    },
  };
}

/** [u32 tag][u32 capacity = 1024][u32 rows] then rows of [u8 id + 3 other bytes][u32][u32]. */
function readTable(buffer, at) {
  if (at + TABLE.headerSize > buffer.length) return null;
  const rows = buffer.u32(at + 8);
  if (buffer.u32(at + 4) !== TABLE.capacity || rows === 0 || rows > TABLE.maxRows) return null;
  return Array.from({ length: rows }, (_, i) => {
    const row = at + TABLE.headerSize + i * TABLE.rowSize;
    return { id: buffer.u8(row), a: buffer.u32(row + 4), b: buffer.u32(row + 8) };
  });
}

/** The in-game "result history": a ring buffer of the last 100 expeditions, returned oldest first. */
function extractRecords(menu) {
  const log = menu.indexOf(asciiBytes(LOG.magic));
  if (log === -1) throw new SaveFormatError('This save has no expedition history.');
  const records = [];
  for (let i = 0; i < LOG.records; i += 1) {
    const at = log + LOG.firstRecord + i * LOG.recordSize;
    if (at + LOG.recordSize > menu.length) break;
    const record = menu.slice(at, at + LOG.recordSize);
    // Slots that were never used have run number 0.
    if (record.u32(RECORD.number) !== 0) records.push(record);
  }
  return records.sort((a, b) => a.u32(RECORD.number) - b.u32(RECORD.number));
}

function readRun(record) {
  const deepOfNight = record.u8(RECORD.mode) === MODE_DEEP_OF_NIGHT;
  const players = Array.from({ length: PLAYER.count }, (_, i) => {
    const at = RECORD.players + i * PLAYER.size;
    return readPlayer(record.slice(at, at + PLAYER.size));
  });
  return {
    number: record.u32(RECORD.number),
    startedAt: readLocalTime(record, RECORD.startedAt),
    durationMs: record.u32(RECORD.durationMs),
    pinned: record.u32(RECORD.pinned) === 1,
    won: record.u8(RECORD.won) === 1,
    endedIn: ENDINGS[record.u8(RECORD.endedIn)] ?? null,
    nightlordId: record.u8(RECORD.nightlord),
    everdark: record.u8(RECORD.everdark) === 1,
    party: {
      enemies: record.u32(RECORD.partyTotals),
      greatEnemies: record.u32(RECORD.partyTotals + 4),
      treasure: record.u32(RECORD.partyTotals + 8),
      graces: record.u32(RECORD.partyTotals + 12),
      rescues: record.u32(RECORD.partyTotals + 16),
    },
    deepOfNight: deepOfNight
      ? {
          matchDepth: record.u8(RECORD.matchDepth),
          depthBefore: record.u8(RECORD.depthBefore),
          ratingBefore: record.u16(RECORD.ratingBefore),
          depthAfter: record.u8(RECORD.depthAfter),
          ratingAfter: record.u16(RECORD.ratingAfter),
        }
      : null,
    // The save's owner always comes first. Empty seats have no name.
    players: players.filter((player) => player.name),
  };
}

function readPlayer(block) {
  const filledSlots = (first, count, size) =>
    Array.from({ length: count }, (_, i) => first + i * size).filter((at) => !EMPTY_SLOTS.includes(block.u32(at)));
  return {
    // How the event log refers to this player: 1-3, in the order the party was made.
    seat: block.u32(PLAYER.seat),
    name: block.text(PLAYER.name, NAME_BYTES),
    heroId: block.u16(PLAYER.hero),
    level: block.u32(PLAYER.level),
    flaskCharges: block.u32(PLAYER.flaskCharges),
    runes: block.u32(PLAYER.runes),
    weapons: filledSlots(PLAYER.weapons, WEAPON.count, WEAPON.size).map((at) => ({
      id: block.u32(at),
      red: block.u8(at + WEAPON.quality) === QUALITY_RED,
    })),
    talismanIds: filledSlots(PLAYER.talismans, TALISMANS, 4).map((at) => block.u32(at) & ITEM_ID_MASK),
  };
}

/**
 * The game writes a Windows FILETIME holding the player's *local* clock, with
 * no time zone. We keep it that way: "2026-04-15T00:16:38", deliberately no Z.
 */
function readLocalTime(buffer, at) {
  const ms = (buffer.u64(at) - FILETIME_UNIX_EPOCH) / 10_000n;
  const date = new Date(Number(ms));
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 19);
}
