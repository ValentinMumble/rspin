/** What the galaxy and the wishlist's map share. */

/** Spotify's 64 px version of a cover: light enough to show every album at once. */
export function thumbnail(url: string) {
  return url.replace('ab67616d00001e02', 'ab67616d00004851').replace('ab67616d0000b273', 'ab67616d00004851');
}

/** A stable pseudo-random number in [0, 1) for a string, so a map looks the same on every visit. */
export function seeded(text: string) {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967296;
}
