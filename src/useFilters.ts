import {useMemo, useState} from 'react';
import {countryName} from './countries';
import type {LikesByAlbum} from './likes';
import type {Album, SceneKey} from './types';

function toggled<T>(set: ReadonlySet<T>, value: T): ReadonlySet<T> {
  const next = new Set(set);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}

/** Only this one, or all of them again if it was the only one. */
const only = <T>(current: ReadonlySet<T>, value: T): ReadonlySet<T> =>
  current.size === 1 && current.has(value) ? new Set() : new Set([value]);

/** The scenes, the countries and the liked artists to show, and the albums that are left. No filter shows them all. */
export function useFilters(allAlbums: Album[], likes: LikesByAlbum | null) {
  const [scenes, setScenes] = useState<ReadonlySet<SceneKey>>(new Set());
  const [countries, setCountries] = useState<ReadonlySet<string>>(new Set());
  const [mineOnly, setMineOnly] = useState(false);

  const albums = useMemo(() => {
    return allAlbums.filter(
      album =>
        (scenes.size === 0 || scenes.has(album.scene)) &&
        (!mineOnly || Boolean(likes?.has(album.id))) &&
        (countries.size === 0 || (album.country !== null && countries.has(album.country))),
    );
  }, [allAlbums, scenes, mineOnly, countries, likes]);

  /** Every country of the timeline, the one with the most albums first. */
  const knownCountries = useMemo(
    () =>
      Object.entries(
        allAlbums.reduce<Record<string, number>>((counts, album) => {
          if (album.country) counts[album.country] = (counts[album.country] ?? 0) + 1;
          return counts;
        }, {}),
      )
        .map(([code, count]) => ({code, count, name: countryName(code)}))
        .sort((first, second) => second.count - first.count || first.name.localeCompare(second.name)),
    [allAlbums],
  );

  const everyScene = () => setScenes(new Set());
  const everyCountry = () => setCountries(new Set());

  return {
    albums,
    scenes,
    countries,
    knownCountries,
    mineOnly,
    setMineOnly,
    /** How many are on. */
    count: scenes.size + countries.size + (mineOnly ? 1 : 0),
    everyScene,
    everyCountry,
    toggleScene: (scene: SceneKey) => setScenes(current => toggled(current, scene)),
    toggleCountry: (code: string) => setCountries(current => toggled(current, code)),
    onlyScene: (scene: SceneKey) => setScenes(current => only(current, scene)),
    onlyCountry: (code: string) => setCountries(current => only(current, code)),
    clear: () => {
      everyScene();
      everyCountry();
      setMineOnly(false);
    },
  };
}

export type Filtering = ReturnType<typeof useFilters>;
