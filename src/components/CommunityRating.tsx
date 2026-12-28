import {shortCount, useCommunity} from '../community';

/** "★ 4.6 · 4k": what Discogs' members give a record, and how many of them. */
export function RatingMark({rating, votes}: {rating: number; votes: number}) {
  const whole = `${rating.toFixed(2)} out of 5, from ${votes.toLocaleString('en')} votes on Discogs`;
  return (
    <span className="community" title={whole} aria-label={whole} role="img">
      ★ {rating.toFixed(1)} · {shortCount(votes)}
    </span>
  );
}

/** The same for any record, asked for when it is shown: `patient` ones wait for each other. */
export function CommunityRating({artist, title, patient}: {artist: string; title: string; patient?: boolean}) {
  const community = useCommunity(artist, title, patient);
  if (community === undefined) return <span className="community">★ …</span>;
  return community ? <RatingMark {...community} /> : <span className="community">no votes</span>;
}
