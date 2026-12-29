import {useEffect, useState} from 'react';
import {fetchSuggestions, RequestError} from './api';
import {same} from './cache';
import {messageOf} from './errors';
import {forgetOwnerKey, ownerKey} from './owner';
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

/** The Spotify account connected here, its liked songs, and whether this is the site owner's browser. */
export function useAccount() {
  const [likedTracks, setLikedTracks] = useState<LikedTrack[] | null>(() =>
    isLoggedIn() ? cachedLikedTracks() : null,
  );
  const [name, setName] = useState<string | null>(null);
  const [owner, setOwner] = useState(false);
  /** Suggestions waiting for the owner's review. */
  const [pendingCount, setPendingCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Only the site owner may read the review queue: a refusal (403) means the key is wrong, and it is forgotten. Any other
  // error (no connection) says nothing about it: the next visit tries again.
  useEffect(() => {
    if (!ownerKey()) return;
    let cancelled = false;
    const checkOwner = async () => {
      try {
        const suggestions = await fetchSuggestions();
        if (cancelled) return;
        setOwner(true);
        setPendingCount(suggestions.length);
      } catch (problem) {
        if (!cancelled && problem instanceof RequestError && problem.status === 403) forgetOwnerKey();
      }
    };
    void checkOwner();
    return () => {
      cancelled = true;
    };
  }, []);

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

  return {likedTracks, name, owner, pendingCount, setPendingCount, syncing, error, disconnect};
}

export type Account = ReturnType<typeof useAccount>;
