import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createApp } from '../src/app.js';
import { fakeRun, fakeSave } from './fakeSave.js';

let server;
let url;
before(async () => {
  server = createApp().listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  url = `http://127.0.0.1:${server.address().port}/api/profile`;
});
after(() => server.close());

const upload = (body, type = 'application/octet-stream') =>
  fetch(url, { method: 'POST', headers: { 'Content-Type': type }, body });

test('returns the profile for an uploaded save', async () => {
  const response = await upload(fakeSave({ runs: [fakeRun({ number: 5 })] }));
  assert.equal(response.status, 200);
  const profile = await response.json();
  assert.equal(profile.name, 'Tarnished');
  assert.equal(profile.runs[0].nightlord.expedition, 'Tricephalos');
});

test('explains what is wrong with a bad file', async () => {
  for (const response of [await upload('not a save'), await upload('{}', 'application/json'), await upload('')]) {
    assert.equal(response.status, 422);
    assert.ok((await response.json()).error.length > 10);
  }
});

test('refuses oversized uploads', async () => {
  const response = await upload(Buffer.alloc(33 * 1024 * 1024));
  assert.equal(response.status, 413);
});
