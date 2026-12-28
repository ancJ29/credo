import {
  employeeRoutes,
  copyRoute,
  type StaffCopy,
  staffCopySchema,
  normaliseEmployeeCode,
  ROUTES,
  staffConfig,
  PERMISSIONS,
  staffSetupDocSchema,
  type StaffFields,
  type StaffUnit,
  type StaffSetup,
  addEmployeeReplySchema,
  baseSetup,
} from '@credo/shared';
import type { DemoPerson, DemoUnit } from '@credo/shared/demo-kinds';
import { holdsOwn, ownLine } from './seed-own';
import { type SeedCtx, Stop } from './seed-prompt';

/** Whether two layers say the same, a right left out being the same as off. */
const sameLayer = (
  a: Record<string, boolean | undefined>,
  b: Record<string, boolean | undefined>,
) => PERMISSIONS.every((right) => (a[right] ?? false) === (b[right] ?? false));

const unitLink = (units: readonly StaffUnit[], name: string | undefined) =>
  units.find((unit) => unit.name.trim() === name?.trim())?.id;

/** What the demo's people carry that a company may not hold, named once each when a person is sent without it. */
type Left = 'fields' | 'personal' | 'permissions';
const LEFT_OUT: Record<Left, string> = {
  fields: "left out: the kind's own fields of people (the company does not have them)",
  personal: "left out: personal items the company's switches turn off",
  permissions: "left out: the kind's per-person permissions",
};

/** The rights that came after a company's starting layer was first written (2026-12-13): a layer made before them does not
 * name them, so it may lack them and still be the starting layer. */
const LATER_RIGHTS: readonly string[] = [
  'prices.canView',
  'payments.canEdit',
  'deliveries.canArrange',
];

/** Whether a layer ticks every right of `PERMISSIONS`, as a company made before 2026-12-23 started: the rights of
 * `LATER_RIGHTS` may be missing (an older company), and no other. */
const ticksEverything = (base: Record<string, boolean | undefined>) =>
  PERMISSIONS.every(
    (right) => base[right] === true || (LATER_RIGHTS.includes(right) && base[right] === undefined),
  );

/** Whether a company's common rights (Quyền chung) are still a starting layer: an earlier one (every right; from
 * 2026-12-23, every right but recording payments) or the one a company is made with now (`baseSetup`); the settings
 * page stores a layer as its ticked rights alone. */
const isStartingLayer = (base: Record<string, boolean | undefined>) => {
  const now = baseSetup().base!;
  return (
    ticksEverything(base) ||
    sameLayer(base, now) ||
    sameLayer(base, { ...now, 'staff.canSeePersonal': true })
  );
};

/**
 * The staff area of `pnpm seed`: adds the kind's departments, positions and people to the company
 * the run is signed in to, and only what the company does not hold: the company's common rights (Quyền chung), set to
 * the kind's where they are still a starting layer (a person given no department would hold nearly every right), left as they are
 * where somebody changed them (said in one line); a department or position
 * missing by name, a person missing by code (a code the app says is taken, by a person who left, counts as held), and only where
 * the company's people are the kind's own: a company holding a person the kind does not name, its owner apart, keeps its own,
 * and none of the kind's are added (one line says so). Where the kind names the owner's department and the owner stands in
 * none, the owner is put in it. With `refresh` a department held under the kind's name is given the kind's rights, its people
 * never changed. With `samePassword` each person this run adds gets that password (the root's own, typed). A person is sent
 * with the fields the company has; what is left out is said in one line a kind. Nothing is changed
 * or removed and a second run adds nothing. With `check` it reads and says what it would add
 * (`would add ...`) and makes no call that writes; a code the app holds for a person who left it
 * cannot tell, so a run may add one fewer than the check said.
 */
export async function seedStaff({
  call,
  read,
  auth,
  out,
  check,
  tally,
  kind,
  samePassword,
  refresh,
}: SeedCtx): Promise<void> {
  // The setup: units missing by name are added; every stored one is sent back as read.
  const stored = read(
    staffSetupDocSchema,
    await call('GET', ROUTES.staffSetup, auth),
    'the staff setup',
  );
  let setup = stored.setup;
  const keep = (unit: StaffUnit) => ({
    id: unit.id,
    name: unit.name,
    permissions: unit.permissions,
    extra: unit.extra,
  });
  const fresh = (part: 'departments' | 'positions') =>
    kind.staff[part].filter((unit) => unitLink(setup[part], unit.name) === undefined);
  const [newDepartments, newPositions] = [fresh('departments'), fresh('positions')];
  const emptied = setup.base !== undefined && isStartingLayer(setup.base);
  if (setup.base !== undefined && !emptied && !sameLayer(setup.base, kind.staff.base)) {
    out('setup: the common rights (Quyền chung) were changed by the company; left as they are');
  }
  const setupAdds = newDepartments.length + newPositions.length + (emptied ? 1 : 0);
  // with `refresh`, a department the company holds under the kind's name is given the kind's rights
  const rights = new Map(
    (refresh ? kind.staff.departments : []).flatMap((wanted) => {
      const held = setup.departments.find((one) => one.name.trim() === wanted.name);
      return held && !sameLayer(held.permissions, wanted.permissions)
        ? [[held.id, wanted] as const]
        : [];
    }),
  );
  if (setupAdds + rights.size === 0) {
    out('setup: nothing to add');
  } else if (check) {
    if (emptied) out('would set the common rights (Quyền chung) to the kind’s');
    for (const unit of newDepartments) out(`would add the department ${unit.name}`);
    for (const unit of newPositions) out(`would add the position ${unit.name}`);
    for (const { name } of rights.values()) out(`would change the department ${name}: rights`);
  } else {
    const unit = ({ name, permissions, extra }: DemoUnit) => ({ name, permissions, extra });
    const saved = read(
      staffSetupDocSchema,
      await call('PUT', ROUTES.staffSetup, auth, {
        setup: {
          ...setup,
          ...(emptied ? { base: kind.staff.base } : {}),
          departments: [
            ...setup.departments.map((held) => ({
              ...keep(held),
              ...(rights.has(held.id) ? { permissions: rights.get(held.id)!.permissions } : {}),
            })),
            ...newDepartments.map(unit),
          ],
          positions: [...setup.positions.map(keep), ...newPositions.map(unit)],
        },
        version: stored.version,
      }),
      'the saved staff setup',
    );
    setup = saved.setup;
    if (emptied)
      out(
        'setup: the common rights (Quyền chung) set to the kind’s (they were as a new company starts)',
      );
    for (const unit of newDepartments) out(`setup: added the department ${unit.name}`);
    for (const unit of newPositions) out(`setup: added the position ${unit.name}`);
    for (const { name } of rights.values()) out(`changed the department ${name}: rights`);
  }

  // The people: a person is held when the code is; a company with a person the kind does not name keeps its own.
  const copy = read(staffCopySchema, await call('GET', copyRoute('staff'), auth), 'the staff copy');
  // Asked with no version, the copy is always answered whole.
  const people = (copy as Extract<StaffCopy, { changed: true }>).data.people;
  const listed = people.map(({ employee }) => employee);
  const placed = await placeOwner({ call, auth, out, check, kind }, people, setup);
  const codes = new Set(listed.map((person) => normaliseEmployeeCode(person.code)));
  const left = new Set<Left>();
  let added = 0;
  let held = 0;
  if (!check) tally.staff = 0;
  // a company with a person the kind does not name keeps its own people: none of the kind's are added. The owner, as the app
  // says who that is, is no such person: every company made with one holds them before anybody is added.
  const own = holdsOwn(
    listed.filter((person) => !person.owner).map((person) => person.code),
    kind.staff.people.map((person) => person.code),
  );
  if (own) out(ownLine('people'));
  for (const person of own ? [] : kind.staff.people) {
    if (codes.has(normaliseEmployeeCode(person.code))) {
      held += 1;
      continue;
    }
    if (check) {
      added += 1;
      out(`would add ${person.code} ${person.name}`);
      continue;
    }
    let reply;
    try {
      reply = read(
        addEmployeeReplySchema,
        await call('POST', ROUTES.employees, auth, addRequest(person, setup, left)),
        `the add of ${person.code}`,
      );
    } catch (error) {
      // A code a person who left still holds is taken for good: it is there, as far as this run goes.
      if (!(error instanceof Stop && error.http === 409)) throw error;
      out(`${person.code} is already there (its code is taken); left as it is`);
      held += 1;
      continue;
    }
    added += 1;
    tally.staff = added;
    out(`added ${person.code} ${person.name}`);
    if (samePassword !== undefined) {
      try {
        await call('PUT', employeeRoutes.password(reply.employee.employee.id), auth, {
          password: samePassword,
        });
      } catch (error) {
        throw new Stop(
          `${person.code} ${person.name} was added but did not get the password (${(error as Stop).message}); set one from their page`,
          (error as Stop).status,
        );
      }
    }
    if (person.archived) {
      try {
        await call('POST', employeeRoutes.archive(reply.employee.employee.id), auth, {
          version: reply.employee.version,
        });
      } catch (error) {
        throw new Stop(
          `${person.code} ${person.name} was added but not locked (${(error as Stop).message}); lock it from its page`,
          1,
        );
      }
      out(`locked ${person.code}`);
    }
  }
  for (const what of left) out(LEFT_OUT[what]);
  if (own) return;
  if (samePassword !== undefined && added > 0) {
    out(
      check
        ? `would give each of the ${added} added the password typed for the root`
        : `password: each of the ${added} added signs in by their code with the password typed for the root`,
    );
  }
  out(
    added === 0 && setupAdds === 0 && !placed
      ? `nothing to add: all ${held} people are there`
      : `people: ${added} ${check ? 'would be added' : 'added'}, ${held} already there`,
  );
}

/** Puts the owner in the department the kind names for them, where they stand in none; an owner who stands in one stays. With
 * `check` it says so alone. Whether it did, or would. */
async function placeOwner(
  { call, auth, out, check, kind }: Pick<SeedCtx, 'call' | 'auth' | 'out' | 'check' | 'kind'>,
  people: Extract<StaffCopy, { changed: true }>['data']['people'],
  setup: StaffSetup,
): Promise<boolean> {
  const name = kind.staff.owner;
  const found = people.find(({ employee }) => employee.owner);
  if (name === undefined || !found || found.employee.department) return false;
  const { employee, version } = found;
  const said = `${employee.code} ${employee.name} (the owner) in the department ${name}`;
  if (check) {
    out(`would put ${said}`);
    return true;
  }
  await call('PUT', employeeRoutes.one(employee.id), auth, {
    version,
    name: employee.name,
    extra: employee.extra,
    departmentId: unitLink(setup.departments, name),
  });
  out(`put ${said}`);
  return true;
}

/** The personal items and the person's own words a company holds, by what its setup switches on. */
function addRequest(person: DemoPerson, setup: StaffSetup, left: Set<Left>) {
  const { fields, customFields } = staffConfig(setup);
  const kept = new Set<string>(['phone', 'note', ...customFields.map((field) => field.key)]);
  if (fields.personalPhone) kept.add('personalPhone');
  const extra = Object.fromEntries(Object.entries(person.extra).filter(([key]) => kept.has(key)));
  const personal = Object.fromEntries(
    Object.entries(person.personal ?? {}).filter(([key]) => fields[key as keyof StaffFields]),
  );
  const shortName = fields.shortName ? person.shortName : undefined;
  if (Object.keys(extra).length < Object.keys(person.extra).length) left.add('fields');
  if (
    Object.keys(personal).length < Object.keys(person.personal ?? {}).length ||
    (person.shortName !== undefined && shortName === undefined)
  ) {
    left.add('personal');
  }
  if (Object.keys(person.permissions).length > 0) left.add('permissions');
  return {
    name: person.name,
    code: person.code,
    extra,
    ...(shortName === undefined ? {} : { shortName }),
    ...(Object.keys(personal).length === 0 ? {} : { personal }),
    departmentId: unitLink(setup.departments, person.department ?? undefined) ?? null,
    positionId: unitLink(setup.positions, person.position ?? undefined) ?? null,
  };
}
