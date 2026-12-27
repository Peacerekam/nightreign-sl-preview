import { number, percent } from '../format.js';
import Bar from './Bar.jsx';

export default function Everdark({ everdark }) {
  if (everdark.possible === 0) return null;
  const rows = [
    ['All expeditions', everdark],
    ['Deep of Night', everdark.deepOfNight],
    ['Normal', everdark.normal],
  ].filter(([, { possible }]) => possible > 0);
  return (
    <section className="panel" id="everdark">
      <h2>Everdark Sovereigns</h2>
      <p className="muted">
        How often the Nightlord turned out to be Everdark in the recorded expeditions. Night Aspect and Dreglord have no Everdark version, so they
        are left out.
      </p>
      <table className="everdark">
        <thead>
          <tr>
            <th scope="col">Mode</th>
            <th scope="col" colSpan={2}>
              Everdark share
            </th>
            <th scope="col" className="num">
              Met
            </th>
            <th scope="col" className="num">
              Won, Everdark
            </th>
            <th scope="col" className="num">
              Won, standard
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, { possible, everdark: met, standard }]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td className="bar-cell">
                <Bar share={met.runs / possible} />
              </td>
              <td className="num strong" data-label="Everdark share">
                {percent(met.runs / possible)}
              </td>
              <td className="num" data-label="Met">
                {number(met.runs)} of {number(possible)}
              </td>
              <td className="num" data-label="Won, Everdark">
                {percent(met.winRate)}
              </td>
              <td className="num" data-label="Won, standard">
                {percent(standard.winRate)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
