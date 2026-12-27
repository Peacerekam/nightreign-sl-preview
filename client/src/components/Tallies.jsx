import { number, percent, plural } from '../format.js';

const ENDINGS = {
  day1: 'On day 1',
  night1: 'At the first night’s boss',
  day2: 'On day 2',
  night2: 'At the second night’s boss',
  nightlord: 'At the Nightlord',
};

export function Endings({ recorded }) {
  return (
    <Tally
      title="Where defeats happen"
      note={`${plural(recorded.runs - recorded.wins, 'defeat')} in the last ${number(recorded.runs)}`}
      rows={recorded.lossesBy.map(({ name, runs }) => ({ name: ENDINGS[name], value: number(runs) }))}
    />
  );
}

export function Companions({ recorded }) {
  const { companions, runs: total } = recorded;
  const regulars = companions.filter(({ runs }) => runs > 1).slice(0, 5);
  return (
    <Tally
      title="Regular companions"
      note={`${plural(companions.length, 'player')} met in the last ${number(total)}`}
      rows={regulars.map(({ name, runs, winRate }) => ({
        name,
        value: plural(runs, 'run'),
        extra: `${percent(winRate)} won`,
      }))}
    />
  );
}

export function Weapons({ recorded }) {
  return (
    <Tally
      title="Weapons at the end"
      note={`Of the last ${number(recorded.runs)}, how many ended with one`}
      rows={recorded.weaponClasses.slice(0, 5).map(({ name, runs }) => ({ name, value: number(runs) }))}
    />
  );
}

function Tally({ title, note, rows }) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      <p className="muted">{note}</p>
      <ul className="tally">
        {rows.map(({ name, value, extra }) => (
          <li key={name}>
            <span>{name}</span>
            <span className="num">
              {value}
              {extra && <small>{extra}</small>}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
