import { z } from 'zod';
import type { PictureKind } from './config';
import { idSchema } from './ids';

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
    config: `tenant.${id}.config`,
    user: (name: string) => `tenant.${id}.user.${name}`,
    /** Every sign-in of the tenant: the staff copy lists them once to tell who can sign in. */
    userPrefix: `tenant.${id}.user.`,
    /** By the session's minted id; the device it was issued to is beside it in the record. */
    session: (sessionId: string) => `tenant.${id}.session.${sessionId}`,
    /** A person, by their minted id. */
    employee: (employeeId: string) => `tenant.${id}.employee.${employeeId}`,
    /** What the staff list reads: every person's key starts with it. */
    employeePrefix: `tenant.${id}.employee.`,
    /** A customer and a product, each by its minted id: one record each, read by its prefix. */
    customer: (customerId: string) => `tenant.${id}.customer.${customerId}`,
    customerPrefix: `tenant.${id}.customer.`,
    product: (productId: string) => `tenant.${id}.product.${productId}`,
    productPrefix: `tenant.${id}.product.`,
    /** An order and a delivery request, each by its day and minted id: a list reads one day's prefix,
     * which keeps it to a page however long the company has traded. */
    order: (day: string, orderId: string) => `tenant.${id}.order.${day}.${orderId}`,
    orderDayPrefix: (day: string) => `tenant.${id}.order.${day}.`,
    delivery: (day: string, requestId: string) => `tenant.${id}.delivery.${day}.${requestId}`,
    deliveryDayPrefix: (day: string) => `tenant.${id}.delivery.${day}.`,
    /** A delivery's photo, its own record beside the request's. Its key does not start with
     * `deliveryDayPrefix`, so a day's list never reads a photo. */
    deliveryPhoto: (day: string, requestId: string) =>
      `tenant.${id}.delivery-photo.${day}.${requestId}`,
    /** The name of the object a delivery's photo is kept under: built here from the company's minted
     * id, the day and the request's id, and nothing the phone sends names it. */
    deliveryPhotoObject: (day: string, requestId: string) => `${id}/${day}/${requestId}.jpg`,
    /** A driver's closed day, by the day and the driver's minted id: written once, and a day's are one
     * prefix read. */
    reconciliation: (day: string, driverId: string) =>
      `tenant.${id}.reconciliation.${day}.${driverId}`,
    reconciliationDayPrefix: (day: string) => `tenant.${id}.reconciliation.${day}.`,
    /** The last number given to an order and to a request: its own record, raised over its tag. */
    documentNumbering: `tenant.${id}.document-numbering`,
    staffSetup: `tenant.${id}.staff-setup`,
    /** What credo's operator switched on for the company's people: its own record, so the root's save
     * of the setup and the operator's of the switches never meet a false conflict. */
    staffSwitches: `tenant.${id}.staff-switches`,
    /** The company's sign-in methods, the operator's alone: its own record, copied by a move and
     * swept by a deletion with every key under the prefix. */
    signInMethods: `tenant.${id}.signin-methods`,
    /** The phone number of the company that signed itself up, as its owner's sign-in name: its own
     * record, never inside the root's sign-in record, which an older back end would refuse to read
     * after a rollback. A company credo made has none. */
    ownerPhone: `tenant.${id}.owner-phone`,
    /** The key a company's sign-up left on its owner's phone: the hash of a secret, written before the
     * index when a request that held one is approved, removed by its one trade. Its own record. */
    signUpKey: `tenant.${id}.sign-up-key`,
    /** The groups of its Settings the company is shown, the operator's alone: its own record, copied
     * by a move and swept by a deletion with every key under the prefix. */
    settingsShown: `tenant.${id}.settings-shown`,
    /** The demo seed's ledger for the tenant, the seed's alone: the BFF never reads it, and its key
     * starts with none of the prefixes the BFF lists. */
    seed: `tenant.${id}.seed`,
    /** The last number given under each numbering prefix: its own record, so an add raises it
     * without moving the setup the root is editing. */
    staffNumbering: `tenant.${id}.staff-numbering`,
    /** The last number given to a customer and to a product when its code was left empty, by prefix: its own record, raised over its tag before the record is written. */
    listNumbering: `tenant.${id}.list-numbering`,
    /** One of the company's pictures, by its kind: its own record, so a picture moves nothing of the
     * settings'. */
    picture: (kind: PictureKind) => `tenant.${id}.picture.${kind}`,
    /** A person's photo, by the person's minted id: its own record, so a photo moves nothing of the
     * person's. Its key does not start with `employeePrefix`, so the staff list never reads it. */
    employeePhoto: (employeeId: string) => `tenant.${id}.employee-photo.${employeeId}`,
    /** An email, as `emailSchema` keeps it, names the person who holds it: one record a company. */
    signInEmail: (email: string) => `tenant.${id}.signin-email.${email}`,
    /** A person's one QR code, by their minted id: a new code replaces it, spending removes it. */
    signInQr: (employeeId: string) => `tenant.${id}.signin-qr.${employeeId}`,
    /** A name's wrong tries and wait, by the name's HMAC-SHA-256 hex under a key the BFF derives from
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

/** The first box, which holds the list of companies and every company whose line names no box. */
export const HOME_BOX = 'home';
/** A box's name: a few lowercase letters and digits, as it is told to the back end and kept in a
 * company's line. */
export const boxNameSchema = z.string().regex(/^[a-z][a-z0-9]{0,15}$/);

/** A client's code: 3 to 32 lowercase letters, digits and hyphens, a letter first and a letter
 * or digit last. The BFF takes this exact form alone. */
export const clientCodeSchema = z.string().regex(/^[a-z][a-z0-9-]{1,30}[a-z0-9]$/);

/** The codes kept back from companies, since each is a name of the app's own on the one domain:
 * `operator` is the operator's address and `www` the one a visitor guesses. */
export const KEPT_CODES: readonly string[] = ['operator', 'www'];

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

/** A company person's passkey: an operator's, and the device it was added on, named by
 * `deviceNameOf` from the browser's header; null where none was named, and absent where the passkey
 * was stored before devices were named. It is read as the name of a key stored before names, and
 * never written again. An operator's passkey takes none. */
export const storedOwnPasskeySchema = storedPasskeySchema.extend({
  device: z.string().nullable().optional(),
});
export type StoredOwnPasskey = z.infer<typeof storedOwnPasskeySchema>;

/** A company person's passkeys: those, and the challenges
 * answered in the last five minutes; no link and no generation, the sign-in record holding those. */
export const storedOwnPasskeysSchema = z.strictObject({
  passkeys: z.array(storedOwnPasskeySchema),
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

/** A sign-in name as a user record is keyed by it: the same name typed in any case or with
 * spaces around it is one user. */
export const normaliseSignInName = (raw: string) => raw.normalize('NFC').trim().toLowerCase();

/** An email, a second sign-in name, kept as `normaliseSignInName` keeps a name. */
export const emailSchema = z.string().transform(normaliseSignInName).pipe(z.email().max(200));

/** The UI mints a device id once and keeps it; it names the session record, so it holds no dot,
 * which splits it from the secret in the handle. */
export const deviceIdSchema = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/);

/** A sign-in record, keyed by the sign-in name: the root's, or a person's code. */
export const storedUserSchema = z.strictObject({
  /** `scrypt$N$r$p$salt$hash`, see the BFF's `password.ts`; null until the root gives one. */
  passwordHash: z.string().nullable(),
  /** The tenant's first user: it may do everything and has no employee row. */
  root: z.boolean(),
  /** The person this sign-in belongs to: null for the root. A sign-in is live only while that
   * person's record names it back. */
  employeeId: idSchema.nullable().default(null),
  /** When the record was claimed or its password last changed: the age of a claim, which a failed
   * add's takeover waits for. Never compared with a session. */
  passwordAt: z.number().default(0),
  /** A random value minted at every claim and every password: a session holds a copy, and is
   * refused once it differs. No clock is in it, so a freed code claimed again never matches an
   * old session; `''` for a record that predates it. */
  generation: z.string().default(''),
});
export type StoredUser = z.infer<typeof storedUserSchema>;

/** A sign-in name's wrong tries in a row, and when its wait ends in milliseconds since the epoch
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
  /** The user record's name, normalised. */
  user: z.string(),
  expiresAt: z.number(),
  /** The device it was issued to. */
  device: z.string(),
  /** The sign-in record's `generation` when this session was issued, equal to the record's while no
   * claim or password has come since. An operator's is its account's `generation`, as a string. */
  generation: z.string(),
  /** When the session was issued: an operator's 12-hour cap and a company's ten-minute add of a
   * passkey both count from it; a session stored before it was kept reads 0. */
  issuedAt: z.number().default(0),
  /** The id of the passkey that signed it in, absent for a password, a QR code or an email, and for a
   * session stored before it was kept (written only when there is one, for an older BFF). */
  passkey: z.string().optional(),
});
export type StoredSession = z.infer<typeof storedSessionSchema>;
