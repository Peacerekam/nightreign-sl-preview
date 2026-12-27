import { inflateSync } from 'node:zlib';
import { SaveFormatError } from './container.js';

/*
 * Entry 12 holds one compressed file per logged expedition: the Night's circles,
 * map markers, everyone's route and a timestamped event log. Offsets and how
 * they were verified are in docs/save-format.md.
 */
const SLOT = { first: 0x14, size: 0x8c04, count: 100 };
const CIRCLE_SIZE = 22;
const MARKER_SIZE = 12;
const MARKER_ICON_SIZE = 10;
const ROUTE_POINT_SIZE = 8;
const EVENT_SIZE = 25;
const PLAYERS = 3;

/** Real files are about 20 KB. The limit stops a crafted upload from inflating without end. */
const MAX_DETAIL_SIZE = 1024 * 1024;

const MARKER_ADDED = 0;
const MARKER_CHANGED = 2;

/** What the number attached to an event refers to. */
const SUBJECTS = { 1: 'enemy', 3: 'weapon', 5: 'player' };

/** Returns a Map of run number to details. */
export function parseDetails(entry) {
  if (entry.toString('latin1', 4, 8) !== 'RSLT') throw new SaveFormatError('This save has no expedition details.');
  const details = new Map();
  for (let i = 0; i < SLOT.count; i += 1) {
    const at = SLOT.first + i * SLOT.size;
    if (at + 4 > entry.length) break;
    const size = entry.readUInt32LE(at);
    if (size === 0 || size > SLOT.size) continue; // Never used.
    const file = decompress(entry.subarray(at + 4, at + 4 + size));
    details.set(file.readUInt32LE(4), readDetail(file));
  }
  return details;
}

function decompress(dcx) {
  const sizes = dcx.indexOf('DCS\0', 0, 'latin1');
  const data = dcx.indexOf('DCA\0', 0, 'latin1');
  if (dcx.toString('latin1', 0, 4) !== 'DCX\0' || sizes === -1 || data === -1) {
    throw new SaveFormatError('The expedition details are damaged.');
  }
  const packedSize = dcx.readUInt32BE(sizes + 8);
  try {
    return inflateSync(dcx.subarray(data + 8, data + 8 + packedSize), { maxOutputLength: MAX_DETAIL_SIZE });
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
    return file.readUInt16LE(at - 2);
  };

  at += 1;
  const circles = list(file[8], CIRCLE_SIZE, (p) => ({
    day: file[p] + 1,
    stage: file[p + 1],
    radius: Math.round(file.readFloatLE(p + 2)),
    x: Math.round(file.readFloatLE(p + 6)),
    y: Math.round(file.readFloatLE(p + 10)),
    from: file.readUInt32LE(p + 14),
    to: file.readUInt32LE(p + 18),
  }));
  at += 4; // Seed of the map layout.
  const mapId = file[at];
  at += 1;
  const markers = list(count(), MARKER_SIZE, (p) => ({
    id: file.readUInt32LE(p),
    kind: file[p + 4],
    // Two packed coordinates, or the marker's new icon when it changes.
    y: unpackCoordinate(file.readUInt16LE(p + 5) & 0xfff),
    x: unpackCoordinate(file.readUInt16LE(p + 6) >> 4),
    icon: file.readUInt16LE(p + 6),
  }));
  const icons = new Map(list(count(), MARKER_ICON_SIZE, (p) => [file.readUInt32LE(p), file.readUInt16LE(p + 4)]));
  const routes = [];
  for (let i = 0; i < PLAYERS; i += 1) routes.push(readRoute(list(count(), ROUTE_POINT_SIZE, (p) => p), file));
  const events = list(count(), EVENT_SIZE, (p) => readEvent(file, p));

  return { mapId, circles: circles.filter(({ stage }) => stage > 0), markers: finalMarkers(markers, icons), routes, events };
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
    const position = file.readUInt32LE(p + 4);
    if (position >>> 8 === 0) {
      finish();
      continue;
    }
    const point = [
      Math.round(file.readUInt32LE(p) / 1000),
      unpackCoordinate(position >>> 20),
      unpackCoordinate((position >>> 8) & 0xfff),
    ];
    if (current && point[1] === current.at(-2) && point[2] === current.at(-1)) {
      pending = point; // Standing still. Only the last such point matters, to show for how long.
      continue;
    }
    if (!current) stretches.push((current = []));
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

function readEvent(file, p) {
  const [x, y] = [file.readFloatLE(p + 13), file.readFloatLE(p + 17)];
  const placed = x !== 0 || y !== 0;
  return {
    at: file.readUInt32LE(p),
    type: file.readUInt32LE(p + 4),
    subject: SUBJECTS[file[p + 8]] ?? null,
    subjectId: file.readUInt32LE(p + 9),
    x: placed ? Math.round(x) : null,
    y: placed ? Math.round(y) : null,
  };
}
