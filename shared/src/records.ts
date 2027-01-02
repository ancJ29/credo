import { z } from 'zod';
import type { PictureKind } from './config';
import { dayIsValid } from './fields';
import { idSchema } from './ids';
import { LANDING_LABELS } from './landing';

/** What the BFF's one c-storage service holds, and under which keys. A client is a tenant: its
 * records sit under its minted id, and its code reaches the id through one index record. This is
 * the layout's one home, so no other file builds a key. */
const clientPrefix = 'client.';
const signUpPrefix = 'sign-up.';
export const recordKeys = {
  /** The index: a client's code to its id. Written last, when the client is made. */
  client: (code: string) => `${clientPrefix}${code}`,
  /** A client's deletion in progress, by its code, under a prefix the list's `client.` never
   * matches: written before the index goes, removed when the sweep of its records ends. A press
   * after the index is gone resumes from it. */
  clientDeletion: (code: string) => `client-deletion.${code}`,
  /** A company's waiting sign-up, by the code it asked for: one record, not a company, under a prefix
   * the client index's never matches. */
  signUp: (code: string) => `${signUpPrefix}${code}`,
  /** What the operator's list of waiting requests reads: every request's key starts with it. */
  signUpPrefix,
  /** What the operator's list reads: every index key starts with it, and no other key does. */
  clientPrefix,
  /** Every operator in one record, under one tag: a name taken and "at least one operator" hold
   * under it. */
  operatorRoster: 'operator.roster',
  /** An operator's passkeys, their live link's hash and the challenges they spent. */
  operatorAccount: (id: string) => `operator.account.${id}`,
  /** A join or new-passkey link, by the SHA-256 hex of its token. */
  operatorLink: (tokenHash: string) => `operator.link.${tokenHash}`,
  operatorSession: (sessionId: string) => `operator.session.${sessionId}`,
  /** Every record of one tenant, by its minted id. */
  tenant: (id: string) => ({
    /** Every record of the tenant: the seed reads it to see that a client is new. */
    all: `tenant.${id}.`,
    /** What a company is, in one record: its look, staff setup, switches, ways to sign in and groups
     * shown, each a part `{ v, record }` under the name `bff/src/records/settings.ts` gives it. */
    settings: `tenant.${id}.settings`,
    /** A sign-in record, by whose it is: a person's minted id, or `ROOT_NAME` for the root's. Never a
     * code, which a person may change at any time. */
    user: (owner: string) => `tenant.${id}.user.${owner}`,
    /** Every sign-in of the tenant: the staff copy lists them once to tell who can sign in. */
    userPrefix: `tenant.${id}.user.`,
    /** A customer's private link to their orders, by the customer's id (`storedCustomerLinkSchema`). */
    customerLink: (customerId: string) => `tenant.${id}.customer-link.${customerId}`,
    /** By the session's minted id; the device it was issued to is beside it in the record. */
    session: (sessionId: string) => `tenant.${id}.session.${sessionId}`,
    /** The staff, the customers and the products, each list whole in one record (`storedListOf`). */
    employees: `tenant.${id}.employees.list`,
    customers: `tenant.${id}.customers.list`,
    products: `tenant.${id}.products.list`,
    /** A day's orders, whole in one record (`storedOrdersSchema`). */
    orders: (day: string) => `tenant.${id}.orders.${day}.list`,
    /** A day's delivery requests, whole in one record (`storedDeliveriesSchema`): the day they were made. */
    deliveries: (day: string) => `tenant.${id}.deliveries.${day}.list`,
    /** The drivers' days closed for a delivery day, one record a driver in the day's list, whole in one
     * record (`storedClosedDaysSchema`). */
    closedDays: (day: string) => `tenant.${id}.closed-days.${day}.list`,
    /** The company's stock figures, one short record a product under the product's id, whole in one record
     * (`storedStockSchema`). */
    stock: `tenant.${id}.stock.list`,
    /** Every driver's stored orders of their days (`storedRoundsSchema`), one record a driver, whole in one record. */
    rounds: `tenant.${id}.rounds.list`,
    /** A day's changes of the figures, whole in one record (`storedStockMovesSchema`): the day they were made. */
    stockMoves: (day: string) => `tenant.${id}.stock-moves.${day}.list`,
    /** A delivery's photo, its own record: no list holds one. Kept under the delivery's id alone, which a move
     * of its day leaves as it is. */
    deliveryPhoto: (requestId: string) => `tenant.${id}.delivery-photo.${requestId}`,
    /** A photo's own record (who took it, when and where), by the photo's minted id: no list holds one. */
    photo: (photoId: string) => `tenant.${id}.photo.${photoId}`,
    /** The phone number of the company that signed itself up, as its owner's sign-in name: its own
     * record, never inside the root's sign-in record, which an older back end would refuse to read
     * after a rollback. A company credo made has none. */
    ownerPhone: `tenant.${id}.owner-phone`,
    /** The demo seed's ledger for the tenant, the seed's alone: the BFF never reads it, and its key
     * starts with none of the prefixes the BFF lists. */
    seed: `tenant.${id}.seed`,
    /** One of the company's pictures, by its kind: its own record, so a picture moves nothing of the
     * settings'. */
    picture: (kind: PictureKind) => `tenant.${id}.picture.${kind}`,
    /** A person's photo, by the person's minted id: its own record, so no bytes of a picture are in
     * the list. */
    employeePhoto: (employeeId: string) => `tenant.${id}.employee-photo.${employeeId}`,
    /** An email, as `emailSchema` keeps it, names the person who holds it: one record a company. */
    signInEmail: (email: string) => `tenant.${id}.signin-email.${email}`,
    /** A person's one QR code, by their minted id: a new code replaces it, spending removes it. */
    signInQr: (employeeId: string) => `tenant.${id}.signin-qr.${employeeId}`,
    /** The wrong tries and wait of a person (counted under their id, so a new code forgets none) or of
     * a name nobody holds (counted as typed), by the HMAC-SHA-256 hex under a key the BFF derives from
     * its service key (`bff/src/records/sign-in-wait.ts`'s `waitKeyFrom`): a name nobody holds is
     * often a password typed into the wrong box, so the key never holds it, and a copy of the
     * store's data without that key cannot reverse it by a dictionary run. */
    signInWait: (nameHash: string) => `tenant.${id}.signin-wait.${nameHash}`,
    /** One person's passkeys, by the handle the device keeps (the person's minted id, or the company's
     * own for the root): its own record, so a passkey's use moves no sign-in record. */
    passkeys: (handle: string) => `tenant.${id}.passkeys.${handle}`,
  }),
} as const;

/** The kind of a record, read from its key and never carrying a part of it that may hold a name: a
 * company's key, `tenant.<id>.<kind>.…`, names the part after the id; any other key, the part before
 * its first dot. */
export const kindOfKey = (key: string) => key.replace(/^tenant\.[^.]*\./, '').split('.')[0];

/** The kinds of photo the app files on R2: a new kind is one word here, never a copy of the code. */
export const PHOTO_KINDS = ['delivery', 'order'] as const;
export type PhotoKind = (typeof PHOTO_KINDS)[number];
export const photoKindSchema = z.enum(PHOTO_KINDS);

/** Whether a photo of a kind is kept only for the time its company chose (`photoYearsOf`): a new word of
 * `PHOTO_KINDS` does not compile until it says. */
export const PHOTO_ENDS: Record<PhotoKind, boolean> = { delivery: true, order: true };

/** The picture types a photo is accepted as, each with the extension its object is named with: the one home
 * of the accepted types. */
export const PHOTO_EXT = { 'image/jpeg': 'jpg' } as const;
export type PhotoType = keyof typeof PHOTO_EXT;
/** The types, as the list `z.enum` takes. */
export const PHOTO_MIME_TYPES = Object.keys(PHOTO_EXT) as [PhotoType, ...PhotoType[]];

/** An environment's name as `ops/app.sh <env>` gives it (`fjord`), and `local` for a laptop or a walk's stack. */
export const envNameSchema = z.string().regex(/^[a-z][a-z0-9-]{0,30}$/);

const photoDaySchema = z.string().refine(dayIsValid, 'a real day');

/**
 * The key of a photo's object on R2: `<env>/<tenant-code>/<type-of-photo>/<date>/<photo-name>.<ext>`.
 * Each part is checked against its own schema (a part that fails is a fault of the back end, thrown before
 * anything is signed), so nothing the phone sends can end up in a key: the code is the company's, the kind a
 * word of `PHOTO_KINDS`, the day the server's in Vietnam (`vietnamDay`, which a person browsing the bucket
 * reads the way the company does), the name the photo's minted id and the extension the type's.
 */
export function photoObjectKey(parts: {
  env: string;
  code: string;
  kind: PhotoKind;
  day: string;
  id: string;
  type: PhotoType;
}) {
  const env = envNameSchema.parse(parts.env);
  const code = clientCodeSchema.parse(parts.code);
  const kind = photoKindSchema.parse(parts.kind);
  const day = photoDaySchema.parse(parts.day);
  const id = idSchema.parse(parts.id);
  const ext = PHOTO_EXT[z.enum(PHOTO_MIME_TYPES).parse(parts.type)];
  return `${env}/${code}/${kind}/${day}/${id}.${ext}`;
}

/** The day a photo was filed on, read off its object's key: only a key `photoObjectKey` made has one; any other
 * (a demo's shared picture, a link of an older form) gives null. */
export function photoDayOf(key: string): string | null {
  const [env, code, kind, day, file, ...more] = key.split('/');
  const [id, ext, ...rest] = (file ?? '').split('.');
  const made =
    more.length === 0 &&
    rest.length === 0 &&
    envNameSchema.safeParse(env).success &&
    clientCodeSchema.safeParse(code).success &&
    photoKindSchema.safeParse(kind).success &&
    photoDaySchema.safeParse(day).success &&
    idSchema.safeParse(id).success &&
    Object.values<string | undefined>(PHOTO_EXT).includes(ext);
  return made ? day! : null;
}

/** What a customer's link is made from and when it ends, in milliseconds since the epoch. The link's secret is an
 * HMAC under a key of the BFF's (`bff/src/records/customer-link.ts`), never stored: a copy of the store gives no
 * link. `generation` is random: a link turned off and made again is another one. */
export const storedCustomerLinkSchema = z.strictObject({
  generation: z.string(),
  endsAt: z.number(),
});
export type StoredCustomerLink = z.infer<typeof storedCustomerLinkSchema>;

/** The most characters a name holds. */
export const NAME_MAX = 200;

/** A name as a record keeps it: 1 to `NAME_MAX` characters, trimmed. */
export const nameSchema = z.string().trim().min(1).max(NAME_MAX);

/** The first box, which holds the list of companies and every company whose line names no box. */
export const HOME_BOX = 'home';
/** A box's name: a few lowercase letters and digits, as it is told to the back end and kept in a
 * company's line. */
export const boxNameSchema = z.string().regex(/^[a-z][a-z0-9]{0,15}$/);

/** The most characters of a client's code. */
export const CLIENT_CODE_MAX = 32;

/** A client's code: 3 to `CLIENT_CODE_MAX` lowercase letters, digits and hyphens, a letter first and a
 * letter or digit last. The BFF takes this exact form alone. */
export const clientCodeSchema = z
  .string()
  .regex(new RegExp(`^[a-z][a-z0-9-]{1,${CLIENT_CODE_MAX - 2}}[a-z0-9]$`));

/** The codes kept back from companies, since each is a name of the app's own on the one domain:
 * `operator` is the operator's address, `app` and `www` (`LANDING_LABELS`) the landing's. */
export const KEPT_CODES: readonly string[] = ['operator', ...LANDING_LABELS];

/** A code as typed or linked, to the form the BFF takes: spaces around it go and capitals fall. */
export const normaliseClientCode = (raw: string) => raw.trim().toLowerCase();

/** A move the line carries, in one of two forms. *Copying:* the box the company goes to, when it
 * was marked (milliseconds since the epoch) and the key the last press passed (never sent to a
 * page: a key may hold a sign-in name); the line's `box` is still the old box. *Sweeping:* after a
 * switch or a stop, the box whose copy is to go, and `sweepAt`, 15 seconds after that write, before
 * which nothing is swept and no call reaches the new box. `closed` is true after a switch (the
 * company answers 503 until `sweepAt`) and false after a stop (it is open on its old box at once). */
export const storedMoveSchema = z.discriminatedUnion('form', [
  z.strictObject({
    form: z.literal('copying'),
    to: boxNameSchema,
    markedAt: z.number(),
    after: z.string().optional(),
  }),
  z.strictObject({
    form: z.literal('sweeping'),
    box: boxNameSchema,
    sweepAt: z.number(),
    closed: z.boolean(),
  }),
]);
export type StoredMove = z.infer<typeof storedMoveSchema>;

/** The index record: the tenant's minted id, the name as made for the reader, and the time it was
 * made, in milliseconds since the epoch. An index written before the time was kept has none, and
 * reads as none; nothing rewrites it. `box` names the box the company's records sit on; a line with
 * none is on the home box, so a company made before boxes were named reads as it did. */
export const storedClientSchema = z.strictObject({
  id: idSchema,
  name: z.string(),
  madeAt: z.number().optional(),
  box: boxNameSchema.optional(),
  move: storedMoveSchema.optional(),
});
export type StoredClient = z.infer<typeof storedClientSchema>;

/** Whether a line carries a move, in either form: the one predicate the helper that answers a
 * line's store reads, and the terminal's acts, which refuse such a company by name. */
export const isMoving = (line: { move?: StoredMove | undefined }) => line.move !== undefined;

/** A client's deletion in progress: the tenant's id and name from the index that has gone, the
 * operator who began it and when, in milliseconds since the epoch. It is the only trace of the
 * act and goes with the last record. */
export const storedClientDeletionSchema = z.strictObject({
  id: idSchema,
  name: z.string(),
  by: idSchema,
  startedAt: z.number(),
  /** The box the company's records sit on, when it is not the home box: a press that resumes the
   * deletion has no line to read it from. */
  box: boxNameSchema.optional(),
});
export type StoredClientDeletion = z.infer<typeof storedClientDeletionSchema>;

/** One operator in the roster: invited until the first passkey is made, then active. `addedBy` is
 * the id of the operator (or null for the terminal) who made them, which may name no one once that
 * operator is deleted. */
export const rosterOperatorSchema = z.strictObject({
  id: idSchema,
  name: z.string(),
  state: z.enum(['invited', 'active']),
  addedBy: z.string().nullable(),
  addedAt: z.number(),
  joinedAt: z.number().nullable(),
});
export type RosterOperator = z.infer<typeof rosterOperatorSchema>;

export const storedRosterSchema = z.strictObject({ operators: z.array(rosterOperatorSchema) });
export type StoredRoster = z.infer<typeof storedRosterSchema>;

/** The longest name a passkey is given. */
export const PASSKEY_NAME_MAX = 40;

/** A passkey's name as typed: trimmed, stored in Unicode form NFC, 1 to 40 characters. */
export const passkeyNameSchema = z.string().trim().normalize('NFC').min(1).max(PASSKEY_NAME_MAX);

/** One passkey of an operator: the credential's id and public key as base64url, the counter the
 * library checks, its name (absent for a key made before names, or on a device the header does not
 * name: written only when there is one, so an older BFF's strict schema still reads the key), and when it was added and last used. */
export const storedPasskeySchema = z.strictObject({
  id: z.string(),
  name: z.string().optional(),
  publicKey: z.string(),
  counter: z.number(),
  transports: z.array(z.string()),
  addedAt: z.number(),
  lastUsedAt: z.number().nullable(),
});
export type StoredPasskey = z.infer<typeof storedPasskeySchema>;

/** An operator's account. `generation` moves when a new-passkey link replaces every passkey: the
 * sessions issued before it are refused. `spent` holds the challenges answered in the last five
 * minutes, so the same answer sent twice is refused. `signedInAt` is the last sign-in or join, written
 * by those two alone (never by a touch for an act, as a passkey's `lastUsedAt` is); an account
 * written before it reads null. */
export const storedAccountSchema = z.strictObject({
  passkeys: z.array(storedPasskeySchema),
  linkHash: z.string().nullable(),
  generation: z.number(),
  signedInAt: z.number().nullable().default(null),
  spent: z.array(z.strictObject({ hash: z.string(), at: z.number() })),
});
export type StoredAccount = z.infer<typeof storedAccountSchema>;

/** A company person's passkeys, each as an operator's is, and the challenges answered in the last five
 * minutes; no link and no generation, the sign-in record holding those. */
export const storedOwnPasskeysSchema = z.strictObject({
  passkeys: z.array(storedPasskeySchema),
  spent: z.array(z.strictObject({ hash: z.string(), at: z.number() })),
});
export type StoredOwnPasskeys = z.infer<typeof storedOwnPasskeysSchema>;

/** A link: whose it is, whether it makes a first passkey or replaces the ones held, who made it
 * (null for the terminal) and when it ends. */
export const storedLinkSchema = z.strictObject({
  operatorId: idSchema,
  kind: z.enum(['join', 'replace']),
  madeBy: z.string().nullable(),
  endsAt: z.number(),
});
export type StoredLink = z.infer<typeof storedLinkSchema>;

/** The root's sign-in record is kept under this name, and a person's code can never be it: the one
 * home of the word, read by the BFF and by the page that imports staff. */
export const ROOT_NAME = 'root';

/** A sign-in name as it is typed: the same name in any case or with spaces around it is one name. */
export const normaliseSignInName = (raw: string) => raw.normalize('NFC').trim().toLowerCase();

/** An email, a second sign-in name, kept as `normaliseSignInName` keeps a name. */
export const emailSchema = z.string().transform(normaliseSignInName).pipe(z.email().max(200));

/** The UI mints a device id once and keeps it; it names the session record, so it holds no dot,
 * which splits it from the secret in the handle. */
export const deviceIdSchema = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/);

/** A sign-in record, keyed by whose it is: the root's under `ROOT_NAME`, a person's under their id. It
 * counts only where it names its own key's owner, so a record of the older form, kept under a code,
 * opens nothing. */
export const storedUserSchema = z.strictObject({
  /** `scrypt$N$r$p$salt$hash`, see the BFF's `password.ts`; null until the root gives one. */
  passwordHash: z.string().nullable(),
  /** The tenant's first user: it may do everything and has no employee row. */
  root: z.boolean(),
  /** The person this sign-in belongs to: their id, which is also its key. For the root, her person
   * where she has one (the company's owner), else null. */
  employeeId: idSchema.nullable().default(null),
  /** When the record was made or its password last changed. Never compared with a session. */
  passwordAt: z.number().default(0),
  /** A random value minted at every password and every end of sessions: a session holds a copy, and
   * is refused once it differs. No clock is in it; `''` for a record that predates it, and for a
   * person who has none yet. */
  generation: z.string().default(''),
});
export type StoredUser = z.infer<typeof storedUserSchema>;

/** A sign-in's wrong tries in a row, and when its wait ends in milliseconds since the epoch
 * (a time already past, or none yet, means no wait). A try is counted before its password is
 * checked, and a right password removes the record. */
export const storedSignInWaitSchema = z.strictObject({
  wrong: z.number().int().positive(),
  until: z.number(),
});
export type StoredSignInWait = z.infer<typeof storedSignInWaitSchema>;

export const storedSessionSchema = z.strictObject({
  /** SHA-256 hex of the handle's secret; the secret itself is never stored. */
  secretHash: z.string(),
  /** Whose sign-in record it names: a person's id, or `ROOT_NAME`. */
  user: z.string(),
  expiresAt: z.number(),
  /** The device it was issued to. */
  device: z.string(),
  /** The sign-in record's `generation` when this session was issued, equal to the record's while no
   * claim or password has come since. An operator's is its account's `generation`, as a string. */
  generation: z.string(),
  /** When the session was issued: an operator's 12-hour cap counts from it, and so do the ten minutes in
   * which a company's person who holds no password may add a passkey. A session that replaces one by its
   * holder's own act keeps the first one's. A session stored before it was kept reads 0. */
  issuedAt: z.number().default(0),
  /** The id of the passkey that signed it in, absent for a password, a QR code or an email, and for a
   * session stored before it was kept (written only when there is one, for an older BFF). */
  passkey: z.string().optional(),
});
export type StoredSession = z.infer<typeof storedSessionSchema>;
