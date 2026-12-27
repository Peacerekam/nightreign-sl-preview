/** Read-only view of binary data, little-endian unless said otherwise. Reading past the end throws RangeError. */
export class Bytes {
  constructor(data) {
    this.array = data instanceof Uint8Array ? data : new Uint8Array(data);
    this.view = new DataView(this.array.buffer, this.array.byteOffset, this.array.byteLength);
  }

  get length() {
    return this.array.length;
  }

  u8(at) {
    return this.view.getUint8(at);
  }

  u16(at) {
    return this.view.getUint16(at, true);
  }

  u32(at) {
    return this.view.getUint32(at, true);
  }

  u32BigEndian(at) {
    return this.view.getUint32(at, false);
  }

  u64(at) {
    return this.view.getBigUint64(at, true);
  }

  f32(at) {
    return this.view.getFloat32(at, true);
  }

  /** Shares memory with the original. Like Array.slice, an end past the data is cut short. */
  slice(start, end) {
    return new Bytes(this.array.subarray(start, end));
  }

  ascii(at, length) {
    return String.fromCharCode(...this.array.subarray(at, at + length));
  }

  /** UTF-16 text of at most `size` bytes, ending at the first null character. */
  text(at, size) {
    let end = at;
    while (end < at + size && this.u16(end) !== 0) end += 2;
    return new TextDecoder('utf-16le', { ignoreBOM: true }).decode(this.array.subarray(at, end));
  }

  /** Position of a byte sequence, or -1. */
  indexOf(needle, from = 0) {
    let at = this.array.indexOf(needle[0], from);
    while (at !== -1) {
      if (needle.every((byte, i) => this.array[at + i] === byte)) return at;
      at = this.array.indexOf(needle[0], at + 1);
    }
    return -1;
  }
}

export const asciiBytes = (text) => Uint8Array.from(text, (char) => char.charCodeAt(0));

export function utf16Bytes(text) {
  const bytes = new Uint8Array(text.length * 2);
  for (let i = 0; i < text.length; i += 1) {
    bytes[i * 2] = text.charCodeAt(i) & 0xff;
    bytes[i * 2 + 1] = text.charCodeAt(i) >> 8;
  }
  return bytes;
}
