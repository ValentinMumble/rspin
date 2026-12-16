import {useCallback, useEffect, useState} from 'react';
import {fetchAlbums} from './api';
import {cached, keep, same} from './cache';
import type {Album} from './types';

function sortAlbums(albums: Album[]) {
  return [...albums].sort(
    (first, second) =>
      first.date.localeCompare(second.date) ||
      first.artist.localeCompare(second.artist) ||
      first.id.localeCompare(second.id),
  );
}

/** Every album of the timeline, the oldest first. */
export function useAlbums() {
  const [allAlbums, setAllAlbums] = useState<Album[]>([]);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');

  /** The albums of the last visit at once, then the fresh ones if they changed. */
  const loadAlbums = useCallback(async () => {
    const asked = fetchAlbums().catch(() => null);
    const known = await cached<Album[]>('albums');
    if (known) {
      setAllAlbums(sortAlbums(known));
      setLoadState('ready');
    }
    const fresh = await asked;
    if (fresh && !same(known, fresh)) {
      setAllAlbums(sortAlbums(fresh));
      void keep('albums', fresh);
    }
    if (fresh || !known) setLoadState(fresh ? 'ready' : 'error');
  }, []);

  useEffect(() => {
    // The state changes once the fetch answers, not synchronously in the effect.
    // oxlint-disable-next-line react/set-state-in-effect
    void loadAlbums();
  }, [loadAlbums]);

  const retry = () => {
    setLoadState('loading');
    void loadAlbums();
  };

  const addAlbum = useCallback((album: Album) => {
    setAllAlbums(current => sortAlbums([...current.filter(item => item.id !== album.id), album]));
  }, []);

  return {allAlbums, loadState, retry, addAlbum};
}
