import {
  NIGHTLORDS,
  WITHOUT_EVERDARK,
  depthForRating,
  fightName,
  heroName,
  mapName,
  nightlord,
  relic,
  talisman,
  weapon,
} from './gameData.js';
import { describeBuilds } from './builds.js';
import { describeNemesis } from './nemesis.js';
import { describeStraying } from './routes.js';
import { CONCEALED_MAP, CONCEALED_NIGHTLORD, deathsIn, describeTimeline } from './timeline.js';

/** Fewest runs before a win rate is worth calling someone's best or worst matchup. */
export const MIN_RUNS_FOR_MATCHUP = 4;

/** Less than this, and one unlucky evening decides how dangerous it looks to stray. */
const MIN_HOURS_AWAY = 0.5;
const MIN_DEATHS = 5;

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
const sum = (values) => values.reduce((total, value) => total + value, 0);
const average = (values) => (values.length === 0 ? null : sum(values) / values.length);
const countWhere = (items, test) => items.filter(test).length;

// --- One run ---------------------------------------------------------------

function describeRun({ nightlordId, players, details, ...run }) {
  const timeline = details ? describeTimeline(details.events, players) : [];
  const deaths = deathsIn(timeline);
  const routes = details?.routes.slice(0, players.length);
  const count = (kind, player) =>
    countWhere(timeline, (event) => event.kind === kind && (player === undefined || event.player === player));
  return {
    ...run,
    deepOfNight: run.deepOfNight && { ...run.deepOfNight, gains: explainGain(run, details) },
    nightlord: { id: nightlordId, ...nightlord(nightlordId) },
    // The game only logs deaths of the save's owner, and rescues the owner took part in.
    deaths: details ? deaths.length : null,
    rescues: details ? { given: count('rescued'), received: count('rescuedBy') } : null,
    // Who ended the run. The log leaves it out now and then.
    defeatedBy: timeline.find((event) => event.kind === 'defeated')?.enemy ?? null,
    straying: details && describeStraying({ routes, timeline }, deaths, run.durationMs),
    finalDayMs: finalDayDuration(run, timeline),
    map: details ? { id: details.mapId, name: mapName(details.mapId) } : null,
    players: players.map(({ seat, heroId, weapons, talismanIds, ...player }, i) => ({
      ...player,
      hero: { id: heroId, name: heroName(heroId) },
      weapons: weapons.map(({ id, red }) => weapon(id, red)),
      talismans: talismanIds.map(talisman),
      relics: details?.relics?.[i]?.map(relic) ?? null,
      ...(i > 0 && details && { rescuedYou: count('rescuedBy', i), rescuedByYou: count('rescued', i) }),
    })),
    details: details && {
      timeline,
      circles: details.circles,
      markers: details.markers,
      routes,
    },
  };
}

/**
 * What a Deep of Night victory was worth, piece by piece. Defeats are not
 * explained: protection from losing a Depth and absent teammates change them in
 * ways the save does not record.
 */
function explainGain({ won, deepOfNight }, details) {
  if (!won || !details) return null;
  const { matchDepth, depthBefore, ratingBefore, ratingAfter } = deepOfNight;
  const happened = (type) => details.events.some((event) => event.type === type);
  const gains = [
    { reason: 'victory', points: 200 },
    { reason: matchDepth > depthBefore ? 'aboveDepth' : 'belowDepth', points: 50 * (matchDepth - depthBefore) },
    { reason: 'concealedNightlord', points: happened(CONCEALED_NIGHTLORD) ? 100 : 0 },
    { reason: 'concealedMap', points: happened(CONCEALED_MAP) ? 100 : 0 },
  ].filter(({ points }) => points !== 0);
  // If the game's rules ever change, say nothing rather than something wrong.
  return sum(gains.map(({ points }) => points)) === ratingAfter - ratingBefore ? gains : null;
}

/** From the start of the final day to the Nightlord's fall, so preparing for the fight counts too. */
function finalDayDuration(run, timeline) {
  if (!run.won) return null;
  const start = timeline.find((event) => event.phase === 'final');
  const end = timeline.findLast((event) => event.nightBoss);
  return start && end && end.at > start.at ? end.at - start.at : null;
}

// --- Lifetime --------------------------------------------------------------

function describeLifetime({ heroes, nightlords, ...totals }) {
  return {
    ...totals,
    winRate: rate(totals.wins, totals.runs),
    heroes: heroes
      .map(({ id, runs, wins }) => ({ id, name: heroName(id), runs, wins, winRate: rate(wins, runs) }))
      .sort((a, b) => b.runs - a.runs),
    nightlords: nightlords.map(({ id, ...wins }) => ({ id, ...nightlord(id), ...wins })),
  };
}

function describeDeepOfNight({ rating, peakRating, peakDepth, currentStreak, bestStreak }, runs) {
  const played = runs.filter((run) => run.deepOfNight);
  // Never entered: the mode unlocks late, so this is normal for newer players.
  if (played.length === 0 && peakRating === 0) return null;
  return {
    rating,
    depth: played.at(-1)?.deepOfNight.depthAfter ?? depthForRating(rating),
    peakRating,
    peakDepth,
    currentStreak,
    bestStreak,
    series: played.map((run) => ({
      number: run.number,
      startedAt: run.startedAt,
      won: run.won,
      nightlord: run.nightlord,
      everdark: run.everdark,
      ratingBefore: run.deepOfNight.ratingBefore,
      ratingAfter: run.deepOfNight.ratingAfter,
    })),
  };
}

// --- The runs still in the log ---------------------------------------------

/** Numbers that only exist for logged runs, unlike the lifetime counters. */
function describeRecorded(runs) {
  const nightlords = Object.keys(NIGHTLORDS).map((id) => describeMatchup(Number(id), runs));
  const proven = nightlords.filter(isProven).sort(hardestFirst);
  const wins = runs.filter((run) => run.won);

  return {
    ...tally(runs),
    from: runs[0]?.startedAt ?? null,
    to: runs.at(-1)?.startedAt ?? null,
    nightlords: nightlords.toSorted(hardestFirst),
    ...compareMatchups(proven),
    longestLosingStreak: longestStreak(runs, false),
    times: {
      average: average(runs.map((run) => run.durationMs)),
      averageWin: average(wins.map((run) => run.durationMs)),
      fastestWin: pickRun(wins, (a, b) => a.durationMs - b.durationMs),
      longestWin: pickRun(wins, (a, b) => b.durationMs - a.durationMs),
    },
    everdark: describeEverdark(runs),
    lossesBy: countBy(runs.filter((run) => !run.won && run.endedIn), (run) => [run.endedIn]),
    survival: describeSurvival(runs),
    straying: describeStrayingInAll(runs),
    nemesis: describeNemesis(runs),
    perRun: describePartyAverages(runs),
    nightBosses: describeNightBosses(runs),
    maps: tallyBy(runs.filter((run) => run.map), (run) => [run.map.name]),
    depths: tallyBy(runs.filter((run) => run.deepOfNight), (run) => [`Depth ${run.deepOfNight.matchDepth}`]).sort(
      (a, b) => a.name.localeCompare(b.name),
    ),
    timesOfDay: describeTimesOfDay(runs),
    companions: tallyBy(runs, (run) => run.players.slice(1).map((player) => player.name)),
    ...describeWeapons(runs),
    builds: describeBuilds(runs),
  };
}

function describeMatchup(id, runs) {
  const faced = runs.filter((run) => run.nightlord.id === id);
  const wins = faced.filter((run) => run.won);
  return {
    id,
    ...NIGHTLORDS[id],
    ...tally(faced),
    hasEverdark: !WITHOUT_EVERDARK.has(id),
    everdark: tally(faced.filter((run) => run.everdark)),
    averageWinMs: average(wins.map((run) => run.durationMs)),
    fastestWinMs: wins.length ? Math.min(...wins.map((run) => run.durationMs)) : null,
    averageFinalDayMs: average(wins.map((run) => run.finalDayMs).filter((ms) => ms !== null)),
  };
}

/** Only a comparison if the win rates differ. Among equals, the most played one says the most. */
function compareMatchups(proven) {
  const [toughest] = proven;
  const [easiest] = proven.toSorted((a, b) => b.winRate - a.winRate || b.runs - a.runs);
  return toughest && toughest.winRate < easiest.winRate ? { toughest, easiest } : { toughest: null, easiest: null };
}

/** Night Aspect and Dreglord cannot be Everdark, so they would only blur how often it happens. */
function describeEverdark(runs) {
  const possible = runs.filter((run) => !WITHOUT_EVERDARK.has(run.nightlord.id));
  const inMode = (group) => ({
    possible: group.length,
    everdark: tally(group.filter((run) => run.everdark)),
    standard: tally(group.filter((run) => !run.everdark)),
  });
  return {
    ...inMode(possible),
    deepOfNight: inMode(possible.filter((run) => run.deepOfNight)),
    normal: inMode(possible.filter((run) => !run.deepOfNight)),
  };
}

/** Only consecutive run numbers count: old pinned runs have gaps between them. */
function longestStreak(runs, won) {
  let [best, current] = [[], []];
  for (const run of runs) {
    const follows = current.length === 0 || run.number === current.at(-1).number + 1;
    if (run.won !== won) current = [];
    else current = follows ? [...current, run] : [run];
    if (current.length > best.length) best = current;
  }
  return { length: best.length, from: best[0]?.startedAt ?? null, to: best.at(-1)?.startedAt ?? null };
}

function pickRun(runs, compare) {
  const [run] = runs.toSorted(compare);
  return run ? { number: run.number, durationMs: run.durationMs, nightlord: run.nightlord, everdark: run.everdark } : null;
}

function describeSurvival(runs) {
  const detailed = runs.filter((run) => run.details);
  const events = detailed.flatMap((run) => run.details.timeline);
  const deaths = detailed.flatMap((run) => deathsIn(run.details.timeline));
  return {
    runs: detailed.length,
    deaths: deaths.length,
    finalDefeats: countWhere(events, (event) => event.kind === 'defeated'),
    // A few defeats are logged without saying how they ended, so only victories can be called deathless.
    deathless: countWhere(detailed, (run) => run.won && run.deaths === 0),
    rescuesGiven: sum(detailed.map((run) => run.rescues.given)),
    rescuesReceived: sum(detailed.map((run) => run.rescues.received)),
    killers: countBy(deaths, ({ enemy, cause }) => [enemy ? fightName(enemy) : (cause ?? 'Unknown')]),
  };
}

/** Time and deaths near an ally and away from both. Null until there is enough of each to compare. */
function describeStrayingInAll(runs) {
  const measured = runs.flatMap((run) => run.straying ?? []);
  const total = (key) => sum(measured.map((run) => run[key]));
  const state = (hours, deaths) => ({ hours, deaths, deathsPerHour: hours === 0 ? null : deaths / hours });
  const near = state(total('nearSeconds') / 3600, total('nearDeaths'));
  const away = state(total('awaySeconds') / 3600, total('awayDeaths'));
  return {
    runs: measured.length,
    near,
    away,
    isEnough: away.hours >= MIN_HOURS_AWAY && near.deaths >= MIN_DEATHS && away.deaths >= MIN_DEATHS,
  };
}

function describePartyAverages(runs) {
  const keys = ['enemies', 'greatEnemies', 'treasure', 'graces', 'rescues'];
  return Object.fromEntries(keys.map((key) => [key, average(runs.map((run) => run.party[key]))]));
}

/** The bosses that closed day 1 and day 2, and how often each ended the run. */
function describeNightBosses(runs) {
  const fights = runs.flatMap((run) =>
    (run.details?.timeline ?? [])
      .filter((event) => event.enemy && ['night1', 'night2'].includes(event.phase))
      .filter((event) => event.nightBoss || event.kind === 'defeated')
      .map((event) => ({ name: fightName(event.enemy), night: event.phase === 'night1' ? 1 : 2, won: Boolean(event.nightBoss) })),
  );
  return groupBy(fights, ({ name, night }) => [`${night}:${name}`])
    .map(([, group]) => ({ name: group[0].name, night: group[0].night, ...tally(group) }))
    .sort(hardestFirst);
}

function describeTimesOfDay(runs) {
  const parts = [
    ['Morning (6-12)', 6, 12],
    ['Afternoon (12-18)', 12, 18],
    ['Evening (18-24)', 18, 24],
    ['Night (0-6)', 0, 6],
  ];
  const hour = (run) => Number(run.startedAt.slice(11, 13));
  const dated = runs.filter((run) => run.startedAt);
  return parts
    .map(([name, from, to]) => ({ name, ...tally(dated.filter((run) => hour(run) >= from && hour(run) < to)) }))
    .filter((part) => part.runs > 0);
}

/** In how many runs the player ended up carrying each weapon, and each type of weapon. */
function describeWeapons(runs) {
  const looks = new Map();
  const carried = (key) => (run) => {
    const weapons = run.players[0]?.weapons ?? [];
    for (const { name, icon, baseline } of weapons) looks.set(name, { icon, baseline });
    return new Set(weapons.map((item) => item[key]).filter(Boolean));
  };
  return {
    weapons: tallyBy(runs, carried('name')).map((row) => ({ ...row, ...looks.get(row.name) })),
    weaponTypes: tallyBy(runs, carried('type')),
  };
}

// --- Counting --------------------------------------------------------------

function tally(runs) {
  const wins = countWhere(runs, (run) => run.won);
  return { runs: runs.length, wins, winRate: rate(wins, runs.length) };
}

function groupBy(items, keysOf) {
  const groups = new Map();
  for (const item of items) {
    for (const key of keysOf(item)) {
      if (groups.has(key)) groups.get(key).push(item);
      else groups.set(key, [item]);
    }
  }
  return [...groups];
}

const isProven = ({ runs }) => runs >= MIN_RUNS_FOR_MATCHUP;

/** Lowest win rate first, but a rate from a handful of runs says little, so those go after the proven ones. */
const hardestFirst = (a, b) =>
  isProven(b) - isProven(a) || (a.winRate ?? 2) - (b.winRate ?? 2) || b.runs - a.runs || a.name.localeCompare(b.name);

const byCount = (a, b) => b.runs - a.runs || a.name.localeCompare(b.name);

const tallyBy = (runs, keysOf) =>
  groupBy(runs, keysOf)
    .map(([name, group]) => ({ name, ...tally(group) }))
    .sort(byCount);

const countBy = (items, keysOf) =>
  groupBy(items, keysOf)
    .map(([name, group]) => ({ name, runs: group.length }))
    .sort(byCount);
