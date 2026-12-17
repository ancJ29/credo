import { z } from 'zod';
import { dayIsValid } from './fields';

/** A ulid, 26 characters of Crockford's base 32, in capitals alone, so that each has one spelling. Its
 * first ten characters are the time it was made; nothing reads that time, and nothing relies on the
 * order of two. */
export const ULID = /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/;

/** A record's id, as `newId` makes it: the back end's, or the page's own for an add it may press again
 * (`addCustomerRequestSchema`). */
export const idSchema = z.string().regex(ULID, 'an id');

/** What makes the ids and the versions, over a ulid factory its caller builds once for its process: the
 * factory needs a clock and randomness, and this package holds neither (SH4). */
export const tokensFrom = (make: () => string) => ({
  /** The id of a new record. Never a secret: the next one from a process may be this one plus one. */
  newId: () => make(),
  /** The mark a saved record gets, which says only that the record is not the one read before. */
  newVersion: () => make(),
});

/** The kinds of transaction filed by the day they were made, each with the letter its id starts with. A
 * kind added here is checked by the generator's walk of every stored record with no new test, and
 * wants its list in `bff/src/records/filed.ts`. */
export const FILED = { orders: 'O', deliveries: 'D', stockMoves: 'S' } as const;
export type FiledKind = keyof typeof FILED;

const DAY_DIGITS = /^(\d{4})(\d{2})(\d{2})$/;
const FILED_ID = new RegExp(`^([A-Z])(\\d{8})(${ULID.source.slice(1, -1)})$`);

/** A filed id's day as `YYYY-MM-DD`, or none where the text is no filed id (a day that does not exist
 * is none too). Whatever reads the day of an id reads it here. */
export function madeOn(id: string): string | null {
  const found = FILED_ID.exec(id);
  const digits = found && DAY_DIGITS.exec(found[2]);
  if (!digits) return null;
  const day = `${digits[1]}-${digits[2]}-${digits[3]}`;
  return dayIsValid(day) ? day : null;
}

/** The kind a text reads as the id of, or none: its letter, a real day and a ulid. */
export function filedKindOf(text: string): FiledKind | null {
  if (madeOn(text) === null) return null;
  const kinds = Object.keys(FILED) as FiledKind[];
  return kinds.find((kind) => FILED[kind] === text[0]) ?? null;
}

/** The id of a filed kind: its letter, a real day and a ulid, which the day says where its record is. */
export const filedIdSchema = (kind: FiledKind) =>
  z.string().refine((text) => filedKindOf(text) === kind, 'an id of this kind');

/** The id of a new record of a kind, made on `day` from a ulid its caller made (this package holds no
 * clock and no randomness, SH4). */
export const newFiledId = (kind: FiledKind, day: string, ulid: string) =>
  `${FILED[kind]}${day.replaceAll('-', '')}${ulid}`;

/** What a 400 for an id made on a wrong date carries in its `details`: the page says the device's date is wrong. */
export const WRONG_DATE = 'wrong-date';

/** A day in milliseconds. */
export const DAY_MS = 24 * 60 * 60 * 1000;

/** Whether the day in an id is more than one day from `today` (`YYYY-MM-DD`), either way: the date of the device that
 * made it is wrong. No company keeps a time zone, and a device's date is a day off for a few hours; the BFF holds
 * every new id's day against its own date by this, and so does the fake. */
export const isWrongDate = (id: string, today: string) =>
  Math.abs(Date.parse(`${madeOn(id)}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) > DAY_MS;
