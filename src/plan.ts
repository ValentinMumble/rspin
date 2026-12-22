import type {BuyPlan, PlanOrder, Wish} from './types';

/** What a shop's order comes to, with its delivery: free from `freeFrom` euros of records, when it says so. */
export function orderTotal({copies, delivery = 0, freeFrom = Infinity}: PlanOrder) {
  const records = copies.reduce((sum, copy) => sum + (copy.euros ?? 0), 0);
  const each = copies.reduce((sum, copy) => sum + (copy.delivery ?? 0), 0);
  return records + each + (records >= freeFrom ? 0 : delivery);
}

export const planTotal = ({orders}: BuyPlan) => orders.reduce((sum, order) => sum + orderTotal(order), 0);

/** The plan without the records no longer wanted: bought, or taken off the wantlist. Null when none is left. */
export function planFor(plan: BuyPlan | null, wishes: Wish[]): BuyPlan | null {
  if (!plan) return null;
  const wanted = new Set(wishes.flatMap(({pressings}) => pressings?.map(({id}) => id) ?? []));
  const orders = plan.orders
    .map(order => ({...order, copies: order.copies.filter(({id}) => wanted.has(id))}))
    .filter(({copies}) => copies.length > 0);
  const waiting = plan.waiting.filter(({id}) => wanted.has(id));
  return orders.length + waiting.length > 0 ? {...plan, orders, waiting} : null;
}
