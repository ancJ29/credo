/*
 * The sort page's draft: one driver's day put in an order and not saved yet. An order is a list of note ids, those that
 * have a number, over the notes as they are now: a note that no longer waits is left out, one given since joins those
 * with no number. Pure: the page holds the state and keeps it on the device.
 */
import { type DeliveryRequest, numberOrder, pointOf, type RoundDay } from '@credo/shared';

/** What is kept for one unsaved driver and day: the order wanted, and the `at` of the saved order it was made over
 * (null where nobody had arranged the day). */
export type RoundDraft = { stops: string[]; seen: number | null };

/** The key of one driver's day in the kept list `roundDrafts`; the office's list reads the keys. */
export const draftKey = (driver: string, day: string) => `${driver}/${day}`;

/** The drivers' days that have something to sort, by `draftKey`: two waiting notes or more, from `today` on. The one
 * judge of it for every place that offers or says an order. */
export function toSort(notes: readonly DeliveryRequest[], today: string): ReadonlySet<string> {
  const one = new Set<string>();
  const two = new Set<string>();
  for (const { state, day, driver } of notes) {
    if (state !== 'waiting' || day < today) continue;
    const key = draftKey(driver.id, day);
    (one.has(key) ? two : one).add(key);
  }
  return two;
}

/** The drafts a kept state holds; what is not one is left out. */
export function readDrafts(
  state: Record<string, unknown> | null | undefined,
): Record<string, RoundDraft> {
  const drafts: Record<string, RoundDraft> = {};
  for (const [key, value] of Object.entries(state ?? {})) {
    const { stops, seen } = (value ?? {}) as Record<string, unknown>;
    if (
      Array.isArray(stops) &&
      stops.every((id) => typeof id === 'string') &&
      (seen === null || typeof seen === 'number')
    ) {
      drafts[key] = { stops, seen };
    }
  }
  return drafts;
}

/** One driver's day as it is drawn: the numbers start after `front`, the delivered stops the saved order holds; the
 * `placed` are the waiting notes with a number, in order; the `unplaced` those with none, the ones with no point last. */
export type DayView = { front: number; placed: DeliveryRequest[]; unplaced: DeliveryRequest[] };

const lost = (note: DeliveryRequest) => pointOf(note.customer.extra) === undefined;

/** The day under `stops` (a draft's or the saved order's), `notes` being every note of that driver and day, `saved`
 * the saved order. */
export function dayView(
  notes: readonly DeliveryRequest[],
  saved: RoundDay | undefined,
  stops: readonly string[],
): DayView {
  const waiting = new Map(
    notes.filter(({ state }) => state === 'waiting').map((note) => [note.id, note]),
  );
  const placed = stops.flatMap((id) => waiting.get(id) ?? []);
  const unplaced = [...waiting.values()]
    .filter((note) => !placed.includes(note))
    .sort((a, b) => Number(lost(a)) - Number(lost(b)) || numberOrder(a.number, b.number));
  const front = (saved?.stops ?? []).filter((id) =>
    notes.some((note) => note.id === id && note.state === 'delivered'),
  ).length;
  return { front, placed, unplaced };
}

/** The ids of the stops that have a number. */
export const placedIds = ({ placed }: DayView) => placed.map(({ id }) => id);

/** The same stops in the same places. */
export const sameStops = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id, at) => id === b[at]);

/** The order a move works on: the numbered stops; on a day with no number yet, those with a point as they stand
 * (every stop where none has one), which the first move numbers. */
export function standing({ placed, unplaced }: DayView): string[] {
  const rows = placed.length > 0 ? placed : unplaced.filter((note) => !lost(note));
  return (rows.length > 0 ? rows : unplaced).map(({ id }) => id);
}

const waits = ({ placed, unplaced }: DayView, id: string) =>
  [...placed, ...unplaced].some((note) => note.id === id);

/** Whether an arrow does anything: not up on the first, nor down on the last numbered or on a stop with no number. */
export function canStep(view: DayView, id: string, by: -1 | 1): boolean {
  const order = standing(view);
  const at = order.indexOf(id);
  if (by === 1) return at !== -1 && at < order.length - 1;
  return at !== 0 && waits(view, id);
}

/** The order after an arrow, null where it does nothing. A stop with no number pressed up takes the number after the
 * last. */
export function stepped(view: DayView, id: string, by: -1 | 1): string[] | null {
  if (!canStep(view, id, by)) return null;
  const order = standing(view);
  const at = order.indexOf(id);
  if (at === -1) return [...order, id];
  order.splice(at, 1);
  order.splice(at + by, 0, id);
  return order;
}

/** The order with `id` given the place `index` (0 the first after the delivered), null where nothing changes. */
export function placedAt(view: DayView, id: string, index: number): string[] | null {
  if (!waits(view, id)) return null;
  const order = standing(view).filter((other) => other !== id);
  order.splice(index, 0, id);
  return sameStops(order, placedIds(view)) ? null : order;
}

/** The order with `id` dropped before a stop: `followers` are the ids that stood after the drop, the first of them
 * that still waits being the one; a stop with no number, or none, puts it after the last number. */
export function movedBefore(
  view: DayView,
  id: string,
  followers: readonly string[],
): string[] | null {
  const anchor = followers.find((other) => other !== id && waits(view, other));
  const others = standing(view).filter((other) => other !== id);
  const at = anchor === undefined ? -1 : others.indexOf(anchor);
  return placedAt(view, id, at === -1 ? others.length : at);
}
