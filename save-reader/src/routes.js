/*
 * What everyone's routes say about a run. A route is a list of unbroken
 * stretches, each a flat [seconds, x, y, seconds, x, y...] in metres.
 */

/** Further than this from the nearest ally counts as having strayed. Results are much the same at 150 m. */
const STRAY_DISTANCE = 80;
const STEP_SECONDS = 5;
const FULL_PARTY = 3;

/** Where someone was at a moment, between the points on record: [x, y], or null where the game had no position. */
function placeAt(route, seconds) {
  for (const stretch of route) {
    if (seconds < stretch[0]) return null;
    if (seconds > stretch.at(-3)) continue;
    let i = 0;
    while (stretch[i + 3] <= seconds) i += 3;
    if (i + 3 >= stretch.length) return [stretch[i + 1], stretch[i + 2]];
    const share = (seconds - stretch[i]) / (stretch[i + 3] - stretch[i]);
    return [1, 2].map((axis) => stretch[i + axis] + share * (stretch[i + 3 + axis] - stretch[i + axis]));
  }
  return null;
}

/** Metres to whichever ally is closest, or null if nobody's place is known. */
function distanceToAllies(place, routes, seconds) {
  const allies = routes.slice(1).flatMap((route) => [placeAt(route, seconds) ?? []].filter(({ length }) => length > 0));
  if (!place || allies.length === 0) return null;
  return Math.min(...allies.map(([x, y]) => Math.hypot(x - place[0], y - place[1])));
}

/**
 * How long the save's owner was near an ally and away from both, by day, and
 * how many times they died in each case. Nights are left out, because the
 * Night's circle keeps everyone together. Null for parties of fewer than three.
 */
export function describeStraying({ routes, timeline }, deaths, durationMs) {
  if (routes.length < FULL_PARTY || routes.some((route) => route.length === 0)) return null;
  const result = { nearSeconds: 0, awaySeconds: 0, nearDeaths: 0, awayDeaths: 0, spans: [] };
  const phases = timeline.filter(({ kind }) => kind === 'phase');
  const days = phases.flatMap(({ phase, at }, i) =>
    phase === 'day1' || phase === 'day2' ? [[at / 1000, (phases[i + 1]?.at ?? durationMs) / 1000]] : [],
  );
  for (const [from, to] of days) {
    for (let now = from; now < to; now += STEP_SECONDS) {
      const distance = distanceToAllies(placeAt(routes[0], now), routes, now);
      if (distance === null) continue;
      if (distance <= STRAY_DISTANCE) {
        result.nearSeconds += STEP_SECONDS;
        continue;
      }
      result.awaySeconds += STEP_SECONDS;
      const last = result.spans.at(-1);
      if (last?.[1] === now) last[1] = now + STEP_SECONDS;
      else result.spans.push([now, now + STEP_SECONDS]);
    }
  }
  for (const { at, x, y, phase } of deaths) {
    if (phase !== 'day1' && phase !== 'day2') continue;
    // From just before, since allies come running and the dead are moved.
    const before = at / 1000 - STEP_SECONDS;
    const distance = distanceToAllies(x === null ? placeAt(routes[0], before) : [x, y], routes, before);
    if (distance !== null) result[distance > STRAY_DISTANCE ? 'awayDeaths' : 'nearDeaths'] += 1;
  }
  return result;
}
