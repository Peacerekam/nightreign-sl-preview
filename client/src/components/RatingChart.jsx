import { useEffect, useRef, useState } from 'react';
import { date, number, signed } from '../format.js';
import { NightlordIcon } from './GameIcon.jsx';

const DEPTH_FLOORS = [0, 1000, 2000, 4000, 6000];
const HEIGHT = 240;
const MARGIN = { top: 18, right: 14, bottom: 26, left: 100 };
const LABEL_SPACING = 92;

/** Rating over consecutive runs. Runs are evenly spaced: breaks between sessions would swamp a time axis. */
export default function RatingChart({ series }) {
  const [frame, width] = useWidth();
  const [active, setActive] = useState(null);

  const ratings = [series[0].ratingBefore, ...series.map((point) => point.ratingAfter)];
  const lowest = Math.min(...ratings);
  const highest = Math.max(...ratings);
  const pad = Math.max(200, (highest - lowest) * 0.08);
  const [bottom, top] = [Math.max(0, lowest - pad), highest + pad];

  const plotWidth = Math.max(0, width - MARGIN.left - MARGIN.right);
  const plotBottom = HEIGHT - MARGIN.bottom;
  const x = (i) => MARGIN.left + (i / (series.length - 1)) * plotWidth;
  const y = (rating) => plotBottom - ((rating - bottom) / (top - bottom)) * (plotBottom - MARGIN.top);

  const floors = DEPTH_FLOORS.map((floor, i) => ({ floor, depth: i + 1 })).filter(
    ({ floor }) => floor >= bottom && floor <= top,
  );
  const last = series.length - 1;
  const point = active === null ? null : series[active];

  const pointAt = (event) => {
    const box = event.currentTarget.getBoundingClientRect();
    const share = (event.clientX - box.left - MARGIN.left) / plotWidth;
    return Math.min(last, Math.max(0, Math.round(share * last)));
  };
  const onKeyDown = (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    setActive((current) => Math.min(last, Math.max(0, (current ?? last) + step)));
  };

  return (
    <div className="chart" ref={frame}>
      {width > 0 && (
        <svg
          width={width}
          height={HEIGHT}
          tabIndex={0}
          role="img"
          aria-label={`Rating went from ${number(ratings[0])} to ${number(series[last].ratingAfter)}. Use the left and right arrow keys to read each run.`}
          onPointerMove={(event) => setActive(pointAt(event))}
          onPointerLeave={() => setActive(null)}
          onFocus={(event) => event.currentTarget.matches(':focus-visible') && setActive(last)}
          onBlur={() => setActive(null)}
          onKeyDown={onKeyDown}
        >
          {floors.map(({ floor, depth }) => (
            <g key={depth}>
              <line className="grid" x1={MARGIN.left} x2={width - MARGIN.right} y1={y(floor)} y2={y(floor)} />
              <text className="axis" x={0} y={y(floor)} dy="0.32em">
                Depth {depth}: {number(floor)}
              </text>
            </g>
          ))}
          {dateLabels(series, x).map(({ i, anchor }) => (
            <text key={i} className="axis" x={x(i)} y={HEIGHT - 6} textAnchor={anchor}>
              {date(series[i].startedAt)}
            </text>
          ))}
          <polyline className="line" points={series.map((run, i) => `${x(i)},${y(run.ratingAfter)}`).join(' ')} />
          {point && <line className="crosshair" x1={x(active)} x2={x(active)} y1={MARGIN.top} y2={plotBottom} />}
          <circle className="dot" cx={x(active ?? last)} cy={y((point ?? series[last]).ratingAfter)} r={5} />
        </svg>
      )}
      {point && (
        <div
          className="tooltip"
          role="status"
          style={active > last / 2 ? { right: width - x(active) + 12 } : { left: x(active) + 12 }}
        >
          <strong>
            {number(point.ratingAfter)} ({signed(point.ratingAfter - point.ratingBefore)})
          </strong>
          <span className="with-icon">
            <NightlordIcon id={point.nightlord.id} everdark={point.everdark} size={28} />
            {point.won ? 'Victory' : 'Defeat'}, {point.everdark && 'Everdark '}
            {point.nightlord.expedition}
          </span>
          <span>{date(point.startedAt)}</span>
        </div>
      )}
    </div>
  );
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

function useWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}
