import { avatarLetters } from '@credo/shared';
import {
  IconCheck,
  IconEye,
  IconKey,
  IconMail,
  IconPencil,
  IconPhone,
  IconPlus,
  IconQrcode,
} from '@tabler/icons-react';
import { ActionIcon, Box, Group, MultiSelect, Select, Stack, Text } from '@mantine/core';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { ButtonPopover } from '../components/atoms/ButtonPopover';
import { IconAction } from '../components/atoms/IconAction';
import { RemovableChips } from '../components/atoms/RemovableChips';
import { PersonAvatar } from '../components/atoms/PersonAvatar';
import { StatusBadge } from '../components/atoms/StatusBadge';
import { StatusSwitch } from '../components/atoms/StatusSwitch';
import { Tooltip } from '../components/atoms/Tooltip';
import { UnitWords } from '../components/atoms/UnitWords';
import { RecordList, type RecordItem } from '../components/organisms/RecordList';
import { ColumnChoice } from '../components/molecules/ColumnChoice';
import { ColumnMenu } from '../components/molecules/ColumnMenu';
import { FilterBar, type BarFilter } from '../components/molecules/FilterBar';
import { SearchBox } from '../components/atoms/SearchBox';
import { Sheet } from '../components/organisms/Sheet';
import { choiceAfter, choiceDiffers, type Chosen, ticksOf } from '../listColumns';
import { contractOf } from './Contract';
import { NOTHING, SAMPLES, useLanguage, SAMPLE_SLOT } from './samples';
import { ICON_SIZES, WEIGHTS } from './tokens';

/** The people the staff list's samples hold, as the list gives them to `RecordList`: their avatar letters, name with a short name for the first, code, department and position, phone, a switch (the last has left, so shows the chip), the QR code and password as quick acts and a menu. Every act does NOTHING. */
function useSampleRecords(plain?: boolean, links?: boolean): RecordItem[] {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  const records = words.people.map((person, at) => {
    const code = `NV-00${at + 1}`;
    const left = at === words.people.length - 1;
    // The short name leads the dimmed line (as the staff list draws it, where it says more than the given name).
    const short = at === 0 ? words.shortNameTwo : undefined;
    const quick = [
      {
        label: t('person.openQr'),
        icon: <IconQrcode size={ICON_SIZES.button} />,
        onClick: NOTHING,
      },
      {
        label: t('person.openPassword'),
        icon: <IconKey size={ICON_SIZES.button} />,
        onClick: NOTHING,
      },
    ];
    return {
      key: code,
      lead: (
        <PersonAvatar
          name={person.name}
          letters={avatarLetters(person.name)}
          slot={SAMPLE_SLOT}
          locked={left}
          place="row"
        />
      ),
      title: person.name,
      onOpen: NOTHING,
      subtitle: [short, code].filter(Boolean).join(' · '),
      line: [short, code, words.departmentValue, words.staffMember].filter(Boolean).join(' · '),
      cells: [
        <UnitWords
          key="units"
          department={words.departmentValue}
          slot={SAMPLE_SLOT}
          position={words.staffMember}
          locked={left}
        />,
        person.phone,
      ],
      status: left ? (
        <StatusBadge status="inactive" />
      ) : (
        <StatusSwitch name={person.name} on onPress={NOTHING} />
      ),
      quick,
      call: `tel:${person.phone.replace(/\s/g, '')}`,
      // The phone's row, as the staff list gives it: the status switch is never its tag (a switch inside the row's button), a press opens the person, a left swipe shows the QR code and the call.
      row: {
        lead: (
          <PersonAvatar
            name={person.name}
            letters={avatarLetters(person.name)}
            slot={SAMPLE_SLOT}
            locked={left}
            place="list"
          />
        ),
        line: (
          <UnitWords
            department={words.departmentValue}
            slot={SAMPLE_SLOT}
            position={words.staffMember}
            locked={left}
          />
        ),
        acts: [
          quick[0],
          {
            label: t('staff.call'),
            icon: <IconPhone size={ICON_SIZES.button} />,
            href: `tel:${person.phone.replace(/\s/g, '')}`,
          },
        ],
        onOpen: NOTHING,
      },
      menu: [
        {
          label: t('staff.viewQuick'),
          icon: <IconEye size={ICON_SIZES.field} />,
          onClick: NOTHING,
        },
        {
          label: t('staff.editInfo'),
          icon: <IconPencil size={ICON_SIZES.field} />,
          onClick: NOTHING,
        },
        {
          label: t('person.emailChange'),
          icon: <IconMail size={ICON_SIZES.field} />,
          onClick: NOTHING,
        },
      ],
    };
  });
  // Names as links: the title is a link to the record's page and the record has no act, so no "⋯" and no acts column.
  if (links)
    return records.map(({ onOpen: _press, status: _status, row: _row, ...rest }, at) => ({
      ...rest,
      to: `#${at + 1}`,
      quick: [],
      menu: [],
    }));
  // Plain titles: no press on a title and no status, as a list that only reads draws its records.
  return plain
    ? records.map(({ onOpen: _press, status: _status, row: _row, ...rest }) => ({ ...rest }))
    : records;
}

/** The staff list's records at the width the window gives, as the staff list draws them from a tablet up, with the note under them. */
export function StaffRecords({ plain, links }: { plain?: boolean; links?: boolean }) {
  const { t } = useTranslation();
  const items = useSampleRecords(plain, links);
  return (
    <RecordList
      words={{
        name: t('staff.colPerson'),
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
      note={[t('staff.noteLeftLast')]}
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
            letters={avatarLetters(words.person)}
            place="page"
            slot={SAMPLE_SLOT}
          />
        }
        title={words.person}
        tags={<StatusBadge status="active" />}
        line={
          <UnitWords
            before={`${words.shortNameTwo} · NV-001`}
            department={words.departmentValue}
            slot={SAMPLE_SLOT}
            position={words.staffMember}
          />
        }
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
              { label: t('person.code'), value: words.codeValue },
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

/** The quick view of a customer, opened by a press: no avatar, no act, a section of fields and two of text (the address, the note), as the customers' list draws it. */
function TextSheetSample() {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  const [opened, setOpened] = useState(false);
  const close = () => setOpened(false);
  return (
    <>
      <ActionButton meaning="other" onClick={() => setOpened(true)}>
        {t('staff.viewQuick')}
      </ActionButton>
      <Sheet
        opened={opened}
        onClose={close}
        title={words.person}
        line="KH-001"
        acts={[]}
        sections={[
          {
            title: t('lists.customers.contacts'),
            fields: [{ label: t('person.phone'), value: words.phone }],
          },
          { title: t('lists.customers.address'), body: words.shopAddress },
          { title: t('lists.customers.note'), body: words.shopDescription },
        ]}
        foot={{ main: { label: t('staff.openFull'), onClick: close } }}
      />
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
      onClick={NOTHING}
    />
  ) : name === 'A main act' ? (
    <IconAction
      main
      label={t('operator.approve')}
      icon={<IconCheck size={ICON_SIZES.button} />}
      onClick={NOTHING}
    />
  ) : name === 'A title row’s add' ? (
    <IconAction
      accent
      to="/staff/new"
      label={t('staff.add')}
      icon={<IconPlus size={ICON_SIZES.bar} />}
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

type State = {
  name: string;
  node: ReactNode;
  phone?: true;
  tablet?: true;
  pc?: true;
  tall?: true;
};

/** The records at each state its contract names: the table in a frame as wide as a PC, the rows as a tablet and the cards as a phone. */
export const RecordListStates: State[] = contractOf('RecordList')!.states.map(({ name }) => ({
  name,
  node: <StaffRecords plain={name === 'Plain titles'} links={name === 'Names as links'} />,
  ...(name === 'A table'
    ? { pc: true as const }
    : name === 'Rows' || name === 'Plain titles' || name === 'Names as links'
      ? { tablet: true as const }
      : { phone: true as const }),
}));

/** The sheet at each state its contract names, closed until a press opens it: from the right in a frame as wide as a PC, from the bottom in a phone's. */
export const SheetStates: State[] = contractOf('Sheet')!.states.map(({ name }) => ({
  name,
  node: name === 'A text section, no act' ? <TextSheetSample /> : <SheetSample />,
  // Both open a sheet over the page: the frame stands as tall as a page.
  ...(name === 'From the right' || name === 'A text section, no act'
    ? { pc: true as const }
    : { phone: true as const }),
  tall: true as const,
}));

/** The switch on and off. */
export const StatusSwitchStates: State[] = contractOf('StatusSwitch')!.states.map(({ name }) => ({
  name,
  node: <SwitchSample name={name} />,
}));

/** Removable chips: two narrowings or one, each taken away by its press as the screen would. */
function ChipsSample({ name }: { name: string }) {
  const words = SAMPLES[useLanguage()];
  const { t } = useTranslation();
  const all = [words.people[0].name, words.people[1].name].slice(0, name === 'One chip' ? 1 : 2);
  const [gone, setGone] = useState<string[]>([]);
  return (
    <RemovableChips
      chips={all
        .filter((text) => !gone.includes(text))
        .map((text) => ({ key: text, text, removeLabel: t('staff.filterRemove', { name: text }) }))}
      onRemove={(key) => setGone([...gone, key])}
    />
  );
}

export const RemovableChipsStates: State[] = contractOf('RemovableChips')!.states.map(
  ({ name }) => ({ name, node: <ChipsSample name={name} /> }),
);

/** The icon act pressed, and a call. */
export const IconActionStates: State[] = contractOf('IconAction')!.states.map(({ name }) => ({
  name,
  node: <IconActionSample name={name} />,
}));

/** An icon button named by the app's tooltip: hover it at a PC's width, and at a phone's it is the button alone. */
function TooltipSample() {
  const { t } = useTranslation();
  return (
    <Tooltip label={t('person.openQr')}>
      <ActionIcon variant="default" size={ICON_SIZES.button} aria-label={t('person.openQr')}>
        <IconQrcode size={ICON_SIZES.inline} />
      </ActionIcon>
    </Tooltip>
  );
}

/** The tooltip at a PC's width (the name under a hover), and at a phone's (nothing but the button). */
export const TooltipStates: State[] = contractOf('Tooltip')!.states.map(({ name }) => ({
  name,
  node: <TooltipSample />,
  ...(name === 'On a phone' ? { phone: true as const } : { pc: true as const }),
}));

/** A button and its popover: a few controls under it; the second state holds a drop-down, whose list draws inside the popover. */
function ButtonPopoverSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return (
    <Box mih={name === 'A drop-down inside' ? 240 : 120} w={420} maw="100%">
      <Group justify="flex-end">
        <ButtonPopover
          button={
            <ActionButton meaning="other" icon={<IconPlus size={ICON_SIZES.button} />}>
              {t('staff.filterMore')}
            </ActionButton>
          }
        >
          {name === 'A drop-down inside' ? (
            <Select
              aria-label={t('staff.filterDepartment')}
              comboboxProps={{ withinPortal: false }}
              data={[words.departmentValue]}
              placeholder={t('staff.filterAllDepartments')}
            />
          ) : (
            <Text>{t('staff.filterDepartment')}</Text>
          )}
        </ButtonPopover>
      </Group>
    </Box>
  );
}

/** The button popover at each state its contract names. */
export const ButtonPopoverStates = contractOf('ButtonPopover')!.states.map(({ name }) => ({
  name,
  node: <ButtonPopoverSample name={name} />,
  pc: true as const,
}));

/** The two columns the column menu's samples name: NOTHING of the data set is imported here, the app's bundle holds this file in the gallery's chunk. */
const CONTRACT_COLUMN = {
  label: { vi: 'Loại hợp đồng', en: 'Contract type' },
  options: [
    { value: 'probation', label: { vi: 'Thử việc', en: 'Probation' } },
    { value: 'permanent', label: { vi: 'Chính thức', en: 'Permanent' } },
  ],
};
const STARTED_COLUMN = { label: { vi: 'Ngày ký hợp đồng', en: 'Contract date' }, options: [] };

/** A sort's icon in one state, pressed on to the next as the screen would. */
function SortSample({ start, column }: { start: 'up' | 'down' | null; column: string }) {
  const [order, setOrder] = useState(start);
  return (
    <Group gap={4} wrap="nowrap">
      <Text fw={WEIGHTS.emphasis}>{column}</Text>
      <ColumnMenu column={column} sort={order} onSort={setOrder} />
    </Group>
  );
}

/** The column menu at each state its contract names, drawn by the part itself: the sort's icon in its three states, pressed on; a value list and a formula, opened by a press. */
function ColumnMenuSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const [contract, started] = [CONTRACT_COLUMN, STARTED_COLUMN] as const;
  const [chosen, setChosen] = useState<string[]>([]);
  const [typed, setTyped] = useState('');
  const column =
    name === 'Sort'
      ? t('staff.colPerson')
      : (name === 'Values' ? contract : started).label[language];
  if (name === 'Sort')
    return (
      <Stack w={394} maw="100%">
        <SortSample start={null} column={column} />
        <SortSample start="up" column={column} />
        <SortSample start="down" column={column} />
      </Stack>
    );
  return (
    <Stack mih={340} w={394} maw="100%">
      <Group gap={4} wrap="nowrap">
        <Text fw={WEIGHTS.emphasis}>{column}</Text>
        {name === 'Values' ? (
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

/** The columns’ button with the ticks the staff list offers, drawn by the part itself; the second state starts with the email ticked, which is not the default, so “Back to default” stands at the foot. A press on a tick applies at once, as the staff list does. */
function ColumnChoiceSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const column = (key: string, label: string, group: string, byDefault: boolean) => ({
    key,
    label,
    group,
    byDefault,
  });
  const columns = [
    column('unit', t('staff.colDepartmentPosition'), 'basic', true),
    column('phone', t('staff.colPhone'), 'contacts', true),
    column('email', t('person.emailTitle'), 'contacts', false),
    column('note', t('person.note'), 'note', false),
    column('contract', CONTRACT_COLUMN.label[language], 'own', true),
  ];
  const groups = [
    { key: 'basic', label: t('person.basic') },
    { key: 'contacts', label: t('person.contacts') },
    { key: 'note', label: t('person.note') },
    { key: 'own', label: t('person.ownFields') },
  ];
  const [choice, setChoice] = useState<Chosen>(name === 'Back to default' ? { email: true } : {});
  const drawn = columns.filter(({ key, byDefault }) => choice[key] ?? byDefault);
  return (
    <Box mih={440} w={420} maw="100%">
      <Group justify="flex-end">
        <ColumnChoice
          words={{
            button: t('column.pick'),
            name: t('column.pickName'),
            reset: t('column.pickReset'),
          }}
          groups={ticksOf(columns, groups, drawn)}
          onTick={(key, ticked) =>
            setChoice(
              choiceAfter(
                choice,
                columns.find((one) => one.key === key)!,
                ticked,
              ),
            )
          }
          onReset={choiceDiffers(columns, choice) ? () => setChoice({}) : undefined}
        />
      </Group>
    </Box>
  );
}

/** The column choice at each state its contract names. */
export const ColumnChoiceStates = contractOf('ColumnChoice')!.states.map(({ name }) => ({
  name,
  node: <ColumnChoiceSample name={name} />,
  pc: true as const,
}));

/** The filter bar as a tablet draws it: the search, the status, the department, then "More" holding the position and a contract type, one of them set so the badge counts it and the clear button ends the row (it takes the department's room, so the department sits in "More" too). Its own values: NOTHING of the data set is imported. */
function FilterBarSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  const language = useLanguage();
  const manager = { vi: 'Quản lý', en: 'Manager' }[language];
  const [typed, setTyped] = useState('');
  const [values, setValues] = useState<Record<string, string>>({ position: manager });
  const [contracts, setContracts] = useState<string[]>([]);
  const select = (key: string, label: string, all: string, options: string[]) => (
    <Select
      aria-label={label}
      comboboxProps={{ withinPortal: false }}
      value={values[key] ?? ''}
      onChange={(value) => setValues({ ...values, [key]: value as string })}
      data={[
        { value: '', label: all },
        ...options.map((option) => ({ value: option, label: option })),
      ]}
    />
  );
  const filters: BarFilter[] = [
    {
      key: 'status',
      label: t('staff.status'),
      set: false,
      row: 'always',
      control: select('status', t('staff.status'), t('staff.statusAll'), [t('staff.statusActive')]),
    },
    {
      key: 'department',
      label: t('staff.filterDepartment'),
      set: !!values['department'],
      row: 'wide',
      control: select('department', t('staff.filterDepartment'), t('staff.filterAllDepartments'), [
        words.departmentValue,
      ]),
    },
    {
      key: 'position',
      label: t('staff.filterPosition'),
      set: !!values['position'],
      row: 'wide',
      control: select('position', t('staff.filterPosition'), t('staff.filterAllPositions'), [
        manager,
      ]),
    },
    {
      key: 'contract',
      label: CONTRACT_COLUMN.label[language],
      set: contracts.length > 0,
      row: 'never',
      // A choice field takes several values: a drop-down of a list, its name its placeholder while none is chosen.
      control: (
        <MultiSelect
          aria-label={CONTRACT_COLUMN.label[language]}
          placeholder={CONTRACT_COLUMN.label[language]}
          comboboxProps={{ withinPortal: false }}
          value={contracts}
          onChange={setContracts}
          data={CONTRACT_COLUMN.options.map((option) => option.label[language])}
        />
      ),
    },
  ];
  return (
    <Box
      mih={name === 'Popover' ? 340 : undefined}
      w={name === 'Many filters' ? 690 : 736}
      maw="100%"
    >
      <FilterBar
        search={
          <SearchBox
            label={t('staff.search')}
            hint={t('staff.searchPlaceholder')}
            typed={typed}
            onType={setTyped}
            onSearch={NOTHING}
          />
        }
        filters={filters}
        columns={name === 'With columns' ? <ColumnChoiceSample name="The button" /> : undefined}
        // The sample is narrowed (the position is set), so the clear button is drawn; a press unsets what the sample holds.
        clear={
          filters.some(({ set }) => set)
            ? () => {
                setTyped('');
                setValues({});
                setContracts([]);
              }
            : undefined
        }
      />
    </Box>
  );
}

export const FilterBarStates = contractOf('FilterBar')!.states.map(({ name }) => ({
  name,
  node: <FilterBarSample name={name} />,
  ...(name === 'With columns' ? { pc: true as const } : { tablet: true as const }),
}));
