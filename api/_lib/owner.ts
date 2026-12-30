import {createHash, timingSafeEqual} from 'node:crypto';
import {env} from './http.js';

/**
 * True when the request carries the owner's key (OWNER_KEY), sent by the page as a bearer token. Not their Spotify
 * login: Spotify says whose token it is, never which app it was given to, so any other app they sign in to would pass.
 */
export function isOwner(request: Request) {
  const expected = env('OWNER_KEY');
  const header = request.headers.get('authorization') ?? '';
  if (!header.startsWith('Bearer ')) return false;
  // Hashing first gives both sides the same length, which timingSafeEqual needs.
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(header.slice('Bearer '.length)), digest(expected));
}
