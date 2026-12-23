import {expect, it} from 'vitest';
import {jumpName} from '../wishes';

it('names the months of this year, and earlier ones by their year', () => {
  const year = new Date().getFullYear();
  expect([`April ${year}`, 'July 2015', 'Last 7 days', '1970s', 'A'].map(jumpName)).toEqual([
    'April',
    '2015',
    'Last 7 days',
    '1970s',
    'A',
  ]);
});
