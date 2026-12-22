import {useBackdrop} from '../backdrop';
import {sharpCover} from '../sizes';
import type {Owned} from '../types';
import {useInSteps} from '../useInSteps';
import {ArtistLink} from './ArtistPanel';
import {Cover} from './Cover';
import {MarkedCover} from './Marks';
import {SectionTop} from './SectionTop';
import type {WithRecords} from './RecordsView';

/** The records owned, from Discogs, as a grid of covers under their headings. */
export function OwnedWall({
  records,
  sections,
  collection,
  owner,
  large,
  selectedId,
  byKey,
  onOpen,
  onArtist,
  onSuggest,
}: WithRecords & {records: Owned[]; sections: string[]}) {
  const {mediumsOf, ownedOn} = collection;
  const drawn = useInSteps(records);
  useBackdrop(records[0]?.cover);
  return (
    <ul className="pick-grid owned-grid">
      {drawn.map(({key, artist, title, year, cover}, index) => {
        const album = byKey.get(key);
        const small = album?.spotify?.coverSmall ?? cover;
        const action = album ? `Open ${title}` : `${title} is not on the timeline: ${owner ? 'add' : 'suggest'} it`;
        const starts = sections[index] !== sections[index - 1];
        return (
          <li key={key} data-jump={starts ? sections[index] : undefined}>
            <SectionTop sections={sections} index={index} />
            <button
              type="button"
              className={`pick wish-cover${album && album.id === selectedId ? ' is-selected' : ''}`}
              title={action}
              aria-label={`${action}. By ${artist}, on ${ownedOn(artist, title)}`}
              onClick={() => (album ? onOpen(album.id) : onSuggest(`${artist} ${title}`))}
            >
              <MarkedCover owned={mediumsOf(artist, title)}>
                <Cover src={large ? sharpCover(small, album) : small} title={title} />
              </MarkedCover>
              <span className={`genre-album-title${album ? '' : ' is-elsewhere'}`}>{title}</span>
            </button>
            <span className="genre-album-meta">
              <ArtistLink artist={artist} title={title} onArtist={onArtist} />
              {year && ` · ${year}`}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
