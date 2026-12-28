// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect, it, vi} from 'vitest';
import * as api from '../api';
import {shortCount} from '../community';
import {CommunityRating} from '../components/CommunityRating';

vi.mock('../api');

it('shortens the votes from a thousand', () => {
  expect([2, 427, 999, 1000, 3820, 9949, 12400].map(shortCount)).toEqual(['2', '427', '999', '1k', '4k', '10k', '12k']);
});

it('asks for the covers of a page one after the other, and goes on after one fails', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  let asking = 0;
  let most = 0;
  vi.mocked(api.fetchCommunity).mockImplementation(async (_artist, title) => {
    asking += 1;
    most = Math.max(most, asking);
    await new Promise(done => setTimeout(done, 2));
    asking -= 1;
    if (title === 'Two') throw new Error('Discogs is busy');
    return title === 'Three' ? null : {rating: 4.62, votes: 3820};
  });
  const page = document.createElement('div');
  const root = createRoot(page);
  await act(async () =>
    root.render(
      ['One', 'Two', 'Three', 'Four'].map(title => <CommunityRating key={title} artist="Can" title={title} patient />),
    ),
  );
  await act(async () => new Promise(done => setTimeout(done, 60)));
  expect(most).toBe(1);
  expect([...page.children].map(({textContent}) => textContent)).toEqual([
    '★ 4.6 · 4k',
    '★ …',
    'no votes',
    '★ 4.6 · 4k',
  ]);
  await act(async () => root.unmount());
});
