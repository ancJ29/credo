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
import { usePhone } from '../../usePhone';
import { ActionRow } from '../../components/atoms/ActionRow';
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
  IconPower,
  IconQrcode,
  IconSearch,
  IconUserCheck,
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
  type Criteria,
  criteriaOf,
  lowerFirst,
  matches,
  paramsOf,
  type Status,
} from '../../staffFilter';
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

/** What the table draws while nothing is read yet. */
const NOTHING_YET: { setup: StaffSetup; people: EmployeeDoc[] } = {
  setup: { departments: [], positions: [], extra: {} },
  people: [],
};

/** The criteria less any the page cannot show. */
function known(criteria: Criteria, setup: StaffSetup, choices: readonly CustomField[]): Criteria {
  const has = (units: StaffSetup['departments'], id: string) =>
    units.some((unit) => unit.id === id);
  return {
    ...criteria,
    department: has(setup.departments, criteria.department) ? criteria.department : '',
    position: has(setup.positions, criteria.position) ? criteria.position : '',
    choices: Object.fromEntries(
      Object.entries(criteria.choices).filter(([key, value]) =>
        choices.some(
          (field) => field.key === key && field.options.some((option) => option.value === value),
        ),
      ),
    ),
  };
}

/** The staff, as the BFF lists them, in code order, narrowed by what the address holds: typed words,
 * a department, a position, a status, and the company's choice fields. Names
 * come from the staff setup as it stands, so a rename follows each person. */
export function StaffListPage({ adding = false, ...page }: PageProps & { adding?: boolean }) {
  const { user } = page;
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const loaded = useCopy('staff', page);
  const [params, setParams] = useSearchParams();
  const { search } = useLocation();
  const { setup, people: docs } = loaded.data ?? NOTHING_YET;
  const everyone = docs.map((doc) => doc.employee);
  const { fields, customFields } = staffConfig(setup);
  const columns = customFields.filter((field) => field.inList);
  const choices = columns.filter((field) => field.kind === 'choice');
  // A criterion the page cannot show (a department or a field since removed, an option the field
  // lacks) narrows nothing and is dropped at the next write; before the setup is read, all stand.
  const criteria = loaded.data ? known(criteriaOf(params), setup, choices) : criteriaOf(params);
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
  // In the order the BFF answers, which is code order; under "all" the people who left come last, the
  // sort being stable so each group keeps its code order.
  const found = everyone.filter((person) =>
    matches(person, criteria, { setup, language, columns }),
  );
  const people =
    criteria.status === 'all'
      ? [...found].sort((a, b) => Number(a.archived) - Number(b.archived))
      : found;
  const working = everyone.filter((person) => !person.archived).length;
  const docOf = (id: string) => docs.find((doc) => doc.employee.id === id)!;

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
  const asked = dialog === null ? null : { ...dialog, doc: docOf(dialog.id) };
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
        ...(may.switch
          ? [
              {
                label: t(person.archived ? 'person.switchOn' : 'person.switchOff'),
                icon: person.archived ? (
                  <IconUserCheck size={ICON_SIZES.field} />
                ) : (
                  <IconPower size={ICON_SIZES.field} />
                ),
                onClick: act('switch'),
                danger: !person.archived,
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

  // Nobody yet: the list's heading and filters give way to the empty state, which carries the acts.
  const nobody = loaded.data !== null && everyone.length === 0;
  // On a phone the selects fold under one row that says how many are set, so the first person shows on the first screen.
  const filtersSet =
    Number(criteria.status !== 'active') +
    Number(criteria.department !== '') +
    Number(criteria.position !== '') +
    Object.values(criteria.choices).filter(Boolean).length;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const clearFilters = () =>
    narrow({ status: 'active', department: '', position: '', choices: {} });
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
      {choices.map((field) => (
        <NativeSelect
          key={field.key}
          {...named(field.label[language])}
          value={criteria.choices[field.key] ?? ''}
          onChange={(event) =>
            narrow({ choices: { ...criteria.choices, [field.key]: event.currentTarget.value } })
          }
          data={[
            {
              value: '',
              label: t('staff.filterAllOf', {
                field: lowerFirst(field.label[language], language),
              }),
            },
            ...field.options.map((option) => ({
              value: option.value,
              label: option.label[language],
            })),
          ]}
        />
      ))}
    </>
  );

  // The filters set, as removable chips under the search on a phone.
  const chips = loaded.data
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
        ...choices.flatMap((field) => {
          const value = criteria.choices[field.key];
          return value
            ? [
                {
                  key: field.key,
                  text: field.options.find((option) => option.value === value)!.label[language],
                  patch: { choices: { ...criteria.choices, [field.key]: '' } },
                },
              ]
            : [];
        }),
      ]
    : [];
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
            {chips.length > 0 && (
              <Pill.Group>
                {chips.map(({ key, text, patch }) => (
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
            )}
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
          <div className={classes.filters}>
            {searchBox}
            {selects}
          </div>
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
        <PageState state="empty">{t('staff.noMatch')}</PageState>
      ) : (
        <RecordList
          words={{
            person: t('staff.colPerson'),
            status: t('staff.colStatus'),
            acts: t('staff.colActs'),
            menu: t('person.moreActs'),
            call: t('staff.call'),
          }}
          columns={[
            { heading: t('staff.colDepartmentPosition') },
            { heading: t('staff.colPhone'), oneLine: true },
            ...columns.map((field) => ({ heading: field.label[language] })),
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
