import { randomUUID } from 'node:crypto';
import {
  type AddEmployeeRequest,
  type CopyMoved,
  type Employee,
  employeeSchema,
  type ImportResult,
  isDeleted,
  keptPerson,
  nextCode,
  normaliseEmployeeCode,
  numberIn,
  recordKeys,
  personAddedAs,
  staffConfig,
  type StaffSetup,
  type StaffUnit,
  type StoredUser,
} from '@credo/shared';
import { hashPassword, madePassword } from '../calling/password';
import { newId } from '../ids';
import { ROOT_CODE } from './codes';
import { type Person, STAFF_LIST } from './staff-list';
import { type Asking, change, readWhole } from './whole';

/** The link a person holds to a unit: the id and the name as saved; none for no unit, and undefined
 * for one the setup does not hold. */
export function linkTo(units: readonly StaffUnit[], id: string | null | undefined) {
  if (id === null || id === undefined) return null;
  const unit = units.find((candidate) => candidate.id === id);
  return unit && { id: unit.id, name: unit.name };
}

/** The codes of the people who are not deleted: a deleted person's may be typed for somebody else. */
const livingCodes = (records: readonly Person[]) =>
  records.filter(({ record }) => !isDeleted(record)).map(({ record }) => record.code);

/** What one add came to: the person with the first password where one was made, shown once; or why they
 * were not added. */
type Added = { kind: 'added'; person: Employee; password: string | null };
/** An add whose id is a person the list holds: pressed again after its answer was lost (or at the same
 * moment as another). Nothing was written for it, and no password is answered. `same`: the person holds
 * what the add sent. */
export type Again = { kind: 'again'; doc: Person; same: boolean };
type Refused = Exclude<ImportResult, { kind: 'added' }>;

/**
 * People added in one write of the list, each row as the add by hand: its units and its code judged, a
 * code left out drawn after the highest of the list's, of the rows before it and of every number given;
 * then every person whose code holds is written at once, with the numbers drawn, and the first password
 * of each that has one after it. The codes are judged again over the list as the write finds it: a code
 * typed that another add took first is `taken`, a code drawn is drawn again. A row refused is its own
 * result: `taken` or `invalid`. A stop between the list and a password leaves a person with no password
 * yet, which the add pressed again says, and which the password's own route mends. `rows` holds `null`
 * for a row that is no add. No sign-in is written for a person added without a password (an import, an
 * add by the office): none is a person with no password yet.
 */
export async function addPeople(
  asking: Asking,
  rows: readonly (AddEmployeeRequest | null)[],
  {
    setup,
    now,
    sees,
    withPassword,
  }: { setup: StaffSetup; now: () => number; sees: boolean; withPassword: boolean },
): Promise<{ results: (Added | Refused | Again)[]; put: Person[]; copy: CopyMoved }> {
  const { storage } = asking;
  const { numbering } = staffConfig(setup);
  const { prefix } = numbering;
  const list = await readWhole(storage, STAFF_LIST);
  // A deleted person's code is no one's to refuse, yet the numbering counts past it, so `codes` holds
  // every code for the draw and `held` only what a typed code is refused for.
  const codes = new Set([ROOT_CODE, ...list.records.map(({ record }) => record.code)]);
  const held = new Set([ROOT_CODE, ...livingCodes(list.records)]);
  let last = list.numbering?.[prefix] ?? 0;
  const hashes = new Map<string, string>();
  /** The rows whose code was drawn, not typed, by the person's id. */
  const drawnFor = new Set<string>();

  /** The person of the row's id as the list holds them, answered as the add's own repeat. */
  const repeat = (row: AddEmployeeRequest, doc: Person): Again => ({
    kind: 'again',
    doc,
    same: personAddedAs(row, doc.record, { setup, sees }),
  });

  async function added(row: AddEmployeeRequest | null): Promise<Added | Refused | Again> {
    // The company's own id is the record of the owner's passkeys: a person under it would share them.
    if (row?.id === storage.tenantId) return { kind: 'refused', reason: 'invalid' };
    const again = row?.id && list.records.find(({ record }) => record.id === row.id);
    if (row && again) return repeat(row, again);
    const department = row && linkTo(setup.departments, row.departmentId);
    const position = row && linkTo(setup.positions, row.positionId);
    if (!row || department === undefined || position === undefined) {
      return { kind: 'refused', reason: 'invalid' };
    }
    const id = row.id ?? newId();
    const typed = row.code && normaliseEmployeeCode(row.code);
    if (typed && held.has(typed)) return { kind: 'refused', reason: 'taken' };
    const code = typed || drawn();
    // Read by the schema every reader uses before any write, so no list is stored that does not read.
    // A row the request's schema passed, with a code of that schema's rule or one drawn under a prefix
    // of ten characters and at most ten figures, and units the setup holds, always reads: no row is
    // refused here, and a failure would be the store's own fault, which answers 500.
    const person = employeeSchema.parse({
      id,
      code,
      name: row.name,
      department,
      position,
      permissions: {},
      archived: false,
      signedIn: false,
      ...keptPerson(row, { extra: {} }, { setup, sees }),
    });
    codes.add(code);
    held.add(code);
    if (!typed) drawnFor.add(id);
    const password = withPassword ? madePassword() : null;
    if (password) hashes.set(id, await hashPassword(password));
    return { kind: 'added', person, password };
  }
  const drawn = () => {
    const code = nextCode(numbering, [...codes, `${prefix}${last}`]);
    last = numberIn(code, prefix);
    return code;
  };

  // One after another: the numbering counts past the row before.
  const results: (Added | Refused | Again)[] = [];
  for (const row of rows) results.push(await added(row));
  const people = results.flatMap((one) => (one.kind === 'added' ? [one.person] : []));
  // Written over the list as it is by then: a person whose id it holds (another press wrote them first)
  // is put again by no one, and a code another add took meanwhile refuses the row, or draws the next.
  const {
    put,
    copy,
    answer: standing,
  } = await change(asking, STAFF_LIST, ({ numbering: given, records }) => {
    const present = new Map(records.map((one) => [one.record.id, one]));
    const taken = new Set([ROOT_CODE, ...livingCodes(records)]);
    const every = new Set([ROOT_CODE, ...records.map((one) => one.record.code)]);
    let top = given?.[prefix] ?? 0;
    const written = new Map<string, Employee>();
    const refused = new Set<string>();
    for (const person of people) {
      if (present.has(person.id)) continue;
      let code = person.code;
      if (every.has(code) && drawnFor.has(person.id)) {
        code = nextCode(numbering, [...every, `${prefix}${top}`]);
      }
      if (taken.has(code)) {
        refused.add(person.id);
        continue;
      }
      taken.add(code);
      every.add(code);
      if (drawnFor.has(person.id)) top = Math.max(top, numberIn(code, prefix));
      written.set(person.id, { ...person, code });
    }
    return {
      put: [...written.values()],
      numbering: { ...given, [prefix]: Math.max(top, last) },
      answer: { held: present, written, refused },
    };
  });
  const finished = results.map((one, at): Added | Refused | Again => {
    if (one.kind !== 'added') return one;
    const { id } = one.person;
    const doc = standing.held.get(id);
    if (doc) return repeat(rows[at] as AddEmployeeRequest, doc);
    return standing.refused.has(id)
      ? { kind: 'refused', reason: 'taken' }
      : { ...one, person: standing.written.get(id) as Employee };
  });
  // A first password goes in after the list, as a record of the person's id: the person who holds it
  // is already there. A record already under the id is the first password's and is never overwritten.
  for (const person of put) {
    const hash = hashes.get(person.record.id);
    if (hash) {
      await storage.putRecord(
        recordKeys.tenant(storage.tenantId).user(person.record.id),
        {
          passwordHash: hash,
          root: false,
          employeeId: person.record.id,
          passwordAt: now(),
          generation: randomUUID(),
        } satisfies StoredUser,
        null,
      );
    }
  }
  return { results: finished, put, copy };
}
