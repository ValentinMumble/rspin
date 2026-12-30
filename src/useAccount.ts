import {useEffect, useState} from 'react';
import {same} from './cache';
import {messageOf} from './errors';
import {
  cachedLikedTracks,
  completeLogin,
  fetchLikedTracks,
  fetchProfile,
  isLoggedIn,
  loginAvailable,
  logout,
  type LikedTrack,
} from './spotify';

// Started once, outside React, so a double-run effect in development cannot use the login code twice.
const loginFinished = loginAvailable ? completeLogin() : Promise.resolve(false);

/** The Spotify account connected here, and its liked songs. */
export function useAccount() {
  const [likedTracks, setLikedTracks] = useState<LikedTrack[] | null>(() =>
    isLoggedIn() ? cachedLikedTracks() : null,
  );
  const [name, setName] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const sync = async () => {
      try {
        await loginFinished;
        if (!isLoggedIn()) return;
        setSyncing(true);
        const [profile, tracks] = await Promise.all([fetchProfile(), fetchLikedTracks()]);
        if (cancelled) return;
        setName(profile.name);
        // The same songs as last time: nothing to match and draw again.
        setLikedTracks(known => (same(known, tracks) ? known : tracks));
        setError(null);
      } catch (problem) {
        if (cancelled) return;
        setError(messageOf(problem));
        if (!isLoggedIn()) setLikedTracks(null);
      } finally {
        if (!cancelled) setSyncing(false);
      }
    };
    void sync();
    return () => {
      cancelled = true;
    };
  }, []);

  const disconnect = () => {
    logout();
    setLikedTracks(null);
    setName(null);
  };

  return {likedTracks, name, syncing, error, disconnect};
}

export type Account = ReturnType<typeof useAccount>;
