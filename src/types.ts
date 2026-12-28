export type SceneKey =
  | 'rnr'
  | 'pop'
  | 'roots'
  | 'psych'
  | 'art'
  | 'prog'
  | 'hard'
  | 'soft'
  | 'punk'
  | 'postpunk'
  | 'newwave'
  | 'electronic'
  | 'hiphop'
  | 'alt'
  | 'dream'
  | 'britpop'
  | 'indie';

/** A record on the wishlist, whether the timeline has it or not. */
export interface Wish {
  /** Artist and title, normalized: one wish per record (see wishKey in src/wishlist.ts). */
  key: string;
  artist: string;
  title: string;
  year: number | null;
  cover: string | null;
  addedAt: string;
  added?: AddedOn;
  /** What it is wished on. Either vinyl or CD when it is not there. */
  mediums?: Medium[];
  /** Its pressings on the owner's Discogs wantlist, by Discogs' ids. */
  pressings?: {id: number; medium: Medium}[];
  /** How much it is wanted, from 1 to 5 (Discogs' own stars on a want), 0 or none when not said. */
  rating?: number;
}

/** A copy found in a shop. */
export interface PlanCopy {
  /** The pressing on the owner's Discogs wantlist it is for. */
  id: number;
  artist: string;
  title: string;
  medium: Medium;
  /** Null when no copy was found. */
  euros: number | null;
  /** Its own delivery, when it is sent apart and not in the price. */
  delivery?: number;
  note?: string;
  url: string;
}

export interface PlanOrder {
  shop: string;
  note?: string;
  /** Delivery of the whole order, free from `freeFrom` euros of records. */
  delivery?: number;
  freeFrom?: number;
  copies: PlanCopy[];
}

/** Where to buy the owner's wantlist for the least, from a check of the shops made by hand on a given day. */
export interface BuyPlan {
  checkedOn: string;
  orders: PlanOrder[];
  /** Too dear today, or not for sale. */
  waiting: PlanCopy[];
}

/** What Discogs thinks a collection is worth, in euros, from its sold prices. */
export interface CollectionValue {
  minimum: number;
  median: number;
  maximum: number;
}

export type Medium = 'vinyl' | 'cd' | 'other';

/** When a record was added on each format: the CD may come years after the vinyl. */
export type AddedOn = Partial<Record<Medium, string>>;

/** One copy in the owner's Discogs collection, by Discogs' ids. */
export interface Copy {
  id: number;
  instance: number;
  folder: number;
}

/** A record of the owner's Discogs collection. */
export interface Owned {
  key: string;
  artist: string;
  title: string;
  year: number | null;
  cover: string | null;
  mediums: Medium[];
  /** When its first copy joined the collection. */
  addedAt: string | null;
  added?: AddedOn;
  /** The owner's own stars on Discogs, from 1 to 5, 0 or none when not rated. */
  rating?: number;
  /** Its copies on Discogs: the pressing, and where it is in the collection. */
  copies?: Copy[];
}

/** The cheapest used copy of a record on Discogs, before shipping. */
export interface Offer {
  euros: number;
  /** Copies for sale, among its most common pressings. */
  copies: number;
  url: string;
}

/** What Discogs' members think of a record. */
export interface Community {
  /** Out of 5. */
  rating: number;
  votes: number;
}

/** What Discogs' members think of the records read so far, by key: [rating, votes]. */
export type Ratings = Record<string, [number, number]>;

/** An album of an artist's discography, on the timeline or not. */
export interface ArtistRecord {
  id: string;
  artist: string;
  title: string;
  year: number | null;
  cover: string | null;
}

export interface Album {
  id: string;
  year: number;
  /** "YYYY-MM-DD" when the exact release day is known, else "YYYY". */
  date: string;
  artist: string;
  title: string;
  scene: SceneKey;
  /** Two-letter country code of the album's first artist, from MusicBrainz. */
  country: string | null;
  /** Last.fm tags of the album and its artist (album tags count double), as [tag, weight] pairs, heaviest first. */
  tags?: [string, number][];
  note: string;
  spotify: {
    id: string;
    url: string;
    /** The album's name on Spotify, which may be a reissue's name. */
    name: string;
    cover: string | null;
    coverSmall: string | null;
    artistIds: string[];
    /** Song names, to place a liked song from a best-of on its original album. */
    tracks: string[];
  } | null;
}
