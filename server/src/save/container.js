import { createDecipheriv, createHash } from 'node:crypto';

/**
 * A .sl2 file is a BND4 archive: a header, a table of entries, then the entries
 * themselves. In Nightreign each entry is [16-byte IV][AES-128-CBC ciphertext]
 * and the plaintext ends with an MD5 of its own contents plus padding.
 *
 * The key is a constant baked into the game (the same for every player). It is
 * what every public save tool uses and it protects nothing personal.
 */
const AES_KEY = Buffer.from('18F6326605BD178A5524523AC0A0C609', 'hex');

const HEADER_SIZE = 0x40;
const ENTRY_HEADER_SIZE = 0x20;
const IV_SIZE = 16;
const MD5_SIZE = 16;
const PADDING_SIZE = 12;
const MAX_ENTRIES = 64;

export const EXPECTED_ENTRIES = 14;

/** Raised for anything wrong with the uploaded file, as opposed to a bug of ours. */
export class SaveFormatError extends Error {
  constructor(message) {
    super(message);
    this.name = 'SaveFormatError';
  }
}

/** Reads the entry table and returns a lazy decryptor per entry. */
export function openSave(file) {
  if (file.length < HEADER_SIZE || file.toString('latin1', 0, 4) !== 'BND4') {
    throw new SaveFormatError('This is not a FromSoftware .sl2 save (missing BND4 header).');
  }
  const count = file.readUInt32LE(0x0c);
  if (count === 0 || count > MAX_ENTRIES || HEADER_SIZE + count * ENTRY_HEADER_SIZE > file.length) {
    throw new SaveFormatError('The save file has a damaged entry table.');
  }

  const entries = [];
  for (let i = 0; i < count; i += 1) {
    const at = HEADER_SIZE + i * ENTRY_HEADER_SIZE;
    const size = Number(file.readBigUInt64LE(at + 0x08));
    const offset = file.readUInt32LE(at + 0x10);
    if (size <= IV_SIZE + MD5_SIZE + PADDING_SIZE || offset + size > file.length) {
      throw new SaveFormatError('The save file is truncated or damaged.');
    }
    entries.push(file.subarray(offset, offset + size));
  }
  return { count, read: (index) => decryptEntry(entries[index], index) };
}

function decryptEntry(entry, index) {
  const body = entry.subarray(IV_SIZE);
  if (body.length % 16 !== 0) {
    throw new SaveFormatError(`Entry ${index} is not a whole number of AES blocks.`);
  }
  const decipher = createDecipheriv('aes-128-cbc', AES_KEY, entry.subarray(0, IV_SIZE));
  decipher.setAutoPadding(false);
  const plain = Buffer.concat([decipher.update(body), decipher.final()]);

  // [u32 length][ ...hashed bytes... ][md5][padding]
  const md5At = plain.length - PADDING_SIZE - MD5_SIZE;
  const stored = plain.subarray(md5At, md5At + MD5_SIZE);
  const actual = createHash('md5').update(plain.subarray(4, md5At)).digest();
  if (!stored.equals(actual)) {
    throw new SaveFormatError(
      'The save did not decrypt cleanly. Is it an Elden Ring: Nightreign PC save (NR0000.sl2)?',
    );
  }
  return plain;
}
