import { useState } from 'react';
import { date, duration, number, plural, signed } from '../format.js';
import { HeroIcon, NightlordIcon } from './GameIcon.jsx';
import RunDetail from './RunDetail.jsx';

const PAGE = 20;
const LOST_AT = {
  day1: 'Day 1',
  night1: 'Night 1 boss',
  day2: 'Day 2',
  night2: 'Night 2 boss',
  nightlord: 'Nightlord',
};
const EVERYTHING = { result: '', mode: '', nightlord: '', everdark: '' };

export default function History({ runs }) {
  const [filters, setFilters] = useState(EVERYTHING);
  const [shown, setShown] = useState(PAGE);

  const matching = runs.filter(
    (run) =>
      (!filters.result || run.won === (filters.result === 'won')) &&
      (!filters.mode || Boolean(run.deepOfNight) === (filters.mode === 'deep')) &&
      (!filters.nightlord || run.nightlord.expedition === filters.nightlord) &&
      (!filters.everdark || run.everdark === (filters.everdark === 'yes')),
  );
  const nightlords = [...new Set(runs.map((run) => run.nightlord.expedition))].sort();
  const wins = matching.filter((run) => run.won).length;

  const filterBy = (name) => (event) => {
    setFilters({ ...filters, [name]: event.target.value });
    setShown(PAGE);
  };

  return (
    <section className="panel">
      <h2>Expedition history</h2>
      <p className="muted">Open one to see the route, the timeline and everyone’s equipment.</p>
      <div className="filters">
        <Filter label="Result" value={filters.result} onChange={filterBy('result')}>
          <option value="">Any result</option>
          <option value="won">Victories</option>
          <option value="lost">Defeats</option>
        </Filter>
        <Filter label="Mode" value={filters.mode} onChange={filterBy('mode')}>
          <option value="">Any mode</option>
          <option value="deep">Deep of Night</option>
          <option value="normal">Normal</option>
        </Filter>
        <Filter label="Nightlord" value={filters.nightlord} onChange={filterBy('nightlord')}>
          <option value="">Any Nightlord</option>
          {nightlords.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </Filter>
        <Filter label="Everdark" value={filters.everdark} onChange={filterBy('everdark')}>
          <option value="">Everdark or not</option>
          <option value="yes">Everdark only</option>
          <option value="no">Standard only</option>
        </Filter>
        <p className="muted" role="status">
          {plural(matching.length, 'expedition')}, {number(wins)} won
        </p>
      </div>

      {matching.length === 0 ? (
        <p className="empty">
          No recorded expedition matches that.{' '}
          <button type="button" className="link" onClick={() => setFilters(EVERYTHING)}>
            Clear filters
          </button>
        </p>
      ) : (
        <ol className="runs">
          {matching.slice(0, shown).map((run) => (
            <Run key={run.number} run={run} />
          ))}
        </ol>
      )}
      {matching.length > shown && (
        <button type="button" className="button" onClick={() => setShown(shown + PAGE)}>
          Show {number(Math.min(PAGE, matching.length - shown))} more
        </button>
      )}
    </section>
  );
}

function Filter({ label, children, ...props }) {
  return (
    <select aria-label={label} {...props}>
      {children}
    </select>
  );
}

function Run({ run }) {
  // Maps and timelines are heavy, so they are only built for runs that have been opened.
  const [open, setOpen] = useState(false);
  const { won, nightlord, everdark, deepOfNight, players, startedAt, durationMs, endedIn, deaths } = run;
  return (
    <li>
      <details className={`run ${won ? 'is-won' : 'is-lost'}`} onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary>
          <span className="result">
            <span>
              {won ? 'Victory' : 'Defeat'}
              {!won && endedIn && <small>{LOST_AT[endedIn]}</small>}
            </span>
          </span>
          <span className="target with-icon">
            <NightlordIcon id={nightlord.id} everdark={everdark} size={48} />
            <span>
              {nightlord.expedition}
              {everdark && <span className="tag">Everdark</span>}
              <small>{nightlord.name}</small>
            </span>
          </span>
          <span className="party">
            {players.map(({ hero }, i) => (
              <span key={i} className="with-icon">
                <HeroIcon id={hero.id} />
                {hero.name}
              </span>
            ))}
          </span>
          <span className="deaths num">
            {deaths !== null && (
              <>
                {number(deaths)}
                <small>{deaths === 1 ? 'death' : 'deaths'}</small>
              </>
            )}
          </span>
          <span className="rating num">
            {deepOfNight ? (
              <>
                {signed(deepOfNight.ratingAfter - deepOfNight.ratingBefore)}
                <small>Depth {deepOfNight.matchDepth}</small>
              </>
            ) : (
              <small>Normal</small>
            )}
          </span>
          <span className="when num">
            {startedAt && date(startedAt)}
            <small>{duration(durationMs)} long</small>
          </span>
        </summary>
        {open && <RunDetail run={run} />}
      </details>
    </li>
  );
}
