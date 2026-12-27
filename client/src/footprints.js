/*
 * Adds up everywhere the save's owner went into one picture per map.
 */

/** Metres per pixel. */
const CELL = 2;
/** Everyone flies in at first. */
const LANDED_AFTER = 35;
/** Metres per second. Anything faster is a respawn or a warp, not a walk. */
const FASTEST_WALK = 40;
/** The share of walked pixels that are not at full brightness, and how quickly the rest fades. */
const BRIGHTEST = 0.985;
const GAMMA = 0.45;

/** How many times each spot of `view` was passed: { size, passes: Float32Array }. */
export function countPasses(routes, view) {
  const size = Math.round(view.size / CELL);
  const passes = new Float32Array(size * size);
  let last = -1;
  const pass = (x, y) => {
    const [column, row] = [Math.floor((x - view.x) / CELL), Math.floor((y - view.y) / CELL)];
    if (column < 0 || row < 0 || column >= size || row >= size) return;
    const cell = row * size + column;
    if (cell !== last) passes[cell] += 1;
    last = cell;
  };
  for (const stretch of routes.flat()) {
    for (let i = 3; i < stretch.length; i += 3) {
      const [from, x0, y0, to, x1, y1] = stretch.slice(i - 3, i + 3);
      const distance = Math.hypot(x1 - x0, y1 - y0);
      if (from < LANDED_AFTER || distance > FASTEST_WALK * Math.max(1, to - from)) continue;
      const steps = Math.ceil(distance / CELL);
      for (let step = 0; step <= steps; step += 1) {
        const share = steps === 0 ? 0 : step / steps;
        pass(x0 + share * (x1 - x0), y0 + share * (y1 - y0));
      }
    }
  }
  return { size, passes: soften(passes, size) };
}

/** Spreads every pixel a little, which joins routes that ran side by side. */
function soften(values, size) {
  const across = new Float32Array(values.length);
  const both = new Float32Array(values.length);
  const at = (from, i) => from[i] ?? 0;
  for (let i = 0; i < values.length; i += 1) across[i] = (at(values, i - 1) + 2 * values[i] + at(values, i + 1)) / 4;
  for (let i = 0; i < values.length; i += 1) both[i] = (at(across, i - size) + 2 * across[i] + at(across, i + size)) / 4;
  return both;
}

/** Paints passes from `low` to `high`, two [r, g, b] colours, onto a canvas. */
export function paintPasses(canvas, { size, passes }, low, high) {
  const walked = passes.filter((value) => value > 0).sort();
  const most = walked[Math.floor(walked.length * BRIGHTEST)] ?? 1;
  const image = new ImageData(size, size);
  passes.forEach((value, i) => {
    const strength = Math.min(1, value / most) ** GAMMA;
    for (let channel = 0; channel < 3; channel += 1) {
      image.data[i * 4 + channel] = low[channel] + strength * (high[channel] - low[channel]);
    }
    image.data[i * 4 + 3] = strength * 255;
  });
  [canvas.width, canvas.height] = [size, size];
  canvas.getContext('2d').putImageData(image, 0, 0);
}
