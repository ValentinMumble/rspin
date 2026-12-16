import {useEffect, useState} from 'react';
import {fetchGalaxyLinks, type GalaxyLink} from './api';
import {cached, keep, same} from './cache';
import {messageOf} from './errors';

/** The galaxy's links load the first time it is shown: the last ones from this device at once, then the fresh ones. */
export function useGalaxyLinks(shown: boolean) {
  const [links, setLinks] = useState<GalaxyLink[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!shown || links || error) return;
    const load = async () => {
      const known = await cached<GalaxyLink[]>('links');
      if (known) setLinks(known);
      try {
        const fresh = await fetchGalaxyLinks();
        if (same(known, fresh)) return;
        setLinks(fresh);
        void keep('links', fresh);
      } catch (problem) {
        if (!known) setError(messageOf(problem));
      }
    };
    void load();
  }, [shown, links, error]);

  return {links, error};
}
