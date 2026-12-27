import { useCallback, useState } from 'react';
import { date, duration, number, percent, plural } from '../format.js';
import DeepOfNight from './DeepOfNight.jsx';
import Dangers from './Dangers.jsx';
import Everdark from './Everdark.jsx';
import Footprints from './Footprints.jsx';
import { HeroPortrait, NightlordIcon } from './GameIcon.jsx';
import History, { NO_FILTERS } from './History.jsx';
import Nightfarers from './Nightfarers.jsx';
import Nightlords from './Nightlords.jsx';
import { Builds } from './Relics.jsx';
import SectionNav from './SectionNav.jsx';
import {
  Companions,
  Depths,
  Maps,
  PartyAverages,
  TimesOfDay,
  Weapons,
} from './Tallies.jsx';

export default function Profile({ profile, news }) {
  const { name, lifetime, deepOfNight, recorded, runs } = profile;
  const [filters, setFilters] = useState(NO_FILTERS);
  // The expedition some other part of the page asked for, until the list has brought it up.
  const [wanted, setWanted] = useState(null);
  const forgetWanted = useCallback(() => setWanted(null), []);
  const main = lifetime.heroes[0];
  const hasRuns = recorded.runs > 0;
  const hasBuilds = recorded.builds.length > 0;
  const hasMaps = runs.some((run) => run.map);

  const openRun = (run) => {
    setFilters(NO_FILTERS);
    setWanted({ number: run });
  };
  const showNightlord = (nightlord) => {
    setFilters({ ...NO_FILTERS, nightlord });
    const section = document.getElementById('expeditions');
    section.scrollIntoView();
    section.querySelector('h2').focus({ preventScroll: true });
  };

  const sections = [
    deepOfNight && ['deep-of-night', 'Deep of Night'],
    ['nightlords', 'Nightlords'],
    hasRuns && ['expeditions', 'Expeditions'],
    hasMaps && ['footprints', 'Footprints'],
    hasRuns && ['dangers', 'Dangers'],
    recorded.everdark.possible > 0 && ['everdark', 'Everdark'],
    ['nightfarers', 'Nightfarers'],
    hasBuilds && ['relics', 'Relics'],
    hasRuns && ['habits', 'Habits'],
  ].filter(Boolean);

  if (lifetime.runs === 0 && !hasRuns) return <NewCharacter name={name} />;

  return (
    <>
      <SectionNav sections={sections} />
      <div className="profile">
        <div className="identity">
          {main?.runs > 0 && <HeroPortrait id={main.id} size={112} />}
          <div>
            <h1 tabIndex={-1}>{name}</h1>
            <p className="lead">
              {plural(lifetime.runs, 'expedition')} and {plural(lifetime.wins, 'victory', 'victories')} in all
              {main?.runs > 0 && `, most often as ${main.name}`}
            </p>
            {recorded.to && <p className="muted">Latest expedition: {date(recorded.to)}</p>}
          </div>
        </div>
        {news && (
          <p role="status" className="notice">
            {news}
          </p>
        )}

        {deepOfNight && <DeepOfNight standing={deepOfNight} onOpenRun={openRun} />}
        <Headlines lifetime={lifetime} recorded={recorded} onOpenRun={openRun} onShowNightlord={showNightlord} />
        <Nightlords lifetime={lifetime.nightlords} recorded={recorded} onShow={showNightlord} />
        {hasRuns && <History runs={runs} filters={filters} onFilter={setFilters} wanted={wanted} onFound={forgetWanted} />}
        {hasMaps && <Footprints runs={runs} onOpenRun={openRun} />}
        {hasRuns && <Dangers recorded={recorded} onOpenRun={openRun} />}
        <Everdark everdark={recorded.everdark} />
        <Nightfarers heroes={lifetime.heroes} />
        {hasBuilds && <Builds builds={recorded.builds} />}

        {hasRuns && (
          <section id="habits" className="habits">
            <h2>Habits</h2>
            <p className="muted">From the {plural(recorded.runs, 'expedition')} kept here.</p>
            <div className="columns">
              <PartyAverages perRun={recorded.perRun} survival={recorded.survival} />
              <Weapons weapons={recorded.weapons} types={recorded.weaponTypes} />
              <Companions companions={recorded.companions} />
              <Maps maps={recorded.maps} />
              {recorded.depths.length > 0 && <Depths depths={recorded.depths} />}
              <TimesOfDay times={recorded.timesOfDay} />
            </div>
          </section>
        )}
      </div>
    </>
  );
}

function NewCharacter({ name }) {
  return (
    <div className="profile">
      <div className="identity">
        <div>
          <h1 tabIndex={-1}>{name}</h1>
        </div>
      </div>
      <section className="panel">
        <h2>No expeditions yet</h2>
        <p className="muted">
          Finish one, then open the save again to see its route, timeline and results here.
        </p>
      </section>
    </div>
  );
}

function Headlines({ lifetime, recorded, onOpenRun, onShowNightlord }) {
  const { times, toughest, easiest, longestLosingStreak: slump, survival } = recorded;
  return (
    <section aria-label="Overview">
      <dl className="stats">
        <Stat label="Win rate" value={percent(lifetime.winRate, 1)} note="lifetime" />
        <Stat
          label="Best win streak"
          value={number(lifetime.bestStreak)}
          note={`normal expeditions, lifetime${
            lifetime.currentStreak > 0 ? `, ${number(lifetime.currentStreak)} right now` : ''
          }`}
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
        {recorded.wins > 1 && (
          <>
            <RunStat label="Fastest victory" run={times.fastestWin} onOpen={onOpenRun} />
            <RunStat label="Longest victory" run={times.longestWin} onOpen={onOpenRun} />
          </>
        )}
        {toughest && <MatchupStat label="Toughest Nightlord" matchup={toughest} onShow={onShowNightlord} />}
        {easiest && <MatchupStat label="Easiest Nightlord" matchup={easiest} onShow={onShowNightlord} />}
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
          Everything not marked lifetime comes from the {plural(recorded.runs, 'expedition')} kept here. The game
          only remembers your last 100, so open your save here now and then to keep the next ones too.
        </p>
      )}
    </section>
  );
}

function RunStat({ label, run, onOpen }) {
  return (
    <Stat
      label={label}
      value={duration(run.durationMs)}
      note={
        <button type="button" className="link" onClick={() => onOpen(run.number)}>
          {run.everdark && 'Everdark '}
          {run.nightlord.expedition}
        </button>
      }
      icon={<NightlordIcon id={run.nightlord.id} everdark={run.everdark} size={48} />}
    />
  );
}

function MatchupStat({ label, matchup, onShow }) {
  return (
    <Stat
      label={label}
      value={matchup.expedition}
      note={
        <button type="button" className="link" onClick={() => onShow(matchup.expedition)}>
          {number(matchup.wins)} of {number(matchup.runs)} won
        </button>
      }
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
