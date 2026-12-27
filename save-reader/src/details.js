import { asciiBytes, Bytes } from './bytes.js';
import { SaveFormatError } from './container.js';
import { inflate } from './inflate.js';

/*
 * Entry 12 holds one compressed file per logged expedition: the Night's circles,
 * map markers, everyone's route and a timestamped event log. Offsets and how
 * they were verified are in docs/save-format.md.
 */
const SLOT = { first: 0x14, size: 0x8c04, count: 100 };
export const CIRCLE_SIZE = 22;
export const MARKER_SIZE = 12;
export const MARKER_ICON_SIZE = 10;
export const ROUTE_POINT_SIZE = 8;
export const EVENT_SIZE = 25;
export const PLAYERS = 3;
/** Files from before this version, from the game's first months, end with something else. */
export const FIRST_VERSION_WITH_RELICS = 9;
export const WEAPON_SIZE = 80;
export const PLAYER_NAME_SIZE = 42;
export const RELICS = 6;
export const RELIC_SIZE = 28;
/** Relic IDs carry a flag in their top bit. */
const RELIC_ID_MASK = 0x7fffffff;
const NONE = 0xffffffff;

/** Real files are about 20 KB. The limit stops a crafted file from inflating without end. */
const MAX_DETAIL_SIZE = 1024 * 1024;

const MARKER_ADDED = 0;
const MARKER_CHANGED = 2;

/** What the number attached to an event refers to. */
const SUBJECTS = { 1: 'enemy', 3: 'weapon', 5: 'player' };

/** Returns a Map of run number to that run's detail file, still compressed. */
export async function extractDetails(entry) {
  if (entry.ascii(4, 4) !== 'RSLT') throw new SaveFormatError('This save has no expedition details.');
  const files = [];
  for (let i = 0; i < SLOT.count; i += 1) {
    const at = SLOT.first + i * SLOT.size;
    if (at + 4 > entry.length) break;
    const size = entry.u32(at);
    if (size === 0 || size > SLOT.size) continue; // Never used.
    files.push(entry.slice(at + 4, at + 4 + size));
  }
  // Which run a file belongs to is only written inside it.
  return new Map(await Promise.all(files.map(async (file) => [(await decompress(file)).u32(4), file])));
}

export const parseDetail = async (file) => readDetail(await decompress(file));

export async function decompress(dcx) {
  const sizes = dcx.indexOf(asciiBytes('DCS\0'));
  const data = dcx.indexOf(asciiBytes('DCA\0'));
  if (dcx.ascii(0, 4) !== 'DCX\0' || sizes === -1 || data === -1) {
    throw new SaveFormatError('The expedition details are damaged.');
  }
  const packedSize = dcx.u32BigEndian(sizes + 8);
  try {
    return new Bytes(await inflate(dcx.slice(data + 8, data + 8 + packedSize).array, 'deflate', MAX_DETAIL_SIZE));
  } catch {
    throw new SaveFormatError('The expedition details are damaged.');
  }
}

function readDetail(file) {
  let at = 8;
  const list = (count, size, readItem) => {
    const items = Array.from({ length: count }, (_, i) => readItem(at + i * size));
    at += count * size;
    return items;
  };
  const count = () => {
    at += 2;
    return file.u16(at - 2);
  };

  at += 1;
  const circles = list(file.u8(8), CIRCLE_SIZE, (p) => ({
    day: file.u8(p) + 1,
    stage: file.u8(p + 1),
    radius: Math.round(file.f32(p + 2)),
    x: Math.round(file.f32(p + 6)),
    y: Math.round(file.f32(p + 10)),
    from: file.u32(p + 14),
    to: file.u32(p + 18),
  }));
  at += 4; // Seed of the map layout.
  const mapId = file.u8(at);
  at += 1;
  const markers = list(count(), MARKER_SIZE, (p) => ({
    id: file.u32(p),
    kind: file.u8(p + 4),
    // Two packed coordinates, or the marker's new icon when it changes.
    y: unpackCoordinate(file.u16(p + 5) & 0xfff),
    x: unpackCoordinate(file.u16(p + 6) >> 4),
    icon: file.u16(p + 6),
  }));
  const icons = new Map(list(count(), MARKER_ICON_SIZE, (p) => [file.u32(p), file.u16(p + 4)]));
  const routes = [];
  for (let i = 0; i < PLAYERS; i += 1) routes.push(readRoute(list(count(), ROUTE_POINT_SIZE, (p) => p), file));
  const events = list(count(), EVENT_SIZE, (p) => readEvent(file, p));

  // Equipment at the end: only the relics are not in the expedition log as well.
  let relics = null;
  if (file.u32(0) >= FIRST_VERSION_WITH_RELICS) {
    at += 2 + file.u16(at) * WEAPON_SIZE;
    at += 2 + file.u16(at) * PLAYER_NAME_SIZE;
    relics = Array.from({ length: PLAYERS }, () => {
      const [powers, effects] = [count(), count()];
      at += powers * 4 + effects * 5;
      return list(RELICS, RELIC_SIZE, (p) => readRelic(file, p)).filter(Boolean);
    });
  }

  return { relics, mapId, circles: circles.filter(({ stage }) => stage > 0), markers: finalMarkers(markers, icons), routes, events };
}

/**
 * One list per unbroken stretch, each a flat [seconds, x, y, seconds, x, y...].
 * Points where the player had not moved are left out. The game stores 0,0 while
 * it has no position for someone, which is what ends a stretch.
 */
function readRoute(offsets, file) {
  const stretches = [];
  let current = null;
  let pending = null;
  const finish = () => {
    if (pending) current.push(...pending);
    pending = null;
    current = null;
  };
  for (const p of offsets) {
    const position = file.u32(p + 4);
    if (position >>> 8 === 0) {
      finish();
      continue;
    }
    const point = [
      Math.round(file.u32(p) / 1000),
      unpackCoordinate(position >>> 20),
      unpackCoordinate((position >>> 8) & 0xfff),
    ];
    if (current && point[1] === current.at(-2) && point[2] === current.at(-1)) {
      pending = point; // Standing still. Only the last such point matters: it says for how long.
      continue;
    }
    if (!current) stretches.push((current = []));
    // They stood there until this moment, rather than drifting towards the new point all along.
    if (pending) current.push(...pending);
    current.push(...point);
    pending = null;
  }
  if (current) finish();
  return stretches;
}

/**
 * Positions are metres from the map's top-left corner (the map is 1536 m wide),
 * stored as a 12-bit float: 4 bits of exponent, 8 bits of mantissa, offset by 8.
 */
export function unpackCoordinate(packed) {
  const exponent = packed >> 8;
  const mantissa = (packed & 0xff) + 0.5;
  return Math.round(2 ** (exponent + 3) * (1 + mantissa / 256) - 8);
}

/** The map as it looked at the end: each marker once, with the last icon it was given. */
function finalMarkers(markers, icons) {
  const changed = new Map(markers.filter(({ kind }) => kind === MARKER_CHANGED).map(({ id, icon }) => [id, icon]));
  const seen = new Set();
  return markers.flatMap(({ id, kind, x, y }) => {
    const icon = changed.get(id) ?? icons.get(id) ?? 0;
    if (kind !== MARKER_ADDED || icon === 0 || seen.has(id)) return [];
    seen.add(id);
    return { icon, x, y };
  });
}

function readRelic(file, p) {
  const id = file.u32(p);
  if (id === 0 || id === NONE) return null;
  const three = (at) => [0, 4, 8].map((offset) => file.u32(at + offset)).filter((effect) => effect !== NONE && effect !== 0);
  return { id: id & RELIC_ID_MASK, effectIds: three(p + 4), curseIds: three(p + 16) };
}

function readEvent(file, p) {
  const [x, y] = [file.f32(p + 13), file.f32(p + 17)];
  const placed = x !== 0 || y !== 0;
  return {
    at: file.u32(p),
    type: file.u32(p + 4),
    subject: SUBJECTS[file.u8(p + 8)] ?? null,
    subjectId: file.u32(p + 9),
    x: placed ? Math.round(x) : null,
    y: placed ? Math.round(y) : null,
  };
}
