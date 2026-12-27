/*
 * Reads Elden Ring: Nightreign saves. Uses only web standards (Web Crypto,
 * DecompressionStream), so the same code runs in browsers and in Node.
 *
 * readHistory takes the runs out of a save, mergeHistories puts several saves
 * of one character together, and describeHistory makes the player's profile.
 */
import { readHistory } from './history.js';
import { parseHistory } from './profile.js';
import { buildProfile } from './stats.js';

export { SaveFormatError } from './container.js';
export { belongTogether, countNewRuns, mergeHistories, packHistory, readHistory } from './history.js';
export { MAP_NAMES } from './gameData.js';
export { MIN_RUNS_FOR_MATCHUP } from './stats.js';
export { deathsIn } from './timeline.js';

/** Turns a history into the profile the website shows. */
export const describeHistory = async (history) => buildProfile(await parseHistory(history));

/** The profile of a single NR0000.sl2 file or backup (ArrayBuffer or Uint8Array). */
export const readProfile = async (file) => describeHistory(await readHistory(file));
