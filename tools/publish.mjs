// Publishes client/dist to the gh-pages branch, which GitHub Pages serves.
import ghpages from 'gh-pages';

// Git streams uploads over 1 MiB in pieces, and cannot send them again when GitHub asks it to sign
// in, so the push ends in "HTTP 401". A larger buffer sends the whole site at once. Set through the
// environment, it applies to this push only and leaves the user's own Git settings alone.
const SITE_LIMIT = 100 * 1024 * 1024;
Object.assign(process.env, {
  GIT_CONFIG_COUNT: '1',
  GIT_CONFIG_KEY_0: 'http.postBuffer',
  GIT_CONFIG_VALUE_0: String(SITE_LIMIT),
});

await ghpages.publish('client/dist', { nojekyll: true, history: false, message: 'Publish site' });
console.log('Published');
