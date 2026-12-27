import { useState } from 'react';
import { date, duration, number, plural, signed, time } from '../format.js';

const PAGE = 20;
const LOST_AT = {
  day1: 'Day 1',
  night1: 'Night 1 boss',
  day2: 'Day 2',
  night2: 'Night 2 boss',
  nightlord: 'Nightlord',
};
const EVERYTHING = { result: '', mode: '', nightlord: '' };

export default function History({ runs }) {
  const [filters, setFilters] = useState(EVERYTHING);
  const [shown, setShown] = useState(PAGE);

  const matching = runs.filter(
    (run) =>
      (!filters.result || run.won === (filters.result === 'won')) &&
      (!filters.mode || Boolean(run.deepOfNight) === (filters.mode === 'deep')) &&
      (!filters.nightlord || run.nightlord.expedition === filters.nightlord),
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

/** ["Bow", "Dagger", "Bow"] -> "Bow ×2, Dagger" */
function listWeapons(classes) {
  const counts = new Map();
  for (const name of classes) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts].map(([name, count]) => (count > 1 ? `${name} ×${count}` : name)).join(', ') || 'None';
}

function Run({ run }) {
  const { won, nightlord, everdark, deepOfNight, players, startedAt, durationMs, endedIn } = run;
  return (
    <li>
      <details className={`run ${won ? 'is-won' : 'is-lost'}`}>
        <summary>
          <span className="result">
            <span>
              {won ? 'Victory' : 'Defeat'}
              {!won && endedIn && <small>{LOST_AT[endedIn]}</small>}
            </span>
          </span>
          <span className="target">
            <span>
              {nightlord.expedition}
              {everdark && <span className="tag">Everdark</span>}
            </span>
            <small>{nightlord.name}</small>
          </span>
          <span className="party">{players.map((player) => player.hero).join(', ')}</span>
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
        <div className="run-detail">
          <table>
            <thead>
              <tr>
                <th scope="col">Player</th>
                <th scope="col">Nightfarer</th>
                <th scope="col" className="num">
                  Level
                </th>
                <th scope="col" className="num">
                  Runes
                </th>
                <th scope="col">Weapons</th>
              </tr>
            </thead>
            <tbody>
              {players.map((player, seat) => (
                <tr key={seat}>
                  <th scope="row">{player.name}</th>
                  <td>{player.hero}</td>
                  <td className="num">{number(player.level)}</td>
                  <td className="num">{number(player.runes)}</td>
                  <td>{listWeapons(player.weaponClasses)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted">
            Expedition {number(run.number)}
            {startedAt && `, started at ${time(startedAt)}`}
            {deepOfNight &&
              `, rating ${number(deepOfNight.ratingBefore)} to ${number(deepOfNight.ratingAfter)}`}
          </p>
        </div>
      </details>
    </li>
  );
}
