/** Uploads a .sl2 file and returns the player's profile. Throws an Error with a readable message. */
export async function readSave(file) {
  let response;
  try {
    response = await fetch('/api/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: file,
    });
  } catch {
    throw new Error('Could not reach the server. Is it running?');
  }
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) {
    throw new Error(body?.error ?? 'The server could not read that file.');
  }
  return body;
}
