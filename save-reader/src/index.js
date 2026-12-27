/*
 * Reads Elden Ring: Nightreign saves. Uses only web standards (Web Crypto,
 * DecompressionStream), so the same code runs in browsers and in Node.
 */
import { parseSave } from './profile.js';
import { buildProfile } from './stats.js';

export { SaveFormatError } from './container.js';
export { MIN_RUNS_FOR_MATCHUP } from './stats.js';

/** Takes the contents of an NR0000.sl2 file (ArrayBuffer or Uint8Array) and returns the player's profile. */
export async function readProfile(file) {
  return buildProfile(await parseSave(file));
}
