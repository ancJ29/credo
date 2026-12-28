import { z } from 'zod';
import { filedIdSchema, idSchema } from './ids';
import { daySchema, type DeliveryRequest } from './orders';
import { can, type PermissionLayer } from './permissions';
import type { Point } from './point';
import { nameSchema } from './records';
import { arranged } from './round';
import { type RecordKind, schemaVersionSchema, storedRecordOf } from './schema-forms';
import { storedOf } from './stored';
import { copyReplyOf, recordDocOf, storedListOf } from './wire';

/** The forms a driver's stored orders have had (`schema-forms.ts`, `kinds.ts`). */
export const ROUND_KIND: RecordKind = { forms: [{ version: '20261227-1722-5e0b', migrate: null }] };

/** The most notes one order names: the most a day's list reads. */
const STOPS_MAX = 1000;

const stopsSchema = z
  .array(filedIdSchema('deliveries'))
  .max(STOPS_MAX)
  .refine((ids) => new Set(ids).size === ids.length, 'each note once');

/** One driver's order of one delivery day, as the automatic order works it out or as changed by hand. A note's number is its place in `stops`,
 * which may still name notes since delivered, cancelled or moved: a reader keeps the waiting ones of that driver and day. */
export const roundDaySchema = z.strictObject({
  day: daySchema,
  stops: stopsSchema,
  /** Changed by hand from the automatic order; none is the automatic one. */
  hand: z.literal(true).optional(),
  /** Who wrote it, as their name was then; no id for the root, which holds no person. */
  by: z.strictObject({ id: idSchema.nullable(), name: nameSchema }),
  /** When, by the BFF's clock, in milliseconds: also what tells one order of a day from the next. */
  at: z.number(),
});
export type RoundDay = z.infer<typeof roundDaySchema>;

/** A driver's stored orders, a day each; its `id` is the driver's. */
export const roundSchema = z.strictObject({
  id: idSchema,
  days: z.array(roundDaySchema),
  schemaVersion: schemaVersionSchema.optional(),
});
export type Round = z.infer<typeof roundSchema>;

/** A driver's orders as the list keeps them. */
export const roundDocSchema = recordDocOf(storedRecordOf(ROUND_KIND, roundSchema));
export type RoundDoc = z.infer<typeof roundDocSchema>;
/** Every driver's orders as they are stored, one record a driver, whole in one record: the copy a browser keeps is the
 * same shape, untouched. */
export const storedRoundsSchema = storedOf(storedListOf(roundDocSchema));
export type StoredRounds = z.infer<typeof storedRoundsSchema>;
export const roundsCopySchema = copyReplyOf(storedRoundsSchema);
export type RoundsCopy = z.infer<typeof roundsCopySchema>;

/** A driver's day put in an order: the waiting notes in the order wanted, and `seen`, the `at` of the order the
 * person was shown (null where nobody had arranged): another `at` now is a 409, unless that same order stands. */
export const orderRoundRequestSchema = z.strictObject({
  driver: idSchema,
  stops: stopsSchema,
  seen: z.number().nullable(),
});
export type OrderRoundRequest = z.infer<typeof orderRoundRequestSchema>;

/** A driver's whole day given to another driver: `driver` has it now, `to` takes it, and `notes` are the ones the
 * page showed, each once, the most an order names. */
export const changeDayDriverRequestSchema = z
  .strictObject({
    driver: idSchema,
    to: idSchema,
    notes: stopsSchema.min(1),
  })
  .refine(({ driver, to }) => driver !== to, 'another driver');
export type ChangeDayDriverRequest = z.infer<typeof changeDayDriverRequestSchema>;

/** The notes that are the new driver's now; a named one left out was changed by another act. */
export const changeDayDriverReplySchema = z.strictObject({
  moved: z.array(filedIdSchema('deliveries')),
});
export type ChangeDayDriverReply = z.infer<typeof changeDayDriverReplySchema>;

/** Whether a person may sort deliveries, any driver's day: `deliveries.canArrange` and, since a day is every note of a
 * driver, `deliveries.canView`. A driver never sorts by being the driver. The one judge, for the screens, the fake and
 * the server. */
export function mayArrange(user: { root: boolean; permissions: PermissionLayer }): boolean {
  return can(user, 'deliveries.canArrange') && can(user, 'deliveries.canView');
}

/** The same notes in the same places. */
const sameStops = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id, at) => id === b[at]);

/** What a write of one driver's day does to the order held: nothing where it stands already, `moved` where it is not
 * the one the person was shown, else the stops to write. */
export type RoundWrite = null | 'moved' | Pick<RoundDay, 'stops' | 'hand'>;

/** One driver's day put in the order `asked`, `mine` being every note of that driver and day: an id that no
 * longer waits is dropped, the delivered of the order held stay in front, and it is a hand's only where the automatic
 * order (`arranged`) would say otherwise. A driver with no note that day has nothing written. */
export function handedRound(
  mine: readonly DeliveryRequest[],
  shop: Point,
  held: RoundDay | undefined,
  asked: readonly string[],
  seen: number | null,
): RoundWrite {
  if (mine.length === 0) return null;
  const is = (id: string, state: DeliveryRequest['state']) =>
    mine.some((note) => note.id === id && note.state === state);
  const stops = [
    ...(held?.stops ?? []).filter((id) => is(id, 'delivered')),
    ...asked.filter((id) => is(id, 'waiting')),
  ];
  if (held && sameStops(held.stops, stops)) return null;
  if ((held?.at ?? null) !== seen) return 'moved';
  return sameStops(stops, arranged(mine, shop, held?.stops)) ? { stops } : { stops, hand: true };
}

/** A driver's days with one written, those before `from` gone. */
export const withRoundDay = (days: readonly RoundDay[], written: RoundDay, from: string) => [
  ...days.filter((one) => one.day !== written.day && one.day >= from),
  written,
];
