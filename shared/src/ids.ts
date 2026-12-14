import { z } from 'zod';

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
