import { addDays, dayCopy, ORDER_LIST_DAYS, type OrderDoc, type Product } from '@credo/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { COPIES, type CopyData, useCopies } from '../copies';
import { lastOrder } from '../lastOrder';
import { MOST_WEEKS } from '../orders';
import type { PageProps } from '../page';

/**
 * A customer's last order (`lastOrder`) over the weeks the orders' list can reach, tomorrow with the first; none asks
 * nothing (`customerId` null). The days in memory are read as they stand, with no call; a week's missing days are read
 * only where the walk stops at one of them, a week at a time, as the list reads its earlier weeks. A day that cannot be
 * read stays unread, and then no order is given.
 */
export function useLastOrder(
  page: PageProps,
  customerId: string | null,
  products: readonly Product[],
): OrderDoc | undefined {
  const client = useQueryClient();
  /** The days this asked for: those that were not in memory. */
  const [asked, setAsked] = useState<readonly string[]>([]);
  // its answers draw the page again
  useCopies(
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
  const found = lastOrder(
    days.map((day) => held.get(day)),
    customerId,
    new Set(products.map(({ id }) => id)),
  );
  if (found && 'unread' in found && !asked.includes(days[found.unread])) {
    // the first week holds tomorrow too
    const week = Math.max(0, Math.floor((found.unread - 1) / ORDER_LIST_DAYS));
    const missing = days
      .slice(week === 0 ? 0 : week * ORDER_LIST_DAYS + 1, (week + 1) * ORDER_LIST_DAYS + 1)
      .filter((day) => !held.get(day) && !asked.includes(day));
    setAsked([...asked, ...missing]);
  }
  return found && 'order' in found ? found.order : undefined;
}
