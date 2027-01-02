import { z } from 'zod';
import { customerSchema } from './lists';
import { daySchema } from './orders';
import { PERMISSIONS, type PermissionId } from './permissions';
import { storedRecordOf } from './schema-forms';
import { employeeSchema, PERSON_KIND, PERSONAL_ITEMS, type StaffSetup, staffConfig } from './staff';

/** How long the back end waits for the audit service before it saves the change anyway and logs
 * the entry as lost: the one bound, read by every call of the client. */
export const AUDIT_TIMEOUT_MS = 600;

/** The most entries one call of the audit service takes (its `MaxBatchSize`, which a test against the real
 * service holds to this number): the call's own entry and those written beside it are one call, so a route
 * that writes more than this leaves the rest out. */
export const ENTRIES_MAX = 1000;

/** The actor an entry names for the company's owner, who has no person's id. */
export const ROOT_ACTOR = 'root';

/** How long a read of the audit service may take: a read answers a person who waits, where a write
 * is never allowed to hold the change it records. */
export const AUDIT_READ_TIMEOUT_MS = 5_000;

/** Every action an entry may carry, to the words the printout shows. One list, declared once. */
export const ACTIONS = {
  'customer.save': 'customer saved',
  'customer.create': 'customer added',
  'customer.import': 'customer imported',
  'customer.delete': 'customer deleted',
  'customer.link': 'customer tracking link given',
  'customer.linkOff': 'customer tracking link turned off',
  'customer.place': 'customer location taken from a delivery photo',
  'product.save': 'product saved',
  'product.create': 'product added',
  'product.import': 'product imported',
  'product.delete': 'product deleted',
  'product.count': 'product counted',
  'product.receive': 'goods received',
  'order.create': 'order made',
  'order.save': 'order saved',
  'order.confirm': 'order confirmed',
  'order.send': 'order sent',
  'order.cancel': 'order cancelled',
  'order.reopen': 'order taken back to draft',
  'order.status': 'order moved to another status',
  'order.count': 'order goods counted',
  'order.short': 'order shortage answered',
  'order.received-back': 'goods received back',
  'order.correct': 'order corrected',
  'order.fields': 'order’s own fields changed',
  'order.seen': 'order correction read',
  'order.urgent': 'order marked urgent or not',
  'order.photo': 'order photo asked for',
  'order.memo': 'order memo written',
  'order.memoDelete': 'order memo deleted',
  'order.return': 'goods returned by a customer',
  'order.payment': 'payment recorded',
  'order.paymentCancel': 'payment cancelled',
  'order.outside': 'order handed over outside the company',
  'order.outside-done': 'order sent outside marked delivered',
  'order.carrier': 'order’s carrier or tracking code changed',
  'order.delivered': 'delivery note marked delivered by the office',
  'delivery.deliver': 'delivery done',
  'delivery.cancel': 'delivery cancelled',
  'delivery.day': 'delivery day changed',
  'delivery.driver': 'delivery’s driver changed',
  'delivery.driverNote': 'delivery’s note for the driver changed',
  'delivery.first': 'delivery’s “deliver first” changed',
  'delivery.arrange': 'delivery route arranged',
  'delivery.order': 'delivery order changed by hand',
  'delivery.point': 'delivery’s location pinned',
  'delivery.fields': 'delivery’s own fields changed',
  'delivery.seen': 'delivery correction read',
  'delivery.status': 'delivery moved to another status',
  'delivery.photo': 'delivery photo asked for',
  'reconciliation.close': 'day closed for a driver',
  'employee.create': 'person added',
  'employee.import': 'person imported',
  'employee.save': 'person saved',
  'employee.archive': 'person switched off',
  'employee.restore': 'person switched on',
  'employee.delete': 'person deleted',
  'employee.password': 'password changed',
  'employee.code': 'code changed',
  'employee.photo': 'photo changed',
  'employee.photoRemove': 'photo removed',
  'employee.email': 'email changed',
  'employee.qr': 'QR sign-in issued',
  'employee.invite': 'invitation issued',
  'employee.passkey': 'passkey added',
  'employee.passkeyRemove': 'passkey removed',
  'employee.passkeysRemove': 'passkeys removed',
  'employee.passkeyRename': 'passkey renamed',
  'staff.setup': 'staff setup saved',
  'customer.setup': 'customer settings saved',
  'product.setup': 'product settings saved',
  'order.setup': 'order code format saved',
  'order.fieldSetup': 'order fields saved',
  'delivery.setup': 'delivery request code format saved',
  'delivery.fieldSetup': 'delivery fields saved',
  'flow.setup': 'statuses and rules saved',
  'flow.presses': 'who presses each step saved',
  'config.save': 'settings saved',
  'config.picture': 'picture saved',
  'client.create': 'client made',
  'client.delete': 'client deleted',
  'client.rootPassword': 'root password set',
  'client.move': 'client moved',
  'client.staffSwitches': 'staff switches saved',
  'client.staffSetup': 'staff setup saved',
  'client.customerSetup': 'customer settings set',
  'client.productSetup': 'product settings set',
  'client.orderSetup': 'order code format set',
  'client.orderFieldSetup': 'order fields set',
  'client.deliverySetup': 'delivery request code format set',
  'client.deliveryFieldSetup': 'delivery fields set',
  'client.signInMethods': 'sign-in methods set',
  'client.settingsShown': 'settings shown set',
  'client.flow': 'statuses and rules set',
  'client.presses': 'who presses each step set',
  'client.settings': 'settings saved',
  'client.picture': 'picture saved',
} as const;
export type ActionId = keyof typeof ACTIONS;

/** What a memo holds, the whole record as stored: `by` is the person's name as it was shown then,
 * `outcome` whether the change stood, and a change that did not has no `after`. A password, a photo
 * or a code's act holds neither record. The memo's one home, since the audit service owns no memo
 * schema. */
export const customerSaveMemoSchema = z.strictObject({
  by: z.string(),
  before: customerSchema.nullable(),
  after: customerSchema.nullable().optional(),
  outcome: z.enum(['saved', 'refused']).optional(),
});

/** An entry as the audit service takes it. */
export type ActivityEntry = {
  clientId: string;
  actorId: string;
  action: ActionId;
  targetId?: string;
  memo: Record<string, unknown>;
  timestamp: string;
};

/** A call to the audit service that did not answer as promised: `status` is the HTTP status, or
 * null when none came (refused, reset, timed out) or its shape was not the one promised. The
 * message never holds a key or a token. */
export class ActivityError extends Error {
  constructor(
    readonly status: number | null,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'ActivityError';
  }
}

type Connection = { fetch?: typeof fetch; timeoutMs?: number };

async function call(
  connection: Connection,
  url: string,
  init: { method: string; headers: Record<string, string>; body?: unknown },
  what: string,
) {
  const { fetch: send = fetch, timeoutMs = AUDIT_TIMEOUT_MS } = connection;
  try {
    return await send(url, {
      method: init.method,
      headers: {
        ...(init.body === undefined ? {} : { 'content-type': 'application/json' }),
        ...init.headers,
      },
      body: init.body === undefined ? null : JSON.stringify(init.body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    throw new ActivityError(null, `the audit service did not answer ${what}`, { cause: error });
  }
}

const tokenReplySchema = z.object({ token: z.string().min(1) });

export type ActivityClient = {
  /** Appends the entries in one call; a 201 means committed, anything else throws. */
  log(entries: ActivityEntry[]): Promise<void>;
  /** A read token for one client, for the keyed listener's holder to read with. */
  mintToken(clientId: string): Promise<string>;
  /** One page of what was done to one record of one client, newest written first, read under the key
   * with no token, and the cursor of the next page, or null at the last. A 400 is a cursor the log
   * refuses. */
  readTarget(
    clientId: string,
    targetId: string,
    page?: { after?: string; limit?: number },
  ): Promise<{ entries: ReadEntry[]; next: string | null }>;
  /** The same page of what one actor of one client did, newest written first. */
  readActor(
    clientId: string,
    actorId: string,
    page?: { after?: string; limit?: number },
  ): Promise<{ entries: ReadEntry[]; next: string | null }>;
};

/** The audit service's keyed listener: its write and its token mint. */
export function createActivityClient(
  connection: Connection & { baseUrl: string; key: string; readTimeoutMs?: number },
): ActivityClient {
  const keyed = { 'x-internal-access-key': connection.key };
  async function readKeyed(
    clientId: string,
    feed: 'by-target' | 'by-actor',
    subject: string,
    { after, limit }: { after?: string; limit?: number } = {},
  ) {
    const what = 'a read';
    const query = new URLSearchParams();
    if (limit !== undefined) query.set('limit', String(limit));
    if (after !== undefined) query.set('cursor', after);
    const response = await call(
      { ...connection, timeoutMs: connection.readTimeoutMs ?? AUDIT_READ_TIMEOUT_MS },
      `${connection.baseUrl}/api/activities/of/${encodeURIComponent(clientId)}/${feed}/${encodeURIComponent(subject)}?${query.toString()}`,
      { method: 'GET', headers: keyed },
      what,
    );
    if (response.status !== 200) {
      throw new ActivityError(
        response.status,
        `the audit service answered ${response.status} to ${what}`,
      );
    }
    const parsed = pageSchema.safeParse(await response.json().catch(() => null));
    if (!parsed.success)
      throw new ActivityError(null, 'the audit service sent entries in no known shape');
    return { entries: parsed.data.activities, next: parsed.data.nextCursor ?? null };
  }
  return {
    async log(entries) {
      const what = 'a write';
      const response = await call(
        connection,
        `${connection.baseUrl}/api/activities`,
        { method: 'POST', headers: keyed, body: { activities: entries } },
        what,
      );
      if (response.status !== 201) {
        throw new ActivityError(
          response.status,
          `the audit service answered ${response.status} to ${what}`,
        );
      }
    },
    async mintToken(clientId) {
      const what = 'a token';
      const response = await call(
        connection,
        `${connection.baseUrl}/api/read-tokens`,
        { method: 'POST', headers: keyed, body: { clientId } },
        what,
      );
      if (response.status !== 200) {
        throw new ActivityError(
          response.status,
          `the audit service answered ${response.status} to ${what}`,
        );
      }
      const parsed = tokenReplySchema.safeParse(await response.json().catch(() => null));
      if (!parsed.success)
        throw new ActivityError(null, 'the audit service sent a token in no known shape');
      return parsed.data.token;
    },
    readTarget: (clientId, targetId, page) => readKeyed(clientId, 'by-target', targetId, page),
    readActor: (clientId, actorId, page) => readKeyed(clientId, 'by-actor', actorId, page),
  };
}

const readEntrySchema = z.object({
  id: z.string(),
  clientId: z.string(),
  actorId: z.string(),
  action: z.string(),
  targetId: z.string().nullable(),
  memo: z.unknown(),
  createdAt: z.string(),
});
export type ReadEntry = z.infer<typeof readEntrySchema>;

const pageSchema = z.object({
  activities: z.array(readEntrySchema),
  nextCursor: z.string().min(1).optional(),
});

/** One record's entries, newest written first, from the open listener under a read token. */
export async function readEntriesByTarget(
  connection: Connection & { readUrl: string; token: string },
  targetId: string,
): Promise<ReadEntry[]> {
  const what = 'a read';
  const response = await call(
    connection,
    `${connection.readUrl}/api/activities/by-target/${encodeURIComponent(targetId)}`,
    { method: 'GET', headers: { authorization: `Bearer ${connection.token}` } },
    what,
  );
  if (response.status !== 200) {
    throw new ActivityError(
      response.status,
      `the audit service answered ${response.status} to ${what}`,
    );
  }
  const parsed = pageSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success)
    throw new ActivityError(null, 'the audit service sent entries in no known shape');
  return parsed.data.activities;
}

const failedSchema = z.looseObject({ failed: z.literal(true) });

/** Whether a delivery's cancel was its driver's report that they could not make it, as the record after it holds. */
export const reportedFailed = (after: unknown) => failedSchema.safeParse(after).success;

const standsSchema = z.looseObject({ state: z.string() });

/** Whether an order's cancel took only its rest, as the record after it holds: an order not cancelled by it stands. */
export const cancelledRest = (after: unknown) => {
  const stands = standsSchema.safeParse(after);
  return stands.success && stands.data.state !== 'cancelled';
};

/** What every memo carries: who made the change, as shown then, and the record before and after. */
const printedMemoSchema = z.looseObject({
  by: z.string(),
  before: z.unknown().optional(),
  after: z.unknown().optional(),
  outcome: z.enum(['saved', 'refused']).optional(),
  /** Set on the cancel of each delivery that a driver's day closed made, beside the close's own entry. */
  byClose: z.boolean().optional(),
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The name a record holds, when it holds one as text. */
const nameOf = (value: unknown) =>
  isRecord(value) && typeof value.name === 'string' ? value.name : null;

/** What changed, in a form every kind of record can carry: `new` for a record made, else the names
 * of the fields whose value differs, never a value. */
function changedFields(before: unknown, after: unknown): string | null {
  if (!isRecord(after)) return null;
  if (!isRecord(before)) return 'new';
  const names = [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((field) => field !== 'schemaVersion')
    .filter((field) => JSON.stringify(before[field]) !== JSON.stringify(after[field]))
    .sort();
  return names.length === 0 ? null : `changed: ${names.join(', ')}`;
}

/** One line of the printout: the time, the person as shown then, what was done, then what changed:
 * `refused` for a change that did not stand, else the name before and after when the record has one,
 * and `new` or the names of the fields that differ. An entry whose memo is in no known shape shows
 * the actor and the action alone. Never a value but a name, so no password, photo, key or token. */
export function entryLine(entry: ReadEntry): string {
  const label = (ACTIONS as Record<string, string>)[entry.action] ?? entry.action;
  const memo = printedMemoSchema.safeParse(entry.memo);
  if (!memo.success) return `${entry.createdAt}  ${entry.actorId}  ${label}`;
  const { by, before, after, outcome } = memo.data;
  const names = [nameOf(before), nameOf(after)];
  const what =
    outcome === 'refused'
      ? ['refused']
      : [
          names.some((name) => name !== null) ? `${names[0] ?? '-'} -> ${names[1] ?? '-'}` : null,
          changedFields(before, after),
        ];
  return [entry.createdAt, by, label, ...what.filter((part) => part !== null)].join('  ');
}

/** The actor id of a person of the company, as every entry they make carries it: the one home, for
 * the BFF that logs it, the fake that enters it and the read of what the person did. */
export const personActorId = (id: string) => `employee.${id}`;

/** The person an actor id names, for a history line's link to their page: none for the account's owner with no
 * person (`root`) or an operator. */
export const personIdOf = (actorId: string) => {
  const of = personActorId('');
  return actorId.startsWith(of) ? actorId.slice(of.length) || undefined : undefined;
};

/** The most lines a person's history shows at once; "more" asks for as many again. */
export const HISTORY_PAGE = 20;

/** The acts a person's own page lists: the last ten they did, no more and no cursor. */
export const OWN_ACTS = 10;

/** The acts a person's page names, from the log's list: what was done to the person. */
export const PERSON_ACTIONS = [
  'employee.create',
  'employee.import',
  'employee.save',
  'employee.archive',
  'employee.restore',
  'employee.delete',
  'employee.password',
  'employee.code',
  'employee.photo',
  'employee.photoRemove',
  'employee.email',
  'employee.qr',
  'employee.invite',
  'employee.passkey',
  'employee.passkeyRemove',
  'employee.passkeysRemove',
] as const satisfies readonly ActionId[];
const personActionSchema = z.enum(PERSON_ACTIONS);
export type PersonAction = z.infer<typeof personActionSchema>;

/** The fields of a save a line may name, in the order the person's page shows them; a company's own
 * field is named by its key and its label instead, after the note. */
export const PERSON_FIELDS = [
  'name',
  'code',
  'shortName',
  'department',
  'position',
  ...PERSONAL_ITEMS,
  'phone',
  'personalPhone',
  'note',
  'permissions',
] as const;
const ownNameSchema = z.strictObject({
  own: z.string(),
  label: z.strictObject({ vi: z.string(), en: z.string() }),
});
const changedSchema = z.union([z.enum(PERSON_FIELDS), ownNameSchema]);

/** One line of a person's history: the act, who did it as shown then, when, and for a save the names
 * of the fields it changed and never their values. */
export const personLineSchema = z.strictObject({
  id: z.string(),
  action: personActionSchema,
  by: z.string(),
  /** The id of the person `by` names; none where no person did it, or a back end that does not say. */
  byId: z.string().optional(),
  at: z.string(),
  changed: z.array(changedSchema).optional(),
});
export type PersonLine = z.infer<typeof personLineSchema>;

/** A page of lines and the cursor to ask for the next one, null at the last. `reached` is the time of
 * the oldest log entry the page read, whether or not it gave a line: the list is complete back to it,
 * which a page that read past entries giving no line cannot say by its last line. Optional, so a client
 * and a back end deployed apart still read each other. */
export const personHistoryReplySchema = z.strictObject({
  lines: z.array(personLineSchema),
  next: z.string().nullable(),
  reached: z.string().optional(),
});
export type PersonHistoryReply = z.infer<typeof personHistoryReplySchema>;

/** A person as a memo holds them, read as the store reads one: a limit tightened since never hides the
 * person's history. */
const storedEmployee = storedRecordOf(PERSON_KIND, employeeSchema);

/** The names of the fields a save changed, among those the person's page shows the viewer: a unit by
 * its id, a field switched off or removed from the setup and a key the page does not know never, the
 * personal items to who sees them, and the permissions to the root alone. */
function changedNames(
  before: unknown,
  after: unknown,
  { setup, root, sees }: { setup: StaffSetup; root: boolean; sees: boolean },
) {
  const was = storedEmployee.safeParse(before);
  const now = storedEmployee.safeParse(after);
  if (!was.success || !now.success) return [];
  const [a, b] = [was.data, now.data];
  const { fields, customFields } = staffConfig(setup);
  const differs = (x: unknown, y: unknown) => JSON.stringify(x) !== JSON.stringify(y);
  const extra = (key: string) => differs(a.extra[key], b.extra[key]);
  const names: z.infer<typeof changedSchema>[] = [];
  if (a.name !== b.name) names.push('name');
  if (a.code !== b.code) names.push('code');
  if (fields.shortName && differs(a.shortName, b.shortName)) names.push('shortName');
  if (a.department?.id !== b.department?.id) names.push('department');
  if (a.position?.id !== b.position?.id) names.push('position');
  for (const item of PERSONAL_ITEMS) {
    if (sees && fields[item] && differs(a.personal?.[item], b.personal?.[item])) names.push(item);
  }
  if (extra('phone')) names.push('phone');
  if (fields.personalPhone && extra('personalPhone')) names.push('personalPhone');
  if (extra('note')) names.push('note');
  for (const field of customFields) {
    if (extra(field.key)) names.push({ own: field.key, label: field.label });
  }
  if (root && PERMISSIONS.some((id) => a.permissions[id] !== b.permissions[id])) {
    names.push('permissions');
  }
  return names;
}

/** Whether the person's page shows an act to this viewer, on either side of the history: the photo, email, QR and
 * passkey acts only while the company keeps that item, and the QR and passkey acts to the root alone (or, given
 * `ownTarget`, an act on the viewer's own record: one's own passkey acts are shown to the person too),
 * as the page shows those panels. */
function shown(
  action: ActionId,
  { setup, root }: { setup: StaffSetup; root: boolean },
  ownTarget = false,
) {
  const { fields } = staffConfig(setup);
  switch (action) {
    case 'employee.photo':
    case 'employee.photoRemove':
      return fields.avatar;
    case 'employee.email':
      return fields.email;
    case 'employee.qr':
    case 'employee.invite':
      return fields.qr && root;
    case 'employee.passkey':
    case 'employee.passkeyRemove':
    case 'employee.passkeysRemove':
      return fields.passkey && (root || ownTarget);
    default:
      return true;
  }
}

/** What one entry of the log says to a person's page, or null for none: an act that is not one done
 * to a person, a refused attempt, a memo in no known shape. The one home of what a line may name, for
 * the BFF and the fake alike. */
export function personLineOf(
  entry: ReadEntry,
  viewer: { setup: StaffSetup; root: boolean; sees: boolean },
): PersonLine | null {
  const action = personActionSchema.safeParse(entry.action);
  const memo = printedMemoSchema.safeParse(entry.memo);
  if (!action.success || !memo.success || memo.data.outcome === 'refused') return null;
  if (!shown(action.data, viewer)) return null;
  const byId = personIdOf(entry.actorId);
  const line = {
    id: entry.id,
    action: action.data,
    by: memo.data.by,
    ...(byId === undefined ? {} : { byId }),
    at: entry.createdAt,
  };
  if (action.data !== 'employee.save') return line;
  const changed = changedNames(memo.data.before, memo.data.after, viewer);
  return changed.length === 0 ? line : { ...line, changed };
}

/** An act of a person's own that the person's page shows on neither side of its history: a key renamed. */
export const UNSHOWN_ACTIONS = ['employee.passkeyRename'] as const satisfies readonly ActionId[];

/** The acts only the operator makes, on clients: no person of a company does them. */
export const OPERATOR_ACTIONS = [
  'client.create',
  'client.delete',
  'client.rootPassword',
  'client.move',
  'client.staffSwitches',
  'client.staffSetup',
  'client.customerSetup',
  'client.productSetup',
  'client.orderSetup',
  'client.orderFieldSetup',
  'client.deliverySetup',
  'client.deliveryFieldSetup',
  'client.signInMethods',
  'client.settingsShown',
  'client.flow',
  'client.presses',
  'client.settings',
  'client.picture',
] as const satisfies readonly ActionId[];

/** Every act the company's app logs with a person as its actor: the whole of `ACTIONS` but the
 * operator's. A test fails when an action is added and is in neither list. */
export const OWN_ACTIONS = [
  'customer.save',
  'customer.create',
  'customer.import',
  'customer.delete',
  'customer.link',
  'customer.linkOff',
  'customer.place',
  'product.save',
  'product.create',
  'product.import',
  'product.delete',
  'product.count',
  'product.receive',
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
  'order.seen',
  'order.urgent',
  'order.photo',
  'order.memo',
  'order.memoDelete',
  'order.return',
  'order.payment',
  'order.paymentCancel',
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
  'delivery.arrange',
  'delivery.order',
  'delivery.point',
  'delivery.fields',
  'delivery.seen',
  'delivery.status',
  'delivery.photo',
  'reconciliation.close',
  ...PERSON_ACTIONS,
  'staff.setup',
  'customer.setup',
  'product.setup',
  'order.setup',
  'order.fieldSetup',
  'delivery.setup',
  'delivery.fieldSetup',
  'flow.setup',
  'flow.presses',
  'config.save',
  'config.picture',
] as const satisfies readonly ActionId[];
const ownActionSchema = z.enum(OWN_ACTIONS);
export type OwnAction = z.infer<typeof ownActionSchema>;

/** The kinds of record an act of a person's may name besides a person. */
export const REF_KINDS = ['order', 'delivery', 'driverDay', 'customer', 'product'] as const;

/** The record an act was on, as far as a line may name it: its kind, its id, and its code as people
 * read it (an order's number `DH-…`, a delivery request's `GH-…`, a customer's or product's code, a
 * driver's code for the driver's day), and the day where the record's page is under a day. Never a
 * name or a value. A deleted customer's or product's line carries it too, and its page is gone: the
 * screen knows a delete by the line's action and draws the code as words, no link. Carried at the human's word (2026-12-05: "show the code only"). */
export const refSchema = z.strictObject({
  kind: z.enum(REF_KINDS),
  id: z.string(),
  code: z.string(),
  day: daySchema.optional(),
});
export type Ref = z.infer<typeof refSchema>;

/** The right that opens each kind of record a line links: a customer's, a product's and an order's page
 * each its own "see", a delivery request's and a driver's day the delivery requests'. */
export const REF_SEES = {
  customer: 'customers.canView',
  product: 'products.canView',
  order: 'orders.canView',
  delivery: 'deliveries.canView',
  driverDay: 'deliveries.canView',
} as const satisfies Record<Ref['kind'], PermissionId>;

/** One line of what a person did: the act, when, for an act on another person that person's id, for
 * a save of a person the names of the fields it changed, and for an act on a record of another kind
 * that record's reference (its code alone, and only to a viewer who may open its page; a deleted
 * record's too, as it was). Never a record's name or a value. */
export const ownLineSchema = z.strictObject({
  id: z.string(),
  action: ownActionSchema,
  at: z.string(),
  target: z.string().optional(),
  changed: z.array(changedSchema).optional(),
  ref: refSchema.optional(),
  /** As an order's history line says them (`orderActSchema`): a driver's report, and a cancel of the rest alone. */
  failed: z.literal(true).optional(),
  rest: z.literal(true).optional(),
});
export type OwnLine = z.infer<typeof ownLineSchema>;

/** A page of what a person did and the cursor of the next page, null at the last. */
export const ownHistoryReplySchema = z.strictObject({
  lines: z.array(ownLineSchema),
  next: z.string().nullable(),
  /** The time of the oldest log entry the page read, as the person's history says. */
  reached: z.string().optional(),
});
export type OwnHistoryReply = z.infer<typeof ownHistoryReplySchema>;

/** The last acts the signed-in person did themselves, newest first, at most `OWN_ACTS`. */
export const ownActsReplySchema = z.strictObject({
  lines: z.array(ownLineSchema).max(OWN_ACTS),
});
export type OwnActsReply = z.infer<typeof ownActsReplySchema>;

const codedSchema = z.looseObject({ code: z.string().min(1) });
const numberedSchema = z.looseObject({
  number: z.string().min(1),
  day: daySchema.optional(),
});
const closedDaySchema = z.looseObject({
  day: daySchema,
  driver: z.looseObject({ id: z.string(), code: z.string().min(1) }),
});

/** The record an entry was on, read from its memo (the record after the act, else before it, as the
 * act wrote it: a delete's is the record as it was) and its target: none when the memo holds no code
 * for it. */
function refOf(entry: ReadEntry, memo: z.infer<typeof printedMemoSchema>): Ref | null {
  const record = memo.after ?? memo.before;
  const id = entry.targetId;
  if (id === null) return null;
  const [kind] = entry.action.split('.');
  if (kind === 'customer' || kind === 'product') {
    const coded = codedSchema.safeParse(record);
    return coded.success ? { kind, id, code: coded.data.code } : null;
  }
  if (kind === 'order' || kind === 'delivery') {
    const numbered = numberedSchema.safeParse(record);
    if (!numbered.success || numbered.data.day === undefined) return null;
    return { kind, id, code: numbered.data.number, day: numbered.data.day };
  }
  if (entry.action === 'reconciliation.close') {
    const closed = closedDaySchema.safeParse(record);
    if (!closed.success) return null;
    return {
      kind: 'driverDay',
      id: closed.data.driver.id,
      code: closed.data.driver.code,
      day: closed.data.day,
    };
  }
  return null;
}

/** What one entry the person made says on their page, or null for none: an act of no company
 * person, a refused attempt, a memo in no known shape, an item the company switched off, or a
 * passkey or QR act to a viewer who is not the root (a passkey act on the viewer's own record shows to them when `own`). An act on another person carries their id; an
 * act on a record of another kind (a delete's included) carries its reference, when the viewer may open the pages of
 * that kind (`opens`, asked with the record's kind, none unless given) and the memo holds the record's code, else it is
 * the act alone. */
export function ownLineOf(
  entry: ReadEntry,
  viewer: {
    setup: StaffSetup;
    root: boolean;
    sees: boolean;
    self: string;
    opens?: (kind: Ref['kind']) => boolean;
    /** The viewer reads their own acts (not another person's): their own passkey acts show to them. */
    own?: boolean;
  },
): OwnLine | null {
  const action = ownActionSchema.safeParse(entry.action);
  const memo = printedMemoSchema.safeParse(entry.memo);
  if (!action.success || !memo.success || memo.data.outcome === 'refused') return null;
  const ownTarget = viewer.own === true && entry.targetId === viewer.self;
  if (!shown(action.data, viewer, ownTarget)) return null;
  // The close wrote a cancel for each delivery so that the order's history can say it; the person's own page
  // has the close's line, which says the same once.
  if (memo.data.byClose === true) return null;
  const line: OwnLine = {
    id: entry.id,
    action: action.data,
    at: entry.createdAt,
    ...(action.data === 'delivery.cancel' && reportedFailed(memo.data.after)
      ? { failed: true as const }
      : {}),
    ...(action.data === 'order.cancel' && cancelledRest(memo.data.after)
      ? { rest: true as const }
      : {}),
  };
  if (!action.data.startsWith('employee.')) {
    const ref = refOf(entry, memo.data);
    return ref !== null && viewer.opens?.(ref.kind) ? { ...line, ref } : line;
  }
  const target = entry.targetId !== null && entry.targetId !== viewer.self ? entry.targetId : null;
  const changed =
    action.data === 'employee.save' ? changedNames(memo.data.before, memo.data.after, viewer) : [];
  return {
    ...line,
    ...(target === null ? {} : { target }),
    ...(changed.length === 0 ? {} : { changed }),
  };
}
