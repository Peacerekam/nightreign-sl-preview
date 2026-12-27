import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { SaveFormatError } from './save/container.js';
import { parseSave } from './save/profile.js';
import { buildProfile } from './stats.js';

/** Real saves are 19.5 MB. */
const MAX_SAVE_SIZE = '32mb';
const CLIENT_BUILD = fileURLToPath(new URL('../../client/dist', import.meta.url));

export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  // The body is the raw .sl2 file. It is parsed in memory and never stored.
  app.post(
    '/api/profile',
    express.raw({ type: 'application/octet-stream', limit: MAX_SAVE_SIZE }),
    (req, res) => {
      if (!Buffer.isBuffer(req.body)) {
        throw new SaveFormatError('Send the save file as application/octet-stream.');
      }
      res.json(buildProfile(parseSave(req.body)));
    },
  );
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));

  if (existsSync(CLIENT_BUILD)) app.use(express.static(CLIENT_BUILD));

  // Express recognises error handlers by their four parameters.
  app.use((error, _req, res, _next) => {
    if (error instanceof SaveFormatError) return res.status(422).json({ error: error.message });
    if (error.type === 'entity.too.large') {
      return res.status(413).json({ error: 'That file is too big to be a Nightreign save.' });
    }
    if (error.status >= 400 && error.status < 500) {
      return res.status(error.status).json({ error: 'The upload could not be read.' });
    }
    console.error(error);
    return res.status(500).json({ error: 'Something went wrong while reading the save.' });
  });
  return app;
}
