import {shortCount, useCommunity} from '../community';

/** "★ 4.6 · 4k": what Discogs' members give a record, and how many of them. */
export function CommunityRating({artist, title}: {artist: string; title: string}) {
  const community = useCommunity(artist, title);
  if (community === undefined) return <span className="community">★ …</span>;
  if (community === null) return <span className="community">no votes</span>;
  const {rating, votes} = community;
  const whole = `${rating.toFixed(2)} out of 5, from ${votes.toLocaleString('en')} votes on Discogs`;
  return (
    <span className="community" title={whole} aria-label={whole} role="img">
      ★ {rating.toFixed(1)} · {shortCount(votes)}
    </span>
  );
}
