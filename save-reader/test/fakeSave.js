import { createCipheriv, createHash, randomBytes } from 'node:crypto';
import { deflateSync } from 'node:zlib';

/*
 * Builds an encrypted .sl2 from scratch so tests need no real player's save.
 * Offsets are written out here on purpose rather than imported from the parser:
 * if the parser's offsets drift, these tests must fail.
 */
const KEY = Buffer.from('18F6326605BD178A5524523AC0A0C609', 'hex');
const FILETIME_UNIX_EPOCH = 116444736000000000n;

export function fakeSave({ steamId = 1n, name = 'Tarnished', namePosition = 0x4000, character = {}, runs = [] } = {}) {
  const entries = Array.from({ length: 14 }, () => Buffer.alloc(0x40));
  entries[0] = characterEntry({ name, namePosition, ...character });
  entries[10] = menuEntry(steamId, name, runs);
  entries[12] = detailsEntry(runs);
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
    party: [120, 12, 40, 10, 5],
    players: [fakePlayer()],
    ...overrides,
  };
}

export function fakePlayer(overrides = {}) {
  return {
    seat: 2, name: 'Tarnished', heroId: 1, level: 15, flaskCharges: 5, runes: 600_000,
    weapons: [{ id: 3_000_000, red: false }], talismanIds: [], ...overrides,
  };
}

function characterEntry({
  name, namePosition, rating = 0, runs = 0, wins = 0, currentStreak = 0, bestStreak = 0,
  deepCurrentStreak = 0, deepBestStreak = 0,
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
  put(0xdbbd, currentStreak);
  put(0xdbc1, bestStreak);
  put(0xdbc5, deepCurrentStreak);
  put(0xdbc9, deepBestStreak);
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

function menuEntry(steamId, name, runs) {
  const log = 0x548c;
  const entry = Buffer.alloc(log + 0x1c + 100 * 0x750 + 0x100);
  entry.writeBigUInt64LE(steamId, 0x08);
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
    run.party.forEach((value, i) => record.writeUInt32LE(value, 0x30 + i * 4));
    if (run.deepOfNight) {
      const { matchDepth, before, after } = run.deepOfNight;
      record[0x44] = matchDepth;
      [record[0x748], record[0x74c]] = [before[0], after[0]];
      record.writeUInt16LE(before[1], 0x749);
      record.writeUInt16LE(after[1], 0x74d);
    }
    run.players.forEach((player, seat) => {
      const block = record.subarray(0x58 + seat * 0x250, 0x58 + (seat + 1) * 0x250);
      block.writeUInt32LE(player.seat, 0x00);
      block.write(`${player.name}\0`, 0x04, 'utf16le');
      block.writeUInt16LE(player.heroId, 0x26);
      block.writeUInt32LE(player.level, 0x28);
      block.writeUInt32LE(player.flaskCharges, 0x2c);
      block.writeUInt32LE(player.runes, 0x30);
      for (let i = 0; i < 6; i += 1) {
        block.writeUInt32LE(player.weapons[i]?.id ?? 0xffffffff, 0x48 + i * 0x50);
        block[0x48 + i * 0x50 + 0x1e] = player.weapons[i]?.red ? 3 : 0;
      }
      for (let i = 0; i < 2; i += 1) {
        const id = player.talismanIds[i];
        block.writeUInt32LE(id === undefined ? 0xffffffff : 0x20000000 + id, 0x228 + i * 4);
      }
    });
  });
  return entry;
}

/** Runs without `details` get no detail file, as if the game had not written one. */
function detailsEntry(runs) {
  const slotSize = 0x8c04;
  const entry = Buffer.alloc(0x14 + 100 * slotSize);
  entry.write('RSLT', 4, 'latin1');
  runs.forEach(({ number, details }, slot) => {
    if (!details) return;
    const packed = deflateSync(details.raw ?? detailFile(number, details));
    const header = Buffer.alloc(0x4c);
    header.write('DCX\0', 0x00, 'latin1');
    header.write('DCS\0', 0x18, 'latin1');
    header.writeUInt32BE(packed.length, 0x20);
    header.write('DCP\0DFLT', 0x24, 'latin1');
    header.write('DCA\0', 0x44, 'latin1');
    const at = 0x14 + slot * slotSize;
    entry.writeUInt32LE(header.length + packed.length, at);
    Buffer.concat([header, packed]).copy(entry, at + 4);
  });
  return entry;
}

/** `relics`: per player a list of [id, effects, curses], in the files of today's game. `markers`: [id, x, y, icon, changedTo?] with x and y already packed; `routes`: lists of [ms, x, y]. */
function detailFile(number, { mapId = 0, circles = [], markers = [], routes = [], events = [], relics }) {
  const parts = [];
  const put = (size, write) => {
    const part = Buffer.alloc(size);
    write(part);
    parts.push(part);
  };
  const count = (value) => put(2, (b) => b.writeUInt16LE(value));

  put(9, (b) => (b.writeUInt32LE(relics ? 9 : 8, 0), b.writeUInt32LE(number, 4), (b[8] = circles.length)));
  for (const [day, stage, radius, x, y, from, to] of circles) {
    put(22, (b) => {
      [b[0], b[1]] = [day, stage];
      [radius, x, y].forEach((value, i) => b.writeFloatLE(value, 2 + i * 4));
      b.writeUInt32LE(from, 14);
      b.writeUInt32LE(to, 18);
    });
  }
  put(5, (b) => (b[4] = mapId));

  const changes = markers.filter((marker) => marker[4] !== undefined);
  count(markers.length + changes.length);
  for (const [id, x, y] of markers) {
    put(12, (b) => (b.writeUInt32LE(id, 0), b.writeUIntLE(y | (x << 12), 5, 3)));
  }
  for (const [id, , , , changedTo] of changes) {
    put(12, (b) => (b.writeUInt32LE(id, 0), (b[4] = 2), b.writeUIntLE(changedTo << 8, 5, 3)));
  }
  count(markers.length);
  for (const [id, , , icon] of markers) put(10, (b) => (b.writeUInt32LE(id, 0), b.writeUInt16LE(icon, 4)));

  for (let i = 0; i < 3; i += 1) {
    count(routes[i]?.length ?? 0);
    for (const [ms, x, y] of routes[i] ?? []) {
      put(8, (b) => (b.writeUInt32LE(ms, 0), b.writeUInt32LE(((x << 20) | (y << 8)) >>> 0, 4)));
    }
  }
  count(events.length);
  for (const [at, type, subject = 0, subjectId = 0xffffffff, x = 0, y = 0] of events) {
    put(25, (b) => {
      b.writeUInt32LE(at, 0);
      b.writeUInt32LE(type, 4);
      b[8] = subject;
      b.writeUInt32LE(subjectId, 9);
      b.writeFloatLE(x, 13);
      b.writeFloatLE(y, 17);
      b.writeInt32LE(-1, 21);
    });
  }
  if (relics) {
    // Weapons and names come first, then each player's powers, effects and six relics.
    count(2);
    put(2 * 80, () => {});
    count(1);
    put(42, () => {});
    for (let i = 0; i < 3; i += 1) {
      count(3);
      count(2);
      put(3 * 4 + 2 * 5, (b) => b.fill(0xaa));
      for (let slot = 0; slot < 6; slot += 1) {
        const [id, effects = [], curses = []] = relics[i]?.[slot] ?? [];
        put(28, (b) => {
          b.fill(0xff);
          if (id === undefined) return;
          b.writeUInt32LE((0x80000000 + id) >>> 0, 0);
          effects.forEach((effect, n) => b.writeUInt32LE(effect, 4 + n * 4));
          curses.forEach((curse, n) => b.writeUInt32LE(curse, 16 + n * 4));
        });
      }
    }
  }
  return Buffer.concat(parts);
}

function pack(entries) {
  const sealed = entries.map((content) => {
    const padded = Buffer.alloc(Math.ceil((content.length + 32) / 16) * 16);
    content.copy(padded);
    padded.fill(12, padded.length - 12); // Standard PKCS#7 padding, as the game writes it.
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
