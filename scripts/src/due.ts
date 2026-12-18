import {
  addDays,
  type CopiesReply,
  dayCopy,
  type DeliveryDoc,
  HELD_COPIES_MAX,
  type HeldCopies,
  madeDaysFor,
  numberOrder,
  SEND_BEHIND_DAYS,
  storedDeliveriesSchema,
} from '@credo/shared';

/**
 * The delivery requests for a delivery day, each with its version, read as a device reads them: a delivery is
 * kept under the day it was made, so the day's are in the lists of the days it may have been made on
 * (`madeDaysFor`: `MADE_DAYS` days ending `SEND_BEHIND_DAYS` after the delivery day), asked for through the one route that reads
 * copies, as many names at once as it takes. A list no write has made is no answer; one the answer leaves out
 * or fails is an error, never a day drawn short.
 */
export async function dueOn(ask: (held: HeldCopies) => Promise<CopiesReply>, day: string) {
  const names = madeDaysFor(day, addDays(day, SEND_BEHIND_DAYS)).map((made) =>
    dayCopy('deliveries', made),
  );
  const found: DeliveryDoc[] = [];
  for (let at = 0; at < names.length; at += HELD_COPIES_MAX) {
    const asked = names.slice(at, at + HELD_COPIES_MAX);
    const reply = await ask(Object.fromEntries(asked.map((name) => [name, ''])));
    if (reply.left.length > 0 || reply.failed.length > 0) {
      throw new Error(
        `the deliveries for ${day} were not all read: ${[...reply.left, ...reply.failed].join(', ')}`,
      );
    }
    for (const moved of Object.values(reply.moved)) {
      found.push(...storedDeliveriesSchema.parse(moved?.data).records);
    }
  }
  return found
    .filter(({ record }) => record.day === day)
    .sort((a, b) => numberOrder(a.record.number, b.record.number));
}
