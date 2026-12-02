import { avatarLetters } from '@credo/shared';
import { Box, Stack } from '@mantine/core';
import {
  IconLock,
  IconLockOpen,
  IconPencil,
  IconPhone,
  IconPlus,
  IconQrcode,
  IconSearch,
} from '@tabler/icons-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { FilterChip } from '../components/atoms/FilterChip';
import { IconAction } from '../components/atoms/IconAction';
import { ListRow } from '../components/atoms/ListRow';
import { PersonAvatar } from '../components/atoms/PersonAvatar';
import { Placeholder } from '../components/atoms/Placeholder';
import { PullMark } from '../components/atoms/PullMark';
import { QuickActs } from '../components/atoms/QuickActs';
import { SheetHandle } from '../components/atoms/SheetHandle';
import { SearchBox } from '../components/atoms/SearchBox';
import { SideSwitch } from '../components/atoms/SideSwitch';
import { Tag } from '../components/atoms/Tag';
import { FilterChips } from '../components/molecules/FilterChips';
import { TitleRow } from '../components/molecules/TitleRow';
import { GroupedList, type RowGroup } from '../components/organisms/GroupedList';
import { ListHead } from '../components/organisms/ListHead';
import { MenuSheet } from '../components/organisms/MenuSheet';
import { PickerSheet } from '../components/organisms/PickerSheet';
import { PageShell } from '../parts/PageShell';
import { contractOf } from './Contract';
import { SAMPLES, useLanguage } from './samples';
import { ICON_SIZES } from './tokens';

/** What a sample's press does: nothing. */
const nothing = () => undefined;

type State = { name: string; node: ReactNode; phone?: true; tablet?: true; pc?: true };

/** The plates of a part's contract, each drawn by `draw` in a phone's frame. */
const phonePlates = (part: string, draw: (name: string) => ReactNode): State[] =>
  contractOf(part)!.states.map(({ name }) => ({ name, node: draw(name), phone: true as const }));

/** The sample people as a phone list draws them: the first two in a department, the third in none, each with a line of position and short name, none, or a placeholder. Every value is the gallery's own (`samples.ts`). */
function useGroups(tagged?: boolean): RowGroup[] {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  const row = (at: number, line: string) => {
    const person = words.people[at];
    return {
      key: person.name,
      lead: <PersonAvatar name={person.name} letters={avatarLetters(person.name)} place="list" />,
      name: person.name,
      line,
      placeholder: t('staff.noPosition'),
      tag: tagged && at === 1 ? <Tag>{t('staff.chipInactive')}</Tag> : undefined,
      acts: [
        {
          label: t('person.openQr'),
          icon: <IconQrcode size={ICON_SIZES.button} />,
          onClick: nothing,
        },
        {
          label: t('staff.call'),
          icon: <IconPhone size={ICON_SIZES.button} />,
          href: `tel:${person.phone.replace(/\s/g, '')}`,
        },
      ],
      onOpen: nothing,
    };
  };
  return [
    {
      key: 'department',
      title: `${words.departmentValue} · 2`,
      rows: [row(0, `${words.staffMember} · “${words.shortNameTwo}”`), row(1, words.staffMember)],
    },
    { key: 'none', title: `${t('staff.noDepartment')} · 1`, rows: [row(2, '')] },
  ];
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

/** The sample groups as a list, with or without its foot. */
function GroupedSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const groups = useGroups();
  return (
    <Box w={394} maw="100%" px="md">
      <GroupedList
        groups={groups}
        foot={
          name === 'With its foot' ? (
            <>
              <span>{t('staff.shownOf', { shown: 3, total: 7 })}</span>
              <ActionButton meaning="quiet" onClick={nothing}>
                {t('staff.filtersClear')}
              </ActionButton>
            </>
          ) : undefined
        }
      />
    </Box>
  );
}

export const GroupedListStates = phonePlates('GroupedList', (name) => (
  <GroupedSample name={name} />
));

/** The title row of a list, and of a record with its way back. */
function TitleRowSample({ name }: { name: string }) {
  const { t } = useTranslation();
  return (
    <Box w={394} maw="100%" px="md">
      {name === 'A list’s title' ? (
        <TitleRow
          title={t('staff.title')}
          acts={
            <>
              <IconAction
                label={t('staff.searchOpen')}
                icon={<IconSearch size={ICON_SIZES.bar} />}
                onClick={nothing}
              />
              <IconAction
                accent
                to="/staff/new"
                label={t('staff.add')}
                icon={<IconPlus size={ICON_SIZES.bar} />}
              />
            </>
          }
        />
      ) : (
        <TitleRow
          back={{ to: '/staff', label: t('staff.back'), words: t('staff.title') }}
          acts={
            <IconAction
              accent
              label={t('person.edit')}
              icon={<IconPencil size={ICON_SIZES.bar} />}
              onClick={nothing}
            />
          }
        />
      )}
    </Box>
  );
}

export const TitleRowStates = phonePlates('TitleRow', (name) => <TitleRowSample name={name} />);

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
          name === 'Two acts'
            ? [
                {
                  key: 'unlock',
                  label: t('person.switchOn'),
                  icon: <IconLockOpen size={ICON_SIZES.button} />,
                  onClick: nothing,
                },
                call,
              ]
            : [
                {
                  key: 'qr',
                  label: t('person.openQr'),
                  icon: <IconQrcode size={ICON_SIZES.button} />,
                  onClick: nothing,
                },
                {
                  key: 'password',
                  label: t('person.openPassword'),
                  icon: <IconLock size={ICON_SIZES.button} />,
                  onClick: nothing,
                },
                call,
              ]
        }
      />
    </Box>
  );
}

export const QuickActsStates = phonePlates('QuickActs', (name) => <QuickActsSample name={name} />);

/** The list's head as a screen holds it: the box open from the start or after a press, the words typed kept. */
function ListHeadSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const [searching, setSearching] = useState(name === 'Search open');
  const [typed, setTyped] = useState('');
  return (
    <Box w={394} maw="100%" px="md">
      <ListHead
        title={t('staff.title')}
        searching={searching}
        onSearching={setSearching}
        typed={typed}
        onType={setTyped}
        onSearch={nothing}
        words={{
          open: t('staff.searchOpen'),
          box: t('staff.search'),
          hint: t('staff.searchPlaceholder'),
          cancel: t('parts.cancel'),
        }}
        add={{ label: t('staff.add'), to: '/staff/new' }}
      />
    </Box>
  );
}

export const ListHeadStates = phonePlates('ListHead', (name) => <ListHeadSample name={name} />);

/** A chip unset and set. */
function ChipSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return (
    <FilterChip
      label={t('staff.filterDepartment')}
      value={name === 'Set' ? words.departmentValue : undefined}
      onClick={nothing}
    />
  );
}

export const FilterChipStates: State[] = contractOf('FilterChip')!.states.map(({ name }) => ({
  name,
  node: <ChipSample name={name} />,
}));

/** More chips than a narrow row holds, the first set. */
function ChipsSample() {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  const chips = [
    { label: t('staff.filterDepartment'), value: words.departmentValue },
    { label: t('staff.filterPosition') },
    { label: t('staff.noDepartment') },
    { label: t('staff.noPosition') },
    { label: t('staff.status') },
  ];
  return (
    <Box w={300} maw="100%">
      <FilterChips
        label={t('staff.filters')}
        chips={chips.map((chip) => ({ key: chip.label, ...chip, onClick: nothing }))}
      />
    </Box>
  );
}

export const FilterChipsStates = phonePlates('FilterChips', () => <ChipsSample />);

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
        <FilterChip
          label={t('staff.filterDepartment')}
          value={
            chosen === '' ? undefined : choices.find((choice) => choice.value === chosen)!.label
          }
          onClick={() => setOpened(true)}
        />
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

export const PickerSheetStates = phonePlates('PickerSheet', () => <PickerSample />);

/** A button that opens the user menu's sheet; a row pressed does its act and closes it. */
function MenuSheetSample() {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  const [opened, setOpened] = useState(false);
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
          { label: t('user.password'), onClick: nothing },
          { label: t('user.passkey'), onClick: nothing },
          { label: t('user.signOut'), onClick: nothing },
        ]}
      />
    </Stack>
  );
}

export const MenuSheetStates = phonePlates('MenuSheet', () => <MenuSheetSample />);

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

/** The handle at the top of a sheet's frame. */
export const SheetHandleStates: State[] = contractOf('SheetHandle')!.states.map(({ name }) => ({
  name,
  node: (
    <Box w={394} maw="100%">
      <SheetHandle onClose={nothing} />
    </Box>
  ),
}));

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
        onSearch={nothing}
      />
    </Box>
  );
}

export const SearchBoxStates: State[] = contractOf('SearchBox')!.states.map(({ name }) => ({
  name,
  node: <SearchBoxSample name={name} />,
}));

/** The staff list as a phone draws it, from the parts: the title row with its search and add, the status switch with its counts, the chips, the groups. Every value is the gallery's own. */
export function PhoneStaffList() {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  const groups = useGroups();
  const [status, setStatus] = useState('active');
  const [searching, setSearching] = useState(false);
  const [typed, setTyped] = useState('');
  return (
    <Box p="md">
      <PageShell
        title={t('staff.title')}
        status="ready"
        head={
          <ListHead
            title={t('staff.title')}
            searching={searching}
            onSearching={setSearching}
            typed={typed}
            onType={setTyped}
            onSearch={nothing}
            words={{
              open: t('staff.searchOpen'),
              box: t('staff.search'),
              hint: t('staff.searchPlaceholder'),
              cancel: t('parts.cancel'),
            }}
            add={{ label: t('staff.add'), to: '/staff/new' }}
          />
        }
      >
        <Stack gap="xs">
          <SideSwitch
            label={t('staff.status')}
            value={status}
            sides={[
              { value: 'active', label: t('staff.statusActive'), count: 3 },
              { value: 'inactive', label: t('staff.statusInactive'), count: 1 },
            ]}
            onChange={setStatus}
          />
          <FilterChips
            label={t('staff.filters')}
            chips={[
              { key: 'department', label: t('staff.filterDepartment'), onClick: nothing },
              {
                key: 'position',
                label: t('staff.filterPosition'),
                value: words.staffMember,
                onClick: nothing,
              },
            ]}
          />
          <GroupedList groups={groups} />
        </Stack>
      </PageShell>
    </Box>
  );
}
