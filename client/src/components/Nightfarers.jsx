import { number, percent } from '../format.js';
import Bar from './Bar.jsx';

export default function Nightfarers({ heroes }) {
  const played = heroes.filter(({ runs }) => runs > 0);
  const unplayed = heroes.filter(({ runs }) => runs === 0).map(({ hero }) => hero);
  const most = played[0]?.runs;

  return (
    <section className="panel">
      <h2>Nightfarers</h2>
      {played.length > 0 ? (
        <table className="nightfarers">
          <thead>
            <tr>
              <th scope="col">Nightfarer</th>
              <th scope="col" colSpan={2}>
                Expeditions, lifetime
              </th>
              <th scope="col" className="num">
                Win rate
              </th>
            </tr>
          </thead>
          <tbody>
            {played.map(({ hero, runs, winRate }) => (
              <tr key={hero}>
                <th scope="row">{hero}</th>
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
      {played.length > 0 && unplayed.length > 0 && <p className="muted">Not played yet: {unplayed.join(', ')}.</p>}
    </section>
  );
}
