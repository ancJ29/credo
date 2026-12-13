import { randomUUID } from 'node:crypto';
import {
  ATTEMPTS,
  CStorageError,
  DELETED_KEY,
  type Employee,
  employeeSchema,
  isDeleted,
  isMarked,
  normaliseSignInName,
  recordKeys,
  signInMethodsOf,
  withSignInMethods,
  type StaffSetup,
  storedEmployee,
  storedEmployeeSchema,
  storedStaffSetup,
  storedStaffSetupSchema,
  type StaffSwitches,
  staffSwitchesSchema,
  withSwitches,
  type StoredSignInEmail,
  storedSignInEmailSchema,
  type StoredSignInQr,
  storedSignInQrSchema,
  type StoredUser,
  storedUserSchema,
} from '@credo/shared';
import { parse } from '../errors';
import { pagesOf, parsed, type RecordStore, type TenantStorage } from './records';
import { readSignInMethods } from './sign-in-methods';

/** The staff records as the routes and the sign-in read them. A record that does not parse is a
 * fault, a 500 that names its kind and never its key: never a person skipped or defaulted. */

export type ReadEmployee = { employee: Employee; tag: string };

type Found = { data: unknown; tag: string };

/**
 * One stored record read, the mark of the catalogue upon it. A record that carries no mark (written
 * before the rights were split) is read upgraded, and its bytes do not move by a read, so a page
 * that read it earlier would hold its live version with the old layers and its save would be
 * taken: the first read writes it back, upgraded and marked, over the tag read, and answers the
 * record as written, at its new tag. Whether the write landed or the record moved meanwhile, it is
 * read again, {@link ATTEMPTS} times at most, then a fault (a 503); a store that cannot answer
 * fails the read. No activity entry: no person changed anything, as the logo's move writes none.
 * `first` is a read already made (a list's entry, the setup's, `null` for none), taken for the first try.
 */
async function readMarked<T>(
  storage: RecordStore,
  key: string,
  parse: (found: Found) => T,
  toStored: (value: T) => unknown,
  first?: Found | null,
): Promise<{ value: T; tag: string } | null> {
  let found: Found | null = first === undefined ? await storage.getRecord(key) : first;
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    if (!found) return null;
    const value = parse(found);
    if (isMarked(found.data)) return { value, tag: found.tag };
    await storage.putRecord(key, toStored(value), found.tag);
    found = await storage.getRecord(key);
  }
  throw new CStorageError(412, 'a record kept without the mark moved on every attempt to write it');
}

const parseEmployee = (found: Found) => parsed(storedEmployeeSchema, 'an employee', found);

export async function readEmployee(
  storage: RecordStore,
  tenantId: string,
  id: string,
): Promise<ReadEmployee | null> {
  const read = await readMarked(
    storage,
    recordKeys.tenant(tenantId).employee(id),
    parseEmployee,
    storedEmployee,
  );
  return read && { employee: read.value, tag: read.tag };
}

/** A person written over the tag read (`null`: a new one), with the mark of the catalogue the stored
 * record carries: the one place a person is written, so a reader of {@link storedEmployeeSchema} never
 * upgrades a record twice. */
export async function writeEmployee(
  storage: RecordStore,
  tenantId: string,
  person: Employee,
  tag: string | null,
) {
  return await storage.putRecord(
    recordKeys.tenant(tenantId).employee(person.id),
    storedEmployee(person),
    tag,
  );
}

/** One person who is not deleted: a deleted person's record stays, yet is gone to every caller. The
 * raw {@link readEmployee} stays where the deleted must count (a sign-in's name read back, a code
 * or an email held). */
export async function readLiveEmployee(
  storage: RecordStore,
  tenantId: string,
  id: string,
): Promise<ReadEmployee | null> {
  const found = await readEmployee(storage, tenantId, id);
  return found && !isDeleted(found.employee) ? found : null;
}

/** Every person, the deleted too, with the tag each was read at: for the readers that must count
 * a deleted person's code. Never a short list that looks whole: more than c-storage returns, or a
 * record that does not parse, is a 500 that names the kind and not the key. */
export async function readEveryEmployee(storage: TenantStorage) {
  const entries = [];
  for await (const entry of pagesOf(
    storage,
    recordKeys.tenant(storage.tenantId).employeePrefix,
    undefined,
    'employee',
  ))
    entries.push(entry);
  return await Promise.all(
    entries.map(async (entry) => {
      const read = await readMarked(storage, entry.key, parseEmployee, storedEmployee, entry);
      return { employee: read!.value, tag: read!.tag };
    }),
  );
}

/** The working people in each unit, counted by the unit's id: a person who left or is deleted
 * (archived) does not count, as the root's own page counts them. Counts only, never a person. */
export async function peopleInUnits(storage: TenantStorage) {
  const departments: Record<string, number> = {};
  const positions: Record<string, number> = {};
  for (const { employee } of await readEveryEmployee(storage)) {
    if (employee.archived) continue;
    if (employee.department) {
      departments[employee.department.id] = (departments[employee.department.id] ?? 0) + 1;
    }
    if (employee.position) {
      positions[employee.position.id] = (positions[employee.position.id] ?? 0) + 1;
    }
  }
  return { departments, positions };
}

/** Every person who is not deleted, those who left too, with the tag each was read at. */
export async function readLiveEmployees(storage: TenantStorage) {
  return (await readEveryEmployee(storage)).filter(({ employee }) => !isDeleted(employee));
}

/** A person deleted: the one write over the version read sets the flag off and `extra.isDeleted`.
 * The record parses by the schema every reader uses before it is written, so a record the list
 * could not read is refused, nothing written. `'moved'` is a record changed since the version. */
export async function deleteEmployee(
  storage: RecordStore,
  tenantId: string,
  person: Employee,
  version: string,
): Promise<{ deleted: Employee } | 'moved'> {
  const deleted: Employee = parse(employeeSchema, {
    ...person,
    archived: true,
    extra: { ...person.extra, [DELETED_KEY]: true },
  });
  return (await writeEmployee(storage, tenantId, deleted, version)) === 'moved'
    ? 'moved'
    : { deleted };
}

/** `version` is `''` for a company that has never saved a setup: it reads as an empty one. */
export const NO_SETUP_VERSION = '';

/** The company's credo-set switches as kept, with the tag they were read at; none for a company
 * whose operator has never saved them. A record that does not parse is a fault. */
export async function readStaffSwitches(
  storage: RecordStore,
  tenantId: string,
): Promise<{ switches: StaffSwitches; tag: string } | null> {
  const found = await storage.getRecord(recordKeys.tenant(tenantId).staffSwitches);
  if (!found) return null;
  const parsed = staffSwitchesSchema.safeParse(found.data);
  if (!parsed.success) throw new Error('the staff switches do not parse');
  return { switches: parsed.data, tag: found.tag };
}

/** The operator's save of a company's switches over the tag read (`null`: none saved yet). */
export async function writeStaffSwitches(
  storage: RecordStore,
  tenantId: string,
  switches: StaffSwitches,
  tag: string | null,
) {
  return await storage.putRecord(recordKeys.tenant(tenantId).staffSwitches, switches, tag);
}

/** The root's save of the staff setup over the version read (`NO_SETUP_VERSION`: none saved yet):
 * `saved`, or `moved` where the setup has changed since. */
export async function writeSetup(
  storage: RecordStore,
  tenantId: string,
  setup: StaffSetup,
  version: string,
) {
  return await storage.putRecord(
    recordKeys.tenant(tenantId).staffSetup,
    storedStaffSetup(setup),
    version === NO_SETUP_VERSION ? null : version,
  );
}

/**
 * The setup as the company has it, read from its records: `setup` is what every reader shows
 * or checks, with credo's switches over its own once the operator has saved them, and the
 * operator's sign-in methods over its email, QR and passkey once their record exists; `version` is
 * the setup's tag (`''` for a company that has never saved one, which reads as an empty setup);
 * `switchesVersion` is the switches' tag, `null` before the first save; `methods` are the four
 * sign-in methods (the record, else the stored setup's, code on) and `methodsVersion` their tag,
 * `null` before the first save; and `stored` is the setup as kept, which the root's save alone
 * builds on.
 */
export async function readSetup(storage: RecordStore, tenantId: string) {
  const [found, switches, record] = await Promise.all([
    storage.getRecord(recordKeys.tenant(tenantId).staffSetup),
    readStaffSwitches(storage, tenantId),
    readSignInMethods(storage, tenantId),
  ]);
  const read = await readMarked(
    storage,
    recordKeys.tenant(tenantId).staffSetup,
    (held) => parsed(storedStaffSetupSchema, 'the staff setup', held),
    storedStaffSetup,
    found,
  );
  const stored: StaffSetup = read?.value ?? { departments: [], positions: [], extra: {} };
  const switched = switches ? withSwitches(stored, switches.switches) : stored;
  const methods = signInMethodsOf(record?.methods ?? null, stored);
  return {
    setup: record ? withSignInMethods(switched, record.methods) : switched,
    version: read ? read.tag : NO_SETUP_VERSION,
    switchesVersion: switches?.tag ?? null,
    methods,
    methodsVersion: record?.tag ?? null,
    stored,
  };
}

/** A sign-in record that does not parse is no sign-in. */
export async function readSignIn(storage: RecordStore, tenantId: string, name: string) {
  const found = await storage.getRecord(recordKeys.tenant(tenantId).user(name));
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
  storage: RecordStore,
  tenantId: string,
  name: string,
  owns: (user: StoredUser) => boolean,
  passwordHash: string,
  now: () => number,
): Promise<'set' | 'not owned'> {
  const written = await rewriteSignIn(storage, tenantId, name, owns, (user) => ({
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
  storage: RecordStore,
  tenantId: string,
  name: string,
  owns: (user: StoredUser) => boolean,
): Promise<'set' | 'not owned'> {
  return (await startGeneration(storage, tenantId, name, owns)) ? 'set' : 'not owned';
}

/**
 * {@link endSessions}, answering the record as written (null where it is not the caller's): a sign-in
 * that ends the person's earlier sessions issues its own on the new generation.
 */
export async function startGeneration(
  storage: RecordStore,
  tenantId: string,
  name: string,
  owns: (user: StoredUser) => boolean,
): Promise<StoredUser | null> {
  return await rewriteSignIn(storage, tenantId, name, owns, (user) => ({
    ...user,
    generation: randomUUID(),
  }));
}

async function rewriteSignIn(
  storage: RecordStore,
  tenantId: string,
  name: string,
  owns: (user: StoredUser) => boolean,
  change: (user: StoredUser) => StoredUser,
): Promise<StoredUser | null> {
  const key = recordKeys.tenant(tenantId).user(name);
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const signIn = await readSignIn(storage, tenantId, name);
    if (!signIn || !owns(signIn.user)) return null;
    const changed = change(signIn.user);
    if ((await storage.putRecord(key, changed, signIn.tag)) === 'saved') return changed;
  }
  throw new CStorageError(412, 'the sign-in record moved on every attempt to write it');
}

/** An email's record: who claimed it, and when. A record that does not parse is a fault, a 500
 * that names its kind and never its key. */
export async function readEmailClaim(
  storage: RecordStore,
  tenantId: string,
  email: string,
): Promise<{ claim: StoredSignInEmail; tag: string } | null> {
  const found = await storage.getRecord(recordKeys.tenant(tenantId).signInEmail(email));
  if (!found) return null;
  const parsed = storedSignInEmailSchema.safeParse(found.data);
  if (!parsed.success) throw new Error('an email record does not parse');
  return { claim: parsed.data, tag: found.tag };
}

/** A person's QR code as kept. A record that does not parse is a fault, as an email's. */
export async function readQr(
  storage: RecordStore,
  tenantId: string,
  employeeId: string,
): Promise<{ qr: StoredSignInQr; tag: string } | null> {
  const found = await storage.getRecord(recordKeys.tenant(tenantId).signInQr(employeeId));
  if (!found) return null;
  const parsed = storedSignInQrSchema.safeParse(found.data);
  if (!parsed.success) throw new Error('a QR record does not parse');
  return { qr: parsed.data, tag: found.tag };
}

/** Whether a person holds the code a sign-in record is keyed under. */
export const namesPerson = (name: string, person: Employee) =>
  normaliseSignInName(person.code) === name;

/** A sign-in record is live only while its person names it back: by id, and by the code it is
 * keyed under. */
export async function namesBack(
  storage: RecordStore,
  tenantId: string,
  name: string,
  user: StoredUser,
) {
  const person = user.employeeId ? await readEmployee(storage, tenantId, user.employeeId) : null;
  return person !== null && namesPerson(name, person.employee);
}
