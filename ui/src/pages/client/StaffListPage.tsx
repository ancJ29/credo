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
import { Group, NativeSelect, Pill, Stack, Text, TextInput } from '@mantine/core';
import { useWide } from '../../useWide';
import { usePhone } from '../../usePhone';
import { ColumnMenu } from '../../components/molecules/ColumnMenu';
import { ActionRow } from '../../components/atoms/ActionRow';
import { FormMessage } from '../../components/molecules/FormMessage';
import { PageState } from '../../components/organisms/PageState';
import { FilterSheet } from '../../components/organisms/FilterSheet';
import { RecordList, type RecordItem } from '../../components/organisms/RecordList';
import {
  IconAdjustmentsHorizontal,
  IconEye,
  IconId,
  IconLock,
  IconMail,
  IconPencil,
  IconPlus,
  IconQrcode,
  IconSearch,
  IconExternalLink,
} from '@tabler/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { PageShell } from '../../parts/PageShell';
import classes from './staffList.module.css';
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
import { saveStaffTemplate } from '../../staffTemplate';
import { ownValueShown } from '../../ownValue';
import { phoneOf, phoneShown, shortNameShown, unitName } from '../../staffNames';
import {
  BLANK,
  type Criteria,
  criteriaOf,
  known,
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
import { ICON_SIZES, TYPE } from '../../design-system/tokens';
import { ActionButton } from '../../components/atoms/ActionButton';
import { PersonAvatar } from '../../components/atoms/PersonAvatar';
import { StatusBadge } from '../../components/atoms/StatusBadge';
import { StatusSwitch } from '../../components/atoms/StatusSwitch';

/** A filter's name: shown above it on a phone, and from `sm` up only the accessible name, as the old
 * app's one-line filters show the value alone. */
const named = (label: string) => ({
  label,
  'aria-label': label,
  labelProps: { hiddenFrom: 'sm' },
});

/** The select's value for a set it cannot name: two or more values chosen. */
const MANY = '\u0000many';

/** A chip: what it says and the criteria that take it away. */
type Chip = { key: string; text: string; patch: Partial<Criteria> };

/** A record's entry less a key. */
const without = <T,>(record: Record<string, T>, key: string) =>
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
  const composing = useRef(false);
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
  const narrow = (next: Partial<Criteria>) => {
    const base = written.current.at(-1)?.criteria ?? criteria;
    const made = { ...base, ...next };
    const address = paramsOf(made);
    written.current.push({ address: address.toString(), criteria: made });
    setParams(address, { replace: true });
  };
  // In the order the BFF answers, which is code order, or the column sorted; under "all" the people
  // who left come last, each group in that order.
  const shownBy = { setup, language, columns };
  const found = everyone.filter((person) => matches(person, criteria, shownBy));
  const people = ordered(found, criteria, shownBy);
  const working = everyone.filter((person) => !person.archived).length;

  // On a phone the selects sit in a sheet and a card goes to the person's page.
  const onPhone = usePhone();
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
  // A person who leaves the copy (deleted elsewhere) takes their open quick view and dialog with them.
  useEffect(() => {
    if (quick !== null && !shown) setQuick(null);
    if (dialog !== null && !askedDoc) setDialog(null);
  }, [quick, shown, dialog, askedDoc]);
  const openPage = (id: string, edit?: boolean) =>
    void navigate(`/staff/${id}`, { state: { list: search, ...(edit ? { edit: true } : {}) } });

  /** One person as the list draws them: the acts shown to whom may do them, as the server lets. */
  const itemOf = (person: Employee): RecordItem => {
    const may = actsOf(user, person, fields);
    const department = unitName(person.department, setup.departments);
    const position = unitName(person.position, setup.positions);
    const phone = phoneOf(person);
    const short = shortNameShown(person);
    const act = (what: 'password' | 'qr' | 'code' | 'email' | 'switch') => () =>
      setDialog({ act: what, id: person.id });
    return {
      key: person.id,
      lead: fields.avatar ? (
        <PersonAvatar
          name={person.name}
          letters={avatarLetters(person.name, person.shortName)}
          place="row"
        />
      ) : undefined,
      title: person.name,
      // On a phone the card goes to the person's page; from a tablet up the name opens the quick view, a drawer from the right.
      onOpen: onPhone ? () => openPage(person.id) : () => setQuick(person.id),
      subtitle: [short, person.code].filter(Boolean).join(' · '),
      lines: [
        [short, person.code, department, position].filter(Boolean).join(' · '),
        ...(phone ? [phoneShown(phone)] : []),
      ],
      // The phone's card: no code, one act (the QR code for whom may show it, else the call where a number is on file), and for a person who left the chip in its place.
      card: {
        line: [short, department, position].filter(Boolean).join(' · '),
        act: may.qr
          ? {
              label: t('person.openQr'),
              icon: <IconQrcode size={ICON_SIZES.button} />,
              onClick: act('qr'),
            }
          : undefined,
        call: phone ? `tel:${phone.replace(/[\s.-]/g, '')}` : undefined,
        flag: person.archived ? <StatusBadge status="inactive" /> : undefined,
      },
      cells: [
        [department, position].filter((unit) => unit !== null),
        phoneShown(phone),
        ...columns.map((field) => ownValueShown(field, person.extra[field.key], language) || '—'),
      ],
      status: may.switch ? (
        <StatusSwitch name={person.name} on={!person.archived} onPress={act('switch')} />
      ) : (
        <StatusBadge status={person.archived ? 'inactive' : 'active'} />
      ),
      quick: [
        ...(may.qr
          ? [
              {
                label: t('person.openQr'),
                icon: <IconQrcode size={ICON_SIZES.button} />,
                onClick: act('qr'),
              },
            ]
          : []),
        ...(may.password
          ? [
              {
                label: t('person.openPassword'),
                icon: <IconLock size={ICON_SIZES.button} />,
                onClick: act('password'),
              },
            ]
          : []),
      ],
      call: phone ? `tel:${phone.replace(/[\s.-]/g, '')}` : undefined,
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
                onClick: act('code'),
              },
            ]
          : []),
        ...(may.email
          ? [
              {
                label: t('person.emailOpen'),
                icon: <IconMail size={ICON_SIZES.field} />,
                onClick: act('email'),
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
  ) => (
    <NativeSelect
      {...named(label)}
      value={criteria[key]}
      onChange={(event) => narrow({ [key]: event.currentTarget.value })}
      data={[
        { value: '', label: all },
        ...units.map((unit) => ({ value: unit.id, label: unit.name })),
      ]}
    />
  );

  // A column's sort, in the heading's button: one column at a time.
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
            options: [...options, ...(blank ? [{ value: BLANK, label: t('column.blank') }] : [])],
            chosen: criteria.values[field.key] ?? [],
          }}
          onValues={(chosen) =>
            narrow({
              values:
                chosen.length === 0
                  ? without(criteria.values, field.key)
                  : { ...criteria.values, [field.key]: chosen },
            })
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
          narrow({
            formulas:
              typed === ''
                ? without(criteria.formulas, field.key)
                : { ...criteria.formulas, [field.key]: typed },
          })
        }
      />
    );
  };
  // The values chosen for a field in words: a choice's option names, a text as kept, "(Trống)" for the empty cell.
  const valueWords = (field: CustomField, chosen: string[]) =>
    chosen
      .map((value) =>
        value === BLANK
          ? t('column.blank')
          : field.kind === 'choice'
            ? field.options.find((option) => option.value === value)!.label[language]
            : value,
      )
      .join(', ');

  // Nobody yet: the list's heading and filters give way to the empty state, which carries the acts.
  const nobody = loaded.data !== null && everyone.length === 0;
  // On a phone the selects fold under one row that says how many are set, so the first person shows on the first screen.
  const filtersSet =
    Number(criteria.status !== 'active') +
    Number(criteria.department !== '') +
    Number(criteria.position !== '') +
    Object.values(criteria.values).filter((chosen) => chosen.length > 0).length +
    Object.keys(criteria.formulas).length;
  const [filtersOpen, setFiltersOpen] = useState(false);
  // From 1200 the table's headings hold the sort and the filters of the company's own fields.
  const wide = useWide();
  // Every filter, the headings' too; the sort stays.
  const clearFilters = () =>
    narrow({ status: 'active', department: '', position: '', values: {}, formulas: {} });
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
  const add = can(user, 'staff.canCreate') && (
    <ActionButton
      meaning="main"
      to={`/staff/new${search}`}
      icon={onPhone ? <IconPlus size={ICON_SIZES.button} /> : undefined}
    >
      {t('staff.add')}
    </ActionButton>
  );
  // The root alone imports staff, as the import page's route checks (case-table row 4), and the button is drawn from a PC's width (`lg`, 75em) by the stylesheet, so no phone or tablet shows it and a PC never sees it appear (no one imports a file from a phone or a tablet; the page itself says so at its address).
  const importFile = user.root && (
    <ActionButton meaning="other" to="/staff/import" visibleFrom="lg">
      {t('staff.import')}
    </ActionButton>
  );

  // On a phone the box keeps its name for a reader of the screen and shows no label; its hint is the short one, so it reads whole.
  const searchBox = (
    <TextInput
      {...(onPhone ? { 'aria-label': t('staff.search') } : named(t('staff.search')))}
      className={classes.search}
      leftSection={<IconSearch size={16} />}
      placeholder={t(onPhone ? 'staff.searchShort' : 'staff.searchPlaceholder')}
      value={typed}
      onChange={(event) => {
        setTyped(event.currentTarget.value);
        if (!composing.current) narrow({ q: event.currentTarget.value });
      }}
      onCompositionStart={() => {
        composing.current = true;
      }}
      onCompositionEnd={(event) => {
        composing.current = false;
        narrow({ q: event.currentTarget.value });
      }}
    />
  );
  // A choice's select, where the headings have no room (below 1200): its "all", its options, the empty
  // cell where someone has one; where two or more were chosen on a PC it shows a greyed "n chosen",
  // and picking an option replaces the set.
  const choiceSelect = (field: CustomField) => {
    const chosen = criteria.values[field.key] ?? [];
    const { blank } = valueOptions(field, everyone, language);
    return (
      <NativeSelect
        key={field.key}
        {...named(field.label[language])}
        value={chosen.length === 0 ? '' : chosen.length === 1 ? chosen[0] : MANY}
        onChange={(event) => {
          const { [field.key]: _gone, ...rest } = criteria.values;
          const value = event.currentTarget.value;
          narrow({ values: value === '' ? rest : { ...rest, [field.key]: [value] } });
        }}
        data={[
          {
            value: '',
            label: t('staff.filterAllOf', { field: lowerFirst(field.label[language], language) }),
          },
          ...field.options.map((option) => ({
            value: option.value,
            label: option.label[language],
          })),
          ...(blank ? [{ value: BLANK, label: t('column.blank') }] : []),
          ...(chosen.length > 1
            ? [{ value: MANY, label: t('column.chosen', { count: chosen.length }), disabled: true }]
            : []),
        ]}
      />
    );
  };
  const selects = (
    <>
      <NativeSelect
        {...named(t('staff.status'))}
        value={criteria.status}
        onChange={(event) => narrow({ status: event.currentTarget.value as Status })}
        data={[
          { value: 'active', label: t('staff.statusActive') },
          { value: 'inactive', label: t('staff.statusInactive') },
          { value: 'all', label: t('staff.statusAll') },
        ]}
      />
      {unitFilter(
        t('staff.filterDepartment'),
        t('staff.filterAllDepartments'),
        'department',
        setup.departments,
      )}
      {unitFilter(
        t('staff.filterPosition'),
        t('staff.filterAllPositions'),
        'position',
        setup.positions,
      )}
      {!wide && choices.map(choiceSelect)}
    </>
  );

  // The filters set, as removable chips under the search on a phone.
  const chips: Chip[] = loaded.data
    ? [
        ...(criteria.status === 'active'
          ? []
          : [
              {
                key: 'status',
                text: t(criteria.status === 'all' ? 'staff.statusAll' : 'staff.statusInactive'),
                patch: { status: 'active' as const },
              },
            ]),
        ...(criteria.department === ''
          ? []
          : [
              {
                key: 'department',
                text: setup.departments.find((unit) => unit.id === criteria.department)!.name,
                patch: { department: '' },
              },
            ]),
        ...(criteria.position === ''
          ? []
          : [
              {
                key: 'position',
                text: setup.positions.find((unit) => unit.id === criteria.position)!.name,
                patch: { position: '' },
              },
            ]),
        // A choice with one value is in its select, so on a phone it is a chip as before.
        ...choices.flatMap((field) => {
          const chosen = criteria.values[field.key] ?? [];
          return chosen.length === 1
            ? [
                {
                  key: field.key,
                  text: valueWords(field, chosen),
                  patch: { values: without(criteria.values, field.key) },
                },
              ]
            : [];
        }),
      ]
    : [];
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
                  patch: { values: without(criteria.values, field.key) },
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
                  patch: { formulas: without(criteria.formulas, field.key) },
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
  const narrowed = filtersSet > 0 || criteria.q.trim() !== '';

  return (
    <PageShell
      title={t('staff.title')}
      subtitle={loaded.data && !nobody && !onPhone ? summary : undefined}
      status={loaded.status}
      onRetry={loaded.reload}
      actsBeside={onPhone && !nobody}
      actions={
        onPhone && !nobody ? (
          add
        ) : (
          <ActionRow>
            {copyAge}
            {!nobody && importFile}
            {!nobody && add}
          </ActionRow>
        )
      }
    >
      {typeof deleted === 'string' && (
        <FormMessage kind="saved">{t('staff.deleted', { name: deleted })}</FormMessage>
      )}
      {!nobody &&
        (onPhone ? (
          <Stack gap="xs">
            <Group gap="xs" wrap="nowrap" align="flex-start">
              <div style={{ flex: 1, minWidth: 0 }}>{searchBox}</div>
              <ActionButton
                meaning="other"
                icon={<IconAdjustmentsHorizontal size={ICON_SIZES.button} />}
                label={t('staff.filters')}
                onClick={() => setFiltersOpen(true)}
              >
                {filtersSet === 0 ? t('staff.filters') : `${t('staff.filters')} (${filtersSet})`}
              </ActionButton>
            </Group>
            {chips.length + extraChips.length > 0 && pillsOf([...chips, ...extraChips])}
            <Group justify="space-between" wrap="nowrap" gap="xs">
              <Text {...TYPE.caption}>
                {loaded.data
                  ? narrowed
                    ? t('staff.countShown', { shown: people.length, total: everyone.length })
                    : summary
                  : ''}
              </Text>
              {copyAge}
            </Group>
            <FilterSheet
              opened={filtersOpen}
              onClose={() => setFiltersOpen(false)}
              title={t('staff.filters')}
              clear={{ label: t('staff.filtersClear'), onClick: clearFilters }}
            >
              {selects}
            </FilterSheet>
          </Stack>
        ) : (
          <Stack gap="xs">
            <div className={classes.filters}>
              {searchBox}
              {selects}
            </div>
            {!wide && extraChips.length > 0 && pillsOf(extraChips)}
          </Stack>
        ))}
      {nobody ? (
        <PageState
          state="empty"
          title={t('staff.emptyTitle')}
          add={
            <Group gap="xs">
              {importFile}
              {add}
              {user.root && (
                <ActionButton
                  meaning="other"
                  onClick={() => void saveStaffTemplate(setup, language)}
                >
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
      ) : people.length === 0 ? (
        <PageState
          state="empty"
          add={
            <ActionButton meaning="other" onClick={clearAll}>
              {t('staff.filtersClear')}
            </ActionButton>
          }
        >
          {t('staff.noMatch')}
        </PageState>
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
              heading: t('staff.colDepartmentPosition'),
              control: (
                <ColumnMenu
                  column={t('staff.colDepartmentPosition')}
                  sort={criteria.sort?.by === 'unit' ? (criteria.sort.down ? 'down' : 'up') : null}
                  onSort={(next) =>
                    narrow({ sort: next === null ? null : { by: 'unit', down: next === 'down' } })
                  }
                />
              ),
            },
            { heading: t('staff.colPhone'), oneLine: true },
            ...columns.map((field) => ({
              heading: field.label[language],
              control: filterMenu(field),
            })),
          ]}
          items={people.map(itemOf)}
          compact
          // On a phone the count stands above the list, so the note keeps only what the order says.
          note={[
            ...(onPhone
              ? []
              : [t('staff.noteShown', { shown: people.length, total: everyone.length })]),
            ...(criteria.status === 'all' ? [t('staff.noteLeftLast')] : []),
          ]}
        />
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
