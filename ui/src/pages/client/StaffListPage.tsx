import {
  can,
  type CustomField,
  avatarLetters,
  type Employee,
  type EmployeeDoc,
  type Language,
  type StaffSetup,
  staffConfig,
  phoneShown,
  withColourSlots,
} from '@credo/shared';
import { MultiSelect, Select, Stack } from '@mantine/core';
import { useWide } from '../../useWide';
import { usePhone } from '../../usePhone';
import { ColumnMenu } from '../../components/molecules/ColumnMenu';
import { RemovableChips } from '../../components/atoms/RemovableChips';
import { ActionRow } from '../../components/atoms/ActionRow';
import { FormMessage } from '../../components/molecules/FormMessage';
import { StaffAge, StaffFoot, StaffNobody, StaffNoMatch, StaffSide } from './StaffStates';
import { FilterDrawer, type FilterChoice } from '../../components/organisms/FilterDrawer';
import type { BarFilter } from '../../components/molecules/FilterBar';
import { ListTitleRow } from '../../components/organisms/ListTitleRow';
import {
  RecordList,
  type RecordGroup,
  type RecordItem,
} from '../../components/organisms/RecordList';
import {
  IconEye,
  IconId,
  IconKey,
  IconLock,
  IconLockOpen,
  IconMail,
  IconPencil,
  IconPhone,
  IconQrcode,
  IconUser,
  IconExternalLink,
} from '@tabler/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';
import { PageShell } from '../../parts/PageShell';
import { CopyAge } from '../../parts/CopyAge';
import type { PageProps } from '../../page';
import { putDoc, useCopy } from '../../copies';
import { AddPersonDialog } from '../../parts/AddPersonDialog';
import { PersonActDialog } from '../../parts/PersonActDialog';
import { QuickView } from '../../parts/QuickView';
import { actsOf, type PersonAct } from '../../staffActs';
import { usePullMark } from '../../usePull';
import { saveStaffTemplate } from '../../staffTemplate';
import { ownValueShown } from '../../ownValue';
import { ValueBadge } from '../../components/atoms/ValueBadge';
import { inOrder } from '../../order';
import { callHref, departmentOf, phoneOf, shortNameShown, unitName } from '../../staffNames';
import {
  BLANK,
  type Criteria,
  criteriaOf,
  known,
  lacksUnit,
  lowerFirst,
  matches,
  ordered,
  paramsOf,
  carriesState,
  stateOf,
  type Status,
  takesValues,
  valueOptions,
} from '../../staffFilter';
import { pageOfRows } from '../../paging';
import { useListNarrowing } from '../../parts/ListNarrowing';
import { useListState, type ListPatch } from '../../useListState';
import { parseFormula } from '../../formula';
import { ICON_SIZES } from '../../design-system/tokens';
import { emailActKey } from '../../emailAct';
import { ActionButton } from '../../components/atoms/ActionButton';
import { UnitLine, UnitWords } from '../../components/atoms/UnitWords';
import { PersonAvatar } from '../../components/atoms/PersonAvatar';
import { StatusBadge } from '../../components/atoms/StatusBadge';
import { StatusSwitch } from '../../components/atoms/StatusSwitch';

/** A filter's name: only its accessible name, as the old app's one-line filters show the value alone (a phone draws none of these). */
const named = (label: string) => ({ 'aria-label': label });

// The company's own columns share what the fixed ones leave of the narrowest PC's table (1200 px, the side menu open: about 920), and never go under this.
const CUSTOM_ROOM = 200;
const CUSTOM_LEAST = 80;
/** The select's value for a set it cannot name: two or more values chosen. */
const MANY = '\u0000many';

/** A filter's drop-down is drawn inside the "More" popover below a PC, so its list is drawn there too: a press on an option is no press outside the popover. */
const IN_BAR = { withinPortal: false };

/** A narrowing of the staff list. */
type Patch = ListPatch<Criteria>;

/** A chip of the tablet’s row under the selects: what it says and the criteria that take it away. */
type Chip = { key: string; text: string; patch: Patch };

/** A phone’s filter: its name, its choice’s words once one is set, and its section of the filter drawer. */
type PhoneChip = {
  key: string;
  label: string;
  value?: string;
  choices: FilterChoice[];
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

/** The staff, in the given-name order with no sort chosen, narrowed by what the address holds: typed words,
 * a department, a position, a status, and the company's choice fields. Names
 * come from the staff setup as it stands, so a rename follows each person. */
export function StaffListPage({ adding = false, ...page }: PageProps & { adding?: boolean }) {
  const { user } = page;
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const loaded = useCopy('staff', page);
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
  const state = useListState<Criteria>({
    keep: page.lists,
    list: 'staff',
    criteriaOf,
    paramsOf,
    carriesState,
    stateOf,
    shown: (read) => (loaded.data ? known(read, setup, columns) : read),
  });
  const { criteria, narrow, rowsShown } = state;
  // The table's column widths this device kept (read by the table when it is drawn).
  const widthKeep = page.columnWidths?.('staff');
  // In the given-name order with no sort chosen, or the column sorted (ties in the given-name order); under "all" the people
  // who left come last, each group in that order.
  const shownBy = { setup, language, columns };
  // On a phone the list is two sides, working and locked; a PC's "all" in the address reads as working there, the address left as it is.
  const onPhone = usePhone();
  const seen: Criteria =
    onPhone && criteria.status === 'all' ? { ...criteria, status: 'active' } : criteria;
  const found = everyone.filter((person) => matches(person, seen, shownBy));
  const people = ordered(found, criteria, shownBy);
  // From a tablet's width a page of `size` rows, a page past the last read as the last; on a phone the first rows, more at each press of "more".
  const { page: at, rows: pageOfPeople } = pageOfRows(people, criteria.page, criteria.size);

  const client = useQueryClient();
  const navigate = useNavigate();
  // The quick view open (a person's id) and the dialog an act opened over the list: which act, on whom.
  const [quick, setQuick] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ act: PersonAct; id: string } | null>(null);
  const shown = docs.find((doc) => doc.employee.id === quick);
  const askedDoc = docs.find((doc) => doc.employee.id === dialog?.id);
  const asked = dialog && askedDoc ? { ...dialog, doc: askedDoc } : null;
  // A person who leaves the copy (deleted elsewhere) takes their open quick view and dialog with them: neither finds a document to draw.
  const openPage = (id: string, edit?: boolean) =>
    void navigate(`/staff/${id}`, { state: { list: search, ...(edit ? { edit: true } : {}) } });

  const act = (id: string, what: PersonAct) => () => setDialog({ act: what, id });

  /** One person as the list draws them: the acts shown to whom may do them, as the server lets. */
  const itemOf = (person: Employee): RecordItem => {
    const may = actsOf(user, person, fields);
    const department = departmentOf(person.department, setup.departments);
    const position = unitName(person.position, setup.positions);
    const phone = phoneOf(person);
    const short = shortNameShown(person);
    const call = callHref(phone);
    return {
      key: person.id,
      lead: fields.avatar ? (
        <PersonAvatar
          name={person.name}
          letters={avatarLetters(person.name)}
          slot={department?.slot ?? null}
          locked={person.archived}
          place="row"
        />
      ) : undefined,
      title: person.name,
      // The name opens the quick view, a drawer from the right.
      onOpen: () => setQuick(person.id),
      subtitle: [short, person.code].filter(Boolean).join(' · '),
      head: (
        <UnitLine
          text={[short, person.code].filter(Boolean).join(' · ')}
          department={department?.name ?? null}
          slot={department?.slot}
          position={position}
          locked={person.archived}
        />
      ),
      lines: [
        [short, person.code, department?.name, position].filter(Boolean).join(' · '),
        ...(phone ? [phoneShown(phone)] : []),
      ],
      cells: [
        <UnitWords
          key="units"
          department={department?.name ?? null}
          slot={department?.slot}
          position={position}
          locked={person.archived}
        />,
        phoneShown(phone),
        ...columns.map((field) => {
          const shown = ownValueShown(field, person.extra[field.key], language);
          return field.kind === 'choice' && shown ? <ValueBadge value={shown} /> : shown || '—';
        }),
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
                icon: <IconKey size={ICON_SIZES.button} />,
                onClick: act(person.id, 'password'),
              },
            ]
          : []),
      ],
      call,
      row: {
        lead: fields.avatar ? (
          <PersonAvatar
            name={person.name}
            letters={avatarLetters(person.name)}
            slot={department?.slot ?? null}
            locked={person.archived}
            place="list"
          />
        ) : undefined,
        // The department in its colour's words, then the position in grey ones; a missing position draws nothing.
        line: (
          <UnitWords
            department={department?.name ?? null}
            slot={department?.slot}
            position={position}
            locked={person.archived}
          />
        ),
        // The locked side says so on each row, in a search too: the working side is the default and needs no tag.
        tag: person.archived ? <StatusBadge status="inactive" /> : undefined,
        dim: person.archived,
        // The phone's row opens the person's page, and a left swipe shows the acts to whom may.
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
        // The action icon's sheet: the person page's acts with the same rights (the profile, the edit, the QR, the password, the call), the lock (or the unlock) last, a danger. Each opens as on the person's page: the dialogs here, the edit on the page.
        menu: [
          {
            label: t('staff.openProfile'),
            icon: <IconUser size={ICON_SIZES.field} />,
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
          ...(may.qr
            ? [
                {
                  label: t('person.openQr'),
                  icon: <IconQrcode size={ICON_SIZES.field} />,
                  onClick: act(person.id, 'qr'),
                },
              ]
            : []),
          ...(may.password
            ? [
                {
                  label: t('person.openPassword'),
                  icon: <IconKey size={ICON_SIZES.field} />,
                  onClick: act(person.id, 'password'),
                },
              ]
            : []),
          ...(call
            ? [
                {
                  label: t('staff.call'),
                  icon: <IconPhone size={ICON_SIZES.field} />,
                  onClick: () => window.location.assign(call),
                },
              ]
            : []),
          ...(may.switch
            ? [
                {
                  label: t(person.archived ? 'person.switchOn' : 'person.switchOff'),
                  icon: person.archived ? (
                    <IconLockOpen size={ICON_SIZES.field} />
                  ) : (
                    <IconLock size={ICON_SIZES.field} />
                  ),
                  onClick: act(person.id, 'switch'),
                  danger: !person.archived,
                },
              ]
            : []),
        ],
        onOpen: () => openPage(person.id),
      },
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

  // The empty cell of an own field, as the department's and the position's: "Chưa có <the field's name>" (rule 12).
  const blankOf = (field: CustomField) =>
    t('staff.noValueOf', { field: lowerFirst(field.label[language], language) });
  // An own field's filter, in the heading's button, by its kind: a choice or a text gets the list of
  // values, a date or a number the formula.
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
  // Above a phone: the clear button by the filters is drawn while the search, a department, a position, a value or a formula narrows (never the status or the sort).
  const narrowed =
    criteria.q.trim() !== '' ||
    criteria.department !== '' ||
    criteria.position !== '' ||
    Object.values(criteria.values).some((chosen) => chosen.length > 0) ||
    Object.values(criteria.formulas).some((typed) => typed.trim() !== '');
  // "Bỏ lọc", the bar's and the no-match page's alike, clears every chip and the search (closing its box on a phone), never the status: a status is a view, not a filter.
  const narrowing = useListNarrowing({
    list: state,
    words: {
      search: t('staff.search'),
      hint: t('staff.searchPlaceholder'),
      searchClear: t('staff.searchClear'),
      clear: t('staff.filtersClear'),
      noMatch: t('staff.noMatch'),
    },
    phone: onPhone,
    narrowed,
    alsoCleared: { department: '', position: '', values: {}, formulas: {} },
    quietClear: onPhone,
  });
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
        // "All …" is the box's value, in the text's colour as the department's and position's are, not a grey hint.
        styles={{ input: { '--input-placeholder-color': 'var(--credo-text)' } }}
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
      // The row has no room for it at a tablet's width (768 px): it sits in "Thêm" below a PC, in the row from 1200.
      row: 'wide',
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

  // A phone's filter chips: the department, the position, then each of the company's choice fields shown in the list, then what only a PC's headings can set. A filter with nothing to choose from is not drawn.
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
    const choices = [
      { value: '', label: pickAll },
      ...withColourSlots(units)
        .sort((one, other) => inOrder(one.name, other.name))
        .map((unit) => ({
          value: unit.id,
          label: unit.name,
          ...(key === 'department' ? { slot: unit.colourSlot } : {}),
        })),
      ...(lacks || criteria[key] === BLANK ? [{ value: BLANK, label: none }] : []),
    ];
    const chosen = criteria[key];
    return [
      {
        key: `unit-${key}`,
        label,
        value:
          chosen === ''
            ? undefined
            : // The page drops a department or position since removed, so the chosen one is always a choice.
              choices.find((choice) => choice.value === chosen)!.label,
        choices,
        chosen,
        patch: (value) => ({ [key]: value }),
      },
    ];
  };
  const choiceChip = (field: CustomField): PhoneChip[] => {
    const { options, blank } = valueOptions(field, everyone, language);
    if (options.length === 0 && !blank) return [];
    const chosen = criteria.values[field.key] ?? [];
    return [
      {
        key: `field-${field.key}`,
        label: field.label[language],
        value: chosen.length > 0 ? valueWords(field, chosen) : undefined,
        choices: [
          { value: '', label: pickAll },
          ...options.map(({ value, label }) => ({ value, label })),
          ...(blank ? [{ value: BLANK, label: blankOf(field) }] : []),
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
        patch: () =>
          chosen.length > 0
            ? (newest) => ({ values: without(newest.values, field.key) })
            : (newest) => ({ formulas: without(newest.formulas, field.key) }),
      },
    ];
  };
  // A phone's last chip: the status, working (the default, so it reads its name) or locked (set). Never "all", and "Bỏ lọc" never clears it.
  const statusChip: PhoneChip = {
    key: 'status',
    label: t('staff.status'),
    value: seen.status === 'inactive' ? t('staff.statusInactive') : undefined,
    choices: [
      { value: 'active', label: t('staff.statusActive') },
      { value: 'inactive', label: t('staff.statusInactive') },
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
  // The filters the drawer holds, in the chips' order and the status last; a draft is the key chosen of each, and applying it writes every filter that moved in one narrowing.
  const drawerChips = [...phoneChips, statusChip];
  const patchOf =
    (draft: Record<string, string>): ((newest: Criteria) => Partial<Criteria>) =>
    (newest) =>
      drawerChips.reduce<Partial<Criteria>>((made, chip) => {
        // A filter that appeared while the drawer was open has no key in the draft: it is left as it is.
        const patch =
          !(chip.key in draft) || draft[chip.key] === chip.chosen
            ? null
            : chip.patch(draft[chip.key]);
        return patch
          ? { ...made, ...(typeof patch === 'function' ? patch({ ...newest, ...made }) : patch) }
          : made;
      }, {});
  const keptBy = (draft: Record<string, string>) => {
    const patch = patchOf(draft);
    const next = { ...seen, ...patch(seen) };
    return everyone.filter((person) => matches(person, next, shownBy)).length;
  };
  // Filters set now: each chip with a value, and the locked side (the working side is the default).
  const filtersSet = drawerChips.filter((chip) => chip.value !== undefined).length;
  const filtersNarrow = phoneChips.some((chip) => chip.value !== undefined);
  const phoneNarrowed = filtersNarrow || criteria.q.trim() !== '';
  // A phone's search finds no one on the side shown: how many it finds on the other side, same search and filters.
  const otherSide = seen.status === 'inactive' ? 'active' : 'inactive';
  const otherCount =
    onPhone && people.length === 0 && criteria.q.trim() !== ''
      ? everyone.filter((person) => matches(person, { ...seen, status: otherSide }, shownBy)).length
      : 0;
  // A phone's one list, no group heads: the people in the list's sort as far as the phone shows, more at each press of "more".
  const phonePeople = people.slice(0, rowsShown);
  const groups: RecordGroup[] = [{ key: 'all', keys: phonePeople.map(({ id }) => id) }];
  const pager = narrowing.pager(people.length, at);
  // A pull checks the copy: its mark stays until the check ends. A check that is not a pull (the page's own, on opening) draws none.
  const pullMark = usePullMark(() => loaded.check(), onPhone && !nobody, t('common.copyRefresh'));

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
    <RemovableChips
      chips={list.map(({ key, text }) => ({
        key,
        text,
        removeLabel: t('staff.filterRemove', { name: text }),
      }))}
      onRemove={(key) => {
        for (const chip of list.filter((each) => each.key === key)) narrow(chip.patch);
      }}
    />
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
  // A phone's list (the title row, the search and the filter drawer, the rows) once there are people; before that the page keeps its heading and the empty state's acts.
  const phoneList = onPhone && !nobody;

  // A phone draws the calm look on every part it shares with the other lists.
  const look = onPhone ? ('calm' as const) : undefined;
  const nobodyYet = (
    <StaffNobody
      phone={onPhone}
      add={add}
      addTo={`/staff/new${search}`}
      importFile={importFile}
      template={
        user.root && (
          <ActionButton meaning="other" onClick={() => void saveStaffTemplate(setup, language)}>
            {t('staff.template')}
          </ActionButton>
        )
      }
      hint={
        user.root && page.staffSetupShown !== false
          ? {
              text: t('staff.emptyHint'),
              link: t('staff.emptyHintLink'),
              to: '/settings/staff',
            }
          : undefined
      }
    />
  );
  // A chosen side with no one on it and nothing narrowing, and a phone's nothing found.
  const emptySide = (
    <StaffSide phone={onPhone}>
      {t(seen.status === 'inactive' ? 'staff.noLocked' : 'staff.noWorking')}
    </StaffSide>
  );
  // The list at every width: a phone's plain rows in one group, a tablet's rows or a table of the page.
  const records = (
    <RecordList
      widths={widthKeep?.widths}
      onWidths={widthKeep?.keep}
      words={{
        name: t('staff.colPerson'),
        status: t('staff.colStatus'),
        acts: t('staff.colActs'),
        menu: t('person.moreActs'),
        call: t('staff.call'),
      }}
      nameControl={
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
              sort={criteria.sort?.by === 'unit' ? (criteria.sort.down ? 'down' : 'up') : null}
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
      items={phoneList ? phonePeople.map(itemOf) : pageOfPeople.map(itemOf)}
      groups={phoneList ? groups : undefined}
      look={look}
      note={!phoneList && criteria.status === 'all' ? [t('staff.noteLeftLast')] : []}
    />
  );
  const phoneBody = (
    <Stack gap={0}>
      {pullMark}
      <FilterDrawer
        words={{
          button: t('staff.filterButton'),
          title: t('staff.filterDrawerTitle'),
          clear: t('staff.filtersClear'),
          show: (count) => t('staff.filterShow', { count }),
          none: t('staff.filterNone'),
          close: t('parts.close'),
        }}
        groups={drawerChips.map(({ key, label, choices, chosen }) => ({
          key,
          label,
          choices,
          chosen,
          reset: key === 'status' ? undefined : '',
        }))}
        set={filtersSet}
        lead={narrowing.searchBox}
        countOf={keptBy}
        onApply={(draft) => narrow(patchOf(draft))}
      />
      {people.length === 0 ? (
        phoneNarrowed ? (
          <StaffNoMatch
            search={criteria.q.trim()}
            filtered={filtersNarrow}
            other={otherCount > 0 ? { side: otherSide, count: otherCount } : undefined}
            onShowOther={() => narrow({ status: otherSide })}
            onClearSearch={narrowing.clearSearch}
            onClear={narrowing.clear}
          />
        ) : (
          emptySide
        )
      ) : (
        records
      )}
      {rowsShown < people.length ? <StaffFoot>{pager}</StaffFoot> : null}
      {copyAge && (rowsShown < people.length ? copyAge : <StaffAge>{copyAge}</StaffAge>)}
    </Stack>
  );

  return (
    <PageShell
      title={t('staff.title')}
      status={loaded.status}
      onRetry={loaded.reload}
      head={
        onPhone ? (
          <ListTitleRow
            title={t('staff.title')}
            add={add ? { label: t('staff.add'), to: `/staff/new${search}` } : undefined}
            look={look}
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
              {narrowing.bar(barFilters)}
              {!wide && extraChips.length > 0 && pillsOf(extraChips)}
            </Stack>
          )}
          {nobody ? (
            <>
              {nobodyYet}
              {onPhone && copyAge}
            </>
          ) : people.length === 0 ? (
            narrowed ? (
              narrowing.noMatch
            ) : (
              emptySide
            )
          ) : (
            records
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
        <PersonActDialog
          act={asked.act}
          doc={asked.doc}
          page={page}
          holderOf={(code) => everyone.find((one) => one.code === code)?.name ?? null}
          onClose={() => setDialog(null)}
          onChanged={(_, next) => putDoc(client, 'staff', next)}
          onConflict={() => void loaded.check()}
          onGiven={() => undefined}
        />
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
