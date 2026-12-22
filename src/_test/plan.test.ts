import {describe, expect, it} from 'vitest';
import {orderTotal, planFor, planTotal} from '../plan';
import type {BuyPlan, PlanCopy, Wish} from '../types';

const copy = (id: number, euros: number | null, delivery?: number): PlanCopy => ({
  id,
  artist: 'Can',
  title: `Record ${id}`,
  medium: 'cd',
  euros,
  delivery,
  url: 'https://shop.test',
});
const wish = (id: number): Wish => ({
  key: `can|record ${id}`,
  artist: 'Can',
  title: `Record ${id}`,
  year: null,
  cover: null,
  addedAt: '',
  pressings: [{id, medium: 'cd'}],
});
const plan: BuyPlan = {
  checkedOn: '2026-12-22',
  orders: [
    {shop: 'Momox', delivery: 2, freeFrom: 19, copies: [copy(1, 10), copy(2, 9.5)]},
    {shop: 'Leboncoin', copies: [copy(3, 5, 3)]},
  ],
  waiting: [copy(4, null)],
};

describe('the buy plan', () => {
  it('adds each delivery, and drops the one that is free', () => {
    expect(plan.orders.map(orderTotal)).toEqual([19.5, 8]);
    expect(planTotal(plan)).toBe(27.5);
  });

  it('leaves out the records no longer wanted, and pays the delivery again under the free amount', () => {
    const left = planFor(plan, [wish(1), wish(4)]);
    expect(left?.orders.map(({shop}) => shop)).toEqual(['Momox']);
    expect(planTotal(left!)).toBe(12);
    expect(left?.waiting).toHaveLength(1);
  });

  it('is gone with its last record, and when there is none', () => {
    expect(planFor(plan, [wish(9)])).toBeNull();
    expect(planFor(null, [wish(1)])).toBeNull();
  });
});
