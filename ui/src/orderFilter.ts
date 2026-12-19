import {
  addDays,
  FLOW_KINDS,
  type FlowConfig,
  type Order,
  orderOpen,
  statusOf,
} from '@credo/shared';
import { readState, textOf, writeState } from './addressState';
import { isLate } from './deliveryMarks';
import type { KeptList, ListKeep } from './listKeep';
import { type SearchCriteria, searchCriteriaOf, searchParamsOf } from './listSearch';
import type { ListStateSetup } from './useListState';

/** The delivery days the orders' filter names: late, today, tomorrow, or no day yet (a confirmed order with no live delivery). */
export const ORDER_DAYS = ['late', 'today', 'tomorrow', 'none'] as const;
export type OrderDay = (typeof ORDER_DAYS)[number];

/** The status the orders' filter chooses for "Cần bạn xử lý" (the orders in the viewer's department's turn): a value no status key can be, as keys are letters, digits and dashes. */
export const ORDER_TURN = '*turn';

/** What narrows the orders' list: the staff list's (the words, the page, the size), then the status (its key, none is every one), the delivery day (none is every day) and whether only the urgent show. */
export type OrderCriteria = SearchCriteria & {
  status: string;
  day: OrderDay | '';
  urgent: boolean;
};

/** The criteria an address holds in its `f` (`s` the status, `d` the day, `u` only the urgent, with the staff list's keys beside them); anything it does not name, or names wrongly, is not set. */
export function orderCriteriaOf(params: URLSearchParams): OrderCriteria {
  const state = readState(params);
  const day = ORDER_DAYS.find((one) => one === state.d);
  return {
    ...searchCriteriaOf(params),
    status: textOf(state.s) ?? '',
    day: day ?? '',
    urgent: state.u === 1,
  };
}

/** The address for criteria: one `f` holding what is set, so a list with nothing set has a bare address. */
export function orderParamsOf(criteria: OrderCriteria): URLSearchParams {
  const state = readState(searchParamsOf(criteria));
  if (criteria.status) state.s = criteria.status;
  if (criteria.day) state.d = criteria.day;
  if (criteria.urgent) state.u = 1;
  return writeState(state);
}

/** The state an address holds, as `f` holds it: `{}` where nothing is set. */
export const orderStateOf = (params: URLSearchParams) =>
  readState(orderParamsOf(orderCriteriaOf(params)));

/** What `useListState` takes for the orders' list. */
export const orderSetup = (
  keep: ListKeep | undefined,
  list: KeptList,
): ListStateSetup<OrderCriteria> => ({
  keep,
  list,
  criteriaOf: orderCriteriaOf,
  paramsOf: orderParamsOf,
  stateOf: orderStateOf,
});

/** The criteria "Bỏ lọc" clears besides the words. */
export const ORDER_CLEARED = { status: '', day: '', urgent: false } as const;

/** The delivery an order stands on while it waits: its link, only while the order is confirmed. */
const waitingLink = (order: Order) => (order.state === 'confirmed' ? order.request : null);

/** Whether an order is late: its waiting delivery's day is before today. */
export const orderIsLate = (order: Order, today: string) => isLate(waitingLink(order), today);

/** Whether an order is urgent: a person marked it so, and it is not finished (as shown). */
export const orderIsUrgent = (order: Order) => order.urgent === true && orderOpen(order);

/** Whether an order is kept by the status, the day and the urgent filters, today being `today`. `mine` says whether an order is the viewer's department's turn, which the status "Cần bạn xử lý" (`ORDER_TURN`) keeps. */
export function keepsOrder(
  order: Order,
  criteria: OrderCriteria,
  flow: FlowConfig,
  today: string,
  mine: (order: Order) => boolean = () => false,
): boolean {
  if (criteria.status === ORDER_TURN) {
    if (!mine(order)) return false;
  } else if (criteria.status && statusOf(FLOW_KINDS, flow, 'order', order) !== criteria.status) {
    return false;
  }
  if (criteria.urgent && !orderIsUrgent(order)) return false;
  const day = order.request?.day;
  switch (criteria.day) {
    case 'late':
      return orderIsLate(order, today);
    case 'today':
      return day === today;
    case 'tomorrow':
      return day === addDays(today, 1);
    case 'none':
      return order.state === 'confirmed' && order.request === null;
    default:
      return true;
  }
}
