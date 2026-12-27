import { useState } from 'react';
import { number, percent, plural } from '../format.js';
import { WeaponIcon } from './GameIcon.jsx';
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
      rows={recorded.lossesBy.map(({ name, runs }) => ({ name: ENDINGS[name], value: number(runs) }))}
    />
  );
}

export function Companions({ companions }) {
  return (
    <Tally
      title="Companions"
      note={`${plural(companions.length, 'player')} you have gone out with`}
      rows={companions.map(runsAndWins)}
    />
  );
}

export function Weapons({ weapons, types }) {
  const [byType, setByType] = useState(false);
  const rows = byType ? types : weapons;
  return (
    <Tally
      key={byType ? 'types' : 'weapons'}
      title="Weapons at the end"
      note="How many expeditions you finished carrying one"
      rows={rows.map((row) => ({
        ...runsAndWins(row),
        ...(!byType && { icon: <WeaponIcon icon={row.icon} /> }),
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

export function Killers({ survival }) {
  return (
    <Tally
      title="What kills you"
      note={`${plural(survival.deaths, 'death')}, not counting the times an ally got you up`}
      rows={survival.killers.map(({ name, runs }) => ({ name, value: number(runs) }))}
    />
  );
}

export function NightBosses({ bosses }) {
  return (
    <Tally
      title="Night bosses"
      note="The fights that close day 1 and day 2, hardest first"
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
  return <Tally title="Shifting Earth" note="Which map you got" rows={maps.map(runsAndWins)} />;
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
    { name: 'Enemies felled', value: number(perRun.enemies, 1) },
    { name: 'Great enemies felled', value: number(perRun.greatEnemies, 1) },
    { name: 'Treasure found', value: number(perRun.treasure, 1) },
    { name: 'Sites of Grace discovered', value: number(perRun.graces, 1) },
    { name: 'Allies rescued', value: number(perRun.rescues, 1) },
  ];
  if (survival.runs > 0) {
    rows.push(
      { name: 'Times you rescued someone', value: each(survival.rescuesGiven) },
      { name: 'Times you were rescued', value: each(survival.rescuesReceived) },
      { name: 'Times you died', value: each(survival.deaths) },
    );
  }
  return <Tally title="Average expedition" note="For the whole party, then for you" rows={rows} />;
}
