import {countryName, flag} from '../countries';
import {albumGenres, genreLabel} from '../genres';
import type {AlbumLikes} from '../likes';
import {mediumNames, type Collection} from '../owned';
import {releasesOf} from '../releases';
import {SCENES} from '../scenes';
import type {Format} from '../shops';
import type {Album, Medium} from '../types';
import {albumWish, wishKey} from '../wishes';
import type {Wishlist} from '../wishlist';
import {ArtistLink, type OpenArtist} from './ArtistPanel';
import {CommunityRating} from './CommunityRating';
import {ExploreSection} from './ExploreSection';
import {FormatSwitch} from './FormatSwitch';
import {Marks} from './Marks';
import {RecordStars} from './RecordStars';
import {ShopLinks} from './ShopLinks';
import {WishButtons} from './WishButtons';

interface AlbumPanelProps {
  album: Album;
  likes: AlbumLikes | undefined;
  /** True when the timeline shows only this album's scene (or country). */
  sceneActive: boolean;
  countryActive: boolean;
  onFilterScene: () => void;
  onFilterCountry: () => void;
  /** For the Explore section: every album, who is looking, and the light-up state. */
  allAlbums: Album[];
  owner: boolean;
  lit: boolean;
  wishlist: Wishlist;
  /** The format to look for when buying it used. */
  format: Format;
  onFormat: (format: Format) => void;
  /** What it is owned on, if it is. */
  owned: Medium[];
  /** The owner's Discogs collection, for the stars and the page of the copy owned. */
  collection: Collection;
  onGenre: (genre: string) => void;
  onArtist: OpenArtist;
  onJump: (id: string) => void;
  onSuggest: (query: string) => void;
  onLight: (ids: ReadonlySet<string> | null) => void;
}

/**
 * Phones and tablets open open.spotify.com links in the Spotify app by themselves. Computers open them in the
 * web player, so there the main link uses the spotify: address, which the desktop app answers.
 */
const TOUCH_DEVICE = window.matchMedia('(pointer: coarse)').matches;

function formatDate(date: string) {
  if (date.length !== 10) return date;
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

export function AlbumPanel({
  album,
  likes,
  sceneActive,
  countryActive,
  onFilterScene,
  onFilterCountry,
  allAlbums,
  owner,
  lit,
  wishlist,
  format,
  onFormat,
  owned,
  collection,
  onGenre,
  onArtist,
  onJump,
  onSuggest,
  onLight,
}: AlbumPanelProps) {
  const scene = SCENES[album.scene];
  const genres = albumGenres(album);

  return (
    <>
      <div className="panel-cover">
        {album.spotify?.cover ? (
          <img src={album.spotify.cover} alt={`Cover of ${album.title}`} />
        ) : (
          <span className="sleeve-blank">{album.title}</span>
        )}
      </div>

      <div className="panel-meta">
        <span>{formatDate(album.date)}</span>
        {album.country && (
          <button
            type="button"
            className="country-tag"
            aria-pressed={countryActive}
            title={countryActive ? 'Show every country' : `Show only ${countryName(album.country)}`}
            onClick={onFilterCountry}
          >
            {flag(album.country)} {countryName(album.country)}
          </button>
        )}
        <button
          type="button"
          className="scene-tag"
          aria-pressed={sceneActive}
          title={sceneActive ? 'Show every scene' : `Show only ${scene.label}`}
          onClick={onFilterScene}
        >
          {scene.label}
        </button>
      </div>
      <h2 id="panel-title">{album.title}</h2>
      <p className="panel-artist">
        <ArtistLink artist={album.artist} title={album.title} onArtist={onArtist} />
      </p>
      <div className="panel-keep">
        <WishButtons wishlist={wishlist} wish={albumWish(album)} />
        {owned.length > 0 && (
          <p className="owned-note">
            <Marks owned={owned} /> You own it on {mediumNames(owned)}
          </p>
        )}
        <RecordStars
          key={album.id}
          artist={album.artist}
          title={album.title}
          owner={owner}
          collection={collection}
          wishlist={wishlist}
        />
        {wishlist.error?.key === wishKey(album.artist, album.title) && (
          <p className="field-hint">{wishlist.error.text}.</p>
        )}
      </div>
      <p className="panel-release">
        <span>
          Discogs <CommunityRating artist={album.artist} title={album.title} />
        </span>
        {releasesOf(album, wishlist.wishes, collection.records ?? []).map(({label, url}) => (
          <a key={url} href={url} target="_blank" rel="noreferrer">
            {label} ↗
          </a>
        ))}
      </p>
      <p className="panel-note">{album.note}</p>
      {genres.length > 0 && (
        <div className="panel-genres" role="group" aria-label="Genres">
          {genres.map(name => (
            <button
              key={name}
              type="button"
              className="genre-tag"
              title={`Explore ${genreLabel(name)}`}
              onClick={() => onGenre(name)}
            >
              {genreLabel(name)}
            </button>
          ))}
        </div>
      )}

      {likes && (
        <div className="panel-liked">
          <h3>In your liked songs</h3>
          {likes.songs.length > 0 && (
            <ul>
              {likes.songs.map(song => (
                <li key={song}>{song}</li>
              ))}
            </ul>
          )}
          <p>
            You have liked {plural(likes.artistLikes, 'song')} by {album.artist}
            {likes.songs.length > 0 ? ' in total.' : ', none from this album yet.'}
          </p>
        </div>
      )}

      {album.spotify && (
        <>
          <iframe
            key={album.spotify.id}
            className="embed"
            title={`${album.title} on Spotify`}
            src={`https://open.spotify.com/embed/album/${album.spotify.id}?utm_source=generator&theme=0`}
            loading="lazy"
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          />
          {TOUCH_DEVICE ? (
            <p className="spotify-links">
              <a className="spotify-link" href={album.spotify.url} target="_blank" rel="noreferrer">
                Open in Spotify
              </a>
            </p>
          ) : (
            <p className="spotify-links">
              <a className="spotify-link" href={`spotify:album:${album.spotify.id}`}>
                Open in Spotify app
              </a>
              <a className="spotify-web" href={album.spotify.url} target="_blank" rel="noreferrer">
                web player
              </a>
            </p>
          )}
        </>
      )}
      <div className="panel-wish">
        <p className="explore-label">Find it used</p>
        <FormatSwitch format={format} onFormat={onFormat} />
        <ShopLinks artist={album.artist} title={album.title} format={format} />
      </div>
      <ExploreSection
        key={album.id}
        album={album}
        allAlbums={allAlbums}
        owner={owner}
        lit={lit}
        onJump={onJump}
        onSuggest={onSuggest}
        onLight={onLight}
      />
      <p className="panel-keys">
        <kbd>←</kbd> <kbd>→</kbd> previous and next album, <kbd>Esc</kbd> to close
      </p>
    </>
  );
}
