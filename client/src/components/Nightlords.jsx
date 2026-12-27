import { MIN_RUNS_FOR_MATCHUP } from '@nightreign-hub/save-reader';
import { duration, number, percent, plural } from '../format.js';
import Bar from './Bar.jsx';
import { NightlordIcon } from './GameIcon.jsx';

const NONE = '–';
const orNone = (ms) => (ms === null ? NONE : duration(ms));

export default function Nightlords({ lifetime, recorded, onShow }) {
  const rows = recorded.nightlords.map((matchup) => ({
    ...matchup,
    lifetime: lifetime.find(({ id }) => id === matchup.id),
  }));

  return (
    <section className="panel" id="nightlords">
      <h2>Nightlords</h2>
      <p className="muted">
        Toughest first, those with fewer than {MIN_RUNS_FOR_MATCHUP} expeditions last. Win rates and times come from the{' '}
        {plural(recorded.runs, 'recorded expedition')}, all-time wins from the game’s own count. “Final day” is the time from its start to the Nightlord’s fall. Choose a name to see
        those expeditions.
      </p>
      <table className="nightlords">
        <thead>
          <tr>
            <th scope="col">Nightlord</th>
            <th scope="col" colSpan={2}>
              Win rate
            </th>
            <th scope="col" className="num">
              Won
            </th>
            <th scope="col" className="num">
              Average victory
            </th>
            <th scope="col" className="num">
              Final day
            </th>
            <th scope="col" className="num">
              Met Everdark
            </th>
            <th scope="col" className="num">
              All-time wins
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <th scope="row">
                <span className="with-icon">
                  <NightlordIcon id={row.id} size={44} />
                  <span>
                    {row.runs > 0 ? (
                      <button type="button" className="link plain" onClick={() => onShow(row.expedition)}>
                        {row.expedition}
                      </button>
                    ) : (
                      row.expedition
                    )}
                    <small>{row.name}</small>
                  </span>
                </span>
              </th>
              <td className="bar-cell">{row.runs > 0 && <Bar share={row.winRate} />}</td>
              <td className="num strong" data-label="Win rate">
                {percent(row.winRate)}
              </td>
              <td className="num" data-label="Won">
                {row.runs > 0 ? `${number(row.wins)} of ${number(row.runs)}` : NONE}
              </td>
              <td className="num" data-label="Average victory">
                {orNone(row.averageWinMs)}
              </td>
              <td className="num" data-label="Final day">
                {orNone(row.averageFinalDayMs)}
              </td>
              <td className="num" data-label="Met Everdark">
                {row.hasEverdark && row.runs > 0 ? percent(row.everdark.runs / row.runs) : NONE}
              </td>
              <td className="num" data-label="All-time wins">
                {number(row.lifetime?.wins ?? 0)}
                {row.hasEverdark && <small>{number(row.lifetime?.everdarkWins ?? 0)} Everdark</small>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
