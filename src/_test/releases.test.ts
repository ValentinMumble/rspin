import {expect, it} from 'vitest';
import {releasesOf} from '../releases';
import type {Album, Owned, Wish} from '../types';

const album = {artist: 'Can', title: 'Tago Mago'} as Album;
const wish = {key: 'can|tago mago', artist: 'Can', title: 'Tago Mago', pressings: [{id: 7, medium: 'cd'}]} as Wish;
const owned = {
  key: 'can|tago mago',
  artist: 'Can',
  title: 'Tago Mago',
  copies: [{id: 3, instance: 1, folder: 1}],
} as Owned;

it('links an album to its own pages on Discogs, or to the search', () => {
  expect(releasesOf(album, [wish], [owned])).toEqual([
    {label: 'Your copy', url: 'https://www.discogs.com/release/3'},
    {label: 'CD', url: 'https://www.discogs.com/release/7'},
  ]);
  const [search] = releasesOf(album, [], [{...owned, title: 'Future Days'}]);
  expect(search.url).toBe('https://www.discogs.com/search/?q=Can+Tago+Mago&type=master');
});
