import { constants, createDecipheriv, createPublicKey, publicDecrypt } from 'node:crypto';
import { closeSync, openSync, readFileSync, readSync } from 'node:fs';
import { join } from 'node:path';

/*
 * Reads files out of the game's data*.bhd / data*.bdt archives, without changing them.
 * The .bhd is an RSA-encrypted index of path hashes; the matching public keys
 * ship inside nightreign.exe. The .bdt holds the files, some partly AES-encrypted.
 */
const ARCHIVES = ['data0', 'data1', 'data2', 'data3', 'dlc01'];
const FILE_HEADER_SIZE = 40;

export function openGame(gameFolder) {
  const keys = readPublicKeys(join(gameFolder, 'nightreign.exe'));
  const archives = ARCHIVES.map((name) => openArchive(join(gameFolder, name), keys));
  const find = (path) => {
    const hash = hashPath(path);
    for (const archive of archives) {
      const entry = archive.files.get(hash);
      if (entry) return { archive, entry };
    }
    return null;
  };
  return {
    has: (path) => find(path) !== null,
    read(path) {
      const found = find(path);
      if (!found) throw new Error(`The game has no file ${path}`);
      return readEntry(found.archive, found.entry);
    },
    close: () => archives.forEach(({ data }) => closeSync(data)),
  };
}

function readPublicKeys(exePath) {
  const exe = readFileSync(exePath);
  const [begin, end] = ['-----BEGIN RSA PUBLIC KEY-----', '-----END RSA PUBLIC KEY-----'];
  const keys = [];
  for (let at = exe.indexOf(begin); at !== -1; at = exe.indexOf(begin, at + 1)) {
    const stop = exe.indexOf(end, at) + end.length;
    keys.push(createPublicKey(exe.toString('latin1', at, stop)));
  }
  return keys;
}

function openArchive(path, keys) {
  const encrypted = readFileSync(`${path}.bhd`);
  for (const key of keys) {
    const blockSize = key.asymmetricKeyDetails.modulusLength / 8;
    const first = decryptBlock(key, encrypted.subarray(0, blockSize));
    if (first?.toString('latin1', 0, 4) !== 'BHD5') continue;
    const blocks = [];
    for (let at = 0; at < encrypted.length; at += blockSize) {
      blocks.push(decryptBlock(key, encrypted.subarray(at, at + blockSize)));
    }
    return { files: readIndex(Buffer.concat(blocks)), data: openSync(`${path}.bdt`, 'r') };
  }
  throw new Error(`No key in nightreign.exe opens ${path}.bhd`);
}

/** Raw RSA. Every block decrypts to one byte less than its size, after a leading zero. */
function decryptBlock(key, block) {
  try {
    return publicDecrypt({ key, padding: constants.RSA_NO_PADDING }, block).subarray(1);
  } catch {
    return null; // The block is larger than this key's modulus, so it is not this key's.
  }
}

function readIndex(index) {
  const bucketCount = index.readUInt32LE(0x10);
  const bucketsAt = index.readUInt32LE(0x14);
  const files = new Map();
  for (let b = 0; b < bucketCount; b += 1) {
    const count = index.readUInt32LE(bucketsAt + b * 8);
    const at = index.readUInt32LE(bucketsAt + b * 8 + 4);
    for (let i = 0; i < count; i += 1) {
      const header = index.subarray(at + i * FILE_HEADER_SIZE, at + (i + 1) * FILE_HEADER_SIZE);
      files.set(header.readBigUInt64LE(0), {
        size: header.readUInt32LE(8),
        offset: Number(header.readBigInt64LE(16)),
        aes: readAesInfo(index, Number(header.readBigInt64LE(32))),
      });
    }
  }
  return files;
}

function readAesInfo(index, at) {
  if (at === 0) return null;
  const ranges = Array.from({ length: index.readUInt32LE(at + 16) }, (_, i) => ({
    start: Number(index.readBigInt64LE(at + 20 + i * 16)),
    end: Number(index.readBigInt64LE(at + 28 + i * 16)),
  }));
  return { key: index.subarray(at, at + 16), ranges: ranges.filter(({ start, end }) => start !== -1 && end > start) };
}

function readEntry({ data }, { size, offset, aes }) {
  const file = Buffer.alloc(size);
  readSync(data, file, 0, size, offset);
  for (const { start, end } of aes?.ranges ?? []) {
    const decipher = createDecipheriv('aes-128-ecb', aes.key, null).setAutoPadding(false);
    decipher.update(file.subarray(start, end)).copy(file, start);
  }
  return file;
}

export function hashPath(path) {
  let hash = 0n;
  for (const char of path.toLowerCase()) {
    hash = BigInt.asUintN(64, hash * 0x85n + BigInt(char.charCodeAt(0)));
  }
  return hash;
}
