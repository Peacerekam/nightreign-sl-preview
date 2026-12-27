import { useState } from 'react';
import { date, number, signed } from '../format.js';
import { useWidth } from '../useWidth.js';
import { NightlordIcon } from './GameIcon.jsx';

const DEPTH_FLOORS = [0, 1000, 2000, 4000, 6000];
const HEIGHT = 240;
const LABEL_SPACING = 92;
/** Below this width the Depth labels move inside the plot and the readout moves under it. */
const NARROW = 480;

/** Rating over consecutive runs. Runs are evenly spaced: breaks between sessions would swamp a time axis. */
export default function RatingChart({ series, onOpenRun }) {
  const [frame, width] = useWidth();
  const [active, setActive] = useState(null);
  const isNarrow = width < NARROW;
  const margin = { top: 18, right: 14, bottom: 26, left: isNarrow ? 8 : 100 };

  const ratings = [series[0].ratingBefore, ...series.map((point) => point.ratingAfter)];
  const lowest = Math.min(...ratings);
  const highest = Math.max(...ratings);
  const pad = Math.max(200, (highest - lowest) * 0.08);
  const [bottom, top] = [Math.max(0, lowest - pad), highest + pad];

  const plotWidth = Math.max(0, width - margin.left - margin.right);
  const plotBottom = HEIGHT - margin.bottom;
  const x = (i) => margin.left + (i / (series.length - 1)) * plotWidth;
  const y = (rating) => plotBottom - ((rating - bottom) / (top - bottom)) * (plotBottom - margin.top);

  const floors = DEPTH_FLOORS.map((floor, i) => ({ floor, depth: i + 1 })).filter(
    ({ floor }) => floor >= bottom && floor <= top,
  );
  const last = series.length - 1;
  const point = active === null ? null : series[active];

  const pointAt = (event) => {
    const box = event.currentTarget.getBoundingClientRect();
    const share = (event.clientX - box.left - margin.left) / plotWidth;
    return Math.min(last, Math.max(0, Math.round(share * last)));
  };
  const onKeyDown = (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (step) {
      event.preventDefault();
      setActive((current) => Math.min(last, Math.max(0, (current ?? last) + step)));
    } else if (event.key === 'Enter' && point) {
      onOpenRun(point.number);
    } else if (event.key === 'Escape') {
      setActive(null);
    }
  };

  return (
    <div className={`chart${isNarrow ? ' is-narrow' : ''}`} ref={frame}>
      {width > 0 && (
        <svg
          width={width}
          height={HEIGHT}
          tabIndex={0}
          role="slider"
          aria-label="Rating after each expedition"
          aria-valuemin={1}
          aria-valuemax={series.length}
          aria-valuenow={(active ?? last) + 1}
          aria-valuetext={describe(series[active ?? last])}
          onPointerDown={(event) => setActive(pointAt(event))}
          onPointerMove={(event) => setActive(pointAt(event))}
          // A finger lifting is not leaving: keep the value readable until something else is touched.
          onPointerLeave={(event) => event.pointerType !== 'touch' && setActive(null)}
          onClick={(event) => event.nativeEvent.pointerType === 'mouse' && onOpenRun(series[pointAt(event)].number)}
          onFocus={(event) => event.currentTarget.matches(':focus-visible') && setActive(last)}
          onBlur={() => setActive(null)}
          onKeyDown={onKeyDown}
        >
          {floors.map(({ floor, depth }) => (
            <line key={depth} className="grid" x1={margin.left} x2={width - margin.right} y1={y(floor)} y2={y(floor)} />
          ))}
          {dateLabels(series, x).map(({ i, anchor }) => (
            <text key={i} className="axis" x={x(i)} y={HEIGHT - 6} textAnchor={anchor}>
              {date(series[i].startedAt)}
            </text>
          ))}
          <polyline className="line" points={series.map((run, i) => `${x(i)},${y(run.ratingAfter)}`).join(' ')} />
          {floors.map(({ floor, depth }) => (
            <text
              key={depth}
              className="axis"
              x={isNarrow ? margin.left : 0}
              y={y(floor)}
              dy={isNarrow ? '-0.4em' : '0.32em'}
            >
              Depth {depth}: {number(floor)}
            </text>
          ))}
          {point && <line className="crosshair" x1={x(active)} x2={x(active)} y1={margin.top} y2={plotBottom} />}
          <circle className="dot" cx={x(active ?? last)} cy={y((point ?? series[last]).ratingAfter)} r={5} />
        </svg>
      )}
      {point ? (
        <div className="tooltip" style={isNarrow ? undefined : besidePoint(x(active), width, active > last / 2)}>
          <strong>
            {number(point.ratingAfter)} ({signed(point.ratingAfter - point.ratingBefore)})
          </strong>
          <span className="with-icon">
            <NightlordIcon id={point.nightlord.id} everdark={point.everdark} size={28} />
            <span>
              {point.won ? 'Victory' : 'Defeat'}, {point.everdark && 'Everdark '}
              {point.nightlord.expedition}
            </span>
          </span>
          <span>{date(point.startedAt)}</span>
          {isNarrow ? (
            <button type="button" className="link" onPointerDown={() => onOpenRun(point.number)}>
              Open this expedition
            </button>
          ) : (
            <span>Click to open this expedition</span>
          )}
        </div>
      ) : (
        isNarrow && <p className="tooltip muted">Touch the line to read a run.</p>
      )}
    </div>
  );
}

const besidePoint = (at, width, onLeft) => (onLeft ? { right: width - at + 12 } : { left: at + 12 });

function describe({ startedAt, ratingAfter, ratingBefore, won, everdark, nightlord }) {
  const change = signed(ratingAfter - ratingBefore);
  const boss = `${everdark ? 'Everdark ' : ''}${nightlord.expedition}`;
  return `${date(startedAt)}: ${number(ratingAfter)}, ${change}, ${won ? 'victory' : 'defeat'} against ${boss}`;
}

/** Labels the first and last run, then the first run of each day in between wherever there is room. */
function dateLabels(series, x) {
  const last = series.length - 1;
  const labels = [{ i: 0, anchor: 'start' }];
  let free = x(0) + LABEL_SPACING * 1.5;
  for (let i = 1; i < last; i += 1) {
    const isNewDay = date(series[i].startedAt) !== date(series[i - 1].startedAt);
    if (isNewDay && x(i) >= free && x(i) <= x(last) - LABEL_SPACING * 1.5) {
      labels.push({ i, anchor: 'middle' });
      free = x(i) + LABEL_SPACING;
    }
  }
  if (x(last) - x(0) >= LABEL_SPACING * 2) labels.push({ i: last, anchor: 'end' });
  return labels;
}
