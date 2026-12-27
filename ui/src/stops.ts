import { type DeliveryRequest, numberOrder, pointOf, type RoundDay, stopsOf } from '@credo/shared';
import { useMemo } from 'react';
import { useCopy } from './copies';
import { isLate } from './deliveryMarks';
import type { PageProps } from './page';
import { useSteady } from './useSteady';

/** The drivers' stored orders as a list reads them. */
export type Stops = {
  /** `notes` of a driver: the late first, as they were given; then by day, and in an arranged day by place; then what no
   * longer waits, by number. A day nobody arranged keeps the order it came in. */
  sort: (notes: readonly DeliveryRequest[]) => DeliveryRequest[];
  /** What stands before a note's name in an arranged day: its number (`n`), or a dot where the order does not name it;
   * nothing for a note of a day nobody arranged and for a note outside it (late, closed). */
  slot: (note: DeliveryRequest) => { n?: number } | undefined;
  /** A waiting note that is not late whose address has no point, arranged or not. */
  noPlace: (note: DeliveryRequest) => boolean;
  /** A note given since its day was arranged: it has a point and the order does not name it. */
  notYet: (note: DeliveryRequest) => boolean;
  /** The stored order of a driver's day, by their id; none where nobody arranged it. */
  orderOf: (driver: string, day: string) => RoundDay | undefined;
  /** The stored orders: read, being read, or failed with none held, when every day is drawn as not arranged. */
  status: 'loading' | 'failed' | 'ready';
};

/**
 * The stored orders over `notes`. Null where the company set no shop's place: a list is then drawn as it is with no
 * order, and none is asked for.
 */
export function useStops(page: PageProps, notes: readonly DeliveryRequest[]): Stops | null {
  const set = page.shop !== undefined;
  const copy = useCopy('rounds', page, { enabled: set });
  const today = page.today();
  const steady = useSteady(notes);
  const records = copy.data?.records;
  const rounds = useMemo(() => records?.map(({ record }) => record) ?? [], [records]);
  const stops = useMemo(() => stopsOf(steady, rounds, today), [steady, rounds, today]);
  if (!set) return null;
  const waits = (note: DeliveryRequest) => note.state === 'waiting' && !isLate(note, today);
  const orderOf = (driver: string, day: string) =>
    rounds.find((one) => one.id === driver)?.days.find((one) => one.day === day);
  const group = (note: DeliveryRequest) => (isLate(note, today) ? 0 : waits(note) ? 1 : 2);
  const at = (note: DeliveryRequest) => stops.get(note.id)?.at ?? 0;
  return {
    sort: (list) =>
      [...list].sort((a, b) => {
        const of = group(a);
        if (of !== group(b)) return of - group(b);
        // the late keep the order they came in: the sort is stable
        if (of === 0) return 0;
        if (of === 2) return numberOrder(a.number, b.number);
        return a.day.localeCompare(b.day) || at(a) - at(b);
      }),
    slot: (note) => {
      const found = stops.get(note.id);
      if (found === undefined) return undefined;
      return found.stop === undefined ? {} : { n: found.stop };
    },
    noPlace: (note) => waits(note) && pointOf(note.customer.extra) === undefined,
    notYet: (note) =>
      stops.has(note.id) &&
      stops.get(note.id)!.stop === undefined &&
      pointOf(note.customer.extra) !== undefined,
    orderOf,
    status: copy.status,
  };
}
