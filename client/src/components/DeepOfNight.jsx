import { number, plural } from '../format.js';
import RatingChart from './RatingChart.jsx';

export default function DeepOfNight({ standing, onOpenRun }) {
  const { rating, depth, peakRating, peakDepth, currentStreak, bestStreak, series } = standing;
  return (
    <section className="panel deep" id="deep-of-night">
      <div className="deep-standing">
        <h2>Deep of Night</h2>
        <p className="hero-number">{number(rating)}</p>
        <p>Depth {depth}</p>
        <p className="muted">
          Best: {number(peakRating)}, Depth {peakDepth}
        </p>
        <p className="muted">
          Best win streak: {number(bestStreak)}
          {currentStreak > 0 && `, ${number(currentStreak)} right now`}
        </p>
      </div>
      {series.length > 1 && (
        <figure className="deep-chart">
          <figcaption>Rating after each of the last {plural(series.length, 'Deep of Night expedition')}</figcaption>
          <RatingChart series={series} onOpenRun={onOpenRun} />
        </figure>
      )}
    </section>
  );
}
