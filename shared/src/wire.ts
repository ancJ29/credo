import { z } from 'zod';
import {
  logoIsValid,
  type PictureKind,
  pictureKindSchema,
  settingsShownSchema,
  tenantConfigSchema,
} from './config';
import { TAGS_PER_CALL } from './c-storage';
import { dayIsValid, numbersGivenSchema, staffSwitchesSchema } from './fields';
import { idSchema, ULID } from './ids';
import { permissionLayerSchema } from './permissions';
import { boxNameSchema, clientCodeSchema, KEPT_CODES, passkeyNameSchema } from './records';
import { typedNameSchema, typedPhoneSchema } from './signups';

export const ROUTES = {
  config: '/api/config',
  /** A picture's save, under it: `PUT /api/pictures/<kind>`, the company in the header. */
  pictures: '/api/pictures',
  /** The phone-app description of a company: `GET /api/manifest/<code>`, no sign-in. */
  manifest: '/api/manifest',
  /** The one call a page makes when the back end's body encoding is on: `POST`, its body the call
   * sealed (`tunnel.ts`). */
  request: '/api/request',
  signIn: '/api/auth/sign-in',
  signOut: '/api/auth/sign-out',
  me: '/api/auth/me',
  /** The last acts the signed-in person did themselves: `GET`, the session's own person, no id in the address. */
  ownActs: '/api/auth/me/acts',
  /** The signed-in person's own photo: `GET`, the session's own record only, no id in the address; where the company keeps photos. */
  ownPhoto: '/api/auth/me/photo',
  /** The first setup of a new company: `POST`, and `POST /quiet` under it (`firstSetupQuietRoute`). */
  firstSetup: '/api/first-setup',
  operatorSignOut: '/api/operator/sign-out',
  operatorMe: '/api/operator/me',
  operatorPasskeyOptions: '/api/operator/passkey/options',
  operatorPasskeySignIn: '/api/operator/passkey/sign-in',
  operatorJoinOptions: '/api/operator/join/options',
  operatorJoin: '/api/operator/join',
  operatorPasskeys: '/api/operator/passkeys',
  operatorClients: '/api/operator/clients',
  operatorOperators: '/api/operator/operators',
  operatorServices: '/api/operator/services',
  operatorOwnerPhone: '/api/operator/owner-phone',
  operatorBoxes: '/api/operator/boxes',
  staffSetup: '/api/staff-setup',
  customerSetup: '/api/customer-setup',
  productSetup: '/api/product-setup',
  /** The root's own fields of orders (the operator's is `clientOrderFieldsRoute`). */
  orderFields: '/api/order-fields',
  /** The root's own fields of delivery notes (the operator's is `clientDeliveryFieldsRoute`). */
  deliveryFields: '/api/delivery-fields',
  /** The root's code format of orders and of delivery requests. */
  orderSetup: '/api/order-setup',
  deliverySetup: '/api/delivery-setup',
  /** The root's statuses, map and rules (the operator's is `clientFlowRoute`). */
  flowSetup: '/api/flow-setup',
  /** Who presses each step, as the root saves it. */
  flowPresses: '/api/flow-setup/presses',
  employees: '/api/employees',
  customers: '/api/customers',
  products: '/api/products',
  orders: '/api/orders',
  deliveries: '/api/deliveries',
  reconciliations: '/api/reconciliations',
  /** A customer's own unfinished orders: `GET`, by the private link alone, which the handle header carries. No id. */
  track: '/api/track',
  /** The drivers' stored orders (`roundRoutes`). */
  rounds: '/api/rounds',
} as const;

/** A list's import, under its own route: the root's, up to a call's rows. */
export const listImportRoute = (list: 'customers' | 'products') => `${ROUTES[list]}/import`;

/** A person's own routes, under `ROUTES.employees`. */
export const employeeRoutes = {
  one: (id: string) => `${ROUTES.employees}/${id}`,
  archive: (id: string) => `${ROUTES.employees}/${id}/archive`,
  restore: (id: string) => `${ROUTES.employees}/${id}/restore`,
  delete: (id: string) => `${ROUTES.employees}/${id}/delete`,
  password: (id: string) => `${ROUTES.employees}/${id}/password`,
  photo: (id: string) => `${ROUTES.employees}/${id}/photo`,
  history: (id: string) => `${ROUTES.employees}/${id}/history`,
  historyBy: (id: string) => `${ROUTES.employees}/${id}/history/by`,
};

/** A customer's own route, under `ROUTES.customers`. */
export const customerRoutes = {
  one: (id: string) => `${ROUTES.customers}/${id}`,
  /** The customer's private link to their orders: `POST` gives it, `DELETE` turns it off. */
  link: (id: string) => `${ROUTES.customers}/${id}/link`,
};

/** A product's own route, under `ROUTES.products`. */
export const productRoutes = {
  one: (id: string) => `${ROUTES.products}/${id}`,
  /** The product's two figures and the changes of the last days. */
  stock: (id: string) => `${ROUTES.products}/${id}/stock`,
  /** What was counted on the shelf. */
  count: (id: string) => `${ROUTES.products}/${id}/count`,
  /** What came in from outside. */
  received: (id: string) => `${ROUTES.products}/${id}/stock/received`,
};

/** An order's own routes, under `ROUTES.orders`: the id alone finds it, since it says the day it was made. */
export const orderRoutes = {
  one: (id: string) => `${ROUTES.orders}/${id}`,
  confirm: (id: string) => `${ROUTES.orders}/${id}/confirm`,
  send: (id: string) => `${ROUTES.orders}/${id}/send`,
  cancel: (id: string) => `${ROUTES.orders}/${id}/cancel`,
  /** A confirmed order taken back to draft. */
  reopen: (id: string) => `${ROUTES.orders}/${id}/reopen`,
  /** A confirmed order's lines and note put right before its goods are set aside. */
  correct: (id: string) => `${ROUTES.orders}/${id}/correct`,
  /** The order's "corrected" mark read, and cleared. */
  seen: (id: string) => `${ROUTES.orders}/${id}/seen`,
  /** The order marked urgent, or not. */
  urgent: (id: string) => `${ROUTES.orders}/${id}/urgent`,
  /** The values of the company's own fields changed on an order not cancelled. */
  fields: (id: string) => `${ROUTES.orders}/${id}/fields`,
  /** The order left with no company delivery: at the counter or with an outside carrier. */
  outside: (id: string) => `${ROUTES.orders}/${id}/outside`,
  /** The carrier's name and tracking code of an order sent and not delivered, put right. */
  carrier: (id: string) => `${ROUTES.orders}/${id}/carrier`,
  /** An order sent with a carrier marked delivered. */
  outsideDone: (id: string) => `${ROUTES.orders}/${id}/outside-done`,
  /** A waiting delivery note marked delivered by the office, in its driver's place. */
  delivered: (id: string) => `${ROUTES.orders}/${id}/delivered`,
  /** The order moved to another of the company's statuses inside its stage. */
  status: (id: string) => `${ROUTES.orders}/${id}/status`,
  /** The order's goods counted. */
  count: (id: string) => `${ROUTES.orders}/${id}/count`,
  /** The customer's answer to what the count found short. */
  short: (id: string) => `${ROUTES.orders}/${id}/short`,
  /** A payment recorded against the order. */
  payments: (id: string) => `${ROUTES.orders}/${id}/payments`,
  /** A memo written beside the order, and one deleted. */
  memos: (id: string) => `${ROUTES.orders}/${id}/memos`,
  memo: (id: string, memoId: string) => `${ROUTES.orders}/${id}/memos/${memoId}`,
  /** One of the order's payments cancelled. */
  paymentCancel: (id: string, paymentId: string) =>
    `${ROUTES.orders}/${id}/payments/${paymentId}/cancel`,
  /** The goods of a cancelled order or delivery received back in the warehouse. */
  receivedBack: (id: string) => `${ROUTES.orders}/${id}/received-back`,
  /** A customer's return of a fulfilled order. */
  return: (id: string) => `${ROUTES.orders}/${id}/return`,
  /** Asking where one photo of the order's message may be sent. */
  photoAddress: (id: string) => `${ROUTES.orders}/${id}/photo-address`,
  /** Saying that an asked photo's picture arrived. */
  photoSent: (id: string) => `${ROUTES.orders}/${id}/photo-sent`,
  /** The addresses the order's photos are read from. */
  photos: (id: string) => `${ROUTES.orders}/${id}/photos`,
  /** Who acted on the order, and when: names only. */
  history: (id: string) => `${ROUTES.orders}/${id}/history`,
};

/** A delivery request's own routes, under `ROUTES.deliveries`: the id alone finds it, since it says the day it
 * was made. */
export const deliveryRoutes = {
  cancel: (id: string) => `${ROUTES.deliveries}/${id}/cancel`,
  /** The delivery moved to another of the company's statuses inside its stage. */
  status: (id: string) => `${ROUTES.deliveries}/${id}/status`,
  deliver: (id: string) => `${ROUTES.deliveries}/${id}/deliver`,
  /** The driver's own waiting delivery that could not be made, with a reason. */
  fail: (id: string) => `${ROUTES.deliveries}/${id}/fail`,
  /** The delivery's "corrected" mark read by its driver, and cleared. */
  seen: (id: string) => `${ROUTES.deliveries}/${id}/seen`,
  /** The delivery day of a waiting delivery, changed in place. */
  day: (id: string) => `${ROUTES.deliveries}/${id}/day`,
  /** The driver of a waiting delivery, changed in place. */
  driver: (id: string) => `${ROUTES.deliveries}/${id}/driver`,
  /** The memo for the driver of a waiting delivery, changed or taken off. */
  driverNote: (id: string) => `${ROUTES.deliveries}/${id}/driver-note`,
  /** The point of a waiting delivery's address. */
  point: (id: string) => `${ROUTES.deliveries}/${id}/point`,
  /** The values of the company's own fields changed on a delivery note not cancelled. */
  fields: (id: string) => `${ROUTES.deliveries}/${id}/fields`,
  photo: (id: string) => `${ROUTES.deliveries}/${id}/photo`,
  /** Asking where the delivery's photo may be sent. */
  photoAddress: (id: string) => `${ROUTES.deliveries}/${id}/photo-address`,
  /** Saying that an asked photo's picture arrived. */
  photoSent: (id: string) => `${ROUTES.deliveries}/${id}/photo-sent`,
  /** The addresses the photos of the note's message are read from. */
  messagePhotos: (id: string) => `${ROUTES.deliveries}/${id}/message-photos`,
};

/** The drivers' stored orders of a delivery day, under `ROUTES.rounds`: they are read in the copy `rounds`. */
export const roundRoutes = {
  /** One driver's day put in an order. */
  order: (day: string) => `${ROUTES.rounds}/${day}/order`,
  /** One driver's waiting notes of a day given to another driver. */
  driver: (day: string) => `${ROUTES.rounds}/${day}/driver`,
};

/** A driver's day closed, under `ROUTES.reconciliations`: a closed day is read in its day's copy. */
export const reconciliationRoutes = {
  close: (day: string, driverId: string) => `${ROUTES.reconciliations}/${day}/${driverId}/close`,
};

/** The client's code, on every call of a client's: it scopes the call to a tenant and proves
 * nothing, as the handle does. The operator's routes never read it. */
export const CLIENT_HEADER = 'x-client-code';

/** The header the front door sends its key in, on every call it passes on. */
export const FRONT_DOOR_HEADER = 'x-front-door-key';

/** The session handle, on every call after sign-in. */
export const AUTH_HEADER = 'x-auth-id';
/** The device id the UI minted, on sign-in. */
export const DEVICE_HEADER = 'x-device-id';
/** The plain key, on a call to an `on` back end that goes plain: it opens the 406 gate and nothing else, and
 * never goes inside a sealed call. */
export const PLAIN_KEY_HEADER = 'x-plain-key';

/** The forms a page knows (`pageForms()`), on a company's calls: a back end whose kind of record has a
 * newer form refuses the page's act on that kind, and a call with none is not judged. */
export const PAGE_FORMS_HEADER = 'x-page-forms';
/** The detail of the 412 that says the page is behind the back end: the page shows its bar and keeps
 * what was typed. Not a 409, which an add reads as "that code is taken". */
export const PAGE_BEHIND = 'page-behind';

/** Text the BFF puts in a record key or hashes. A lone surrogate cannot be encoded into a URL, and
 * an unbounded one is a body-sized key, so both are refused here as a 400. */
const boundedText = (maxLength: number) =>
  z
    .string()
    .min(1)
    .max(maxLength)
    .refine((text) => text.isWellFormed(), 'well-formed text');

export const signInRequestSchema = z.strictObject({
  name: boundedText(200),
  password: boundedText(1024),
});
export type SignInRequest = z.infer<typeof signInRequestSchema>;

export const userViewSchema = z.strictObject({
  name: z.string(),
  root: z.boolean(),
  /** What the person may do, resolved by the BFF; none when the answer predates the field. */
  permissions: permissionLayerSchema.default({}),
  /** The person signed in, by their id in the staff's list, which says what is theirs among the records
   * a device holds; none for the root of a company with no person of hers. */
  person: idSchema.optional(),
});
export type UserView = z.infer<typeof userViewSchema>;

/** The words of the first setup an owner may put off for good: the setup's first question, its
 * reminder, and the reminder to name people. */
export const FIRST_SETUP_QUIET = ['ask', 'setup', 'names'] as const;

/** Where the first setup of a company stands, told to its owner alone: `ask` is whether the app opens
 * on it, `quiet` what she has put off. */
export const firstSetupViewSchema = z.strictObject({
  state: z.enum(['open', 'begun', 'done']),
  ask: z.boolean(),
  quiet: z.array(z.enum(FIRST_SETUP_QUIET)),
});
export type FirstSetupView = z.infer<typeof firstSetupViewSchema>;

/** Where a word of the first setup is put off: the owner's. */
export const firstSetupQuietRoute = `${ROUTES.firstSetup}/quiet`;

export const sessionReplySchema = z.strictObject({
  authId: z.string(),
  expiresAt: z.number(),
  user: userViewSchema,
  firstSetup: firstSetupViewSchema.optional(),
});
export type SessionReply = z.infer<typeof sessionReplySchema>;
/** What the BFF sends: the permissions are the reader's to default. */
export type SessionReplyBody = z.input<typeof sessionReplySchema>;

export const meReplySchema = z.strictObject({
  user: userViewSchema,
  firstSetup: firstSetupViewSchema.optional(),
});
export type MeReply = z.infer<typeof meReplySchema>;
export type MeReplyBody = z.input<typeof meReplySchema>;

/** A picture as the settings' reply names it: where it is served, and the tag it is at, which the
 * save sends back. */
export const pictureViewSchema = z.strictObject({ address: z.string(), version: z.string() });
export type PictureView = z.infer<typeof pictureViewSchema>;

/** Each kind's picture, or null where none is held. */
export const picturesSchema = z.strictObject({
  logo: pictureViewSchema.nullable(),
  'logo-on-colour': pictureViewSchema.nullable(),
  /** The icons are never null in a reply: where none is stored the view names the drawn one, with
   * the version `''` (no picture to save over). */
  'tab-icon': pictureViewSchema.nullable(),
  'app-icon': pictureViewSchema.nullable(),
}) satisfies z.ZodType<Record<PictureKind, PictureView | null>>;
export type Pictures = z.infer<typeof picturesSchema>;

/** Where a picture is served: the address names the company, since an `img` sends no header, and
 * carries the tag the picture is at, so a new picture is a new address. */
export const pictureAddress = (code: string, kind: PictureKind, tag: string) =>
  `${ROUTES.pictures}/${code}/${kind}?v=${tag}`;

/** The inverse of `pictureAddress`: the code, kind and version a picture's address names, when the text is that address and nothing around it (no host, no other path, no size); else `null`. */
export function pictureOfAddress(
  text: string,
): { code: string; kind: PictureKind; version: string } | null {
  const found = new RegExp(`^${ROUTES.pictures}/([^/?]+)/([^/?]+)\\?v=([^&]+)$`).exec(text);
  if (!found) return null;
  const code = clientCodeSchema.safeParse(found[1]);
  const kind = pictureKindSchema.safeParse(found[2]);
  const version = tagSchema.safeParse(found[3]);
  return code.success && kind.success && version.success
    ? { code: code.data, kind: kind.data, version: version.data }
    : null;
}

/** Where a company's phone-app description is served: the browser fetches it by itself, so the
 * address stays plain (`PLAIN_ROUTES`). */
export const manifestAddress = (code: string) => `${ROUTES.manifest}/${code}`;

/** No picture of any kind: what a reply that predates the field means. */
export const NO_PICTURES: Pictures = {
  logo: null,
  'logo-on-colour': null,
  'tab-icon': null,
  'app-icon': null,
};

/** The address of an icon's smaller size, 192 pixels, which an iPhone's home screen takes. */
export const smallAddress = (address: string) => `${address}&size=192`;

/** The settings with the version they were read at, and the company's pictures; a save sends the
 * version back. */
export const configDocSchema = z.strictObject({
  config: tenantConfigSchema,
  version: z.string(),
  pictures: picturesSchema.default(NO_PICTURES),
  /** The groups of its Settings the company is shown: served once the operator has saved them. */
  shown: settingsShownSchema.optional(),
});
export type ConfigDoc = z.infer<typeof configDocSchema>;

/** c-storage's tag, the version of a record, as it sends it back in `If-Match`: a ulid made anew at
 * every write, compared with another and never worked out. Anything else can never match, so it is
 * refused here as a 400 and not left to c-storage's. */
export const tagSchema = z.string().regex(ULID, 'a version');

/** A delete's body, for a customer and a product alike: the version the page read. */
export const deleteRecordRequestSchema = z.strictObject({ version: tagSchema });
export type DeleteRecordRequest = z.infer<typeof deleteRecordRequestSchema>;

/** The detail a delete's own 404 carries where the record is gone already: a customer or a product the
 * list does not hold, a person deleted before. The app reads it as the end the delete wanted; a 404
 * without it is an error (a person's id never there, a server with no such route). */
export const RECORD_DELETED = 'deleted';

/** The detail of the 409 a save answers where the code it gives is held by another record of the list
 * (or is `ROOT`, for a person): a refusal of the code alone, with no `current`, which is how it is told
 * from a version that moved. */
export const CODE_TAKEN = 'code-taken';

/** The detail of the 400 a send, a move or a delivered answers where the driver's day is closed for the
 * delivery's day: the app says so in words (`failedWords`). */
export const DAY_CLOSED = 'day-closed';

/** The detail of the 400 a photo's ask or arrival answers where a delivery that no longer waits holds as
 * many photos as it may (`PROOF_MAX`). */
export const PHOTOS_FULL = 'photos-full';

/** The detail of the 413 an add or an import answers when its list holds as much as a list may, told
 * apart by it from a body too large for the call. */
export const LIST_FULL = 'list-full';

/** The copies a browser keeps, each whole: the lists, `stock`, the products' two figures, `list-fields`, the own fields of the lists, and `rounds`, the drivers' stored orders. */
export const LIST_COPIES = [
  'staff',
  'customers',
  'products',
  'stock',
  'list-fields',
  'rounds',
] as const;
type ListCopy = (typeof LIST_COPIES)[number];
/** The lists kept a day at a time: a copy of each day. */
export const DAY_COPIES = ['orders', 'deliveries', 'closed-days'] as const;
export type DayCopy = (typeof DAY_COPIES)[number];
export type CopyKind = ListCopy | DayCopy;
/** One copy by its name: its kind and, for a list kept by day, the day. */
export type CopyName = ListCopy | `${DayCopy}/${string}`;

/** The name of a day's copy. */
export const dayCopy = <K extends DayCopy>(kind: K, day: string) => `${kind}/${day}` as const;
/** What a copy's name says: its kind, and the day of one kept by day. */
export function copyPartsOf(name: CopyName) {
  const [kind, day] = name.split('/') as [ListCopy] | [DayCopy, string];
  return day === undefined ? { kind: kind as ListCopy, day } : { kind: kind as DayCopy, day };
}
const dayCopySchema = z.custom<`${DayCopy}/${string}`>(
  (name) =>
    DAY_COPIES.some(
      (kind) =>
        dayIsValid(String(name).slice(`${kind}/`.length)) && String(name).startsWith(`${kind}/`),
    ),
  'a list and a real day',
);
const copyNameSchema = z.enum(LIST_COPIES).or(dayCopySchema);

/** One copy by itself, for a reader that is not the app (the seeds, the walk): asked with the version
 * held (none when it holds no copy), it is answered whole or says nothing changed. */
export const copyRoute = (name: CopyName) => `/api/copies/${name}`;

/** How many versions the staff's copy's version holds before the build: the tags of its list and of the
 * sign-ins, and the versions of the setup, the switches and the sign-in methods, which are parts of the
 * one settings record. */
export const STAFF_COPY_TAGS = 5;
/** A copy's version, compared with another and never worked out: a list's is the tag its record is at
 * in the store. The staff's copy is put together, so its version is the tags and the versions of what it
 * is made from side by side, the list's first and a part not there leaving its place empty, then the
 * back end's build: `<tag>.<tag>.….<build>`, and after it, for a person who is not sent the personal
 * items, their mark (`PERSONAL_MARK`). */
const copyVersionSchema = tagSchema
  .or(
    // A list made for a person who is not sent every price or the copy itself: its tag, the sight's letter
    // (`PRICE_MARKS`), the letter of a day's orders sent without their own fields (`ORDER_FIELDS_MARK`)
    // and the letter of a copy read as empty (`WITHHELD_MARK`), each after a dot.
    z
      .string()
      .regex(
        new RegExp(`^${ULID.source.slice(1, -1)}(?:\\.[cn])?(?:\\.f)?(?:\\.w)?$`),
        'a version',
      ),
  )
  .or(
    z
      .string()
      .regex(
        new RegExp(
          `^(?:(?:${ULID.source.slice(1, -1)})?\\.){${STAFF_COPY_TAGS}}[\\w-]{1,64}(?:\\.p)?$`,
        ),
        'a version',
      ),
  );
/** What stands for the version of a list no write has made yet. */
const NO_LIST = z.literal('');

/** A copy route's query: the version held, absent for no copy. */
export const copyQuerySchema = z.strictObject({ version: copyVersionSchema.optional() });

/** The one call that reads the copies a device keeps, as many as it wants at once: those a page opens on,
 * and each minute every one it holds. */
export const COPIES_ROUTE = '/api/copies';

/** The copies wanted, each with the version held: null where none is, `''` for one that a write left
 * without a version to go by, and for a list no write has made yet. */
const heldCopiesSchema = z.partialRecord(copyNameSchema, copyVersionSchema.or(NO_LIST).nullable());
export type HeldCopies = z.infer<typeof heldCopiesSchema>;
/** The most copies one call names. One call to the store reads {@link TAGS_PER_CALL} names, a copy asks for one and the
 * staff's for two; the bound is kept at that less the staff's version slots, three lower than the reads
 * need. */
export const HELD_COPIES_MAX = TAGS_PER_CALL - STAFF_COPY_TAGS + 1;

export const copiesRequestSchema = z.strictObject({
  held: heldCopiesSchema.refine((held) => {
    const { length } = Object.keys(held);
    return length > 0 && length <= HELD_COPIES_MAX;
  }, 'one copy or more, as many as one call reads'),
  /** The app asks by itself, each minute, which is no use of the session. */
  renew: z.literal(false).optional(),
});
export type CopiesRequest = z.infer<typeof copiesRequestSchema>;
/** Each copy that is no longer at the version held, whole with its version now, its data to be read by
 * its own schema; those that moved too and found no room in this answer, to be asked for again; those that
 * moved and could not be read, which fail alone and are not asked for again at once; and who is asking as
 * the BFF resolves them now, so that a right taken away stops being drawn whatever the device holds. A copy
 * named in none of the three stands as it is held. */
export const copiesReplySchema = z.strictObject({
  moved: z.partialRecord(
    copyNameSchema,
    z.strictObject({ version: copyVersionSchema.or(NO_LIST), data: z.unknown() }),
  ),
  left: z.array(copyNameSchema),
  failed: z.array(copyNameSchema),
  user: userViewSchema,
  /** The back end's build, only to a call that sent the page's forms: a page of before the header
   * refuses an answer with a field more. */
  build: z.string().optional(),
});
export type CopiesReply = z.infer<typeof copiesReplySchema>;

/** How a write moved the list it is in: the list's tag before it and after it. A copy whose list is
 * held at `before` holds, with the write put into it, the list at `after`; one held at any other lacks
 * a write, and the next check brings it. */
export const copyMovedSchema = z.strictObject({ before: tagSchema.or(NO_LIST), after: tagSchema });
export type CopyMoved = z.infer<typeof copyMovedSchema>;

/** A copy's version after a write that moved its list: its first part is the list's tag, and the rest,
 * the staff's alone, stands. `''`, a version that says nothing, where the copy lacks another's write. */
export function versionAfter(held: string, moved: CopyMoved): string {
  const [list, ...rest] = held.split('.');
  return list === moved.before ? [moved.after, ...rest].join('.') : '';
}

/** A record as its list keeps it: beside it `v`, its version, which a save or a delete is sent over.
 * The back end makes `v` anew at each save of the record, and no other record's save moves it. */
export const recordDocOf = <T extends z.ZodType>(record: T) =>
  z.strictObject({ v: tagSchema, record });
/** A list stored whole, one record of the company's: its records in the order they were added (a
 * reader sorts for itself) and the last number given under each prefix of its codes: the customers'
 * and products' lists under each prefix, a day's orders under `orders` and a day's requests under
 * `deliveries`, one count whatever the prefix. */
export const storedListOf = <T extends z.ZodType>(doc: T) =>
  z.strictObject({ numbering: numbersGivenSchema.optional(), records: z.array(doc) });

/** What a copy route answers, both ways one JSON body: `changed: false` with the version held and
 * nothing more, or `changed: true` with the version now and the data. */
export const copyReplyOf = <T extends z.ZodType>(dataSchema: T) =>
  z.discriminatedUnion('changed', [
    z.strictObject({ changed: z.literal(false), version: copyVersionSchema }),
    z.strictObject({
      changed: z.literal(true),
      version: copyVersionSchema.or(NO_LIST),
      data: dataSchema,
    }),
  ]);

/** `version` is null only for the first save, when no settings exist yet. */
export const saveConfigRequestSchema = z.strictObject({
  config: tenantConfigSchema,
  version: tagSchema.nullable(),
});
export type SaveConfigRequest = z.infer<typeof saveConfigRequestSchema>;

/** A picture's save: the image as a data URL within the bound, or null to remove it, with the tag
 * the picture was read at (null where there is none). */
export const savePictureRequestSchema = z.strictObject({
  picture: z.string().refine(logoIsValid, 'an image of at most 200 KB').nullable(),
  /** The phone-app icon's 192-pixel size, sent with its 512; no other kind takes one. */
  small: z.string().refine(logoIsValid, 'an image of at most 200 KB').optional(),
  version: tagSchema.nullable(),
});
export type SavePictureRequest = z.infer<typeof savePictureRequestSchema>;

/** A picture's copy: the picture of this kind that the client `from.code` holds at `from.version` (the tag its address names), saved over the tag this client's picture was read at (null where it has none). Sent to the picture's own route; the BFF copies inside credo and fetches nothing. */
export const copyPictureRequestSchema = z.strictObject({
  from: z.strictObject({ code: clientCodeSchema, version: tagSchema }),
  version: tagSchema.nullable(),
});
export type CopyPictureRequest = z.infer<typeof copyPictureRequestSchema>;

export const errorReplySchema = z.strictObject({
  error: z.string(),
  details: z.string().optional(),
});

/** A save over newer settings: the newer ones, for the page to offer; none if they are gone. */
export const conflictReplySchema = z.strictObject({
  error: z.string(),
  current: configDocSchema.nullable(),
});
export type ConflictReply = z.infer<typeof conflictReplySchema>;

/** `id` is the operator's minted id, which names whose passkey answered; an answer that predates it
 * reads as empty. */
export const operatorViewSchema = z.strictObject({ id: z.string().default(''), name: z.string() });

export const operatorSessionReplySchema = z.strictObject({
  authId: z.string(),
  expiresAt: z.number(),
  operator: operatorViewSchema,
});
export type OperatorSessionReply = z.infer<typeof operatorSessionReplySchema>;
/** What the BFF sends: the id is the reader's to default. */
export type OperatorSessionReplyBody = z.input<typeof operatorSessionReplySchema>;

export const operatorMeReplySchema = z.strictObject({ operator: operatorViewSchema });
export type OperatorMeReply = z.infer<typeof operatorMeReplySchema>;
export type OperatorMeReplyBody = z.input<typeof operatorMeReplySchema>;

export const createClientRequestSchema = z.strictObject({
  code: clientCodeSchema,
  /** The company's name as made, which is also its first settings' name. */
  name: typedNameSchema,
  /** The owner's full name: she is the company's first person, under `nameSchema`'s rule. */
  ownerName: typedNameSchema,
  /** The owner's phone, which becomes her sign-in name. Absent is a page left open from before:
   * the company is then made with none. */
  ownerPhone: typedPhoneSchema.optional(),
  /** The box the company's records sit on; absent is the home box. */
  box: boxNameSchema.optional(),
  /** The text of a group's settings file the company starts from, read by `readCompanyFile`, which bounds it. */
  file: z.string().optional(),
});
export type CreateClientRequest = z.infer<typeof createClientRequestSchema>;

/** What the operator is shown once: the link's path, the root's name and its first password. */
export const createClientReplySchema = z.strictObject({
  link: z.string(),
  rootName: z.string(),
  password: z.string(),
});
export type CreateClientReply = z.infer<typeof createClientReplySchema>;

/** The path a client signs in at, `…/login?client-code=<code>`: the one function that builds it,
 * for the create's answer and the list's alike. */
export const clientLinkPath = (code: string) => `/login?client-code=${code}`;

/** A host's own endings, under which many sites stand, so a name's first part is a site's and never a
 * company's. */
const SHARED_HOSTS = ['.cloudfront.net', '.netlify.app'];

const onSharedHost = (hostname: string) => SHARED_HOSTS.some((end) => hostname.endsWith(end));

/** Whether no passkey can work at this name: a preview's own address on a shared host, which is not
 * the name the server holds passkeys for. */
export const noPasskeysAt = (hostname: string) => hostname.toLowerCase().endsWith('.netlify.app');

/** The company a web address names: the first part of a name of three parts or more, when that part
 * is a company code and not one kept back, and the name is not under a shared host's ending
 * (`SHARED_HOSTS`). Anything else names none (`localhost`, an IP address, the operator's name), and
 * no domain of ours is written here. */
export const companyOfAddress = (hostname: string): string | null => {
  const name = hostname.toLowerCase();
  if (name.split('.').length < 3 || onSharedHost(name)) return null;
  const first = name.slice(0, name.indexOf('.'));
  return clientCodeSchema.safeParse(first).success && !KEPT_CODES.includes(first) ? first : null;
};

const OPERATOR_PART = 'operator.';

/** The address a company is opened at, made from the origin the operator works at: from the
 * operator's own address (`operator.<the rest>`, three parts or more) it is `<code>.<the rest>`'s
 * login; from any other origin it is today's link, the code in the query. */
export const clientAddress = (origin: string, code: string): string => {
  const { protocol, host, hostname } = new URL(origin);
  return hostname.startsWith(OPERATOR_PART) && hostname.split('.').length >= 3
    ? `${protocol}//${code}.${host.slice(OPERATOR_PART.length)}/login`
    : `${origin}${clientLinkPath(code)}`;
};

/** The address a company signs itself up at, which credo sends by Zalo or any app: from the operator's own address (`operator.<the rest>`, three parts or more) it is `www.<the rest>/sign-up`, the name a visitor guesses; from any other origin the page's own `/sign-up`. */
export const signUpAddress = (origin: string): string => {
  const { protocol, host, hostname } = new URL(origin);
  return hostname.startsWith(OPERATOR_PART) && hostname.split('.').length >= 3
    ? `${protocol}//www.${host.slice(OPERATOR_PART.length)}/sign-up`
    : `${origin}/sign-up`;
};

/** The address a company asked for is opened at, told from any origin that reaches the sign-up page:
 * the company's code under the rest of the host, where the host has three parts or more and is no
 * IP address nor under a shared host's ending (whatever its first part, a visitor may have mistyped it);
 * anywhere else today's link, the code in the query. */
export const companyOwnAddress = (origin: string, code: string): string => {
  const { protocol, host, hostname } = new URL(origin);
  const named = hostname.split('.').length >= 3 && !onSharedHost(hostname);
  return named && !/^[0-9.]+$/.test(hostname)
    ? `${protocol}//${code}.${host.slice(host.indexOf('.') + 1)}/login`
    : `${origin}${clientLinkPath(code)}`;
};

/** One client in the operator's list: its code, the name as made, when it was made (null for a
 * client made before the time was kept) and the path of its link. */
export const clientListItemSchema = z.strictObject({
  code: clientCodeSchema,
  name: z.string(),
  madeAt: z.number().nullable(),
  link: z.string(),
  /** The box the company's line names; none is the home box, as a list written before read. */
  box: boxNameSchema.optional(),
  /** The move the line carries, if any, in either form: copying to a box, or sweeping a box the
   * company has left. The key the last press passed is never sent. */
  move: z.strictObject({ form: z.enum(['copying', 'sweeping']), box: boxNameSchema }).optional(),
});
export type ClientListItem = z.infer<typeof clientListItemSchema>;

export const clientListReplySchema = z.strictObject({ clients: z.array(clientListItemSchema) });
export type ClientListReply = z.infer<typeof clientListReplySchema>;

/** The list's order: newest first, and the clients with no time after them, by code. */
export const newestFirst = (a: ClientListItem, b: ClientListItem) =>
  // A time is positive, so -1 stands for none and falls after every real one.
  (b.madeAt ?? -1) - (a.madeAt ?? -1) || a.code.localeCompare(b.code);

/** A colleague's own routes, under `ROUTES.operatorOperators`. */
export const operatorRoutes = {
  one: (id: string) => `${ROUTES.operatorOperators}/${id}`,
  link: (id: string) => `${ROUTES.operatorOperators}/${id}/link`,
};

/** The route that sets a client's root password anew, by the client's code. */
export const rootPasswordRoute = (code: string) =>
  `${ROUTES.operatorClients}/${code}/root-password`;

/** The route of a client's staff switches, by the client's code: the operator's alone. */
export const clientStaffSwitchesRoute = (code: string) =>
  `${ROUTES.operatorClients}/${code}/staff-switches`;

/** The route of a client's settings (its brand and languages), by the client's code: the operator's alone. Its reply is a `configDocSchema`, a save's body a `saveConfigRequestSchema`. */
export const clientSettingsRoute = (code: string) => `${ROUTES.operatorClients}/${code}/settings`;

/** The route of a client's picture save, by the client's code and the picture's kind: the operator's alone. Its body is a `savePictureRequestSchema`, its reply a `configDocSchema`. */
export const clientPictureRoute = (code: string, kind: string) =>
  `${ROUTES.operatorClients}/${code}/pictures/${kind}`;

/** The route of a client's staff setup (its departments, positions, own fields and numbering), by the client's code: the operator's alone. Its reply is a `clientStaffSetupReplySchema`, a save's body a `saveStaffSetupRequestSchema`. */
export const clientStaffSetupRoute = (code: string) =>
  `${ROUTES.operatorClients}/${code}/staff-setup`;

/** The route of a client's customers' own fields, by the client's code: the operator's alone, in the root's place. Its reply is a `listSetupDocSchema`, a save's body a `saveListSetupRequestSchema`. */
export const clientCustomerSetupRoute = (code: string) =>
  `${ROUTES.operatorClients}/${code}/customer-setup`;

/** The route of a client's products' own fields, as `clientCustomerSetupRoute`'s. */
export const clientProductSetupRoute = (code: string) =>
  `${ROUTES.operatorClients}/${code}/product-setup`;

/** The route of a client's orders' own fields, as `clientCustomerSetupRoute`'s. */
export const clientOrderFieldsRoute = (code: string) =>
  `${ROUTES.operatorClients}/${code}/order-fields`;

/** The route of a client's delivery notes' own fields, as `clientCustomerSetupRoute`'s. */
export const clientDeliveryFieldsRoute = (code: string) =>
  `${ROUTES.operatorClients}/${code}/delivery-fields`;

/** A company's staff switches and the tag they were read at. */
export const staffSwitchesReplySchema = z.strictObject({
  switches: staffSwitchesSchema,
  version: z.string(),
});
export type StaffSwitchesReply = z.infer<typeof staffSwitchesReplySchema>;

/** Saving the switches over the tag read. */
export const saveStaffSwitchesRequestSchema = z.strictObject({
  switches: staffSwitchesSchema,
  version: tagSchema,
});
export type SaveStaffSwitchesRequest = z.infer<typeof saveStaffSwitchesRequestSchema>;

/** The route that deletes a client whole, by the client's code: `DELETE` on the client's own path
 * under the operator's clients. */
export const clientDeleteRoute = (code: string) => `${ROUTES.operatorClients}/${code}`;

/** The route that moves a client to another box: `POST` on the client's own path plus `/move`. */
export const moveClientRoute = (code: string) => `${clientDeleteRoute(code)}/move`;

/** What one press of the move answers: a wait with the seconds left (the company is closed, its
 * people told to try again), the copy with the changes still to make, the sweep of the old box
 * with the records still to go, or the move ended. `switched` and `stopped` are the waits after
 * the line names the new box and after a stop: the page offers no stop from then on. */
export const moveClientReplySchema = z.discriminatedUnion('phase', [
  z.strictObject({ phase: z.literal('waiting'), seconds: z.number().int().positive() }),
  z.strictObject({ phase: z.literal('copying'), left: z.number().int().nonnegative() }),
  z.strictObject({ phase: z.literal('switched'), seconds: z.number().int().positive() }),
  z.strictObject({ phase: z.literal('stopped'), seconds: z.number().int().positive() }),
  z.strictObject({ phase: z.literal('sweeping'), left: z.number().int().nonnegative() }),
  z.strictObject({ phase: z.literal('done') }),
]);
export type MoveClientReply = z.infer<typeof moveClientReplySchema>;

/** What setting a root's password answers: the password the app made, shown once, or null when the
 * operator typed one, which is never sent back. */
export const rootPasswordReplySchema = z.strictObject({
  made: z.string().nullable(),
  /** The owner's sign-in phone, where the company holds one: absent, the account is "root". */
  ownerPhone: z.string().optional(),
});
export type RootPasswordReply = z.infer<typeof rootPasswordReplySchema>;

/** Which companies a phone is the owner's sign-in name of: asked by the operator before a company
 * is added. In the body, so a phone is never in an address or a log line. */
export const ownerPhoneRequestSchema = z.strictObject({ phone: typedPhoneSchema });
export type OwnerPhoneRequest = z.infer<typeof ownerPhoneRequestSchema>;

/** The companies that hold the phone, each by its code and name alone; `whole` is false where some
 * company could not be read, so a none is then not known to be none. */
export const ownerPhoneReplySchema = z.strictObject({
  companies: z.array(z.strictObject({ code: clientCodeSchema, name: z.string() })),
  whole: z.boolean(),
});
export type OwnerPhoneReply = z.infer<typeof ownerPhoneReplySchema>;

/** What a read says in its query when it must not count as use, so that a page left in view does not
 * hold a sign-in open: the operator's status page's timed read each minute, and a copy read because the
 * device's check said it moved. */
export const NO_RENEW_QUERY = 'renew=0';

/** One box as the operator's list shows it: its name, how many companies it holds, and its free
 * disk in bytes, null when the box did not answer (shown so, the others still). */
export const boxItemSchema = z.strictObject({
  name: boxNameSchema,
  companies: z.number().int().nonnegative(),
  freeBytes: z.number().int().nonnegative().nullable(),
});
export type BoxItem = z.infer<typeof boxItemSchema>;

/** What the boxes route answers: every box the back end was handed, the home box first. */
export const boxesReplySchema = z.strictObject({ boxes: z.array(boxItemSchema) });
export type BoxesReply = z.infer<typeof boxesReplySchema>;

/** What the services status call answers: the BFF's build, and c-storage's build with how long the
 * BFF's read of its `/health` took, in milliseconds. It exists only when c-storage answered; with
 * c-storage silent the BFF answers its own 503 (`bffErrorSchema`). */
export const servicesReplySchema = z.strictObject({
  build: z.string().min(1),
  storage: z.strictObject({ build: z.string().min(1), ms: z.number().int().nonnegative() }),
});
export type ServicesReply = z.infer<typeof servicesReplySchema>;

/** The shape of every answer the BFF itself gives to a failure, `{ error }` and what the route
 * adds. Anything else that fails came from the edge or from nowhere, and is the BFF not answering. */
export const bffErrorSchema = z.object({ error: z.string() });

/** One operator's own passkeys, under `ROUTES.operatorPasskeys`. */
export const passkeyRoutes = {
  /** Asks for the options a new passkey is made with. */
  options: `${ROUTES.operatorPasskeys}/options`,
  /** Asks for the options of the touch an add or a remove needs, in the same act. */
  confirmOptions: `${ROUTES.operatorPasskeys}/confirm-options`,
  one: (id: string) => `${ROUTES.operatorPasskeys}/${id}`,
};

/** A join link's token: 32 random bytes in base64url. It travels in the address's fragment and a
 * request's body, never a path or a query, so no page request or log carries it. */
export const joinTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

/** The page a join link opens. */
export const JOIN_PATH = '/operator/join';

/** The link's path and fragment, `/operator/join#<token>`: the one function that builds it. */
export const joinLinkPath = (token: string) => `${JOIN_PATH}#${token}`;

/** The token in an address's fragment, or null when it holds none in the token's form. */
export function tokenOfFragment(hash: string) {
  const parsed = joinTokenSchema.safeParse(hash.replace(/^#/, ''));
  return parsed.success ? parsed.data : null;
}

/** The options a ceremony starts from, as `@simplewebauthn/server` makes them and the browser's
 * library takes them: only the challenge is read here, so a newer library's options still parse. */
export const ceremonyOptionsSchema = z.looseObject({ challenge: z.string().min(1) });
export type CeremonyOptions = z.infer<typeof ceremonyOptionsSchema>;

/** What the device answers a ceremony with, in the library's JSON form. The BFF's library checks
 * the rest; this is the shape that is worth refusing before it is read. */
const credentialSchema = z.looseObject({
  id: z.string().min(1),
  rawId: z.string().min(1),
  type: z.literal('public-key'),
  response: z.looseObject({}),
  clientExtensionResults: z.looseObject({}),
});
export const registrationResponseSchema = credentialSchema;
export type RegistrationResponse = z.infer<typeof registrationResponseSchema>;
export const authenticationResponseSchema = credentialSchema;
export type AuthenticationResponse = z.infer<typeof authenticationResponseSchema>;

/** Where the page learns that it is the local environment's own: `<meta name=… content="<credential
 * id>">` in `index.html`, written by `pnpm local`'s front alone. The id is the data set's operator's
 * walk passkey, which is public; never a secret. */
export const LOCAL_PASSKEY_META = 'credo-local-passkey';

/** The route `pnpm local`'s front answers itself, never passing it to the BFF: options in, a
 * passkey's answer out. No other front has it. */
export const LOCAL_PASSKEY_PATH = '/local/passkey';

/** The challenge is signed, not stored: the options come with the token that binds it, and the
 * answer sends the token back. */
const challengeToken = z.string().min(1);

export const optionsReplySchema = z.strictObject({
  options: ceremonyOptionsSchema,
  token: challengeToken,
});
export type OptionsReply = z.infer<typeof optionsReplySchema>;

export const passkeySignInRequestSchema = z.strictObject({
  token: challengeToken,
  response: authenticationResponseSchema,
});
export type PasskeySignInRequest = z.infer<typeof passkeySignInRequestSchema>;

export const joinOptionsRequestSchema = z.strictObject({ link: joinTokenSchema });

/** Opening a link names whose it is and who made it. `madeBy` is none when the link came from the
 * terminal or its maker has been deleted, and `madeByTerminal` tells the two apart; an older BFF
 * says nothing of it, which reads as false (the maker deleted, as it was said then). */
export const joinOptionsReplySchema = optionsReplySchema.extend({
  name: z.string(),
  madeBy: z.string().nullable(),
  madeByTerminal: z.boolean().default(false),
});
export type JoinOptionsReply = z.infer<typeof joinOptionsReplySchema>;

export const joinRequestSchema = z.strictObject({
  link: joinTokenSchema,
  token: challengeToken,
  response: registrationResponseSchema,
});
export type JoinRequest = z.infer<typeof joinRequestSchema>;

/** What a touch is asked for: an add or a remove of one's own passkeys, or a client's root password
 * set anew, or a new operator added, a colleague's new link made, or a colleague or a whole client deleted. A session
 * alone does none of them, so a stolen session cannot put the thief's passkey in, take the owner's
 * out, take a client's root, let in a stranger, take a colleague's place or empty the roster. */
export const confirmActSchema = z.enum([
  'add',
  'remove',
  'root-password',
  'add-operator',
  'operator-link',
  'delete-operator',
  'delete-client',
  'move-client',
]);
export type ConfirmAct = z.infer<typeof confirmActSchema>;

/** What an act is on, where it is on one thing alone: a company's code, or a colleague's id. A touch
 * made for one cannot be spent on another; an act of the operator's own account is on nothing. */
export const confirmActOn: Record<ConfirmAct, 'company' | 'operator' | null> = {
  add: null,
  remove: null,
  'root-password': 'company',
  'add-operator': null,
  'operator-link': 'operator',
  'delete-operator': 'operator',
  'delete-client': 'company',
  'move-client': 'company',
};
export const confirmOptionsRequestSchema = z
  .strictObject({ act: confirmActSchema, on: z.string().min(1).max(64).optional() })
  .refine((body) => (confirmActOn[body.act] === null) === (body.on === undefined), {
    message: 'an act names what it is on exactly where it is on one thing',
  });

/** The fresh touch: a sign-in answer from one of the operator's own passkeys, to a challenge made
 * for this act. */
export const confirmationSchema = z.strictObject({
  token: challengeToken,
  response: authenticationResponseSchema,
});
export type Confirmation = z.infer<typeof confirmationSchema>;

/** A passkey added to the operator's own, beside the ones held, with the touch that allows it. */
export const passkeyAddRequestSchema = z.strictObject({
  token: challengeToken,
  response: registrationResponseSchema,
  confirm: confirmationSchema,
});
export type PasskeyAddRequest = z.infer<typeof passkeyAddRequestSchema>;

/** A passkey removed, with the touch that allows it. */
export const passkeyRemoveRequestSchema = z.strictObject({ confirm: confirmationSchema });
export type PasskeyRemoveRequest = z.infer<typeof passkeyRemoveRequestSchema>;

/** A passkey renamed by its owner, no touch beside the session. */
export const passkeyRenameRequestSchema = z.strictObject({ name: passkeyNameSchema });
export type PasskeyRenameRequest = z.input<typeof passkeyRenameRequestSchema>;

/** A passkey as its owner is shown it, an operator's or a person's alike: its name (null for none),
 * when it was added and last used, whether it is the one that signed this session in, and no secret. */
export const passkeyItemSchema = z.strictObject({
  id: z.string(),
  name: z.string().nullable().default(null),
  addedAt: z.number(),
  lastUsedAt: z.number().nullable(),
  current: z.boolean().default(false),
});
export type PasskeyItem = z.infer<typeof passkeyItemSchema>;

export const passkeyListReplySchema = z.strictObject({ passkeys: z.array(passkeyItemSchema) });
export type PasskeyListReply = z.infer<typeof passkeyListReplySchema>;

/** One operator as the roster page shows them: invited until the first passkey is made, then
 * active. `addedBy` is the name of who added them, null with `addedByTerminal` false once that
 * operator is deleted, and null with it true for the one the command line made. `signedInAt` is
 * the last sign-in or join, null for none; `you` marks the one reading. */
export const operatorItemSchema = z.strictObject({
  id: idSchema,
  name: z.string(),
  state: z.enum(['invited', 'active']),
  addedBy: z.string().nullable(),
  addedByTerminal: z.boolean(),
  addedAt: z.number(),
  passkeys: z.number().int().nonnegative(),
  signedInAt: z.number().nullable(),
  you: z.boolean(),
});
export type OperatorItem = z.infer<typeof operatorItemSchema>;

export const operatorListReplySchema = z.strictObject({ operators: z.array(operatorItemSchema) });
export type OperatorListReply = z.infer<typeof operatorListReplySchema>;

/** The longest name an operator is given. */
export const OPERATOR_NAME_MAX = 60;

/** An operator's name as typed: trimmed, stored in Unicode form NFC (a Vietnamese accent typed
 * precomposed or combining is one name), 1 to 60 characters. */
export const operatorNameSchema = z.string().trim().normalize('NFC').min(1).max(OPERATOR_NAME_MAX);

const comparable = (name: string) => name.trim().normalize('NFC').toLowerCase();

/** Whether two names are one name: compared trimmed, in form NFC and without case. */
export const sameOperatorName = (a: string, b: string) => comparable(a) === comparable(b);

/** The roster's order: the one added last first, the same time by name. */
export const addedNewestFirst = (a: OperatorItem, b: OperatorItem) =>
  b.addedAt - a.addedAt || a.name.localeCompare(b.name);

/** A new operator: a name, with the touch that allows it. */
export const addOperatorRequestSchema = z.strictObject({
  name: operatorNameSchema,
  confirm: confirmationSchema,
});
export type AddOperatorRequest = z.infer<typeof addOperatorRequestSchema>;

/** What adding an operator answers, once: their id and the join link's path and fragment. */
export const addOperatorReplySchema = z.strictObject({ id: idSchema, link: z.string() });
export type AddOperatorReply = z.infer<typeof addOperatorReplySchema>;

/** A new link for a colleague, with the touch that allows it. */
export const operatorLinkRequestSchema = z.strictObject({ confirm: confirmationSchema });
export type OperatorLinkRequest = z.infer<typeof operatorLinkRequestSchema>;

/** What a new link answers, once: its path and fragment, as an add's. */
export const operatorLinkReplySchema = z.strictObject({ link: z.string() });
export type OperatorLinkReply = z.infer<typeof operatorLinkReplySchema>;

/** A colleague deleted, with the touch that allows it. */
export const deleteOperatorRequestSchema = z.strictObject({ confirm: confirmationSchema });
export type DeleteOperatorRequest = z.infer<typeof deleteOperatorRequestSchema>;

/** A client deleted whole, with the touch that allows it. */
export const deleteClientRequestSchema = z.strictObject({ confirm: confirmationSchema });
export type DeleteClientRequest = z.infer<typeof deleteClientRequestSchema>;

/** One press of a company's move: `{ to, confirm }` begins it, with a fresh touch; `{}` goes on and
 * `{ stop: true }` stops it, on the session alone. */
export const moveClientRequestSchema = z.union([
  z.strictObject({ to: boxNameSchema, confirm: confirmationSchema }),
  z.strictObject({ stop: z.literal(true) }),
  z.strictObject({}),
]);
export type MoveClientRequest = z.infer<typeof moveClientRequestSchema>;

/** What one press of a client's delete answers: how many of its records are still to go. Zero is
 * done; more, and the page presses again. */
export const deleteClientReplySchema = z.strictObject({ left: z.number().int().nonnegative() });
export type DeleteClientReply = z.infer<typeof deleteClientReplySchema>;
