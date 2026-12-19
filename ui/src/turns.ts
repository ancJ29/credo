import {
  type DeliveryRequest,
  type FlowConfig,
  isTurnOf,
  type Order,
  setsTurns,
} from '@credo/shared';
import type { PageProps } from './page';
import { mineOf, useStaff } from './sees';

/**
 * Whose turn it is, as the page reads it: whether the company names a turn at any status (`on`; the staff's copy is
 * read only then, so a company that sets none pays nothing), the viewer's department (none for a person with none, and
 * for the owner, who is no person), and whether an
 * order, or its waiting delivery, is the turn of the viewer's department.
 */
export function useTurns(page: PageProps, flow: FlowConfig) {
  const on = setsTurns(flow);
  const { data } = useStaff(page, { enabled: on });
  const department = mineOf(data?.people ?? [], page.user)?.employee.department?.id ?? null;
  return {
    on,
    /** Whether the viewer has anything to see of turns: the company names one and the viewer has a department. */
    mine: on && department !== null,
    /** Whether it is the viewer's department's turn on an order, given the delivery it waits on where that is read. */
    isMine: (order: Order, delivery?: DeliveryRequest | null) =>
      on && isTurnOf(flow, department, order, delivery),
  };
}
