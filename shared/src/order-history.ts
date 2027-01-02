import { z } from 'zod';
import {
  cancelledRest,
  personActorId,
  personIdOf,
  reportedFailed,
  ROOT_ACTOR,
  type ReadEntry,
} from './activity';
import { daySchema, outsideSchema, shortAnswerSchema } from './orders';

/** The most entries one read of the log gives, as the audit service allows. */
export const ORDER_HISTORY_PAGE = 100;

/** The most pages one source (the order, or one of its deliveries) is read for: an order has a
 * handful of entries, so a source that goes on past this is an error, never a part of the list. */
export const ORDER_HISTORY_PAGES = 5;

/** How many days the audit service keeps a line of the log (its `RetentionDays`). */
export const HISTORY_DAYS = 180;

/** The acts an order's history names: the order written, changed, given to a driver (confirmed),
 * given again (sent), cancelled, moved to another of the company's statuses, a customer's return recorded, and its delivery delivered,
 * cancelled, moved to another day or to another status. */
export const ORDER_ACTIONS = [
  'order.create',
  'order.save',
  'order.confirm',
  'order.send',
  'order.cancel',
  'order.reopen',
  'order.status',
  'order.count',
  'order.short',
  'order.received-back',
  'order.correct',
  'order.fields',
  'order.urgent',
  'order.return',
  'order.payment',
  'order.paymentCancel',
  'order.memoDelete',
  'order.outside',
  'order.outside-done',
  'order.carrier',
  'order.delivered',
  'delivery.deliver',
  'delivery.cancel',
  'delivery.day',
  'delivery.driver',
  'delivery.driverNote',
  'delivery.first',
  'delivery.point',
  'delivery.fields',
  'delivery.status',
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
  /** The id of the person `by` names; none where `by` is null or no person did it, or a back end that does not say. */
  byId: z.string().optional(),
  /** On a delivery's line, and on the line that gave the order to its driver, which delivery it is: an order holds the lines of every one it had. A back end that does not say names none. */
  delivery: z.string().optional(),
  /** On a delivery's line, that its own driver did it. */
  byDriver: z.literal(true).optional(),
  /** On the cancel of a delivery, that its driver reported they could not make it (the record's `failed`). */
  failed: z.literal(true).optional(),
  /** On an order's cancel, that only what was left went: a part was delivered and the order stands finished. */
  rest: z.literal(true).optional(),
  to: z.string().optional(),
  /** The id of the driver `to` names; none for an entry that kept none. */
  toId: z.string().optional(),
  /** For a delivery's move, the day it was moved to. */
  day: daySchema.optional(),
  /** For a move to another status, the status the record was moved to. */
  status: z.string().optional(),
  /** For the line a company's rule gives: the status it moved a record to, the rule's key and which kind it
   * moved (the order, or its delivery; a line from a back end that does not say is the order's); the act is the
   * press that set it off. */
  ruled: z
    .strictObject({
      status: z.string(),
      rule: z.string(),
      kind: z.enum(['order', 'request']).default('order'),
    })
    .optional(),
  /** For the mark of an order urgent or not: which it was set to. */
  urgent: z.boolean().optional(),
  /** For the customer's answer to a shortage: which it was. */
  answer: shortAnswerSchema.optional(),
  /** For a payment recorded: how it was taken (never the amount: this history holds no price). */
  method: z.enum(['cash', 'transfer']).optional(),
  /** For the hand-over outside the company: how the order left, with the carrier's name (never its code). */
  outside: z
    .strictObject({ how: z.enum(['counter', 'carrier']), carrier: z.string().optional() })
    .optional(),
  /** For a carrier or tracking code put right: each that changed, from what to what; a code with no `from` was
   * added, with no `to` taken off. */
  mended: z
    .strictObject({
      carrier: z.strictObject({ from: z.string(), to: z.string() }).optional(),
      code: z.strictObject({ from: z.string().optional(), to: z.string().optional() }).optional(),
    })
    .optional(),
  /** For the cancel of an order or a delivery, why, as the person gave it. */
  reason: z.string().optional(),
  /** For the cancel of a delivery or the payment of a note that a driver's day closed made: that it was the close, not a press. */
  byClose: z.literal(true).optional(),
});
export type OrderAct = z.infer<typeof orderActSchema>;

/** Every line of an order's history, newest first, read to the end. */
export const orderHistoryReplySchema = z.strictObject({ lines: z.array(orderActSchema) });
export type OrderHistoryReply = z.infer<typeof orderHistoryReplySchema>;

const memoSchema = z.looseObject({
  by: z.string(),
  before: z.unknown().optional(),
  after: z.unknown().optional(),
  outcome: z.enum(['saved', 'refused']).optional(),
  /** Set on the cancel of each delivery a driver's day closed made: the memo says that it was the close. */
  byClose: z.boolean().optional(),
});

const givenSchema = z.looseObject({
  request: z.looseObject({
    id: z.string().min(1),
    driver: z.looseObject({ id: z.string().min(1).optional(), name: z.string() }),
  }),
});

const movedSchema = z.looseObject({ day: daySchema });

const statusSchema = z.looseObject({ state: z.string(), status: z.string().optional() });
/** The records a press moved by a company's rule, as the entry's memo says them. */
const ruledSchema = z.looseObject({
  moved: z.array(
    z.looseObject({
      kind: z.string(),
      to: z.string(),
      rule: z.string().nullable(),
    }),
  ),
});

/** The status a move's record stands at after the act: its own, or its state's where it has none. */
const standingAfter = (memo: z.infer<typeof memoSchema>) => {
  const stands = statusSchema.safeParse(memo.after);
  return stands.success ? (stands.data.status ?? stands.data.state) : undefined;
};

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

const driverSchema = z.looseObject({
  driver: z.looseObject({ id: z.string().min(1), name: z.string() }),
});

/** The driver a change of driver gave the delivery to, as the memo's record after the act holds it. */
const driverAfter = (memo: z.infer<typeof memoSchema>) => {
  const after = driverSchema.safeParse(memo.after);
  return after.success ? after.data.driver : undefined;
};

const drivenSchema = z.looseObject({ driver: z.looseObject({ id: z.string() }) });

/** Which delivery an entry of one is about, and whether its own driver, the memo's record's, did it: never for a
 * change of driver, whose record after holds the new one. */
const deliveryOf = (entry: ReadEntry, memo: z.infer<typeof memoSchema>) => {
  const after = drivenSchema.safeParse(memo.after);
  const byDriver =
    entry.action !== 'delivery.driver' &&
    after.success &&
    entry.actorId === personActorId(after.data.driver.id);
  return {
    ...(entry.targetId === null ? {} : { delivery: entry.targetId }),
    ...(byDriver ? { byDriver: true as const } : {}),
  };
};

const reasonSchema = z.looseObject({ cancelReason: z.string() });

/** Why a cancel was made, as the memo's record after the act holds it. */
const reasonOf = (memo: z.infer<typeof memoSchema>) => {
  const why = reasonSchema.safeParse(memo.after);
  return why.success ? why.data.cancelReason : undefined;
};

const urgentSchema = z.looseObject({ urgent: z.literal(true).optional() });

/** Whether the order stood urgent after an `order.urgent` act, as the memo's record after the act holds it. */
const urgentAfter = (memo: z.infer<typeof memoSchema>) => {
  const after = urgentSchema.safeParse(memo.after);
  return after.success && after.data.urgent === true;
};

const paymentsSchema = z.looseObject({
  payments: z.array(
    z.looseObject({
      method: z.enum(['cash', 'transfer']),
      at: z.number(),
      cancelled: z.looseObject({ at: z.number() }).optional(),
    }),
  ),
});

/** The payment an `order.payment` or `order.paymentCancel` act is about, as the memo's order after the act holds it: the last
 * one recorded, or the one cancelled last. */
const paymentOf = (
  memo: z.infer<typeof memoSchema>,
  action: 'order.payment' | 'order.paymentCancel',
) => {
  const after = paymentsSchema.safeParse(memo.after);
  if (!after.success) return undefined;
  const held = after.data.payments;
  if (action === 'order.payment') return held.at(-1);
  return held
    .flatMap((one) => (one.cancelled ? [{ one, at: one.cancelled.at }] : []))
    .sort((a, b) => b.at - a.at)[0]?.one;
};

const outsideSchemaOf = z.looseObject({ outside: outsideSchema.optional() });

/** How the order left after an `order.outside` act, as the memo's record after the act holds it; the code stays off. */
const outsideAfter = (memo: z.infer<typeof memoSchema>): OrderAct['outside'] => {
  const after = outsideSchemaOf.safeParse(memo.after);
  const outside = after.success ? after.data.outside : undefined;
  if (outside === undefined) return undefined;
  return outside.how === 'counter'
    ? { how: 'counter' }
    : { how: 'carrier', carrier: outside.carrier };
};

/** What an `order.carrier` act changed, from the memo's record before it and after. */
const mendedBy = (memo: z.infer<typeof memoSchema>): OrderAct['mended'] => {
  const sides = [memo.before, memo.after].map((side) => outsideSchemaOf.safeParse(side));
  const [was, is] = sides.map((side) =>
    side.success && side.data.outside?.how === 'carrier' ? side.data.outside : undefined,
  );
  if (!was || !is) return undefined;
  const mended = {
    ...(was.carrier === is.carrier ? {} : { carrier: { from: was.carrier, to: is.carrier } }),
    ...(was.code === is.code
      ? {}
      : {
          code: {
            ...(was.code === undefined ? {} : { from: was.code }),
            ...(is.code === undefined ? {} : { to: is.code }),
          },
        }),
  };
  return Object.keys(mended).length === 0 ? undefined : mended;
};

const answeredSchema = z.looseObject({ count: z.looseObject({ answer: shortAnswerSchema }) });

/** The customer's answer to a shortage, as the memo's order after the act holds it. */
const answerAfter = (memo: z.infer<typeof memoSchema>) => {
  const after = answeredSchema.safeParse(memo.after);
  return after.success ? after.data.count.answer : undefined;
};

/** The acts whose line says the step the record came to. */
const STATUS_ACTS: readonly OrderAction[] = ['order.status', 'order.count', 'delivery.status'];

/** The memo of an entry that stood: none for a refused attempt or a memo in no known shape. */
const stoodOf = (entry: ReadEntry) => {
  const memo = memoSchema.safeParse(entry.memo);
  return memo.success && memo.data.outcome !== 'refused' ? memo.data : null;
};

/** Who a line says did it: no name for the account's owner, and the id only where a person did. */
const doneBy = (entry: ReadEntry, memo: z.infer<typeof memoSchema>) => {
  const byId = personIdOf(entry.actorId);
  return {
    by: entry.actorId === ROOT_ACTOR ? null : memo.by,
    ...(byId === undefined ? {} : { byId }),
  };
};

/** The acts that give an order to a driver, each with a delivery of its own. */
const GIVES: readonly OrderAction[] = ['order.confirm', 'order.send'];

/** The one line an entry of the order or of one of its deliveries gives, or null for none: a refused
 * attempt, the asking for a photo's address, an act no line names, a memo in no known shape. */
export function orderActOf(entry: ReadEntry): OrderAct | null {
  const action = orderActionSchema.safeParse(entry.action);
  const memo = stoodOf(entry);
  if (!action.success || memo === null) return null;
  const given = GIVES.includes(action.data) ? givenOf(memo) : null;
  const driver = action.data === 'delivery.driver' ? driverAfter(memo) : given?.driver;
  if (action.data === 'delivery.driver' && driver === undefined) return null;
  const day = action.data === 'delivery.day' ? movedTo(memo) : undefined;
  if (action.data === 'delivery.day' && day === undefined) return null;
  const status = STATUS_ACTS.includes(action.data) ? standingAfter(memo) : undefined;
  if (STATUS_ACTS.includes(action.data) && status === undefined) return null;
  const answer = action.data === 'order.short' ? answerAfter(memo) : undefined;
  if (action.data === 'order.short' && answer === undefined) return null;
  const outside = action.data === 'order.outside' ? outsideAfter(memo) : undefined;
  if (action.data === 'order.outside' && outside === undefined) return null;
  const mended = action.data === 'order.carrier' ? mendedBy(memo) : undefined;
  if (action.data === 'order.carrier' && mended === undefined) return null;
  const reason =
    action.data === 'order.cancel' || action.data === 'delivery.cancel'
      ? reasonOf(memo)
      : undefined;
  const payment =
    action.data === 'order.payment' || action.data === 'order.paymentCancel'
      ? paymentOf(memo, action.data)
      : undefined;
  return {
    id: entry.id,
    action: action.data,
    at: entry.createdAt,
    ...doneBy(entry, memo),
    ...(action.data.startsWith('delivery.') ? deliveryOf(entry, memo) : {}),
    ...(given === null ? {} : { delivery: given.id }),
    ...(payment === undefined ? {} : { method: payment.method }),
    ...(action.data === 'order.urgent' ? { urgent: urgentAfter(memo) } : {}),
    ...(outside === undefined ? {} : { outside }),
    ...(mended === undefined ? {} : { mended }),
    ...(reason === undefined ? {} : { reason }),
    ...(action.data === 'delivery.cancel' && reportedFailed(memo.after)
      ? { failed: true as const }
      : {}),
    ...(action.data === 'order.cancel' && cancelledRest(memo.after) ? { rest: true as const } : {}),
    ...(driver === undefined ? {} : { to: driver.name }),
    ...(driver?.id === undefined ? {} : { toId: driver.id }),
    ...(day === undefined ? {} : { day }),
    ...(status === undefined ? {} : { status }),
    ...(answer === undefined ? {} : { answer }),
    ...((action.data === 'delivery.cancel' || action.data === 'order.payment') &&
    memo.byClose === true
      ? { byClose: true as const }
      : {}),
  };
}

/** The lines the company's rules give an entry: one for each record (the order, or its delivery) the press
 * moved by a rule, in the entry's person and time, so that the history says which rule moved it and after
 * whose press. What the code moves by itself (no rule) gives none. */
export function ruleActsOf(entry: ReadEntry): OrderAct[] {
  const action = orderActionSchema.safeParse(entry.action);
  const memo = stoodOf(entry);
  const ruled = ruledSchema.safeParse(memo);
  if (!action.success || memo === null || !ruled.success) return [];
  // the delivery a line about one is of: the entry's own, or the one the press gave
  const delivery = action.data.startsWith('delivery.')
    ? entry.targetId
    : GIVES.includes(action.data)
      ? givenOf(memo)?.id
      : undefined;
  return ruled.data.moved.flatMap(({ kind, to, rule }) =>
    (kind === 'order' || kind === 'request') && rule !== null
      ? [
          {
            id: `${entry.id}:${rule}`,
            action: action.data,
            at: entry.createdAt,
            ...doneBy(entry, memo),
            ruled: { status: to, rule, kind },
            ...(kind === 'request' && delivery ? { delivery } : {}),
          },
        ]
      : [],
  );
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
    // the rule's line before the press's: at the same time, the newer one is the one the press set off
    lines.push(...ruleActsOf(entry));
    const line = orderActOf(entry);
    if (line !== null) lines.push(line);
  }
  return lines.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

/** The order's own acts that change the delivery live at the time, and those of them that end it. */
const ENDS: readonly OrderAction[] = ['order.cancel', 'order.reopen', 'order.delivered'];
const TOUCHES: readonly OrderAction[] = [...ENDS, 'order.correct'];

/** One delivery's part of its order's history (`orderActsOf`, newest first, and so is this): the press that gave it, its own
 * lines, and what was done to the order while it was the live one and changed it too. The lines of the order alone, and of any other delivery it had, are left out. */
export function deliveryActsOf(lines: readonly OrderAct[], id: string): OrderAct[] {
  let live = false;
  return lines
    .toReversed()
    .filter((line) => {
      if (line.ruled) {
        if (line.ruled.kind === 'order') return false;
        return line.delivery === undefined ? live : line.delivery === id;
      }
      if (GIVES.includes(line.action)) {
        if (line.delivery !== undefined) live = line.delivery === id;
        return line.delivery === id;
      }
      if (line.delivery !== undefined) return line.delivery === id;
      const touched = live && TOUCHES.includes(line.action);
      if (ENDS.includes(line.action)) live = false;
      return touched;
    })
    .reverse();
}
