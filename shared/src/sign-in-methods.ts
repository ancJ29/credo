import { z } from 'zod';
import type { StaffSwitches } from './fields';
import type { StaffSetup, StoredStaffSetup } from './staff';
import { ROUTES, tagSchema } from './wire';

// The ways a company's people may sign in, as credo's operator sets them: a part of the company's
// settings record at a version of its own, so the root's save of the staff setup and the operator's of
// the methods never meet a false conflict.

/** The four sign-in methods of one company: a code with a password, an email, a QR code, a passkey. */
export const signInMethodsSchema = z.strictObject({
  code: z.boolean(),
  email: z.boolean(),
  qr: z.boolean(),
  passkey: z.boolean(),
});
export type SignInMethods = z.infer<typeof signInMethodsSchema>;

/** All four on: what a company made by a script starts with. */
export const EVERY_SIGN_IN_METHOD: SignInMethods = {
  code: true,
  email: true,
  qr: true,
  passkey: true,
};

/** What a company made by the operator or by a sign-up's approval starts with: a code and a password,
 * and the QR switch, which also covers the owner's invitation link; the email and the passkey stay off
 * until the operator turns them on. */
export const STARTING_SIGN_IN_METHODS: SignInMethods = {
  code: true,
  email: false,
  qr: true,
  passkey: false,
};

/** Whether a save of the methods is allowed: at least one method stays on, so a save never leaves a
 * company with no way in. The one guard, held here for the BFF's parse and the fake alike. */
export function signInMethodsIsValid(methods: SignInMethods): boolean {
  return methods.code || methods.email || methods.qr || methods.passkey;
}

/** A stored setup as it is served: what the operator set for the company over it. Code and password is
 * no key of the setup, so it stays out. */
export const servedSetupOf = (
  stored: StoredStaffSetup,
  switches: StaffSwitches,
  { email, qr, passkey }: SignInMethods,
): StaffSetup => ({ ...stored, fields: { ...switches, email, qr, passkey } });

/** The route of a client's sign-in methods, by the client's code: the operator's alone. */
export const clientSignInMethodsRoute = (code: string) =>
  `${ROUTES.operatorClients}/${code}/sign-in-methods`;

/** A company's methods and the tag they were read at. */
export const clientSignInMethodsReplySchema = z.strictObject({
  methods: signInMethodsSchema,
  version: z.string(),
});
export type ClientSignInMethodsReply = z.infer<typeof clientSignInMethodsReplySchema>;

/** Saving the methods over the tag read. A save with none on is refused, a 400 that names `methods`. */
export const saveClientSignInMethodsRequestSchema = z.strictObject({
  methods: signInMethodsSchema.refine(signInMethodsIsValid, 'a method on'),
  version: tagSchema,
});
export type SaveClientSignInMethodsRequest = z.input<typeof saveClientSignInMethodsRequestSchema>;
