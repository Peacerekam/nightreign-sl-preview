import { duration, number, percent, plural } from '../format.js';
import DeepOfNight from './DeepOfNight.jsx';
import History from './History.jsx';
import Nightfarers from './Nightfarers.jsx';
import Nightlords from './Nightlords.jsx';
import { Companions, Endings, Weapons } from './Tallies.jsx';

export default function Profile({ profile }) {
  const { name, lifetime, deepOfNight, recorded, runs } = profile;
  const main = lifetime.heroes[0];

  return (
    <div className="profile">
      <div className="identity">
        <h1>{name}</h1>
        <p className="lead">
          {plural(lifetime.runs, 'expedition')}, {plural(lifetime.wins, 'victory', 'victories')}
          {main?.runs > 0 && `, most often as ${main.hero}`}
        </p>
      </div>

      {deepOfNight && <DeepOfNight standing={deepOfNight} />}

      <dl className="stats">
        <Stat label="Win rate" value={percent(lifetime.winRate, 1)} note="lifetime" />
        <Stat
          label="Best win streak"
          value={number(lifetime.bestStreak)}
          note={lifetime.currentStreak > 0 ? `${number(lifetime.currentStreak)} right now` : 'lifetime'}
        />
        {recorded.fastestWin && (
          <Stat
            label="Fastest victory"
            value={duration(recorded.fastestWin.durationMs)}
            note={`${recorded.fastestWin.nightlord}, last ${number(recorded.runs)}`}
          />
        )}
        {recorded.toughest && (
          <Stat
            label="Toughest Nightlord"
            value={recorded.toughest.expedition}
            note={`${number(recorded.toughest.wins)} of ${number(recorded.toughest.runs)} won, last ${number(recorded.runs)}`}
          />
        )}
      </dl>

      <Nightlords lifetime={lifetime.nightlords} recorded={recorded} />
      <Nightfarers heroes={lifetime.heroes} />

      {recorded.runs > 0 && (
        <>
          <div className="columns">
            <Endings recorded={recorded} />
            <Companions recorded={recorded} />
            <Weapons recorded={recorded} />
          </div>
          <History runs={runs} />
        </>
      )}
    </div>
  );
}

function Stat({ label, value, note }) {
  return (
    <div className="stat">
      <dt>{label}</dt>
      <dd>
        <span className="stat-value">{value}</span>
        <span className="stat-note">{note}</span>
      </dd>
    </div>
  );
}
