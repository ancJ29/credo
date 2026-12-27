import { type DeliveryRequest, numberOrder, stopsOf } from '@credo/shared';
import { useMemo } from 'react';
import { isLate } from './deliveryMarks';
import type { PageProps } from './page';
import { useSteady } from './useSteady';

/** A driver's round as a list reads it. */
export type Stops = {
  /** `notes` in the round's order: the late first, as they were given; then by day and place in the day; then what no longer waits, by number. */
  sort: (notes: readonly DeliveryRequest[]) => DeliveryRequest[];
  /** What stands before a note's name: its number (`n`), or a dot where its address has no point; nothing for a note
   * outside the round (late, closed) and for a number not yet known (every day not read). */
  slot: (note: DeliveryRequest) => { n?: number } | undefined;
  /** A note of the round that cannot be numbered: its address has no point. */
  noPlace: (note: DeliveryRequest) => boolean;
  /** A waiting note marked "Giao trước" that is not late: a late one is not put in order, so its mark would say nothing. */
  first: (note: DeliveryRequest) => boolean;
};

/**
 * Each driver's round over `notes`, which must hold every note of the drivers' days, never a tab's or a filter's: that
 * keeps one number for one note on every screen. `whole` says every day is read. Null where the company set no shop's
 * place, and then a list is drawn as it is with no round.
 */
export function useStops(
  page: PageProps,
  notes: readonly DeliveryRequest[],
  whole: boolean,
): Stops | null {
  // by its two numbers: the settings may hand a new object of the same place at each draw
  const lat = page.shop?.lat;
  const lng = page.shop?.lng;
  const today = page.today();
  const steady = useSteady(notes);
  const stops = useMemo(
    () =>
      lat === undefined || lng === undefined ? undefined : stopsOf(steady, { lat, lng }, today),
    [steady, lat, lng, today],
  );
  if (!stops) return null;
  const group = (note: DeliveryRequest) => (isLate(note, today) ? 0 : stops.has(note.id) ? 1 : 2);
  return {
    sort: (list) =>
      [...list].sort((a, b) => {
        const of = group(a);
        if (of !== group(b)) return of - group(b);
        // the late keep the order they came in: the sort is stable
        if (of === 0) return 0;
        if (of === 2) return numberOrder(a.number, b.number);
        return a.day.localeCompare(b.day) || stops.get(a.id)!.at - stops.get(b.id)!.at;
      }),
    slot: (note) => {
      const at = stops.get(note.id);
      if (at === undefined) return undefined;
      if (at.stop === undefined) return {};
      return whole ? { n: at.stop } : undefined;
    },
    noPlace: (note) => stops.has(note.id) && stops.get(note.id)!.stop === undefined,
    first: (note) => note.state === 'waiting' && !isLate(note, today) && note.first === true,
  };
}
