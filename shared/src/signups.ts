import { z } from 'zod';
import { clientCodeSchema } from './records';
import { normalisePhone, phoneIsValid } from './phone';
import { folded } from './search';
import { nameSchema, passwordIsValid } from './staff';

// A company's own sign-up: someone with no company asks for an address and a root, and the company
// opens only once a credo operator approves it. A request is one record beside the client index
// (`recordKeys.signUp`), which makes nothing of a company until then.

/** The most requests that wait at once: past it a sign-up is a 503 and writes nothing, so the public
 * route's flood is a few hundred bytes a request, 20 times, and is then refused until an operator
 * refuses some. */
export const SIGN_UPS_WAITING_MAX = 20;

/** The detail a company's 404 carries where a request waits at its address, which the app reads to
 * draw the waiting screen and no other. */
export const SIGN_UP_WAITING = 'waiting';

/** How long the key a sign-up leaves on the owner's phone trades for a sign-in, from the approval. */
export const SIGN_UP_KEY_DAYS = 7;

/** The secret the owner's phone makes when she presses "Đăng ký": 32 random bytes in base64url. It
 * never leaves her phone but to be traded, once, after the approval. */
export const signUpSecretSchema = z.string().regex(/^[A-Za-z0-9_-]{16,128}$/);

/** The SHA-256 hex of that secret: the only part of it the server ever holds. */
export const signUpKeyHashSchema = z.string().regex(/^[0-9a-f]{64}$/);

/** What the sign-up page sends, with no session and no company header: the company's name, her own full name (under a person's name rule), the phone
 * to call (a real one, since it is the owner's sign-in name), the root's password under the app's own
 * rule (kept only as its hash), the hash of the key her phone made, and, only where she chose her own
 * address, that address (a company code's rule). Left out, the server makes it from the name. */
export const signUpRequestSchema = z.strictObject({
  code: clientCodeSchema.optional(),
  name: nameSchema,
  contactName: nameSchema,
  contactPhone: z
    .string()
    .trim()
    .regex(/^[0-9 +]{1,20}$/)
    .refine((typed) => phoneIsValid(normalisePhone(typed)), 'a phone'),
  password: z.string().refine(passwordIsValid, 'a password'),
  keyHash: signUpKeyHashSchema,
});
export type SignUpRequest = z.infer<typeof signUpRequestSchema>;

/** The answer to a sent request: the address it was given, for the page her phone goes to. */
export const signUpReplySchema = z.strictObject({ code: clientCodeSchema });
export type SignUpReply = z.infer<typeof signUpReplySchema>;

/** A waiting request as the store keeps it, under its code: the company's name, hers (none in a request sent before it was asked), the phone, the root's password
 * as its hash alone, the hash of the owner's key and when it was sent. A request sent before the key
 * existed holds a contact's name and no hash, and still parses. No id, no settings and no root: not a
 * company. */
export const storedSignUpSchema = z.strictObject({
  name: z.string(),
  contactName: z.string().optional(),
  contactPhone: z.string(),
  passwordHash: z.string(),
  keyHash: signUpKeyHashSchema.optional(),
  sentAt: z.number(),
});
export type StoredSignUp = z.infer<typeof storedSignUpSchema>;

/** The key an approval writes into the company it makes, from the request's hash: it trades once for a
 * sign-in of the root until `expiresAt`, and only while the root's password is the one the company
 * started with (`generation` is the root's then). */
export const storedSignUpKeySchema = z.strictObject({
  hash: signUpKeyHashSchema,
  expiresAt: z.number(),
  generation: z.string(),
});
export type StoredSignUpKey = z.infer<typeof storedSignUpKeySchema>;

/** The key's trade: the secret, from the phone that made it. */
export const signUpKeyRequestSchema = z.strictObject({ secret: signUpSecretSchema });
export type SignUpKeyRequest = z.infer<typeof signUpKeyRequestSchema>;

/** The part of a link after `#` that carries the secret to another address of the company; it is never
 * sent to a server. */
export const signUpKeyFragment = (secret: string) => `#key=${secret}`;

/** The secret a link's fragment carries, or null for anything else. */
export function parseSignUpKeyFragment(hash: string) {
  const found = signUpSecretSchema.safeParse(/^#key=([^&]*)$/.exec(hash)?.[1]);
  return found.success ? found.data : null;
}

/** The words a legal form is written in at the start of a company's name, folded: they are not what
 * the company is called. */
const LEGAL_FORMS = [
  ['cong', 'ty'],
  ['tnhh'],
  ['mtv'],
  ['co', 'phan'],
  ['cp'],
  ['dntn'],
  ['ho', 'kinh', 'doanh'],
];

/** The most characters of a company's code. */
const CODE_MAX = 32;

const hasLetter = (word: string) => /[a-z]/.test(word);

/** The words of `words` that fit in `room` characters joined by hyphens: words leave from the front,
 * since the proper name stands last; one word longer than the room is cut. */
function fitted(words: string[], room: number) {
  let from = 0;
  while (from < words.length - 1 && words.slice(from).join('-').length > room) from += 1;
  return words.slice(from).join('-').slice(0, room).replace(/-+$/, '');
}

/** The address proposed for a company's name: accents off, words joined by hyphens, a legal form at
 * the start gone, the front words dropped past 32 characters, `cty-` before a name that starts with a
 * digit or is too short. Null where the name holds no Latin letter. */
export function codeFromName(name: string): string | null {
  const words = folded(name)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  if (!words.some(hasLetter)) return null;
  let start = 0;
  for (let moved = true; moved;) {
    const form = LEGAL_FORMS.find((one) => one.every((word, at) => words[start + at] === word));
    moved = form !== undefined;
    if (form) start += form.length;
  }
  const proper = words.slice(start);
  const kept = proper.some(hasLetter) ? proper : words;
  let code = fitted(kept, CODE_MAX);
  if (!/^[a-z]/.test(code) || code.length < 3) code = `cty-${fitted(kept, CODE_MAX - 4)}`;
  return code;
}

/** The most addresses tried for one name: the proposal, then it with `-2` to `-9`. */
export const CODE_TRIES = 9;

/** The addresses a name is tried at, in order: the proposal, then `-2` to `-9`, each shortened to fit. */
export const codeCandidates = (base: string): string[] => [
  base,
  ...Array.from({ length: CODE_TRIES - 1 }, (_, at) => {
    const suffix = `-${at + 2}`;
    return `${base.slice(0, CODE_MAX - suffix.length).replace(/-+$/, '')}${suffix}`;
  }),
];

/** The phone number of a company that signed itself up, kept in its own record at the approval: the
 * digits alone, from 0, as `normalisePhone` makes them. It is the owner's sign-in name. */
export const storedOwnerPhoneSchema = z.strictObject({ phone: z.string().refine(phoneIsValid) });
export type StoredOwnerPhone = z.infer<typeof storedOwnerPhoneSchema>;

/** A waiting request as the operator is shown it: its code beside the record, and no hash. */
export const waitingSignUpSchema = z.strictObject({
  code: clientCodeSchema,
  name: z.string(),
  contactName: z.string().optional(),
  contactPhone: z.string(),
  sentAt: z.number(),
});
export type WaitingSignUp = z.infer<typeof waitingSignUpSchema>;

export const signUpListReplySchema = z.strictObject({ signUps: z.array(waitingSignUpSchema) });
export type SignUpListReply = z.infer<typeof signUpListReplySchema>;

/** What an approval answers: the path the new company signs in at, as the console's add does. */
export const signUpApprovedReplySchema = z.strictObject({ link: z.string() });
export type SignUpApprovedReply = z.infer<typeof signUpApprovedReplySchema>;

/** The routes: the public send; and the operator's list, refusal (`DELETE` on the request) and
 * approval, by the requested code. */
export const signUpRoutes = {
  send: '/api/sign-up',
  list: '/api/operator/sign-ups',
  one: (code: string) => `/api/operator/sign-ups/${code}`,
  approve: (code: string) => `/api/operator/sign-ups/${code}/approve`,
};
