import { MIN_RUNS_FOR_MATCHUP } from '@nightreign-hub/save-reader';
import { date, number, percent, plural } from '../format.js';
import { HeroIcon, RelicIcon } from './GameIcon.jsx';

/** The sets of relics the save's owner wore, and how those expeditions went. */
export function Builds({ builds }) {
  const regular = builds.filter(({ runs }) => runs >= MIN_RUNS_FOR_MATCHUP);
  const rare = builds.length - regular.length;
  return (
    <section className="panel" id="relics">
      <h2>Relic builds</h2>
      <p className="muted">
        Expeditions with the same Nightfarer and mostly the same relics. The Nightfarer, your party and the Depth matter
        too, so a high win rate does not prove that the relics are what made the difference.
      </p>
      {regular.length > 0 && (
        <ol className="builds">
          {regular.map((build, i) => (
            <Build key={i} build={build} />
          ))}
        </ol>
      )}
      {rare > 0 && (
        <p className="muted">
          {regular.length > 0 ? 'Not shown: ' : 'So far: '}
          {plural(rare, 'set')} worn on fewer than {MIN_RUNS_FOR_MATCHUP} expeditions.
        </p>
      )}
    </section>
  );
}

function Build({ build: { hero, runs, winRate, from, to, relics, theme } }) {
  return (
    <li>
      <details>
        <summary>
          <span className="with-icon">
            <HeroIcon id={hero.id} size={36} />
            <span>
              {hero.name}
              {theme && (
                <small>
                  {theme.effect}, on {number(theme.relics)} relics
                </small>
              )}
            </span>
          </span>
          <RelicIcons relics={relics} />
          <span className="num">
            {percent(winRate)}
            <small>won</small>
          </span>
          <span className="num">
            {number(runs)}
            <small>{runs === 1 ? 'expedition' : 'expeditions'}</small>
          </span>
          {from && (
            <span className="num build-dates">
              {date(from)}
              <small>to {date(to)}</small>
            </span>
          )}
        </summary>
        <RelicList relics={relics} />
      </details>
    </li>
  );
}

/** What one player wore on one expedition, folded away until asked for. */
export function WornRelics({ relics }) {
  if (!relics?.length) return null;
  return (
    <details className="worn-relics">
      <summary>
        <span>{plural(relics.length, 'relic')}</span>
        <RelicIcons relics={relics} size={32} />
      </summary>
      <RelicList relics={relics} />
    </details>
  );
}

const RelicIcons = ({ relics, size = 40 }) => (
  <span className="relic-icons">
    {relics.map(({ icon }, i) => (
      <RelicIcon key={i} icon={icon} size={size} />
    ))}
  </span>
);

const RelicList = ({ relics }) => (
  <ul className="relics">
    {relics.map(({ name, icon, effects, curses }, i) => (
      <li key={i}>
        <RelicIcon icon={icon} size={40} />
        <div>
          {name}
          <ul>
            {effects.map((effect, n) => (
              <li key={n}>{effect}</li>
            ))}
            {curses.map((curse, n) => (
              <li key={`c${n}`} className="curse">
                {curse}
              </li>
            ))}
          </ul>
        </div>
      </li>
    ))}
  </ul>
);
