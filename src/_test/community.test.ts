import {expect, it} from 'vitest';
import {shortCount} from '../community';

it('shortens the votes from a thousand', () => {
  expect([2, 427, 999, 1000, 3820, 9949, 12400].map(shortCount)).toEqual(['2', '427', '999', '1k', '4k', '10k', '12k']);
});
