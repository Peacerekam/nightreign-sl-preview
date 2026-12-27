import { date, duration, number, percent, plural } from '../format.js';
import Bar from './Bar.jsx';
import { Endings, Killers, NightBosses } from './Tallies.jsx';

export default function Dangers({ recorded, onOpenRun }) {
  const { nemesis, straying, survival } = recorded;
  return (
    <section id="dangers" className="dangers">
      <h2>Dangers</h2>
      <div className="columns">
        <Nemesis {...nemesis} onOpenRun={onOpenRun} />
        <Straying {...straying} />
        <Killers survival={survival} rivals={nemesis.rivals} />
        <NightBosses bosses={recorded.nightBosses} survival={survival} />
        <Endings recorded={recorded} />
      </div>
    </section>
  );
}

function Nemesis({ nemesis, chances, avenged, medianRevengeMs, fastestRevenge, onOpenRun }) {
  const isOneBadRun = nemesis && nemesis.worstRun.deaths > nemesis.deaths / 2;
  return (
    <section className="panel nemesis">
      <h3>Nemesis</h3>
      {nemesis ? (
        <>
          <p className="nemesis-name">{nemesis.name}</p>
          <p>
            Killed you {number(nemesis.deaths)} times. Your party{' '}
            {nemesis.felled === 0 ? 'never felled it' : `felled it ${plural(nemesis.felled, 'time')}`}.
          </p>
          {isOneBadRun && (
            <p className="muted">
              {number(nemesis.worstRun.deaths)} of those deaths were in{' '}
              <button type="button" className="link" onClick={() => onOpenRun(nemesis.worstRun.number)}>
                a single expedition{nemesis.worstRun.startedAt && ` on ${date(nemesis.worstRun.startedAt)}`}
              </button>
              .
            </p>
          )}
        </>
      ) : (
        <p className="empty">No enemy has killed you three times yet.</p>
      )}
      {avenged > 0 && (
        <>
          <h4>Revenge</h4>
          <p>
            {number(avenged)} of {plural(chances, 'death')} avenged, {percent(avenged / chances)}: your party felled the
            same enemy later in the run, half the time within {duration(medianRevengeMs)}.
          </p>
          <p className="muted">
            Quickest:{' '}
            <button type="button" className="link" onClick={() => onOpenRun(fastestRevenge.number)}>
              {fastestRevenge.enemy}, {duration(fastestRevenge.ms)} later
            </button>
          </p>
          <p className="muted">Only deaths to a named enemy that did not end the run.</p>
        </>
      )}
    </section>
  );
}

function Straying({ runs, near, away, isEnough }) {
  const highest = Math.max(near.deathsPerHour, away.deathsPerHour);
  return (
    <section className="panel">
      <h3>Straying from the party</h3>
      <p className="muted">By day, in parties of three. Away is more than 80 m from both allies.</p>
      {isEnough ? (
        <>
          <dl className="straying">
            {[
              ['Near an ally', near],
              ['Away from both', away],
            ].map(([label, { hours, deaths, deathsPerHour }]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  <span className="stat-value">{number(deathsPerHour, 1)}</span>
                  <Bar share={deathsPerHour / highest} />
                  <span className="stat-note">
                    deaths per hour: {number(deaths)} in {number(hours, 1)} h
                  </span>
                </dd>
              </div>
            ))}
          </dl>
          {away.deathsPerHour > near.deathsPerHour * 2 && (
            <p className="muted">
              Several times as many when away. Part of that is having nobody close enough to pick you up.
            </p>
          )}
        </>
      ) : (
        <p className="empty">
          {runs === 0
            ? 'No expedition in a party of three yet.'
            : 'Too little time apart, or too few deaths, to compare yet.'}
        </p>
      )}
    </section>
  );
}
