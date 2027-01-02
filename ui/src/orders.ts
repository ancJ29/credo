import {
  addDays,
  asShown,
  dayCopy,
  type DeliveryDoc,
  type DeliveryRequest,
  madeOn,
  ORDER_AHEAD_DAYS,
  ORDER_LIST_DAYS,
  type OrderDoc,
} from '@credo/shared';
import dayjs from 'dayjs';
import { DAYS_KEPT, useCopies, useCopy, useSought } from './copies';
import type { PageProps } from './page';

/** The most weeks the orders' list opens with: those whose days the browser keeps, so that however far back it was last
 * read, opening it asks for no more days than that at once. */
export const MOST_WEEKS = DAYS_KEPT.orders / ORDER_LIST_DAYS;

/** The weeks the orders' list and the home open with: those this device kept (1 where none, or an unreadable value, is
 * kept), and two at least where the company counts what it owes (`owed`, its setting `owedLate`), since orders are read
 * by the day they were written and one owed for a week or more would fall out of sight. */
export function keptWeeks(lists: PageProps['lists'], owed = false) {
  const weeks = lists?.read('orderWeeks')?.['weeks'];
  const kept =
    typeof weeks === 'number' && Number.isInteger(weeks) && weeks >= 1
      ? Math.min(weeks, MOST_WEEKS)
      : 1;
  return Math.max(owed ? 2 : 1, kept);
}

/** The weeks the orders' list must read for the orders dated from `first` on to be among them: an order dated `first` was typed in no earlier than `ORDER_AHEAD_DAYS` before it, so that day is the oldest to read. At least 1, at most `MOST_WEEKS`. */
export function weeksReaching(first: string, today: string) {
  const behind = dayjs(addDays(today, 1)).diff(dayjs(addDays(first, -ORDER_AHEAD_DAYS)), 'day');
  return Math.min(MOST_WEEKS, Math.max(1, Math.ceil(behind / ORDER_LIST_DAYS)));
}

/** The first day the orders' list reaches back to, `weeksReaching` being `MOST_WEEKS` for it: the oldest day an order can be dated and still be read. */
export const firstDayReached = (today: string) =>
  addDays(today, 1 + ORDER_AHEAD_DAYS - MOST_WEEKS * ORDER_LIST_DAYS);

/** What the orders' pages draw, from the days the device holds: an order is kept in its own day, its
 * request in the request's, and the two are put together here as the server puts them (`asShown`).
 *
 * These orders as everyone is shown them. A request's day is read only for an order still confirmed, since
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
  const read = new Map(days.map((day, at) => [day, requests.held[at]?.records]));
  /** The delivery each confirmed order waits on, where its day is read: what its turn is read from beside the order's own. */
  const lives = new Map<string, DeliveryRequest>();
  /** The same delivery with its version, for an act on it from the order's page. */
  const liveDocs = new Map<string, DeliveryDoc>();
  return {
    lives,
    liveDocs,
    checkFailed: requests.heldFailed,
    refresh: requests.refresh,
    docs: docs.map((doc): OrderDoc => {
      const { request } = doc.record;
      const held = request && read.get(madeOn(request.id) as string);
      if (!held) return doc;
      const found = held.find(({ record }) => record.id === request.id);
      const live = found?.record;
      if (found?.record.state === 'waiting') {
        lives.set(doc.record.id, found.record);
        liveDocs.set(doc.record.id, found);
      }
      return { ...doc, record: asShown(doc.record, live) };
    }),
  };
}

/** The orders of the last `weeks` weeks ending today, newest first, from a copy of each day, and of tomorrow with the
 * first week: a device a day ahead files an order under tomorrow (a day ahead is accepted), and no one else would
 * see it until then. A week is drawn once each of its days has answered, so a week added leaves those above it
 * drawn: `data` is null until the newest is, and `settled` says that every one is. A day that could not be read is
 * left out, which `checkFailed` says; only where no day is held does the list fail. `named` is a day a typed code names: where
 * it is before the weeks shown it is read beside them, its orders after theirs, and `seeking` says it is being read. */
export function useOrders(
  page: PageProps,
  weeks: number,
  named?: string,
  { enabled = true }: { enabled?: boolean } = {},
) {
  const today = page.today();
  const days = useCopies(
    enabled
      ? Array.from({ length: weeks * ORDER_LIST_DAYS + 1 }, (_, back) =>
          dayCopy('orders', addDays(today, 1 - back)),
        )
      : [],
    page,
  );
  // The copies of a week, the first with tomorrow before it.
  const from = (week: number) => (week === 0 ? 0 : week * ORDER_LIST_DAYS + 1);
  const weekOf = (week: number) => days.held.slice(from(week), (week + 1) * ORDER_LIST_DAYS + 1);
  const missedOf = (week: number) =>
    days.missed.slice(from(week), (week + 1) * ORDER_LIST_DAYS + 1);
  const answered = Array.from({ length: weeks }, (_, week) => week).filter((week) =>
    weekOf(week).every((day, at) => day || missedOf(week)[at]),
  );
  const held = answered.flatMap((week) => weekOf(week).flatMap((day) => day?.records ?? []));
  // The days of the weeks drawn that were read, tomorrow not counted: a day that could not be is no day the list can speak for.
  const read =
    answered.flatMap((week) => weekOf(week).filter(Boolean)).length -
    (answered.includes(0) && days.held[0] ? 1 : 0);
  const drawn = answered.includes(0) && read > 0;
  // Beyond the weeks drawn, not the weeks asked for: a week is drawn once its seven days answer, so a day inside a week still
  // being read is held by its own read until the week is drawn.
  const reached = answered.findIndex((week, at) => week !== at);
  const drawnWeeks = reached === -1 ? answered.length : reached;
  const beyond = named !== undefined && named < addDays(today, 1 - drawnWeeks * ORDER_LIST_DAYS);
  const far = useCopies(beyond ? [dayCopy('orders', named)] : [], page);
  const { docs, checkFailed } = useShown(
    page,
    drawn ? [...held, ...(far.held[0]?.records ?? [])] : [],
  );
  return {
    status: drawn ? ('ready' as const) : days.status,
    data: drawn ? docs.map(({ record }) => record) : null,
    /** The memos that stand beside an order, by its id. */
    memos: new Map(docs.map(({ record, memos }) => [record.id, memos])),
    /** The first day of the weeks drawn: how far back the list and its search speak for. */
    since: addDays(today, 1 - drawnWeeks * ORDER_LIST_DAYS),
    /** A week asked for is still being read. */
    reading: drawnWeeks < weeks,
    /** The day a typed code names is being read. */
    seeking: drawn && far.status === 'loading' && !far.paused,
    settled: days.status === 'ready',
    checkFailed: days.heldFailed || far.heldFailed || checkFailed,
    /** A day that was never read and could not be now is left out of the list; said only above a list that is drawn. */
    dayMissed: (days.dayMissed || far.dayMissed) && drawn,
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
    /** The delivery the order waits on with its version, where its day is read. */
    live: doc ? shown.liveDocs.get(doc.record.id) : undefined,
    /** Checks the order's day and its request's now; ends when the order's does. */
    check: () => {
      shown.refresh();
      return copy.check();
    },
  };
}
