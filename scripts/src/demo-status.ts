/**
 * Which of the default flow's open steps a demo order stands at, and whether it has its delivery note yet: the one
 * rule the days around today (`demo-days.ts`) read.
 * Pure: a slot from 0 to 99 says it.
 */

/** The open steps of the default flow, in the order an order moves through them: Mới, Đã xác nhận, Có hàng, Đã gửi.
 * The last is the delivery note's: the order reads so once its driver has started. */
const OPEN_STEPS = ['confirmed', 'accepted', 'ready', 'shipped'] as const;
export type OpenStep = (typeof OPEN_STEPS)[number];

/** What an open demo order is: its step, whether a delivery note was made for it, and whether it is marked "Gấp". */
export type OpenFate = { status: OpenStep; given: boolean; urgent: boolean };

/** A slot below this holds an order not yet given a delivery note (at Mới, Đã xác nhận or Có hàng). */
export const UNGIVEN_SLOTS = 20;
/** A slot below this and not below `UNGIVEN_SLOTS` holds an order given its delivery note, waiting. */
export const OPEN_SLOTS = 70;

/** The fate of an open order's slot, below `OPEN_SLOTS`. A fifth of them are urgent. */
export function fateOfSlot(slot: number): OpenFate {
  const given = slot >= UNGIVEN_SLOTS;
  return { status: OPEN_STEPS[slot % (given ? 4 : 3)], given, urgent: slot % 5 === 0 };
}

/** The presses on the order that bring a confirmed order (at Mới) to a step: Đã xác nhận, then Có hàng. "Đã gửi"
 * is pressed on its delivery note (`started`). */
export const movesTo = (status: OpenStep): OpenStep[] =>
  OPEN_STEPS.slice(1, OPEN_STEPS.indexOf(status) + 1).filter((step) => !started(step));

/** Whether an order at this step has a delivery note its driver has started. */
export const started = (status: OpenStep): boolean => status === 'shipped';
