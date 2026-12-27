import { NIGHTLORDS, depthForRating, heroName, nightlord, weaponClass } from './save/gameData.js';

/** Fewest runs before a win rate is worth calling someone's best or worst matchup. */
export const MIN_RUNS_FOR_MATCHUP = 4;

/** Turns parsed save data into the profile the website shows. */
export function buildProfile(save) {
  const runs = save.runs.map(describeRun);
  return {
    name: save.name,
    lifetime: describeLifetime(save.lifetime),
    deepOfNight: describeDeepOfNight(save.deepOfNight, runs),
    recorded: describeRecorded(runs),
    runs: runs.toReversed(),
  };
}

const rate = (wins, runs) => (runs === 0 ? null : wins / runs);

function describeRun(run) {
  const { nightlordId, players, ...rest } = run;
  return {
    ...rest,
    nightlord: { id: nightlordId, ...nightlord(nightlordId) },
    players: players.map(({ heroId, weaponIds, ...player }) => ({
      ...player,
      hero: heroName(heroId),
      weaponClasses: weaponIds.map(weaponClass).filter(Boolean),
    })),
  };
}

function describeLifetime({ heroes, nightlords, ...totals }) {
  return {
    ...totals,
    winRate: rate(totals.wins, totals.runs),
    heroes: heroes
      .map(({ id, runs, wins }) => ({ hero: heroName(id), runs, wins, winRate: rate(wins, runs) }))
      .sort((a, b) => b.runs - a.runs),
    nightlords: nightlords.map(({ id, ...wins }) => ({ id, ...nightlord(id), ...wins })),
  };
}

function describeDeepOfNight({ rating, peakRating, peakDepth }, runs) {
  const played = runs.filter((run) => run.deepOfNight);
  // Never entered: the mode unlocks late, so this is normal for newer players.
  if (played.length === 0 && peakRating === 0) return null;
  return {
    rating,
    depth: played.at(-1)?.deepOfNight.depthAfter ?? depthForRating(rating),
    peakRating,
    peakDepth,
    series: played.map((run) => ({
      number: run.number,
      startedAt: run.startedAt,
      won: run.won,
      nightlord: run.nightlord.expedition,
      ratingBefore: run.deepOfNight.ratingBefore,
      ratingAfter: run.deepOfNight.ratingAfter,
    })),
  };
}

/** Numbers that only exist for the runs still in the log, unlike the lifetime counters. */
function describeRecorded(runs) {
  const matchups = Object.entries(NIGHTLORDS).map(([key, info]) => {
    const id = Number(key);
    const faced = runs.filter((run) => run.nightlord.id === id);
    return { id, ...info, ...tally(faced), everdark: tally(faced.filter((run) => run.everdark)) };
  });
  const proven = matchups
    .filter(({ runs: faced }) => faced >= MIN_RUNS_FOR_MATCHUP)
    .sort((a, b) => a.winRate - b.winRate || b.runs - a.runs);
  const wins = runs.filter((run) => run.won);
  const fastest = wins.reduce((best, run) => (!best || run.durationMs < best.durationMs ? run : best), null);

  return {
    ...tally(runs),
    from: runs[0]?.startedAt ?? null,
    to: runs.at(-1)?.startedAt ?? null,
    nightlords: matchups,
    toughest: proven[0] ?? null,
    easiest: proven.length > 1 ? proven.at(-1) : null,
    lossesBy: countBy(runs.filter((run) => !run.won && run.endedIn), (run) => [run.endedIn]),
    averageDurationMs: runs.length ? runs.reduce((sum, run) => sum + run.durationMs, 0) / runs.length : null,
    fastestWin: fastest && {
      number: fastest.number,
      durationMs: fastest.durationMs,
      nightlord: fastest.nightlord.expedition,
    },
    companions: tallyBy(runs, (run) => run.players.slice(1).map((player) => player.name)),
    // How many runs ended with at least one weapon of the class in hand.
    weaponClasses: countBy(runs, (run) => new Set(run.players[0]?.weaponClasses)),
  };
}

function tally(runs) {
  const wins = runs.filter((run) => run.won).length;
  return { runs: runs.length, wins, winRate: rate(wins, runs.length) };
}

function groupBy(runs, keysOf) {
  const groups = new Map();
  for (const run of runs) {
    for (const key of keysOf(run)) groups.set(key, [...(groups.get(key) ?? []), run]);
  }
  return [...groups];
}

const tallyBy = (runs, keysOf) =>
  groupBy(runs, keysOf)
    .map(([name, group]) => ({ name, ...tally(group) }))
    .sort((a, b) => b.runs - a.runs || a.name.localeCompare(b.name));

const countBy = (runs, keysOf) =>
  groupBy(runs, keysOf)
    .map(([name, group]) => ({ name, runs: group.length }))
    .sort((a, b) => b.runs - a.runs || a.name.localeCompare(b.name));
