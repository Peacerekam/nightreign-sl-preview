import { Bytes } from './bytes.js';
import { md5 } from './md5.js';

/**
 * A .sl2 file is a BND4 archive: a header, a table of entries, then the entries
 * themselves. In Nightreign each entry is [16-byte IV][AES-128-CBC ciphertext]
 * and the plaintext ends with an MD5 of its own contents plus padding.
 *
 * The key is a constant baked into the game (the same for every player). It is
 * what every public save tool uses and it protects nothing personal.
 */
const AES_KEY = Uint8Array.of(
  0x18, 0xf6, 0x32, 0x66, 0x05, 0xbd, 0x17, 0x8a, 0x55, 0x24, 0x52, 0x3a, 0xc0, 0xa0, 0xc6, 0x09,
);

const HEADER_SIZE = 0x40;
const ENTRY_HEADER_SIZE = 0x20;
const IV_SIZE = 16;
const MD5_SIZE = 16;
const MAX_ENTRIES = 64;

export const EXPECTED_ENTRIES = 14;

/** Raised for anything wrong with the file, as opposed to a bug of ours. */
export class SaveFormatError extends Error {
  constructor(message) {
    super(message);
    this.name = 'SaveFormatError';
  }
}

/** Reads the entry table. Entries are only decrypted when asked for. */
export function openSave(data) {
  const file = new Bytes(data);
  if (file.length < HEADER_SIZE || file.ascii(0, 4) !== 'BND4') {
    throw new SaveFormatError('That is not a Nightreign save. Look for the file named NR0000.sl2.');
  }
  const count = file.u32(0x0c);
  if (count === 0 || count > MAX_ENTRIES || HEADER_SIZE + count * ENTRY_HEADER_SIZE > file.length) {
    throw new SaveFormatError('This save is damaged. Copy it again while the game is closed.');
  }

  const entries = [];
  for (let i = 0; i < count; i += 1) {
    const at = HEADER_SIZE + i * ENTRY_HEADER_SIZE;
    const size = Number(file.u64(at + 0x08));
    const offset = file.u32(at + 0x10);
    if (size <= IV_SIZE + MD5_SIZE || offset + size > file.length) {
      throw new SaveFormatError('This file is incomplete. Copy it again while the game is closed.');
    }
    entries.push(file.slice(offset, offset + size));
  }
  return { count, read: (index) => decryptEntry(entries[index]) };
}

async function decryptEntry({ array }) {
  const key = await crypto.subtle.importKey('raw', AES_KEY, 'AES-CBC', false, ['decrypt']);
  let plain;
  try {
    const iv = array.subarray(0, IV_SIZE);
    plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-CBC', iv }, key, array.subarray(IV_SIZE)));
  } catch {
    throw notNightreign(); // The padding is wrong, which is what a different key or damage looks like.
  }
  // [u32 length][ ...hashed bytes... ][md5]
  const md5At = plain.length - MD5_SIZE;
  if (md5At < 4) throw notNightreign();
  const actual = md5(plain.subarray(4, md5At));
  if (actual.some((byte, i) => byte !== plain[md5At + i])) throw notNightreign();
  return new Bytes(plain);
}

const notNightreign = () =>
  new SaveFormatError(
    'This save could not be unlocked. It is either damaged or from another FromSoftware game.',
  );
