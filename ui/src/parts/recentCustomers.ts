import { type Customer, customerIdOf, type OrderDoc } from '@credo/shared';
import { useQueryClient } from '@tanstack/react-query';
import { ordersHeld } from '../copies';

const RECENT = 5;

/** The customers of the newest orders, their ids, the newest first: `orders` as `ordersHeld` gives them. A walk-in buyer and a customer the list no longer holds are passed over. */
export function recentCustomers(
  orders: readonly OrderDoc[],
  customers: readonly Pick<Customer, 'id'>[],
): string[] {
  const listed = new Set(customers.map(({ id }) => id));
  const found = new Set<string>();
  for (const { record } of orders) {
    const id = customerIdOf(record.customer);
    if (id !== null && listed.has(id)) found.add(id);
    if (found.size === RECENT) break;
  }
  return [...found];
}

/** The same, read from the orders the open app holds when it is called; it asks for nothing. */
export function useRecentCustomers(customers: readonly Pick<Customer, 'id'>[]) {
  const client = useQueryClient();
  return () => recentCustomers(ordersHeld(client), customers);
}
