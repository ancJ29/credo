import {
  type CustomField,
  type Employee,
  fieldValueToText,
  type Language,
  type StaffSetup,
  type UnitLink,
} from '@credo/shared';
import { normalisePhone } from './phone';
import { folded } from './search';
import { readState, STATE_KEY, textOf, writeState } from './addressState';
import { formulaHolds, parseFormula } from './formula';
import { ownValueShown } from './ownValue';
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

const VALUE = 'f.';
const FORMULA = 'c.';
const SORTS: Record<string, Sort> = {
  name: { by: 'name', down: false },
  '-name': { by: 'name', down: true },
  unit: { by: 'unit', down: false },
  '-unit': { by: 'unit', down: true },
};

/** The sort a name stands for: only SORTS' own keys count, never an object's own property such as "constructor". */
const sortOf = (name: string | null): Sort | undefined =>
  name !== null && Object.hasOwn(SORTS, name) ? SORTS[name] : undefined;

/** The status an address names; an old link's `left=1` meant everyone, so it is All; anything else
 * is Active. */
const statusOf = (value: string | null, left: string | null): Status =>
  value === 'inactive' || value === 'all'
    ? value
    : value === null && left === '1'
      ? 'all'
      : 'active';

/** A name inside a sentence: its first letter lowered, unless its first word is an acronym
 * ("CCCD", "GPLX"), which stays as written. */
export function lowerFirst(name: string, language: Language) {
  const first = name.replace(/\s.*$/s, '');
  const acronym = first.length > 1 && first === first.toLocaleUpperCase(language);
  return acronym ? name : name.charAt(0).toLocaleLowerCase(language) + name.slice(1);
}

/** The criteria an address holds: its `f` state (see `addressState`), or, where there is no `f`, an old link's plain keys; anything it does not name is not set. */
export function criteriaOf(params: URLSearchParams): Criteria {
  const state = readState(params);
  return state ? fromState(state) : fromPlain(params);
}

/** The keys of an old link, besides `f.<field>` and `c.<field>`. */
const PLAIN_KEYS = ['q', 'department', 'position', 'status', 'left', 'sort', 'page', 'size'];

/** Whether an address carries a state of the list: its `f`, or any of an old link's plain keys. */
export function carriesState(params: URLSearchParams) {
  return [...params.keys()].some(
    (key) =>
      key === STATE_KEY ||
      PLAIN_KEYS.includes(key) ||
      key.startsWith(VALUE) ||
      key.startsWith(FORMULA),
  );
}

/** The state an address holds, as `f` holds it: `{}` where nothing is set. */
export const stateOf = (params: URLSearchParams) => readState(paramsOf(criteriaOf(params))) ?? {};

/** The criteria of an old link's plain keys (`q`, `department`, `f.<field>`, `sort`, ...). */
function fromPlain(params: URLSearchParams): Criteria {
  return {
    q: params.get('q') ?? '',
    department: params.get('department') ?? '',
    position: params.get('position') ?? '',
    status: statusOf(params.get('status'), params.get('left')),
    values: valuesOf(params),
    formulas: Object.fromEntries(
      [...params].flatMap(([key, value]) =>
        key.startsWith(FORMULA) && value ? [[key.slice(FORMULA.length), value]] : [],
      ),
    ),
    sort: sortOf(params.get('sort')) ?? null,
    page: pageOf(params.get('page')),
    size: sizeOf(params.get('size')),
  };
}

/** The values the address names for each field, each once, in the order written. */
function valuesOf(params: URLSearchParams) {
  const values: Record<string, string[]> = {};
  for (const [key, value] of params) {
    if (!key.startsWith(VALUE) || !value) continue;
    const field = key.slice(VALUE.length);
    const have = (values[field] ??= []);
    if (!have.includes(value)) have.push(value);
  }
  return values;
}

/** The entries of a state's part that is an object, else none. */
const entriesOf = (part: unknown): [string, unknown][] =>
  typeof part === 'object' && part !== null && !Array.isArray(part) ? Object.entries(part) : [];

/** The criteria a state holds: a part of the wrong shape is dropped alone, the rest stands. */
function fromState(state: Record<string, unknown>): Criteria {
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
    status: statusOf(textOf(state.s) ?? null, null),
    values,
    formulas: Object.fromEntries(
      entriesOf(state.c).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1] !== '',
      ),
    ),
    sort: sortOf(textOf(state.o) ?? null) ?? null,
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

type Shown = {
  setup: StaffSetup;
  language: Language;
  /** The company's own fields the list shows. */
  columns: readonly CustomField[];
};

/** Every word the list shows for a person: name, short name (sent only while the company keeps it),
 * code, department, position, phone and the company's own fields it shows, a choice by its name in
 * the language. */
export function wordsShown(person: Employee, { setup, language, columns }: Shown) {
  return [
    person.name,
    person.shortName ?? '',
    person.code,
    unitName(person.department, setup.departments) ?? '',
    unitName(person.position, setup.positions) ?? '',
    phoneOf(person),
    ...columns.map((field) => ownValueShown(field, person.extra[field.key], language)),
  ];
}

/** Whether a person's department or position is the one chosen: a unit's id, `BLANK` for a person with none (which also takes a unit since removed from the setup), or nothing chosen. */
function unitHolds(link: UnitLink | null, units: StaffSetup['departments'], chosen: string) {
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
    const kept = fieldValueToText(person.extra[key]).trim();
    if (!chosen.includes(kept === '' ? BLANK : kept)) return false;
  }
  for (const [key, typed] of Object.entries(criteria.formulas)) {
    const field = shown.columns.find((one) => one.key === key);
    if (!field) continue;
    const read = parseFormula(typed, field);
    if (read.ok && read.formula && !formulaHolds(read.formula, field, person.extra[key])) {
      return false;
    }
  }
  const text = folded(wordsShown(person, shown).join(' '));
  // A phone is found by its digits from any typed form: "0912 345", "0912-345" and "+84912" all match.
  const phone = normalisePhone(phoneOf(person));
  return folded(criteria.q)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => {
      const digits = /^[+()\-.\d]+$/.test(word) ? normalisePhone(word) : '';
      return text.includes(word) || (digits !== '' && phone.includes(digits));
    });
}

/** Whether a field takes a list of values (a choice or a text) or a formula (a date or a number). */
export const takesValues = (field: CustomField) => field.kind === 'choice' || field.kind === 'text';

/** The criteria less any the page cannot show: a department or position since removed, a value
 * or formula of a field that is not shown or not of that kind, an option the field lacks, a formula
 * that is not understood. */
export function known(
  criteria: Criteria,
  setup: StaffSetup,
  columns: readonly CustomField[],
): Criteria {
  const has = (units: StaffSetup['departments'], id: string) =>
    units.some((unit) => unit.id === id);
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
        return field !== undefined && !takesValues(field) && parseFormula(typed, field).ok;
      }),
    ),
  };
}

/** Two words in Vietnamese order, whatever the screen's language: "Dương" before "Đặng", numbers by their value. */
export const inOrder = (a: string, b: string) => a.localeCompare(b, 'vi', { numeric: true });

/** The people in the order asked: by the column's sort, ties and the unsorted in the order given
 * (the BFF's code order); a person with nothing to sort by (no department, no position in the
 * department) comes last both ways; under "all" the people who left stay last, each group in the
 * order asked. The name sorts as written, family name first, as Excel orders a column; to sort by
 * the given name, `nameKey` is the one line to change. */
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
  return [...people].sort((a, b) => left(a) - left(b) || (sort ? byKeys(a, b) : 0));
}

/** The values a column's list offers: a choice's options in the setup's order, a text's distinct values (trimmed) in Vietnamese order; and whether anyone's cell is empty, which the list then offers last. */
export function valueOptions(
  field: CustomField,
  people: readonly Employee[],
  language: Language,
): { options: { value: string; label: string }[]; blank: boolean } {
  const kept = people.map((person) => fieldValueToText(person.extra[field.key]).trim());
  const options =
    field.kind === 'choice'
      ? field.options.map(({ value, label }) => ({ value, label: label[language] }))
      : [...new Set(kept.filter(Boolean))].sort(inOrder).map((value) => ({ value, label: value }));
  return { options, blank: kept.includes('') };
}

/** What a choice's count is taken over: the department or the position, or a company's own field by its key. */
type CountBy = { unit: 'department' | 'position' } | { field: string };

/** The people each choice of one filter would keep, every other narrowing (the status, the search, the other chips) held and this filter's own set aside: the count of everyone it offers, and of each choice by its value (a unit's id, a field's value, `BLANK` for none). */
export function countsBy(
  people: readonly Employee[],
  criteria: Criteria,
  shown: Shown,
  by: CountBy,
): { all: number; by: Record<string, number> } {
  const { setup } = shown;
  const open =
    'unit' in by
      ? { ...criteria, [by.unit]: '' }
      : {
          ...criteria,
          values: Object.fromEntries(
            Object.entries(criteria.values).filter(([key]) => key !== by.field),
          ),
        };
  const kept = people.filter((person) => matches(person, open, shown));
  const keyOf = (person: Employee) => {
    if ('field' in by) return fieldValueToText(person.extra[by.field]).trim() || BLANK;
    const units = by.unit === 'department' ? setup.departments : setup.positions;
    const link = person[by.unit];
    return link && units.some((unit) => unit.id === link.id) ? link.id : BLANK;
  };
  const counts: Record<string, number> = {};
  for (const person of kept) counts[keyOf(person)] = (counts[keyOf(person)] ?? 0) + 1;
  return { all: kept.length, by: counts };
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

/** The people each side of the status switch holds, every other narrowing kept. */
export function countsByStatus(people: readonly Employee[], criteria: Criteria, shown: Shown) {
  const kept = people.filter((person) => matches(person, { ...criteria, status: 'all' }, shown));
  const left = kept.filter((person) => person.archived).length;
  return { active: kept.length - left, inactive: left };
}

/** A group of the list: its department's id and name, `null` for the people with none. */
type Group = { key: string; name: string | null; people: Employee[] };

/** The people grouped by department in Vietnamese order, the people with no department (or one since removed from the setup) last, each group by name in Vietnamese order. */
export function groupsOf(people: readonly Employee[], { setup }: Shown): Group[] {
  const groups = new Map<string, Group>();
  for (const person of people) {
    const unit =
      person.department && setup.departments.find((one) => one.id === person.department!.id);
    const key = unit ? unit.id : BLANK;
    if (!groups.has(key)) groups.set(key, { key, name: unit ? unit.name : null, people: [] });
    groups.get(key)!.people.push(person);
  }
  return [...groups.values()]
    .map((group) => ({ ...group, people: group.people.sort((a, b) => inOrder(a.name, b.name)) }))
    .sort((a, b) =>
      a.name === null || b.name === null
        ? Number(a.name === null) - Number(b.name === null)
        : inOrder(a.name, b.name),
    );
}
