import {describe, expect, it} from 'vitest';
import {largerBy, SIZES, sharpCover, USUAL} from '../sizes';
import type {Album} from '../types';

describe("the covers' size", () => {
  it('goes from the smallest to the largest, and starts at one of the sizes', () => {
    expect([largerBy(SIZES[0]), largerBy(SIZES.at(-1)!)]).toEqual([0, 1]);
    expect(SIZES).toContain(USUAL);
  });

  it("takes Spotify's large cover for its small one, and leaves a photo from Discogs alone", () => {
    const album = {spotify: {cover: 'large.jpg', coverSmall: 'small.jpg'}} as Album;
    expect(sharpCover('small.jpg', album)).toBe('large.jpg');
    expect(sharpCover('discogs.jpg', album)).toBe('discogs.jpg');
    expect(sharpCover('discogs.jpg')).toBe('discogs.jpg');
    expect(sharpCover(null, album)).toBeNull();
  });
});
