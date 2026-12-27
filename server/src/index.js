import { createApp } from './app.js';

// Not PORT: in development that belongs to Vite, and the two would collide.
const port = Number(process.env.API_PORT ?? 4000);
// Local only until there are accounts and somewhere to deploy to.
const host = process.env.API_HOST ?? '127.0.0.1';

createApp().listen(port, host, (error) => {
  if (error) throw error;
  console.log(`API listening on http://${host}:${port}`);
});
