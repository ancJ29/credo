import {
  addDays,
  customerIdOf,
  FLOW_KINDS,
  type FlowConfig,
  isWalkIn,
  type Order,
  orderDayOf,
  orderOpen,
  PAYMENT_STATES,
  type PaymentState,
  paymentStateShown,
  paymentStateOf,
  statusOf,
} from '@credo/shared';
import { readState, textOf, writeState } from './addressState';
import type { DayRange } from './dayPresets';
import { isLate } from './deliveryMarks';
import type { KeptList, ListKeep } from './listKeep';
import { type SearchCriteria, searchCriteriaOf, searchParamsOf } from './listSearch';
import type { ListStateSetup } from './useListState';

/** The status the orders' filter chooses for "Cần bạn xử lý" (the orders in the viewer's department's turn): a value no status key can be, as keys are letters, digits and dashes. */
export const ORDER_TURN = '*turn';

/** The customer the orders' filter chooses for the walk-in buyers ("Khách lẻ"): a value no customer id can be, as ids are letters, digits and dashes. */
export const ORDER_WALK_IN = '*walk-in';

/** How an order reached its customer: the company's own delivery (an order with a note), or, with none, how it left outside. */
export const ORDER_WAYS = ['company', 'counter', 'carrier'] as const;
export type OrderWay = (typeof ORDER_WAYS)[number];

/** The ranges of days the orders' filter holds: the order's own date, the day of its delivery note, its planned delivery day. */
const ORDER_RANGES = ['ordered', 'delivery', 'planned'] as const;
export type OrderRange = (typeof ORDER_RANGES)[number];

/** What narrows the orders' list: the staff list's (the words, the page, the size), then the statuses (their keys, any of them keeps an order; none is every one), the driver (an id), the customer (an id, or `ORDER_WALK_IN`), the way it was delivered, the switches (late, no delivery note yet, only the urgent), the payment states and the three ranges of days (none is every day). */
export type OrderCriteria = SearchCriteria & {
  status: string[];
  driver: string;
  customer: string;
  way: OrderWay | '';
  late: boolean;
  none: boolean;
  urgent: boolean;
  /** The payment states kept (any of them keeps an order; none is every one). */
  payment: PaymentState[];
  ordered: DayRange | null;
  delivery: DayRange | null;
  planned: DayRange | null;
};

/** The address key of each range in `f`. */
const RANGE_KEYS = { ordered: 'o', delivery: 'y', planned: 'e' } as const;

/** The statuses a state's `s` holds: a text is the one status (an old address), a list of texts several; anything else is none. */
const statusesOf = (part: unknown): string[] =>
  Array.isArray(part)
    ? part.filter((one): one is string => typeof one === 'string' && one !== '')
    : [textOf(part) ?? ''].filter((one) => one !== '');

/** The payment states a state's `p` holds: a text is the one, a list several; anything that is no state is left out. */
const paymentsOf = (part: unknown): PaymentState[] =>
  (Array.isArray(part) ? part : [textOf(part)]).filter((one): one is PaymentState =>
    PAYMENT_STATES.some((state) => state === one),
  );

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The range a state's part holds, written `day..to` (the first day not after the last); anything else is none. */
function rangeOf(part: unknown): DayRange | null {
  const [day, to, ...rest] = (textOf(part) ?? '').split('..');
  return rest.length === 0 &&
    day !== undefined &&
    to !== undefined &&
    DAY.test(day) &&
    DAY.test(to) &&
    day <= to
    ? { day, to }
    : null;
}

/** The criteria an address holds in its `f` (`s` the status, or a list of several, `v` the driver, `c` the customer, `h` the way, `l` late, `n` no note yet, `u` only the urgent, `p` the payment, `o`, `y` and `e` the ranges, with the staff list's keys beside them); anything it does not name, or names wrongly, is not set. An old link's `d` (`today`, `tomorrow`, `late`, `none`) still reads, `today` and `tomorrow` as the delivery range of that day where `today` is given. */
export function orderCriteriaOf(params: URLSearchParams, today?: string): OrderCriteria {
  const state = readState(params);
  const way = ORDER_WAYS.find((one) => one === state.h);
  const old = textOf(state.d);
  const oldDay =
    today !== undefined && (old === 'today' || old === 'tomorrow')
      ? {
          day: addDays(today, old === 'today' ? 0 : 1),
          to: addDays(today, old === 'today' ? 0 : 1),
        }
      : null;
  return {
    ...searchCriteriaOf(params),
    status: statusesOf(state.s),
    driver: textOf(state.v) ?? '',
    customer: textOf(state.c) ?? '',
    way: way ?? '',
    late: state.l === 1 || old === 'late',
    none: state.n === 1 || old === 'none',
    urgent: state.u === 1,
    payment: paymentsOf(state.p),
    ordered: rangeOf(state.o),
    delivery: rangeOf(state.y) ?? oldDay,
    planned: rangeOf(state.e),
  };
}

/** The address for criteria: one `f` holding what is set, so a list with nothing set has a bare address. */
export function orderParamsOf(criteria: OrderCriteria): URLSearchParams {
  const state = readState(searchParamsOf(criteria));
  const [first, ...more] = criteria.status;
  if (first !== undefined) state.s = more.length > 0 ? criteria.status : first;
  if (criteria.driver) state.v = criteria.driver;
  if (criteria.customer) state.c = criteria.customer;
  if (criteria.way) state.h = criteria.way;
  if (criteria.late) state.l = 1;
  if (criteria.none) state.n = 1;
  if (criteria.urgent) state.u = 1;
  const [paid, ...others] = criteria.payment;
  if (paid !== undefined) state.p = others.length > 0 ? criteria.payment : paid;
  for (const key of ORDER_RANGES) {
    const range = criteria[key];
    if (range) state[RANGE_KEYS[key]] = `${range.day}..${range.to}`;
  }
  return writeState(state);
}

/** The state an address holds, as `f` holds it: `{}` where nothing is set. */
export const orderStateOf = (params: URLSearchParams, today?: string) =>
  readState(orderParamsOf(orderCriteriaOf(params, today)));

/** What `useListState` takes for the orders' list. */
export const orderSetup = (
  keep: ListKeep | undefined,
  list: KeptList,
  today?: string,
): ListStateSetup<OrderCriteria> => ({
  keep,
  list,
  criteriaOf: (params) => orderCriteriaOf(params, today),
  paramsOf: orderParamsOf,
  stateOf: (params) => orderStateOf(params, today),
});

/** The criteria "Bỏ lọc" clears besides the words. */
export const ORDER_CLEARED = {
  status: [] as string[],
  driver: '',
  customer: '',
  way: '' as const,
  late: false,
  none: false,
  urgent: false,
  payment: [] as PaymentState[],
  ordered: null,
  delivery: null,
  planned: null,
} as const;

/** The delivery an order stands on while it waits: its link, only while the order is confirmed. */
const waitingLink = (order: Order) => (order.state === 'confirmed' ? order.request : null);

/** Whether an order is late: its waiting delivery's day is before today. */
export const orderIsLate = (order: Order, today: string) => isLate(waitingLink(order), today);

/** Whether an order is urgent: a person marked it so, and it is not finished (as shown). */
export const orderIsUrgent = (order: Order) => order.urgent === true && orderOpen(order);

/** How an order reached its customer: the company's own delivery where it has a note, else how it left outside; none for an order not yet sent. */
export const orderWayOf = (order: Order): OrderWay | null =>
  order.request ? 'company' : (order.outside?.how ?? null);

/** Whether a day is inside a range. */
const within = (day: string | undefined, { day: from, to }: DayRange) =>
  day !== undefined && day >= from && day <= to;

/** Whether an order is kept by the filters, today being `today`. `mine` says whether an order is the viewer's department's turn, which the status "Cần bạn xử lý" (`ORDER_TURN`) keeps. */
export function keepsOrder(
  order: Order,
  criteria: OrderCriteria,
  flow: FlowConfig,
  today: string,
  mine: (order: Order) => boolean = () => false,
): boolean {
  if (criteria.status.length > 0) {
    const own = statusOf(FLOW_KINDS, flow, 'order', order);
    const kept = criteria.status.some((one) => (one === ORDER_TURN ? mine(order) : one === own));
    if (!kept) return false;
  }
  if (criteria.urgent && !orderIsUrgent(order)) return false;
  if (criteria.late && !orderIsLate(order, today)) return false;
  if (criteria.none && !(order.state === 'confirmed' && order.request === null)) return false;
  if (criteria.payment.length > 0) {
    if (!paymentStateShown(order) || !criteria.payment.includes(paymentStateOf(order)))
      return false;
  }
  if (criteria.driver && order.request?.driver.id !== criteria.driver) return false;
  if (criteria.customer) {
    const own = isWalkIn(order.customer) ? ORDER_WALK_IN : customerIdOf(order.customer);
    if (own !== criteria.customer) return false;
  }
  if (criteria.way && orderWayOf(order) !== criteria.way) return false;
  if (criteria.ordered && !within(orderDayOf(order), criteria.ordered)) return false;
  if (criteria.delivery && !within(order.request?.day, criteria.delivery)) return false;
  if (criteria.planned && !within(order.deliverOn, criteria.planned)) return false;
  return true;
}
