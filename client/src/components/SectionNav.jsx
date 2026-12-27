import { useEffect, useRef, useState } from 'react';

/** How far below the bar a section may start and still count as the one being read. */
const READING_LINE = 100;

/** Jumps to the parts of a long page, and shows which one is on screen. Stays at the top while scrolling. */
export default function SectionNav({ sections }) {
  const bar = useRef(null);
  const list = useRef(null);
  const ids = sections.map(([id]) => id).join(' ');
  const current = useCurrentSection(ids, bar);

  // On a phone the bar is wider than the screen, so bring the marked link along. Only the bar scrolls.
  useEffect(() => {
    const link = list.current.querySelector('[aria-current]');
    if (!link) return;
    const [box, target] = [list.current.getBoundingClientRect(), link.getBoundingClientRect()];
    list.current.scrollBy({ left: target.left - box.left - (box.width - target.width) / 2 });
  }, [current]);

  return (
    <nav className="section-nav" aria-label="Sections" ref={bar}>
      <ul ref={list}>
        {sections.map(([id, label]) => (
          <li key={id}>
            <a href={`#${id}`} aria-current={id === current ? 'location' : undefined}>
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** The last section to have reached the bar, or null above the first one. */
function useCurrentSection(ids, bar) {
  const [current, setCurrent] = useState(null);
  useEffect(() => {
    let frame = null;
    const update = () => {
      frame = null;
      const line = bar.current.offsetHeight + READING_LINE;
      const all = ids.split(' ');
      const page = document.documentElement;
      // The last section may be too short to ever reach the bar.
      const isAtEnd = window.scrollY > 0 && window.scrollY + window.innerHeight >= page.scrollHeight - 2;
      const reached = all.filter((id) => document.getElementById(id)?.getBoundingClientRect().top <= line);
      setCurrent((isAtEnd ? all.at(-1) : reached.at(-1)) ?? null);
    };
    const schedule = () => (frame ??= requestAnimationFrame(update));
    schedule();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [ids, bar]);
  return current;
}
