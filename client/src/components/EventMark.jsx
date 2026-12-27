/** The same small symbols mark an event on the map and in the timeline. Drawn around 0,0, about 20 wide. */
const SHAPES = {
  felled: <circle r="7" className="mark-felled" />,
  died: <path d="M-7-7 7 7M7-7-7 7" className="mark-died" />,
  defeated: <path d="M-7-7 7 7M7-7-7 7" className="mark-died" />,
  rescued: <path d="M0-8V8M-8 0H8" className="mark-rescue" />,
  rescuedBy: <path d="M0-8V8M-8 0H8" className="mark-rescue" />,
  upgrade: <path d="M0-8 8 6H-8Z" className="mark-gain" />,
  scenery: <path d="M-7 5 0-8 7 5Z" className="mark-scenery" />,
  item: <path d="M0-8 8 0 0 8-8 0Z" className="mark-gain" />,
  circle: <circle r="7" className="mark-circle" />,
};

export const LEGEND = [
  ['felled', 'Enemy felled'],
  ['rescued', 'Rescue'],
  ['died', 'Death or defeat'],
  ['item', 'Armament'],
  ['upgrade', 'Upgrade'],
  ['circle', 'Night’s circle'],
];

export const hasMark = (kind) => kind in SHAPES;

export default function EventMark({ kind }) {
  return SHAPES[kind] ?? <circle r="3" className="mark-other" />;
}

export function EventMarkIcon({ kind }) {
  return (
    <svg className="mark-icon" viewBox="-11 -11 22 22" width="18" height="18" aria-hidden="true">
      <EventMark kind={kind} />
    </svg>
  );
}
