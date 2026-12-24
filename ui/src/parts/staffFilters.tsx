import type { CustomField, Employee } from '@credo/shared';
import { MultiSelect, Select } from '@mantine/core';
import type { TFunction } from 'i18next';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { RemovableChips } from '../components/atoms/RemovableChips';
import { type ColumnFormula, ColumnMenu } from '../components/molecules/ColumnMenu';
import type { BarFilter } from '../components/molecules/FilterBar';
import {
  FilterDrawer,
  type FilterChoice,
  type FilterGroup,
} from '../components/organisms/FilterDrawer';
import { parseFormula } from '../formula';
import { inOrder } from '../order';
import {
  BLANK,
  type Criteria,
  lacksUnit,
  lowerFirst,
  type Shown,
  type Status,
  takesValues,
  valueOptions,
} from '../staffFilter';
import type { ListPatch } from '../useListState';

/** The criteria a choice gives, from the newest ones. */
type Choosing = (newest: Criteria) => Partial<Criteria>;
type Narrow = (next: ListPatch<Criteria>) => void;

/** One filter of the staff list, said once: the bar, a phone's drawer, the chips under a tablet's bar, the menus in the table's headings, "is anything narrowed" and "Bỏ lọc" all read it. */
export type StaffFilter = {
  key: string;
  /** What it narrows by, which says where it is drawn: the status, a department or a position, a company's own choice, or what only a heading can set: a text's values, a date's or a number's formula. */
  by: 'status' | 'unit' | 'choice' | 'text' | 'formula';
  label: string;
  /** The words of "every one", where none is chosen: a select's first choice. */
  all?: string;
  /** What there is to choose, the empty cell last where someone has one; none for a formula, which is typed. */
  choices: FilterChoice[];
  /** The values chosen: a status, a unit, values of a field, or the one formula as typed. */
  chosen: string[];
  /** Whether it is set: the status is at the locked side, any other where something is chosen. */
  set: boolean;
  /** What choosing these values gives, none of them being "all" again. */
  choose: (values: string[]) => Choosing;
  /** Where it narrows by a company's own field: the chosen in words (empty while none is), and how a formula is read. */
  own?: { words: string; formula?: Pick<ColumnFormula, 'kind' | 'understood'> };
};

/** A record's entries less a key. */
const without = <T,>(record: Record<string, T>, key: string): Record<string, T> =>
  Object.fromEntries(Object.entries(record).filter(([each]) => each !== key));

/** Several choices made at once, each built on the ones before it. */
const together =
  (choices: Choosing[]): Choosing =>
  (newest) =>
    choices.reduce<Partial<Criteria>>(
      (made, choice) => ({ ...made, ...choice({ ...newest, ...made }) }),
      {},
    );

/** The staff list's filters, in the bar's order: the status, the department and the position where the company has any, then each of its own fields the list shows. */
export function staffFilters(
  criteria: Criteria,
  people: readonly Employee[],
  shown: Shown,
  t: TFunction,
): StaffFilter[] {
  const { setup, language, columns } = shown;

  const status: StaffFilter = {
    key: 'status',
    by: 'status',
    label: t('staff.status'),
    choices: [
      { value: 'active', label: t('staff.statusActive') },
      { value: 'inactive', label: t('staff.statusInactive') },
      { value: 'all', label: t('staff.statusAll') },
    ],
    chosen: [criteria.status],
    set: criteria.status === 'inactive',
    choose:
      ([value = 'active']) =>
      () => ({ status: value as Status }),
  };

  const unit = (
    key: 'department' | 'position',
    { label, all, none }: { label: string; all: string; none: string },
  ): StaffFilter[] => {
    const units = key === 'department' ? setup.departments : setup.positions;
    if (units.length === 0) return [];
    const chosen = criteria[key];
    return [
      {
        key,
        by: 'unit',
        label,
        all,
        choices: [
          ...units.map(({ id, name, colourSlot }) => ({
            value: id,
            label: name,
            ...(key === 'department' ? { slot: colourSlot } : {}),
          })),
          // "None" is a choice where someone has none, and while it is the chosen one, so a link's choice is said.
          ...(chosen === BLANK || lacksUnit(people, shown, key)
            ? [{ value: BLANK, label: none }]
            : []),
        ],
        chosen: chosen === '' ? [] : [chosen],
        set: chosen !== '',
        choose:
          ([value = '']) =>
          () => ({ [key]: value }),
      },
    ];
  };

  const own = (field: CustomField): StaffFilter => {
    const label = field.label[language];
    const key = `field-${field.key}`;
    if (!takesValues(field)) {
      const typed = criteria.formulas[field.key] ?? '';
      return {
        key,
        by: 'formula',
        label,
        own: {
          words: typed === '' ? '' : `${label} ${typed}`,
          formula: {
            kind: field.kind === 'number' ? 'number' : 'date',
            understood: (text) => parseFormula(text, field, language).ok,
          },
        },
        choices: [],
        chosen: typed === '' ? [] : [typed],
        set: typed !== '',
        choose:
          ([formula = '']) =>
          ({ formulas }) => ({
            formulas:
              formula === '' ? without(formulas, field.key) : { ...formulas, [field.key]: formula },
          }),
      };
    }
    const { options, blank } = valueOptions(field, people, language);
    // The empty cell reads "Chưa có <the field's name>" (rule 12).
    const none = {
      value: BLANK,
      label: t('staff.noValueOf', { field: lowerFirst(label, language) }),
    };
    const chosen = criteria.values[field.key] ?? [];
    // A text's value is said as it is though nobody holds it any more.
    const words = chosen
      .map((value) => [...options, none].find((one) => one.value === value)?.label ?? value)
      .join(', ');
    return {
      key,
      by: field.kind === 'choice' ? 'choice' : 'text',
      label,
      own: { words },
      all: t('staff.filterAllOf', { field: lowerFirst(label, language) }),
      choices: blank ? [...options, none] : options,
      chosen,
      set: chosen.length > 0,
      choose:
        (values) =>
        ({ values: newest }) => ({
          values:
            values.length === 0 ? without(newest, field.key) : { ...newest, [field.key]: values },
        }),
    };
  };

  return [
    status,
    ...unit('department', {
      label: t('staff.filterDepartment'),
      all: t('staff.filterAllDepartments'),
      none: t('staff.noDepartment'),
    }),
    ...unit('position', {
      label: t('staff.filterPosition'),
      all: t('staff.filterAllPositions'),
      none: t('staff.noPosition'),
    }),
    ...columns.map(own),
  ];
}

/** The filters that narrow: every one but the status, which is a view. "Bỏ lọc" clears these alone. */
const narrowing = (filters: StaffFilter[]) => filters.filter(({ by }) => by !== 'status');

/** Whether a filter narrows the list. */
export const anySet = (filters: StaffFilter[]) => narrowing(filters).some(({ set }) => set);

/** The criteria with every filter that narrows cleared. */
export const cleared = (filters: StaffFilter[], criteria: Criteria) =>
  together(narrowing(filters).map(({ choose }) => choose([])))(criteria);

/** A filter's drop-down is drawn inside the "More" popover below a PC, so its list is drawn there too: a press on an option is no press outside the popover. */
const IN_BAR = { withinPortal: false };

/** A filter's control in the bar, named by its accessible name alone: the box shows the value. */
function BarControl({ filter, narrow }: { filter: StaffFilter; narrow: Narrow }) {
  const { by, label, all, choices, chosen, choose } = filter;
  const data = choices.map((one) => ({ value: one.value, label: one.label }));
  if (by === 'choice') {
    // It takes several, as the heading's list does, and says its "all" while none is chosen.
    return (
      <MultiSelect
        aria-label={label}
        searchable
        comboboxProps={IN_BAR}
        placeholder={all}
        // "All …" is the box's value, in the text's colour as the department's and position's are, not a grey hint.
        // The box grows with its chosen values, so its one line is centred in its height, as the selects' beside it.
        styles={{
          input: { '--input-placeholder-color': 'var(--credo-text)', alignContent: 'center' },
        }}
        value={chosen}
        onChange={(values) => narrow(choose(values))}
        data={data}
      />
    );
  }
  return (
    <Select
      aria-label={label}
      searchable={by !== 'status'}
      comboboxProps={IN_BAR}
      value={chosen[0] ?? ''}
      onChange={(value) => narrow(choose(value ? [value] : []))}
      data={all === undefined ? data : [{ value: '', label: all }, ...data]}
    />
  );
}

/** Where each filter sits in the bar: the status in the row; the department in the row from a PC's width and in "Thêm" below it, where a tablet's row has no room; the position and a company's own choice in "Thêm" at every width, so a PC's row stays one line with "Cột" and the clear icon on it; the rest have no place but a heading. */
const ROW = { status: 'always', unit: 'wide', choice: 'never', text: null, formula: null } as const;
const rowOf = ({ by, key }: StaffFilter) => (key === 'position' ? 'never' : ROW[by]);

/** The bar's filters. From a PC's width (`wide`) the table's headings hold the filters of the company's own fields, and the bar none of them. */
export const barFilters = (filters: StaffFilter[], wide: boolean, narrow: Narrow): BarFilter[] =>
  filters.flatMap((filter) => {
    const row = rowOf(filter);
    if (row === null || (wide && filter.own)) return [];
    const { key, label, set } = filter;
    return [{ key, label, set, row, control: <BarControl filter={filter} narrow={narrow} /> }];
  });

/** The drawer's value for a set no one of its choices is: two or more values, a text's values or a formula. */
const MANY = '\u0000many';

/** A filter as a phone's drawer draws it, or none where it has nothing to choose from. */
function drawerGroup(filter: StaffFilter, pickAll: string): FilterGroup | null {
  const { key, by, label, chosen, set, own } = filter;
  // The status is a view: the two sides, never "all", and "Bỏ lọc" leaves it.
  if (by === 'status') {
    const choices = filter.choices.filter(({ value }) => value !== 'all');
    return { key, label, choices, chosen: chosen[0] };
  }
  // A text's values or a formula, which only a PC's heading can set: "all" and that one row, checked.
  const heading = by === 'text' || by === 'formula';
  const named = !heading ? filter.choices : own?.words ? [{ value: MANY, label: own.words }] : [];
  if (named.length === 0) return null;
  const last = ({ value }: FilterChoice) => Number(value === BLANK);
  const choices =
    by === 'unit'
      ? [...named].sort((a, b) => last(a) - last(b) || inOrder(a.label, b.label))
      : named;
  return {
    key,
    label,
    choices: [{ value: '', label: pickAll }, ...choices],
    chosen: !set ? '' : heading || chosen.length > 1 ? MANY : chosen[0],
    reset: '',
  };
}

/** Where a filter stands in the drawer: the units, the company's own choices, what only a heading can set, the status last. */
const DRAWER_ORDER = { unit: 0, choice: 1, text: 2, formula: 2, status: 3 };

/** A phone's filters: the button beside the search (`lead`) and its drawer. `countOf` says how many people a draft would keep. */
export function StaffFilterDrawer({
  filters,
  lead,
  countOf,
  narrow,
}: {
  filters: StaffFilter[];
  lead: ReactNode;
  countOf: (choosing: Choosing) => number;
  narrow: Narrow;
}) {
  const { t } = useTranslation();
  const drawn = [...filters]
    .sort((a, b) => DRAWER_ORDER[a.by] - DRAWER_ORDER[b.by])
    .flatMap((filter) => {
      const group = drawerGroup(filter, t('staff.pickAll'));
      return group ? [{ filter, group }] : [];
    });
  // A draft is the key chosen of each filter: what moved is applied as one narrowing, and a filter that appeared while the drawer was open, with no key in the draft, is left as it is.
  const choosing = (draft: Record<string, string>) =>
    together(
      drawn.flatMap(({ filter: { key, choose }, group: { chosen } }) =>
        !(key in draft) || draft[key] === chosen
          ? []
          : [choose(draft[key] === '' ? [] : [draft[key]])],
      ),
    );
  return (
    <FilterDrawer
      words={{
        button: t('staff.filterButton'),
        title: t('staff.filterDrawerTitle'),
        clear: t('staff.filtersClear'),
        show: (count) => t('staff.filterShow', { count }),
        none: t('staff.filterNone'),
        close: t('parts.close'),
      }}
      groups={drawn.map(({ group }) => group)}
      set={drawn.filter(({ filter }) => filter.set).length}
      lead={lead}
      countOf={(draft) => countOf(choosing(draft))}
      onApply={(draft) => narrow(choosing(draft))}
    />
  );
}

/** The columns the table sorts by, each with its heading's words. */
const SORTED = { name: 'staff.colPerson', unit: 'staff.colDepartmentPosition' } as const;

/** What a tablet's selects cannot show, as chips with a remove each: more than one value, a text's values, then the formulas, then the sort; nothing where none is set. */
export function StaffFilterChips({
  filters,
  sort,
  narrow,
}: {
  filters: StaffFilter[];
  sort: Criteria['sort'];
  narrow: Narrow;
}) {
  const { t } = useTranslation();
  // A choice's one value is in its select.
  const own = filters.flatMap(({ key, by, chosen, choose, own: field }) =>
    field?.words && !(by === 'choice' && chosen.length === 1)
      ? [{ key, text: field.words, off: choose([]), formula: field.formula !== undefined }]
      : [],
  );
  const chips: { key: string; text: string; off: ListPatch<Criteria> }[] = [
    ...own.filter(({ formula }) => !formula),
    ...own.filter(({ formula }) => formula),
    ...(sort
      ? [
          {
            key: 'sort',
            text: t(sort.down ? 'column.sortedDown' : 'column.sortedUp', {
              column: t(SORTED[sort.by]),
            }),
            off: { sort: null },
          },
        ]
      : []),
  ];
  if (chips.length === 0) return null;
  return (
    <RemovableChips
      chips={chips.map(({ key, text }) => ({
        key,
        text,
        removeLabel: t('staff.filterRemove', { name: text }),
      }))}
      onRemove={(key) => narrow(chips.find((chip) => chip.key === key)!.off)}
    />
  );
}

/** A company's own field's filter in its column's heading, by its kind: a choice or a text takes the list of values, a date or a number the formula. */
export function FilterHeading({ filter, narrow }: { filter: StaffFilter; narrow: Narrow }) {
  const { label, choices, chosen, choose, own } = filter;
  return own?.formula ? (
    <ColumnMenu
      column={label}
      formula={{ ...own.formula, typed: chosen[0] ?? '' }}
      onFormula={(typed) => narrow(choose(typed === '' ? [] : [typed]))}
    />
  ) : (
    <ColumnMenu
      column={label}
      values={{ options: choices, chosen }}
      onValues={(values) => narrow(choose(values))}
    />
  );
}

/** A column's sort in its heading: none, A to Z, Z to A. */
export function SortHeading({
  by,
  sort,
  narrow,
}: {
  by: keyof typeof SORTED;
  sort: Criteria['sort'];
  narrow: Narrow;
}) {
  const { t } = useTranslation();
  return (
    <ColumnMenu
      column={t(SORTED[by])}
      sort={sort?.by === by ? (sort.down ? 'down' : 'up') : null}
      onSort={(next) => narrow({ sort: next === null ? null : { by, down: next === 'down' } })}
    />
  );
}
