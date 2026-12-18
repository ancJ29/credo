import {
  type DeliveryRequest,
  FLOW_KINDS,
  type FlowConfig,
  type FlowRecord,
  isTurnOf,
  type Order,
  setsTurns,
  statusOf,
  statusTurn,
} from '@credo/shared';
import type { PageProps } from './page';
import { mineOf, useStaff } from './sees';

/**
 * Whose turn it is, as the page reads it: whether the company names a turn at any status (`on`; the staff's copy is
 * read only then, so a company that sets none pays nothing), the viewer's department (none for a person with none, and
 * for the owner, who is no person), the colour slot of the department a record's status is the turn of, and whether an
 * order, or its waiting delivery, is the turn of the viewer's department.
 */
export function useTurns(page: PageProps, flow: FlowConfig) {
  const on = setsTurns(flow);
  const { data } = useStaff(page, { enabled: on });
  const departments = data?.setup.departments ?? [];
  const department = mineOf(data?.people ?? [], page.user)?.employee.department?.id ?? null;
  return {
    on,
    /** Whether the viewer has anything to see of turns: the company names one and the viewer has a department. */
    mine: on && department !== null,
    /** The colour slot of the department whose turn a record's status is; none where it names none or the department is gone. */
    slotOf: (kind: string, record: FlowRecord) => {
      if (!on) return undefined;
      const turn = statusTurn(flow, kind, statusOf(FLOW_KINDS, flow, kind, record));
      return departments.find(({ id }) => id === turn)?.colourSlot;
    },
    /** Whether it is the viewer's department's turn on an order, given the delivery it waits on where that is read. */
    isMine: (order: Order, delivery?: DeliveryRequest | null) =>
      on && isTurnOf(flow, department, order, delivery),
  };
}
