import {
  type Employee,
  type StaffSetup,
  type UnitLink,
  normalisePhone,
  type StaffUnit,
} from '@credo/shared';

/** A unit's name as the setup holds it now, so a rename follows the person; a unit since removed
 * reads as none (the saved name stays in the record, and the filters and groups read it the same). */
export const unitName = (link: UnitLink | null, units: readonly StaffUnit[]) =>
  link === null ? null : (units.find((unit) => unit.id === link.id)?.name ?? null);

/** A person's department as the setup holds it now: its name and its colour slot, or none where the person has none or it was since removed. */
export const departmentOf = (
  link: UnitLink | null,
  departments: StaffSetup['departments'],
): { name: string; slot: number } | null => {
  if (link === null) return null;
  const unit = departments.find(({ id }) => id === link.id);
  return unit ? { name: unit.name, slot: unit.colourSlot } : null;
};

/** Whether the company holds a department or a position to speak of: one that holds neither draws no unit anywhere, no "no department", no column, box or filter. */
export const holdsUnits = (setup: Pick<StaffSetup, 'departments' | 'positions'>) =>
  setup.departments.length > 0 || setup.positions.length > 0;

/** A person's unit as `UnitWords` takes it, the one place the list, the page, the quick view and the import read it: the department's name and colour and the position's name as the setup holds them now, the words for none left out where the company holds no department. */
export const unitOf = (
  person: Pick<Employee, 'department' | 'position'>,
  setup: Pick<StaffSetup, 'departments' | 'positions'>,
  locked = false,
) => {
  const department = departmentOf(person.department, setup.departments);
  return {
    department: department?.name ?? null,
    slot: department?.slot,
    position: unitName(person.position, setup.positions),
    locked,
    noneHidden: setup.departments.length === 0,
  };
};

/** The phone a person's `extra` holds, or nothing. */
export const phoneOf = (person: Pick<Employee, 'extra'>) =>
  typeof person.extra.phone === 'string' ? person.extra.phone : '';

export const noteOf = (person: Pick<Employee, 'extra'>) =>
  typeof person.extra.note === 'string' ? person.extra.note : '';

export const personalPhoneOf = (person: Pick<Employee, 'extra'>) =>
  typeof person.extra.personalPhone === 'string' ? person.extra.personalPhone : '';

/** The line under a dialog's title when it is about a person: the full name and the code. */
export const personLine = (person: Pick<Employee, 'name' | 'code'>) =>
  `${person.name} · ${person.code}`;

/** What a sentence calls a person: the short name where they have one, else the last word of their name, which is the given name. */
export const spokenName = (person: Pick<Employee, 'name' | 'shortName'>) =>
  person.shortName || person.name.split(' ').pop()!;

/** The short name a list, a quick view or a person's page shows: only where it says more than the given name (the last word of the full name), else nothing. "Lan" beside "Nguyễn Thị Lan" is the given name again and stays hidden; "Hùng T." beside "Trần Văn Hùng" is shown. Letters and sentences use `spokenName` and are not this. */
export const shortNameShown = (person: Pick<Employee, 'name' | 'shortName'>) => {
  const short = person.shortName?.trim() ?? '';
  const given = person.name.trim().split(/\s+/).pop()!;
  return short.toLocaleLowerCase() === given.toLocaleLowerCase() ? '' : short;
};

/** The address a call to this number follows, in digits, or nothing where no digit is left: the one place a `tel:` is made for the staff's pages. */
export const callHref = (phone: string) => {
  const dialled = normalisePhone(phone);
  return dialled === '' ? undefined : `tel:${dialled}`;
};

/** An ID card number as the page shows it: twelve digits in groups of three, anything else as typed. */
export const idShown = (idCard: string) =>
  /^\d{12}$/.test(idCard) ? (idCard.match(/\d{3}/g) as string[]).join(' ') : idCard;

/** The days under which a licence's end is marked. */
const LICENCE_WARN_DAYS = 90;

/** What a licence's end says of it, counted from `today` (both `YYYY-MM-DD`): the days left while
 * they are under 90, that it has ended once past, nothing otherwise. */
export function licenceMark(
  expires: string,
  today: string,
): { kind: 'left'; days: number } | { kind: 'ended' } | null {
  const days = Math.round(
    (Date.parse(`${expires}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000,
  );
  if (days < 0) return { kind: 'ended' };
  return days < LICENCE_WARN_DAYS ? { kind: 'left', days } : null;
}

/** The keys whose text differs between two drawings of a form, in the first's order. A key the
 * first lacks counts as empty. */
export const movedFields = (was: Record<string, string>, now: Record<string, string>) =>
  Object.keys({ ...was, ...now }).filter((key) => (was[key] ?? '') !== (now[key] ?? ''));
