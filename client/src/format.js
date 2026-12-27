const NBSP = '\u00a0';
const MINUS = '\u2212';

/** 1234567.89 -> "1 234 567,89" */
export function number(value, decimals = 0) {
  const [whole, fraction] = Math.abs(value).toFixed(decimals).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, NBSP);
  return `${value < 0 ? MINUS : ''}${grouped}${fraction ? `,${fraction}` : ''}`;
}

export const signed = (value) => (value > 0 ? `+${number(value)}` : number(value));

export const percent = (ratio, decimals = 0) =>
  ratio === null ? '\u2013' : `${number(ratio * 100, decimals)}${NBSP}%`;

/** 2194529 -> "36:34" */
export function duration(ms) {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

// Timestamps carry the player's own clock and no zone, so they are shown as written.
export const date = (iso) => iso.slice(0, 10);
export const time = (iso) => iso.slice(11, 16);

/** A moment on this computer's clock, as 2026-04-15. */
export function localDate(ms) {
  const day = new Date(ms);
  return [day.getFullYear(), day.getMonth() + 1, day.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
}

export const plural = (count, one, many = `${one}s`) => `${number(count)}${NBSP}${count === 1 ? one : many}`;
