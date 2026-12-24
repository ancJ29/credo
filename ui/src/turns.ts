import {
  type DeliveryRequest,
  FLOW_KINDS,
  type FlowConfig,
  isTurnOf,
  type Order,
  setsTurns,
  statusOf,
  statusTurn,
} from '@credo/shared';
import type { PageProps } from './page';
import { usePresses } from './presses';
import { mineOf, useStaff } from './sees';

/**
 * Whose turn it is, as the page reads it: an order whose next step has a list is its named people's; else the
 * department's the company names at the status of the order or of its delivery (`turn`). `on` is whether the
 * company says either (the staff's copy is read only then, so a company that says neither pays nothing).
 */
export function useTurns(page: PageProps, flow: FlowConfig) {
  const presses = usePresses(page);
  const turned = setsTurns(flow);
  const on = turned || presses.on;
  const { data } = useStaff(page, { enabled: on });
  const department = mineOf(data?.people ?? [], page.user)?.employee.department?.id ?? null;
  /** Whether it is the viewer's turn on an order, given the delivery it waits on where that is read. */
  const isMine = (order: Order, delivery?: DeliveryRequest | null) =>
    presses.nextNames(order) ?? (turned && isTurnOf(flow, department, order, delivery));
  return {
    on,
    /** Whether the viewer has anything to see of turns: a turn of their department's, or a list naming them. */
    mine: (turned && department !== null) || presses.namedSomewhere,
    isMine,
    /** Whether the viewer reads an order's mark away: who the next step names; else whoever's turn its status
     * is, and anybody where none is set. */
    reads: (order: Order) =>
      presses.nextNames(order) ??
      (statusTurn(flow, 'order', statusOf(FLOW_KINDS, flow, 'order', order)) === undefined ||
        isMine(order)),
  };
}
