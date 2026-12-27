import { useEffect, useRef, useState } from 'react';
import { duration, number, plural, signed, time } from '../format.js';
import { EventMarkIcon, LEGEND } from './EventMark.jsx';
import { HeroPortrait, NightlordIcon, TalismanIcon, WeaponIcon } from './GameIcon.jsx';
import RouteMap from './RouteMap.jsx';

/** Seconds of expedition shown per second of replay: a full run takes about 20 seconds. */
const REPLAY_SPEED = 120;

const GAINS = {
  victory: 'for the victory',
  aboveDepth: 'for playing above your Depth',
  belowDepth: 'for playing below your Depth',
  concealedNightlord: 'for a concealed Nightlord',
  concealedMap: 'for a concealed map',
};

export default function RunDetail({ run }) {
  const { party, players, deaths, details, deepOfNight, startedAt, finalDayMs, map } = run;
  return (
    <div className="run-detail">
      <p className="muted">
        Expedition {number(run.number)}
        {startedAt && `, set out at ${time(startedAt)}`}
        {map && `, ${map.name}`}
        {deepOfNight && `, rating ${number(deepOfNight.ratingBefore)} to ${number(deepOfNight.ratingAfter)}`}
        {finalDayMs !== null && `, final day won in ${duration(finalDayMs)}`}
      </p>
      {deepOfNight?.gains?.length > 1 && (
        <p className="muted">
          Rating: {deepOfNight.gains.map(({ reason, points }) => `${signed(points)} ${GAINS[reason]}`).join(', ')}
        </p>
      )}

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

      {details ? <Replay run={run} /> : <p className="muted">The save has no route or timeline for this one.</p>}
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
  const { name, hero, level, runes, flaskCharges, weapons, talismans, rescuedYou, rescuedByYou } = player;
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
        {weapons.map(({ name: weaponName, icon }, i) => (
          <li key={i} title={weaponName}>
            <WeaponIcon icon={icon} />
            <span>{weaponName}</span>
          </li>
        ))}
        {talismans.map(({ name: talismanName, icon }, i) => (
          <li key={`t${i}`} title={talismanName}>
            <TalismanIcon icon={icon} />
            <span>{talismanName}</span>
          </li>
        ))}
      </ul>
      {index === 0 && run.rescues && (
        <p className="muted">
          {run.deaths === 0 ? 'Never died' : `Died ${times(run.deaths)}`}, was rescued {times(run.rescues.received)},
          rescued others {times(run.rescues.given)}
        </p>
      )}
      {rescuedYou !== undefined && (
        <p className="muted">
          Rescued you {times(rescuedYou)}, you rescued them {times(rescuedByYou)}
        </p>
      )}
    </li>
  );
}

const times = (count) => (count === 1 ? 'once' : count === 2 ? 'twice' : `${number(count)} times`);

function Replay({ run }) {
  const { timeline } = run.details;
  const end = Math.ceil(run.durationMs / 1000);
  const [now, setNow] = useState(end);
  const [playing, setPlaying] = useState(false);
  const [selected, setSelected] = useState(null);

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

  const togglePlay = () => {
    if (!playing && now >= end) setNow(0);
    setSelected(null);
    setPlaying(!playing);
  };
  const select = (event) => {
    setPlaying(false);
    setSelected(event);
    setNow(event.at / 1000);
  };

  return (
    <div className="replay">
      <div>
        <RouteMap run={run} now={now} selected={selected} onSelect={select} />
        <div className="scrubber">
          <button type="button" className="button" onClick={togglePlay}>
            {playing ? 'Pause' : 'Replay'}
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
        <ul className="legend">
          {run.players.map(({ name }, i) => (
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
        </ul>
      </div>
      <Timeline timeline={timeline} now={now} following={playing} selected={selected} onSelect={select} run={run} />
    </div>
  );
}

function Timeline({ timeline, now, following, selected, onSelect, run }) {
  const list = useRef(null);
  const reached = timeline.findLastIndex((event) => event.at / 1000 <= now);

  // Keep the latest line in view during a replay, without moving the page itself.
  useEffect(() => {
    const line = following && list.current?.children[reached];
    if (line) list.current.scrollTop = line.offsetTop - list.current.clientHeight / 2;
  }, [following, reached]);

  return (
    <ol className="timeline" ref={list} aria-label="What happened">
      {timeline.map((event, i) =>
        event.kind === 'phase' ? (
          <li key={i} className="timeline-phase">
            {event.text}
          </li>
        ) : (
          <li key={i} className={i > reached ? 'is-ahead' : ''}>
            <button type="button" aria-pressed={event === selected} onClick={() => onSelect(event)}>
              <span className="num">{duration(event.at)}</span>
              <TimelineIcon event={event} run={run} />
              <span>{event.text}</span>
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
      {event.weaponIcon && <WeaponIcon icon={event.weaponIcon} size={28} />}
      {isNightlord && <NightlordIcon id={run.nightlord.id} everdark={run.everdark} size={28} />}
    </span>
  );
}
