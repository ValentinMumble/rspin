import {loginAvailable, startLogin} from '../spotify';
import type {Album} from '../types';

interface IntroProps {
  first: number;
  last: number;
  /** How many albums there are, and the last one. */
  count: number;
  latest: Album | undefined;
  /** How many are by artists from the liked songs. Null with no Spotify account. */
  liked: number | null;
  onStart: () => void;
}

/** Before the first album. */
export function Intro({first, last, count, latest, liked, onStart}: IntroProps) {
  return (
    <>
      <p className="kicker">
        {first} to {last}
      </p>
      <h1>Seventy years of rock records</h1>
      <p>
        {latest ? (
          <>
            <strong>{count} albums</strong>, from Elvis Presley's first LP to {latest.artist}'s <em>{latest.title}</em>.
          </>
        ) : (
          'Rock albums from Elvis Presley to today.'
        )}{' '}
        Click a record to read about it and play it.
      </p>
      {liked !== null ? (
        <p>
          <span className="heart-inline">♥</span> marks the <strong>{liked} albums</strong> by artists from your Spotify
          liked songs. A number on the heart counts your liked songs on that record.
        </p>
      ) : (
        loginAvailable && (
          <p>
            <button type="button" className="link" onClick={() => void startLogin()}>
              Connect Spotify
            </button>{' '}
            to see which of these records you like. Your liked songs stay in this browser.
          </p>
        )
      )}
      <p className="hint">
        <span className="hint-keys">
          Scroll or drag to travel in time. <kbd>←</kbd> <kbd>→</kbd> step, <kbd>/</kbd> search.
        </span>
        <span className="hint-touch">Swipe sideways to travel in time.</span>
      </p>
      <button type="button" className="go" onClick={onStart}>
        Start in {first} <span aria-hidden="true">→</span>
      </button>
    </>
  );
}

/** After the last one. */
export function Outro({owner, onSuggest}: {owner: boolean; onSuggest: () => void}) {
  return (
    <>
      <p className="kicker">Today</p>
      <h2>To be continued.</h2>
      <p>
        {owner
          ? 'Missing a record that belongs here? Add it, it goes straight onto the timeline.'
          : 'Missing a record that belongs here? Suggest it, and it joins the timeline once reviewed.'}
      </p>
      <button type="button" className="go" onClick={onSuggest}>
        {owner ? 'Add an album' : 'Suggest an album'}
      </button>
    </>
  );
}

interface NoAlbumProps {
  loadState: 'loading' | 'ready' | 'error';
  onRetry: () => void;
  filtered: boolean;
  onClear: () => void;
}

/** Instead of the albums, when there is none to show. */
export function NoAlbum({loadState, onRetry, filtered, onClear}: NoAlbumProps) {
  if (loadState === 'loading') return <p>Loading the albums…</p>;
  if (loadState === 'error') {
    return (
      <>
        <p>The albums could not be loaded.</p>
        <button type="button" className="go" onClick={onRetry}>
          Try again
        </button>
      </>
    );
  }
  return (
    <>
      <p>No album matches these filters.</p>
      {filtered && (
        <button type="button" className="go" onClick={onClear}>
          Clear filters
        </button>
      )}
    </>
  );
}
