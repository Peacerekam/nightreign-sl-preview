import { createCipheriv, createHash, randomBytes } from 'node:crypto';

/*
 * Builds an encrypted .sl2 from scratch so tests need no real player's save.
 * Offsets are written out here on purpose rather than imported from the parser:
 * if the parser's offsets drift, these tests must fail.
 */
const KEY = Buffer.from('18F6326605BD178A5524523AC0A0C609', 'hex');
const FILETIME_UNIX_EPOCH = 116444736000000000n;

export function fakeSave({ name = 'Tarnished', namePosition = 0x4000, character = {}, runs = [] } = {}) {
  const entries = Array.from({ length: 14 }, () => Buffer.alloc(0x40));
  entries[0] = characterEntry({ name, namePosition, ...character });
  entries[10] = menuEntry(name, runs);
  return pack(entries);
}

export function fakeRun(overrides = {}) {
  return {
    number: 1,
    startedAt: '2026-03-01T20:15:00',
    durationMs: 2_400_000,
    won: true,
    endedIn: 4,
    mode: 0,
    nightlordId: 0,
    everdark: false,
    players: [{ name: 'Tarnished', heroId: 1, level: 15, runes: 600_000, weaponIds: [3_000_000] }],
    ...overrides,
  };
}

function characterEntry({
  name, namePosition, rating = 0, runs = 0, wins = 0, currentStreak = 0, bestStreak = 0,
  peakDepth = 0, peakRating = 0, heroes = {}, nightlords = {},
}) {
  const entry = Buffer.alloc(namePosition + 0x2c000);
  // The same name can turn up earlier in the entry; the parser must not stop at it.
  entry.write(`${name}\0`, 0x100, 'utf16le');
  entry.write(`${name}\0`, namePosition, 'utf16le');
  const put = (offset, value) => entry.writeUInt32LE(value, namePosition + offset);
  put(0x104, rating);
  put(0xdbb5, runs);
  put(0xdbb9, wins);
  put(0xdbc5, currentStreak);
  put(0xdbc9, bestStreak);
  put(0xdbd1, peakDepth);
  put(0xdbd5, peakRating);
  const table = (offset, firstId, rows) => {
    put(offset + 4, 1024);
    put(offset + 8, 10);
    for (let i = 0; i < 10; i += 1) {
      const [a, b] = rows[firstId + i] ?? [0, 0];
      // The bytes above the ID hold unrelated flags in real saves.
      put(offset + 12 + i * 12, (0x02020000 + firstId + i) >>> 0);
      put(offset + 16 + i * 12, a);
      put(offset + 20 + i * 12, b);
    }
  };
  table(0x2a77d, 1, heroes);
  table(0x2b939, 0, nightlords);
  return entry;
}

function menuEntry(name, runs) {
  const log = 0x548c;
  const entry = Buffer.alloc(log + 0x1c + 100 * 0x750 + 0x100);
  entry.write(`${name}\0`, 0x1962, 'utf16le');
  entry.write('RSCL', log, 'latin1');
  runs.forEach((run, slot) => {
    const record = entry.subarray(log + 0x1c + slot * 0x750, log + 0x1c + (slot + 1) * 0x750);
    record.writeUInt32LE(9, 0x00);
    record.writeUInt32LE(run.number, 0x04);
    record.writeBigUInt64LE(BigInt(Date.parse(`${run.startedAt}Z`)) * 10_000n + FILETIME_UNIX_EPOCH, 0x08);
    record.writeUInt32LE(run.durationMs, 0x10);
    record.writeUInt32LE(run.pinned ? 1 : 0, 0x18);
    record[0x28] = run.endedIn;
    record[0x2c] = run.won ? 1 : 0;
    record[0x2d] = run.mode;
    record[0x2e] = run.nightlordId;
    record[0x2f] = run.everdark ? 1 : 0;
    if (run.deepOfNight) {
      const { matchDepth, before, after } = run.deepOfNight;
      record[0x44] = matchDepth;
      [record[0x748], record[0x74c]] = [before[0], after[0]];
      record.writeUInt16LE(before[1], 0x749);
      record.writeUInt16LE(after[1], 0x74d);
    }
    run.players.forEach((player, seat) => {
      const block = record.subarray(0x58 + seat * 0x250, 0x58 + (seat + 1) * 0x250);
      block.write(`${player.name}\0`, 0x04, 'utf16le');
      block.writeUInt16LE(player.heroId, 0x26);
      block.writeUInt32LE(player.level, 0x28);
      block.writeUInt32LE(player.runes, 0x30);
      for (let i = 0; i < 6; i += 1) {
        block.writeUInt32LE(player.weaponIds[i] ?? 0xffffffff, 0x48 + i * 0x50);
      }
    });
  });
  return entry;
}

function pack(entries) {
  const sealed = entries.map((content) => {
    const padded = Buffer.alloc(Math.ceil((content.length + 32) / 16) * 16);
    content.copy(padded);
    const md5At = padded.length - 28;
    createHash('md5').update(padded.subarray(4, md5At)).digest().copy(padded, md5At);
    const iv = randomBytes(16);
    const cipher = createCipheriv('aes-128-cbc', KEY, iv);
    cipher.setAutoPadding(false);
    return Buffer.concat([iv, cipher.update(padded), cipher.final()]);
  });
  const header = Buffer.alloc(0x40 + sealed.length * 0x20);
  header.write('BND4', 0, 'latin1');
  header.writeUInt32LE(sealed.length, 0x0c);
  let offset = header.length;
  sealed.forEach((entry, i) => {
    header.writeBigUInt64LE(BigInt(entry.length), 0x40 + i * 0x20 + 0x08);
    header.writeUInt32LE(offset, 0x40 + i * 0x20 + 0x10);
    offset += entry.length;
  });
  return Buffer.concat([header, ...sealed]);
}
