import {useEffect, useState} from 'react';
import {fetchSuggestions} from './api';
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

/** The Spotify account connected here, its liked songs, and whether it is the site owner's. */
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

  useEffect(() => {
    let cancelled = false;
    const sync = async () => {
      try {
        await loginFinished;
        if (!isLoggedIn()) return;
        setSyncing(true);
        // Only the site owner may read the review queue: a refusal just means a regular visitor.
        // Checked at once, so the owner's Add button shows without waiting for the liked songs.
        const checkOwner = async () => {
          const suggestions = await fetchSuggestions().catch(() => null);
          if (!cancelled && suggestions) {
            setOwner(true);
            setPendingCount(suggestions.length);
          }
        };
        void checkOwner();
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
    setOwner(false);
  };

  return {likedTracks, name, owner, pendingCount, setPendingCount, syncing, error, disconnect};
}

export type Account = ReturnType<typeof useAccount>;
