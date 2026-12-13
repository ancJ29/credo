import {
  avatarLetters,
  type CustomField,
  type Employee,
  type Language,
  phoneShown,
  type StaffSetup,
  staffConfig,
  type UserView,
} from '@credo/shared';
import {
  IconExternalLink,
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
} from '@tabler/icons-react';
import type { TFunction } from 'i18next';
import { PersonAvatar } from '../components/atoms/PersonAvatar';
import { StatusBadge } from '../components/atoms/StatusBadge';
import { StatusSwitch } from '../components/atoms/StatusSwitch';
import { UnitWords } from '../components/atoms/UnitWords';
import { ValueBadge } from '../components/atoms/ValueBadge';
import type { Column } from '../components/molecules/DataTable';
import type { RecordItem } from '../components/organisms/RecordList';
import { ICON_SIZES } from '../design-system/tokens';
import { emailActKey } from '../emailAct';
import { ownValueShown } from '../ownValue';
import { actsOf, type PersonAct } from '../staffActs';
import type { Criteria } from '../staffFilter';
import {
  callHref,
  departmentOf,
  holdsUnits,
  phoneOf,
  shortNameShown,
  unitName,
  unitOf,
} from '../staffNames';
import type { ListPatch } from '../useListState';
import { FilterHeading, SortHeading, type StaffFilter } from './staffFilters';

// The company's own columns share what the fixed ones leave of the narrowest PC's table (1200 px, the side menu open: about 920), and never go under this.
const CUSTOM_ROOM = 200;
const CUSTOM_LEAST = 80;

/** The staff table's columns after the name, one for each of a row's `cells` and in their order: the department and the position where the company holds any, the phone, then the company's own fields the list shows; each heading with its sort or its filter. */
export function staffColumns({
  setup,
  filters,
  sort,
  narrow,
  t,
}: {
  setup: StaffSetup;
  filters: StaffFilter[];
  sort: Criteria['sort'];
  narrow: (next: ListPatch<Criteria>) => void;
  t: TFunction;
}): Column[] {
  const own = filters.filter((filter) => filter.own);
  return [
    ...(holdsUnits(setup)
      ? [
          {
            id: 'unit',
            heading: t('staff.colDepartmentPosition'),
            width: 130,
            least: 110,
            control: <SortHeading by="unit" sort={sort} narrow={narrow} />,
          },
        ]
      : []),
    { id: 'phone', heading: t('staff.colPhone'), oneLine: true, width: 115 },
    ...own.map((filter) => ({
      id: filter.key,
      heading: filter.label,
      // The company's own columns give way: the room the fixed ones leave at 1200, shared, never under 80.
      width: Math.max(CUSTOM_LEAST, Math.floor(CUSTOM_ROOM / own.length)),
      least: CUSTOM_LEAST,
      give: true,
      control: <FilterHeading filter={filter} narrow={narrow} />,
    })),
  ];
}

/** A person as the staff list draws them at every width, for whoever is signed in: the acts are shown to whom may do them, as the server lets. `onQuick` opens the quick view, `onOpen` the person's page (editing where asked), `onAct` the dialog of an act. */
export function staffRow(
  person: Employee,
  {
    user,
    setup,
    columns,
    language,
    t,
    onQuick,
    onOpen,
    onAct,
  }: {
    user: UserView;
    setup: StaffSetup;
    /** The company's own fields the list shows. */
    columns: readonly CustomField[];
    language: Language;
    t: TFunction;
    onQuick: (id: string) => void;
    onOpen: (id: string, edit?: boolean) => void;
    onAct: (id: string, act: PersonAct) => void;
  },
): RecordItem {
  const { fields } = staffConfig(setup);
  const units = holdsUnits(setup);
  const act = (what: PersonAct) => () => onAct(person.id, what);
  const may = actsOf(user, person, fields);
  const department = departmentOf(person.department, setup.departments);
  const position = unitName(person.position, setup.positions);
  const unit = unitOf(person, setup, person.archived);
  const phone = phoneOf(person);
  const short = shortNameShown(person);
  const call = callHref(phone);
  // The company's owner is said in her row's grey line, before her name's short form and her code.
  const owner = person.owner === true ? t('staff.owner') : '';
  const said = [owner, short, person.code].filter(Boolean).join(' · ');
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
    onOpen: () => onQuick(person.id),
    subtitle: said,
    head: <UnitWords before={said} {...unit} />,
    line: [owner, short, person.code, department?.name, position].filter(Boolean).join(' · '),
    cells: [
      ...(units ? [<UnitWords key="units" {...unit} />] : []),
      phoneShown(phone),
      ...columns.map((field) => {
        const shown = ownValueShown(field, person.extra[field.key], language);
        return field.kind === 'choice' && shown ? <ValueBadge value={shown} /> : shown || '—';
      }),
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
              icon: <IconKey size={ICON_SIZES.button} />,
              onClick: act('password'),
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
      // A company with no department and no position has nothing to say here: the code stands.
      line: units ? <UnitWords before={owner} {...unit} /> : owner || person.code,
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
                onClick: act('qr'),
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
          onClick: () => onOpen(person.id),
        },
        ...(may.edit
          ? [
              {
                label: t('staff.editInfo'),
                icon: <IconPencil size={ICON_SIZES.field} />,
                onClick: () => onOpen(person.id, true),
              },
            ]
          : []),
        ...(may.qr
          ? [
              {
                label: t('person.openQr'),
                icon: <IconQrcode size={ICON_SIZES.field} />,
                onClick: act('qr'),
              },
            ]
          : []),
        ...(may.password
          ? [
              {
                label: t('person.openPassword'),
                icon: <IconKey size={ICON_SIZES.field} />,
                onClick: act('password'),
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
                onClick: act('switch'),
                danger: !person.archived,
              },
            ]
          : []),
      ],
      onOpen: () => onOpen(person.id),
    },
    menu: [
      {
        label: t('staff.viewQuick'),
        icon: <IconEye size={ICON_SIZES.field} />,
        onClick: () => onQuick(person.id),
      },
      {
        label: t('staff.openProfile'),
        icon: <IconExternalLink size={ICON_SIZES.field} />,
        onClick: () => onOpen(person.id),
      },
      ...(may.edit
        ? [
            {
              label: t('staff.editInfo'),
              icon: <IconPencil size={ICON_SIZES.field} />,
              onClick: () => onOpen(person.id, true),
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
              label: t(emailActKey(person.email)),
              icon: <IconMail size={ICON_SIZES.field} />,
              onClick: act('email'),
            },
          ]
        : []),
    ],
  };
}
