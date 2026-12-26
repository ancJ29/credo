import {
  avatarLetters,
  type Employee,
  notNamed,
  type StaffSetup,
  staffConfig,
  type UserView,
} from '@credo/shared';
import { IconExternalLink, IconEye, IconUser } from '@tabler/icons-react';
import type { TFunction } from 'i18next';
import type { ReactNode } from 'react';
import { PersonAvatar } from '../components/atoms/PersonAvatar';
import { StatusBadge } from '../components/atoms/StatusBadge';
import { StatusSwitch } from '../components/atoms/StatusSwitch';
import { UnitWords } from '../components/atoms/UnitWords';
import type { Column } from '../components/molecules/DataTable';
import type { RecordItem } from '../components/organisms/RecordList';
import { ICON_SIZES } from '../design-system/tokens';
import { type ListColumn, sizedColumns } from '../listColumns';
import { actsOf, type PersonAct, personActs } from '../staffActs';
import type { Criteria } from '../staffFilter';
import {
  callHref,
  codeOrNotNamed,
  departmentOf,
  holdsUnits,
  phoneOf,
  shortNameShown,
  unitName,
  unitOf,
} from '../staffNames';
import type { ListPatch } from '../useListState';
import { FilterHeading, SortHeading, type StaffFilter } from './staffFilters';
import classes from './staffRow.module.css';

/** The staff table's columns after the name, one for each of a row's `cells` and in their order: those drawn (`staffTable` declares them), each with its heading, its start width and, where it has one, its control: the department and position its sort, a company's own field its filter. */
export function staffColumns({
  drawn,
  filters,
  sort,
  narrow,
}: {
  drawn: readonly ListColumn<Employee>[];
  filters: StaffFilter[];
  sort: Criteria['sort'];
  narrow: (next: ListPatch<Criteria>) => void;
}): Column[] {
  const filterOf = (key: string) => filters.find((filter) => filter.own && filter.key === key);
  return sizedColumns(drawn).map(({ key, label, width, least, give, oneLine, whole, firm }) => {
    const filter = filterOf(key);
    return {
      id: key,
      heading: label,
      width,
      least,
      give,
      oneLine,
      whole,
      firm,
      control:
        key === 'unit' ? (
          <SortHeading by="unit" sort={sort} narrow={narrow} />
        ) : (
          filter && <FilterHeading filter={filter} narrow={narrow} />
        ),
    };
  });
}

/** A person as the staff list draws them at every width, for whoever is signed in: the acts are shown to whom may do them, as the server lets. `onQuick` opens the quick view, `onOpen` the person's page (editing where asked), `onAct` the dialog of an act. */
export function staffRow(
  person: Employee,
  {
    user,
    setup,
    drawn,
    t,
    onQuick,
    onOpen,
    onAct,
  }: {
    user: UserView;
    setup: StaffSetup;
    /** The columns the table draws after the name. */
    drawn: readonly ListColumn<Employee>[];
    t: TFunction;
    onQuick: (id: string) => void;
    onOpen: (id: string, edit?: boolean) => void;
    onAct: (id: string, act: PersonAct) => void;
  },
): RecordItem {
  const { fields } = staffConfig(setup);
  const units = holdsUnits(setup);
  const department = departmentOf(person.department, setup.departments);
  const position = unitName(person.position, setup.positions);
  const unit = unitOf(person, setup, person.archived);
  const short = shortNameShown(person);
  // The acts a place picks, in its order, as a button or a swipe draws them, or as lines of a menu.
  const acts = (
    place: 'button' | 'menu',
    ...keys: (Exclude<PersonAct, 'invite'> | 'edit' | 'call')[]
  ) =>
    personActs(user, person, fields, keys).map(
      ({ key, label, inMenu, icon: Icon, danger, href }) => ({
        label: t(place === 'menu' ? (inMenu ?? label) : label),
        icon: <Icon size={place === 'menu' ? ICON_SIZES.field : ICON_SIZES.button} />,
        danger,
        href,
        onClick: () => {
          if (key === 'edit') onOpen(person.id, true);
          else if (key === 'call') window.location.assign(href!);
          else onAct(person.id, key);
        },
      }),
    );
  // The company's owner is said in her row's grey line, before her name's short form and her code.
  const owner = person.owner === true ? t('staff.owner') : '';
  // A person not named yet has their code for a name, so the words "no name entered yet" stand in the code's place.
  const unnamed = notNamed(person);
  const code = codeOrNotNamed(person, t('staffNames.notNamed'));
  const said = [owner, short, code].filter(Boolean).join(' · ');
  // A phone's row starts with the owner's word and the code; a person not named yet has the words in the code's place, after the unit: "Kho · Chưa nhập tên".
  const lineStart = unnamed ? owner : [owner, code].filter(Boolean).join(' · ');
  const afterUnit = (words: ReactNode): ReactNode =>
    unnamed ? (
      <>
        {words}
        {unit.department || unit.position ? ' · ' : ''}
        {t('staffNames.notNamed')}
      </>
    ) : (
      words
    );
  return {
    key: person.id,
    lead: fields.avatar ? (
      <PersonAvatar
        name={person.name}
        letters={avatarLetters(person.name)}
        slot={department?.slot ?? null}
        locked={person.archived}
        nameless={unnamed}
        place="row"
      />
    ) : undefined,
    title: person.name,
    // The name opens the quick view, a drawer from the right.
    onOpen: () => onQuick(person.id),
    subtitle: said,
    head: <UnitWords before={said} {...unit} />,
    line: [owner, short, code, department?.name, position].filter(Boolean).join(' · '),
    cells: drawn.map(({ cell }) => cell(person)),
    status: actsOf(user, person, fields).switch ? (
      <StatusSwitch
        name={person.name}
        on={!person.archived}
        onPress={() => onAct(person.id, 'switch')}
      />
    ) : person.archived ? (
      <StatusBadge status="inactive" />
    ) : undefined,
    quick: acts('button', 'qr', 'password'),
    call: callHref(phoneOf(person)),
    row: {
      lead: fields.avatar ? (
        <PersonAvatar
          name={person.name}
          letters={avatarLetters(person.name)}
          slot={department?.slot ?? null}
          locked={person.archived}
          nameless={unnamed}
          place="list"
        />
      ) : undefined,
      // The department in its colour's words, then the position in grey ones; a missing position draws nothing.
      // A company with no department and no position has nothing to say here: the code stands.
      line: units
        ? afterUnit(<UnitWords before={lineStart} {...unit} />)
        : [owner, code].filter(Boolean).join(' · '),
      // The locked side says so on each row, in a search too, under the grey line: the working side is the default and needs no tag.
      tag: person.archived ? (
        <span className={classes.under}>
          <StatusBadge status="inactive" />
        </span>
      ) : undefined,
      dim: person.archived,
      // The phone's row opens the person's page, and a left swipe shows the acts to whom may.
      acts: acts('button', 'qr', 'call'),
      // The action icon's sheet: the person page's acts with the same rights, the lock (or the unlock) last, a danger. Each opens as on the person's page: the dialogs here, the edit on the page.
      menu: [
        {
          label: t('staff.openProfile'),
          icon: <IconUser size={ICON_SIZES.field} />,
          onClick: () => onOpen(person.id),
        },
        ...acts('menu', 'edit', 'qr', 'password', 'call', 'switch'),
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
      ...acts('menu', 'edit', 'email'),
    ],
  };
}
