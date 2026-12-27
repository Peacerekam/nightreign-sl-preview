/*
 * Decodes BC7 (DXGI format 98), the compression used by all menu textures.
 * Follows the "BPTC" section of the Khronos Data Format Specification.
 */

// Per mode: subsets, partition bits, rotation bits, index-selector bits, colour bits,
// alpha bits, p-bit per endpoint, p-bit per subset, index bits, secondary index bits.
const MODES = [
  [3, 4, 0, 0, 4, 0, 1, 0, 3, 0],
  [2, 6, 0, 0, 6, 0, 0, 1, 3, 0],
  [3, 6, 0, 0, 5, 0, 0, 0, 2, 0],
  [2, 6, 0, 0, 7, 0, 1, 0, 2, 0],
  [1, 0, 2, 1, 5, 6, 0, 0, 2, 3],
  [1, 0, 2, 0, 7, 8, 0, 0, 2, 2],
  [1, 0, 0, 0, 7, 7, 1, 0, 4, 0],
  [2, 6, 0, 0, 5, 5, 1, 0, 2, 0],
];
const WEIGHTS = {
  2: [0, 21, 43, 64],
  3: [0, 9, 18, 27, 37, 46, 55, 64],
  4: [0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64],
};
// Which subset each of the 16 pixels belongs to: 1 bit per pixel, then 2 bits per pixel.
const PARTITIONS_2 = [
  0xcccc, 0x8888, 0xeeee, 0xecc8, 0xc880, 0xfeec, 0xfec8, 0xec80, 0xc800, 0xffec, 0xfe80, 0xe800, 0xffe8, 0xff00,
  0xfff0, 0xf000, 0xf710, 0x008e, 0x7100, 0x08ce, 0x008c, 0x7310, 0x3100, 0x8cce, 0x088c, 0x3110, 0x6666, 0x366c,
  0x17e8, 0x0ff0, 0x718e, 0x399c, 0xaaaa, 0xf0f0, 0x5a5a, 0x33cc, 0x3c3c, 0x55aa, 0x9696, 0xa55a, 0x73ce, 0x13c8,
  0x324c, 0x3bdc, 0x6996, 0xc33c, 0x9966, 0x0660, 0x0272, 0x04e4, 0x4e40, 0x2720, 0xc936, 0x936c, 0x39c6, 0x639c,
  0x9336, 0x9cc6, 0x817e, 0xe718, 0xccf0, 0x0fcc, 0x7744, 0xee22,
];
const PARTITIONS_3 = [
  0xaa685050, 0x6a5a5040, 0x5a5a4200, 0x5450a0a8, 0xa5a50000, 0xa0a05050, 0x5555a0a0, 0x5a5a5050, 0xaa550000,
  0xaa555500, 0xaaaa5500, 0x90909090, 0x94949494, 0xa4a4a4a4, 0xa9a59450, 0x2a0a4250, 0xa5945040, 0x0a425054,
  0xa5a5a500, 0x55a0a0a0, 0xa8a85454, 0x6a6a4040, 0xa4a45000, 0x1a1a0500, 0x0050a4a4, 0xaaa59090, 0x14696914,
  0x69691400, 0xa08585a0, 0xaa821414, 0x50a4a450, 0x6a5a0200, 0xa9a58000, 0x5090a0a8, 0xa8a09050, 0x24242424,
  0x00aa5500, 0x24924924, 0x24499224, 0x50a50a50, 0x500aa550, 0xaaaa4444, 0x66660000, 0xa5a0a5a0, 0x50a050a0,
  0x69286928, 0x44aaaa44, 0x66666600, 0xaa444444, 0x54a854a8, 0x95809580, 0x96969600, 0xa85454a8, 0x80959580,
  0xaa141414, 0x96960000, 0xaaaa1414, 0xa05050a0, 0xa0a5a5a0, 0x96000000, 0x40804080, 0xa9a8a9a8, 0xaaaaaa44,
  0x2a4a5254,
];
// Anchor pixels store one index bit less. The first subset's anchor is always pixel 0.
const ANCHOR_2 = [
  15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 2, 8, 2, 2, 8, 8, 15, 2, 8, 2, 2, 8, 8, 2, 2, 15,
  15, 6, 8, 2, 8, 15, 15, 2, 8, 2, 2, 2, 15, 15, 6, 6, 2, 6, 8, 15, 15, 2, 2, 15, 15, 15, 15, 15, 2, 2, 15,
];
const ANCHOR_3A = [
  3, 3, 15, 15, 8, 3, 15, 15, 8, 8, 6, 6, 6, 5, 3, 3, 3, 3, 8, 15, 3, 3, 6, 10, 5, 8, 8, 6, 8, 5, 15, 15, 8, 15, 3, 5, 6,
  10, 8, 15, 15, 3, 15, 5, 15, 15, 15, 15, 3, 15, 5, 5, 5, 8, 5, 10, 5, 10, 8, 13, 15, 12, 3, 3,
];
const ANCHOR_3B = [
  15, 8, 8, 3, 15, 15, 3, 8, 15, 15, 15, 15, 15, 15, 15, 8, 15, 8, 15, 3, 15, 8, 15, 8, 3, 15, 6, 10, 15, 15, 10, 8, 15,
  3, 15, 10, 10, 8, 9, 10, 6, 15, 8, 15, 3, 6, 6, 8, 15, 3, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 3, 15, 15, 8,
];

const DDS_HEADER_SIZE = 148;
const DXGI_BC7 = 98;

/** Decodes one rectangle of a DDS texture to raw RGBA, without touching the rest of it. */
export function decodeRegion(dds, area) {
  const format = dds.readUInt32LE(0x80);
  if (format !== DXGI_BC7) throw new Error(`Expected a BC7 texture, got DXGI format ${format}`);
  const [textureHeight, textureWidth] = [dds.readUInt32LE(12), dds.readUInt32LE(16)];
  const { x = 0, y = 0, width = textureWidth, height = textureHeight } = area ?? {};
  const blocksPerRow = Math.ceil(textureWidth / 4);
  const rgba = Buffer.alloc(width * height * 4);
  const pixels = new Uint8Array(64);

  for (let by = y >> 2; by <= (y + height - 1) >> 2; by += 1) {
    for (let bx = x >> 2; bx <= (x + width - 1) >> 2; bx += 1) {
      decodeBlock(dds, DDS_HEADER_SIZE + (by * blocksPerRow + bx) * 16, pixels);
      for (let i = 0; i < 16; i += 1) {
        const px = bx * 4 + (i & 3) - x;
        const py = by * 4 + (i >> 2) - y;
        if (px < 0 || py < 0 || px >= width || py >= height) continue;
        rgba.set(pixels.subarray(i * 4, i * 4 + 4), (py * width + px) * 4);
      }
    }
  }
  return { data: rgba, width, height };
}

function decodeBlock(source, at, out) {
  let bit = 0;
  const read = (count) => {
    let value = 0;
    for (let i = 0; i < count; i += 1, bit += 1) value |= ((source[at + (bit >> 3)] >> (bit & 7)) & 1) << i;
    return value;
  };

  let mode = 0;
  while (mode < 8 && read(1) === 0) mode += 1;
  if (mode === 8) return out.fill(0);
  const [subsets, partitionBits, rotationBits, selectorBits, colorBits, alphaBits, endpointP, subsetP, indexBits, index2Bits] =
    MODES[mode];
  const partition = read(partitionBits);
  const rotation = read(rotationBits);
  const selector = read(selectorBits);

  // endpoints[subset * 2 + end][channel]
  const endpoints = Array.from({ length: subsets * 2 }, () => [0, 0, 0, 255]);
  for (let channel = 0; channel < 3; channel += 1) for (const end of endpoints) end[channel] = read(colorBits);
  if (alphaBits) for (const end of endpoints) end[3] = read(alphaBits);

  const hasP = endpointP || subsetP;
  if (hasP) {
    const bits = Array.from({ length: endpointP ? subsets * 2 : subsets }, () => read(1));
    endpoints.forEach((end, e) => {
      const p = bits[endpointP ? e : e >> 1];
      for (let channel = 0; channel < (alphaBits ? 4 : 3); channel += 1) end[channel] = (end[channel] << 1) | p;
    });
  }
  for (const end of endpoints) {
    for (let channel = 0; channel < (alphaBits ? 4 : 3); channel += 1) {
      const depth = (channel === 3 ? alphaBits : colorBits) + (hasP ? 1 : 0);
      const wide = end[channel] << (8 - depth);
      end[channel] = wide | (wide >> depth);
    }
  }

  const subsetOf = (i) => {
    if (subsets === 1) return 0;
    if (subsets === 2) return (PARTITIONS_2[partition] >> i) & 1;
    return (PARTITIONS_3[partition] >>> (i * 2)) & 3;
  };
  const isAnchor = (i) => {
    if (i === 0) return true;
    if (subsets === 2) return i === ANCHOR_2[partition];
    return subsets === 3 && (i === ANCHOR_3A[partition] || i === ANCHOR_3B[partition]);
  };
  const first = Array.from({ length: 16 }, (_, i) => read(indexBits - (isAnchor(i) ? 1 : 0)));
  const second = index2Bits ? Array.from({ length: 16 }, (_, i) => read(index2Bits - (i === 0 ? 1 : 0))) : null;

  for (let i = 0; i < 16; i += 1) {
    const subset = subsetOf(i);
    const [low, high] = [endpoints[subset * 2], endpoints[subset * 2 + 1]];
    let colorWeight = WEIGHTS[indexBits][first[i]];
    let alphaWeight = second ? WEIGHTS[index2Bits][second[i]] : colorWeight;
    if (selector) [colorWeight, alphaWeight] = [alphaWeight, colorWeight];
    const pixel = [0, 1, 2, 3].map((channel) => {
      const weight = channel === 3 ? alphaWeight : colorWeight;
      return ((64 - weight) * low[channel] + weight * high[channel] + 32) >> 6;
    });
    if (rotation) [pixel[3], pixel[rotation - 1]] = [pixel[rotation - 1], pixel[3]];
    out.set(pixel, i * 4);
  }
  return out;
}
