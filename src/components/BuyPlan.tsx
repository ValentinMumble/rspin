import {orderTotal, planTotal} from '../plan';
import type {BuyPlan as Plan, PlanCopy, Wish} from '../types';
import {Cover} from './Cover';

const euros = (amount: number) => new Intl.NumberFormat('en-IE', {style: 'currency', currency: 'EUR'}).format(amount);
const day = (date: string) => new Intl.DateTimeFormat('en-GB', {day: 'numeric', month: 'long'}).format(new Date(date));

/** The cheapest copy found of each record, a shop at a time, with what each order comes to. */
export function BuyPlan({plan, wishes}: {plan: Plan; wishes: Wish[]}) {
  const coverOf = (id: number) => wishes.find(({pressings}) => pressings?.some(one => one.id === id))?.cover ?? null;
  const rows = (copies: PlanCopy[]) => (
    <ul>
      {copies.map(copy => (
        <li key={copy.id}>
          <Cover src={coverOf(copy.id)} title={copy.title} />
          <a href={copy.url} target="_blank" rel="noreferrer">
            <b>{copy.title}</b>
            <span>
              {copy.artist} · {copy.medium === 'cd' ? 'CD' : 'Vinyl'}
              {copy.note && ` · ${copy.note}`}
            </span>
          </a>
          <span className="plan-price">
            {copy.euros === null ? 'None found' : euros(copy.euros)}
            {copy.delivery ? <small>+ {euros(copy.delivery)} delivery</small> : null}
          </span>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="buy-plan">
      <p className="plan-intro">
        {plan.orders.length > 0 && <b>About €{Math.round(planTotal(plan))} in all. </b>}
        Prices of {day(plan.checkedOn)}: used copies go fast, so check each one before you buy.
      </p>
      <div className="plan-orders">
        {plan.orders.map(order => (
          <section key={order.shop} className="shelf-card">
            <div className="shelf-card-top">
              <h3>{order.shop}</h3>
              <b className="plan-total">{euros(orderTotal(order))}</b>
            </div>
            {order.note && <p>{order.note}</p>}
            {rows(order.copies)}
          </section>
        ))}
        {plan.waiting.length > 0 && (
          <section className="shelf-card">
            <h3>Rare: worth waiting</h3>
            <p>The cheapest copy found of each, delivery included when it is known. Not in the total.</p>
            {rows(plan.waiting)}
          </section>
        )}
      </div>
    </div>
  );
}
