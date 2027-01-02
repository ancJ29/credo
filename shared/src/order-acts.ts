import {
  awaitsOffice,
  awaitsOutside,
  mayCancel,
  mayCancelRest,
  mayGive,
  mayGoOutside,
  mayReopen,
  type Order,
} from './orders';
import { goesOutsideNow } from './goods-count';
import { givesNow } from './orders-flow';
import type { FlowConfig } from './flow-config';
import type { Press } from './presses';

// The acts an order's page offers by where the order stands, one list the page and the tests read. A company's own steps
// are not here: they are the flow's moves (`movesFrom`). The words, icons and order of the presses are the page's.

export type OfferedAct =
  | 'confirm'
  | 'give'
  | 'reopen'
  | 'counter'
  | 'carrier'
  | 'carrierDelivered'
  | 'officeDelivered'
  | 'cancel'
  | 'cancelRest';

/** What of an order says which acts it offers. */
export type ActedOrder = Pick<
  Order,
  'state' | 'request' | 'outside' | 'goods' | 'returning' | 'delivered' | 'count'
>;

/** Each act with the press it asks of a person and the rule of the order it needs. */
export const ORDER_ACTS: Readonly<
  Record<OfferedAct, { press: Press; rule: (order: ActedOrder) => boolean }>
> = {
  confirm: { press: { press: 'confirm' }, rule: (order) => order.state === 'draft' },
  give: { press: { press: 'send' }, rule: mayGive },
  reopen: { press: { press: 'reopen' }, rule: mayReopen },
  counter: { press: { press: 'outside', how: 'counter' }, rule: mayGoOutside },
  carrier: { press: { press: 'outside', how: 'carrier' }, rule: mayGoOutside },
  carrierDelivered: { press: { press: 'outsideDone' }, rule: awaitsOutside },
  officeDelivered: { press: { press: 'delivered' }, rule: awaitsOffice },
  cancel: { press: { press: 'cancel' }, rule: mayCancel },
  cancelRest: { press: { press: 'cancel' }, rule: mayCancelRest },
};

/** The acts that hand an order over outside: over the counter or to a carrier. */
const OUTSIDE: readonly OfferedAct[] = ['counter', 'carrier'];

/** The acts offered on an order to a person who `may` make these presses, under the company's `flow`: no give from a
 * step it does not give from (`givesNow`), and nothing outside while goods are short (`goesOutsideNow`). */
export const orderActs = (
  order: ActedOrder & { status?: string | undefined },
  may: (press: Press) => boolean,
  flow?: FlowConfig,
): Set<OfferedAct> => {
  const gives = !flow || givesNow(flow, order as unknown as Order);
  const goesOutside = !flow || goesOutsideNow(flow, order as unknown as Order);
  return new Set(
    (Object.keys(ORDER_ACTS) as OfferedAct[]).filter(
      (act) =>
        ORDER_ACTS[act].rule(order) &&
        (gives || act !== 'give') &&
        (goesOutside || !OUTSIDE.includes(act)) &&
        may(ORDER_ACTS[act].press),
    ),
  );
};
