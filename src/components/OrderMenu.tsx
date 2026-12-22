import {ORDERS, type Order} from '../wishes';

export function OrderMenu({order, orders, onOrder}: {order: Order; orders: Order[]; onOrder: (order: Order) => void}) {
  return (
    <select
      className="wishlist-order"
      aria-label="Sort by"
      title="Sort by"
      value={order}
      onChange={event => onOrder(event.target.value as Order)}
    >
      {orders.map(key => (
        <option key={key} value={key}>
          {ORDERS[key].label}
        </option>
      ))}
    </select>
  );
}
