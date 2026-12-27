import { useMemo } from 'react';
import { useWidth } from '../useWidth.js';
import EventMark, { hasMark } from './EventMark.jsx';
import { gamePicture } from './GameIcon.jsx';

/** The map is 1536 m across. Its edges are empty sea, so they are cropped. */
export const VIEW = { x: 60, y: 50, size: 1320 };
const MARKER_SIZE = 46;
/** The width everything below was sized for. Smaller maps draw their marks and routes larger. */
const COMFORTABLE_WIDTH = 600;
export const boostFor = (width) => Math.min(2, Math.max(1, COMFORTABLE_WIDTH / (width || COMFORTABLE_WIDTH)));

/** `now` is in seconds; everything after it has not happened yet. */
export default function RouteMap({ run, now, selected, onSelect }) {
  const [frame, width] = useWidth();
  const boost = boostFor(width);
  const markerSize = MARKER_SIZE * Math.sqrt(boost);
  const { map, details } = run;
  const { circles, markers, routes, timeline } = details;
  const away = run.straying?.spans ?? [];
  const placed = timeline.filter((event) => event.x !== null && hasMark(event.kind) && event.at / 1000 <= now);
  // The circle that is closing or closed at this moment; the newest one wins.
  const circle = circles.findLast(({ from }) => from / 1000 <= now);

  return (
    <svg
      ref={frame}
      className="route-map"
      style={{ '--boost': boost }}
      viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.size} ${VIEW.size}`}
      role="img"
      aria-label={`Map of ${map.name} with the routes of ${run.players.map(({ name }) => name).join(', ')}`}
    >
      <image href={gamePicture(`maps/${map.id}`)} width="1536" height="1536" />
      {markers.map(({ icon, x, y }) => (
        <image
          key={`${x},${y}`}
          className="map-marker"
          href={gamePicture(`markers/${icon}`)}
          x={x - markerSize / 2}
          y={y - markerSize / 2}
          width={markerSize}
          height={markerSize}
        />
      ))}
      {circle && <circle className="night-circle" cx={circle.x} cy={circle.y} r={circle.radius} />}
      {/* The save's owner is drawn last, on top. */}
      {routes.map((route, player) => <Route key={player} route={route} player={player} now={now} />).reverse()}
      <Away route={routes[0]} spans={away} now={now} />
      {placed.map((event) => (
        <g
          key={`${event.at}-${event.text}`}
          className={`map-event${event === selected ? ' is-selected' : ''}`}
          transform={`translate(${event.x} ${event.y}) scale(${(event === selected ? 2.6 : 1.4) * boost})`}
          onClick={() => onSelect(event)}
        >
          <title>{event.text}</title>
          {/* Easier to hit than the mark itself. */}
          <circle r="14" fill="transparent" />
          <EventMark kind={event.kind} />
        </g>
      ))}
    </svg>
  );
}

/** `route` is a list of stretches, with a gap wherever the game had no position for the player. */
function Route({ route, player, now }) {
  const stretches = useMemo(() => route.map(toPoints), [route]);
  const walked = stretches.map((points) => points.filter(({ at }) => at <= now)).filter((points) => points.length > 0);
  if (walked.length === 0) return null;
  const lines = walked.map((points) => points.map(({ x, y }) => `${x},${y}`).join(' '));
  const { x, y } = walked.at(-1).at(-1);
  return (
    <g className={`route player-${player}`}>
      {lines.map((line, i) => (
        <polyline key={i} className="route-edge" points={line} />
      ))}
      {lines.map((line, i) => (
        <polyline key={i} points={line} />
      ))}
      <circle cx={x} cy={y} r="12" />
    </g>
  );
}

/** Dashes over the parts of the owner's route that were far from both allies. */
function Away({ route, spans, now }) {
  const points = useMemo(() => route.map(toPoints), [route]);
  const lines = spans.flatMap(([from, to]) =>
    points.map((stretch) => stretch.filter(({ at }) => at >= from && at <= Math.min(to, now))).filter(({ length }) => length > 1),
  );
  return lines.map((line, i) => (
    <polyline key={i} className="route-away" points={line.map(({ x, y }) => `${x},${y}`).join(' ')} />
  ));
}

/** Where someone was at a moment, or last seen before it: { x, y } or null. */
export function positionAt(route, now) {
  return route.flatMap(toPoints).findLast(({ at }) => at <= now) ?? null;
}

function toPoints(stretch) {
  const points = [];
  for (let i = 0; i < stretch.length; i += 3) points.push({ at: stretch[i], x: stretch[i + 1], y: stretch[i + 2] });
  return points;
}
