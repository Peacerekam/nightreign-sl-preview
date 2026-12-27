import { useMemo } from 'react';
import EventMark, { hasMark } from './EventMark.jsx';
import { gamePicture } from './GameIcon.jsx';

/** The map is 1536 m across. Its edges are empty sea, so they are cropped. */
const VIEW = { x: 60, y: 50, size: 1320 };
const MARKER_SIZE = 46;

/** `now` is in seconds; everything after it has not happened yet. */
export default function RouteMap({ run, now, selected, onSelect }) {
  const { map, details } = run;
  const { circles, markers, routes, timeline } = details;
  const placed = timeline.filter((event) => event.x !== null && hasMark(event.kind) && event.at / 1000 <= now);
  // The circle that is closing or closed at this moment; the newest one wins.
  const circle = circles.findLast(({ from }) => from / 1000 <= now);

  return (
    <svg
      className="route-map"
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
          x={x - MARKER_SIZE / 2}
          y={y - MARKER_SIZE / 2}
          width={MARKER_SIZE}
          height={MARKER_SIZE}
        />
      ))}
      {circle && <circle className="night-circle" cx={circle.x} cy={circle.y} r={circle.radius} />}
      {/* The save's owner is drawn last, on top. */}
      {routes.map((route, player) => <Route key={player} route={route} player={player} now={now} />).reverse()}
      {placed.map((event) => (
        <g
          key={`${event.at}-${event.text}`}
          className={`map-event${event === selected ? ' is-selected' : ''}`}
          transform={`translate(${event.x} ${event.y}) scale(${event === selected ? 2.6 : 1.4})`}
          onClick={() => onSelect(event)}
        >
          <title>{event.text}</title>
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
      <circle cx={x} cy={y} r="11" />
    </g>
  );
}

function toPoints(stretch) {
  const points = [];
  for (let i = 0; i < stretch.length; i += 3) points.push({ at: stretch[i], x: stretch[i + 1], y: stretch[i + 2] });
  return points;
}
