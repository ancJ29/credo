import { z } from 'zod';
import { idSchema } from './ids';
import { emailSchema } from './records';
import { passwordIsValid } from './staff';
import {
  passkeyItemSchema,
  passkeySignInRequestSchema,
  registrationResponseSchema,
  ROUTES,
  sessionReplySchema,
  tagSchema,
} from './wire';

// The ways to sign in beyond a code and a password: an email, a QR code, and one's own password.
// The email is a second sign-in name the root gives, and no mail is ever sent to it.

/** A person's email, or none, over the version read. */
export const setEmailRequestSchema = z.strictObject({
  version: tagSchema,
  email: emailSchema.nullable(),
});
export type SetEmailRequest = z.input<typeof setEmailRequestSchema>;

/** An email's record: the person who holds it, and when it was claimed, the age a failed set's claim
 * waits for before it is taken over. It is live only while that person's record holds the email. */
export const storedSignInEmailSchema = z.strictObject({ employeeId: idSchema, at: z.number() });
export type StoredSignInEmail = z.infer<typeof storedSignInEmailSchema>;

/** A QR code as kept: the SHA-256 hex of its secret, never the secret, and when it stops signing in.
 * `invite` marks the owner's invitation, the same record with a longer life: true, or absent. An invitation
 * also keeps the sign-in record's `generation` as it was made and opens only while the record holds the
 * same one, so a new password, a lock or removed passkeys close it (a new code does not: the record is the person's, not the code's); one with none opens nothing.
 * A QR code the root makes for a person has neither mark and no generation. The root's own code, kept under the company's id, has no mark and
 * keeps her record's `generation`, which closes it as it closes an invitation. */
export const storedSignInQrSchema = z.strictObject({
  hash: z.string().regex(/^[0-9a-f]{64}$/),
  expiresAt: z.number(),
  invite: z.literal(true).optional(),
  generation: z.string().optional(),
});
export type StoredSignInQr = z.infer<typeof storedSignInQrSchema>;

/** How long a QR code signs in. */
export const QR_MINUTES = 15;

/** How long an invitation signs in, in days: a message sent on Saturday evening is read on Monday. */
export const INVITE_DAYS = 3;

/** A QR code's secret: 32 random bytes in base64url, or what a test and the fake stand in. */
export const qrSecretSchema = z.string().regex(/^[A-Za-z0-9_-]{16,128}$/);

/** The link a QR code opens: the company's code, then the person and the secret. */
export const qrLink = (clientCode: string, id: string, secret: string) =>
  `/login?client-code=${clientCode}&qr=${id}.${secret}`;

/** The link an invitation opens: the invitation first, the company's code last, so a chat app that trims
 * the end of a link cuts nothing secret. */
export const inviteLink = (clientCode: string, id: string, secret: string) =>
  `/login?invite=${id}.${secret}&client-code=${clientCode}`;

/** The person and the secret a link's `qr` (or `invite`) names, or null for anything else. */
export function parseQr(raw: string | null) {
  const [id, secret, ...rest] = (raw ?? '').split('.');
  const parsed = idSchema.safeParse(id);
  const found = qrSecretSchema.safeParse(secret);
  return parsed.success && found.success && rest.length === 0
    ? { id: parsed.data, secret: found.data }
    : null;
}

/** A QR code issued: its link, when it stops signing in, and `replaced`, said only where this one took
 * the place of a secret that could still have signed the person in. */
export const issueQrReplySchema = z.strictObject({
  link: z.string(),
  expiresAt: z.number(),
  replaced: z.literal(true).optional(),
});
export type IssueQrReply = z.infer<typeof issueQrReplySchema>;

/** The current password as a call asks for it. */
const currentPasswordSchema = z.string().min(1).max(1024);

/** The root asking for a QR code of their own: the current password, read as one's own password's change reads it. */
export const issueOwnQrRequestSchema = z.strictObject({
  current: currentPasswordSchema,
});
export type IssueOwnQrRequest = z.infer<typeof issueOwnQrRequestSchema>;

/** The `details` of the 403 of the root's own QR code while the company's QR sign-in is off, which tells it apart from a wrong password's. */
export const OWN_QR_OFF = 'qr-off';

/** What the door may know before anyone signs in: which of the company's four sign-in methods are on,
 * and nothing else of its setup. A key an older BFF does not send reads as on, the door as it was. */
export const signInMethodsReplySchema = z.strictObject({
  code: z.boolean().default(true),
  email: z.boolean().default(true),
  qr: z.boolean(),
  passkey: z.boolean().default(true),
  /** Whether the company signed itself up, so that its owner signs in by the phone number she gave: a yes where it did, nothing where it did not, never the number. */
  ownerPhone: z.boolean().optional(),
});
export type SignInMethodsReply = z.infer<typeof signInMethodsReplySchema>;

/** A phone opening a QR code's link. */
export const signInQrRequestSchema = z.strictObject({ id: idSchema, secret: qrSecretSchema });
export type SignInQrRequest = z.infer<typeof signInQrRequestSchema>;

/** One's own password: the current one first, then a new one under the same rule as every password. */
export const changeOwnPasswordRequestSchema = z.strictObject({
  current: currentPasswordSchema,
  password: z.string().refine(passwordIsValid, 'a password'),
});
export type ChangeOwnPasswordRequest = z.infer<typeof changeOwnPasswordRequestSchema>;

/** Whether one holds a password and when it was set: the date alone, never the password or its hash. A
 * record from before the date was kept, or one with no password, reads no date. */
export const ownPasswordReplySchema = z.strictObject({
  held: z.boolean(),
  setAt: z.number().nullable(),
});
export type OwnPasswordReply = z.infer<typeof ownPasswordReplySchema>;

/** Asking for the options one's own passkey is made with: the current password, for who holds one. One
 * who holds none sends nothing. */
export const ownPasskeyOptionsRequestSchema = z.strictObject({
  current: currentPasswordSchema.optional(),
});

/** A person adding their own passkey: the token the options minted and the device's answer. The token is
 * the proof that the options' guard was passed (the current password, or for who holds none a session
 * issued recently: the bff's `ADD_FRESH_MS`); no touch beside it. */
export const ownPasskeyAddRequestSchema = z.strictObject({
  token: passkeySignInRequestSchema.shape.token,
  response: registrationResponseSchema,
});
export type OwnPasskeyAddRequest = z.infer<typeof ownPasskeyAddRequestSchema>;

/** One's own list, and what is left after a removal. */
export const ownPasskeyListReplySchema = z.strictObject({
  passkeys: z.array(passkeyItemSchema),
});
export type OwnPasskeyListReply = z.infer<typeof ownPasskeyListReplySchema>;

/** A removal of one's own: the passkeys left, and the session that replaces the one held, since
 * every other of the person's is signed out. */
export const ownPasskeyRemovedReplySchema = z.strictObject({
  passkeys: z.array(passkeyItemSchema),
  session: sessionReplySchema,
});
export type OwnPasskeyRemovedReply = z.infer<typeof ownPasskeyRemovedReplySchema>;

/** The root's view of a person's passkeys: how many they hold, and after the removal of all, none. */
export const personPasskeysReplySchema = z.strictObject({ count: z.number().int().min(0) });
export type PersonPasskeysReply = z.infer<typeof personPasskeysReplySchema>;

/** The routes of these ways, beside `ROUTES` and `employeeRoutes`. */
export const signInRoutes = {
  qr: '/api/auth/sign-in-qr',
  /** What the door may ask with no session (GET): which of the four sign-in methods are on. */
  methods: '/api/auth/methods',
  /** One's own password: changed (PUT) with the current one, and read (GET) as whether it is held and since when. */
  password: '/api/auth/password',
  /** The root's own QR code (POST), the current password asked: it signs in the root's own account. */
  ownQr: '/api/auth/qr',
  email: (id: string) => `${ROUTES.employees}/${id}/email`,
  issueQr: (id: string) => `${ROUTES.employees}/${id}/qr`,
  /** The owner's invitation to a person (POST): the same record as the QR code's, three days long. */
  issueInvite: (id: string) => `${ROUTES.employees}/${id}/invite`,
  /** Asks for the options a sign-in by a company's passkey is made with; answers 404 where passkeys are off. */
  passkeyOptions: '/api/auth/passkey/options',
  passkeySignIn: '/api/auth/passkey/sign-in',
  /** One's own passkey add, behind a session: its options, the current password asked of who holds one, then the add. */
  ownPasskeyOptions: '/api/auth/passkey/add-options',
  ownPasskeyAdd: '/api/auth/passkey/add',
  /** One's own passkeys: the list (GET), and one removed (DELETE) by its id. */
  ownPasskeys: '/api/auth/passkeys',
  ownPasskey: (id: string) => `/api/auth/passkeys/${id}`,
  /** The root's: a person's count (GET) and all of theirs removed (DELETE). */
  employeePasskeys: (id: string) => `${ROUTES.employees}/${id}/passkeys`,
};

/** Wrong tries a name has free before any wait. */
export const WAIT_FREE_TRIES = 5;
/** The wait the sixth wrong try starts, in seconds; each next wrong try doubles it. */
export const WAIT_FIRST_SECONDS = 30;
/** The longest wait, in seconds: 15 minutes. */
export const WAIT_MAX_SECONDS = 900;

/** The seconds a name waits after its `wrong`th wrong try in a row: none to the fifth, then 30
 * seconds doubling, at most 15 minutes. */
export function waitAfter(wrong: number): number {
  if (wrong <= WAIT_FREE_TRIES) return 0;
  return Math.min(WAIT_FIRST_SECONDS * 2 ** (wrong - WAIT_FREE_TRIES - 1), WAIT_MAX_SECONDS);
}

/** The back end's 429: a name that must wait, and the seconds left. */
export const waitReplySchema = z.strictObject({
  error: z.literal('Wait'),
  waitSeconds: z.number().int().positive(),
});
export type WaitReply = z.infer<typeof waitReplySchema>;

/** How a wait is told: seconds under a minute, whole minutes rounded up from one. */
export function waitShown(seconds: number): { unit: 'second' | 'minute'; count: number } {
  return seconds < 60
    ? { unit: 'second', count: Math.max(1, Math.ceil(seconds)) }
    : { unit: 'minute', count: Math.ceil(seconds / 60) };
}
