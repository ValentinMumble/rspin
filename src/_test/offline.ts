import {beforeEach, vi} from 'vitest';

/** No test goes online: Discogs and Redis hold real data. A test that needs an answer fakes it. */
beforeEach(() => {
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    throw new Error(`A test tried to reach ${input instanceof Request ? input.url : input}`);
  });
});
