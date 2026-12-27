import { useState } from 'react';
import { number } from '../format.js';

/** Longer lists start with just the top few. */
const SHOWN = 5;
const LONG = 8;

/**
 * A titled list of names and counts that can be opened up to show everything.
 * Rows: { key?, name, value, extra?, icon? }.
 */
export default function Tally({ title, note, rows, children }) {
  const [open, setOpen] = useState(false);
  const isLong = rows.length > LONG;
  const visible = open || !isLong ? rows : rows.slice(0, SHOWN);
  return (
    <section className="panel">
      <h2>{title}</h2>
      {note && <p className="muted">{note}</p>}
      {children}
      {rows.length === 0 ? (
        <p className="empty">Nothing recorded.</p>
      ) : (
        <ul className="tally">
          {visible.map(({ key, name, value, extra, icon }) => (
            <li key={key ?? name}>
              {icon}
              <span className="tally-name">{name}</span>
              <span className="num">
                {value}
                {extra && <small>{extra}</small>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {isLong && (
        <button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Show fewer' : `Show all ${number(rows.length)}`}
        </button>
      )}
    </section>
  );
}
