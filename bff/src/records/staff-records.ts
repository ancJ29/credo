import { randomUUID } from 'node:crypto';
import {
  recordKeys,
  servedSetupOf,
  type StaffSwitches,
  staffSwitchesSchema,
  storedOf,
  type StoredStaffSetup,
  storedStaffSetupSchema,
  type StoredSignInEmail,
  storedSignInEmailSchema,
  type StoredSignInQr,
  storedSignInQrSchema,
  type StoredUser,
  storedUserSchema,
} from '@credo/shared';
import { parsed, rewrite, type TenantStorage } from './records';
import { readSignInMethods } from './sign-in-methods';

/** The staff setup and the sign-in records as the routes and the sign-in read them; the people
 * themselves are `staff-list.ts`'s. A setup that does not parse is a fault, a 500 that names its kind
 * and never its key. */

/** The three settings records as the store holds them, read tolerantly (`storedOf`): a field this version
 * does not know is kept, and a limit tightened since is not checked again. */
const storedSwitchesSchema = storedOf(staffSwitchesSchema);
const storedSetupSchema = storedOf(storedStaffSetupSchema);

/** `version` is `''` for a company that has never saved a setup: it reads as an empty one. */
export const NO_SETUP_VERSION = '';

/** The company's credo-set switches with the tag they were read at. Every company is made with them,
 * so none, or a record that does not parse, is a fault. */
export async function readStaffSwitches(
  storage: TenantStorage,
): Promise<{ switches: StaffSwitches; tag: string }> {
  const found = await storage.getRecord(recordKeys.tenant(storage.tenantId).staffSwitches);
  const switches = storedSwitchesSchema.safeParse(found?.data);
  if (!found || !switches.success) throw new Error('the staff switches do not parse');
  return { switches: switches.data, tag: found.tag };
}

/** The operator's save of a company's switches over the tag read. */
export async function writeStaffSwitches(
  storage: TenantStorage,
  switches: StaffSwitches,
  tag: string,
) {
  return await storage.putRecord(recordKeys.tenant(storage.tenantId).staffSwitches, switches, tag);
}

/** The root's save of the staff setup over the version read (`NO_SETUP_VERSION`: none saved yet):
 * `saved`, or `moved` where the setup has changed since. */
export async function writeSetup(storage: TenantStorage, setup: StoredStaffSetup, version: string) {
  return await storage.putRecord(
    recordKeys.tenant(storage.tenantId).staffSetup,
    setup,
    version === NO_SETUP_VERSION ? null : version,
  );
}

/**
 * The setup as the company has it, read from its three records: `setup` is what every reader shows
 * or checks, the operator's switches and sign-in methods over the root's own; `version` is the root's
 * setup's tag (`''` for a company that has never saved one, which reads as an empty setup); and
 * `stored` is that setup as kept, which the root's save alone builds on.
 */
export async function readSetup(storage: TenantStorage) {
  const [found, { switches }, { methods }] = await Promise.all([
    storage.getRecord(recordKeys.tenant(storage.tenantId).staffSetup),
    readStaffSwitches(storage),
    readSignInMethods(storage),
  ]);
  const stored: StoredStaffSetup = found
    ? parsed(storedSetupSchema, 'the staff setup', found)
    : { departments: [], positions: [], extra: {} };
  return {
    setup: servedSetupOf(stored, switches, methods),
    version: found ? found.tag : NO_SETUP_VERSION,
    stored,
  };
}

/** A sign-in record that does not parse is no sign-in. */
export async function readSignIn(storage: TenantStorage, name: string) {
  const found = await storage.getRecord(recordKeys.tenant(storage.tenantId).user(name));
  const parsed = found ? storedUserSchema.safeParse(found.data) : null;
  return found && parsed?.success ? { user: parsed.data, tag: found.tag } : null;
}

/**
 * Gives a sign-in record a new password hash, the one write that ends every session of it: a fresh
 * `generation` is minted, which each call compares, and `passwordAt` is now. The record is read
 * with its tag and nothing is written unless `owns` says it is the caller's (a person's route: that
 * person's; the root's door: the root); the answer is then `'not owned'`, also for a record that
 * is gone. A claim's takeover writes this record too, so a moved tag may be a real change of owner:
 * it is read again, {@link ATTEMPTS} times at most, and a record still the caller's is written
 * over. The hash is made by the caller, once.
 */
export async function setSignInPassword(
  storage: TenantStorage,
  name: string,
  owns: (user: StoredUser) => boolean,
  passwordHash: string,
  now: () => number,
): Promise<'set' | 'not owned'> {
  const written = await rewriteSignIn(storage, name, owns, (user) => ({
    ...user,
    passwordHash,
    passwordAt: now(),
    generation: randomUUID(),
  }));
  return written ? 'set' : 'not owned';
}

/**
 * Ends every session of a sign-in record and nothing else: a fresh `generation` is minted, the
 * password hash and its time left as they are, so the old password still signs the person in. The
 * same read, ownership check and retries as {@link setSignInPassword}.
 */
export async function endSessions(
  storage: TenantStorage,
  name: string,
  owns: (user: StoredUser) => boolean,
): Promise<'set' | 'not owned'> {
  return (await startGeneration(storage, name, owns)) ? 'set' : 'not owned';
}

/**
 * {@link endSessions}, answering the record as written (null where it is not the caller's): a sign-in
 * that ends the person's earlier sessions issues its own on the new generation.
 */
export async function startGeneration(
  storage: TenantStorage,
  name: string,
  owns: (user: StoredUser) => boolean,
): Promise<StoredUser | null> {
  return await rewriteSignIn(storage, name, owns, (user) => ({
    ...user,
    generation: randomUUID(),
  }));
}

async function rewriteSignIn(
  storage: TenantStorage,
  name: string,
  owns: (user: StoredUser) => boolean,
  change: (user: StoredUser) => StoredUser,
): Promise<StoredUser | null> {
  return await rewrite(
    storage,
    recordKeys.tenant(storage.tenantId).user(name),
    () => readSignIn(storage, name),
    (signIn) => {
      if (!signIn || !owns(signIn.user)) return { answer: null };
      const changed = change(signIn.user);
      return { next: changed, answer: changed };
    },
    'the sign-in record moved on every attempt to write it',
  );
}

/** An email's record: who claimed it, and when. A record that does not parse is a fault, a 500
 * that names its kind and never its key. */
export async function readEmailClaim(
  storage: TenantStorage,
  email: string,
): Promise<{ claim: StoredSignInEmail; tag: string } | null> {
  const found = await storage.getRecord(recordKeys.tenant(storage.tenantId).signInEmail(email));
  if (!found) return null;
  return { claim: parsed(storedSignInEmailSchema, 'an email', found), tag: found.tag };
}

/** A person's QR code as kept. A record that does not parse is a fault, as an email's. */
export async function readQr(
  storage: TenantStorage,
  employeeId: string,
): Promise<{ qr: StoredSignInQr; tag: string } | null> {
  const found = await storage.getRecord(recordKeys.tenant(storage.tenantId).signInQr(employeeId));
  if (!found) return null;
  return { qr: parsed(storedSignInQrSchema, 'a QR', found), tag: found.tag };
}
