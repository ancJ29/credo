import { z } from 'zod';
import { filedIdSchema, idSchema } from './ids';
import { daySchema } from './orders';
import { can, type PermissionLayer } from './permissions';
import { nameSchema } from './records';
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

/** One driver's order of one delivery day, written by the press or by hand. A note's number is its place in `stops`,
 * which may still name notes since delivered, cancelled or moved: a reader keeps the waiting ones of that driver and day. */
export const roundDaySchema = z.strictObject({
  day: daySchema,
  stops: stopsSchema,
  /** Changed by hand from the order the press works out; none is the press's. */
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

/** Arranging a day by the press: one driver's notes, or every driver's. The server reads the notes and the shop's
 * place and works the order out. `over` is the `at` of each order made by hand that the person agreed to lose: one
 * not named there is a 409. */
export const arrangeRoundRequestSchema = z.strictObject({
  driver: idSchema.optional(),
  over: z.array(z.number()).max(STOPS_MAX),
});
export type ArrangeRoundRequest = z.infer<typeof arrangeRoundRequestSchema>;

/** A driver's day put in an order by hand: the waiting notes in the order wanted, and `seen`, the `at` of the order the
 * person was shown (null where nobody had arranged): another `at` now is a 409, unless that same order stands. */
export const orderRoundRequestSchema = z.strictObject({
  driver: idSchema,
  stops: stopsSchema,
  seen: z.number().nullable(),
});
export type OrderRoundRequest = z.infer<typeof orderRoundRequestSchema>;

/**
 * Whether a person may arrange: the orders of `driver`, or of every driver where none is named. It takes
 * `deliveries.canArrange`; with `deliveries.canView` any driver's, else only their own (`self`, their id), as a driver.
 * The one judge, for the screens, the fake and the server.
 */
export function mayArrange(
  user: { root: boolean; permissions: PermissionLayer },
  self: string | null | undefined,
  driver?: string,
): boolean {
  if (!can(user, 'deliveries.canArrange')) return false;
  if (can(user, 'deliveries.canView')) return true;
  return driver !== undefined && driver === self && can(user, 'deliveries.canDeliver');
}
