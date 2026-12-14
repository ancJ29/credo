import { randomUUID } from 'node:crypto';
import {
  type AddEmployeeRequest,
  ATTEMPTS,
  type CopyMoved,
  type Employee,
  employeeSchema,
  type ImportResult,
  keptPerson,
  nextCode,
  normaliseEmployeeCode,
  normaliseSignInName,
  personAddedAs,
  staffConfig,
  type StaffSetup,
  type StaffUnit,
} from '@credo/shared';
import { hashPassword, madePassword } from '../calling/password';
import { newId } from '../ids';
import { claimSignIn } from './sign-ins';
import { readSignIn } from './staff-records';
import { type Person, readStaff, STAFF_LIST } from './staff-list';
import { type Asking, change, readWhole } from './whole';

/** The link a person holds to a unit: the id and the name as saved; none for no unit, and undefined
 * for one the setup does not hold. */
export function linkTo(units: readonly StaffUnit[], id: string | null | undefined) {
  if (id === null || id === undefined) return null;
  const unit = units.find((candidate) => candidate.id === id);
  return unit && { id: unit.id, name: unit.name };
}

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
 * code left out drawn after the highest of the list's, of the rows before it and of every number given,
 * its sign-in name claimed, then every person whose name was claimed written at once, with the numbers
 * drawn. A row refused is its own result: `taken`, `invalid`, or `busy` where its name may be a running
 * add's. A stop before the write leaves sign-ins that name nobody, which are no sign-in and are taken
 * over by a later add of the same code. `rows` holds `null` for a row that is no add.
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
  const codes = new Set(list.records.map(({ record }) => record.code));
  let last = list.numbering?.[prefix] ?? 0;

  /** The person of the row's id as the list holds them, answered as the add's own repeat. */
  const repeat = (row: AddEmployeeRequest, doc: Person): Again => ({
    kind: 'again',
    doc,
    same: personAddedAs(row, doc.record, { setup, sees }),
  });

  async function added(row: AddEmployeeRequest | null): Promise<Added | Refused | Again> {
    const held = row?.id && list.records.find(({ record }) => record.id === row.id);
    if (row && held) return repeat(row, held);
    const department = row && linkTo(setup.departments, row.departmentId);
    const position = row && linkTo(setup.positions, row.positionId);
    if (!row || department === undefined || position === undefined) {
      return { kind: 'refused', reason: 'invalid' };
    }
    const id = row.id ?? newId();
    const password = withPassword ? madePassword() : null;
    const passwordHash = password ? await hashPassword(password) : null;
    const typed = row.code && normaliseEmployeeCode(row.code);
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const code = typed ?? drawn();
      if (codes.has(code)) return { kind: 'refused', reason: 'taken' };
      // Read by the schema every reader uses before any write, so no list is stored that does not read.
      const person = employeeSchema.safeParse({
        id,
        code,
        name: row.name,
        department,
        position,
        permissions: {},
        archived: false,
        ...keptPerson(row, { extra: {} }, { setup, sees }),
      });
      if (!person.success) return { kind: 'refused', reason: 'invalid' };
      const claim = await claimSignIn(
        storage,
        normaliseSignInName(code),
        { passwordHash, root: false, employeeId: id, passwordAt: now(), generation: randomUUID() },
        now,
      );
      if (typeof claim === 'object') {
        codes.add(code);
        return { kind: 'added', person: person.data, password };
      }
      // A name that stands for this very id is this add's own earlier press, shared and never
      // overwritten; its password is not this press's to show, whoever made it.
      if ((await readSignIn(storage, normaliseSignInName(code)))?.user.employeeId === id) {
        codes.add(code);
        return { kind: 'added', person: person.data, password: null };
      }
      if (typed) return { kind: 'refused', reason: claim };
      // A code drawn met another add's claim: the next number may be free. One taken is a person's the
      // list read lacks, added since, so the list is read again.
      if (claim === 'taken')
        for (const { record } of await readStaff(storage)) codes.add(record.code);
    }
    return { kind: 'refused', reason: 'busy' };
  }
  const drawn = () => {
    const code = nextCode(numbering, [...codes, `${prefix}${last}`]);
    last = Number(code.slice(prefix.length));
    return code;
  };

  // One after another: the numbering counts past the row before.
  const results: (Added | Refused | Again)[] = [];
  for (const row of rows) results.push(await added(row));
  const people = results.flatMap((one) => (one.kind === 'added' ? [one.person] : []));
  // A person whose id the list holds by now (another press wrote them first) is put again by no one.
  const {
    put,
    copy,
    answer: standing,
  } = await change(asking, STAFF_LIST, ({ numbering: given, records }) => {
    const held = new Map(records.map((one) => [one.record.id, one]));
    return {
      put: people.filter(({ id }) => !held.has(id)),
      numbering: { ...given, [prefix]: Math.max(given?.[prefix] ?? 0, last) },
      answer: held,
    };
  });
  return {
    results: results.map((one, at) => {
      const doc = one.kind === 'added' && standing.get(one.person.id);
      return doc ? repeat(rows[at] as AddEmployeeRequest, doc) : one;
    }),
    put,
    copy,
  };
}
