import {beforeEach, expect, it, vi} from 'vitest';
import type {Album} from '../../src/types';

/** Vercel's cache, which outlives the servers. */
const cache = new Map<string, unknown>();
vi.mock('@vercel/functions', () => ({
  getCache: () => ({
    get: async (name: string) => structuredClone(cache.get(name)),
    set: async (name: string, value: unknown) => void cache.set(name, structuredClone(value)),
  }),
}));

/** A stand-in for Upstash: the commands the lists use, and the size of its answers. */
const hashes = new Map<string, Map<string, string>>();
const lists = new Map<string, string[]>();
const values = new Map<string, string>();
let sent = 0;

function run([name, key, ...rest]: string[]): unknown {
  const hash = hashes.get(key) ?? new Map<string, string>();
  const list = lists.get(key) ?? [];
  switch (name.toLowerCase()) {
    case 'hgetall':
      return [...hash].flat();
    case 'hmget':
      return rest.map(field => hash.get(field) ?? null);
    case 'hset':
      for (let at = 0; at < rest.length; at += 2) hash.set(rest[at], rest[at + 1]);
      hashes.set(key, hash);
      return 1;
    case 'hdel':
      return Number(hash.delete(rest[0]));
    case 'rpush':
      lists.set(key, [...list, ...rest]);
      return list.length + rest.length;
    case 'llen':
      return list.length;
    case 'lrange':
      return list.slice(Number(rest[0]));
    case 'get':
      return values.get(key) ?? null;
    case 'set':
      values.set(key, rest[0]);
      return 'OK';
    default:
      throw new Error(`The stand-in has no ${name}`);
  }
}

const album = (id: string, year = 1977) => ({id, year, title: id, note: 'x'.repeat(900)}) as unknown as Album;

/** A server that has just started: its memory is empty. */
async function newServer() {
  vi.resetModules();
  return import('../_lib/lists');
}

/** What the store sent while this ran. */
async function sizeOf<Value>(work: () => Promise<Value>) {
  const before = sent;
  const value = await work();
  return {value, bytes: sent - before};
}

beforeEach(() => {
  for (const kept of [cache, hashes, lists, values]) kept.clear();
  vi.stubEnv('VERCEL', '1');
  vi.stubEnv('KV_REST_API_URL', 'https://store.test');
  vi.stubEnv('KV_REST_API_TOKEN', 'test');
  vi.stubGlobal('fetch', async (input: string | URL, init: RequestInit) => {
    const commands = JSON.parse(String(init.body)) as string[] | string[][];
    const text = Array.isArray(commands[0])
      ? (commands as string[][]).map(command => ({result: run(command.map(String))}))
      : {result: run((commands as string[]).map(String))};
    const body = JSON.stringify(text);
    sent += body.length;
    return new Response(body, {headers: {'content-type': 'application/json'}, status: String(input) ? 200 : 500});
  });
  hashes.set(
    'retrospin:albums',
    new Map(Array.from({length: 600}, (_, index) => [`album-${index}`, JSON.stringify(album(`album-${index}`))])),
  );
});

it('reads the whole timeline once, then only the changes, even in a new server', async () => {
  const first = await newServer();
  const whole = await sizeOf(first.allAlbums);
  expect(Object.keys(whole.value)).toHaveLength(600);
  expect(whole.bytes).toBeGreaterThan(500_000);
  expect((await sizeOf(first.allAlbums)).bytes).toBeLessThan(100);

  const second = await newServer();
  expect((await sizeOf(second.allAlbums)).bytes).toBeLessThan(100);
  await second.saveAlbum(album('new-one', 1982));
  await second.saveAlbum(album('album-3', 1991));
  await second.removeAlbum('album-5');

  // The other server, with its older copy, and one that starts.
  for (const server of [first, await newServer()]) {
    const {value, bytes} = await sizeOf(server.allAlbums);
    expect(Object.keys(value)).toHaveLength(600);
    expect([value['new-one'].year, value['album-3'].year, value['album-5']]).toEqual([1982, 1991, undefined]);
    expect(bytes).toBeLessThan(4000);
  }
});

it('still answers when the cache has forgotten', async () => {
  await (await newServer()).allAlbums();
  cache.clear();
  expect(Object.keys(await (await newServer()).allAlbums())).toHaveLength(600);
});

it('reads the similar artists of an artist once, and finds one stored later', async () => {
  hashes.set('retrospin:similar', new Map([['Can', JSON.stringify([['Neu!', 1]])]]));
  const server = await newServer();
  expect(await server.storedSimilar(['Can', 'Faust'])).toEqual({Can: [['Neu!', 1]]});
  hashes.get('retrospin:similar')!.set('Faust', JSON.stringify([['Can', 0.8]]));
  expect((await server.storedSimilar(['Can', 'Faust'])).Faust).toEqual([['Can', 0.8]]);
  const {bytes} = await sizeOf(async () => (await newServer()).storedSimilar(['Can', 'Faust']));
  expect(bytes).toBe(0);
});

it('reads the collection again only once it has changed', async () => {
  const records = Array.from({length: 177}, (_, index) => ({key: `record-${index}`, note: 'x'.repeat(400)}));
  const first = await newServer();
  await first.keepOwned({records, readAt: '2026-12-23'} as never);
  const second = await newServer();
  const again = await sizeOf(second.keptOwned);
  expect(again.value?.records).toHaveLength(177);
  expect(again.bytes).toBeLessThan(200);
  await first.keepOwned({records: records.slice(1), readAt: '2026-12-24'} as never);
  expect((await second.keptOwned())?.records).toHaveLength(176);
});
