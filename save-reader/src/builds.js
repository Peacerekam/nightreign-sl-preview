/** The part of the relics two expeditions must share for them to count as the same build. */
const SAME_BUILD = 2 / 3;
/** An effect on this many relics is what the build is about. */
const MIN_FOR_THEME = 3;

/**
 * Groups the save owner's expeditions by the relics they wore: the same
 * Nightfarer with mostly the same relics as before. A build may change relic by
 * relic over time, so each run is compared with the build's latest one. Normal
 * expeditions take three relics where Deep of Night takes six, so it is the
 * smaller set that has to match.
 */
export function describeBuilds(runs) {
  const builds = [];
  for (const run of runs) {
    const [{ hero, relics } = {}] = run.players;
    if (!relics?.length) continue;
    const keys = new Set(relics.map(({ key }) => key));
    const match = builds
      .filter((build) => build.hero.id === hero.id)
      .map((build) => ({ build, shared: share(keys, build.keys) }))
      .filter(({ shared }) => shared >= SAME_BUILD)
      .sort((a, b) => b.shared - a.shared)[0];
    const build = match?.build ?? { hero, runs: 0, wins: 0, from: run.startedAt, fullest: relics };
    if (!match) builds.push(build);
    build.runs += 1;
    build.wins += run.won ? 1 : 0;
    build.to = run.startedAt;
    build.keys = keys;
    // Show the latest set, but a Deep of Night one if there is any.
    if (relics.length >= build.fullest.length) build.fullest = relics;
  }
  return builds
    .map(({ hero, runs: count, wins, from, to, fullest }) => ({
      hero, runs: count, wins, winRate: wins / count, from, to, relics: fullest, theme: findTheme(fullest),
    }))
    .sort((a, b) => b.runs - a.runs);
}

function share(a, b) {
  const smaller = Math.min(a.size, b.size);
  return [...a].filter((key) => b.has(key)).length / smaller;
}

/** The effect most of the relics have in common, whatever its strength, or null. */
function findTheme(relics) {
  const counts = new Map();
  for (const { effects } of relics) {
    for (const effect of new Set(effects.map((text) => text.replace(/ \+\d+$/, '')))) {
      counts.set(effect, (counts.get(effect) ?? 0) + 1);
    }
  }
  const [effect, count] = [...counts].sort(([, a], [, b]) => b - a)[0] ?? [];
  return count >= MIN_FOR_THEME ? { effect, relics: count } : null;
}
