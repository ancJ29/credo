import {
  can,
  type CustomField,
  avatarLetters,
  type Employee,
  type EmployeeDoc,
  type Language,
  type StaffSetup,
  staffConfig,
} from '@credo/shared';
import { Group, MultiSelect, Pill, Select, Stack, Text } from '@mantine/core';
import { useWide } from '../../useWide';
import { usePhone } from '../../usePhone';
import { ColumnMenu } from '../../components/molecules/ColumnMenu';
import { ActionRow } from '../../components/atoms/ActionRow';
import { FormMessage } from '../../components/molecules/FormMessage';
import { PageState } from '../../components/organisms/PageState';
import { GroupedList, type RowGroup } from '../../components/organisms/GroupedList';
import { ListHead } from '../../components/organisms/ListHead';
import { PickerSheet, type PickerChoice } from '../../components/organisms/PickerSheet';
import { FilterBar, type BarFilter } from '../../components/molecules/FilterBar';
import { FilterChips } from '../../components/molecules/FilterChips';
import { Pager } from '../../components/molecules/Pager';
import { PAGE_SIZE } from '../../design-system/tokens';
import { PullMark } from '../../components/atoms/PullMark';
import { SearchBox } from '../../components/atoms/SearchBox';
import { RecordList, type RecordItem } from '../../components/organisms/RecordList';
import {
  IconEye,
  IconId,
  IconLock,
  IconMail,
  IconPencil,
  IconPhone,
  IconQrcode,
  IconExternalLink,
} from '@tabler/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { PageShell } from '../../parts/PageShell';
import { CopyAge } from '../../parts/CopyAge';
import type { PageProps } from '../../page';
import { putDoc, useCopy } from '../../copies';
import { AddPersonDialog } from '../../parts/AddPersonDialog';
import { CodeDialog } from '../../parts/CodeDialog';
import { EmailDialog } from '../../parts/EmailDialog';
import { PasswordDialog } from '../../parts/PasswordDialog';
import { QrDialog } from '../../parts/QrDialog';
import { QuickView } from '../../parts/QuickView';
import { SwitchOffDialog } from '../../parts/SwitchOffDialog';
import { actsOf } from '../../staffActs';
import { usePull } from '../../usePull';
import { saveStaffTemplate } from '../../staffTemplate';
import { ownValueShown } from '../../ownValue';
import { phoneShown } from '@credo/shared';
import { callHref, phoneOf, shortNameShown, unitName } from '../../staffNames';
import {
  BLANK,
  countsBy,
  countsByStatus,
  type Criteria,
  criteriaOf,
  groupsOf,
  inOrder,
  known,
  lacksUnit,
  lowerFirst,
  matches,
  ordered,
  paramsOf,
  type Status,
  takesValues,
  valueOptions,
} from '../../staffFilter';
import { parseFormula } from '../../formula';
import { columnsKey } from '../../columnsKey';
import { ICON_SIZES, TYPE, WEIGHTS } from '../../design-system/tokens';
import { emailActKey } from '../../parts/emailAct';
import { ActionButton } from '../../components/atoms/ActionButton';
import { PersonAvatar } from '../../components/atoms/PersonAvatar';
import { StatusBadge } from '../../components/atoms/StatusBadge';
import { StatusSwitch } from '../../components/atoms/StatusSwitch';

/** A filter's name: only its accessible name, as the old app's one-line filters show the value alone (a phone draws none of these). */
const named = (label: string) => ({ 'aria-label': label });

/** The select's value for a set it cannot name: two or more values chosen. */
// The company's own columns share what the fixed ones leave of the narrowest PC's table (1200 px, the side menu open: about 920), and never go under this.
const CUSTOM_ROOM = 200;
const CUSTOM_LEAST = 80;
const MANY = '\u0000many';

/** A filter's drop-down is drawn inside the "More" popover below a PC, so its list is drawn there too: a press on an option is no press outside the popover. */
const IN_BAR = { withinPortal: false };

/** A narrowing: the criteria it sets, or a function of the newest criteria (the last written, not the last drawn) that gives them. */
type Patch = Partial<Criteria> | ((newest: Criteria) => Partial<Criteria>);

/** A chip of the tablet’s row under the selects: what it says and the criteria that take it away. */
type Chip = { key: string; text: string; patch: Patch };

/** A phone’s filter chip: its filter’s name, its choice’s words once one is set, and the sheet it opens. */
type PhoneChip = {
  key: string;
  label: string;
  value?: string;
  choices: PickerChoice[];
  chosen: string;
  /** The criteria a pick sets, or none where it changes nothing. */
  patch: (value: string) => Patch | null;
};

/** A record's entry less a key. */
const without = <T,>(record: Record<string, T>, key: string): Record<string, T> =>
  Object.fromEntries(Object.entries(record).filter(([each]) => each !== key));

/** What the table draws while nothing is read yet. */
const NOTHING_YET: { setup: StaffSetup; people: EmployeeDoc[] } = {
  setup: { departments: [], positions: [], extra: {} },
  people: [],
};

/** The staff, as the BFF lists them, in code order, narrowed by what the address holds: typed words,
 * a department, a position, a status, and the company's choice fields. Names
 * come from the staff setup as it stands, so a rename follows each person. */
export function StaffListPage({ adding = false, ...page }: PageProps & { adding?: boolean }) {
  const { user } = page;
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const loaded = useCopy('staff', page);
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const { search } = location;
  // A person just deleted from their page: said once above the list.
  const deleted = (location.state as { deleted?: unknown } | null)?.deleted;
  const { setup, people: docs } = loaded.data ?? NOTHING_YET;
  const everyone = docs.map((doc) => doc.employee);
  const { fields, customFields } = staffConfig(setup);
  const columns = customFields.filter((field) => field.inList);
  const choices = columns.filter((field) => field.kind === 'choice');
  // A criterion the page cannot show (a department or a field since removed, an option the field
  // lacks, a formula not understood) narrows nothing and is dropped at the next write; before the
  // setup is read, all stand.
  const criteria = loaded.data ? known(criteriaOf(params), setup, columns) : criteriaOf(params);
  // What is typed is kept here, and the address is written once a syllable is whole: a Vietnamese
  // letter is composed from several keystrokes, and rewriting the field mid-way would break it.
  const [typed, setTyped] = useState(criteria.q);
  // On a phone the search sits behind an icon: words already in the address open it, and it stays open when they are emptied: only "Hủy" or "Bỏ lọc" close it.
  const [searchOpen, setSearchOpen] = useState(criteria.q !== '');
  const searching = searchOpen || typed !== '';
  // The addresses written and not yet seen back, the last of them the newest criteria: two
  // narrowings before the router commits each build on the one before, not on the address it shows.
  const written = useRef<{ address: string; criteria: Criteria }[]>([]);
  const address = params.toString();
  useEffect(() => {
    const mine = written.current.findLastIndex((entry) => entry.address === address);
    if (mine >= 0) written.current.splice(0, mine + 1);
    else {
      // Another page, the menu or the history set the address: the box follows it.
      written.current = [];
      setTyped(criteriaOf(new URLSearchParams(address)).q);
    }
  }, [address]);
  const narrow = (next: Patch) => {
    const base = written.current.at(-1)?.criteria ?? criteria;
    const patch = typeof next === 'function' ? next(base) : next;
    // Any narrowing, sort or size goes back to the first page; only a page's own press names its page.
    const made = { ...base, page: 1, ...patch };
    const address = paramsOf(made);
    written.current.push({ address: address.toString(), criteria: made });
    setParams(address, { replace: true });
  };
  // In the order the BFF answers, which is code order, or the column sorted; under "all" the people
  // who left come last, each group in that order.
  const shownBy = { setup, language, columns };
  // On a phone the list is two sides, working and locked; a PC's "all" in the address reads as working there, the address left as it is.
  const onPhone = usePhone();
  const seen: Criteria =
    onPhone && criteria.status === 'all' ? { ...criteria, status: 'active' } : criteria;
  const found = everyone.filter((person) => matches(person, seen, shownBy));
  const people = ordered(found, criteria, shownBy);
  // From a tablet's width a page of `size` rows, a page past the last read as the last; on a phone the first rows, `PAGE_SIZE` more at each press of "more" (kept for this address only: any narrowing, or a way back, starts at the first rows).
  const pages = Math.max(1, Math.ceil(people.length / criteria.size));
  const at = Math.min(criteria.page, pages);
  const pageOfPeople = people.slice((at - 1) * criteria.size, at * criteria.size);
  const [more, setMore] = useState({ address: '', count: 0 });
  const extra = more.address === params.toString() ? more.count : 0;
  const rowsShown = PAGE_SIZE * (1 + extra);
  const working = everyone.filter((person) => !person.archived).length;

  const client = useQueryClient();
  const navigate = useNavigate();
  // The quick view open (a person's id) and the dialog an act opened over the list: which act, on whom.
  const [quick, setQuick] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{
    act: 'password' | 'qr' | 'code' | 'email' | 'switch';
    id: string;
  } | null>(null);
  const shown = docs.find((doc) => doc.employee.id === quick);
  const askedDoc = docs.find((doc) => doc.employee.id === dialog?.id);
  const asked = dialog && askedDoc ? { ...dialog, doc: askedDoc } : null;
  // A person who leaves the copy (deleted elsewhere) takes their open quick view and dialog with them: neither finds a document to draw.
  const openPage = (id: string, edit?: boolean) =>
    void navigate(`/staff/${id}`, { state: { list: search, ...(edit ? { edit: true } : {}) } });

  const act = (id: string, what: 'password' | 'qr' | 'code' | 'email' | 'switch') => () =>
    setDialog({ act: what, id });

  /** One person as the list draws them: the acts shown to whom may do them, as the server lets. */
  const itemOf = (person: Employee): RecordItem => {
    const may = actsOf(user, person, fields);
    const department = unitName(person.department, setup.departments);
    const position = unitName(person.position, setup.positions);
    const phone = phoneOf(person);
    const short = shortNameShown(person);
    return {
      key: person.id,
      lead: fields.avatar ? (
        <PersonAvatar name={person.name} letters={avatarLetters(person.name)} place="row" />
      ) : undefined,
      title: person.name,
      // The name opens the quick view, a drawer from the right.
      onOpen: () => setQuick(person.id),
      subtitle: [short, person.code].filter(Boolean).join(' · '),
      lines: [
        [short, person.code, department, position].filter(Boolean).join(' · '),
        ...(phone ? [phoneShown(phone)] : []),
      ],
      cells: [
        [department, position].filter((unit) => unit !== null),
        phoneShown(phone),
        ...columns.map((field) => ownValueShown(field, person.extra[field.key], language) || '—'),
      ],
      status: may.switch ? (
        <StatusSwitch name={person.name} on={!person.archived} onPress={act(person.id, 'switch')} />
      ) : (
        <StatusBadge status={person.archived ? 'inactive' : 'active'} />
      ),
      quick: [
        ...(may.qr
          ? [
              {
                label: t('person.openQr'),
                icon: <IconQrcode size={ICON_SIZES.button} />,
                onClick: act(person.id, 'qr'),
              },
            ]
          : []),
        ...(may.password
          ? [
              {
                label: t('person.openPassword'),
                icon: <IconLock size={ICON_SIZES.button} />,
                onClick: act(person.id, 'password'),
              },
            ]
          : []),
      ],
      call: callHref(phone),
      menu: [
        {
          label: t('staff.viewQuick'),
          icon: <IconEye size={ICON_SIZES.field} />,
          onClick: () => setQuick(person.id),
        },
        {
          label: t('staff.openProfile'),
          icon: <IconExternalLink size={ICON_SIZES.field} />,
          onClick: () => openPage(person.id),
        },
        ...(may.edit
          ? [
              {
                label: t('staff.editInfo'),
                icon: <IconPencil size={ICON_SIZES.field} />,
                onClick: () => openPage(person.id, true),
              },
            ]
          : []),
        ...(may.code
          ? [
              {
                label: t('person.openCode'),
                icon: <IconId size={ICON_SIZES.field} />,
                onClick: act(person.id, 'code'),
              },
            ]
          : []),
        ...(may.email
          ? [
              {
                label: t(emailActKey(person.email)),
                icon: <IconMail size={ICON_SIZES.field} />,
                onClick: act(person.id, 'email'),
              },
            ]
          : []),
      ],
    };
  };

  /** One person as a phone's list draws them: a picture, the name, the position then the short name in quotes, and the acts a left swipe shows, to whom may. */
  const rowOf = (person: Employee) => {
    const may = actsOf(user, person, fields);
    const call = callHref(phoneOf(person));
    const short = shortNameShown(person);
    return {
      key: person.id,
      lead: fields.avatar ? (
        <PersonAvatar name={person.name} letters={avatarLetters(person.name)} place="list" />
      ) : undefined,
      name: person.name,
      line: [unitName(person.position, setup.positions), short ? `“${short}”` : '']
        .filter(Boolean)
        .join(' · '),
      placeholder: t('staff.noPosition'),
      acts: [
        ...(may.qr
          ? [
              {
                label: t('person.openQr'),
                icon: <IconQrcode size={ICON_SIZES.button} />,
                onClick: act(person.id, 'qr'),
              },
            ]
          : []),
        ...(call
          ? [{ label: t('staff.call'), icon: <IconPhone size={ICON_SIZES.button} />, href: call }]
          : []),
      ],
      onOpen: () => openPage(person.id),
    };
  };

  const unitFilter = (
    label: string,
    all: string,
    key: 'department' | 'position',
    units: StaffSetup['departments'],
    none: string,
  ) => (
    <Select
      {...named(label)}
      searchable
      comboboxProps={IN_BAR}
      value={criteria[key]}
      onChange={(value) => narrow({ [key]: value as string })}
      data={[
        { value: '', label: all },
        ...units.map((unit) => ({ value: unit.id, label: unit.name })),
        // A phone's link reads the same here: someone has none, so "none" is a choice; while it is the chosen value it stays, so the select says what the list is narrowed to.
        ...(lacksUnit(everyone, shownBy, key) || criteria[key] === BLANK
          ? [{ value: BLANK, label: none }]
          : []),
      ]}
    />
  );

  // A column's sort, in the heading's button: one column at a time.
  // An own field's filter, in the heading's button, by its kind: a choice or a text gets the list of
  // values, a date or a number the formula.
  // The empty cell of an own field, as the department's and the position's: "Chưa có <the field's name>" (rule 12).
  const blankOf = (field: CustomField) =>
    t('staff.noValueOf', { field: lowerFirst(field.label[language], language) });
  const filterMenu = (field: CustomField) => {
    const column = field.label[language];
    if (takesValues(field)) {
      const { options, blank } = valueOptions(field, everyone, language);
      return (
        <ColumnMenu
          column={column}
          values={{
            options: [...options, ...(blank ? [{ value: BLANK, label: blankOf(field) }] : [])],
            chosen: criteria.values[field.key] ?? [],
          }}
          onValues={(chosen) =>
            narrow((newest) => ({
              values:
                chosen.length === 0
                  ? without(newest.values, field.key)
                  : { ...newest.values, [field.key]: chosen },
            }))
          }
        />
      );
    }
    return (
      <ColumnMenu
        column={column}
        formula={{
          typed: criteria.formulas[field.key] ?? '',
          kind: field.kind === 'number' ? 'number' : 'date',
          understood: (text) => parseFormula(text, field).ok,
        }}
        onFormula={(typed) =>
          narrow((newest) => ({
            formulas:
              typed === ''
                ? without(newest.formulas, field.key)
                : { ...newest.formulas, [field.key]: typed },
          }))
        }
      />
    );
  };
  // The values chosen for a field in words: a choice's option names, a text as kept, "(Trống)" for the empty cell.
  const valueWords = (field: CustomField, chosen: string[]) =>
    chosen
      .map((value) =>
        value === BLANK
          ? blankOf(field)
          : field.kind === 'choice'
            ? field.options.find((option) => option.value === value)!.label[language]
            : value,
      )
      .join(', ');

  // Nobody yet: the list's heading and filters give way to the empty state, which carries the acts.
  const nobody = loaded.data !== null && everyone.length === 0;
  // From 1200 the table's headings hold the sort and the filters of the company's own fields.
  const wide = useWide();
  const clearAll = () => {
    setTyped('');
    narrow({
      q: '',
      status: 'active',
      department: '',
      position: '',
      values: {},
      formulas: {},
    });
  };
  // On a phone "Bỏ lọc" clears every chip and the search (closing its box), never the status: a status is a view, not a filter.
  const clearNarrowing = () => {
    setTyped('');
    setSearchOpen(false);
    narrow({ q: '', department: '', position: '', values: {}, formulas: {} });
  };
  const add = can(user, 'staff.canCreate') && (
    <ActionButton meaning="main" to={`/staff/new${search}`}>
      {t('staff.add')}
    </ActionButton>
  );
  // The root alone imports staff, as the import page's route checks (case-table row 4), and the button is drawn from a PC's width (`lg`, 75em) by the stylesheet, so no phone or tablet shows it and a PC never sees it appear (no one imports a file from a phone or a tablet; the page itself says so at its address).
  const importFile = user.root && (
    <ActionButton meaning="other" to="/staff/import" visibleFrom="lg">
      {t('staff.import')}
    </ActionButton>
  );

  // Above a phone the box is always shown: its name is shown above it below 1200 and from there only a reader of the screen has it.
  const searchBox = (
    <SearchBox
      label={t('staff.search')}
      hint={t('staff.searchPlaceholder')}
      typed={typed}
      onType={setTyped}
      onSearch={(q) => narrow({ q })}
      clear={t('staff.searchClear')}
    />
  );
  // A choice's drop-down, where the headings have no room (below 1200): its options and the empty cell where someone has one; it takes several, as the heading's list does, and says its "all" while none is chosen.
  const choiceSelect = (field: CustomField) => {
    const chosen = criteria.values[field.key] ?? [];
    const { blank } = valueOptions(field, everyone, language);
    return (
      <MultiSelect
        key={field.key}
        {...named(field.label[language])}
        searchable
        comboboxProps={IN_BAR}
        placeholder={t('staff.filterAllOf', { field: lowerFirst(field.label[language], language) })}
        value={chosen}
        onChange={(values) =>
          narrow((newest) => {
            const { [field.key]: _gone, ...rest } = newest.values;
            return { values: values.length === 0 ? rest : { ...rest, [field.key]: values } };
          })
        }
        data={[
          ...field.options.map((option) => ({
            value: option.value,
            label: option.label[language],
          })),
          ...(blank ? [{ value: BLANK, label: blankOf(field) }] : []),
        ]}
      />
    );
  };
  // The wide row's filters, in the bar's order: status and department stay in the row; the position sits in the row from a PC and in "Thêm" below it; each of the company's choice fields (drawn below a PC only) sits in "Thêm".
  const barFilters: BarFilter[] = [
    {
      key: 'status',
      label: t('staff.status'),
      set: false,
      row: 'always',
      control: (
        <Select
          {...named(t('staff.status'))}
          comboboxProps={IN_BAR}
          value={criteria.status}
          onChange={(value) => narrow({ status: value as Status })}
          data={[
            { value: 'active', label: t('staff.statusActive') },
            { value: 'inactive', label: t('staff.statusInactive') },
            { value: 'all', label: t('staff.statusAll') },
          ]}
        />
      ),
    },
    {
      key: 'department',
      label: t('staff.filterDepartment'),
      set: criteria.department !== '',
      // While the clear button is drawn the row has no room for it at a tablet's width: it sits in "Thêm" there.
      row: 'room',
      control: unitFilter(
        t('staff.filterDepartment'),
        t('staff.filterAllDepartments'),
        'department',
        setup.departments,
        t('staff.noDepartment'),
      ),
    },
    {
      key: 'position',
      label: t('staff.filterPosition'),
      set: criteria.position !== '',
      row: 'wide',
      control: unitFilter(
        t('staff.filterPosition'),
        t('staff.filterAllPositions'),
        'position',
        setup.positions,
        t('staff.noPosition'),
      ),
    },
    ...(wide
      ? []
      : choices.map((field): BarFilter => ({
          key: field.key,
          label: field.label[language],
          set: (criteria.values[field.key] ?? []).length > 0,
          row: 'never',
          control: choiceSelect(field),
        }))),
  ];

  // A phone's filter chips: the department, the position, then each of the company's choice fields shown in the list, then what only a PC's headings can set. A filter with nothing to choose from is not drawn. Each choice's count keeps every other narrowing.
  const [picking, setPicking] = useState<{ key: string; opened: boolean } | null>(null);
  const pickAll = t('staff.pickAll');
  const unitChip = (
    key: 'department' | 'position',
    label: string,
    units: StaffSetup['departments'],
    none: string,
  ): PhoneChip[] => {
    const lacks = lacksUnit(everyone, shownBy, key);
    // A company with no departments (or positions) has no such chip: its sheet would offer only “all” and “none”.
    if (units.length === 0) return [];
    const counts = countsBy(everyone, seen, shownBy, { unit: key });
    const choices = [
      { value: '', label: pickAll, count: counts.all },
      ...[...units]
        .sort((one, other) => inOrder(one.name, other.name))
        .map((unit) => ({ value: unit.id, label: unit.name, count: counts.by[unit.id] ?? 0 })),
      ...(lacks ? [{ value: BLANK, label: none, count: counts.by[BLANK] ?? 0 }] : []),
    ];
    const chosen = criteria[key];
    return [
      {
        key: `unit-${key}`,
        label,
        value:
          chosen === ''
            ? undefined
            : (choices.find((choice) => choice.value === chosen)?.label ?? none),
        choices,
        chosen,
        patch: (value) => ({ [key]: value }),
      },
    ];
  };
  const choiceChip = (field: CustomField): PhoneChip[] => {
    const { options, blank } = valueOptions(field, everyone, language);
    if (options.length === 0 && !blank) return [];
    const counts = countsBy(everyone, seen, shownBy, { field: field.key });
    const chosen = criteria.values[field.key] ?? [];
    return [
      {
        key: `field-${field.key}`,
        label: field.label[language],
        value: chosen.length > 0 ? valueWords(field, chosen) : undefined,
        choices: [
          { value: '', label: pickAll, count: counts.all },
          ...options.map(({ value, label }) => ({ value, label, count: counts.by[value] ?? 0 })),
          ...(blank ? [{ value: BLANK, label: blankOf(field), count: counts.by[BLANK] ?? 0 }] : []),
        ],
        // Two or more chosen on a PC check no row; a pick replaces the set.
        chosen: chosen.length === 0 ? '' : chosen.length === 1 ? chosen[0] : MANY,
        patch: (value) => (newest) => ({
          values:
            value === ''
              ? without(newest.values, field.key)
              : { ...newest.values, [field.key]: [value] },
        }),
      },
    ];
  };
  // A text field's values or a formula, which only a PC's heading can set: a chip that says so, its sheet "all" and that one row, checked.
  const setChip = (field: CustomField): PhoneChip[] => {
    const chosen = field.kind === 'text' ? (criteria.values[field.key] ?? []) : [];
    const typedFormula = criteria.formulas[field.key];
    const words =
      chosen.length > 0
        ? valueWords(field, chosen)
        : typedFormula
          ? `${field.label[language]} ${typedFormula}`
          : '';
    if (!words) return [];
    return [
      {
        key: `set-${field.key}`,
        label: field.label[language],
        value: words,
        choices: [
          { value: '', label: pickAll },
          { value: 'set', label: words },
        ],
        chosen: 'set',
        patch: (value) =>
          value !== ''
            ? null
            : chosen.length > 0
              ? (newest) => ({ values: without(newest.values, field.key) })
              : (newest) => ({ formulas: without(newest.formulas, field.key) }),
      },
    ];
  };
  const sides = countsByStatus(everyone, seen, shownBy);
  // A phone's last chip: the status, working (the default, so it reads its name) or locked (set). Never "all", and "Bỏ lọc" never clears it.
  const statusChip: PhoneChip = {
    key: 'status',
    label: t('staff.status'),
    value: seen.status === 'inactive' ? t('staff.statusInactive') : undefined,
    choices: [
      { value: 'active', label: t('staff.statusActive'), count: sides.active },
      { value: 'inactive', label: t('staff.statusInactive'), count: sides.inactive },
    ],
    chosen: seen.status,
    patch: (value) => ({ status: value as Status }),
  };
  const phoneChips: PhoneChip[] = loaded.data
    ? [
        ...unitChip(
          'department',
          t('staff.filterDepartment'),
          setup.departments,
          t('staff.noDepartment'),
        ),
        ...unitChip('position', t('staff.filterPosition'), setup.positions, t('staff.noPosition')),
        ...choices.flatMap(choiceChip),
        ...columns.filter((field) => field.kind !== 'choice').flatMap(setChip),
      ]
    : [];
  const picked = picking && [...phoneChips, statusChip].find((chip) => chip.key === picking.key);
  const phoneNarrowed =
    phoneChips.some((chip) => chip.value !== undefined) || criteria.q.trim() !== '';
  // Above a phone: the same foot as a phone's, while the search, a department, a position, a value or a formula narrows (never the status or the sort).
  const narrowed =
    criteria.q.trim() !== '' ||
    criteria.department !== '' ||
    criteria.position !== '' ||
    Object.values(criteria.values).some((chosen) => chosen.length > 0) ||
    Object.values(criteria.formulas).some((typed) => typed.trim() !== '');
  // The foot: the shown over everyone in the status chosen (every person under "all").
  const inStatus = everyone.filter(
    (person) => seen.status === 'all' || person.archived === (seen.status === 'inactive'),
  ).length;
  // The groups' rows as far as the phone shows (in the groups' order); a group's header keeps its whole count, and one whose rows all lie past the cut is not drawn yet.
  const groups: RowGroup[] = groupsOf(found, shownBy).flatMap((group, at, all) => {
    const before = all.slice(0, at).reduce((sum, each) => sum + each.people.length, 0);
    const rows = group.people.slice(0, Math.max(0, rowsShown - before));
    return rows.length === 0
      ? []
      : [
          {
            key: group.key,
            title: `${group.name ?? t('staff.noDepartment')} · ${group.people.length}`,
            rows: rows.map(rowOf),
          },
        ];
  });
  const pager = (
    <Pager
      total={people.length}
      page={at}
      pageSize={criteria.size}
      shown={rowsShown}
      onPage={(next) => narrow({ page: next })}
      onSize={(size) => narrow({ size })}
      onMore={() =>
        setMore({
          address: params.toString(),
          count: extra + 1,
        })
      }
    />
  );
  // A pull checks the copy: its mark stays until the check ends. A check that is not a pull (the page's own, on opening) draws none.
  const [pulled, setPulled] = useState(false);
  const refreshing = usePull(() => {
    setPulled(true);
    void loaded.check().finally(() => setPulled(false));
  }, onPhone && !nobody);

  // What a select cannot show, a chip at every width below 1200: more than one value, a text's values, a
  // formula, the sort.
  const extraChips: Chip[] = loaded.data
    ? [
        ...columns.flatMap((field) => {
          const chosen = criteria.values[field.key] ?? [];
          const alone = field.kind === 'choice' && chosen.length === 1;
          return chosen.length > 0 && !alone
            ? [
                {
                  key: `values-${field.key}`,
                  text: valueWords(field, chosen),
                  patch: (newest: Criteria) => ({ values: without(newest.values, field.key) }),
                },
              ]
            : [];
        }),
        ...columns.flatMap((field) => {
          const typed = criteria.formulas[field.key];
          return typed
            ? [
                {
                  key: `formula-${field.key}`,
                  text: `${field.label[language]} ${typed}`,
                  patch: (newest: Criteria) => ({ formulas: without(newest.formulas, field.key) }),
                },
              ]
            : [];
        }),
        ...(criteria.sort
          ? [
              {
                key: 'sort',
                text: t(criteria.sort.down ? 'column.sortedDown' : 'column.sortedUp', {
                  column: t(
                    criteria.sort.by === 'name' ? 'staff.colPerson' : 'staff.colDepartmentPosition',
                  ),
                }),
                patch: { sort: null },
              },
            ]
          : []),
      ]
    : [];
  const pillsOf = (list: Chip[]) => (
    <Pill.Group>
      {list.map(({ key, text, patch }) => (
        <Pill
          key={key}
          withRemoveButton
          onRemove={() => narrow(patch)}
          removeButtonProps={{
            'aria-label': t('staff.filterRemove', { name: text }),
            'aria-hidden': false,
            tabIndex: 0,
          }}
        >
          {text}
        </Pill>
      ))}
    </Pill.Group>
  );
  const copyAge = loaded.checkedAt !== null && (
    <CopyAge
      checkedAt={loaded.checkedAt}
      failed={loaded.checkFailed}
      checking={loaded.checking}
      onRefresh={loaded.refresh}
      quiet={onPhone}
    />
  );
  const summary = t('staff.summary', { working, left: everyone.length - working });
  // A phone's list (the title row, the switch, the chips, the grouped rows) once there are people; before that the page keeps its heading and the empty state's acts.
  const phoneList = onPhone && !nobody;

  const nobodyYet = (
    <PageState
      state="empty"
      title={t('staff.emptyTitle')}
      add={
        <Group gap="xs">
          {importFile}
          {add}
          {user.root && (
            <ActionButton meaning="other" onClick={() => void saveStaffTemplate(setup, language)}>
              {t('staff.template')}
            </ActionButton>
          )}
        </Group>
      }
      hint={
        user.root
          ? {
              text: t('staff.emptyHint'),
              link: t('staff.emptyHintLink'),
              to: '/settings/staff',
            }
          : undefined
      }
    >
      {t('staff.empty')}
    </PageState>
  );
  const noMatch = (
    <PageState
      state="empty"
      add={
        <ActionButton meaning="other" onClick={onPhone ? clearNarrowing : clearAll}>
          {t('staff.filtersClear')}
        </ActionButton>
      }
    >
      {t('staff.noMatch')}
    </PageState>
  );
  // A phone's chosen side with no one on it and nothing narrowing: a plain line, no button (there is nothing to clear).
  const emptySide = (
    <PageState state="empty">
      {t(seen.status === 'inactive' ? 'staff.noLocked' : 'staff.noWorking')}
    </PageState>
  );
  const phoneBody = (
    <Stack gap="xs">
      <PullMark offset={refreshing} checking={pulled} label={t('common.copyRefresh')} />
      <FilterChips
        label={t('staff.filters')}
        clear={
          phoneNarrowed ? { label: t('staff.filtersClear'), onClick: clearNarrowing } : undefined
        }
        chips={[...phoneChips, statusChip].map(({ key, label, value }) => ({
          key,
          label,
          value,
          onClick: () => setPicking({ key, opened: true }),
        }))}
      />
      {people.length === 0 ? (
        phoneNarrowed ? (
          noMatch
        ) : (
          emptySide
        )
      ) : (
        <GroupedList
          groups={groups}
          foot={
            phoneNarrowed ? (
              <>
                <span>{t('staff.shownOf', { shown: people.length, total: inStatus })}</span>
                <ActionButton meaning="quiet" onClick={clearNarrowing}>
                  {t('staff.filtersClear')}
                </ActionButton>
              </>
            ) : undefined
          }
        />
      )}
      {pager}
      {copyAge}
      {picked && picking && (
        <PickerSheet
          opened={picking.opened}
          onClose={() => setPicking({ ...picking, opened: false })}
          title={picked.label}
          choices={picked.choices}
          chosen={picked.chosen}
          onPick={(value) => {
            const patch = picked.patch(value);
            if (patch) narrow(patch);
            setPicking({ ...picking, opened: false });
          }}
        />
      )}
    </Stack>
  );

  return (
    <PageShell
      title={t('staff.title')}
      subtitle={loaded.data && !nobody && !onPhone ? summary : undefined}
      status={loaded.status}
      onRetry={loaded.reload}
      head={
        phoneList ? (
          <ListHead
            title={t('staff.title')}
            searching={searching}
            onSearching={setSearchOpen}
            typed={typed}
            onType={setTyped}
            onSearch={(q) => narrow({ q })}
            words={{
              open: t('staff.searchOpen'),
              box: t('staff.search'),
              hint: t('staff.searchPlaceholder'),
              cancel: t('parts.cancel'),
            }}
            add={add ? { label: t('staff.add'), to: `/staff/new${search}` } : undefined}
          />
        ) : undefined
      }
      actions={
        <ActionRow>
          {copyAge}
          {!nobody && importFile}
          {!nobody && add}
        </ActionRow>
      }
    >
      {typeof deleted === 'string' && (
        <FormMessage kind="saved">{t('staff.deleted', { name: deleted })}</FormMessage>
      )}
      {phoneList ? (
        phoneBody
      ) : (
        <>
          {!nobody && (
            <Stack gap="xs">
              <FilterBar
                search={searchBox}
                filters={barFilters}
                clear={narrowed ? clearNarrowing : undefined}
              />
              {!wide && extraChips.length > 0 && pillsOf(extraChips)}
            </Stack>
          )}
          {nobody ? (
            nobodyYet
          ) : people.length === 0 ? (
            noMatch
          ) : (
            <RecordList
              storeAs={columnsKey('staff')}
              words={{
                person: t('staff.colPerson'),
                status: t('staff.colStatus'),
                acts: t('staff.colActs'),
                menu: t('person.moreActs'),
                call: t('staff.call'),
              }}
              personControl={
                <ColumnMenu
                  column={t('staff.colPerson')}
                  sort={criteria.sort?.by === 'name' ? (criteria.sort.down ? 'down' : 'up') : null}
                  onSort={(next) =>
                    narrow({ sort: next === null ? null : { by: 'name', down: next === 'down' } })
                  }
                />
              }
              columns={[
                {
                  id: 'unit',
                  heading: t('staff.colDepartmentPosition'),
                  width: 130,
                  least: 110,
                  control: (
                    <ColumnMenu
                      column={t('staff.colDepartmentPosition')}
                      sort={
                        criteria.sort?.by === 'unit' ? (criteria.sort.down ? 'down' : 'up') : null
                      }
                      onSort={(next) =>
                        narrow({
                          sort: next === null ? null : { by: 'unit', down: next === 'down' },
                        })
                      }
                    />
                  ),
                },
                { id: 'phone', heading: t('staff.colPhone'), oneLine: true, width: 115 },
                ...columns.map((field) => ({
                  id: `field-${field.key}`,
                  heading: field.label[language],
                  // The company's own columns give way: the room the fixed ones leave at 1200, shared, never under 80.
                  width: Math.max(CUSTOM_LEAST, Math.floor(CUSTOM_ROOM / columns.length)),
                  least: CUSTOM_LEAST,
                  give: true,
                  control: filterMenu(field),
                })),
              ]}
              items={pageOfPeople.map(itemOf)}
              foot={
                narrowed ? (
                  <>
                    <Text {...TYPE.caption} fw={WEIGHTS.label}>
                      {t('staff.shownOf', { shown: people.length, total: inStatus })}
                    </Text>
                    <ActionButton meaning="quiet" onClick={clearNarrowing}>
                      {t('staff.filtersClear')}
                    </ActionButton>
                  </>
                ) : undefined
              }
              note={[
                narrowed
                  ? t('staff.noteOpen')
                  : t('staff.noteShown', { shown: people.length, total: inStatus }),
                ...(criteria.status === 'all' ? [t('staff.noteLeftLast')] : []),
              ]}
            />
          )}
          {!nobody && people.length > 0 && pager}
        </>
      )}
      {shown && (
        <QuickView
          page={page}
          doc={shown}
          setup={setup}
          onClose={() => setQuick(null)}
          onAct={(act) => {
            setQuick(null);
            if (act === 'open') openPage(shown.employee.id);
            else if (act === 'edit') openPage(shown.employee.id, true);
            else setDialog({ act, id: shown.employee.id });
          }}
        />
      )}
      {adding && <AddPersonDialog page={page} onClose={() => void navigate(`/staff${search}`)} />}
      {asked && (
        <>
          {asked.act === 'password' && (
            <PasswordDialog
              page={page}
              person={asked.doc.employee}
              onClose={() => setDialog(null)}
              onGiven={() => undefined}
            />
          )}
          {asked.act === 'qr' && (
            <QrDialog page={page} person={asked.doc.employee} onClose={() => setDialog(null)} />
          )}
          {asked.act === 'code' && (
            <CodeDialog
              page={page}
              person={asked.doc.employee}
              version={asked.doc.version}
              holderOf={(code) => everyone.find((one) => one.code === code)?.name ?? null}
              onClose={() => setDialog(null)}
              onChanged={(next) => putDoc(client, 'staff', next)}
              onConflict={() => void loaded.check()}
            />
          )}
          {asked.act === 'email' && (
            <EmailDialog
              page={page}
              person={asked.doc.employee}
              version={asked.doc.version}
              onClose={() => setDialog(null)}
              onChanged={(next) => putDoc(client, 'staff', next)}
              onConflict={() => void loaded.check()}
            />
          )}
          {asked.act === 'switch' && (
            <SwitchOffDialog
              page={page}
              person={asked.doc.employee}
              version={asked.doc.version}
              back={asked.doc.employee.archived}
              onClose={() => setDialog(null)}
              onDone={(next) => putDoc(client, 'staff', next)}
              onConflict={() => void loaded.check()}
            />
          )}
        </>
      )}
    </PageShell>
  );
}

/** Adding a person, from the address `/staff/new`: the list with the add dialog open over it, so a link keeps working and closing the dialog returns to the list as it was narrowed. Someone who may add but not see the staff gets the dialog over an empty page, which they leave for the first page they have. */
export function StaffAddPage(page: PageProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  if (can(page.user, 'staff.canView')) return <StaffListPage {...page} adding />;
  return (
    <PageShell title={t('staff.title')} status="ready">
      <AddPersonDialog page={page} onClose={() => void navigate('/')} />
    </PageShell>
  );
}
