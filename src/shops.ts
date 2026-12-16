import {tidy} from './likes';

export type Format = 'vinyl' | 'cd' | 'any';

export const FORMATS: {key: Format; label: string}[] = [
  {key: 'vinyl', label: 'Vinyl'},
  {key: 'cd', label: 'CD'},
  {key: 'any', label: 'Any'},
];

/** "NEU! NEU!" is "NEU!" to a shop's search: a record named after its band is searched once. */
function words(artist: string, title: string) {
  const name = tidy(title) || title;
  return artist.toLowerCase() === name.toLowerCase() ? artist : `${artist} ${name}`;
}

const address = (url: string, params: Record<string, string>) => `${url}?${new URLSearchParams(params)}`;

/** A Discogs search kept to sellers in France: no customs, and less to ship. */
export const fromFrance = (url: string) => `${url}&ships_from=France`;

/** The owner's wantlist on Discogs, as a shop: every copy for sale in France. */
export const WANTS_FROM_FRANCE = 'https://www.discogs.com/shop/mywants?shipsFrom=France';

/**
 * Where to find a copy, used or new (Fnac). Each opens the shop's own search: only Discogs lets another site read its
 * prices (see offers.ts). Momox sells its own stock, nearly all CDs.
 * In this order they fit on two lines under a cover.
 */
export const SHOPS: {name: string; url: (artist: string, title: string, format: Format) => string}[] = [
  {
    name: 'Discogs',
    url: (artist, title, format) =>
      fromFrance(
        address('https://www.discogs.com/sell/list', {
          q: words(artist, title),
          ...(format !== 'any' && {format: format === 'vinyl' ? 'Vinyl' : 'CD'}),
          sort: 'price,asc',
        }),
      ),
  },
  {
    name: 'Leboncoin',
    // Category 26 is "CD - Musique", vinyl included.
    url: (artist, title, format) =>
      address('https://www.leboncoin.fr/recherche', {
        category: '26',
        text: withFormat(words(artist, title), format),
      }),
  },
  {
    name: 'Momox',
    url: (artist, title) =>
      address('https://www.momox-shop.fr/musique-C011/', {fcIsSearch: '1', searchparam: words(artist, title)}),
  },
  {
    name: 'Vinted',
    url: (artist, title, format) =>
      address('https://www.vinted.fr/catalog', {search_text: withFormat(words(artist, title), format)}),
  },
  {
    name: 'Fnac',
    // Category 3!1 is "Musique", in the form at the top of its pages.
    url: (artist, title, format) =>
      address('https://www.fnac.com/SearchResult/ResultList.aspx', {
        SCat: '3!1',
        Search: withFormat(words(artist, title), format),
        sft: '1',
      }),
  },
];

function withFormat(text: string, format: Format) {
  return format === 'any' ? text : `${text} ${format === 'vinyl' ? 'vinyle' : 'cd'}`;
}
