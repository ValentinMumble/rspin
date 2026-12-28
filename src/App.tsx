import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {AlbumPanel} from './components/AlbumPanel';
import {ArtistPanel} from './components/ArtistPanel';
import {Dock} from './components/Dock';
import {Filters} from './components/Filters';
import {Galaxy} from './components/Galaxy';
import {GenresView} from './components/GenresView';
import {Panel} from './components/Panel';
import {ReviewDialog} from './components/ReviewDialog';
import {SuggestDialog} from './components/SuggestDialog';
import {Timeline, type TimelineHandle} from './components/Timeline';
import {Intro, NoAlbum, Outro} from './components/TimelineTexts';
import {TopBar} from './components/TopBar';
import {RecordsView} from './components/RecordsView';
import {useBackdrop} from './backdrop';
import {genreLabel} from './genres';
import {matchLikes} from './likes';
import {useCollection} from './owned';
import {SCENES} from './scenes';
import type {Format} from './shops';
import {loginAvailable, startLogin} from './spotify';
import {oneOf, useStored} from './stored';
import {useAccount} from './useAccount';
import {useAlbums} from './useAlbums';
import {useFilters} from './useFilters';
import {useGalaxyLinks} from './useGalaxyLinks';
import {useKeyboard} from './useKeyboard';
import {usePlacing} from './usePlacing';
import {backToTop, VIEWS} from './views';
import {wishKey} from './wishes';
import {useWishlist} from './wishlist';

const FIRST_YEAR = 1955;
const CURRENT_YEAR = new Date().getFullYear();
const VIEW_KEYS = VIEWS.map(({key}) => key);

function fold(text: string) {
  return text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export default function App() {
  const timelineRef = useRef<TimelineHandle>(null);
  const [menuPlace, setMenuPlace] = useState<HTMLElement | null>(null);
  const [view, changeView] = useStored('retrospin.view', oneOf(VIEW_KEYS, 'timeline'));
  const [format, changeFormat] = useStored('retrospin.format', oneOf<Format>(['vinyl', 'cd', 'any'], 'vinyl'));
  const [genre, changeGenre] = useStored<string | null>('retrospin.genre', kept => kept);
  const {allAlbums, fresh, loadState, retry, addAlbum} = useAlbums();
  const account = useAccount();
  const {likedTracks, owner} = account;
  const likes = useMemo(
    () => (likedTracks && allAlbums.length ? matchLikes(allAlbums, likedTracks) : null),
    [allAlbums, likedTracks],
  );
  const filters = useFilters(allAlbums, likes);
  const {albums} = filters;
  const wishlist = useWishlist(owner, allAlbums, format);
  const collection = useCollection(owner);
  const {mediumsOf} = collection;
  const placedOf = usePlacing(owner && fresh, allAlbums, collection.records, wishlist.wishes, addAlbum);
  const galaxy = useGalaxyLinks(view === 'galaxy');
  const [query, setQuery] = useState('');
  const [centerYear, setCenterYear] = useState(FIRST_YEAR);
  const [dialog, setDialog] = useState<'suggest' | 'review' | null>(null);
  const [suggestQuery, setSuggestQuery] = useState('');
  /** On phones the scene and country filters fold away behind a Filters button. */
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedId, setAlbumId] = useState<string | null>(
    () => decodeURIComponent(window.location.hash.slice(1)) || null,
  );
  /** The artist whose albums the panel shows, over the album it was opened from. */
  const [artist, setArtist] = useState<{name: string; title: string} | null>(null);
  /** Opens an album in the panel, or closes the panel. */
  const setSelectedId = useCallback((id: string | null) => {
    setAlbumId(id);
    setArtist(null);
  }, []);
  /**
   * Only these albums stay bright. "Light up related" in an album's Explore section belongs to that album
   * (seedId); a genre's light-up (genre) stays on while other albums open, until turned off.
   */
  const [lit, setLit] = useState<{seedId: string | null; genre: string | null; ids: ReadonlySet<string>} | null>(null);

  const wishedIds = useMemo(() => {
    const keys = new Set(wishlist.wishes.map(wish => wish.key));
    return new Set(allAlbums.filter(album => keys.has(wishKey(album.artist, album.title))).map(album => album.id));
  }, [allAlbums, wishlist.wishes]);
  const ownedAlbums = useMemo(
    () =>
      new Map(
        allAlbums.flatMap(album => {
          const mediums = mediumsOf(album.artist, album.title);
          return mediums.length ? [[album.id, mediums] as const] : [];
        }),
      ),
    [allAlbums, mediumsOf],
  );
  const years = useMemo(() => {
    const albumYears = allAlbums.map(album => album.year);
    return {
      first: Math.min(FIRST_YEAR, ...albumYears),
      last: Math.max(CURRENT_YEAR, ...albumYears),
    };
  }, [allAlbums]);

  const selected = allAlbums.find(album => album.id === selectedId) ?? null;
  const selectedIndex = albums.findIndex(album => album.id === selectedId);
  const middle = view === 'wishlist' ? null : albums.find(album => album.year === centerYear);
  useBackdrop((selected ?? middle)?.spotify?.coverSmall);
  // An album's light-up belongs to it: opening another album or closing the panel ends it.
  const litIds = lit && (lit.seedId === null || lit.seedId === selectedId) ? lit.ids : null;
  const litGenre = lit?.genre ?? null;

  // Search highlights instead of hiding: matching albums stay bright, the others dim.
  const needle = fold(query.trim());
  const matchList = useMemo(
    () => (needle ? albums.filter(album => fold(`${album.artist} ${album.title}`).includes(needle)) : null),
    [albums, needle],
  );
  const matches = useMemo(() => (matchList ? new Set(matchList.map(album => album.id)) : null), [matchList]);
  const highlighted = litIds ?? matches;
  const firstMatchId = matchList?.[0]?.id ?? null;

  // While typing, glide the timeline to the first match.
  useEffect(() => {
    if (!firstMatchId) return;
    const timer = window.setTimeout(() => timelineRef.current?.scrollToAlbum(firstMatchId), 350);
    return () => window.clearTimeout(timer);
  }, [firstMatchId]);

  useEffect(() => {
    if (loadState !== 'ready') return;
    const url = selectedId ? `#${selectedId}` : window.location.pathname + window.location.search;
    window.history.replaceState(null, '', url);
  }, [selectedId, loadState]);

  // Opened from a shared link: once the albums are in, bring that album into view. An unknown id opens nothing.
  const openedFromLink = useRef(false);
  useEffect(() => {
    if (loadState !== 'ready' || openedFromLink.current) return;
    openedFromLink.current = true;
    if (selectedId && allAlbums.some(album => album.id === selectedId)) {
      requestAnimationFrame(() => timelineRef.current?.scrollToAlbum(selectedId, false));
    }
  }, [loadState, allAlbums, selectedId]);

  /** Travels to an album once the page has drawn what just changed: the filters, or the view. */
  const travelTo = (id: string) =>
    requestAnimationFrame(() => requestAnimationFrame(() => timelineRef.current?.scrollToAlbum(id)));

  const clearFilters = () => {
    setQuery('');
    filters.clear();
  };
  const openSuggest = (search = '') => {
    setSuggestQuery(search);
    setDialog('suggest');
  };
  const openArtist = (name: string, title: string) => {
    // From the album's panel, that album stays behind to go back to. From a list, none does.
    if (selected?.artist !== name || selected.title !== title) setAlbumId(null);
    setArtist({name, title});
  };
  /** From a genre tag in the album panel: show that genre in the Genres view. */
  const openGenre = (next: string) => {
    changeGenre(next);
    changeView('genres');
    setSelectedId(null);
  };
  /** From Explore: open a related album, clearing filters that would hide it. */
  const jumpTo = (id: string) => {
    if (!albums.some(album => album.id === id)) clearFilters();
    setSelectedId(id);
    travelTo(id);
  };
  /** From the Genres view: light the genre's albums up on the timeline and travel to the first one. */
  const lightGenre = (name: string, ids: ReadonlySet<string> | null) => {
    if (!ids) {
      setLit(null);
      return;
    }
    setLit({seedId: null, genre: name, ids});
    changeView('timeline');
    const first = albums.find(album => ids.has(album.id));
    if (first) travelTo(first.id);
  };

  /** The album before or after the one in the panel. */
  const step = (offset: 1 | -1) => {
    const next = albums[selectedIndex + offset];
    if (selectedIndex < 0 || !next) return;
    setSelectedId(next.id);
    timelineRef.current?.scrollToAlbum(next.id);
  };
  const stepMatch = (direction: 1 | -1) => {
    if (!matchList?.length) return;
    const index = matchList.findIndex(album => album.id === selectedId);
    const nextIndex =
      index < 0
        ? direction === 1
          ? 0
          : matchList.length - 1
        : (index + direction + matchList.length) % matchList.length;
    const next = matchList[nextIndex];
    setSelectedId(next.id);
    timelineRef.current?.scrollToAlbum(next.id);
  };

  useKeyboard({
    timeline: timelineRef,
    onArrow: direction => (selectedId ? step(direction) : timelineRef.current?.step(direction)),
    // An artist goes back to the album under it. An album's light-up goes first, then the album, then a
    // genre's light-up.
    onEscape: () => {
      if (artist) setArtist(null);
      else if (litIds && !litGenre) setLit(null);
      else if (selectedId) setSelectedId(null);
      else setLit(null);
    },
  });

  return (
    <div className={`app${filtersOpen ? ' filters-open' : ''}`}>
      <TopBar
        view={view}
        onMenuPlace={setMenuPlace}
        onView={changeView}
        onHome={() => (view === 'timeline' ? timelineRef.current?.scrollToEdge('start') : backToTop())}
        year={centerYear}
        onYear={year => timelineRef.current?.scrollToYear(year)}
        query={query}
        onQuery={setQuery}
        onStepMatch={stepMatch}
        filters={filters}
        filtersOpen={filtersOpen}
        onFiltersOpen={setFiltersOpen}
        account={account}
        liked={likes !== null}
        onSuggest={() => openSuggest()}
        onReview={() => setDialog('review')}
      />
      <Dock view={view} onView={changeView} />
      <Filters
        filters={filters}
        hidden={view === 'wishlist'}
        notice={account.error}
        result={
          matches
            ? `${matches.size} ${matches.size === 1 ? 'match' : 'matches'}${matches.size > 0 ? ', Enter to step through' : ''}`
            : `${albums.length} of ${allAlbums.length} albums`
        }
      />

      {litGenre && (
        <p className="lit-bar">
          <span>
            Lighting up the {lit?.ids.size} <strong>{genreLabel(litGenre)}</strong> records
          </span>
          <button type="button" className="text-button" onClick={() => setLit(null)}>
            Turn the lights back on
          </button>
        </p>
      )}

      <Timeline
        ref={timelineRef}
        hidden={view !== 'timeline'}
        albums={albums}
        firstYear={years.first}
        lastYear={years.last}
        likes={likes}
        wished={wishedIds}
        owned={ownedAlbums}
        lit={highlighted}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onCenterYearChange={setCenterYear}
        intro={
          <Intro
            first={years.first}
            last={years.last}
            count={allAlbums.length}
            latest={allAlbums.at(-1)}
            liked={likes?.size ?? null}
            onStart={() => timelineRef.current?.scrollToYear(years.first)}
          />
        }
        outro={<Outro owner={owner} onSuggest={() => openSuggest()} />}
        empty={<NoAlbum loadState={loadState} onRetry={retry} filtered={filters.count > 0} onClear={clearFilters} />}
      />

      {view === 'galaxy' && (
        <Galaxy
          albums={albums}
          links={galaxy.links}
          linksError={galaxy.error}
          likes={likes}
          selectedId={selectedId}
          lit={highlighted}
          panelOpen={selected !== null}
          firstYear={years.first}
          lastYear={years.last}
          onSelect={setSelectedId}
        />
      )}

      {view === 'genres' && (
        <GenresView
          albums={albums}
          allAlbums={allAlbums}
          likes={likes}
          genre={genre}
          owner={owner}
          litGenre={litGenre}
          selectedId={selectedId}
          onGenre={changeGenre}
          onOpen={setSelectedId}
          onLight={lightGenre}
          onSuggest={openSuggest}
        />
      )}

      {view === 'wishlist' && loadState === 'ready' && (
        <RecordsView
          menuPlace={menuPlace}
          allAlbums={allAlbums}
          likes={likes}
          wishlist={wishlist}
          collection={collection}
          owner={owner}
          format={format}
          onFormat={changeFormat}
          selectedId={selectedId}
          onOpen={setSelectedId}
          onArtist={openArtist}
          onSuggest={openSuggest}
          placedOf={placedOf}
          onConnect={loginAvailable ? () => void startLogin() : null}
        />
      )}

      {(artist || selected) && (
        <Panel
          contentKey={artist ? `artist ${artist.name}` : (selectedId ?? '')}
          color={artist || !selected ? undefined : SCENES[selected.scene].color}
          onClose={() => setSelectedId(null)}
          nav={
            artist ? (
              selected && (
                <button type="button" className="toggle" onClick={() => setArtist(null)}>
                  ‹ {selected.title}
                </button>
              )
            ) : (
              <>
                <button
                  type="button"
                  className="round"
                  onClick={() => step(-1)}
                  disabled={selectedIndex <= 0}
                  aria-label="Previous album"
                >
                  ‹
                </button>
                <button
                  type="button"
                  className="round"
                  onClick={() => step(1)}
                  disabled={selectedIndex < 0 || selectedIndex >= albums.length - 1}
                  aria-label="Next album"
                >
                  ›
                </button>
              </>
            )
          }
        >
          {artist ? (
            <ArtistPanel
              key={artist.name}
              name={artist.name}
              title={artist.title}
              allAlbums={allAlbums}
              likes={likes}
              wishlist={wishlist}
              mediumsOf={mediumsOf}
              owner={owner}
              onOpen={jumpTo}
              onSuggest={openSuggest}
            />
          ) : (
            selected && (
              <AlbumPanel
                album={selected}
                likes={likes?.get(selected.id)}
                sceneActive={filters.scenes.size === 1 && filters.scenes.has(selected.scene)}
                countryActive={
                  selected.country !== null && filters.countries.size === 1 && filters.countries.has(selected.country)
                }
                onFilterScene={() => {
                  filters.onlyScene(selected.scene);
                  travelTo(selected.id);
                }}
                onFilterCountry={() => {
                  if (!selected.country) return;
                  filters.onlyCountry(selected.country);
                  travelTo(selected.id);
                }}
                allAlbums={allAlbums}
                owner={owner}
                lit={lit?.seedId === selected.id}
                wishlist={wishlist}
                format={format}
                onFormat={changeFormat}
                owned={ownedAlbums.get(selected.id) ?? []}
                collection={collection}
                onGenre={openGenre}
                onArtist={openArtist}
                onJump={jumpTo}
                onSuggest={openSuggest}
                onLight={ids => setLit(ids ? {seedId: selected.id, genre: null, ids} : null)}
              />
            )
          )}
        </Panel>
      )}

      {dialog === 'suggest' && (
        <SuggestDialog
          key={suggestQuery}
          owner={owner}
          initialQuery={suggestQuery}
          onClose={() => setDialog(null)}
          onPublished={addAlbum}
        />
      )}
      {dialog === 'review' && (
        <ReviewDialog onClose={() => setDialog(null)} onPublished={addAlbum} onCountChange={account.setPendingCount} />
      )}
    </div>
  );
}
