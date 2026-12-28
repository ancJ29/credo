import {
  driverDay,
  type DeliveryRequest,
  FLOW_KINDS,
  type FlowConfig,
  leftOf,
  type Order,
  paymentShown,
  type Reconciliation,
  type UserView,
} from '@credo/shared';
import { flowRows } from './flowView';
import { mayDrive } from './nav';
import { sortedNotes } from './parts/NotesCard';
import {
  keepsOrder,
  ORDER_TURN,
  type OrderCriteria,
  orderCriteriaOf,
  orderParamsOf,
} from './orderFilter';

/** Which home a person has: a driver's (a person who is not the owner and may be named a driver, `mayDrive`: whatever else their rights are) or the owner's, which anyone else gets too, each of its blocks drawn only where that person may open what it opens. */
export const homeKindOf = (user: UserView): 'driver' | 'owner' =>
  !user.root && mayDrive(user) ? 'driver' : 'owner';

/** The rows of the owner's "Đơn hàng", most pressing first. */
const ORDER_ROWS = ['urgent', 'late', 'turn', 'none', 'draft', 'unpaid'] as const;
export type OrderRowKey = (typeof ORDER_ROWS)[number];

/** The statuses of the order kind that stand in a stage: its own and a company's named for it. */
const statusesIn = (flow: FlowConfig, stage: string) =>
  flowRows(FLOW_KINDS, flow, 'order')
    .filter((row) => row.stage === stage)
    .map(({ key }) => key);

/** The criteria of a row, set on the empty ones: the list opens with exactly these. */
export function rowCriteria(key: OrderRowKey, flow: FlowConfig): OrderCriteria {
  const empty = orderCriteriaOf(new URLSearchParams());
  switch (key) {
    case 'urgent':
      return { ...empty, urgent: true };
    case 'late':
      return { ...empty, late: true };
    case 'turn':
      return { ...empty, status: [ORDER_TURN] };
    case 'none':
      return { ...empty, none: true };
    case 'draft':
      return { ...empty, status: statusesIn(flow, 'draft') };
    case 'unpaid':
      return { ...empty, status: statusesIn(flow, 'fulfilled'), payment: ['unpaid', 'partial'] };
  }
}

/** One row of "Đơn hàng": how many orders its criteria keep, the list's address for them and, for the unpaid, what is left to take of them. */
export type OrderRow = { key: OrderRowKey; count: number; link: string; sum: number };

/**
 * The rows of "Đơn hàng" with something in them, from the orders read: each row's count is the orders the list's own judge
 * (`keepsOrder`) keeps with the row's criteria, so the number and the list it opens cannot disagree. "Đang xử lý" is only
 * where `turns` says the viewer has a department's turn, and "Chưa thu tiền" only where `prices` says the viewer sees them;
 * its sum is the orders' `leftOf` added up.
 */
export function orderRows(
  orders: readonly Order[],
  flow: FlowConfig,
  today: string,
  {
    turns,
    prices,
    mine,
    owed = false,
  }: {
    turns: boolean;
    prices: boolean;
    mine: (order: Order) => boolean;
    /** The company's setting `owedLate`. */
    owed?: boolean | undefined;
  },
): OrderRow[] {
  return ORDER_ROWS.flatMap((key) => {
    if ((key === 'turn' && !turns) || (key === 'unpaid' && !prices)) return [];
    const criteria = rowCriteria(key, flow);
    const kept = orders.filter((order) => keepsOrder(order, criteria, flow, today, mine, owed));
    if (kept.length === 0) return [];
    return [
      {
        key,
        count: kept.length,
        link: `/orders?${orderParamsOf(criteria).toString()}`,
        sum:
          key === 'unpaid'
            ? kept.filter(paymentShown).reduce((sum, order) => sum + leftOf(order), 0)
            : 0,
      },
    ];
  });
}

/** The money a set of waiting notes would collect: the notes as delivered, through `driverDay`, the one place a day's sum is made. */
const collectOf = (notes: readonly DeliveryRequest[], driverId: string) =>
  driverDay(
    notes.map((note) => ({ ...note, state: 'delivered' as const })),
    driverId,
  ).toCollect;

/** A driver's today, from what they carry (`useCarried`'s `earlier` and `today`): the next waiting note (late first, then urgent, then by number; `round`, where the company has a driver's round, puts the ones after the late in its order), the others, the sum still to collect on all of them, today's delivered notes and the cash they hold to hand in. */
export function carriedToday(
  { earlier, today }: { earlier: readonly DeliveryRequest[]; today: readonly DeliveryRequest[] },
  day: string,
  round?: (notes: readonly DeliveryRequest[]) => DeliveryRequest[],
) {
  // Every note carried is the person's own: their id is the one on the notes.
  const driverId = [...earlier, ...today][0]?.driver.id ?? '';
  const byRank = sortedNotes(
    [...earlier, ...today.filter((note) => note.state === 'waiting')],
    day,
  );
  const waiting = round ? round(byRank) : byRank;
  const delivered = today.filter((note) => note.state === 'delivered');
  const [next, ...rest] = waiting;
  return {
    next,
    rest,
    left: waiting.length,
    toCollect: collectOf(waiting, driverId),
    delivered: delivered.length,
    handIn: driverDay(today, driverId).toCollect,
  };
}

/** One driver's day on the owner's home. */
export type DriverRow = {
  driver: { id: string; name: string };
  notes: number;
  done: number;
  toCollect: number;
  /** Whether a delivered note holds a total, else there is no sum to draw. */
  collects: boolean;
  closed: Reconciliation | undefined;
};

/** The drivers who hold a note of `day`, in the order the notes are (by driver), each with their notes of the day and the day's figures (`driverDay`, the one place a day's sum is made). */
function driverDaysOf(records: readonly DeliveryRequest[], day: string) {
  const mine = records.filter((one) => one.day === day);
  const drivers = [...new Map(mine.map((one) => [one.driver.id, one.driver])).values()];
  return drivers.map((driver) => ({
    driver,
    notes: mine.filter((one) => one.driver.id === driver.id).length,
    figures: driverDay(mine, driver.id),
  }));
}

/** The drivers who hold a note of the day, in the order the notes are (by driver), each with how many notes, how many delivered, the cash to bring back (a closed day's own figure once closed) and the close. */
export function driversOf(
  records: readonly DeliveryRequest[],
  day: string,
  closed: readonly Reconciliation[],
): DriverRow[] {
  return driverDaysOf(records, day).map(({ driver, notes, figures }) => {
    const close = closed.find((one) => one.driver.id === driver.id);
    return {
      driver,
      notes,
      done: figures.delivered.length,
      toCollect: close?.toCollect ?? figures.toCollect,
      collects: figures.collects,
      closed: close,
    };
  });
}

/** A driver's delivered notes of an earlier day that no close holds. */
export type OpenDay = {
  day: string;
  driver: { id: string; name: string };
  toCollect: number;
  collects: boolean;
};

/** The driver-days among `days` (each with the closes read for it, none where its copy is not held) that delivered something and were never closed, the oldest day first. A day whose closes are not held is left out: no day is called open on a guess. */
export function openDaysOf(
  records: readonly DeliveryRequest[],
  days: readonly { day: string; closed: readonly Reconciliation[] | undefined }[],
): OpenDay[] {
  return days.flatMap(({ day, closed }) => {
    if (closed === undefined) return [];
    return driverDaysOf(records, day).flatMap(({ driver, figures }) =>
      figures.delivered.length > 0 && !closed.some((one) => one.driver.id === driver.id)
        ? [{ day, driver, toCollect: figures.toCollect, collects: figures.collects }]
        : [],
    );
  });
}
