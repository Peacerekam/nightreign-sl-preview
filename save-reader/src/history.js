import { Bytes } from './bytes.js';
import { SaveFormatError } from './container.js';
import { inflate } from './inflate.js';
import { countLifetimeRuns, extractHistory, identifyRun, parseHistory } from './profile.js';

/*
 * The game forgets everything but the last 100 expeditions. A history is what
 * one save holds, or several saves of the same character put together:
 *
 *   { owner, character: Uint8Array, runs: [{ record: Uint8Array, detail: Uint8Array | null }] }
 *
 * `owner` is a Steam ID. A history also names everyone the player went out
 * with, so it is theirs to keep and share, never ours to send anywhere.
 */

/** Start times are the player's local clock, which jumps when they travel or summer time ends. */
const CLOCK_JUMP_MS = 48 * 60 * 60 * 1000;

const BACKUP_FORMAT = 'nightreign-hub-history';
const BACKUP_VERSION = 1;
/** About 20 000 expeditions. The limit stops a crafted file from inflating without end. */
const MAX_BACKUP_SIZE = 256 * 1024 * 1024;

/** Reads an NR0000.sl2 file or a backup made by packHistory. */
export async function readHistory(file) {
  const bytes = new Bytes(file);
  const isGzip = bytes.length > 2 && bytes.u8(0) === 0x1f && bytes.u8(1) === 0x8b;
  const history = isGzip ? await unpackHistory(bytes.array) : await extractHistory(file);
  await parseHistory(history); // Throws if anything in it is unreadable, before it is mixed with good runs.
  return history;
}

/**
 * Whether two histories are of one character. Someone who starts over gets the
 * same run numbers again, so those must agree about when each run took place.
 */
export function belongTogether(a, b) {
  if (a.owner !== b.owner) return false;
  const startOf = new Map();
  for (const { number, startedAt } of [...a.runs, ...b.runs].map(identifyRun)) {
    if (startOf.has(number) && startOf.get(number) !== startedAt) return false;
    startOf.set(number, startedAt);
  }
  const starts = [...startOf]
    .sort(([one], [other]) => one - other)
    .flatMap(([, startedAt]) => (startedAt ? [Date.parse(`${startedAt}Z`)] : []));
  return starts.every((start, i) => i === 0 || start > starts[i - 1] - CLOCK_JUMP_MS);
}

/** Every run of both, with the lifetime statistics of whichever is further along. */
export function mergeHistories(a, b) {
  const [older, newer] = countLifetimeRuns(a) > countLifetimeRuns(b) ? [b, a] : [a, b];
  const runs = new Map(older.runs.map((run) => [identifyRun(run).number, run]));
  for (const run of newer.runs) {
    const { number } = identifyRun(run);
    runs.set(number, { record: run.record, detail: run.detail ?? runs.get(number)?.detail ?? null });
  }
  return {
    owner: newer.owner,
    character: newer.character,
    runs: [...runs].sort(([one], [other]) => one - other).map(([, run]) => run),
  };
}

/** How many of the runs in `history` are not in `known`. */
export function countNewRuns(history, known) {
  const numbers = new Set(known.runs.map((run) => identifyRun(run).number));
  return history.runs.filter((run) => !numbers.has(identifyRun(run).number)).length;
}

// --- Backups ---------------------------------------------------------------

/** One line of JSON that says how long each part is, then all the parts, gzipped. Returns a Uint8Array. */
export async function packHistory({ owner, character, runs }) {
  const header = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    owner,
    character: character.length,
    runs: runs.map(({ record, detail }) => [record.length, detail?.length ?? 0]),
  };
  const parts = runs.flatMap(({ record, detail }) => (detail ? [record, detail] : [record]));
  const plain = new Blob([`${JSON.stringify(header)}\n`, character, ...parts]);
  return new Uint8Array(await new Response(plain.stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
}

async function unpackHistory(file) {
  const damaged = () => new SaveFormatError('This backup is damaged. Try another copy of it.');
  let plain;
  try {
    plain = await inflate(file, 'gzip', MAX_BACKUP_SIZE);
  } catch {
    throw damaged();
  }
  const headerEnd = plain.indexOf(0x0a);
  let header;
  try {
    header = JSON.parse(new TextDecoder().decode(plain.subarray(0, Math.max(0, headerEnd))));
  } catch {
    header = null;
  }
  if (header?.format !== BACKUP_FORMAT) throw new SaveFormatError('That file is not a save or a backup of one.');
  if (header.version !== BACKUP_VERSION) {
    throw new SaveFormatError('This backup was made by a newer version of this site. Reload the page and try again.');
  }

  let at = headerEnd + 1;
  const take = (length) => {
    if (!Number.isInteger(length) || length < 1 || at + length > plain.length) throw damaged();
    at += length;
    return plain.slice(at - length, at);
  };
  if (typeof header.owner !== 'string' || !Array.isArray(header.runs)) throw damaged();
  return {
    owner: header.owner,
    character: take(header.character),
    runs: header.runs.map((lengths) => {
      if (!Array.isArray(lengths)) throw damaged();
      const [record, detail] = lengths;
      return { record: take(record), detail: detail === 0 ? null : take(detail) };
    }),
  };
}
