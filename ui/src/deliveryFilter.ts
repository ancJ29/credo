import {
  customerIdOf,
  type DeliveryRequest,
  FLOW_KINDS,
  type FlowConfig,
  statusOf,
} from '@credo/shared';
import { readState, textOf, writeState } from './addressState';
import type { KeptList, ListKeep } from './listKeep';
import { type SearchCriteria, searchCriteriaOf, searchParamsOf } from './listSearch';
import type { ListStateSetup } from './useListState';

/** The customer choice that names the walk-in buyers ("Khách lẻ"): a value no customer's id can be, as ids are letters, digits and dashes. */
export const NOTE_WALK_IN = '*walk-in';

/** The plain address keys the delivery notes' days are written under: they stand beside `f`, so a narrowing keeps the days and a change of days keeps the narrowing. */
export const NOTE_DAY_KEYS = ['day', 'to'] as const;

/** What narrows the delivery notes list: the search's (the words), then the statuses of the `request` kind (their keys, any of them keeps a note; none is every one), the driver (an id, none is every driver) and the customer (an id, `NOTE_WALK_IN`, none is every customer). */
export type DeliveryCriteria = SearchCriteria & {
  status: string[];
  driver: string;
  customer: string;
};

/** The statuses a state's `s` holds: a text is the one status, a list several; anything else is none. */
const statusesOf = (part: unknown): string[] =>
  Array.isArray(part)
    ? part.filter((one): one is string => typeof one === 'string' && one !== '')
    : [textOf(part) ?? ''].filter((one) => one !== '');

/** The criteria an address holds in its `f` (`s` the statuses, `r` the driver, `c` the customer, with the search's keys beside them); anything it does not name, or names wrongly, is not set. */
export function deliveryCriteriaOf(params: URLSearchParams): DeliveryCriteria {
  const state = readState(params);
  return {
    ...searchCriteriaOf(params),
    status: statusesOf(state.s),
    driver: textOf(state.r) ?? '',
    customer: textOf(state.c) ?? '',
  };
}

/** The address for criteria: one `f` holding what is set, so a list with nothing set has a bare address. */
export function deliveryParamsOf(criteria: DeliveryCriteria): URLSearchParams {
  const state = readState(searchParamsOf(criteria));
  const [first, ...more] = criteria.status;
  if (first !== undefined) state.s = more.length > 0 ? criteria.status : first;
  if (criteria.driver) state.r = criteria.driver;
  if (criteria.customer) state.c = criteria.customer;
  return writeState(state);
}

/** The state an address holds, as `f` holds it: `{}` where nothing is set. */
export const deliveryStateOf = (params: URLSearchParams) =>
  readState(deliveryParamsOf(deliveryCriteriaOf(params)));

/** What `useListState` takes for the delivery notes list: its days (`day`, `to`) are carried through every write. */
export const deliverySetup = (
  keep: ListKeep | undefined,
  list: KeptList,
): ListStateSetup<DeliveryCriteria> => ({
  keep,
  list,
  criteriaOf: deliveryCriteriaOf,
  paramsOf: deliveryParamsOf,
  stateOf: deliveryStateOf,
  plain: NOTE_DAY_KEYS,
});

/** The criteria "Bỏ lọc" clears besides the words. */
export const DELIVERY_CLEARED = {
  status: [] as string[],
  driver: '',
  customer: '',
} as const;

/** Whether a note is kept by the status, driver and customer filters. */
export function keepsNote(
  note: DeliveryRequest,
  criteria: DeliveryCriteria,
  flow: FlowConfig,
): boolean {
  if (
    criteria.status.length > 0 &&
    !criteria.status.includes(statusOf(FLOW_KINDS, flow, 'request', note))
  ) {
    return false;
  }
  if (criteria.driver !== '' && note.driver.id !== criteria.driver) return false;
  return (
    criteria.customer === '' || (customerIdOf(note.customer) ?? NOTE_WALK_IN) === criteria.customer
  );
}
