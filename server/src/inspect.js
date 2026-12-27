/** Prints a save's profile as JSON: npm run inspect -- "C:\path\to\NR0000.sl2" */
import { readFile } from 'node:fs/promises';
import { parseSave } from './save/profile.js';
import { buildProfile } from './stats.js';

const path = process.argv[2];
if (!path) {
  console.error('Usage: npm run inspect -- <path to NR0000.sl2>');
  process.exit(1);
}
console.log(JSON.stringify(buildProfile(parseSave(await readFile(path))), null, 2));
