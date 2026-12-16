import type {Album} from './types';

export const LARGEST = 10;

/** The covers' sizes on the wishlist's walls: from "0", as small as they come, to "10". They start at "2". */
export const SIZES = Array.from({length: LARGEST + 1}, (_, index) => String(index));
export const USUAL = '2';

/** How far a size is between the smallest and the largest, from 0 to 1. */
export const largerBy = (size: string) => Number(size) / LARGEST;

/** Past this, Spotify's small covers look blurred. */
export const SHARP_FROM = 0.3;

/** The large version of one of Spotify's small covers. Other covers have one size. */
export const sharpCover = (cover: string | null, album?: Album) =>
  cover && cover === album?.spotify?.coverSmall ? (album.spotify.cover ?? cover) : cover;
