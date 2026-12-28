import {expect, it} from 'vitest';
import {eachOnce} from '../_lib/musicbrainz.js';

it('gives an album once, and keeps other albums of the same name', () => {
  const albums = [
    {id: 'a', title: 'III', year: 2016},
    {id: 'b', title: 'III (Instrumentals)', year: 2016},
    {id: 'c', title: 'III', year: 2016},
    {id: 'd', title: 'Weezer (Blue Album)', year: 1994},
    {id: 'e', title: 'Weezer (Green Album)', year: 2001},
    {id: 'f', title: 'Fleetwood Mac', year: 1968},
    {id: 'g', title: 'Fleetwood Mac', year: 1975},
  ];
  expect(eachOnce(albums).map(({id}) => id)).toEqual(['a', 'b', 'd', 'e', 'f', 'g']);
});
