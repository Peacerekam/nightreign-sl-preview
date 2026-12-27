import { number, percent } from '../format.js';
import Bar from './Bar.jsx';
import { HeroIcon } from './GameIcon.jsx';

export default function Nightfarers({ heroes }) {
  const played = heroes.filter(({ runs }) => runs > 0);
  const unplayed = heroes.filter(({ runs }) => runs === 0);
  const most = played[0]?.runs;

  return (
    <section className="panel" id="nightfarers">
      <h2>Nightfarers</h2>
      <p className="muted">Lifetime, from the game’s own count.</p>
      {played.length > 0 ? (
        <table className="nightfarers">
          <thead>
            <tr>
              <th scope="col">Nightfarer</th>
              <th scope="col" colSpan={2}>
                Expeditions
              </th>
              <th scope="col" className="num">
                Win rate
              </th>
            </tr>
          </thead>
          <tbody>
            {played.map(({ id, name, runs, winRate }) => (
              <tr key={id}>
                <th scope="row">
                  <span className="with-icon">
                    <HeroIcon id={id} size={36} />
                    {name}
                  </span>
                </th>
                <td className="bar-cell">
                  <Bar share={runs / most} />
                </td>
                <td className="num strong">{number(runs)}</td>
                <td className="num">{percent(winRate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="muted">No expeditions yet.</p>
      )}
      {played.length > 0 && unplayed.length > 0 && (
        <p className="muted icon-list">
          Not played yet:
          {unplayed.map(({ id, name }) => (
            <span key={id} className="with-icon">
              <HeroIcon id={id} size={24} />
              {name}
            </span>
          ))}
        </p>
      )}
    </section>
  );
}
