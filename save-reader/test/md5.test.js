import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { md5 } from '../src/md5.js';

test('matches a known MD5 for every way the last block can fill up', () => {
  // Lengths around 56 and 64 are where the padding spills into an extra block.
  for (const length of [0, 1, 3, 55, 56, 57, 63, 64, 65, 119, 120, 128, 1000, 100_003]) {
    const data = randomBytes(length);
    assert.equal(Buffer.from(md5(data)).toString('hex'), createHash('md5').update(data).digest('hex'), `${length} bytes`);
  }
});

test('hashes data that does not start at the beginning of its buffer', () => {
  const data = randomBytes(203);
  const expected = createHash('md5').update(data.subarray(3)).digest('hex');
  assert.equal(Buffer.from(md5(new Uint8Array(data).subarray(3))).toString('hex'), expected);
});
