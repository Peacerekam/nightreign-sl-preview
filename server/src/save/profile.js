import { EXPECTED_ENTRIES, SaveFormatError, openSave } from './container.js';

/*
 * Field offsets inside the decrypted entries. How each one was worked out and
 * verified is written down in docs/save-format.md.
 */

/** Entry 0: the character. Offsets are relative to the character's name. */
const CHARACTER = {
  rating: 0x104,
  runs: 0xdbb5,
  wins: 0xdbb9,
  currentStreak: 0xdbc5,
  bestStreak: 0xdbc9,
  peakDepth: 0xdbd1,
  peakRating: 0xdbd5,
  heroTable: 0x2a77d,
  nightlordTable: 0x2b939,
};
const TABLE = { headerSize: 12, capacity: 1024, rowSize: 12, maxRows: 64 };

/** Entry 10: the menu profile, with the character name and the expedition log. */
const MENU = { entry: 10, name: 0x1962 };
const NAME_BYTES = 0x22;

const LOG = { magic: 'RSCL', firstRecord: 0x1c, recordSize: 0x750, records: 100 };
const RECORD = {
  number: 0x04,
  startedAt: 0x08,
  durationMs: 0x10,
  pinned: 0x18,
  endedIn: 0x28,
  won: 0x2c,
  mode: 0x2d,
  nightlord: 0x2e,
  everdark: 0x2f,
  matchDepth: 0x44,
  players: 0x58,
  depthBefore: 0x748,
  ratingBefore: 0x749,
  depthAfter: 0x74c,
  ratingAfter: 0x74d,
};
const PLAYER = { size: 0x250, count: 3, name: 0x04, hero: 0x26, level: 0x28, runes: 0x30, weapons: 0x48 };
const WEAPON = { size: 0x50, count: 6, empty: 0xffffffff };

const MODE_DEEP_OF_NIGHT = 2;
const ENDINGS = ['day1', 'night1', 'day2', 'night2', 'nightlord'];

const FILETIME_UNIX_EPOCH = 116444736000000000n;

/**
 * Turns the bytes of an NR0000.sl2 file into plain data.
 * Throws SaveFormatError when the file is not a readable Nightreign save.
 */
export function parseSave(file) {
  const save = openSave(file);
  if (save.count !== EXPECTED_ENTRIES) {
    throw new SaveFormatError(
      `Expected a Nightreign save with ${EXPECTED_ENTRIES} entries but found ${save.count}.`,
    );
  }
  try {
    const menu = save.read(MENU.entry);
    const name = readName(menu, MENU.name);
    if (!name) throw new SaveFormatError('This save has no character in it yet.');
    return { name, ...readCharacter(save.read(0), name), runs: readExpeditionLog(menu) };
  } catch (error) {
    // Reading past the end of an entry means the layout is not the one we know.
    if (error instanceof RangeError) {
      throw new SaveFormatError('The save has a layout this version does not understand.');
    }
    throw error;
  }
}

function readName(buffer, at) {
  const text = buffer.toString('utf16le', at, at + NAME_BYTES);
  const end = text.indexOf('\0');
  return end === -1 ? text : text.slice(0, end);
}

/**
 * Everything before the name varies in length (it holds the inventory), so we
 * find the name first, then confirm we have the right spot by checking that the
 * two per-ID tables are where they should be.
 */
function readCharacter(character, name) {
  const needle = Buffer.from(`${name}\0`, 'utf16le');
  for (let at = character.indexOf(needle); at !== -1; at = character.indexOf(needle, at + 1)) {
    const heroes = readTable(character, at + CHARACTER.heroTable);
    const nightlords = readTable(character, at + CHARACTER.nightlordTable);
    if (heroes && nightlords) {
      const u32 = (offset) => character.readUInt32LE(at + offset);
      return {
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
        },
      };
    }
  }
  throw new SaveFormatError(
    'Found the character but not their statistics. The game may have been updated since this was written.',
  );
}

/** [u32 tag][u32 capacity = 1024][u32 rows] then rows of [u8 id + 3 other bytes][u32][u32]. */
function readTable(buffer, at) {
  if (at + TABLE.headerSize > buffer.length) return null;
  const rows = buffer.readUInt32LE(at + 8);
  if (buffer.readUInt32LE(at + 4) !== TABLE.capacity || rows === 0 || rows > TABLE.maxRows) return null;
  return Array.from({ length: rows }, (_, i) => {
    const row = at + TABLE.headerSize + i * TABLE.rowSize;
    return { id: buffer[row], a: buffer.readUInt32LE(row + 4), b: buffer.readUInt32LE(row + 8) };
  });
}

/** The in-game "result history": a ring buffer of the last 100 expeditions, returned oldest first. */
function readExpeditionLog(menu) {
  const log = menu.indexOf(LOG.magic, 0, 'latin1');
  if (log === -1) throw new SaveFormatError('This save has no expedition history.');
  const runs = [];
  for (let i = 0; i < LOG.records; i += 1) {
    const at = log + LOG.firstRecord + i * LOG.recordSize;
    if (at + LOG.recordSize > menu.length) break;
    const record = menu.subarray(at, at + LOG.recordSize);
    // Slots that were never used have run number 0.
    if (record.readUInt32LE(RECORD.number) !== 0) runs.push(readRun(record));
  }
  return runs.sort((a, b) => a.number - b.number);
}

function readRun(record) {
  const deepOfNight = record[RECORD.mode] === MODE_DEEP_OF_NIGHT;
  const players = Array.from({ length: PLAYER.count }, (_, i) => {
    const at = RECORD.players + i * PLAYER.size;
    return readPlayer(record.subarray(at, at + PLAYER.size));
  });
  return {
    number: record.readUInt32LE(RECORD.number),
    startedAt: readLocalTime(record, RECORD.startedAt),
    durationMs: record.readUInt32LE(RECORD.durationMs),
    pinned: record.readUInt32LE(RECORD.pinned) === 1,
    won: record[RECORD.won] === 1,
    endedIn: ENDINGS[record[RECORD.endedIn]] ?? null,
    nightlordId: record[RECORD.nightlord],
    everdark: record[RECORD.everdark] === 1,
    deepOfNight: deepOfNight
      ? {
          matchDepth: record[RECORD.matchDepth],
          depthBefore: record[RECORD.depthBefore],
          ratingBefore: record.readUInt16LE(RECORD.ratingBefore),
          depthAfter: record[RECORD.depthAfter],
          ratingAfter: record.readUInt16LE(RECORD.ratingAfter),
        }
      : null,
    // The save's owner always comes first. Empty seats have no name.
    players: players.filter((player) => player.name),
  };
}

function readPlayer(block) {
  const weaponIds = Array.from({ length: WEAPON.count }, (_, i) =>
    block.readUInt32LE(PLAYER.weapons + i * WEAPON.size),
  );
  return {
    name: readName(block, PLAYER.name),
    heroId: block.readUInt16LE(PLAYER.hero),
    level: block.readUInt32LE(PLAYER.level),
    runes: block.readUInt32LE(PLAYER.runes),
    weaponIds: weaponIds.filter((id) => id !== WEAPON.empty && id !== 0),
  };
}

/**
 * The game writes a Windows FILETIME holding the player's *local* clock, with
 * no time zone. We keep it that way: "2026-04-15T00:16:38", deliberately no Z.
 */
function readLocalTime(buffer, at) {
  const ms = (buffer.readBigUInt64LE(at) - FILETIME_UNIX_EPOCH) / 10_000n;
  const date = new Date(Number(ms));
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 19);
}
