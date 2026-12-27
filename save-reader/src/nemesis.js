import { fightName } from './gameData.js';
import { deathsIn } from './timeline.js';

/** Under this many deaths to one enemy, calling it a nemesis would be a stretch. */
const MIN_DEATHS = 3;

/**
 * Which enemies got the save's owner the most, and how often the party felled
 * the same enemy later in that run. Deaths the game does not put a name to are
 * left out.
 */
export function describeNemesis(runs) {
  const enemies = new Map();
  const revenges = [];
  let chances = 0;
  const enemy = (name) => {
    if (!enemies.has(name)) enemies.set(name, { name, deaths: 0, felled: 0, avenged: 0, runs: new Map() });
    return enemies.get(name);
  };
  for (const { number, startedAt, details } of runs) {
    if (!details) continue;
    const felled = details.timeline.filter((event) => event.kind === 'felled' && event.enemy);
    for (const event of felled) enemy(fightName(event.enemy)).felled += 1;
    for (const death of deathsIn(details.timeline)) {
      if (!death.enemy) continue;
      const name = fightName(death.enemy);
      const killer = enemy(name);
      killer.deaths += 1;
      killer.runs.set(number, { number, startedAt, deaths: (killer.runs.get(number)?.deaths ?? 0) + 1 });
      if (!death.isFinal) chances += 1;
      const revenge = felled.find((event) => event.at > death.at && fightName(event.enemy) === name);
      if (!revenge) continue;
      killer.avenged += 1;
      revenges.push({ enemy: name, number, ms: revenge.at - death.at });
    }
  }

  const rivals = [...enemies.values()]
    .filter(({ deaths }) => deaths > 0)
    // Among equals, the one the party hardly ever beats is the worse enemy.
    .sort((a, b) => b.deaths - a.deaths || a.felled - b.felled || a.name.localeCompare(b.name))
    .map(({ runs: inRuns, ...rival }) => ({
      ...rival,
      worstRun: [...inRuns.values()].reduce((worst, run) => (run.deaths > worst.deaths ? run : worst)),
    }));
  revenges.sort((a, b) => a.ms - b.ms);
  return {
    nemesis: rivals[0]?.deaths >= MIN_DEATHS ? rivals[0] : null,
    rivals,
    /** Deaths after which the run went on, and how many of those ended in revenge. */
    chances,
    avenged: revenges.length,
    medianRevengeMs: revenges[Math.floor(revenges.length / 2)]?.ms ?? null,
    fastestRevenge: revenges[0] ?? null,
  };
}
