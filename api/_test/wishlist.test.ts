import {describe, expect, it} from 'vitest';
import {GET, POST} from '../wishlist.js';
import {fakeDiscogs, pressing} from './fake-discogs.js';

const records = [pressing(1, 'CAN', 'Tago Mago'), pressing(2, 'CAN', 'Tago Mago', {formats: ['CD']})];
const wanted = [{id: 1, added: '2026-12-01T10:00:00+00:00'}];

const ask = (token: string | null, body?: unknown) =>
  (body ? POST : GET)(
    new Request('https://rspin.test/api/wishlist', {
      headers: token ? {Authorization: `Bearer ${token}`} : {},
      ...(body ? {method: 'POST', body: JSON.stringify(body)} : {}),
    }),
  );

describe('/api/wishlist', () => {
  it('answers the owner only', async () => {
    const account = fakeDiscogs(records, wanted);
    for (const token of [null, 'visitor-token']) {
      expect((await ask(token)).status).toBe(403);
      expect((await ask(token, {add: {artist: 'CAN', title: 'Tago Mago'}})).status).toBe(403);
      expect((await ask(token, {remove: [1]})).status).toBe(403);
    }
    expect(account.writes).toEqual([]);
    expect(await (await ask('owner-token')).json()).toMatchObject({wishes: [{key: 'can|tago mago'}]});
  });

  it('adds on the format asked for, and takes off', async () => {
    const account = fakeDiscogs(records, wanted);
    const answer = await ask('owner-token', {add: {artist: 'CAN', title: 'Tago Mago'}, format: 'cd'});
    expect(await answer.json()).toMatchObject({wish: {pressings: [{id: 2, medium: 'cd'}]}});
    expect(await (await ask('owner-token', {remove: [1]})).json()).toEqual({removed: 1});
    expect(account.writes).toEqual(['PUT 2', 'DELETE 1']);
  });

  it('changes nothing for a request it does not understand', async () => {
    const account = fakeDiscogs(records, wanted);
    const tooMany = Array.from({length: 51}, (_, index) => index);
    for (const body of [
      {},
      {add: {artist: 'CAN'}},
      {add: {artist: ' ', title: 'x'}},
      {remove: ['1']},
      {remove: tooMany},
    ]) {
      expect((await ask('owner-token', body)).status).toBe(400);
    }
    expect(account.writes).toEqual([]);
  });
});
