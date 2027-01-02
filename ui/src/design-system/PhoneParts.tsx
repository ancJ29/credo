import { avatarLetters } from '@credo/shared';
import { Box, Stack } from '@mantine/core';
import {
  IconKey,
  IconLock,
  IconLockOpen,
  IconPencil,
  IconPhone,
  IconPlus,
  IconQrcode,
  IconUser,
} from '@tabler/icons-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { IconAction } from '../components/atoms/IconAction';
import { ListRow } from '../components/atoms/ListRow';
import { UnitWords } from '../components/atoms/UnitWords';
import { PersonAvatar } from '../components/atoms/PersonAvatar';
import { Placeholder } from '../components/atoms/Placeholder';
import { PullMark } from '../components/atoms/PullMark';
import { QuickActs } from '../components/atoms/QuickActs';
import { BottomSheet } from '../components/atoms/BottomSheet';
import { SearchBox } from '../components/atoms/SearchBox';
import { SearchRow } from '../components/atoms/SearchRow';
import { Tag } from '../components/atoms/Tag';
import { TitleRow } from '../components/molecules/TitleRow';
import { GroupedList, type RowGroup } from '../components/molecules/GroupedList';
import { FilterDrawer, type FilterGroup } from '../components/organisms/FilterDrawer';
import { ListTitleRow } from '../components/organisms/ListTitleRow';
import { MenuSheet } from '../components/organisms/MenuSheet';
import { TextSizeChoice } from '../components/atoms/TextSizeChoice';
import { asTextSize, textSizeChoices, type TextSize } from '../textSize';
import { PickerSheet } from '../components/organisms/PickerSheet';
import { PageShell } from '../parts/PageShell';
import { contractOf } from './Contract';
import { MOST_DAYS } from '../copies';
import { PRESET_WORDS, presetRange, rangeText } from '../dayPresets';
import { RangeBox } from '../parts/RangeFilter';
import { SAMPLE_TODAY } from './FilterStates';
import { NOTHING, SAMPLES, useLanguage, SAMPLE_SLOT } from './samples';
import { ICON_SIZES } from './tokens';

type State = {
  name: string;
  node: ReactNode;
  phone?: true;
  tablet?: true;
  pc?: true;
  tall?: true;
};

/** The plates of a part's contract, each drawn by `draw` in a phone's frame. */
const phonePlates = (part: string, draw: (name: string) => ReactNode, tall?: true): State[] =>
  contractOf(part)!.states.map(({ name }) => ({
    name,
    node: draw(name),
    phone: true as const,
    ...(tall ? { tall } : {}),
  }));

/** The sample people as a phone list draws them: one list with no group heads, each row's line its department's and position's words (`UnitWords`), the third person's department the app's words for none. Every value is the gallery's own (`samples.ts`). */
function useGroups(tagged?: boolean): RowGroup[] {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  const row = (at: number, line: ReactNode) => {
    const person = words.people[at];
    return {
      key: person.name,
      lead: (
        <PersonAvatar
          name={person.name}
          letters={avatarLetters(person.name)}
          slot={at === 2 ? null : SAMPLE_SLOT}
          locked={tagged && at === 1}
          place="list"
        />
      ),
      name: person.name,
      dim: tagged && at === 1,
      line,
      placeholder: t('staff.noPosition'),
      tag: tagged && at === 1 ? <Tag>{t('staff.chipInactive')}</Tag> : undefined,
      acts: [
        {
          label: t('person.openQr'),
          icon: <IconQrcode size={ICON_SIZES.button} />,
          onClick: NOTHING,
        },
        {
          label: t('staff.call'),
          icon: <IconPhone size={ICON_SIZES.button} />,
          href: `tel:${person.phone.replace(/\s/g, '')}`,
        },
      ],
      // The action icon's sheet: the staff list's acts as the sample person has them, the lock last.
      menu: [
        {
          label: t('staff.openProfile'),
          icon: <IconUser size={ICON_SIZES.field} />,
          onClick: NOTHING,
        },
        {
          label: t('staff.editInfo'),
          icon: <IconPencil size={ICON_SIZES.field} />,
          onClick: NOTHING,
        },
        {
          label: t('person.openQr'),
          icon: <IconQrcode size={ICON_SIZES.field} />,
          onClick: NOTHING,
        },
        {
          label: t('person.openPassword'),
          icon: <IconKey size={ICON_SIZES.field} />,
          onClick: NOTHING,
        },
        { label: t('staff.call'), icon: <IconPhone size={ICON_SIZES.field} />, onClick: NOTHING },
        {
          label: t('person.switchOff'),
          icon: <IconLock size={ICON_SIZES.field} />,
          onClick: NOTHING,
          danger: true,
        },
      ],
      onOpen: NOTHING,
    };
  };
  // The line: the department in its colour's words, then the position in grey ones (the gallery draws it with no tag, so no locked row).
  const unit = (at: number) => (
    <UnitWords
      department={at === 2 ? null : words.departmentValue}
      slot={SAMPLE_SLOT}
      position={words.staffMember}
    />
  );
  return [{ key: 'all', rows: [0, 1, 2].map((at) => row(at, unit(at))) }];
}

/** A row alone, swiped open or not: the first sample person. */
function RowSample({ name }: { name: string }) {
  const groups = useGroups(name === 'With a tag');
  const [open, setOpen] = useState(name === 'Swiped open');
  const first = groups[0].rows[name === 'Placeholder' ? 0 : 1];
  const { key: _key, ...row } = first;
  return (
    <Box w={394} maw="100%">
      <ListRow
        {...row}
        line={name === 'Placeholder' ? '' : row.line}
        first
        swiped={open}
        onSwiped={setOpen}
      />
    </Box>
  );
}

export const ListRowStates = phonePlates('ListRow', (name) => <RowSample name={name} />);

/** The sample groups as a list. */
function GroupedSample() {
  const groups = useGroups(false);
  return (
    <Box w={394} maw="100%" px="md">
      <GroupedList groups={groups} />
    </Box>
  );
}

export const GroupedListStates = phonePlates('GroupedList', () => <GroupedSample />);

/** The title row of a list, and of a record with its way back. */
function TitleRowSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return (
    <Box w={394} maw="100%" px="md">
      {name === 'A list’s title' ? (
        <TitleRow
          title={t('staff.title')}
          acts={
            <IconAction
              accent
              to="/staff/new"
              label={t('staff.add')}
              icon={<IconPlus size={ICON_SIZES.bar} />}
            />
          }
        />
      ) : (
        <TitleRow
          title={name === 'A long title under the way back' ? words.longShop : undefined}
          back={{
            to: '/staff',
            label: t('staff.back'),
            words: name === 'A long parent’s name' ? words.longShop : t('staff.title'),
          }}
          acts={
            <IconAction
              accent
              label={t('person.edit')}
              icon={<IconPencil size={ICON_SIZES.bar} />}
              onClick={NOTHING}
            />
          }
        />
      )}
    </Box>
  );
}

export const TitleRowStates = phonePlates('TitleRow', (name) => <TitleRowSample name={name} />);

/** A list's title row with no search: the title alone, with its add, and with the way back before it. */
function ListTitleRowSample({ name }: { name: string }) {
  const { t } = useTranslation();
  return (
    <Box w={394} maw="100%" px="md">
      <ListTitleRow
        title={t('staff.title')}
        add={
          name === 'Title alone'
            ? undefined
            : { label: t('staff.add'), short: t('common.addShort'), to: '/staff/new' }
        }
        back={
          name === 'With a way back'
            ? { to: '/more', label: t('nav.more'), words: t('nav.more') }
            : undefined
        }
      />
    </Box>
  );
}

export const ListTitleRowStates = phonePlates('ListTitleRow', (name) => (
  <ListTitleRowSample name={name} />
));

/** A record's acts in one row: the sign-in acts and the call, or a locked person's unlock and the call. */
function QuickActsSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  const call = {
    key: 'call',
    label: t('staff.call'),
    icon: <IconPhone size={ICON_SIZES.button} />,
    href: `tel:${words.phone.replace(/\s/g, '')}`,
  };
  return (
    <Box w={394} maw="100%" px="md">
      <QuickActs
        label={t('person.acts')}
        acts={
          name === 'In colours'
            ? [
                {
                  key: 'unlock',
                  label: t('person.switchOn'),
                  icon: <IconLockOpen size={ICON_SIZES.button} />,
                  onClick: NOTHING,
                  colour: 'hue-3' as const,
                },
                { ...call, colour: undefined },
              ]
            : name === 'Two acts'
              ? [
                  {
                    key: 'unlock',
                    label: t('person.switchOn'),
                    icon: <IconLockOpen size={ICON_SIZES.button} />,
                    onClick: NOTHING,
                  },
                  call,
                ]
              : [
                  {
                    key: 'qr',
                    label: t('person.openQr'),
                    icon: <IconQrcode size={ICON_SIZES.button} />,
                    onClick: NOTHING,
                  },
                  {
                    key: 'password',
                    label: t('person.openPassword'),
                    short: t('staff.password'),
                    icon: <IconKey size={ICON_SIZES.button} />,
                    onClick: NOTHING,
                  },
                  call,
                ]
        }
      />
    </Box>
  );
}

export const QuickActsStates = phonePlates('QuickActs', (name) => <QuickActsSample name={name} />);

/** The sample's filters: a department and a status, each its own values (the gallery's, never the demo's). */
function useFilterGroups(): FilterGroup[] {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return [
    {
      key: 'department',
      label: t('staff.filterDepartment'),
      choices: [
        { value: '', label: t('staff.pickAll') },
        { value: 'department', label: words.departmentValue, slot: SAMPLE_SLOT },
        { value: 'none', label: t('staff.noDepartment') },
      ],
      chosen: '',
      reset: '',
    },
    {
      key: 'status',
      label: t('staff.status'),
      choices: [
        { value: 'active', label: t('staff.statusActive') },
        { value: 'inactive', label: t('staff.statusInactive') },
      ],
      chosen: 'active',
    },
  ];
}

/** The filter button of a list: bare, or with a filter set (its number in the button), the search box before it; pressed, it opens the drawer, whose main act applies the draft. */
function FilterDrawerSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const start = useFilterGroups();
  const words = SAMPLES[useLanguage()];
  const more: FilterGroup[] =
    name === 'A select section'
      ? [
          {
            key: 'customer',
            label: t('orders.customer'),
            kind: 'select',
            choices: [
              { value: '', label: t('staff.pickAll') },
              ...words.people.map(({ name: person }) => ({ value: person, label: person })),
            ],
            chosen: '',
            reset: '',
          },
        ]
      : name === 'A range section'
        ? [
            {
              key: 'ordered',
              label: t('orders.day'),
              kind: 'range',
              box: (draft, change) => (
                <RangeBox
                  label={t('orders.day')}
                  placeholder={t('staff.pickAll')}
                  draft={draft}
                  most={MOST_DAYS}
                  onChange={change}
                />
              ),
              choices: [
                { value: '', label: t('staff.pickAll') },
                ...(['today', 'thisWeek', 'lastWeek'] as const).map((preset) => {
                  const { day, to } = presetRange(preset, SAMPLE_TODAY);
                  return { value: rangeText({ day, to }), label: t(PRESET_WORDS[preset]) };
                }),
              ],
              chosen: '',
              reset: '',
            },
          ]
        : [];
  const [groups, setGroups] = useState([
    ...more,
    ...start.map((group) =>
      name === 'Set' && group.key === 'department' ? { ...group, chosen: 'department' } : group,
    ),
  ]);
  const [typed, setTyped] = useState('');
  const set = groups.filter(
    (group) => group.chosen !== (group.key === 'status' ? 'active' : ''),
  ).length;
  return (
    <Box w={394} maw="100%" px="md">
      <FilterDrawer
        key={name}
        words={{
          button: t('staff.filterButton'),
          title: t('staff.filterDrawerTitle'),
          clear: t('staff.filtersClear'),
          show: (count) => t('staff.filterShow', { count }),
          none: t('staff.filterNone'),
          close: t('parts.close'),
        }}
        groups={groups}
        set={set}
        lead={
          <SearchBox
            label={t('staff.search')}
            hint={t('staff.searchPlaceholder')}
            typed={typed}
            onType={setTyped}
            onSearch={NOTHING}
            clear={t('staff.searchClear')}
          />
        }
        // The sample's people: three, two of them in the department, one locked.
        countOf={(draft) =>
          draft.status === 'inactive' ? 1 : draft.department === 'department' ? 2 : 3
        }
        onApply={(draft) =>
          setGroups(groups.map((group) => ({ ...group, chosen: draft[group.key] })))
        }
      />
    </Box>
  );
}

export const FilterDrawerStates = phonePlates(
  'FilterDrawer',
  (name) => <FilterDrawerSample name={name} />,
  true,
);

/** A chip that opens its sheet; a row pressed is chosen, closes the sheet and sets the chip. */
function PickerSample() {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  const [opened, setOpened] = useState(false);
  const [chosen, setChosen] = useState('');
  const choices = [
    { value: '', label: t('staff.pickAll'), count: 3 },
    { value: 'department', label: words.departmentValue, count: 2 },
    { value: 'none', label: t('staff.noDepartment'), count: 1 },
  ];
  return (
    <Stack w={394} maw="100%" p="md">
      <Box>
        <ActionButton meaning="other" onClick={() => setOpened(true)}>
          {chosen === ''
            ? t('staff.filterDepartment')
            : choices.find((choice) => choice.value === chosen)!.label}
        </ActionButton>
      </Box>
      <PickerSheet
        opened={opened}
        onClose={() => setOpened(false)}
        title={t('staff.filterDepartment')}
        choices={choices}
        chosen={chosen}
        onPick={(value) => {
          setChosen(value);
          setOpened(false);
        }}
      />
    </Stack>
  );
}

export const PickerSheetStates = phonePlates('PickerSheet', () => <PickerSample />, true);

/** A button that opens the user menu's sheet; a row pressed does its act and closes it. */
function MenuSheetSample() {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  const [opened, setOpened] = useState(false);
  const [size, setSize] = useState<TextSize>('normal');
  return (
    <Stack w={394} maw="100%" p="md">
      <Box>
        <ActionButton meaning="other" onClick={() => setOpened(true)}>
          {words.person}
        </ActionButton>
      </Box>
      <MenuSheet
        opened={opened}
        onClose={() => setOpened(false)}
        title={words.person}
        acts={[
          { label: t('user.password'), onClick: NOTHING },
          { label: t('user.passkey'), onClick: NOTHING },
          { label: t('user.signOut'), onClick: NOTHING },
        ]}
        above={
          <TextSizeChoice
            label={t('user.textSize')}
            value={size}
            data={textSizeChoices({
              normal: t('user.textSizes.normal'),
              large: t('user.textSizes.large'),
              larger: t('user.textSizes.larger'),
            })}
            onChange={(value) => setSize(asTextSize(value))}
          />
        }
      />
    </Stack>
  );
}

/** The text-size row alone, the chosen size kept in the plate. */
function TextSizeSample() {
  const { t } = useTranslation();
  const [size, setSize] = useState<TextSize>('large');
  return (
    <Box w={394} maw="100%">
      <TextSizeChoice
        label={t('user.textSize')}
        value={size}
        data={textSizeChoices({
          normal: t('user.textSizes.normal'),
          large: t('user.textSizes.large'),
          larger: t('user.textSizes.larger'),
        })}
        onChange={(value) => setSize(asTextSize(value))}
      />
    </Box>
  );
}

export const TextSizeChoiceStates = phonePlates('TextSizeChoice', () => <TextSizeSample />);

export const MenuSheetStates = phonePlates('MenuSheet', () => <MenuSheetSample />, true);

/** The mark while a finger pulls and while the copy checks. */
function PullSample({ name }: { name: string }) {
  const { t } = useTranslation();
  return (
    <Box w={394} maw="100%">
      <PullMark
        offset={name === 'Pulling' ? 48 : 0}
        checking={name === 'Checking'}
        label={t('common.copyRefresh')}
      />
    </Box>
  );
}

export const PullMarkStates: State[] = contractOf('PullMark')!.states.map(({ name }) => ({
  name,
  node: <PullSample name={name} />,
}));

/** A bottom sheet opened by a button: the plain one, and the held one, shut only by the act inside it. */
function BottomSheetSample({ name }: { name: string }) {
  const words = SAMPLES[useLanguage()];
  const [opened, setOpened] = useState(false);
  const hold = name === 'Held';
  return (
    <Stack w={394} maw="100%" p="md">
      <Box>
        <ActionButton meaning="other" onClick={() => setOpened(true)}>
          {words.person}
        </ActionButton>
      </Box>
      <BottomSheet
        opened={opened}
        onClose={() => setOpened(false)}
        title={words.person}
        hold={hold}
      >
        <Box p="md">
          {hold && (
            <ActionButton meaning="main" onClick={() => setOpened(false)}>
              {words.person}
            </ActionButton>
          )}
        </Box>
      </BottomSheet>
    </Stack>
  );
}

/** The frame of a bottom sheet: opened by a button, the plain sheet and the held one, in a phone's frame. */
export const BottomSheetStates = phonePlates(
  'BottomSheet',
  (name) => <BottomSheetSample name={name} />,
  true,
);

/** The placeholder as a section's own line and inside the line of a row. */
function PlaceholderSample({ name }: { name: string }) {
  const { t } = useTranslation();
  return (
    <Box w={394} maw="100%" px="md">
      {name === 'In a row' ? (
        <Placeholder inline>{t('staff.noPosition')}</Placeholder>
      ) : (
        <Placeholder>{t('person.nothingYet')}</Placeholder>
      )}
    </Box>
  );
}

export const PlaceholderStates: State[] = contractOf('Placeholder')!.states.map(({ name }) => ({
  name,
  node: <PlaceholderSample name={name} />,
}));

/** The search box empty and with words typed, as a screen holds it. */
function SearchBoxSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  const [typed, setTyped] = useState(name === 'Typed' ? words.people[0].name : '');
  return (
    <Box w={394} maw="100%" px="md">
      <SearchBox
        label={t('staff.search')}
        hint={t('staff.searchPlaceholder')}
        typed={typed}
        onType={setTyped}
        onSearch={NOTHING}
      />
    </Box>
  );
}

export const SearchBoxStates: State[] = contractOf('SearchBox')!.states.map(({ name }) => ({
  name,
  node: <SearchBoxSample name={name} />,
}));

/** The search row as a phone list draws it: the box alone, and the box with a button at its end. */
function SearchRowSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const [typed, setTyped] = useState('');
  return (
    <Box w={394} maw="100%" px="md">
      <SearchRow
        end={
          name === 'With its end' ? (
            <ActionButton meaning="other" onClick={NOTHING}>
              {t('staff.filterButton')}
            </ActionButton>
          ) : undefined
        }
      >
        <SearchBox
          label={t('staff.search')}
          hint={t('staff.searchPlaceholder')}
          typed={typed}
          onType={setTyped}
          onSearch={NOTHING}
          clear={t('staff.searchClear')}
        />
      </SearchRow>
    </Box>
  );
}

export const SearchRowStates = phonePlates('SearchRow', (name) => <SearchRowSample name={name} />);

/** The staff list as a phone draws it, from the parts: the title row with its add, the search box with the filter button at its end (its drawer holds the filters, the status the last), the groups. Every value is the gallery's own. */
export function PhoneStaffList() {
  const { t } = useTranslation();
  const groups = useGroups(false);
  const filters = useFilterGroups();
  const [typed, setTyped] = useState('');
  return (
    <Box p="md">
      <PageShell
        title={t('staff.title')}
        status="ready"
        head={
          <TitleRow
            title={t('staff.title')}
            acts={
              <IconAction
                accent
                to="/staff/new"
                label={t('staff.add')}
                icon={<IconPlus size={ICON_SIZES.bar} aria-hidden />}
              />
            }
          />
        }
      >
        <Stack gap={0}>
          <FilterDrawer
            words={{
              button: t('staff.filterButton'),
              title: t('staff.filterDrawerTitle'),
              clear: t('staff.filtersClear'),
              show: (count) => t('staff.filterShow', { count }),
              none: t('staff.filterNone'),
              close: t('parts.close'),
            }}
            groups={filters}
            set={1}
            lead={
              <SearchBox
                label={t('staff.search')}
                hint={t('staff.searchPlaceholder')}
                typed={typed}
                onType={setTyped}
                onSearch={NOTHING}
                clear={t('staff.searchClear')}
              />
            }
            countOf={() => 3}
            onApply={NOTHING}
          />
          <GroupedList groups={groups} />
        </Stack>
      </PageShell>
    </Box>
  );
}
