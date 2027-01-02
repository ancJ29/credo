import { addDays, dayCopy, ORDER_LIST_DAYS, type OrderDoc, type Product } from '@credo/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { COPIES, type CopyData, useCopies } from '../copies';
import { customerOrders } from '../lastOrder';
import { MOST_WEEKS } from '../orders';
import type { PageProps } from '../page';

/**
 * A customer's orders a copy may be made of (`customerOrders`) over the weeks the orders' list can reach, tomorrow with
 * the first, until `want` are found; none asks nothing (`customerId` null). The days in memory are read as they stand,
 * with no call; a week's missing days are read only where the walk stops at one of them, a week at a time, as the list
 * reads its earlier weeks. A day that cannot be read stays unread (`failed`, and `retry` reads it again), and nothing
 * older than it is given.
 */
export function useCustomerOrders(
  page: PageProps,
  customerId: string | null,
  products: readonly Product[],
  { want, byMessage = false }: { want: number; byMessage?: boolean },
): { orders: OrderDoc[]; unread: number | null; failed: boolean; retry: () => void } | undefined {
  const client = useQueryClient();
  /** The days this asked for: those that were not in memory. */
  const [asked, setAsked] = useState<readonly string[]>([]);
  // its answers draw the page again
  const copies = useCopies(
    asked.map((day) => dayCopy('orders', day)),
    page,
  );
  if (customerId === null) return undefined;
  const today = page.today();
  const days = Array.from({ length: MOST_WEEKS * ORDER_LIST_DAYS + 1 }, (_, back) =>
    addDays(today, 1 - back),
  );
  const held = new Map(
    client
      .getQueriesData<CopyData['orders']>({ queryKey: COPIES.orders.key })
      .map(([key, data]) => [key.at(-1), data?.records]),
  );
  const { orders, unread } = customerOrders(
    days.map((day) => held.get(day)),
    customerId,
    new Set(products.map(({ id }) => id)),
    byMessage,
  );
  let failed = false;
  if (unread !== null && orders.length < want) {
    const at = asked.indexOf(days[unread]);
    if (at === -1) {
      // the first week holds tomorrow too
      const week = Math.max(0, Math.floor((unread - 1) / ORDER_LIST_DAYS));
      const missing = days
        .slice(week === 0 ? 0 : week * ORDER_LIST_DAYS + 1, (week + 1) * ORDER_LIST_DAYS + 1)
        .filter((day) => !held.get(day) && !asked.includes(day));
      setAsked([...asked, ...missing]);
    } else failed = copies.missed[at];
  }
  const retry = () =>
    asked
      .filter((_, at) => copies.missed[at])
      .forEach(
        (day) => void client.resetQueries({ queryKey: [...COPIES.orders.key, day], exact: true }),
      );
  return { orders, unread, failed, retry };
}

/** A customer's last order (`useCustomerOrders`, by its lines alone), for a new order's form. */
export const useLastOrder = (
  page: PageProps,
  customerId: string | null,
  products: readonly Product[],
): OrderDoc | undefined => useCustomerOrders(page, customerId, products, { want: 1 })?.orders[0];
