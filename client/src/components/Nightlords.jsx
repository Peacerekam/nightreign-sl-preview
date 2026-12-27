import { number, percent } from '../format.js';
import Bar from './Bar.jsx';

export default function Nightlords({ lifetime, recorded }) {
  const rows = recorded.nightlords
    .map((matchup) => ({ ...matchup, lifetime: lifetime.find(({ id }) => id === matchup.id) }))
    .sort((a, b) => (a.winRate ?? 2) - (b.winRate ?? 2) || b.runs - a.runs);

  return (
    <section className="panel">
      <h2>Nightlords</h2>
      <p className="muted">
        Toughest first. The save counts victories for good but only remembers defeats for the last{' '}
        {number(recorded.runs)} expeditions, so win rates cover those.
      </p>
      <table className="nightlords">
        <thead>
          <tr>
            <th scope="col">Nightlord</th>
            <th scope="col" colSpan={2}>
              Win rate, last {number(recorded.runs)}
            </th>
            <th scope="col" className="num">
              Won
            </th>
            <th scope="col" className="num">
              All-time wins
            </th>
            <th scope="col" className="num">
              Everdark wins
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <th scope="row">
                {row.expedition}
                <small>{row.name}</small>
              </th>
              <td className="bar-cell">{row.runs > 0 && <Bar share={row.winRate} />}</td>
              <td className="num strong" data-label="Win rate">
                {percent(row.winRate)}
              </td>
              <td className="num" data-label="Won">
                {row.runs > 0 ? `${number(row.wins)} of ${number(row.runs)}` : 'not faced'}
              </td>
              <td className="num" data-label="All-time wins">
                {number(row.lifetime?.wins ?? 0)}
              </td>
              <td className="num" data-label="Everdark wins">
                {number(row.lifetime?.everdarkWins ?? 0)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
