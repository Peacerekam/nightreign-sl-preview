/** Prints a save's profile as JSON: npm run inspect -- "C:\path\to\NR0000.sl2" */
import { readFile } from 'node:fs/promises';
import { readProfile } from './index.js';

const path = process.argv[2];
if (!path) {
  console.error('Usage: npm run inspect -- <path to NR0000.sl2>');
  process.exit(1);
}
console.log(JSON.stringify(await readProfile(await readFile(path)), null, 2));
