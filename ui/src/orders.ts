import { addDays, asShown, dayCopy, madeOn, ORDER_LIST_DAYS, type OrderDoc } from '@credo/shared';
import { useCopies, useCopy, useSought } from './copies';
import type { PageProps } from './page';

/** What the orders' pages draw, from the days the device holds: an order is kept in its own day, its
 * request in the request's, and the two are put together here as the server puts them (`asShown`). */

/** These orders as everyone is shown them. A request's day is read only for an order still confirmed, since
 * any other says all there is to say; while that day is not read, the order is drawn as its own day holds it. */
function useShown(page: PageProps, docs: readonly OrderDoc[], { every = false } = {}) {
  const named = docs.flatMap(({ record: { state, request } }) =>
    state === 'confirmed' && request ? [madeOn(request.id) as string] : [],
  );
  const days = [...new Set(named)].sort();
  const requests = useCopies(
    days.map((day) => dayCopy('deliveries', day)),
    page,
    { every },
  );
  const read = new Map(
    days.map((day, at) => [day, requests.held[at]?.records.map(({ record }) => record)]),
  );
  return {
    checkFailed: requests.heldFailed,
    refresh: requests.refresh,
    docs: docs.map((doc): OrderDoc => {
      const { request } = doc.record;
      const held = request && read.get(madeOn(request.id) as string);
      if (!held) return doc;
      const live = held.find(({ id }) => id === request.id);
      return { ...doc, record: asShown(doc.record, live) };
    }),
  };
}

/** The orders of the last `weeks` weeks ending today, newest first, from a copy of each day. A week is drawn
 * once each of its seven days has answered, so a week added leaves those above it drawn: `data` is null until
 * the newest is, and `settled` says that every one is. A day that could not be read is left out, which
 * `checkFailed` says; only where no day is held does the list fail. */
export function useOrders(page: PageProps, weeks: number) {
  const today = page.today();
  const days = useCopies(
    Array.from({ length: weeks * ORDER_LIST_DAYS }, (_, back) =>
      dayCopy('orders', addDays(today, -back)),
    ),
    page,
  );
  const answered = Array.from({ length: weeks }, (_, week) => week * ORDER_LIST_DAYS).filter(
    (first) =>
      days.held
        .slice(first, first + ORDER_LIST_DAYS)
        .every((day, at) => day || days.missed[first + at]),
  );
  const held = answered.flatMap((first) =>
    days.held.slice(first, first + ORDER_LIST_DAYS).flatMap((day) => day?.records ?? []),
  );
  // The days of the weeks drawn that were read: a day that could not be is no day the list can speak for.
  const read = answered.flatMap((first) =>
    days.held.slice(first, first + ORDER_LIST_DAYS).filter(Boolean),
  ).length;
  const drawn = answered.includes(0) && read > 0;
  const { docs, checkFailed } = useShown(page, drawn ? held : []);
  return {
    status: drawn ? ('ready' as const) : days.status,
    data: drawn ? docs.map(({ record }) => record) : null,
    settled: days.status === 'ready',
    checkFailed: days.heldFailed || checkFailed,
    /** A day that was never read and could not be now is left out of the list; said only above a list that is drawn. */
    dayMissed: days.dayMissed && drawn,
    /** How many days the list was read from: an empty list speaks for these and no more. */
    read,
    reload: days.reload,
  };
}

/** One order with its version, from its day's copy, checked at each open with its request's. None, once
 * `status` is ready, is an order the day does not hold. */
export function useOrder(page: PageProps, id: string) {
  const copy = useCopy(dayCopy('orders', madeOn(id) as string), page, { every: true });
  const kept = copy.data?.records.find(({ record }) => record.id === id);
  const shown = useShown(page, kept ? [kept] : [], { every: true });
  const [doc = null] = shown.docs;
  return {
    ...copy,
    doc,
    status: useSought(copy, doc !== null),
    checkFailed: copy.checkFailed || (doc !== null && shown.checkFailed),
    /** Checks the order's day and its request's now; ends when the order's does. */
    check: () => {
      shown.refresh();
      return copy.check();
    },
  };
}
