import { date, duration, number, percent, plural } from '../format.js';
import DeepOfNight from './DeepOfNight.jsx';
import Everdark from './Everdark.jsx';
import { HeroPortrait, NightlordIcon } from './GameIcon.jsx';
import History from './History.jsx';
import Nightfarers from './Nightfarers.jsx';
import Nightlords from './Nightlords.jsx';
import {
  Companions,
  Depths,
  Endings,
  Killers,
  Maps,
  NightBosses,
  PartyAverages,
  TimesOfDay,
  Weapons,
} from './Tallies.jsx';

export default function Profile({ profile }) {
  const { name, lifetime, deepOfNight, recorded, runs } = profile;
  const main = lifetime.heroes[0];

  return (
    <div className="profile">
      <div className="identity">
        {main?.runs > 0 && <HeroPortrait id={main.id} size={112} />}
        <div>
          <h1>{name}</h1>
          <p className="lead">
            {plural(lifetime.runs, 'expedition')}, {plural(lifetime.wins, 'victory', 'victories')}
            {main?.runs > 0 && `, most often as ${main.name}`}
          </p>
        </div>
      </div>

      {deepOfNight && <DeepOfNight standing={deepOfNight} />}
      <Headlines lifetime={lifetime} recorded={recorded} />
      <Nightlords lifetime={lifetime.nightlords} recorded={recorded} />
      <Everdark everdark={recorded.everdark} />
      <Nightfarers heroes={lifetime.heroes} />

      {recorded.runs > 0 && (
        <>
          <div className="columns">
            <PartyAverages perRun={recorded.perRun} survival={recorded.survival} />
            <Weapons weapons={recorded.weapons} types={recorded.weaponTypes} />
            <Companions companions={recorded.companions} />
            <Killers survival={recorded.survival} />
            <NightBosses bosses={recorded.nightBosses} />
            <Endings recorded={recorded} />
            <Maps maps={recorded.maps} />
            {recorded.depths.length > 0 && <Depths depths={recorded.depths} />}
            <TimesOfDay times={recorded.timesOfDay} />
          </div>
          <History runs={runs} />
        </>
      )}
    </div>
  );
}

function Headlines({ lifetime, recorded }) {
  const { times, toughest, easiest, longestLosingStreak: slump, survival } = recorded;
  const recent = recorded.runs - recorded.olderPinned;
  return (
    <section>
      <dl className="stats">
        <Stat label="Win rate" value={percent(lifetime.winRate, 1)} note="lifetime" />
        <Stat
          label="Best win streak"
          value={number(lifetime.bestStreak)}
          note={lifetime.currentStreak > 0 ? `lifetime, ${number(lifetime.currentStreak)} right now` : 'lifetime'}
        />
        {recorded.runs > 0 && (
          <Stat
            label="Longest losing streak"
            value={number(slump.length)}
            note={slump.length > 0 ? `from ${date(slump.from)}` : 'no defeats recorded'}
          />
        )}
        {times.averageWin !== null && (
          <Stat
            label="Average victory"
            value={duration(times.averageWin)}
            note={`any result: ${duration(times.average)}`}
          />
        )}
        {times.fastestWin && <RunStat label="Fastest victory" run={times.fastestWin} />}
        {times.longestWin && <RunStat label="Longest victory" run={times.longestWin} />}
        {toughest && <MatchupStat label="Toughest Nightlord" matchup={toughest} />}
        {easiest && <MatchupStat label="Easiest Nightlord" matchup={easiest} />}
        {survival.runs > 0 && (
          <Stat
            label="Expeditions without dying"
            value={percent(survival.deathless / survival.runs)}
            note={`${number(survival.deathless)} of ${number(survival.runs)}`}
          />
        )}
      </dl>
      {recorded.runs > 0 && (
        <p className="muted footnote">
          Unless marked lifetime, numbers come from the {plural(recorded.runs, 'expedition')} your save still remembers
          {recorded.olderPinned > 0 &&
            `: the latest ${number(recent)}, plus ${number(recorded.olderPinned)} older ${
              recorded.olderPinned === 1 ? 'one' : 'ones'
            } kept because they are pinned`}
          .
        </p>
      )}
    </section>
  );
}

function RunStat({ label, run }) {
  return (
    <Stat
      label={label}
      value={duration(run.durationMs)}
      note={`${run.everdark ? 'Everdark ' : ''}${run.nightlord.expedition}`}
      icon={<NightlordIcon id={run.nightlord.id} everdark={run.everdark} size={48} />}
    />
  );
}

function MatchupStat({ label, matchup }) {
  return (
    <Stat
      label={label}
      value={matchup.expedition}
      note={`${number(matchup.wins)} of ${number(matchup.runs)} won`}
      icon={<NightlordIcon id={matchup.id} size={48} />}
    />
  );
}

function Stat({ label, value, note, icon }) {
  return (
    <div className="stat">
      <dt>{label}</dt>
      <dd>
        {icon}
        <span>
          <span className="stat-value">{value}</span>
          <span className="stat-note">{note}</span>
        </span>
      </dd>
    </div>
  );
}
