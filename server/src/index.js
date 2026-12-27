import { createApp } from './app.js';

const port = Number(process.env.PORT ?? 4000);
// Local only until there are accounts and somewhere to deploy to.
const host = process.env.HOST ?? '127.0.0.1';

createApp().listen(port, host, (error) => {
  if (error) throw error;
  console.log(`API listening on http://${host}:${port}`);
});
