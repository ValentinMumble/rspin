/**
 * The top of a record in a sorted grid. A section's heading sits above its first record, like a divider on a record
 * shelf: the grid goes on, so a section of one record does not take a whole row.
 */
export function SectionTop({sections, index}: {sections: string[]; index: number}) {
  const section = sections[index];
  const count = sections.filter(other => other === section).length;
  return (
    <div className={`wish-section${sections[index + 1] === section ? ' goes-on' : ''}`}>
      {sections[index - 1] !== section && (
        <h3>
          {section}
          {count > 1 && <span>{count}</span>}
        </h3>
      )}
    </div>
  );
}
