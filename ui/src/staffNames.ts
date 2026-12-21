import {
  type Employee,
  notNamed,
  type StaffSetup,
  type UnitLink,
  normalisePhone,
  phoneShown,
  type StaffUnit,
} from '@credo/shared';
import type { TFunction } from 'i18next';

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
  person: Pick<Employee, 'department' | 'position' | 'owner'>,
  setup: Pick<StaffSetup, 'departments' | 'positions'>,
  locked = false,
) => {
  const department = departmentOf(person.department, setup.departments);
  return {
    department: department?.name ?? null,
    slot: department?.slot,
    position: unitName(person.position, setup.positions),
    locked,
    // The owner has no department until she is given one, and is not told so.
    noneHidden: setup.departments.length === 0 || (person.owner === true && department === null),
  };
};

/** The phone a person's `extra` holds, or nothing. */
export const phoneOf = (person: Pick<Employee, 'extra'>) =>
  typeof person.extra.phone === 'string' ? person.extra.phone : '';

export const noteOf = (person: Pick<Employee, 'extra'>) =>
  typeof person.extra.note === 'string' ? person.extra.note : '';

export const personalPhoneOf = (person: Pick<Employee, 'extra'>) =>
  typeof person.extra.personalPhone === 'string' ? person.extra.personalPhone : '';

/** The people still to be named: not the owner, not locked and not named yet. The one rule the quick naming page and the staff list's reminder both read. */
export const stillToName = <T extends Pick<Employee, 'archived' | 'name' | 'code' | 'owner'>>(
  people: readonly T[],
): T[] => people.filter((person) => !person.archived && person.owner !== true && notNamed(person));

/** What a line says in a person's code's place: the code, or the words for a person not named yet, whose name is their code and so says it already. The one function the list, the quick view, the page and the driver's choice read. */
export const codeOrNotNamed = (person: Pick<Employee, 'name' | 'code'>, unnamed: string) =>
  notNamed(person) ? unnamed : person.code;

/** The line under a dialog's title when it is about a person: the full name and the code, the code once where it is the name. */
export const personLine = (person: Pick<Employee, 'name' | 'code'>) =>
  notNamed(person) ? person.code : `${person.name} · ${person.code}`;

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

/** The call a record's folded contact row draws beside its number (`Fold`'s `call`): the words "Call 0912-345-678" and the `tel:` address, or nothing where no digit is left. */
export const callOf = (phone: string, t: TFunction) => {
  const href = callHref(phone);
  return href === undefined
    ? undefined
    : { label: t('phone.call', { phone: phoneShown(phone) }), href };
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
