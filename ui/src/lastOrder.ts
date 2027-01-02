import { customerIdOf, newestOrdersFirst, type OrderDoc } from '@credo/shared';

/**
 * The order a new one for a customer may start from: the newest of theirs, confirmed or delivered, that holds a product
 * still `sold`, over `days` given newest first, each its orders or none where it is not read. `unread` names the first
 * day not read that stands before any such order, since a newer one may be in it: an older one is never given over it.
 * Null where every day is read and none holds one.
 */
export function lastOrder(
  days: readonly (readonly OrderDoc[] | undefined)[],
  customerId: string,
  sold: ReadonlySet<string>,
): { order: OrderDoc } | { unread: number } | null {
  for (const [at, orders] of days.entries()) {
    if (!orders) return { unread: at };
    const [order] = orders
      .filter(
        ({ record }) =>
          (record.state === 'confirmed' || record.state === 'fulfilled') &&
          customerIdOf(record.customer) === customerId &&
          record.lines.some((line) => sold.has(line.productId)),
      )
      .sort((a, b) => newestOrdersFirst(a.record, b.record));
    if (order) return { order };
  }
  return null;
}
