import { randomUUID } from 'node:crypto';
import {
  BASE_KEY,
  extraIsValid,
  keptSetupParts,
  refusedFieldKeys,
  savedColourSlots,
  type SaveStaffSetupRequest,
  type StaffSetup,
  type StaffUnit,
  withoutBase,
} from '@credo/shared';
import { conflict, HttpError } from '../errors';
import type { TenantStorage } from './records';
import { readEveryEmployee, readSetup, writeSetup } from './staff-records';

export const setupDoc = (storage: TenantStorage) => readSetup(storage, storage.tenantId);

/** What a call answers of a setup read: the setup as the company has it and its tag, nothing of
 * how the two records were read. */
export const servedSetup = ({ setup, version }: Awaited<ReturnType<typeof readSetup>>) => ({
  setup,
  version,
});

/** A department or a position the save removes is refused while anyone working holds it. A person
 * who left does not count: their record keeps the name as saved. */
async function mustNotStrandPeople(storage: TenantStorage, was: StaffSetup, now: StaffSetup) {
  const gone = (kind: 'departments' | 'positions') =>
    new Set(
      was[kind].filter((unit) => !now[kind].some((kept) => kept.id === unit.id)).map((u) => u.id),
    );
  const departments = gone('departments');
  const positions = gone('positions');
  if (departments.size === 0 && positions.size === 0) return;
  const held = (await readEveryEmployee(storage)).some(
    ({ employee: person }) =>
      !person.archived &&
      ((person.department !== null && departments.has(person.department.id)) ||
        (person.position !== null && positions.has(person.position.id))),
  );
  if (held) throw new HttpError(400, 'Bad request', { details: 'setup: a unit still has people' });
}

/**
 * The steps of a staff setup's save after the caller's own check, one home for the root's route and
 * credo's operator's: the version (a 409 holding the setup now), the own fields' keys, the ids
 * minted, credo's parts kept, no one stranded, one write. Gives the setup stored before and after,
 * and the setup as served.
 */
export async function saveSetup(storage: TenantStorage, body: SaveStaffSetupRequest) {
  const current = await setupDoc(storage);
  if (current.version !== body.version) throw conflict(servedSetup(current));
  /** A key a new own field may not take (the start date's, the birth date's, the address's) is
   * refused; one the stored list holds stays. */
  if (
    refusedFieldKeys(body.setup.customFields ?? [], current.stored.customFields ?? []).length > 0
  ) {
    throw new HttpError(400, 'Bad request', { details: 'setup: a field key' });
  }
  /** An id sent must be one this list already holds: the BFF mints, a caller never chooses. */
  const mint = (units: typeof body.setup.departments, held: StaffUnit[]) => {
    const known = new Set(held.map((unit) => unit.id));
    const given = units.flatMap((unit) => (unit.id ? [unit.id] : []));
    if (new Set(given).size !== given.length || given.some((id) => !known.has(id))) {
      throw new HttpError(400, 'Bad request', {
        details: 'setup: an id is repeated or unknown',
      });
    }
    return units.map((unit) => ({ ...unit, id: unit.id ?? randomUUID() }));
  };
  const setup: StaffSetup = {
    // The server is the authority on a department's colour: a slot sent is ignored.
    departments: savedColourSlots(
      mint(body.setup.departments, current.stored.departments),
      current.stored.departments,
    ),
    // A position holds no colour.
    positions: mint(body.setup.positions, current.stored.positions).map(
      ({ colourSlot: _, ...position }) => position,
    ),
    // A part the request leaves out stays as it was, so a caller that predates it erases
    // nothing; credo's switches stay as stored, whatever the request sends.
    ...keptSetupParts(body.setup, current.stored),
    // The layer's key is the BFF's: one a request carries is dropped.
    extra: withoutBase(body.setup.extra),
  };
  // The layer lives in the same bag when stored, so the two together keep the bag's bound.
  if (!extraIsValid({ ...setup.extra, [BASE_KEY]: setup.base ?? {} })) {
    throw new HttpError(400, 'Bad request', { details: 'setup: extra' });
  }
  await mustNotStrandPeople(storage, current.stored, setup);
  const saved = await writeSetup(storage, storage.tenantId, setup, body.version);
  if (saved === 'moved') throw conflict(servedSetup(await setupDoc(storage)));
  return { before: current.stored, after: setup, served: servedSetup(await setupDoc(storage)) };
}
