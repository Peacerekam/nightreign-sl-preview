/** Makes the demo the site offers from a real save: npm run make-demo -- "C:\path\to\NR0000.sl2" */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { anonymizeHistory } from './anonymize.js';
import { packHistory, readHistory } from './index.js';

const path = process.argv[2];
if (!path) {
  console.error('Usage: npm run make-demo -- <path to NR0000.sl2>');
  process.exit(1);
}
const target = fileURLToPath(new URL('../../client/src/demo.bin', import.meta.url));
const history = await anonymizeHistory(await readHistory(await readFile(path)));
await writeFile(target, await packHistory(history));
console.log(`Wrote ${history.runs.length} expeditions to ${target}`);
