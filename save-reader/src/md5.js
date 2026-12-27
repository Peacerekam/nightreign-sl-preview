/*
 * MD5 (RFC 1321). Web Crypto leaves it out because it is no longer safe for
 * security, but the game uses it to notice damaged saves, and so do we.
 */
const SHIFTS = [
  [7, 12, 17, 22],
  [5, 9, 14, 20],
  [4, 11, 16, 23],
  [6, 10, 15, 21],
];
const SINES = Int32Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32));
const BLOCK = 64;

export function md5(bytes) {
  const state = Int32Array.of(0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476);
  const wholeBlocks = bytes.length - (bytes.length % BLOCK);
  addBlocks(state, bytes, wholeBlocks);

  // The rest of the data, a 1 bit, zeros, and the length in bits as the last 8 bytes.
  const rest = bytes.subarray(wholeBlocks);
  const tail = new Uint8Array(rest.length + 9 <= BLOCK ? BLOCK : BLOCK * 2);
  tail.set(rest);
  tail[rest.length] = 0x80;
  new DataView(tail.buffer).setBigUint64(tail.length - 8, BigInt(bytes.length) * 8n, true);
  addBlocks(state, tail, tail.length);

  return new Uint8Array(state.buffer);
}

function addBlocks(state, bytes, end) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const words = new Int32Array(16);
  for (let at = 0; at < end; at += BLOCK) {
    for (let i = 0; i < 16; i += 1) words[i] = view.getInt32(at + i * 4, true);
    let [a, b, c, d] = state;
    for (let i = 0; i < 64; i += 1) {
      const round = i >> 4;
      let mixed;
      let word;
      if (round === 0) [mixed, word] = [(b & c) | (~b & d), i];
      else if (round === 1) [mixed, word] = [(d & b) | (~d & c), (5 * i + 1) & 15];
      else if (round === 2) [mixed, word] = [b ^ c ^ d, (3 * i + 5) & 15];
      else [mixed, word] = [c ^ (b | ~d), (7 * i) & 15];
      const turned = (a + mixed + SINES[i] + words[word]) | 0;
      const shift = SHIFTS[round][i & 3];
      a = d;
      d = c;
      c = b;
      b = (b + ((turned << shift) | (turned >>> (32 - shift)))) | 0;
    }
    state[0] += a;
    state[1] += b;
    state[2] += c;
    state[3] += d;
  }
}
