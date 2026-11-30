import { avatarLetters } from '@credo/shared';
import {
  IconCheck,
  IconEye,
  IconKey,
  IconLock,
  IconPencil,
  IconPhone,
  IconQrcode,
} from '@tabler/icons-react';
import { Group, NativeSelect, Stack, Text } from '@mantine/core';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { IconAction } from '../components/atoms/IconAction';
import { PersonAvatar } from '../components/atoms/PersonAvatar';
import { StatusBadge } from '../components/atoms/StatusBadge';
import { StatusSwitch } from '../components/atoms/StatusSwitch';
import { RecordList, type RecordItem } from '../components/organisms/RecordList';
import { ColumnMenu } from '../components/molecules/ColumnMenu';
import { FilterSheet } from '../components/organisms/FilterSheet';
import { Sheet } from '../components/organisms/Sheet';
import { contractOf } from './Contract';
import { SAMPLES, useLanguage } from './samples';
import { ICON_SIZES, WEIGHTS } from './tokens';

/** The people the staff list's samples hold, as the list gives them to `RecordList`: their avatar letters, name with a short name for the first, code, department and position, phone, a switch (the last has left, so shows the chip), the QR code and password as quick acts and a menu. Every act does nothing. */
function useSampleRecords(plain?: boolean): RecordItem[] {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  const nothing = () => undefined;
  const records = words.people.map((person, at) => {
    const code = `NV-00${at + 1}`;
    const left = at === words.people.length - 1;
    // The short name leads the dimmed line (as the staff list draws it, where it says more than the given name).
    const short = at === 0 ? words.shortNameTwo : undefined;
    const quick = [
      {
        label: t('person.openQr'),
        icon: <IconQrcode size={ICON_SIZES.button} />,
        onClick: nothing,
      },
      {
        label: t('person.openPassword'),
        icon: <IconLock size={ICON_SIZES.button} />,
        onClick: nothing,
      },
    ];
    return {
      key: code,
      lead: (
        <PersonAvatar name={person.name} letters={avatarLetters(person.name, short)} place="row" />
      ),
      title: person.name,
      onOpen: nothing,
      subtitle: [short, code].filter(Boolean).join(' · '),
      lines: [
        [short, code, words.departmentValue, words.staffMember].filter(Boolean).join(' · '),
        person.phone,
      ],
      card: {
        line: [short, words.departmentValue, words.staffMember].filter(Boolean).join(' · '),
        act: left ? undefined : quick[0],
        flag: left ? <StatusBadge status="inactive" /> : undefined,
      },
      cells: [[words.departmentValue, words.staffMember], person.phone],
      status: left ? (
        <StatusBadge status="inactive" />
      ) : (
        <StatusSwitch name={person.name} on onPress={nothing} />
      ),
      quick,
      call: `tel:${person.phone.replace(/\s/g, '')}`,
      menu: [
        {
          label: t('staff.viewQuick'),
          icon: <IconEye size={ICON_SIZES.field} />,
          onClick: nothing,
        },
        {
          label: t('staff.editInfo'),
          icon: <IconPencil size={ICON_SIZES.field} />,
          onClick: nothing,
        },
        {
          label: t('person.openCode'),
          icon: <IconKey size={ICON_SIZES.field} />,
          onClick: nothing,
        },
      ],
    };
  });
  // Plain titles: no press on a title and no status, as a list that only reads draws its records.
  return plain
    ? records.map(({ onOpen: _press, status: _status, ...rest }) => ({ ...rest }))
    : records;
}

/** The staff list's records at the width the window gives, as the staff list draws them, with the note under them; `compact` draws the phone's card as one press, as the staff list does. */
export function StaffRecords({ plain, compact }: { plain?: boolean; compact?: boolean }) {
  const { t } = useTranslation();
  const items = useSampleRecords(plain);
  return (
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
      ]}
      items={items}
      compact={compact}
      note={[t('staff.noteShown', { shown: items.length, total: 26 }), t('staff.noteLeftLast')]}
    />
  );
}

/** The quick view of the first sample person, opened by a press (or open from the start where a page's state draws it open), as the staff list's quick view draws it: the avatar, name, short name and status, the acts, the sections and the foot. */
export function SheetSample({ openAtStart }: { openAtStart?: boolean }): ReactNode {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  const [opened, setOpened] = useState(openAtStart ?? false);
  const close = () => setOpened(false);
  return (
    <>
      {!openAtStart && (
        <ActionButton meaning="other" onClick={() => setOpened(true)}>
          {t('staff.viewQuick')}
        </ActionButton>
      )}
      <Sheet
        opened={opened}
        onClose={close}
        lead={
          <PersonAvatar
            name={words.person}
            letters={avatarLetters(words.person, words.shortNameTwo)}
            place="page"
          />
        }
        title={words.person}
        tags={<StatusBadge status="active" />}
        line={`${words.shortNameTwo} · NV-001 · ${words.departmentValue} · ${words.staffMember}`}
        acts={[
          {
            label: t('person.edit'),
            icon: <IconPencil size={ICON_SIZES.button} />,
            onClick: close,
          },
          {
            label: t('person.openQr'),
            icon: <IconQrcode size={ICON_SIZES.button} />,
            onClick: close,
          },
          {
            label: t('staff.call'),
            icon: <IconPhone size={ICON_SIZES.button} />,
            href: `tel:${words.phone.replace(/\s/g, '')}`,
          },
        ]}
        sections={[
          {
            title: t('staff.sectionContact'),
            fields: [
              { label: t('person.phone'), value: words.phone },
              { label: t('person.personalPhone') },
            ],
          },
          {
            title: t('staff.sectionSignIn'),
            fields: [
              { label: t('person.signInName'), value: words.codeValue },
              { label: t('staff.password'), value: t('staff.passwordSet') },
            ],
          },
        ]}
        foot={{
          main: { label: t('staff.openFull'), onClick: close },
        }}
      />
    </>
  );
}

/** The phone's filter sheet over a sample list: closed until a press opens it, with the staff list's status and department filters in it. */
function FilterSheetSample(): ReactNode {
  const { t } = useTranslation();
  const [opened, setOpened] = useState(false);
  const close = () => setOpened(false);
  return (
    <>
      <ActionButton meaning="other" onClick={() => setOpened(true)}>
        {t('staff.filters')}
      </ActionButton>
      <FilterSheet
        opened={opened}
        onClose={close}
        title={t('staff.filters')}
        clear={{ label: t('staff.filtersClear'), onClick: close }}
      >
        <NativeSelect
          label={t('staff.status')}
          defaultValue="active"
          data={[
            { value: 'active', label: t('staff.statusActive') },
            { value: 'inactive', label: t('staff.statusInactive') },
            { value: 'all', label: t('staff.statusAll') },
          ]}
        />
        <NativeSelect
          label={t('staff.filterDepartment')}
          data={[{ value: '', label: t('staff.filterAllDepartments') }]}
        />
      </FilterSheet>
    </>
  );
}

/** A working switch on and off, as a person’s row draws it. */
function SwitchSample({ name }: { name: string }) {
  const words = SAMPLES[useLanguage()];
  const [on, setOn] = useState(name === 'Working');
  // A press asks: the sample, like a screen, decides, and flips at once only to show the switch's two states.
  return <StatusSwitch name={words.person} on={on} onPress={() => setOn(!on)} />;
}

/** An act as an icon alone, and a call framed beside buttons. */
function IconActionSample({ name }: { name: string }) {
  const { t } = useTranslation();
  return name === 'An act' ? (
    <IconAction
      label={t('person.openQr')}
      icon={<IconQrcode size={ICON_SIZES.button} />}
      onClick={() => undefined}
    />
  ) : name === 'A main act' ? (
    <IconAction
      main
      label={t('operator.approve')}
      icon={<IconCheck size={ICON_SIZES.button} />}
      onClick={() => undefined}
    />
  ) : (
    <IconAction
      framed
      label={t('staff.call')}
      icon={<IconPhone size={ICON_SIZES.button} />}
      href="tel:0901234567"
    />
  );
}

type State = { name: string; node: ReactNode; phone?: true; tablet?: true; pc?: true };

/** The records at each state its contract names: the table in a frame as wide as a PC, the rows as a tablet and the cards as a phone. */
export const RecordListStates: State[] = contractOf('RecordList')!.states.map(({ name }) => ({
  name,
  node: <StaffRecords plain={name === 'Plain titles'} compact={name === 'One-press cards'} />,
  ...(name === 'A table'
    ? { pc: true as const }
    : name === 'Rows' || name === 'Plain titles'
      ? { tablet: true as const }
      : { phone: true as const }),
}));

/** The sheet at each state its contract names, closed until a press opens it: from the right in a frame as wide as a PC, from the bottom in a phone's. */
export const SheetStates: State[] = contractOf('Sheet')!.states.map(({ name }) => ({
  name,
  node: <SheetSample />,
  ...(name === 'From the right' ? { pc: true as const } : { phone: true as const }),
}));

/** The filter sheet at its one state, closed until a press opens it, in a phone's frame. */
export const FilterSheetStates: State[] = contractOf('FilterSheet')!.states.map(({ name }) => ({
  name,
  node: <FilterSheetSample />,
  phone: true as const,
}));

/** The switch on and off. */
export const StatusSwitchStates: State[] = contractOf('StatusSwitch')!.states.map(({ name }) => ({
  name,
  node: <SwitchSample name={name} />,
}));

/** The icon act pressed, and a call. */
export const IconActionStates: State[] = contractOf('IconAction')!.states.map(({ name }) => ({
  name,
  node: <IconActionSample name={name} />,
}));

/** The two columns the column menu's samples name: nothing of the data set is imported here, the app's bundle holds this file in the gallery's chunk. */
const CONTRACT_COLUMN = {
  label: { vi: 'Loại hợp đồng', en: 'Contract type' },
  options: [
    { value: 'probation', label: { vi: 'Thử việc', en: 'Probation' } },
    { value: 'permanent', label: { vi: 'Chính thức', en: 'Permanent' } },
  ],
};
const STARTED_COLUMN = { label: { vi: 'Ngày ký hợp đồng', en: 'Contract date' }, options: [] };

/** The column menu at each state its contract names, drawn by the part itself and opened by a press: a sort, a value list, a formula. */
function ColumnMenuSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const [contract, started] = [CONTRACT_COLUMN, STARTED_COLUMN] as const;
  const [order, setOrder] = useState<'up' | 'down' | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [typed, setTyped] = useState('');
  const column =
    name === 'Sort'
      ? t('staff.colPerson')
      : (name === 'Values' ? contract : started).label[language];
  return (
    <Stack mih={name === 'Sort' ? 140 : 340} w={394} maw="100%">
      <Group gap={4} wrap="nowrap">
        <Text fw={WEIGHTS.emphasis}>{column}</Text>
        {name === 'Sort' ? (
          <ColumnMenu column={column} sort={order} onSort={setOrder} />
        ) : name === 'Values' ? (
          <ColumnMenu
            column={column}
            values={{
              options: contract.options.map(({ value, label }) => ({
                value,
                label: label[language],
              })),
              chosen,
            }}
            onValues={setChosen}
          />
        ) : (
          <ColumnMenu
            column={column}
            formula={{
              typed,
              kind: 'date',
              understood: (text) => /^\s*(>=|<=|<>|=|>|<)/.test(text),
            }}
            onFormula={setTyped}
          />
        )}
      </Group>
    </Stack>
  );
}

/** The column menu with a sort, a value list and a formula, each closed until its button is pressed. */
export const ColumnMenuStates: State[] = contractOf('ColumnMenu')!.states.map(({ name }) => ({
  name,
  node: <ColumnMenuSample name={name} />,
  pc: true as const,
}));
