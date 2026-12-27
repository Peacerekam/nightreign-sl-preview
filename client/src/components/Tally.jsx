import { useRef, useState } from 'react';
import { number } from '../format.js';

/** Longer lists start with just the top few. */
const SHOWN = 5;
const LONG = 10;

/**
 * A titled list of names and counts. Long ones can be opened up, and then scroll
 * inside their card so the rest of the page stays where it is.
 * Rows: { key?, name, value, extra?, icon? }, or { heading } to start a group.
 */
export default function Tally({ title, note, rows, empty = 'Nothing recorded yet.', children }) {
  const [open, setOpen] = useState(false);
  const card = useRef(null);
  const isLong = rows.length > LONG;
  const visible = open || !isLong ? rows : rows.slice(0, SHOWN);

  const toggle = () => {
    setOpen(!open);
    if (open) card.current.scrollIntoView({ block: 'nearest' });
  };

  return (
    <section className="panel" ref={card}>
      <h3>{title}</h3>
      {note && <p className="muted">{note}</p>}
      {children}
      {rows.length === 0 ? (
        <p className="empty">{empty}</p>
      ) : (
        <ul className={`tally${open ? ' is-open' : ''}`} tabIndex={open ? 0 : undefined} aria-label={title}>
          {visible.map(({ key, heading, name, value, extra, icon }) =>
            heading ? (
              <li key={heading} className="tally-heading">
                {heading}
              </li>
            ) : (
              <li key={key ?? name}>
                {icon}
                <span className="tally-name">{name}</span>
                <span className="num">
                  {value}
                  {extra && <small>{extra}</small>}
                </span>
              </li>
            ),
          )}
        </ul>
      )}
      {isLong && (
        <button type="button" className="link" aria-expanded={open} onClick={toggle}>
          {open ? 'Show fewer' : `Show all ${number(rows.length)}`}
          <span className="for-screen-readers">: {title}</span>
        </button>
      )}
    </section>
  );
}
