import {loginAvailable, startLogin} from '../spotify';
import type {Account} from '../useAccount';
import type {Filtering} from '../useFilters';
import {VIEWS, type View} from '../views';
import {ThemePicker} from './ThemePicker';

const DECADES = [1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020];

interface TopBarProps {
  view: View;
  /** Gets the place, in the bar, of a view's own menu on phones. */
  onMenuPlace: (place: HTMLElement | null) => void;
  onView: (view: View) => void;
  onHome: () => void;
  /** The year in the middle of the timeline. */
  year: number;
  onYear: (year: number) => void;
  query: string;
  onQuery: (query: string) => void;
  /** Enter in the search box opens the next match (Shift+Enter the previous one). */
  onStepMatch: (direction: 1 | -1) => void;
  filters: Filtering;
  filtersOpen: boolean;
  onFiltersOpen: (open: boolean) => void;
  account: Account;
  /** The liked songs are there. */
  liked: boolean;
  onSuggest: () => void;
  onReview: () => void;
}

export function TopBar({
  view,
  onMenuPlace,
  onView,
  onHome,
  year,
  onYear,
  query,
  onQuery,
  onStepMatch,
  filters,
  filtersOpen,
  onFiltersOpen,
  account,
  liked,
  onSuggest,
  onReview,
}: TopBarProps) {
  const {owner, pendingCount, syncing} = account;
  /** Adding to the timeline and showing only one's artists change nothing on Records. */
  const onRecords = view === 'wishlist';
  const currentDecade = year - (year % 10);
  const disconnect = () => {
    if (!window.confirm('Disconnect Spotify from Rspin?')) return;
    account.disconnect();
    filters.setMineOnly(false);
  };

  return (
    <header className="topbar">
      <button type="button" className="brand" onClick={onHome}>
        <span className="brand-disc" aria-hidden="true" />
        Rspin
      </button>
      <div ref={onMenuPlace} className="menu-place" />
      <div className="view-switch" role="group" aria-label="View">
        {VIEWS.map(({key, label, sign}) => (
          <button
            key={key}
            type="button"
            aria-pressed={view === key}
            aria-label={label}
            title={label}
            onClick={() => onView(key)}
          >
            <span aria-hidden="true">{sign}</span>
            <span className="wide-label"> {label}</span>
          </button>
        ))}
      </div>
      <nav className="decades" aria-label="Jump to a decade" hidden={view !== 'timeline'}>
        {DECADES.map(decade => (
          <button
            key={decade}
            type="button"
            className={`decade${decade === currentDecade ? ' is-current' : ''}`}
            aria-current={decade === currentDecade ? 'true' : undefined}
            onClick={() => onYear(decade)}
          >
            {String(decade).slice(2)}s
          </button>
        ))}
      </nav>
      <div className="finder" hidden={onRecords}>
        <input
          className="search"
          type="search"
          placeholder="Search artist or album"
          aria-label="Search artist or album"
          value={query}
          onChange={event => onQuery(event.target.value)}
          onKeyDown={event => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            onStepMatch(event.shiftKey ? -1 : 1);
          }}
        />
        <button
          type="button"
          className="toggle filters-button"
          aria-expanded={filtersOpen}
          onClick={() => onFiltersOpen(!filtersOpen)}
        >
          Filters{filters.count > 0 && <b className="count-badge">{filters.count}</b>}
        </button>
      </div>
      <div className="actions">
        {!onRecords && (
          <button
            type="button"
            className="toggle"
            onClick={onSuggest}
            aria-label={owner ? 'Add an album' : 'Suggest an album'}
            title={owner ? 'Add an album' : 'Suggest an album'}
          >
            <span aria-hidden="true">+</span>
            <span className="wide-label">{owner ? ' Add' : ' Suggest'}</span>
          </button>
        )}
        {owner && pendingCount > 0 && (
          <button type="button" className="toggle" onClick={onReview}>
            Review<b className="count-badge">{pendingCount}</b>
          </button>
        )}
        {liked
          ? !onRecords && (
              <button
                type="button"
                className="toggle"
                aria-pressed={filters.mineOnly}
                aria-label="Only my artists"
                onClick={() => filters.setMineOnly(!filters.mineOnly)}
                title="Only albums by artists from your Spotify liked songs"
              >
                <span aria-hidden="true">♥</span>
                <span className="wide-label"> My artists</span>
              </button>
            )
          : loginAvailable && (
              <button type="button" className="connect" onClick={() => void startLogin()} disabled={syncing}>
                {syncing ? (
                  'Loading…'
                ) : (
                  <>
                    <span className="wide-label">Connect </span>Spotify
                  </>
                )}
              </button>
            )}
        <ThemePicker>
          {liked && (
            <div className="theme-account">
              <span>{syncing ? 'Syncing…' : (account.name ?? 'Spotify')}</span>
              <button type="button" className="text-button" onClick={disconnect}>
                Disconnect Spotify
              </button>
            </div>
          )}
        </ThemePicker>
      </div>
    </header>
  );
}
