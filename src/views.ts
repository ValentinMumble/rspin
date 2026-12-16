/** The four views, in the order of their buttons. */
export const VIEWS = [
  {key: 'timeline', label: 'Timeline', sign: '↔'},
  {key: 'galaxy', label: 'Galaxy', sign: '✦'},
  {key: 'genres', label: 'Genres', sign: '≡'},
  {key: 'wishlist', label: 'Wishlist', sign: '★'},
] as const;

export type View = (typeof VIEWS)[number]['key'];
