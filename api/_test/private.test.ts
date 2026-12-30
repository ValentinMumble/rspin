import {globSync} from 'node:fs';
import {expect, it, vi} from 'vitest';

type Route = Record<string, (request: Request) => Promise<Response>>;
const routes = globSync('api/*.ts').map(path => path.replace(/^api\/(.*)\.ts$/, '$1'));

it.each(routes)('/api/%s answers nobody but the owner', async name => {
  vi.stubEnv('OWNER_KEY', 'owner-token');
  vi.stubGlobal('fetch', () => {
    throw new Error('It looked something up before checking the key');
  });
  const route = (await import(`../${name}.ts`)) as Route;
  for (const method of Object.keys(route)) {
    for (const authorization of [null, 'Bearer ', 'Bearer someone-else', 'owner-token']) {
      const headers = authorization === null ? undefined : {authorization};
      const body = method === 'POST' ? '{}' : undefined;
      const answer = await route[method](
        new Request(`https://rspin.test/api/${name}?q=can&artist=can&name=can`, {method, headers, body}),
      );
      expect(answer.status, `${method} with ${authorization}`).toBe(401);
    }
  }
});

it('opens to nobody when the server has no key', async () => {
  vi.stubEnv('OWNER_KEY', '');
  const {GET} = await import('../albums.js');
  expect((await GET(new Request('https://rspin.test/api/albums', {headers: {authorization: 'Bearer '}}))).status).toBe(
    503,
  );
});
