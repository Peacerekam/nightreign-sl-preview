/** Jumps to the parts of a long page. Stays at the top while scrolling. */
export default function SectionNav({ sections }) {
  return (
    <nav className="section-nav" aria-label="Sections">
      <ul>
        {sections.map(([id, label]) => (
          <li key={id}>
            <a href={`#${id}`}>{label}</a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
