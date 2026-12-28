import { z } from 'zod';
import { CLIENT_CODE_MAX, clientCodeSchema, nameSchema } from './records';
import { normalisePhone, phoneIsValid } from './phone';
import { folded } from './search';

// A company's own sign-up: someone with no company asks for one, and the company
// opens only once a credo operator approves it. A request is one record beside the client index
// (`recordKeys.signUp`), which makes nothing of a company until then.

/** The most requests that wait at once: past it a sign-up is a 503 and writes nothing, so the public
 * route's flood is a few hundred bytes a request, 20 times, and is then refused until an operator
 * refuses some. */
export const SIGN_UPS_WAITING_MAX = 20;

/** The detail a company's 404 carries where a request waits at its address, which the app reads to
 * draw the waiting screen and no other. */
export const SIGN_UP_WAITING = 'waiting';

/** A name as it is typed into a form that makes a company: every run of spaces is one space, then
 * `nameSchema`. Stored records are read by `nameSchema` alone, so an old name reads as it stands. */
export const typedNameSchema = z
  .string()
  .transform((typed) => typed.replace(/\s+/g, ' '))
  .pipe(nameSchema);

/** A phone as typed to be an owner's sign-in name: a real one, in the signs a phone's box lets
 * through. The reader makes the digits of it (`normalisePhone`). */
export const typedPhoneSchema = z
  .string()
  .trim()
  .regex(/^[0-9 +]{1,20}$/)
  .refine((typed) => phoneIsValid(normalisePhone(typed)), 'a phone');

/** What the sign-up page sends, with no session and no company header: the company's name, her own full name (under a person's name rule), the phone
 * to call (a real one, since it is the owner's sign-in name). The
 * server makes the address from the name, and the approval makes the first password. */
export const signUpRequestSchema = z.strictObject({
  name: typedNameSchema,
  contactName: typedNameSchema,
  contactPhone: typedPhoneSchema,
});
export type SignUpRequest = z.infer<typeof signUpRequestSchema>;

/** The answer to a sent request: the address it was given, for the page her phone goes to. */
export const signUpReplySchema = z.strictObject({ code: clientCodeSchema });
export type SignUpReply = z.infer<typeof signUpReplySchema>;

/** A waiting request as the store keeps it, under its code: the company's name, its
 * owner's, her phone and when it was sent. No id, no settings and no root: not a company. An older
 * record's `passwordHash` and `keyHash` are accepted on read and never used or written. */
export const storedSignUpSchema = z.strictObject({
  name: z.string(),
  contactName: z.string(),
  contactPhone: z.string(),
  passwordHash: z.string().optional(),
  keyHash: z.string().optional(),
  sentAt: z.number(),
});
export type StoredSignUp = z.infer<typeof storedSignUpSchema>;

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

const hasLetter = (word: string) => /[a-z]/.test(word);

/** The words of `words` that fit in `room` characters joined by hyphens: words leave from the front,
 * since the proper name stands last; one word longer than the room is cut. */
function fitted(words: string[], room: number) {
  let from = 0;
  while (from < words.length - 1 && words.slice(from).join('-').length > room) from += 1;
  return words.slice(from).join('-').slice(0, room).replace(/-+$/, '');
}

/** The address proposed for a company's name: accents off, words joined by hyphens, a legal form at
 * the start gone, the front words dropped past `CLIENT_CODE_MAX` characters, `cty-` before a name that starts with a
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
  let code = fitted(kept, CLIENT_CODE_MAX);
  if (!/^[a-z]/.test(code) || code.length < 3) code = `cty-${fitted(kept, CLIENT_CODE_MAX - 4)}`;
  return code;
}

/** The most addresses tried for one name: the proposal, then it with `-2` to `-9`. */
export const CODE_TRIES = 9;

/** The addresses a name is tried at, in order: the proposal, then `-2` to `-9`, each shortened to fit. */
export const codeCandidates = (base: string): string[] => [
  base,
  ...Array.from({ length: CODE_TRIES - 1 }, (_, at) => {
    const suffix = `-${at + 2}`;
    return `${base.slice(0, CLIENT_CODE_MAX - suffix.length).replace(/-+$/, '')}${suffix}`;
  }),
];

/** A code typed by hand, as its box holds it: accents off, small letters, every run of spaces or
 * signs one hyphen, none at the start, cut at `CLIENT_CODE_MAX`. One left at the end stays while
 * typing and goes at the press. */
export const codeTyped = (text: string) =>
  folded(text)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-/, '')
    .slice(0, CLIENT_CODE_MAX);

/** The first of a name's addresses that `held` does not hold, or null where all are held. */
export const freeCode = (base: string, held: ReadonlySet<string>): string | null =>
  codeCandidates(base).find((code) => !held.has(code)) ?? null;

/** The phone number of a company's owner, kept in the company's own record as it is made: the
 * digits alone, from 0, as `normalisePhone` makes them. It is the owner's sign-in name. */
export const storedOwnerPhoneSchema = z.strictObject({ phone: z.string().refine(phoneIsValid) });
export type StoredOwnerPhone = z.infer<typeof storedOwnerPhoneSchema>;

/** A waiting request as the operator is shown it: its code beside the record, and no hash. */
export const waitingSignUpSchema = z.strictObject({
  code: clientCodeSchema,
  name: z.string(),
  contactName: z.string(),
  contactPhone: z.string(),
  sentAt: z.number(),
});
export type WaitingSignUp = z.infer<typeof waitingSignUpSchema>;

export const signUpListReplySchema = z.strictObject({ signUps: z.array(waitingSignUpSchema) });
export type SignUpListReply = z.infer<typeof signUpListReplySchema>;

/** What an approval answers: the path the new company signs in at, and the first password the server made
 * for the owner, shown once (as the console's add does). Optional on the wire: an older BFF sends none. */
export const signUpApprovedReplySchema = z.strictObject({
  link: z.string(),
  password: z.string().optional(),
});
export type SignUpApprovedReply = z.infer<typeof signUpApprovedReplySchema>;

/** The routes: the public send; and the operator's list, refusal (`DELETE` on the request) and
 * approval, by the requested code. */
export const signUpRoutes = {
  send: '/api/sign-up',
  list: '/api/operator/sign-ups',
  one: (code: string) => `/api/operator/sign-ups/${code}`,
  approve: (code: string) => `/api/operator/sign-ups/${code}/approve`,
};
