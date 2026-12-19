/**
 * Which of the default flow's open steps a demo order stands at, and whether it has its delivery note yet: the one
 * rule the local copy's days (`demo-days.ts`) and ridge's copies (`demo/`) both read, so both show the same story.
 * Pure: a slot from 0 to 99 says it, and a text hashes to a slot.
 */

/** The open steps of the default flow, in the order an order moves through them: Mới, Đã xác nhận, Có hàng, Đã gửi. */
export const OPEN_STEPS = ['confirmed', 'accepted', 'ready', 'shipped'] as const;
export type OpenStep = (typeof OPEN_STEPS)[number];

/** What an open demo order is: its step, whether a delivery note was made for it, and whether it is marked "Gấp". */
export type OpenFate = { status: OpenStep; given: boolean; urgent: boolean };

/** A slot below this holds an order not yet given a delivery note (at Mới, Đã xác nhận or Có hàng). */
export const UNGIVEN_SLOTS = 20;
/** A slot below this and not below `UNGIVEN_SLOTS` holds an order given its delivery note, waiting; the rest are
 * orders that run their course (delivered, cancelled, left a draft). */
export const OPEN_SLOTS = 70;

/** The fate of a slot, or null where the order runs its course. A fifth of the open ones are urgent. */
export function fateOfSlot(slot: number): OpenFate | null {
  if (slot < UNGIVEN_SLOTS)
    return { status: OPEN_STEPS[slot % 3], given: false, urgent: slot % 5 === 0 };
  if (slot < OPEN_SLOTS)
    return { status: OPEN_STEPS[slot % 4], given: true, urgent: slot % 5 === 0 };
  return null;
}

/** The presses that bring a confirmed order (at Mới) to a step: Đã xác nhận, then Có hàng, then Đã gửi. */
export const movesTo = (status: OpenStep): OpenStep[] =>
  OPEN_STEPS.slice(1, OPEN_STEPS.indexOf(status) + 1);

/** A slot from a text: the same text, the same slot. */
export function slotOf(text: string): number {
  let state = 2166136261;
  for (const char of text) state = Math.imul(state ^ char.charCodeAt(0), 16777619) >>> 0;
  return (state >>> 0) % 100;
}
