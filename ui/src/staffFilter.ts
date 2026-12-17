import {
  type CustomField,
  type Employee,
  fieldValueToText,
  givenName,
  type Language,
  notNamed,
  type StaffSetup,
  type UnitLink,
  type StaffUnit,
} from '@credo/shared';
import { readState, textOf, writeState } from './addressState';
import { DEFAULT_NUMBER_LANGUAGE } from './ownColumns';
import { formulaHolds, parseFormula } from './formula';
import type { ListColumn } from './listColumns';
import { inOrder } from './order';
import { holdsTyped } from './listSearch';
import { PAGE_SIZE, type PageSize } from './design-system/tokens';
import { pageOf, sizeOf } from './paging';
import { phoneOf, unitName } from './staffNames';

/** Who the list holds: people still working (the default), people who left, or everyone. */
export type Status = 'active' | 'inactive' | 'all';

/** The column a sort orders by: the person's name, or the department then the position. */
type SortBy = 'name' | 'unit';
type Sort = { by: SortBy; down: boolean };

/** What narrows and orders the staff list: typed words, a department, a position, a status, the
 * values chosen for each of the company's choice and text fields shown in the list, a formula
 * for each of its date and number fields, and one column's order. */
export type Criteria = {
  q: string;
  department: string;
  position: string;
  status: Status;
  /** The values chosen (an option's key, or a text as kept; `BLANK` for an empty cell), by the field's key. */
  values: Record<string, string[]>;
  /** The formula as typed, by the field's key. */
  formulas: Record<string, string>;
  sort: Sort | null;
  /** The page shown from a tablet's width (from 1) and the rows a page holds; any other narrowing goes back to page 1. */
  page: number;
  size: PageSize;
};

/** The empty cell among the values chosen. No option's value can be it: they are letters, digits, `_` and `-`. */
export const BLANK = '~';

const SORTS: Record<string, Sort> = {
  name: { by: 'name', down: false },
  '-name': { by: 'name', down: true },
  unit: { by: 'unit', down: false },
  '-unit': { by: 'unit', down: true },
};

/** The sort a name stands for: only SORTS' own keys count, never an object's own property such as "constructor". */
const sortOf = (name: string | undefined): Sort | null =>
  name !== undefined && Object.hasOwn(SORTS, name) ? SORTS[name] : null;

/** The status an address names (in `f`, else an old link's plain `status` key); anything else is Active. */
const statusOf = (value: string | undefined): Status =>
  value === 'inactive' || value === 'all' ? value : 'active';

/** A name inside a sentence: its first letter lowered, unless its first word is an acronym
 * ("CCCD", "GPLX"), which stays as written. */
export function lowerFirst(name: string, language: Language) {
  const first = name.replace(/\s.*$/s, '');
  const acronym = first.length > 1 && first === first.toLocaleUpperCase(language);
  return acronym ? name : name.charAt(0).toLocaleLowerCase(language) + name.slice(1);
}

/** The state an address holds, as `f` holds it: `{}` where nothing is set. */
export const stateOf = (params: URLSearchParams) => readState(paramsOf(criteriaOf(params)));

/** The entries of a state's part that is an object, else none. */
const entriesOf = (part: unknown): [string, unknown][] =>
  typeof part === 'object' && part !== null && !Array.isArray(part) ? Object.entries(part) : [];

/** The criteria an address holds in its `f` state (see `addressState`): anything it does not name is not set, and a part of the wrong shape is dropped alone, the rest stands. */
export function criteriaOf(params: URLSearchParams): Criteria {
  const state = readState(params);
  const values: Record<string, string[]> = {};
  for (const [field, chosen] of entriesOf(state.f)) {
    const kept = Array.isArray(chosen)
      ? [...new Set(chosen.filter((one): one is string => typeof one === 'string' && one !== ''))]
      : [];
    if (kept.length > 0) values[field] = kept;
  }
  return {
    q: textOf(state.q) ?? '',
    department: textOf(state.d) ?? '',
    position: textOf(state.p) ?? '',
    status: statusOf(textOf(state.s) ?? params.get('status') ?? undefined),
    values,
    formulas: Object.fromEntries(
      entriesOf(state.c).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1] !== '',
      ),
    ),
    sort: sortOf(textOf(state.o)),
    page: pageOf(String(state.g)),
    size: sizeOf(String(state.z)),
  };
}

/** The address for criteria: one `f` holding what is set (the keys: `q` search, `d` department, `p` position, `s` status, `f` values by field, `c` formulas by field, `o` sort, `g` page, `z` size), so a list with nothing narrowed has a bare address. */
export function paramsOf(criteria: Criteria) {
  const state: Record<string, unknown> = {};
  if (criteria.q) state.q = criteria.q;
  if (criteria.department) state.d = criteria.department;
  if (criteria.position) state.p = criteria.position;
  if (criteria.status !== 'active') state.s = criteria.status;
  const values = Object.entries(criteria.values).filter(([, chosen]) => chosen.some(Boolean));
  if (values.length > 0) {
    state.f = Object.fromEntries(values.map(([key, chosen]) => [key, chosen.filter(Boolean)]));
  }
  const formulas = Object.entries(criteria.formulas).filter(([, formula]) => formula.trim());
  if (formulas.length > 0) state.c = Object.fromEntries(formulas);
  if (criteria.sort) state.o = `${criteria.sort.down ? '-' : ''}${criteria.sort.by}`;
  if (criteria.page > 1) state.g = criteria.page;
  if (criteria.size !== PAGE_SIZE) state.z = criteria.size;
  return writeState(state);
}

/** What the list shows its people by. */
export type Shown = {
  setup: StaffSetup;
  language: Language;
  /** The company's own fields the list shows: those drawn as columns on a PC, those the company ticks and those a filter holds elsewhere. */
  columns: readonly CustomField[];
  /** The columns the table draws, whose words the search reads besides the facts it always reads. */
  drawn: readonly Pick<ListColumn<Employee>, 'words'>[];
};

/** Every word the list shows for a person: name, short name (sent only while the company keeps it),
 * code, department, position and phone, which the search always reads, then what each column drawn says of them (the company's own fields, a choice by its name in
 * the language, and any other fact the person chose to show). */
export function wordsShown(person: Employee, { setup, drawn }: Shown) {
  return [
    person.name,
    person.shortName ?? '',
    person.code,
    unitName(person.department, setup.departments) ?? '',
    unitName(person.position, setup.positions) ?? '',
    phoneOf(person),
    ...drawn.flatMap(({ words }) => words(person)),
  ];
}

/** Whether a person's department or position is the one chosen: a unit's id, `BLANK` for a person with none (which also takes a unit since removed from the setup), or nothing chosen. */
function unitHolds(link: UnitLink | null, units: readonly StaffUnit[], chosen: string) {
  if (chosen === '') return true;
  if (chosen === BLANK) return !link || !units.some((unit) => unit.id === link.id);
  return link?.id === chosen;
}

/** Whether a person stays on the list: every typed word is among the words shown, and each
 * narrowing holds. */
export function matches(person: Employee, criteria: Criteria, shown: Shown) {
  const { setup } = shown;
  if (criteria.status === 'active' && person.archived) return false;
  if (criteria.status === 'inactive' && !person.archived) return false;
  if (!unitHolds(person.department, setup.departments, criteria.department)) return false;
  if (!unitHolds(person.position, setup.positions, criteria.position)) return false;
  for (const [key, chosen] of Object.entries(criteria.values)) {
    if (chosen.length === 0) continue;
    const kept = fieldValueToText(person.extra[key], shown.language).trim();
    if (!chosen.includes(kept === '' ? BLANK : kept)) return false;
  }
  for (const [key, typed] of Object.entries(criteria.formulas)) {
    const field = shown.columns.find((one) => one.key === key);
    if (!field) continue;
    const read = parseFormula(typed, field, shown.language);
    if (
      read.ok &&
      read.formula &&
      !formulaHolds(read.formula, field, person.extra[key], shown.language)
    ) {
      return false;
    }
  }
  return holdsTyped(criteria.q, wordsShown(person, shown), phoneOf(person));
}

/** Whether a field takes a list of values (a choice or a text) or a formula (a date or a number). */
export const takesValues = (field: CustomField) => field.kind === 'choice' || field.kind === 'text';

/** The criteria less any the page cannot show: a department or position since removed, a value
 * or formula of a field the company no longer has or not of that kind, an option the field lacks, a formula
 * that is not understood. `columns` are the company's own fields, every one: a filter on a field the person does not show draws that field's column while it is set. */
export function known(
  criteria: Criteria,
  setup: StaffSetup,
  columns: readonly CustomField[],
  language: string = DEFAULT_NUMBER_LANGUAGE,
): Criteria {
  const has = (units: readonly StaffUnit[], id: string) => units.some((unit) => unit.id === id);
  const fieldOf = (key: string) => columns.find((field) => field.key === key);
  return {
    ...criteria,
    department:
      criteria.department === BLANK || has(setup.departments, criteria.department)
        ? criteria.department
        : '',
    position:
      criteria.position === BLANK || has(setup.positions, criteria.position)
        ? criteria.position
        : '',
    values: Object.fromEntries(
      Object.entries(criteria.values).flatMap(([key, chosen]) => {
        const field = fieldOf(key);
        if (!field || !takesValues(field)) return [];
        const kept = chosen.filter(
          (value) =>
            value === BLANK ||
            field.kind === 'text' ||
            field.options.some((option) => option.value === value),
        );
        return kept.length > 0 ? [[key, kept]] : [];
      }),
    ),
    formulas: Object.fromEntries(
      Object.entries(criteria.formulas).filter(([key, typed]) => {
        const field = fieldOf(key);
        return (
          field !== undefined && !takesValues(field) && parseFormula(typed, field, language).ok
        );
      }),
    ),
  };
}

/** The people in the order asked. With no sort chosen: by the given name (a Vietnamese full name's
 * last word) in Vietnamese order, then the full name, then the code, so equal names keep one order;
 * the prototype's order, and a team calls one another by the given name; the company's owner, its first person, stands before them all. A chosen column's sort wins:
 * ties fall to that default order; a person with nothing to sort by (no department, no position in the
 * department) comes last both ways. Under "all" the people who left stay last, each group in the
 * order asked. The name column sorts as written, family name first, as Excel orders a column. A person
 * not named yet (their name is their code) stands after everybody who has a name, in code order: with no
 * sort chosen, with the name's sort both ways, and within a department under the department's sort. */
export function ordered(people: readonly Employee[], criteria: Criteria, { setup }: Shown) {
  const { sort } = criteria;
  const nameKey = (person: Employee): string | null => person.name;
  const unitKeys = (person: Employee) => [
    unitName(person.department, setup.departments),
    unitName(person.position, setup.positions),
  ];
  const keys = (person: Employee) => (sort?.by === 'unit' ? unitKeys(person) : [nameKey(person)]);
  const byKeys = (a: Employee, b: Employee) => {
    const [as, bs] = [keys(a), keys(b)];
    for (let at = 0; at < as.length; at += 1) {
      if (as[at] === null || bs[at] === null) {
        if (as[at] !== bs[at]) return as[at] === null ? 1 : -1;
        continue;
      }
      const order = inOrder(as[at]!, bs[at]!);
      if (order !== 0) return sort!.down ? -order : order;
    }
    return 0;
  };
  const left = (person: Employee) => (criteria.status === 'all' ? Number(person.archived) : 0);
  /** A person not named yet after those who have a name, and the unnamed among themselves in code order. */
  const unnamedLast = (a: Employee, b: Employee) =>
    Number(notNamed(a)) - Number(notNamed(b)) || (notNamed(a) ? inOrder(a.code, b.code) : 0);
  const byGiven = (a: Employee, b: Employee) =>
    unnamedLast(a, b) ||
    inOrder(givenName(a.name), givenName(b.name)) ||
    inOrder(a.name, b.name) ||
    inOrder(a.code, b.code);
  // The company's owner, its first person, stands first while no column's sort is chosen.
  const ownerFirst = (a: Employee, b: Employee) =>
    sort ? 0 : Number(b.owner === true) - Number(a.owner === true);
  return [...people].sort(
    (a, b) =>
      left(a) - left(b) ||
      ownerFirst(a, b) ||
      (sort?.by === 'name' ? unnamedLast(a, b) : 0) ||
      (sort ? byKeys(a, b) : 0) ||
      byGiven(a, b),
  );
}

/** The values a column's list offers: a choice's options in the setup's order, a text's distinct values (trimmed) in Vietnamese order; and whether anyone's cell is empty, which the list then offers last. */
export function valueOptions(
  field: CustomField,
  people: readonly Employee[],
  language: Language,
): { options: { value: string; label: string }[]; blank: boolean } {
  const kept = people.map((person) => fieldValueToText(person.extra[field.key], language).trim());
  const options =
    field.kind === 'choice'
      ? field.options.map(({ value, label }) => ({ value, label: label[language] }))
      : [...new Set(kept.filter(Boolean))].sort(inOrder).map((value) => ({ value, label: value }));
  return { options, blank: kept.includes('') };
}

/** Whether anyone has no department (or position), or one since removed from the setup: the choice "none" is then offered. */
export function lacksUnit(
  people: readonly Employee[],
  { setup }: Shown,
  which: 'department' | 'position',
) {
  const units = which === 'department' ? setup.departments : setup.positions;
  return people.some((person) => {
    const link = person[which];
    return !link || !units.some((unit) => unit.id === link.id);
  });
}
