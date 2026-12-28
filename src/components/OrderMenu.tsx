interface Props<Order extends string> {
  order: Order;
  orders: readonly Order[];
  labels: Record<Order, {label: string}>;
  onOrder: (order: Order) => void;
}

export function OrderMenu<Order extends string>({order, orders, labels, onOrder}: Props<Order>) {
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
          {labels[key].label}
        </option>
      ))}
    </select>
  );
}
