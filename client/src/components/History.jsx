import { useEffect, useRef, useState } from 'react';
import { date, duration, number, plural, signed } from '../format.js';
import { HeroIcon, NightlordIcon } from './GameIcon.jsx';
import RunDetail from './RunDetail.jsx';

const PAGE = 10;
/** Before the Nightlord, the name of the boss that won says more than the stage alone. */
const LOST_AT = {
  day1: 'On day 1',
  night1: 'Night 1',
  day2: 'On day 2',
  night2: 'Night 2',
  nightlord: 'At the Nightlord',
};

export const NO_FILTERS = { result: '', mode: '', nightlord: '', everdark: '' };

const RESULTS = {
  won: (run) => run.won,
  lost: (run) => !run.won,
  lostEarly: (run) => !run.won && run.endedIn !== 'nightlord',
  lostToNightlord: (run) => !run.won && run.endedIn === 'nightlord',
};

/** `wanted` names an expedition to bring up and open: { number }. `onFound` says it has been. */
export default function History({ runs, filters, onFilter, wanted, onFound }) {
  const [shown, setShown] = useState(PAGE);
  const section = useRef(null);
  const list = useRef(null);
  const firstNew = useRef(null);

  const matching = runs.filter(
    (run) =>
      (!filters.result || RESULTS[filters.result](run)) &&
      (!filters.mode || Boolean(run.deepOfNight) === (filters.mode === 'deep')) &&
      (!filters.nightlord || run.nightlord.expedition === filters.nightlord) &&
      (!filters.everdark || run.everdark === (filters.everdark === 'yes')),
  );
  const nightlords = [...new Map(runs.map(({ nightlord }) => [nightlord.expedition, nightlord.name]))].sort();
  const wins = matching.filter((run) => run.won).length;
  const isFiltered = Object.values(filters).some(Boolean);

  const change = (next) => {
    onFilter(next);
    setShown(PAGE);
  };
  const filterBy = (name) => (event) => change({ ...filters, [name]: event.target.value });

  // Keyboard users go on from the first of the rows they just asked for.
  const showMore = () => {
    firstNew.current = shown;
    setShown(shown + PAGE);
  };
  const showFewer = () => {
    setShown(PAGE);
    section.current.scrollIntoView();
    section.current.querySelector('h2').focus({ preventScroll: true });
  };
  useEffect(() => {
    if (firstNew.current === null) return;
    list.current.children[firstNew.current]?.querySelector('summary').focus({ preventScroll: true });
    firstNew.current = null;
  }, [shown]);

  // Make sure the wanted expedition is on the page. Its row opens itself.
  useEffect(() => {
    const index = wanted ? runs.findIndex((run) => run.number === wanted.number) : -1;
    if (index !== -1) setShown((current) => Math.max(current, index + 1));
  }, [wanted, runs]);

  return (
    <section className="panel" id="expeditions" ref={section}>
      <h2 tabIndex={-1}>Expeditions</h2>
      <p className="muted">Open one to see the map with everyone’s route, a replay, the timeline and equipment.</p>
      <div className="filters">
        <Filter label="Result" value={filters.result} onChange={filterBy('result')}>
          <option value="">Any result</option>
          <option value="won">Victories</option>
          <option value="lost">All defeats</option>
          <option value="lostEarly">Lost before the Nightlord</option>
          <option value="lostToNightlord">Lost to the Nightlord</option>
        </Filter>
        <Filter label="Nightlord" value={filters.nightlord} onChange={filterBy('nightlord')}>
          <option value="">Any Nightlord</option>
          {nightlords.map(([expedition, name]) => (
            <option key={expedition} value={expedition}>
              {expedition} ({name})
            </option>
          ))}
        </Filter>
        <Filter label="Everdark" value={filters.everdark} onChange={filterBy('everdark')}>
          <option value="">Everdark or not</option>
          <option value="yes">Everdark only</option>
          <option value="no">Standard only</option>
        </Filter>
        <Filter label="Mode" value={filters.mode} onChange={filterBy('mode')}>
          <option value="">Any mode</option>
          <option value="deep">Deep of Night</option>
          <option value="normal">Normal</option>
        </Filter>
        <p className="muted" role="status">
          {plural(matching.length, 'expedition')}, {number(wins)} won
        </p>
        {isFiltered && (
          <button type="button" className="link" onClick={() => change(NO_FILTERS)}>
            Clear filters
          </button>
        )}
      </div>

      {matching.length === 0 ? (
        <p className="empty">No recorded expedition matches that.</p>
      ) : (
        <ol className="runs" ref={list}>
          {matching.slice(0, shown).map((run) => (
            <Run key={run.number} run={run} isWanted={wanted?.number === run.number} onFound={onFound} />
          ))}
        </ol>
      )}
      <div className="buttons">
        {matching.length > shown && (
          <button type="button" className="button" onClick={showMore}>
            Show {number(Math.min(PAGE, matching.length - shown))} more
          </button>
        )}
        {matching.length > PAGE && shown > PAGE && (
          <button type="button" className="button" onClick={showFewer}>
            Show fewer
          </button>
        )}
      </div>
    </section>
  );
}

function Filter({ label, children, ...props }) {
  return (
    <select aria-label={label} className={props.value ? 'is-set' : ''} {...props}>
      {children}
    </select>
  );
}

function Run({ run, isWanted, onFound }) {
  const details = useRef(null);
  // Maps and timelines are heavy, so they are only built for runs that have been opened.
  const [open, setOpen] = useState(false);
  const { won, nightlord, everdark, deepOfNight, players, startedAt, durationMs, endedIn, defeatedBy, deaths } = run;

  useEffect(() => {
    if (!isWanted) return;
    details.current.open = true;
    details.current.scrollIntoView();
    details.current.querySelector('summary').focus({ preventScroll: true });
    onFound(); // Or the row would jump into view again whenever the filters bring it back.
  }, [isWanted, onFound]);

  const onToggle = () => {
    const isOpen = details.current.open;
    // The row may have been closed from far below its place, where it sticks to the top of the window.
    // At once: a smooth scroll would be cut off by the page getting shorter.
    if (!isOpen) details.current.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    setOpen(isOpen);
  };
  const close = () => {
    details.current.open = false;
    details.current.querySelector('summary').focus({ preventScroll: true });
  };

  return (
    <li>
      <details
        ref={details}
        className={`run ${won ? 'is-won' : 'is-lost'}`}
        onToggle={onToggle}
      >
        <summary>
          <span className="result">
            <span>
              {won ? 'Victory' : 'Defeat'}
              {!won && endedIn && (
                <small>
                  {LOST_AT[endedIn]}
                  {endedIn !== 'nightlord' && defeatedBy && `: ${defeatedBy}`}
                </small>
              )}
            </span>
          </span>
          <span className="target with-icon">
            <NightlordIcon id={nightlord.id} everdark={everdark} size={48} />
            <span>
              {nightlord.expedition} {everdark && <span className="tag">Everdark</span>}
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
        {open && <RunDetail run={run} onClose={close} />}
      </details>
    </li>
  );
}
