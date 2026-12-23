/** The four views, in the order of their buttons. */
export const VIEWS = [
  {key: 'wishlist', label: 'Records', sign: '◉'},
  {key: 'timeline', label: 'Timeline', sign: '↔'},
  {key: 'galaxy', label: 'Galaxy', sign: '✦'},
  {key: 'genres', label: 'Genres', sign: '≡'},
] as const;

export type View = (typeof VIEWS)[number]['key'];

/** What scrolls in the views, apart from the timeline. */
const SCROLLERS = '.wish-wall, .shelf-main, .discover, .picker, .genre-list, .genre-detail';

export function backToTop() {
  document.querySelectorAll(SCROLLERS).forEach(list => list.scrollTo({top: 0, behavior: 'smooth'}));
}
