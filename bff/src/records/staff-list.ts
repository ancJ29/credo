import {
  type CopyMoved,
  DELETED_KEY,
  type Employee,
  type EmployeeDoc,
  employeeSchema,
  isDeleted,
  type Numbering,
  PERSON_KIND,
  recordKeys,
  ROOT_NAME,
  storedOf,
  storedStaffSchema,
  type StoredUser,
  storedUserSchema,
  withCodeName,
} from '@credo/shared';
import { conflict, HttpError, parse } from '../errors';
import { counting, mustHoldCode } from './codes';
import { pagesOf, type TenantStorage } from './records';
import { readPersonSignIn, readRootSignIn, signInOf } from './staff-records';
import { type Asking, change, readWhole, saveOver, type WholeList } from './whole';

/** A person as the list reads one: the same shape the app sends, its limits not checked again, so that
 * one saved with a value over today's limit is still saved again. */
const storedEmployeeSchema = storedOf(employeeSchema);

/** The company's staff, kept whole (`whole.ts`): every person, those who left and the deleted too. A
 * list that does not parse is a fault, never a person skipped. Nothing that signs in is in it. */
export const STAFF_LIST: WholeList<Employee> = {
  name: 'staff',
  kind: PERSON_KIND,
  key: (tenantId) => recordKeys.tenant(tenantId).employees,
  schema: storedStaffSchema,
};
type Staff = Awaited<ReturnType<typeof readWhole<Employee>>>;
/** A person as the list keeps them, with their version. */
export type Person = Staff['records'][number];

/** Every person, the deleted too: for the readers that must count a deleted person's code. */
export async function readStaff(storage: TenantStorage) {
  return (await readWhole(storage, STAFF_LIST)).records;
}

/** One person, the deleted too: for a sign-in's name read back, and a code or an email held. */
export async function readEmployee(storage: TenantStorage, id: string): Promise<Employee | null> {
  return (await readStaff(storage)).find(({ record }) => record.id === id)?.record ?? null;
}

/** The list without the deleted: a deleted person's record stays, yet is gone to every caller. */
const live = (staff: Staff): Staff => ({
  ...staff,
  records: staff.records.filter(({ record }) => !isDeleted(record)),
});

/** One person who is not deleted, with their version; none, a 404. */
export async function mustFindPerson(storage: TenantStorage, id: string): Promise<Person> {
  const found = live(await readWhole(storage, STAFF_LIST)).records.find(
    ({ record }) => record.id === id,
  );
  if (!found) throw new HttpError(404, 'Not found');
  return found;
}

/** The working people in each unit, counted by the unit's id: a person who left or is deleted
 * (archived) does not count, as the root's own page counts them. Counts only, never a person. */
export async function peopleInUnits(storage: TenantStorage) {
  const departments: Record<string, number> = {};
  const positions: Record<string, number> = {};
  for (const { record: person } of await readStaff(storage)) {
    if (person.archived) continue;
    if (person.department) {
      departments[person.department.id] = (departments[person.department.id] ?? 0) + 1;
    }
    if (person.position) {
      positions[person.position.id] = (positions[person.position.id] ?? 0) + 1;
    }
  }
  return { departments, positions };
}

/** A person as an answer says them: `owner: true` only where it is true, so every other person's
 * answer keeps its bytes. */
export function asOwner(person: Employee, ownerId: string | null): Employee {
  return person.id === ownerId ? { ...person, owner: true } : person;
}

/** A person as the app is sent them, whoever asks: whole, with their version, whether they are the
 * owner, and how they sign in, ready once a password is held. The owner signs in by the root's record;
 * any other by the record of their id. */
function asSent(
  { v, record }: Person,
  root: StoredUser | undefined,
  own: StoredUser | undefined,
): EmployeeDoc {
  const ownerId = root?.employeeId ?? null;
  const held = ownerId === record.id ? root : own;
  return {
    employee: asOwner(record, ownerId),
    version: v,
    signIn: { name: record.code, ready: held?.employeeId === record.id && !!held.passwordHash },
  };
}

/** One person as the app is sent them, their sign-in read. */
export async function docOf(storage: TenantStorage, person: Person): Promise<EmployeeDoc> {
  const [root, own] = await Promise.all([
    readRootSignIn(storage),
    readPersonSignIn(storage, person.record.id),
  ]);
  return asSent(person, root?.user, own.user);
}

/** Every person who is not deleted, those who left too, as the app is sent them. The sign-ins are
 * listed once, not read one person at a time; one that does not parse or is not its key's owner's is no
 * sign-in, as `readPersonSignIn` reads it. */
export async function staffPeople(storage: TenantStorage, version: string): Promise<EmployeeDoc[]> {
  const { userPrefix } = recordKeys.tenant(storage.tenantId);
  const people = live(await readWhole(storage, STAFF_LIST, version)).records;
  const signIns = new Map<string, StoredUser>();
  for await (const stored of pagesOf(storage, userPrefix, undefined, 'sign-in')) {
    const user = storedUserSchema.safeParse(stored.data);
    const owner = stored.key.slice(userPrefix.length);
    const own = user.success ? signInOf(owner, user.data) : null;
    if (own) signIns.set(owner, own);
  }
  const root = signIns.get(ROOT_NAME);
  return people.map((person) => asSent(person, root, signIns.get(person.record.id)));
}

/** What a change to a person came to: them before it and as they are now (the same where nothing was
 * to be written), and how the write moved the list. */
export type ChangedPerson = { was: Employee; now: Person; copy: CopyMoved };

/**
 * One person changed over the version their page read, by `saveOver`'s rules: `next` makes them anew
 * from the one the list holds, and another person's save is no conflict. One saved since is a 409 that
 * carries them as the app is sent them; one deleted is a 404 that says so. `freed` is the numbering a
 * change of the code counts the old code under, in the same write. A code another person holds (the
 * locked too, never a deleted one), or `ROOT`, is a 409 marked `CODE_TAKEN` with no person in it.
 */
export async function changePerson(
  asking: Asking,
  id: string,
  version: string,
  next: (found: Employee) => Employee,
  freed?: Numbering,
): Promise<ChangedPerson> {
  try {
    const { answer, put, copy } = await change(asking, STAFF_LIST, (staff) => {
      // Read by the schema every reader uses before it is written: a person the list could not be read
      // with is refused (400), and the company's list stays whole.
      const step = saveOver(live(staff), id, version, (found) =>
        parse(storedEmployeeSchema, withCodeName(found, next(found))),
      );
      if (!step.put) return step;
      const was = step.answer.record;
      const [now] = step.put;
      // Judged over the people who are not deleted (the locked too), once the version has held: a deleted
      // person's code may be given to somebody else.
      mustHoldCode(
        live(staff).records.map(({ record }) => record),
        was,
        now.code,
        { reserved: true },
      );
      if (!freed || now.code === was.code) return step;
      return { ...step, numbering: counting(staff.numbering, freed, was.code) };
    });
    return { was: answer.record, now: put[0] ?? answer, copy };
  } catch (error) {
    if (error instanceof HttpError && error.status === 409 && 'current' in error.extra) {
      throw conflict(await docOf(asking.storage, error.extra.current as Person));
    }
    throw error;
  }
}

/** A person deleted: one write sets the flag off and `extra.isDeleted`, and their record, their code
 * and their email stay. */
export const deletePerson = (asking: Asking, id: string, version: string) =>
  changePerson(asking, id, version, (found) => ({
    ...found,
    archived: true,
    extra: { ...found.extra, [DELETED_KEY]: true },
  }));
