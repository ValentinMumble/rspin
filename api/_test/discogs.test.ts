import {describe, expect, it} from 'vitest';
import {addWant, communityRating, ownedFrom, rateCopies, removeWants, wantlist} from '../_lib/discogs.js';
import {fakeDiscogs, pressing} from './fake-discogs.js';

const added = '2026-12-01T10:00:00+00:00';

describe('reading the collection', () => {
  it('keeps the best stars of the copies of a record, and all of its copies', () => {
    const copy = (id: number, title: string, rating: number) => ({
      ...{id, instance_id: id * 10, folder_id: 1},
      rating,
      date_added: added,
      basic_information: {title, year: 1971, artists: [{name: 'Can'}], formats: [{name: 'CD'}]},
    });
    const releases = [copy(1, 'Tago Mago', 5), copy(2, 'Tago Mago', 0), copy(3, 'Future Days', 0)];
    const owned = ownedFrom([{pagination: {pages: 1}, releases}]);
    expect(owned.map(({title, rating, copies}) => [title, rating, copies?.map(({instance}) => instance)])).toEqual([
      ['Tago Mago', 5, [10, 20]],
      ['Future Days', 0, [30]],
    ]);
  });

  it('stars every copy of a record', async () => {
    const account = fakeDiscogs([]);
    await rateCopies(
      [1, 2].map(id => ({id, instance: id * 10, folder: 1})),
      4,
    );
    expect(account.writes).toEqual([
      'POST 1/releases/1/instances/10 {"rating":4}',
      'POST 1/releases/2/instances/20 {"rating":4}',
    ]);
    await rateCopies([{id: 1, instance: 10, folder: 1}], 0);
    expect(account.writes.at(-1)).toBe('DELETE rating 1');
  });
});

describe('reading the wantlist', () => {
  it('makes one record of its pressings, from the oldest', async () => {
    fakeDiscogs(
      [
        pressing(1, 'CAN', 'Tago Mago', {year: 2011, formats: ['CD']}),
        pressing(2, 'Can', 'Tago Mago (Remastered)', {year: 1971}),
      ],
      [
        {id: 1, added},
        {id: 2, added: '2026-11-20T10:00:00+00:00'},
      ],
    );
    expect(await wantlist()).toEqual([
      expect.objectContaining({
        key: 'can|tago mago',
        year: 1971,
        addedAt: '2026-11-20T10:00:00.000Z',
        added: {cd: '2026-12-01T10:00:00.000Z', vinyl: '2026-11-20T10:00:00.000Z'},
        pressings: [
          {id: 1, medium: 'cd'},
          {id: 2, medium: 'vinyl'},
        ],
      }),
    ]);
  });

  it("drops Discogs' numbers and stars from names, and its own title for Led Zeppelin IV", async () => {
    fakeDiscogs(
      [
        pressing(1, 'Cluster (4)', 'Zuckerzeit'),
        pressing(2, 'Deux*', 'Decadence'),
        pressing(3, 'Led Zeppelin', 'Untitled'),
      ],
      [1, 2, 3].map(id => ({id, added})),
    );
    expect((await wantlist()).map(({artist, title}) => `${artist}: ${title}`)).toEqual([
      'Cluster: Zuckerzeit',
      'Deux: Decadence',
      'Led Zeppelin: Led Zeppelin IV',
    ]);
  });

  it('has no year when Discogs has none', async () => {
    fakeDiscogs([pressing(1, 'Cluster', 'Zuckerzeit', {year: 0})], [{id: 1, added}]);
    expect((await wantlist())[0].year).toBeNull();
  });

  it('reads every page', async () => {
    const records = Array.from({length: 230}, (_, index) => pressing(index + 1, 'Artist', `Record ${index + 1}`));
    fakeDiscogs(
      records,
      records.map(({id}) => ({id, added})),
    );
    expect(await wantlist()).toHaveLength(230);
  });
});

describe('adding a record', () => {
  const animals = [
    pressing(3, 'Pink Floyd', 'Animals', {have: 500}),
    pressing(4, 'Pink Floyd', 'Animals', {have: 900}),
    pressing(5, 'Pink Floyd', 'Animals', {have: 800, formats: ['Vinyl', 'CD']}),
    pressing(6, 'Pink Floyd', 'Animals', {have: 70, formats: ['CD']}),
    pressing(7, 'Pink Floyd', 'Meddle', {have: 999, master: 2}),
  ];

  it('adds its most owned pressing, and only that one', async () => {
    const account = fakeDiscogs(animals);
    const wish = await addWant('Pink Floyd', 'Animals', 'Vinyl');
    expect(account.writes).toEqual(['PUT 4']);
    expect(wish).toMatchObject({key: 'pink floyd|animals', pressings: [{id: 4, medium: 'vinyl'}]});
  });

  it('on CD, leaves out an LP with the CD in it', async () => {
    const account = fakeDiscogs(animals);
    await addWant('Pink Floyd', 'Animals', 'CD');
    expect(account.writes).toEqual(['PUT 6']);
  });

  it('says so and adds nothing when there is none', async () => {
    const account = fakeDiscogs([pressing(8, 'NEU!', 'NEU!')]);
    await expect(addWant('NEU!', 'NEU!', 'CD')).rejects.toMatchObject({
      status: 404,
      message: 'it does not have it on CD',
    });
    expect(account.writes).toEqual([]);
  });

  it('asks to wait when Discogs is busy', async () => {
    const account = fakeDiscogs(animals);
    account.busy = true;
    await expect(addWant('Pink Floyd', 'Animals', 'Vinyl')).rejects.toMatchObject({status: 503});
  });
});

describe('taking a record off', () => {
  it('takes off these pressings and no other', async () => {
    const account = fakeDiscogs(
      [
        pressing(1, 'CAN', 'Tago Mago'),
        pressing(2, 'CAN', 'Tago Mago', {formats: ['CD']}),
        pressing(3, 'CAN', 'Ege Bamyasi'),
      ],
      [1, 2, 3].map(id => ({id, added})),
    );
    await removeWants([1, 2]);
    expect(account.wants.map(({id}) => id)).toEqual([3]);
  });

  it('is fine with one that is already off', async () => {
    fakeDiscogs([]);
    await expect(removeWants([12])).resolves.toBeUndefined();
  });
});

describe('what members think', () => {
  it('is read from the pressing most of them own', async () => {
    fakeDiscogs([
      pressing(1, 'CAN', 'Tago Mago', {have: 10, rating: {average: 5, count: 2}}),
      pressing(2, 'CAN', 'Tago Mago', {have: 900, rating: {average: 4.62, count: 3820}}),
      pressing(3, 'CAN', 'Future Days', {have: 5000, rating: {average: 4.7, count: 9000}}),
      pressing(4, 'CAN', 'Landed', {master: 9, rating: {average: 0, count: 0}}),
    ]);
    expect(await communityRating('CAN', 'Tago Mago')).toEqual({rating: 4.62, votes: 3820});
    expect(await communityRating('CAN', 'Landed')).toBeNull();
    expect(await communityRating('CAN', 'Monster Movie')).toBeNull();
  });

  it('is read from the main pressing when the search only gives a rare one, or none', async () => {
    fakeDiscogs([
      pressing(1, 'Neil Young With Crazy Horse', 'Zuma', {buried: true, rating: {average: 4.5, count: 2000}}),
      pressing(2, 'Neil Young & Crazy Horse', 'Zuma', {have: 3, rating: {average: 3, count: 6}}),
      pressing(3, 'Eno*', 'Another Green World', {master: 2, buried: true, rating: {average: 4.6, count: 900}}),
    ]);
    expect(await communityRating('Neil Young & Crazy Horse', 'Zuma')).toEqual({rating: 4.5, votes: 2000});
    expect(await communityRating('Brian Eno', 'Another Green World')).toEqual({rating: 4.6, votes: 900});
  });
});
