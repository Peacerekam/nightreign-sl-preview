import { useEffect, useRef, useState } from 'react';
import { duration, number, plural, signed, time } from '../format.js';
import { EventMarkIcon, LEGEND } from './EventMark.jsx';
import { HeroPortrait, NightlordIcon, TalismanIcon, WeaponIcon } from './GameIcon.jsx';
import { Rarity } from './Rarity.jsx';
import { WornRelics } from './Relics.jsx';
import RouteMap, { positionAt, VIEW } from './RouteMap.jsx';

/** Seconds of expedition shown per second of replay: a full run takes about 20 seconds. */
const REPLAY_SPEED = 120;

const GAINS = {
  victory: 'for the victory',
  aboveDepth: 'for playing above your Depth',
  belowDepth: 'for playing below your Depth',
  concealedNightlord: 'for a concealed Nightlord',
  concealedMap: 'for a concealed map',
};

export default function RunDetail({ run, onClose }) {
  const { party, players, deaths, details, deepOfNight, startedAt, finalDayMs, map } = run;
  const facts = [
    map?.name,
    startedAt && `set out at ${time(startedAt)}`,
    finalDayMs !== null && `final day won in ${duration(finalDayMs)}`,
    deepOfNight && `rating ${number(deepOfNight.ratingBefore)} to ${number(deepOfNight.ratingAfter)}`,
  ].filter(Boolean);
  return (
    <div className="run-detail">
      <div className="muted">
        <p>{facts.join(', ')}</p>
        {deepOfNight?.gains?.length > 1 && (
          <p>{deepOfNight.gains.map(({ reason, points }) => `${signed(points)} ${GAINS[reason]}`).join(', ')}</p>
        )}
      </div>

      {details ? <Replay run={run} /> : <p className="muted">The save has no route or timeline for this one.</p>}

      <h3>Party</h3>
      <dl className="party-totals">
        <Total label="Enemies felled" value={party.enemies} />
        <Total label="Great enemies" value={party.greatEnemies} />
        <Total label="Treasure" value={party.treasure} />
        <Total label="Graces" value={party.graces} />
        <Total label="Rescues" value={party.rescues} />
        {deaths !== null && <Total label="Your deaths" value={deaths} />}
      </dl>

      <ul className="party-cards">
        {players.map((player, i) => (
          <Player key={i} player={player} index={i} run={run} />
        ))}
      </ul>

      <button type="button" className="button" onClick={onClose}>
        Close this expedition
      </button>
    </div>
  );
}

function Total({ label, value }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{number(value)}</dd>
    </div>
  );
}

function Player({ player, index, run }) {
  const { name, hero, level, runes, flaskCharges, weapons, talismans, relics, rescuedYou, rescuedByYou } = player;
  return (
    <li>
      <div className="with-icon">
        <HeroPortrait id={hero.id} size={64} />
        <div>
          <span className={`player-name player-${index}`}>{name}</span>
          <small>
            {hero.name}, level {number(level)}
          </small>
          <small>
            {plural(runes, 'rune')}, {plural(flaskCharges, 'flask charge')}
          </small>
        </div>
      </div>
      <ul className="equipment">
        {weapons.map(({ name: weaponName, icon, rarity }, i) => (
          <li key={i}>
            <WeaponIcon icon={icon} rarity={rarity} />
            <span>
              {weaponName}
              <Rarity rarity={rarity} />
            </span>
          </li>
        ))}
        {talismans.map(({ name: talismanName, icon }, i) => (
          <li key={`t${i}`}>
            <TalismanIcon icon={icon} />
            <span>
              {talismanName}
              <small>Talisman</small>
            </span>
          </li>
        ))}
      </ul>
      <WornRelics relics={relics} />
      {index === 0 && run.rescues && (
        <p className="muted">
          {run.deaths === 0 ? 'Never died' : `Died ${times(run.deaths)}`}, was {neverOr(run.rescues.received, 'rescued')},
          {' '}
          {neverOr(run.rescues.given, 'rescued others')}
        </p>
      )}
      {rescuedYou !== undefined && (
        <p className="muted">
          {capital(neverOr(rescuedYou, 'rescued you'))}, you {neverOr(rescuedByYou, 'rescued them')}
        </p>
      )}
    </li>
  );
}

const times = (count) => (count === 1 ? 'once' : count === 2 ? 'twice' : `${number(count)} times`);
const neverOr = (count, what) => (count === 0 ? `never ${what}` : `${what} ${times(count)}`);
const capital = (text) => text[0].toUpperCase() + text.slice(1);

function Replay({ run }) {
  const { timeline } = run.details;
  const end = Math.round(run.durationMs / 1000);
  const [now, setNow] = useState(end);
  // Rounding must not hide what happened in the last half second.
  const moment = now >= end ? Infinity : now;
  const [playing, setPlaying] = useState(false);
  const [selected, setSelected] = useState(null);
  const large = useRef(null);
  const [isLarge, setIsLarge] = useState(false);

  useEffect(() => {
    if (!playing) return undefined;
    let frame;
    let last = performance.now();
    const step = (stamp) => {
      const passed = ((stamp - last) / 1000) * REPLAY_SPEED;
      last = stamp;
      setNow((current) => Math.min(end, current + passed));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [playing, end]);

  useEffect(() => {
    if (now >= end) setPlaying(false);
  }, [now, end]);

  const showAll = () => {
    setPlaying(false);
    setSelected(null);
    setNow(end);
  };
  const togglePlay = () => {
    if (!playing && now >= end) setNow(0);
    setSelected(null);
    setPlaying(!playing);
  };
  const select = (event) => {
    if (event === selected) return showAll();
    setPlaying(false);
    setSelected(event);
    return setNow(event.at / 1000);
  };
  const enlarge = () => {
    setIsLarge(true);
    large.current.showModal();
  };

  const isWhole = now >= end && !selected;
  const reached = timeline.findLastIndex((event) => event.at / 1000 <= moment);
  const current = selected ?? (isWhole ? null : timeline[reached]);
  const map = <RouteMap run={run} now={moment} selected={selected} onSelect={select} />;
  const nowShowing = (hint) => (
    <p className="now-showing" aria-live={playing ? 'off' : 'polite'}>
      {current ? (
        <span>
          <span className="num muted">{duration(current.at)}</span> {current.text}
        </span>
      ) : (
        <span className="muted">{isWhole ? hint : 'The start of the expedition.'}</span>
      )}
      {!isWhole && (
        <button type="button" className="link" onClick={showAll}>
          Show it all
        </button>
      )}
    </p>
  );
  const scrubber = (
    <div className="scrubber">
      <button type="button" className="button" onClick={togglePlay}>
        {playing ? 'Pause' : now >= end ? 'Replay' : 'Play on'}
      </button>
      <input
        type="range"
        min="0"
        max={end}
        step="1"
        value={Math.round(now)}
        aria-label="Moment in the expedition"
        aria-valuetext={duration(now * 1000)}
        onChange={(event) => {
          setPlaying(false);
          setSelected(null);
          setNow(Number(event.target.value));
        }}
      />
      <span className="num">{duration(now * 1000)}</span>
    </div>
  );

  return (
    <div className="replay">
      <div className="replay-map">
        <div className="map-frame">
          {map}
          <button type="button" className="button" onClick={enlarge}>
            Enlarge
          </button>
          {nowShowing('Choose a mark, or a line of the timeline, to see that moment.')}
        </div>
        {scrubber}
        <Legend run={run} />
      </div>
      <Timeline timeline={timeline} reached={reached} selected={selected} onSelect={select} run={run} />

      <dialog className="large-map" ref={large} aria-label="Large map" onClose={() => setIsLarge(false)}>
        {isLarge && (
          <>
            <MapPan focus={selected?.x ? selected : positionAt(run.details.routes[0], moment)}>{map}</MapPan>
            <div className="large-map-controls">
              {scrubber}
              {nowShowing('Choose a mark to see that moment.')}
              <PlayerNames players={run.players} />
              <button type="button" className="button" onClick={() => large.current.close()}>
                Close map
              </button>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}

/** Scrolls a map larger than the screen, so that the spot to look at stays in view. */
function MapPan({ focus, children }) {
  const pan = useRef(null);
  const { x, y } = focus ?? { x: VIEW.x + VIEW.size / 2, y: VIEW.y + VIEW.size / 2 };

  useEffect(() => {
    const box = pan.current;
    const map = box.firstElementChild;
    const [from, to] = [box.getBoundingClientRect(), map.getBoundingClientRect()];
    const scale = to.width / VIEW.size;
    // The spot's place within everything that can be scrolled.
    const left = to.left - from.left + box.scrollLeft + (x - VIEW.x) * scale;
    const top = to.top - from.top + box.scrollTop + (y - VIEW.y) * scale;
    const margin = 60;
    const isVisible =
      left > box.scrollLeft + margin &&
      left < box.scrollLeft + box.clientWidth - margin &&
      top > box.scrollTop + margin &&
      top < box.scrollTop + box.clientHeight - margin;
    if (!isVisible) box.scrollTo({ left: left - box.clientWidth / 2, top: top - box.clientHeight / 2 });
  }, [x, y]);

  return (
    <div className="map-pan" ref={pan}>
      {children}
    </div>
  );
}

const PlayerNames = ({ players }) => (
  <ul className="legend">
    {players.map(({ name }, i) => (
      <li key={i} className={`player-name player-${i}`}>
        {name}
      </li>
    ))}
  </ul>
);

function Legend({ run: { players, straying } }) {
  return (
    <ul className="legend">
      {players.map(({ name }, i) => (
        <li key={i} className={`player-name player-${i}`}>
          {name}
        </li>
      ))}
      {LEGEND.map(([kind, label]) => (
        <li key={kind}>
          <EventMarkIcon kind={kind} />
          {label}
        </li>
      ))}
      {straying?.spans.length > 0 && (
        <li>
          <svg width="24" height="10" aria-hidden="true">
            <path className="legend-away" d="M1 5H23" />
          </svg>
          You, far from both allies
        </li>
      )}
      <li>Other symbols are the game’s own map markers</li>
    </ul>
  );
}

function Timeline({ timeline, reached, selected, onSelect, run }) {
  const list = useRef(null);
  const focus = selected ? timeline.indexOf(selected) : reached;
  const isWhole = !selected && reached === timeline.length - 1;
  // The whole list is one stop for the Tab key. The arrow keys move inside it.
  const lines = timeline.flatMap((event, i) => (event.kind === 'phase' ? [] : i));
  const tabStop = selected ? focus : lines[0];

  const onKeyDown = (event) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const line = event.target.closest('li');
    const next = lines[lines.indexOf([...list.current.children].indexOf(line)) + step];
    if (next === undefined) return;
    onSelect(timeline[next]);
    const row = list.current.children[next];
    row.firstChild.focus({ preventScroll: true });
    row.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  };

  // Keep the current moment in view. Only this list scrolls, never the page.
  useEffect(() => {
    const box = list.current;
    const line = box.children[focus];
    if (isWhole) return;
    if (!line) {
      box.scrollTop = 0;
      return;
    }
    const above = line.offsetTop < box.scrollTop;
    const below = line.offsetTop + line.offsetHeight > box.scrollTop + box.clientHeight;
    if (above || below) box.scrollTop = line.offsetTop - box.clientHeight / 2;
  }, [focus, isWhole]);

  return (
    <ol className="timeline" ref={list} aria-label="What happened" onKeyDown={onKeyDown}>
      {timeline.map((event, i) =>
        event.kind === 'phase' ? (
          <li key={i} className="timeline-phase">
            {event.text}
          </li>
        ) : (
          <li key={i} className={i > reached ? 'is-ahead' : ''}>
            <button
              type="button"
              aria-pressed={event === selected}
              tabIndex={i === tabStop ? 0 : -1}
              onClick={() => onSelect(event)}
            >
              <span className="num">{duration(event.at)}</span>
              <TimelineIcon event={event} run={run} />
              <span>
                {event.text}
                <Rarity rarity={event.rarity} />
              </span>
            </button>
          </li>
        ),
      )}
    </ol>
  );
}

function TimelineIcon({ event, run }) {
  const isNightlord = event.nightBoss && event.phase === 'final';
  return (
    <span className="timeline-icon">
      <EventMarkIcon kind={event.kind} />
      {event.weaponIcon && <WeaponIcon icon={event.weaponIcon} rarity={event.rarity} size={28} />}
      {isNightlord && <NightlordIcon id={run.nightlord.id} everdark={run.everdark} size={28} />}
    </span>
  );
}
