import { deathsIn, MAP_NAMES } from '@nightreign-hub/save-reader';
import { useEffect, useMemo, useRef, useState } from 'react';
import { countPasses, paintPasses } from '../footprints.js';
import { date, number, plural } from '../format.js';
import { useWidth } from '../useWidth.js';
import EventMark, { EventMarkIcon } from './EventMark.jsx';
import { gamePicture } from './GameIcon.jsx';
import { boostFor, VIEW } from './RouteMap.jsx';

const VIEW_BOX = `${VIEW.x} ${VIEW.y} ${VIEW.size} ${VIEW.size}`;

/** Everywhere the save's owner went and died, one picture for each version of the map. */
export default function Footprints({ runs, onOpenRun }) {
  const maps = useMemo(() => {
    const byMap = Map.groupBy(runs.filter((run) => run.map), (run) => run.map.id);
    // A game update may add maps this site has no name for yet.
    return [...new Set([...MAP_NAMES.keys(), ...byMap.keys()])]
      .map((id) => {
        const visits = byMap.get(id) ?? [];
        return { id, name: visits[0]?.map.name ?? MAP_NAMES[id], visits, deaths: visits.flatMap(findDeaths) };
      })
      .sort((a, b) => b.visits.length - a.visits.length);
  }, [runs]);
  const [chosen, setChosen] = useState(maps[0].id);
  const [withDeaths, setWithDeaths] = useState(true);
  const [frame, width] = useWidth();
  const map = maps.find(({ id }) => id === chosen);

  return (
    <section className="panel" id="footprints">
      <h2>Footprints</h2>
      <p className="muted">
        Every step you took, brighter where you passed more often. Shifting Earth changes the map, so each version has
        its own picture.
      </p>
      <div className="footprints">
        <div className="footprints-map" ref={frame}>
          <svg viewBox={VIEW_BOX} aria-hidden="true">
            <image href={gamePicture(`maps/${map.id}`)} width="1536" height="1536" />
          </svg>
          <Steps visits={map.visits} />
          <svg
            viewBox={VIEW_BOX}
            role="img"
            aria-label={`${map.name}: where you went in ${plural(map.visits.length, 'expedition')} and died ${number(map.deaths.length)} times`}
          >
            {withDeaths &&
              map.deaths.map((death, i) => (
                <g
                  key={i}
                  className="map-event"
                  transform={`translate(${death.x} ${death.y}) scale(${1.5 * boostFor(width)})`}
                  onClick={() => onOpenRun(death.run)}
                >
                  <title>{death.label}</title>
                  <circle r="12" fill="transparent" />
                  <EventMark kind={death.kind} />
                </g>
              ))}
          </svg>
        </div>
        <div>
          <ul className="map-choice" aria-label="Map">
            {maps.map(({ id, name, visits, deaths }) => (
              <li key={id}>
                <button type="button" aria-pressed={id === chosen} disabled={visits.length === 0} onClick={() => setChosen(id)}>
                  <span>{name}</span>
                  <small>
                    {visits.length === 0
                      ? 'Not visited yet'
                      : `${plural(visits.length, 'expedition')}, ${plural(deaths.length, 'death')} marked`}
                  </small>
                </button>
              </li>
            ))}
          </ul>
          <label className="check">
            <input type="checkbox" checked={withDeaths} onChange={(event) => setWithDeaths(event.target.checked)} />
            Mark where you died
          </label>
          <ul className="legend">
            <li>
              <EventMarkIcon kind="died" />
              Killed by an enemy
            </li>
            <li>
              <EventMarkIcon kind="scenery" />
              Killed by the environment
            </li>
          </ul>
          <p className="muted">Click a mark to open that expedition. Deaths at the Nightlord have no place on the map.</p>
        </div>
      </div>
    </section>
  );
}

function Steps({ visits }) {
  const canvas = useRef(null);
  useEffect(() => {
    const style = getComputedStyle(canvas.current);
    const colour = (name) => style.getPropertyValue(name).match(/[\da-f]{2}/gi).map((part) => parseInt(part, 16));
    const passes = countPasses(visits.map((run) => run.details.routes[0]), VIEW);
    paintPasses(canvas.current, passes, colour('--gold'), colour('--steps'));
  }, [visits]);
  return <canvas ref={canvas} aria-hidden="true" />;
}

const findDeaths = ({ number: run, startedAt, details }) =>
  deathsIn(details.timeline)
    .filter(({ x }) => x !== null)
    .map(({ x, y, text, cause }) => ({
      run,
      x,
      y,
      kind: cause === 'The environment' ? 'scenery' : 'died',
      label: `${text}${startedAt ? `, ${date(startedAt)}` : ''}`,
    }));
