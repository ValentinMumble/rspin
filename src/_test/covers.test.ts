import {describe, expect, it} from 'vitest';
import type {SearchResult} from '../api';
import {coverAmong, largestCover, mediumCover} from '../covers';

const small = 'https://i.scdn.co/image/ab67616d00001e02abc';
const result = (artist: string, title: string, cover = small) => ({artist, title, cover}) as SearchResult;

describe("the shelf's covers", () => {
  it("takes Spotify's larger versions of a cover, and leaves a photo from Discogs alone", () => {
    expect(mediumCover(small)).toBe('https://i.scdn.co/image/ab67616d0000b273abc');
    expect(largestCover(small)).toBe('https://i.scdn.co/image/ab67616d000082c1abc');
    expect(mediumCover('https://i.discogs.com/photo.jpg')).toBe('https://i.discogs.com/photo.jpg');
    expect(largestCover('https://i.discogs.com/photo.jpg')).toBeNull();
    expect(largestCover(null)).toBeNull();
  });

  it('finds a record by its artist and title, not another one by the same artist', () => {
    const results = [result('Michael Jackson', 'Thriller', 'thriller'), result('Michael Jackson', 'Bad', 'bad')];
    expect(coverAmong(results, {artist: 'Michael Jackson', title: 'Bad'})).toBe('bad');
    expect(coverAmong(results, {artist: 'Michael Jackson', title: 'Dangerous'})).toBeNull();
    expect(coverAmong(results, {artist: 'Somebody Else', title: 'Bad'})).toBeNull();
  });

  it('knows a record by two artists, and one with an edition in its title', () => {
    expect(
      coverAmong([result('Brian Eno, David Byrne', 'My Life')], {artist: 'David Byrne & Brian Eno', title: 'My Life'}),
    ).toBe(small);
    expect(coverAmong([result('Daphni', 'Joli Mai (Deluxe Edition)')], {artist: 'Daphni', title: 'Joli Mai'})).toBe(
      small,
    );
  });
});
