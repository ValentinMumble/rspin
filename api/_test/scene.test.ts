import {describe, expect, it} from 'vitest';
import {SCENES} from '../../src/scenes.js';
import {detectScene, SCENE_KEYS} from '../_lib/scene.js';

const scene = (...names: string[]) => detectScene({album: names.map(name => ({name, weight: 100})), artist: []}, 2015);

describe('the scene of an album', () => {
  it('has a label and a color for every scene the server gives', () => {
    expect([...SCENE_KEYS].sort()).toEqual(Object.keys(SCENES).sort());
  });

  it('tells electronic, synth-pop and hip hop records apart', () => {
    expect(scene('deep house', 'electronic')).toBe('electronic');
    expect(scene('techno')).toBe('electronic');
    expect(scene('synth-pop', 'electronic')).toBe('newwave');
    expect(scene('garage rock')).toBe('indie');
    expect(scene('trip hop', 'electronic')).toBe('electronic');
    expect(scene('gangsta', 'hip hop')).toBe('hiphop');
    expect(scene('rap metal')).toBe('hard');
  });
});
