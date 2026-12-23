import {expect, it} from 'vitest';
import {wheelSteps} from '../wheel';

it('moves one record for each click of a mouse wheel, slow or fast, either way', () => {
  const stepsOf = wheelSteps();
  expect([stepsOf(4, 0), stepsOf(4, 200), stepsOf(120, 400), stepsOf(-4, 600)]).toEqual([1, 1, 1, -1]);
});

it('moves by distance on a trackpad', () => {
  const stepsOf = wheelSteps();
  const swipe = [1, 2, 5, 10, 15, 15, 12, 20, 10, 6, 3, 1];
  const steps = swipe.map((delta, place) => stepsOf(delta, place * 12));
  expect(steps.reduce((total, step) => total + step, 0)).toBe(2);
});
