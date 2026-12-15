import {
  employeeSchema,
  type Employee,
  type FirstSetupPart,
  type FirstSetupPlan,
  type FirstSetupView,
  isDeleted,
  maySetUp,
  nextCode,
  numberIn,
  codesFor,
  savedColourSlots,
  settingsShownOf,
  staffConfig,
  type StoredStaffSetup,
} from '@credo/shared';
import type { Change } from '../audit';
import { forbidden, HttpError } from '../errors';
import { newId } from '../ids';
import { counting, ROOT_CODE } from './codes';
import { readSettings, type Settings, writeParts } from './settings';
import { linkTo } from './staff-adds';
import { readSetup } from './staff-records';
import { readStaff, STAFF_LIST } from './staff-list';
import type { TenantStorage } from './records';
import { type Asking, change } from './whole';

/** The first setup of a new company: where it stands (one part of the settings record, which only the
 * operator's create and a sign-up's approval write), who is asked, and the press that makes the
 * departments and the people in three writes, the state in between the memory of where a press stopped. */

/** What a press made, as it answers. */
type Made = { departments: number; people: number };
type Begun = Extract<FirstSetupPart['made'], { state: 'begun' }>;

/** A part that does not read is no question to anyone: whoever signs in is not shut out by it. */
function partOf(settings: Settings | null) {
  try {
    return settings?.part('first-setup') ?? null;
  } catch {
    return null;
  }
}

/** The part, where the company holds one: any other is not the first setup's to touch (a 403). */
function heldPart(found: Settings | null) {
  const part = partOf(found);
  if (!found || !part) throw forbidden();
  return { settings: found, part };
}

/** What the owner is told of the first setup at her opening, or nothing for who is not asked: the
 * answer of `me` and of a sign-in. She is asked while it is open, not put off, and the company has no
 * department and nobody besides her, and credo shows it its Staff settings; a setup begun is asked
 * until it is done. */
export async function firstSetupOf(
  storage: TenantStorage,
  who: { root: boolean; employeeId?: string | null },
): Promise<FirstSetupView | undefined> {
  if (!who.root || !who.employeeId) return undefined;
  const settings = await readSettings(storage);
  const part = partOf(settings);
  if (!settings || !part) return undefined;
  const { made, quiet } = part.record;
  const put = quiet.includes('ask');
  const view = (ask: boolean) => ({ state: made.state, ask, quiet });
  if (made.state === 'done' || put) return view(false);
  if (made.state === 'begun') return view(true);
  const shown = settingsShownOf(settings.part('settings-shown')?.record).staff;
  const setup = settings.part('staff-setup')?.record ?? { departments: [] };
  const alone =
    shown &&
    maySetUp(
      setup,
      (await readStaff(storage)).map(({ record }) => record),
    );
  return view(alone);
}

/** The owner puts the first question off for good: written over the record as it stands, so a press
 * on another device is not undone. */
export async function putOff(storage: TenantStorage): Promise<void> {
  await writeParts(storage, (settings) => {
    const { part } = heldPart(settings);
    if (part.record.quiet.includes('ask')) return { answer: undefined };
    return {
      parts: { 'first-setup': { ...part.record, quiet: [...part.record.quiet, 'ask'] } },
      answer: undefined,
    };
  });
}

/** What the first write decided: nothing to make, the state it found, or the one it made. */
type Began =
  | { kind: 'refused' }
  | { kind: 'done'; made: Made }
  | { kind: 'begun'; begun: Begun; lines: Change[] }
  | { kind: 'put-off'; lines: Change[] };

/**
 * Write one of the three: the departments, the format and `begun` with each person's id chosen, or the
 * format and the question put off where there is no department and nobody, in one write over the record.
 * Where the state is not `open` at the write, it goes on from what it finds (a press from another device
 * began first); where the company has a department or a second person, nothing is written.
 */
async function begin(
  storage: TenantStorage,
  ownerId: string,
  plan: FirstSetupPlan | undefined,
): Promise<Began> {
  return await writeParts<Began>(storage, async (settings) => {
    const { part, settings: held } = heldPart(settings);
    const { made } = part.record;
    if (made.state === 'done') {
      return {
        answer: { kind: 'done', made: { departments: made.departments, people: made.people } },
      };
    }
    if (made.state === 'begun') return { answer: { kind: 'begun', begun: made, lines: [] } };
    if (!plan) throw new HttpError(400, 'Bad request', { details: 'first-setup: no plan' });
    const stored: StoredStaffSetup = held.part('staff-setup')?.record ?? {
      departments: [],
      positions: [],
      extra: {},
    };
    const people = (await readStaff(storage)).map(({ record }) => record);
    if (!maySetUp(stored, people)) return { answer: { kind: 'refused' } };
    const owner = people.find((one) => one.id === ownerId && !isDeleted(one));
    if (!owner) throw forbidden();
    const asked = plan.departments.reduce((sum, { people: count }) => sum + count, 0);
    const codes = codesFor(plan.numbering, staffConfig(stored).numbering, owner.code, asked);
    if (!codes.fits) {
      throw new HttpError(400, 'Bad request', {
        details: 'first-setup: the digits do not hold them',
      });
    }
    const planned = plan.departments.map((department) => ({ ...department, id: newId() }));
    const departments = savedColourSlots(
      planned.map(({ id, name }) => ({ id, name, permissions: {}, extra: {} })),
      [],
    );
    const after: StoredStaffSetup = { ...stored, departments, numbering: plan.numbering };
    const lines: Change[] = [{ id: 'setup', action: 'staff.setup', before: stored, after }];
    if (departments.length === 0 && asked === 0) {
      return {
        parts: {
          'staff-setup': after,
          'first-setup': {
            ...part.record,
            quiet: [...new Set([...part.record.quiet, 'ask' as const])],
          },
        },
        answer: { kind: 'put-off', lines },
      };
    }
    const begun: Begun = {
      state: 'begun',
      departments: departments.length,
      people: planned.flatMap(({ id: departmentId, people: count }) =>
        Array.from({ length: count }, () => ({ id: newId(), departmentId })),
      ),
      ...(codes.owner === owner.code ? {} : { ownerCode: { from: owner.code, to: codes.owner } }),
    };
    return {
      parts: { 'staff-setup': after, 'first-setup': { ...part.record, made: begun } },
      answer: { kind: 'begun', begun, lines },
    };
  });
}

/**
 * The second write: every planned person whose id is not in the list, and the owner's code where it
 * still is the one she was made with. One write of the list, so the codes are drawn over the list as it
 * is found, after every code held (the deleted too) and every number given, and a person another press
 * wrote first is never written twice. Their department is the one the setup holds now, none where it was
 * removed since; their code follows the format as it is now. A code meant for the owner that another
 * living person holds leaves hers as it is.
 */
async function makePeople(
  asking: Asking,
  ownerId: string,
  begun: Begun,
): Promise<{ created: Employee[]; owner: { before: Employee; after: Employee } | null }> {
  const { storage } = asking;
  const setup = await readSetup(storage);
  const { numbering } = staffConfig(setup.setup);
  const { prefix } = numbering;
  const { answer } = await change(asking, STAFF_LIST, (list) => {
    const present = new Set(list.records.map(({ record }) => record.id));
    const living = list.records.filter(({ record }) => !isDeleted(record));
    const every = new Set([ROOT_CODE, ...list.records.map(({ record }) => record.code)]);
    const found = living.find(({ record }) => record.id === ownerId)?.record;
    const wanted = begun.ownerCode;
    const put: Employee[] = [];
    let numbers = { ...list.numbering };
    let top = numbers[prefix] ?? 0;
    let owner: { before: Employee; after: Employee } | null = null;
    if (
      found &&
      wanted &&
      found.code === wanted.from &&
      !living.some(({ record }) => record.code === wanted.to)
    ) {
      const after = { ...found, code: wanted.to };
      put.push(after);
      owner = { before: found, after };
      every.add(wanted.to);
      top = Math.max(top, numberIn(wanted.to, prefix));
      // The number she leaves is never given again, under the prefix she was made with.
      const was = wanted.from.replace(/\d+$/, '');
      numbers = counting(numbers, { prefix: was, digits: 1 }, wanted.from);
    }
    const created: Employee[] = [];
    for (const planned of begun.people) {
      if (present.has(planned.id)) continue;
      const code = nextCode(numbering, [...every, `${prefix}${top}`]);
      every.add(code);
      top = Math.max(top, numberIn(code, prefix));
      created.push(
        employeeSchema.parse({
          id: planned.id,
          code,
          name: code,
          department: linkTo(setup.stored.departments, planned.departmentId) ?? null,
          position: null,
          permissions: {},
          archived: false,
          extra: {},
        }),
      );
    }
    return {
      put: [...put, ...created],
      numbering: { ...numbers, [prefix]: Math.max(numbers[prefix] ?? 0, top) },
      answer: { created, owner },
    };
  });
  return answer;
}

/** The third write: the setup is done, said as what it made. Where it already is, it is the same. */
async function finish(storage: TenantStorage): Promise<Made> {
  return await writeParts<Made>(storage, (settings) => {
    const { part } = heldPart(settings);
    const { made } = part.record;
    /* v8 ignore next -- unreachable: a press finishes only the setup it began, and nothing opens a begun setup again */
    if (made.state === 'open') throw new Error('the first setup was finished before it began');
    if (made.state === 'done') {
      return { answer: { departments: made.departments, people: made.people } };
    }
    const result = { departments: made.departments, people: made.people.length };
    return {
      parts: { 'first-setup': { ...part.record, made: { state: 'done', ...result } } },
      answer: result,
    };
  });
}

/**
 * The press of the first setup: begin, people, done. Each write finds where the last one stopped, so a
 * press cut anywhere, pressed again or pressed from another device, goes on from there and answers what
 * was made (`made: null` where the company had a department or a second person already, with nothing
 * written). Gives the lines of the log for what this press wrote: the setup, each person made, the
 * owner's code where it changed.
 */
export async function pressFirstSetup(
  asking: Asking,
  ownerId: string,
  plan: FirstSetupPlan | undefined,
): Promise<{ made: Made | null; lines: Change[] }> {
  const { storage } = asking;
  const began = await begin(storage, ownerId, plan);
  if (began.kind === 'refused') return { made: null, lines: [] };
  if (began.kind === 'done') return { made: began.made, lines: [] };
  if (began.kind === 'put-off') return { made: { departments: 0, people: 0 }, lines: began.lines };
  const { created, owner } = await makePeople(asking, ownerId, began.begun);
  const made = await finish(storage);
  const lines: Change[] = [
    ...began.lines,
    ...created.map((one) => ({
      id: one.id,
      action: 'employee.create' as const,
      before: null,
      after: one,
    })),
    ...(owner
      ? [
          {
            id: owner.after.id,
            action: 'employee.code' as const,
            before: owner.before,
            after: owner.after,
          },
        ]
      : []),
  ];
  return { made, lines };
}
