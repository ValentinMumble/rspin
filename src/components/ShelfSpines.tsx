import type {CSSProperties} from 'react';
import {useBackdrop} from '../backdrop';
import type {Owned} from '../types';
import {useInSteps} from '../useInSteps';
import type {WithRecords} from './RecordsView';

/** The shelf as it stands: one spine per record, a card at each new letter, decade or month. */
export function ShelfSpines({
  records,
  sections,
  byKey,
  owner,
  onOpen,
  onSuggest,
}: WithRecords & {records: Owned[]; sections: string[]}) {
  const drawn = useInSteps(records);
  useBackdrop(records[0]?.cover);
  return (
    <ul className="spines" aria-label="Your shelf">
      {drawn.map((record, index) => {
        const album = byKey.get(record.key);
        const cover = album?.spotify?.coverSmall ?? record.cover;
        const section = sections[index];
        const starts = section !== sections[index - 1];
        const action = album
          ? `Open ${record.title}`
          : `${record.title} is not on the timeline: ${owner ? 'add' : 'suggest'} it`;
        return [
          starts && (
            <li key={`jump ${section}`} className="spine-divider" data-jump={section} aria-hidden="true">
              {section}
            </li>
          ),
          <li key={record.key}>
            <button
              type="button"
              className="spine"
              style={(cover ? {'--cover': `url("${cover}")`} : {}) as CSSProperties}
              title={`${record.title}, ${record.artist}${record.year ? `, ${record.year}` : ''}`}
              aria-label={`${action}, by ${record.artist}`}
              onClick={() => (album ? onOpen(album.id) : onSuggest(`${record.artist} ${record.title}`))}
            >
              <span className="spine-title">{record.title}</span>
            </button>
          </li>,
        ];
      })}
    </ul>
  );
}
