import { z } from 'zod';
import { type StaffSetup, staffConfig } from './staff';
import { ROUTES, tagSchema } from './wire';

// The ways a company's people may sign in, as credo's operator sets them: its own record a company,
// so the root's save of the staff setup and the operator's of the methods never meet a false conflict.

/** The four sign-in methods of one company: a code with a password, an email, a QR code, a passkey. */
export const signInMethodsSchema = z.strictObject({
  code: z.boolean(),
  email: z.boolean(),
  qr: z.boolean(),
  passkey: z.boolean(),
});
export type SignInMethods = z.infer<typeof signInMethodsSchema>;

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

/** The methods as a company has them: the operator's record where it has been saved, else code on and
 * the email, QR and passkey the company's stored setup reads as. The one home of that stand-in:
 * nothing changes for a company until the operator first saves its methods. */
export function signInMethodsOf(
  record: SignInMethods | null,
  stored: Partial<StaffSetup>,
): SignInMethods {
  if (record) return record;
  const { fields } = staffConfig(stored);
  return { code: true, email: fields.email, qr: fields.qr, passkey: fields.passkey };
}

/** The setup as it is served: the methods' email, QR and passkey over its own. Code and password is
 * no key of the setup, so it stays out. A setup with no fields gets the two required ones off, as
 * `staffConfig` reads them. */
export function withSignInMethods(setup: StaffSetup, methods: SignInMethods): StaffSetup {
  const { email, qr, passkey } = methods;
  return {
    ...setup,
    fields: { personalPhone: false, avatar: false, ...setup.fields, email, qr, passkey },
  };
}

/** The route of a client's sign-in methods, by the client's code: the operator's alone. */
export const clientSignInMethodsRoute = (code: string) =>
  `${ROUTES.operatorClients}/${code}/sign-in-methods`;

/** A company's methods and the tag they were read at: `null` for a company with no record, whose
 * methods are the stand-in. */
export const clientSignInMethodsReplySchema = z.strictObject({
  methods: signInMethodsSchema,
  version: z.string().nullable(),
});
export type ClientSignInMethodsReply = z.infer<typeof clientSignInMethodsReplySchema>;

/** Saving the methods over the tag read, `null` where none was saved yet. A save with none on is
 * refused, a 400 that names `methods`. */
export const saveClientSignInMethodsRequestSchema = z.strictObject({
  methods: signInMethodsSchema.refine(signInMethodsIsValid, 'a method on'),
  version: tagSchema.nullable(),
});
export type SaveClientSignInMethodsRequest = z.input<typeof saveClientSignInMethodsRequestSchema>;

/** A save over newer methods: the methods as they are now. */
export const clientSignInMethodsConflictSchema = z.strictObject({
  error: z.string(),
  current: clientSignInMethodsReplySchema,
});
