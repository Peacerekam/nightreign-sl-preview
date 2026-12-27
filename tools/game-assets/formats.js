import { join } from 'node:path';
import { inflateSync, zstdDecompressSync } from 'node:zlib';
import koffi from 'koffi';

/** DCX is a thin wrapper around zlib, zstd or Oodle data. Oodle comes with the game. */
export function createDecompressor(gameFolder) {
  const oodle = koffi.load(join(gameFolder, 'oo2core_9_win64.dll'));
  const decompressOodle = oodle.func(
    'int64_t OodleLZ_Decompress(const uint8_t *src, int64_t srcLen, _Out_ uint8_t *dst, int64_t dstLen, int fuzz, int crc, int verbose, void *base, int64_t baseSize, void *cb, void *cbData, void *scratch, int64_t scratchSize, int phase)',
  );
  return function decompress(file) {
    if (file.toString('latin1', 0, 4) !== 'DCX\0') return file;
    const sizes = file.indexOf('DCS\0');
    const size = file.readUInt32BE(sizes + 4);
    const packedSize = file.readUInt32BE(sizes + 8);
    const method = file.toString('latin1', file.indexOf('DCP\0') + 4).slice(0, 4);
    const start = file.indexOf('DCA\0') + 8;
    const packed = file.subarray(start, start + packedSize);
    if (method === 'DFLT') return inflateSync(packed);
    if (method === 'ZSTD') return zstdDecompressSync(packed);
    if (method !== 'KRAK') throw new Error(`Unknown DCX compression ${method}`);
    const output = Buffer.alloc(size);
    const written = decompressOodle(packed, packed.length, output, size, 1, 0, 0, null, 0, null, null, null, 0, 3);
    if (Number(written) !== size) throw new Error('Oodle decompression failed');
    return output;
  };
}

/** BND4 (files inside) or BHF4 (index of a separate BDF4 data file). Returns [{ name, offset, size }]. */
export function listBinder(binder) {
  const count = binder.readUInt32LE(0x0c);
  const headerSize = Number(binder.readBigInt64LE(0x20));
  const unicode = binder[0x30] === 1;
  // Bits of the format byte, highest first, say which optional fields each file header has.
  const format = binder[0x31];
  const [hasId, hasName, longOffsets, compressed] = [0x40, 0x20 | 0x10, 0x08, 0x04].map((bit) => (format & bit) !== 0);
  return Array.from({ length: count }, (_, i) => {
    let at = 0x40 + i * headerSize + 8;
    const size = Number(binder.readBigInt64LE(at));
    at += 8;
    if (compressed) at += 8;
    const offset = longOffsets ? Number(binder.readBigInt64LE(at)) : binder.readUInt32LE(at);
    at += longOffsets ? 8 : 4;
    if (hasId) at += 4;
    const name = hasName ? readString(binder, binder.readUInt32LE(at), unicode) : String(i);
    return { name: name.split('\\').at(-1), offset, size };
  });
}

function readString(buffer, at, unicode) {
  if (!unicode) return buffer.toString('latin1', at, buffer.indexOf(0, at));
  let end = at;
  while (buffer.readUInt16LE(end) !== 0) end += 2;
  return buffer.toString('utf16le', at, end);
}

/** FMG text table -> Map of ID to text. */
export function readText(fmg) {
  const groups = fmg.readUInt32LE(0x0c);
  const offsetsAt = Number(fmg.readBigInt64LE(0x18));
  const texts = new Map();
  for (let g = 0; g < groups; g += 1) {
    const at = 0x28 + g * 16;
    const [index, first, last] = [fmg.readInt32LE(at), fmg.readInt32LE(at + 4), fmg.readInt32LE(at + 8)];
    for (let id = first; id <= last; id += 1) {
      const text = Number(fmg.readBigInt64LE(offsetsAt + (index + id - first) * 8));
      if (text > 0) texts.set(id, readString(fmg, text, true));
    }
  }
  return texts;
}

/** TPF texture pack -> [{ name, dds }]. */
export function readTextures(tpf) {
  const count = tpf.readUInt32LE(0x08);
  const unicode = tpf[0x0e] === 1;
  return Array.from({ length: count }, (_, i) => {
    const at = 0x10 + i * 20;
    const offset = tpf.readUInt32LE(at);
    const size = tpf.readUInt32LE(at + 4);
    return { name: readString(tpf, tpf.readUInt32LE(at + 12), unicode), dds: tpf.subarray(offset, offset + size) };
  });
}
