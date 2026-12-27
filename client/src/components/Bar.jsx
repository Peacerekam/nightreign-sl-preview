/** A plain magnitude bar. The number it stands for is always printed next to it. */
export default function Bar({ share }) {
  return (
    <span className="bar" aria-hidden="true">
      <span style={{ width: `${share * 100}%` }} />
    </span>
  );
}
