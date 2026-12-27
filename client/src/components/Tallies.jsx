import { MIN_RUNS_FOR_MATCHUP } from '@nightreign-hub/save-reader';
import { useState } from 'react';
import { number, percent, plural } from '../format.js';
import { WeaponIcon } from './GameIcon.jsx';
import { Baseline } from './Rarity.jsx';
import Tally from './Tally.jsx';

const ENDINGS = {
  day1: 'On day 1',
  night1: 'At the first night’s boss',
  day2: 'On day 2',
  night2: 'At the second night’s boss',
  nightlord: 'At the Nightlord',
};

const won = (winRate) => `${percent(winRate)} won`;
const runsAndWins = ({ name, runs, winRate }) => ({ name, value: plural(runs, 'run'), extra: won(winRate) });

export function Endings({ recorded }) {
  return (
    <Tally
      title="Where defeats happen"
      note={`${plural(recorded.runs - recorded.wins, 'defeat')} recorded`}
      empty="Undefeated so far."
      rows={recorded.lossesBy.map(({ name, runs }) => ({ name: ENDINGS[name], value: number(runs) }))}
    />
  );
}

export function Companions({ companions }) {
  return (
    <Tally
      title="Companions"
      note={companions.length > 0 && `${plural(companions.length, 'player')} you have gone out with`}
      empty="Only solo expeditions so far."
      rows={companions.map(runsAndWins)}
    />
  );
}

export function Weapons({ weapons, types }) {
  const [byType, setByType] = useState(false);
  const rows = byType ? types : weapons;
  return (
    <Tally
      title="Weapons at the end"
      note="How many expeditions you finished carrying one"
      rows={rows.map((row) => ({
        ...runsAndWins(row),
        ...(!byType && {
          key: row.name,
          name: (
            <>
              {row.name}
              <Baseline baseline={row.baseline} />
            </>
          ),
          icon: <WeaponIcon icon={row.icon} rarity={row.baseline} />,
        }),
      }))}
    >
      <div className="switch" role="group" aria-label="Group weapons">
        <button type="button" aria-pressed={!byType} onClick={() => setByType(false)}>
          By weapon
        </button>
        <button type="button" aria-pressed={byType} onClick={() => setByType(true)}>
          By type
        </button>
      </div>
    </Tally>
  );
}

/** `rivals` says how often the party felled each of them in turn. */
export function Killers({ survival, rivals }) {
  const felled = new Map(rivals.map((rival) => [rival.name, rival.felled]));
  return (
    <Tally
      title="What kills you"
      note={
        survival.deaths > 0 &&
        `${plural(survival.deaths, 'death')}, ${number(survival.finalDefeats)} of them the defeat that ended a run. Times an ally got you up do not count. “Felled” is how often your party beat that enemy.`
      }
      empty={survival.runs > 0 ? 'You have not died yet.' : NO_LOG}
      rows={survival.killers.map(({ name, runs }) => ({
        name,
        value: number(runs),
        extra: felled.has(name) && `felled ${number(felled.get(name))}`,
      }))}
    />
  );
}

const NO_LOG = 'The save has no event log for these expeditions.';

export function NightBosses({ bosses, survival }) {
  return (
    <Tally
      title="Night bosses"
      note={`The fights that close day 1 and day 2. Hardest first, those met fewer than ${MIN_RUNS_FOR_MATCHUP} times last.`}
      empty={survival.runs > 0 ? 'None reached yet.' : NO_LOG}
      rows={bosses.map(({ name, night, runs, wins }) => ({
        key: `${night}-${name}`,
        name: (
          <>
            {name}
            <small>Night {night}</small>
          </>
        ),
        value: `${number(wins)} of ${number(runs)}`,
        extra: 'beaten',
      }))}
    />
  );
}

export function Maps({ maps }) {
  return <Tally title="Shifting Earth" note="Which map you got" empty={NO_LOG} rows={maps.map(runsAndWins)} />;
}

export function Depths({ depths }) {
  return <Tally title="By Depth" note="The Depth each match was played at" rows={depths.map(runsAndWins)} />;
}

export function TimesOfDay({ times }) {
  return <Tally title="By time of day" note="When you set out, by your own clock" rows={times.map(runsAndWins)} />;
}

export function PartyAverages({ perRun, survival }) {
  const each = (total) => number(total / survival.runs, 1);
  const rows = [
    { heading: 'The whole party' },
    { name: 'Enemies felled', value: number(perRun.enemies, 1) },
    { name: 'Great enemies felled', value: number(perRun.greatEnemies, 1) },
    { name: 'Treasure found', value: number(perRun.treasure, 1) },
    { name: 'Sites of Grace discovered', value: number(perRun.graces, 1) },
    { name: 'Allies rescued', value: number(perRun.rescues, 1) },
  ];
  if (survival.runs > 0) {
    rows.push(
      { heading: 'You' },
      { name: 'Times you rescued someone', value: each(survival.rescuesGiven) },
      { name: 'Times you were rescued', value: each(survival.rescuesReceived) },
      { name: 'Times you died', value: each(survival.deaths) },
    );
  }
  return <Tally title="Average expedition" rows={rows} />;
}
