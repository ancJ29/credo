import { customerIdOf, newestOrdersFirst, type Order, type OrderDoc } from '@credo/shared';

/** Whether a copy of an order with no line takes the customer's words, where the company takes orders by them
 * (`byMessage`); photos alone are not copied. */
export const wordsCopied = (record: Order, byMessage: boolean) =>
  byMessage && record.message?.text !== undefined;

/**
 * A customer's orders a copy may be made of, newest first, over `days` given newest first, each its orders or none where
 * it is not read: confirmed or delivered ones that hold a product still `sold` or, `byMessage`, no line but the
 * customer's words. It stops at the first day not read, `unread`, so that no order older than it is given: a newer one
 * may be in it. `unread` is null where every day is read.
 */
export function customerOrders(
  days: readonly (readonly OrderDoc[] | undefined)[],
  customerId: string,
  sold: ReadonlySet<string>,
  byMessage = false,
): { orders: OrderDoc[]; unread: number | null } {
  const found: OrderDoc[] = [];
  for (const [at, orders] of days.entries()) {
    if (!orders) return { orders: found, unread: at };
    found.push(
      ...orders
        .filter(
          ({ record }) =>
            (record.state === 'confirmed' || record.state === 'fulfilled') &&
            customerIdOf(record.customer) === customerId &&
            (record.lines.length === 0
              ? wordsCopied(record, byMessage)
              : record.lines.some((line) => sold.has(line.productId))),
        )
        .sort((a, b) => newestOrdersFirst(a.record, b.record)),
    );
  }
  return { orders: found, unread: null };
}

/**
 * The order a new one for a customer may start from: the newest of theirs (`customerOrders`, by lines alone). `unread`
 * names the first day not read that stands before any such order: an older one is never given over it. Null where every
 * day is read and none holds one.
 */
export function lastOrder(
  days: readonly (readonly OrderDoc[] | undefined)[],
  customerId: string,
  sold: ReadonlySet<string>,
): { order: OrderDoc } | { unread: number } | null {
  const {
    orders: [order],
    unread,
  } = customerOrders(days, customerId, sold);
  if (order) return { order };
  return unread === null ? null : { unread };
}
