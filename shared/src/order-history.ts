import { z } from 'zod';
import type { ReadEntry } from './activity';
import { daySchema } from './orders';

/** The most entries one read of the log gives, as the audit service allows. */
export const ORDER_HISTORY_PAGE = 100;

/** The most pages one source (the order, or one of its deliveries) is read for: an order has a
 * handful of entries, so a source that goes on past this is an error, never a part of the list. */
export const ORDER_HISTORY_PAGES = 5;

/** The acts an order's history names: the order written, changed, given to a driver (confirmed),
 * given again (sent), cancelled, and its delivery delivered, cancelled or moved to another day. */
export const ORDER_ACTIONS = [
  'order.create',
  'order.save',
  'order.confirm',
  'order.send',
  'order.cancel',
  'delivery.deliver',
  'delivery.cancel',
  'delivery.day',
] as const;
const orderActionSchema = z.enum(ORDER_ACTIONS);
export type OrderAction = z.infer<typeof orderActionSchema>;

/** One line of an order's history: the act, when, who did it as shown then (null for the account's
 * owner, whom the log keeps as `root`) and, for an act that gave the order to a driver, the driver's
 * name. Nothing else of the order leaves the server: no price, quantity, customer or phone. */
export const orderActSchema = z.strictObject({
  id: z.string(),
  action: orderActionSchema,
  at: z.string(),
  by: z.string().nullable(),
  to: z.string().optional(),
  /** For a delivery's move, the day it was moved to. */
  day: daySchema.optional(),
});
export type OrderAct = z.infer<typeof orderActSchema>;

/** Every line of an order's history, newest first, read to the end. */
export const orderHistoryReplySchema = z.strictObject({ lines: z.array(orderActSchema) });
export type OrderHistoryReply = z.infer<typeof orderHistoryReplySchema>;

/** The actor the log keeps for the account's owner. */
const OWNER_ACTOR = 'root';

const memoSchema = z.looseObject({
  by: z.string(),
  after: z.unknown().optional(),
  outcome: z.enum(['saved', 'refused']).optional(),
});

const givenSchema = z.looseObject({
  request: z.looseObject({
    id: z.string().min(1),
    driver: z.looseObject({ name: z.string() }),
  }),
});

const movedSchema = z.looseObject({ day: daySchema });

/** What a delivery's move says: the day it was moved to, as the memo's record after the act holds it. */
const movedTo = (memo: z.infer<typeof memoSchema>) => {
  const moved = movedSchema.safeParse(memo.after);
  return moved.success ? moved.data.day : undefined;
};

/** What a confirm or a send of the order gave it to, as the memo's record after the act says. */
const givenOf = (memo: z.infer<typeof memoSchema>) => {
  const given = givenSchema.safeParse(memo.after);
  return given.success ? given.data.request : null;
};

/** The memo of an entry that stood: none for a refused attempt or a memo in no known shape. */
const stoodOf = (entry: ReadEntry) => {
  const memo = memoSchema.safeParse(entry.memo);
  return memo.success && memo.data.outcome !== 'refused' ? memo.data : null;
};

/** The one line an entry of the order or of one of its deliveries gives, or null for none: a refused
 * attempt, the asking for a photo's address, an act no line names, a memo in no known shape. */
export function orderActOf(entry: ReadEntry): OrderAct | null {
  const action = orderActionSchema.safeParse(entry.action);
  const memo = stoodOf(entry);
  if (!action.success || memo === null) return null;
  const to =
    action.data === 'order.confirm' || action.data === 'order.send'
      ? givenOf(memo)?.driver.name
      : undefined;
  const day = action.data === 'delivery.day' ? movedTo(memo) : undefined;
  if (action.data === 'delivery.day' && day === undefined) return null;
  return {
    id: entry.id,
    action: action.data,
    at: entry.createdAt,
    by: entry.actorId === OWNER_ACTOR ? null : memo.by,
    ...(to === undefined ? {} : { to }),
    ...(day === undefined ? {} : { day }),
  };
}

/** The deliveries an order ever had, from its own entries (given, given again): a cancelled one is
 * no longer on the order itself. Each once, in the order met. */
export function deliveryIdsOf(entries: ReadEntry[]): string[] {
  const ids = new Set<string>();
  for (const entry of entries) {
    if (entry.action !== 'order.confirm' && entry.action !== 'order.send') continue;
    const memo = stoodOf(entry);
    const given = memo === null ? null : givenOf(memo);
    if (given !== null) ids.add(given.id);
  }
  return [...ids];
}

/** The lines of the entries of an order and of its deliveries together, newest first. */
export function orderActsOf(entries: ReadEntry[]): OrderAct[] {
  const seen = new Set<string>();
  const lines: OrderAct[] = [];
  for (const entry of entries) {
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    const line = orderActOf(entry);
    if (line !== null) lines.push(line);
  }
  return lines.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
