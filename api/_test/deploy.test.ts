import {globSync, readFileSync} from 'node:fs';
import {expect, it} from 'vitest';

// Both of these build without a word, then break the site on Vercel.

it("keeps to the 12 functions of Vercel's free plan", () => {
  expect(globSync('api/**/*.ts').filter(path => !path.includes('/_')).length).toBeLessThanOrEqual(12);
});

it('names the files it imports in api/ with .js', () => {
  const wrong = globSync('api/**/*.ts').flatMap(path =>
    [...readFileSync(path, 'utf8').matchAll(/^import (?!type ).* from '(\.[^']*)';$/gm)]
      .filter(([, target]) => !target.endsWith('.js'))
      .map(([line]) => `${path}: ${line}`),
  );
  expect(wrong).toEqual([]);
});
