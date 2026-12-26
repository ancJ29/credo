import { randomUUID } from 'node:crypto';
import {
  idSchema,
  recordKeys,
  ROOT_NAME,
  servedSetupOf,
  type StaffSwitches,
  type StoredStaffSetup,
  type StoredSignInEmail,
  storedSignInEmailSchema,
  type StoredSignInQr,
  storedSignInQrSchema,
  type StoredUser,
  storedUserSchema,
} from '@credo/shared';
import { parsed, rewrite, type TenantStorage } from './records';
import { readSettings, writePart } from './settings';

/** The staff setup and the sign-in records as the routes and the sign-in read them; the people
 * themselves are `staff-list.ts`'s. A setup that does not parse is a fault, a 500 that names its kind
 * and never its key. */

/** `version` is `''` for a company that has never saved a setup: it reads as an empty one. */
export const NO_SETUP_VERSION = '';

/** The company's credo-set switches with the version they were read at. Every company is made with
 * them, so none, or a part that does not parse, is a fault. */
export async function readStaffSwitches(
  storage: TenantStorage,
): Promise<{ switches: StaffSwitches; version: string }> {
  const held = (await readSettings(storage))?.part('staff-switches');
  if (!held) throw new Error('the staff switches do not parse');
  return { switches: held.record, version: held.v };
}

/** The operator's save of a company's switches over the version read: `moved` where they have changed
 * since. */
export async function writeStaffSwitches(
  storage: TenantStorage,
  switches: StaffSwitches,
  version: string,
) {
  return await writePart(storage, 'staff-switches', switches, version);
}

/** The root's save of the staff setup over the version read (`NO_SETUP_VERSION`: none saved yet):
 * `moved` where the setup has changed since. */
export async function writeSetup(storage: TenantStorage, setup: StoredStaffSetup, version: string) {
  return await writePart(
    storage,
    'staff-setup',
    setup,
    version === NO_SETUP_VERSION ? null : version,
  );
}

/** The staff setup of a company that has never saved one: no department, no position, nothing extra. */
export const emptySetup = (): StoredStaffSetup => ({ departments: [], positions: [], extra: {} });

/**
 * The setup as the company has it, read from its one settings record: `setup` is what every reader
 * shows or checks, the operator's switches and sign-in methods over the root's own; `version` is the
 * root's setup's own (`''` for a company that has never saved one, which reads as an empty setup);
 * `stored` is that setup as kept, which the root's save alone builds on; `versions` are the switches'
 * and the methods', which the staff copy's version holds beside it.
 */
export async function readSetup(storage: TenantStorage) {
  const settings = await readSettings(storage);
  const switches = settings?.part('staff-switches');
  if (!settings || !switches) throw new Error('the staff switches do not parse');
  const methods = settings.part('signin-methods');
  if (!methods) throw new Error('the sign-in methods do not parse');
  const found = settings.part('staff-setup');
  const stored: StoredStaffSetup = found?.record ?? emptySetup();
  return {
    setup: servedSetupOf(stored, switches.record, methods.record),
    version: found ? found.v : NO_SETUP_VERSION,
    stored,
    versions: { switches: switches.v, methods: methods.v },
  };
}

/** A sign-in record as `owner` has it, or none: the record counts only where it names its own key's
 * owner (the root's, a person's by their id), so one of the older form, kept under a code, opens
 * nothing. */
export function signInOf(owner: string, user: StoredUser): StoredUser | null {
  const own = owner === ROOT_NAME ? user.root : !user.root && user.employeeId === owner;
  return own ? user : null;
}

/** What a person who has been given no password yet holds: nothing to sign in with, and no session
 * but a QR code's or an invitation's to end. */
const noSignIn = (owner: string): StoredUser => ({
  passwordHash: null,
  root: false,
  employeeId: owner,
  passwordAt: 0,
  generation: '',
});

/** The root's sign-in record, or none: a store that holds none is not this company's. */
export async function readRootSignIn(storage: TenantStorage) {
  const found = await storage.getRecord(recordKeys.tenant(storage.tenantId).user(ROOT_NAME));
  const read = found ? storedUserSchema.safeParse(found.data) : null;
  const user = read?.success ? signInOf(ROOT_NAME, read.data) : null;
  return found && user ? { user, tag: found.tag as string | null } : null;
}

/**
 * The sign-in record of the person whose id it is, read by the id. A person with no record, or none
 * that is theirs or that parses, is a person with no password yet: an empty record with no tag, which
 * a write creates.
 */
export async function readPersonSignIn(
  storage: TenantStorage,
  id: string,
): Promise<{ user: StoredUser; tag: string | null }> {
  const found = await storage.getRecord(recordKeys.tenant(storage.tenantId).user(id));
  const read = found ? storedUserSchema.safeParse(found.data) : null;
  const user = read?.success ? signInOf(id, read.data) : null;
  return { user: user ?? noSignIn(id), tag: found?.tag ?? null };
}

/** The sign-in record a name stands for: the root's (`ROOT_NAME`) or a person's by their id; any other
 * name, a session's left from the form that kept a code, is no one's. */
export async function readSignIn(storage: TenantStorage, owner: string) {
  if (owner === ROOT_NAME) return await readRootSignIn(storage);
  return idSchema.safeParse(owner).success ? await readPersonSignIn(storage, owner) : null;
}

/** A person's sign-in record written anew over the tag it was read at, read again where it moved,
 * {@link ATTEMPTS} times at most. The record of a person who has none is made by it. */
async function rewritePerson(
  storage: TenantStorage,
  id: string,
  change: (user: StoredUser) => StoredUser,
): Promise<StoredUser> {
  return await rewrite(
    storage,
    recordKeys.tenant(storage.tenantId).user(id),
    () => readPersonSignIn(storage, id),
    ({ user }) => {
      const changed = change(user);
      return { next: changed, answer: changed };
    },
    'the sign-in record moved on every attempt to write it',
  );
}

const newPassword = (passwordHash: string, now: () => number) => (user: StoredUser) => ({
  ...user,
  passwordHash,
  passwordAt: now(),
  generation: randomUUID(),
});

/**
 * Gives a person a new password hash, the one write that ends every session of theirs: a fresh
 * `generation` is minted, which each call compares, and `passwordAt` is now. The hash is made by the
 * caller, once.
 */
export async function setPersonPassword(
  storage: TenantStorage,
  id: string,
  passwordHash: string,
  now: () => number,
): Promise<void> {
  await rewritePerson(storage, id, newPassword(passwordHash, now));
}

/** The same for the root's record: `'not owned'` where it is gone, which is a fault of the store. */
export async function setRootPassword(
  storage: TenantStorage,
  passwordHash: string,
  now: () => number,
): Promise<'set' | 'not owned'> {
  return await rewrite(
    storage,
    recordKeys.tenant(storage.tenantId).user(ROOT_NAME),
    () => readRootSignIn(storage),
    (held) =>
      held
        ? { next: newPassword(passwordHash, now)(held.user), answer: 'set' as const }
        : { answer: 'not owned' as const },
    'the sign-in record moved on every attempt to write it',
  );
}

/**
 * Ends every session of a person and nothing else: a fresh `generation` is minted, the password hash
 * and its time left as they are, so the old password still signs the person in. A person with no
 * record is given one, empty but for its generation.
 */
export async function endSessions(storage: TenantStorage, id: string): Promise<void> {
  await startGeneration(storage, id);
}

/**
 * {@link endSessions}, answering the record as written: a sign-in that ends the person's earlier
 * sessions issues its own on the new generation.
 */
export async function startGeneration(storage: TenantStorage, id: string): Promise<StoredUser> {
  return await rewritePerson(storage, id, (user) => ({ ...user, generation: randomUUID() }));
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

/** An email's record removed over the tag it was read at, so a claim made since is never removed. */
export async function removeEmailClaim(storage: TenantStorage, email: string, tag: string) {
  await storage.removeRecord(recordKeys.tenant(storage.tenantId).signInEmail(email), tag);
}

/** A person's one-time sign-in written over the one they held, over the tag it was read at: a record
 * that moved is read again, {@link ATTEMPTS} times at most, then a fault (a 503). Answers the one that
 * was written over, or null for none. */
export async function replaceQr(storage: TenantStorage, employeeId: string, record: object) {
  return await rewrite(
    storage,
    recordKeys.tenant(storage.tenantId).signInQr(employeeId),
    () => readQr(storage, employeeId),
    (held) => ({ next: record, answer: held?.qr ?? null }),
    'the QR record moved on every attempt to be replaced',
  );
}

/** A person's one-time sign-in spent: its record removed over the tag it was read at, so two phones
 * holding one secret sign in one. `moved` is the other's. */
export async function spendQr(storage: TenantStorage, employeeId: string, tag: string) {
  return (await storage.removeRecord(
    recordKeys.tenant(storage.tenantId).signInQr(employeeId),
    tag,
  )) === 'moved'
    ? 'moved'
    : 'spent';
}
