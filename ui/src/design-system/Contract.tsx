import {
  avatarLetters,
  FLOW_COLOURS,
  PASSWORD_CHECKS,
  type PermissionId,
  PERMISSIONS,
  type PermissionLayer,
} from '@credo/shared';
import { ActionIcon, Anchor, Box, Group, Stack, Table, Text, TextInput } from '@mantine/core';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { weekdayDay } from '../day';
import { DAY } from './noteSample';
import { type ReactNode, useId, useState } from 'react';
import { GUIDELINE, type Contract, type PartState } from './guideline';
import { followedWords, heldWords } from './Charter';
import classes from './Gallery.module.css';
import {
  IconKey,
  IconMail,
  IconPhone,
  IconPlus,
  IconPower,
  IconSettings,
  IconTrash,
  IconUsers,
  IconX,
  IconClipboardList,
  IconHome,
  IconArrowLeft,
} from '@tabler/icons-react';
import { ActionButton } from '../components/atoms/ActionButton';
import { RecordFacts } from '../components/organisms/RecordFacts';
import { TurnUpright } from '../components/organisms/TurnUpright';
import { everyMatch, WindowRoot } from '../useMatches';
import { ActionMenu } from '../components/atoms/ActionMenu';
import { CheckList } from '../components/atoms/CheckList';
import { SettingSwitch } from '../components/atoms/SettingSwitch';
import { ChoicePills } from '../components/atoms/ChoicePills';
import { DayPills } from '../components/molecules/DayPills';
import { TickList } from '../components/atoms/TickList';
import { GroupColumns } from '../components/atoms/GroupColumns';
import { MenuGroup } from '../components/atoms/MenuGroup';
import { MenuRow } from '../components/atoms/MenuRow';
import { Fold } from '../components/atoms/Fold';
import { IconAction } from '../components/atoms/IconAction';
import { QrCode } from '../components/atoms/QrCode';
import { SettingsSection } from '../components/molecules/SettingsSection';
import { NumberingFields } from '../components/molecules/NumberingFields';
import { PersonAvatar } from '../components/atoms/PersonAvatar';
import { SideSwitch } from '../components/atoms/SideSwitch';
import { CountBox } from '../components/atoms/CountBox';
import { MapLink } from '../components/atoms/MapLink';
import { PersonName } from '../components/atoms/PersonName';
import { Tag } from '../components/atoms/Tag';
import { RightsBox, RightsKey } from '../components/organisms/RightsBox';
import { rightsBoxes } from '../permissionLabels';
import { differs, type Parent, pressed, pressedAll, shownOf } from '../rightsParent';
import { UnitWords } from '../components/atoms/UnitWords';
import { ValueBadge } from '../components/atoms/ValueBadge';
import { OpenableRow } from '../components/molecules/OpenableRow';
import { PhotoPreview } from '../components/molecules/PhotoPreview';
import { TickGroup } from '../components/molecules/TickGroup';
import { RowList } from '../components/organisms/RowList';
import { ActionRow } from '../components/atoms/ActionRow';
import { CopyCard, CopyText } from '../components/molecules/CopyText';
import { DataTable } from '../components/molecules/DataTable';
import { FormMessage } from '../components/molecules/FormMessage';
import { TableScroll } from '../components/atoms/TableScroll';
import { PageState } from '../components/organisms/PageState';
import { StaffNobody, StaffNoMatch } from '../parts/StaffStates';
import { PageTabs } from '../components/organisms/PageTabs';
import { PageFoot } from '../components/organisms/PageFoot';
import { RecordDock } from '../components/organisms/RecordDock';
import { BottomBar } from '../components/organisms/BottomBar';
import { MadeDays } from '../parts/MadeDays';
import { SaveBar } from '../components/organisms/SaveBar';
import { AddAct } from '../components/molecules/AddAct';
import { Panel } from '../components/organisms/Panel';
import { priceOf } from '../number';
import { SIGN_IN_LINK } from './Photos';
import { NOTHING, SAMPLES, useLanguage, SAMPLE_SLOT } from './samples';
import { ICON_SIZES, ORDER_ROWS, TYPE } from './tokens';

/** The contract of a part, by the name of its entry. */
export const contractOf = (part: string) =>
  GUIDELINE.contracts.find((contract) => contract.part === part);

/** A key of a theme table, as it is written in `tokens.ts`. */
const keyWords = ({ table, key }: Contract['decides'][number]['from'][number]) => `${table}.${key}`;

/** A part's contract in the side panel: what a screen gives it, what it decides, what it serves and holds. */
export function ContractPanel({ contract, built }: { contract: Contract; built?: boolean }) {
  return (
    <>
      <section className={classes.sideSection}>
        <h3 className={classes.sideHead}>Takes from a screen</h3>
        <ul className={classes.useLines}>
          {contract.takes.map(({ prop, is, line }) => (
            <li key={prop}>
              <code>{prop}</code> ({is}): {line}
            </li>
          ))}
        </ul>
      </section>
      <section className={classes.sideSection}>
        <h3 className={classes.sideHead}>Decides itself</h3>
        <ul className={classes.useLines}>
          {contract.decides.map(({ what, from }) => (
            <li key={what}>
              {what} <code>{from.map(keyWords).join(', ')}</code>
            </li>
          ))}
          {contract.fixes.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <Text size="sm" mt={6}>
          Serves: {contract.serves}. {heldWords(contract.heldBy)}{' '}
          {contract.followed === 'yes'
            ? followedWords(contract.followed)
            : built && contract.used
              ? `Built and in use; the screens do not all follow it yet: open item ${contract.followed.item} moves them.`
              : built
                ? `Built; the screens do not use it yet: open item ${contract.followed.item} moves them.`
                : `To come: open item ${contract.followed.item} builds it.`}
        </Text>
      </section>
    </>
  );
}

/** The states drawn in a phone's frame: the part's own look there is the point. */
const PHONE_STATES = new Set([
  'On a phone',
  'Four long tabs, on a phone',
  'Tallies, on a phone',
  'With a note, on a phone',
  'Wide, on a phone',
  'A phone’s folded rows',
  'No match, on a phone',
  'No match, on the other side, on a phone',
  'First time, on a phone',
  'Folded, on a phone',
  'Folded on a phone',
  'Open, on a phone',
  'A near day, on a phone',
  'Another day, on a phone',
  'No day, on a phone',
  'Refused, on a phone',
]);

/** The plates of a part to come, one for each state its contract names, drawn by `draw`. */
const platesOf = (part: string, draw: (state: PartState) => ReactNode) =>
  contractOf(part)!.states.map((state) => ({
    name: state.name,
    node: draw(state),
    // A state named "On a phone" is framed at the phone's width, the cause fixed once.
    ...(PHONE_STATES.has(state.name) ? { phone: true as const } : {}),
  }));

/** The words a message kind or a page state is drawn with, in the picked language: the dictionary's where a screen says them, else the samples'. */
function useStateWords() {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return (name: string) => {
    const read: Record<string, string> = {
      Forbidden: t('forbidden.text'),
      Nothing: t('nothing.text'),
      Failed: t('common.loadFailed'),
    };
    return read[name] ?? words.messages[name] ?? '';
  };
}

/** A form message at each kind, drawn by the part itself: the standing plate is a warning read at load, with a code above. */
function FormMessageSample({ state: { name } }: { state: PartState }) {
  const { t } = useTranslation();
  const words = useStateWords();
  return (
    <Stack w={394} maw="100%">
      {name === 'Standing' ? (
        <FormMessage kind="warning" standing title="ACME-01">
          {words(name)}
        </FormMessage>
      ) : name === 'With an act' ? (
        <FormMessage
          kind="error"
          act={
            <ActionButton meaning="other" onClick={NOTHING}>
              {t('common.retry')}
            </ActionButton>
          }
        >
          {words('Error')}
        </FormMessage>
      ) : name === 'With a cross' ? (
        <FormMessage kind="success" onClose={NOTHING}>
          {t('settings.saved')}
        </FormMessage>
      ) : (
        <FormMessage kind={name.toLowerCase() as 'error'}>{words(name)}</FormMessage>
      )}
    </Stack>
  );
}

export const FormMessageStates = platesOf('FormMessage', (state) => (
  <FormMessageSample state={state} />
));

/** A page state, drawn by the part itself: its title and words, its retry and its add; the staff list's phone states are drawn by the staff list's own parts (`StaffNobody`, `StaffNoMatch`). */
function PageStateSample({ state: { name } }: { state: PartState }) {
  const { t } = useTranslation();
  const words = useStateWords();
  if (name === 'No match, on a phone' || name === 'No match, on the other side, on a phone')
    return (
      <Stack w={394} maw="100%">
        <StaffNoMatch
          status="active"
          search="Hùng"
          filtered={false}
          countOn={() => (name === 'No match, on a phone' ? 0 : 3)}
          onShowOther={NOTHING}
          onClearSearch={NOTHING}
          onClear={NOTHING}
        />
      </Stack>
    );
  if (name === 'First time, on a phone')
    return (
      <Stack w={394} maw="100%">
        <StaffNobody phone canAdd addTo="/staff/new" importFile={null} />
      </Stack>
    );
  const state =
    name === 'Not found'
      ? 'notFound'
      : name === 'First time'
        ? 'empty'
        : (name.toLowerCase() as 'loading');
  const titles: Record<string, string> = {
    Loading: t('common.loading'),
    Failed: t('common.loadFailed'),
    Forbidden: t('forbidden.title'),
    Nothing: t('nothing.title'),
    Empty: t('staff.emptyTitle'),
    'First time': t('staff.emptyTitle'),
    'Not found': words('Not found'),
  };
  return (
    <Stack w={394} maw="100%">
      <PageState
        state={state}
        title={titles[name]}
        mark={name === 'First time' ? <IconUsers size={ICON_SIZES.mark} /> : undefined}
        onRetry={NOTHING}
        add={<ActionButton meaning="other">{t('staff.add')}</ActionButton>}
      >
        {words(name)}
      </PageState>
    </Stack>
  );
}

/** Each state a page can be in instead of its body, at its contract's tone and role. */
export const PageStateStates = platesOf('PageState', (state) => <PageStateSample state={state} />);

/** A button at each meaning and look, drawn by the part itself: the page's one main action first. */
function ActionButtonSample({ name }: { name: string }) {
  const words = SAMPLES[useLanguage()];
  const meaning =
    (
      {
        Busy: 'main',
        Disabled: 'main',
        'Wide, on a phone': 'main',
        'With an icon': 'other',
        'Quiet danger': 'quietDanger',
      } as const
    )[name as 'Busy'] ?? (name.toLowerCase() as 'main');
  const label =
    {
      Main: words.mainAction,
      Other: words.otherAction,
      Quiet: words.quietAction,
      Danger: words.deleteRecord,
      'Quiet danger': words.deleteRecord,
    }[name as 'Main'] ?? words.save;
  return (
    <ActionButton
      meaning={meaning}
      busy={name === 'Busy'}
      disabled={name === 'Disabled'}
      wide={name === 'Wide, on a phone'}
      icon={name === 'With an icon' ? <IconPlus size={ICON_SIZES.button} /> : undefined}
    >
      {label}
    </ActionButton>
  );
}

/** The thirteen colours a company may pick, each on a filled button and on an outlined one, beside the default look of each. */
function ActionButtonColours() {
  const words = SAMPLES[useLanguage()];
  return (
    <Stack gap="xs" maw="100%">
      <Group gap="xs">
        <ActionButton meaning="main">{words.mainAction}</ActionButton>
        {FLOW_COLOURS.map((colour) => (
          <ActionButton key={colour} meaning="main" actColour={colour}>
            {colour}
          </ActionButton>
        ))}
      </Group>
      <Group gap="xs">
        <ActionButton meaning="other">{words.otherAction}</ActionButton>
        {FLOW_COLOURS.map((colour) => (
          <ActionButton key={colour} meaning="other" actColour={colour}>
            {colour}
          </ActionButton>
        ))}
      </Group>
    </Stack>
  );
}

export const ActionButtonStates = platesOf('ActionButton', ({ name }) =>
  name === 'In a colour' ? <ActionButtonColours /> : <ActionButtonSample name={name} />,
);

/** A block's buttons in a row, drawn by the part itself: one gap, at the end. */
function ActionRowSample({ name }: { name: string }) {
  const words = SAMPLES[useLanguage()];
  return (
    <Stack w={394} maw="100%">
      <ActionRow>
        {name === 'One' ? (
          <ActionButton meaning="main">{words.save}</ActionButton>
        ) : (
          <>
            <ActionButton meaning="quiet">{words.cancel}</ActionButton>
            <ActionButton meaning="other">{words.saveDraft}</ActionButton>
            <ActionButton meaning="main">{words.send}</ActionButton>
          </>
        )}
      </ActionRow>
    </Stack>
  );
}

export const ActionRowStates = platesOf('ActionRow', ({ name }) => <ActionRowSample name={name} />);

/** A table at its least width, drawn by the part itself: it scrolls sideways below it. */
function TableScrollSample() {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return (
    <Stack w={394} maw="100%">
      <TableScroll>
        <Table>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>{t('staff.colName')}</Table.Th>
              <Table.Th>{t('staff.colPhone')}</Table.Th>
              <Table.Th>{words.address}</Table.Th>
              <Table.Th>{t('nav.staff')}</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            <Table.Tr>
              <Table.Td>{words.shop}</Table.Td>
              <Table.Td>0901 000 000</Table.Td>
              <Table.Td>{words.shopAddress}</Table.Td>
              <Table.Td>3</Table.Td>
            </Table.Tr>
          </Table.Tbody>
        </Table>
      </TableScroll>
    </Stack>
  );
}

export const TableScrollStates = platesOf('TableScroll', () => <TableScrollSample />);

/** A table at each of its states, drawn by the part itself: an order's lines under their total, and a list whose name opens a page. */
function DataTableSample({ state: { name } }: { state: PartState }) {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  const language = useLanguage();
  const lines = name === 'Order lines';
  if (name === 'Many columns') {
    const heads = [
      t('staff.colName'),
      t('staff.colPhone'),
      t('person.emailTitle'),
      t('person.note'),
      t('fields.address'),
      t('person.department'),
    ];
    return (
      <Stack w={420} maw="100%">
        <DataTable
          stickyFirst
          columns={heads.map((heading) => ({ heading, oneLine: true, width: 160 }))}
          rows={words.people.map((person) => ({
            key: person.name,
            cells: [person.name, person.phone, ...heads.slice(2).map(() => '—')],
          }))}
        />
      </Stack>
    );
  }
  if (name === 'By day') {
    return (
      <Stack w={640} maw="100%">
        <DataTable
          columns={[
            { heading: t('orders.customer') },
            { heading: t('orders.amount'), number: true },
          ]}
          rows={words.lines.map((line, index) => ({
            key: line.name,
            ...(index === 0 ? { band: t('orders.dayToday') } : {}),
            ...(index === 1 ? { ground: ORDER_ROWS.urgent.bg } : {}),
            cells: [line.name, priceOf(line.amount, language)],
          }))}
        />
      </Stack>
    );
  }
  return (
    <Stack w={640} maw="100%">
      {lines ? (
        <DataTable
          columns={[
            { heading: t('orders.product') },
            { heading: t('orders.quantity'), number: true },
            { heading: t('orders.amount'), number: true },
          ]}
          rows={words.lines.map((line) => ({
            key: line.name,
            cells: [line.name, line.quantity, priceOf(line.amount, language)],
          }))}
          total={[
            t('orders.total'),
            words.lines.reduce((sum, line) => sum + line.quantity, 0),
            priceOf(
              words.lines.reduce((sum, line) => sum + line.amount, 0),
              language,
            ),
          ]}
        />
      ) : (
        <DataTable
          columns={[
            { heading: t('staff.colName') },
            { heading: t('staff.colPhone') },
            { heading: t('firstSetup.remove'), silent: true },
          ]}
          rows={words.people.map((person, index) => ({
            key: person.name,
            cells: [
              <Anchor key="name" component={Link} to={`/customers/${index + 1}`} underline="never">
                {person.name}
              </Anchor>,
              person.phone,
              <IconX key="cross" size={ICON_SIZES.button} aria-hidden />,
            ],
          }))}
        />
      )}
    </Stack>
  );
}

/** A table with a total line, and one whose name opens a page. */
export const DataTableStates = platesOf('DataTable', (state) => <DataTableSample state={state} />);

/** A panel at each of its states, drawn by the part itself: unnamed and named, over a line. */
function PanelSample({ state: { name } }: { state: PartState }) {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return (
    <Stack w={474} maw="100%">
      <Panel label={name === 'Named' ? t('services.storage') : undefined}>
        <Text>{words.changesKept}</Text>
      </Panel>
    </Stack>
  );
}

/** A panel with no name, and one named by its label. */
export const PanelStates = platesOf('Panel', (state) => <PanelSample state={state} />);

/** A menu row at each of its states, drawn by the part itself: a way on to an address, and an act with no icon or arrow. */
function MenuRowSample({ state: { name } }: { state: PartState }) {
  const { t } = useTranslation();
  return (
    <Stack
      w={394}
      maw="100%"
      gap={0}
      style={{ border: '1px solid var(--mantine-color-default-border)' }}
    >
      {name === 'A long grey line' ? (
        <>
          <MenuRow
            icon={IconSettings}
            to="/48b74d079/gallery/atoms/menu-row"
            line={`${t('person.passwordHint')} ${t('person.passwordHint')}`}
          >
            {t('nav.settings')}
          </MenuRow>
          <MenuRow icon={IconUsers} to="/48b74d079/gallery/atoms/menu-row">
            {t('nav.staff')}
          </MenuRow>
        </>
      ) : name === 'A way on' ? (
        <>
          <MenuRow icon={IconSettings} to="/48b74d079/gallery/atoms/menu-row">
            {t('nav.settings')}
          </MenuRow>
          <MenuRow icon={IconUsers} to="/48b74d079/gallery/atoms/menu-row">
            {t('nav.staff')}
          </MenuRow>
        </>
      ) : name === 'In a section' ? (
        <Box px="md">
          <MenuRow inset to="/48b74d079/gallery/atoms/menu-row" line="DH-261216-001">
            {t('orders.fromOrder')}
          </MenuRow>
        </Box>
      ) : name === 'With a tag' ? (
        <MenuRow
          icon={IconSettings}
          to="/48b74d079/gallery/atoms/menu-row"
          tag={<Tag>{t('settings.rootTag')}</Tag>}
        >
          {t('nav.settings')}
        </MenuRow>
      ) : name === 'With a colour' ? (
        <MenuRow
          icon={IconSettings}
          to="/48b74d079/gallery/atoms/menu-row"
          swatch="#3b5bdb"
          line={t('settings.palettes.indigo')}
        >
          {t('settings.group.branding.name')}
        </MenuRow>
      ) : name === 'A danger' ? (
        <MenuRow icon={IconTrash} to="/48b74d079/gallery/atoms/menu-row" danger>
          {t('operator.deleteClientMake')}
        </MenuRow>
      ) : name === 'A tick' ? (
        <>
          <MenuRow icon={IconSettings} tick={{ on: true, onChange: NOTHING }}>
            {t('nav.settings')}
          </MenuRow>
          <MenuRow icon={IconUsers} tick={{ on: false, onChange: NOTHING }}>
            {t('nav.staff')}
          </MenuRow>
        </>
      ) : name === 'Even' ? (
        <>
          <MenuRow
            even
            icon={IconSettings}
            to="/48b74d079/gallery/atoms/menu-row"
            line={t('settings.palettes.indigo')}
          >
            {t('settings.group.branding.name')}
          </MenuRow>
          <MenuRow even icon={IconUsers} to="/48b74d079/gallery/atoms/menu-row">
            {t('nav.staff')}
          </MenuRow>
        </>
      ) : (
        <MenuRow onClick={NOTHING}>{t('user.signOut')}</MenuRow>
      )}
    </Stack>
  );
}

/** A row that opens an address, and one that acts. */
export const MenuRowStates = platesOf('MenuRow', (state) => <MenuRowSample state={state} />);

/** A menu group at each of its states, drawn by the part itself: the rows in a bordered panel from 768, and the rows with no panel of their own. */
function MenuGroupSample({ state: { name } }: { state: PartState }) {
  const { t } = useTranslation();
  return (
    <Stack w={394} maw="100%" p="md">
      <MenuGroup framed={name === 'Framed'}>
        <MenuRow icon={IconSettings} to="/48b74d079/gallery/atoms/menu-group">
          {t('nav.settings')}
        </MenuRow>
        <MenuRow icon={IconUsers} to="/48b74d079/gallery/atoms/menu-group">
          {t('nav.staff')}
        </MenuRow>
        <MenuRow icon={IconSettings} to="/48b74d079/gallery/atoms/menu-group">
          {t('nav.settings')}
        </MenuRow>
      </MenuGroup>
    </Stack>
  );
}

/** A framed group and one with no panel of its own (its rows between two hairlines from 768 too). */
export const MenuGroupStates = platesOf('MenuGroup', (state) => <MenuGroupSample state={state} />);

/** Three groups drawn wide, two to a line: the first beside the second, the third under the first, the first the taller. */
function GroupColumnsSample() {
  const { t } = useTranslation();
  return (
    <Stack w={900} maw="100%" p="md">
      <GroupColumns>
        {[2, 1, 1].map((rows, group) => (
          <MenuGroup key={group} framed={false}>
            {Array.from({ length: rows }, (_, row) => (
              <MenuRow key={row} icon={IconSettings} to="/48b74d079/gallery/atoms/group-columns">
                {t('nav.settings')}
              </MenuRow>
            ))}
          </MenuGroup>
        ))}
      </GroupColumns>
    </Stack>
  );
}

/** The groups of a settings list, two to a line where the page is wide. */
export const GroupColumnsStates = platesOf('GroupColumns', () => <GroupColumnsSample />);

/** A list's add at each of its states, drawn by the part itself: a "+" to an address, one that acts when pressed, and the filled press with its word. */
function AddActSample({ state: { name } }: { state: PartState }) {
  const { t } = useTranslation();
  if (name === 'With a word')
    return <AddAct onClick={NOTHING} label={t('staff.add')} short={t('common.addShort')} />;
  return name === 'An address' ? (
    <AddAct to="/48b74d079/gallery/molecules/add-act" label={t('staff.add')} />
  ) : (
    <AddAct onClick={NOTHING} label={t('staff.add')} />
  );
}

/** An add that opens an address, and one that acts. */
export const AddActStates = platesOf('AddAct', (state) => <AddActSample state={state} />);

/** The sign-in link a copy button samples copy. */
const SAMPLE_LINK = 'https://an-phat.example/login';
/** The sign-in name and the first password the credentials card samples. */
const SAMPLE_NAME = 'EMP-0001';
const SAMPLE_PASSWORD = 'Lan-7429-Kho!';

/** A copy button at each of its states, drawn by the part itself: alone, and in a read-only field. */
function CopyTextSample({ state: { name } }: { state: PartState }) {
  const { t } = useTranslation();
  return (
    <Stack w={394} maw="100%">
      {name === 'Two rows in one card' ? (
        <CopyCard
          rows={[
            {
              value: SAMPLE_NAME,
              label: t('operator.copy'),
              about: t('addPerson.signInName'),
              field: t('addPerson.signInName'),
            },
            {
              value: SAMPLE_PASSWORD,
              label: t('operator.copy'),
              about: t('addPerson.firstPassword'),
              field: t('addPerson.firstPassword'),
            },
          ]}
        />
      ) : (
        <CopyText
          value={SAMPLE_LINK}
          label={t('operator.copy')}
          about={t('operator.link')}
          field={name === 'In its field' ? t('operator.link') : undefined}
        />
      )}
    </Stack>
  );
}

/** A copy button alone, one in its card, and the credentials' two rows in one card. */
export const CopyTextStates = platesOf('CopyText', (state) => <CopyTextSample state={state} />);

/** A tag at each of its states, drawn by the part itself: in the brand's tone, in a meaning's, and with a value that keeps its case. */
function TagSample({ state: { name } }: { state: PartState }) {
  const { t } = useTranslation();
  return (
    <Group>
      {name === 'In the brand’s tone' ? (
        <>
          <Tag>{t('team.you')}</Tag>
          <Tag>{t('permissions.custom')}</Tag>
        </>
      ) : name === 'With a value' ? (
        <Tag meaning="info" value="#2f7d6d">
          {t('settings.colourOwn')}
        </Tag>
      ) : (
        <>
          <Tag meaning="success">{t('staff.statusActive')}</Tag>
          <Tag meaning="danger">{t('services.silent')}</Tag>
          <Tag meaning="info">{t('services.unseen')}</Tag>
          <Tag meaning="warning">{t('services.differs')}</Tag>
        </>
      )}
    </Group>
  );
}

/** A count box at each of its states, drawn by the part itself and pressed: empty, with a number, locked, and wrong. */
function CountBoxSample({ state: { name } }: { state: PartState }) {
  const { t } = useTranslation();
  const [value, setValue] = useState<number | null>(
    { Empty: null, 'With a number': 3, Locked: 2, Wrong: 120 }[name as 'Empty'],
  );
  return (
    <CountBox
      value={value}
      onChange={setValue}
      label={t('firstSetup.number')}
      lessLabel={t('firstSetup.less')}
      moreLabel={t('firstSetup.more')}
      disabled={name === 'Locked'}
      invalid={name === 'Wrong'}
    />
  );
}

/** A count box empty, with a number, locked, and wrong. */
export const CountBoxStates = platesOf('CountBox', (state) => <CountBoxSample state={state} />);

/** A map link as the screens draw it: the pin and "Xem bản đồ", pressed to open the map in a new tab. */
export const MapLinkStates = platesOf('MapLink', () => (
  <MapLink url="https://maps.app.goo.gl/credo" />
));

/** A person's name as an order names them: a link to their page, and the name alone. */
export const PersonNameStates = platesOf('PersonName', (state) => (
  <PersonName
    name="Nguyễn Văn An"
    to={state.name === 'The name alone' ? undefined : '#'}
    quiet={state.name === 'A quiet link'}
  />
));

/** A tag in the brand's tone, one in each meaning's, and one with a value. */
export const TagStates = platesOf('Tag', (state) => <TagSample state={state} />);

const SAMPLE_ITEMS = [
  ['birthDate', 'setup.fieldBirthDate'],
  ['startDate', 'setup.fieldStartDate'],
  ['address', 'setup.fieldAddress'],
] as const;

/** A group of ticks at each of its states, drawn by the part itself: all, some and none ticked; a tick pressed is drawn so. */
function TickGroupSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const start = { 'All ticked': 3, 'Some ticked': 1, 'None ticked': 0 }[name as 'All ticked'];
  const [ticked, setTicked] = useState<Record<string, boolean>>(
    Object.fromEntries(SAMPLE_ITEMS.map(([key], at) => [key, at < start])),
  );
  return (
    <Stack w={394} maw="100%">
      <TickGroup
        label={t('setup.fieldPersonal')}
        items={SAMPLE_ITEMS.map(([key, word]) => ({
          key,
          label: t(word),
          ticked: ticked[key],
        }))}
        onChange={(key, value) => setTicked((was) => ({ ...was, [key]: value }))}
      />
    </Stack>
  );
}

export const TickGroupStates = platesOf('TickGroup', ({ name }) => <TickGroupSample name={name} />);

/** A row of a list at each of its states, drawn by the part itself: closed, a department's in its colour, open, and open with its removal refused. */
function OpenableRowSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  const [open, setOpen] = useState(name === 'Open' || name === 'Open, refused');
  const [checked, setChecked] = useState(true);
  return (
    <Stack w={394} maw="100%">
      <OpenableRow
        name={words.shop}
        slot={name === 'A department' ? SAMPLE_SLOT : undefined}
        note={t('setup.people', { count: 5 })}
        {...(name === 'With a tick'
          ? {
              mark: t('setup.ownKindChoice'),
              tick: {
                label: `${t('setup.ownInList')}: ${words.shop}`,
                words: t('setup.ownInList'),
                checked,
                onChange: setChecked,
              },
            }
          : {})}
        open={open}
        onToggle={() => setOpen(!open)}
        openLabel={t('setup.edit', { name: words.shop })}
      >
        {name === 'Open, refused' ? (
          <FormMessage kind="warning">{t('setup.stillInDepartment', { count: 5 })}</FormMessage>
        ) : (
          <Text>{t('setup.name')}</Text>
        )}
      </OpenableRow>
    </Stack>
  );
}

export const OpenableRowStates = platesOf('OpenableRow', ({ name }) => (
  <OpenableRowSample name={name} />
));

/** A list of rows at each of its states, drawn by the part itself: full, and empty. */
function RowListSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  const [open, setOpen] = useState<number | null>(null);
  const names = [words.shop, words.person];
  return (
    <Stack w={394} maw="100%">
      <RowList
        rows={
          name === 'Empty'
            ? []
            : (name === 'Fixed' ? names.slice(0, 1) : names).map((each, at) => (
                <OpenableRow
                  key={each}
                  name={each}
                  note={t('setup.people', { count: at + 2 })}
                  open={open === at}
                  onToggle={() => setOpen(open === at ? null : at)}
                  openLabel={t('setup.edit', { name: each })}
                />
              ))
        }
        {...(name === 'Fixed' ? {} : { addLabel: t('setup.add'), onAdd: () => setOpen(null) })}
        empty={t('setup.none')}
      />
    </Stack>
  );
}

export const RowListStates = platesOf('RowList', ({ name }) => <RowListSample name={name} />);

/** A flat square, the one drawn photo of the samples. */
const SAMPLE_PHOTO =
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="%23868e96"/></svg>';

/** Nine departments, record data that no language moves, one for each colour slot of the company's palette: the department at place `n` is slot `n + 1`. */
const SAMPLE_DEPARTMENTS = [
  'Kho',
  'Kế toán',
  'Kỹ thuật',
  'Marketing',
  'Giao hàng',
  'Thu mua',
  'Văn phòng',
  'Kinh doanh',
  'Chăm sóc khách hàng',
] as const;

/** An avatar at each of its states, drawn by the part itself, in a list's row and on a page: a photo, two letters, one letter, the department’s colour beside its name, none, locked, at each place. */
function PersonAvatarSample({ name }: { name: string }) {
  const words = SAMPLES[useLanguage()];
  const shown = {
    'A photo': { letters: avatarLetters(words.person), photo: SAMPLE_PHOTO },
    'One letter': { letters: avatarLetters(words.person), photo: null },
    'A name of one word': { letters: avatarLetters(words.person.split(' ')[0]), photo: null },
    'A camera': { letters: avatarLetters(words.person), photo: SAMPLE_PHOTO },
    'On a phone': { letters: avatarLetters(words.person), photo: null },
    'No department': { letters: avatarLetters(words.person), photo: null },
    Locked: { letters: avatarLetters(words.person), photo: null },
    'Not named yet': { letters: avatarLetters(words.person), photo: null },
  }[name as 'A photo'];
  if (name === 'A department') {
    // Each avatar beside the words of its department: the nine colours, the avatar the words' own.
    return (
      <Group>
        {SAMPLE_DEPARTMENTS.map((department, at) => (
          <Group key={department} gap="xs" wrap="nowrap">
            <PersonAvatar
              name={words.person}
              letters={avatarLetters(words.person)}
              slot={at + 1}
              place="list"
            />
            <UnitWords department={department} slot={at + 1} />
          </Group>
        ))}
      </Group>
    );
  }
  const places =
    name === 'A camera' || name === 'On a phone'
      ? (['page'] as const)
      : (['row', 'list', 'page'] as const);
  return (
    <Group>
      {places.map((place) => (
        <PersonAvatar
          key={place}
          name={words.person}
          place={place}
          slot={name === 'No department' ? null : SAMPLE_SLOT}
          locked={name === 'Locked' || undefined}
          nameless={name === 'Not named yet' || undefined}
          onChange={name === 'A camera' ? NOTHING : undefined}
          {...shown}
        />
      ))}
    </Group>
  );
}

/** Two choices of a list (a contract type), record data that no language moves. */
const SAMPLE_CHOICES = ['Chính thức', 'Thử việc'] as const;

/** A value badge: two choices of a list, one tone. */
function ValueBadgeSample() {
  return (
    <Group gap="xs">
      {SAMPLE_CHOICES.map((choice) => (
        <ValueBadge key={choice} value={choice} />
      ))}
    </Group>
  );
}

export const ValueBadgeStates = platesOf('ValueBadge', () => <ValueBadgeSample />);

/** The department and the position as words, at each state: on a row's line, in the line's own size. */
function UnitWordsSample({ name }: { name: string }) {
  const words = SAMPLES[useLanguage()];
  return (
    <Box w={name.endsWith('arrow place') ? 130 : 394} maw="100%" px="md" fz="sm">
      <UnitWords
        department={name.startsWith('No department') ? null : words.departmentValue}
        slot={SAMPLE_SLOT}
        position={name === 'No position' ? null : words.staffMember}
        locked={name === 'Locked'}
      />
    </Box>
  );
}

export const UnitWordsStates = platesOf('UnitWords', ({ name }) => <UnitWordsSample name={name} />);

export const PersonAvatarStates = platesOf('PersonAvatar', ({ name }) => (
  <PersonAvatarSample name={name} />
));

/** The preview at each of its states, drawn by the part itself: a picture, then the letters. */
function PhotoPreviewSample({ name }: { name: string }) {
  const words = SAMPLES[useLanguage()];
  return (
    <PhotoPreview
      name={words.person}
      letters={avatarLetters(words.person)}
      photo={name === 'A photo' ? SAMPLE_PHOTO : null}
    />
  );
}

export const PhotoPreviewStates = platesOf('PhotoPreview', ({ name }) => (
  <PhotoPreviewSample name={name} />
));

/** A fold in each of its states, with the words of the staff add's own (closed, open) and of a person's page (a ruled row, held open, the danger row in red). */
function FoldSample({ state: { name } }: { state: PartState }) {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  const inside = (
    <Stack>
      <TextInput label={t('addPerson.shortName')} defaultValue={words.shortName} />
      <TextInput label={t('addPerson.note')} />
    </Stack>
  );
  const line = `${t('addPerson.shortName')}, ${t('addPerson.note')}`;
  return (
    <Stack w={394} maw="100%">
      {name === 'Closed' && (
        <Fold title={t('addPerson.more')} line={line}>
          {inside}
        </Fold>
      )}
      {name === 'Open' && (
        <Fold title={t('addPerson.more')} line={line} startOpen>
          {inside}
        </Fold>
      )}
      {name === 'One fact, open' && (
        <Fold
          title={t('lists.customers.address')}
          line={words.shopAddress}
          titleProps={TYPE.rowTitle}
          ruled
          startOpen
        >
          <Text>{words.shopAddress}</Text>
        </Fold>
      )}
      {name === 'A number and its call' && (
        <Fold
          title={t('person.contacts')}
          line={words.phone}
          titleProps={TYPE.rowTitle}
          ruled
          call={
            <IconAction
              label={t('staff.call')}
              icon={<IconPhone size={ICON_SIZES.button} />}
              href={`tel:${words.phone}`}
            />
          }
        >
          {inside}
        </Fold>
      )}
      {name === 'A row of a list' && (
        <Fold title={t('person.contacts')} line={words.phone} titleProps={TYPE.rowTitle} ruled>
          {inside}
        </Fold>
      )}
      {name === 'Nothing held' && (
        <Fold
          title={t('person.note')}
          line={t('person.nothingYet')}
          lineEmpty
          titleProps={TYPE.rowTitle}
          ruled
        >
          {inside}
        </Fold>
      )}
      {name === 'Held open' && (
        <Fold title={t('person.contacts')} titleProps={TYPE.rowTitle} ruled open>
          {inside}
        </Fold>
      )}
      {name === 'In red' && (
        <Fold title={t('parts.dangerZone')} titleProps={TYPE.rowTitle} danger ruled>
          {inside}
        </Fold>
      )}
    </Stack>
  );
}

export const FoldStates = platesOf('Fold', (state) => <FoldSample state={state} />);

/** The code, drawn by the part itself, for a sample sign-in link. */
function QrCodeSample() {
  const { t } = useTranslation();
  return <QrCode value={SIGN_IN_LINK} label={t('person.qrImage')} />;
}

export const QrCodeStates = platesOf('QrCode', () => <QrCodeSample />);

/** A section of a settings page, drawn by the part itself: its title over a field, with its line under the title, or the title at the left and the field at the right in two columns, the head's column 9 rem, or 18 rem where it is a sentence; on a phone, a fold closed at first with its line of what it holds. */
function SettingsSectionSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return (
    <Stack w={name === 'Two columns' || name === 'Wide head' ? 960 : 600} maw="100%">
      <SettingsSection
        title={t('settings.identity')}
        line={name === 'Title only' ? undefined : words.sectionLine}
        split={name === 'Two columns' || name === 'Wide head'}
        wide={name === 'Wide head'}
        fold={
          name === 'Folded, on a phone'
            ? { line: t('settings.foldPictures', { count: 2 }) }
            : undefined
        }
      >
        <TextInput label={t('addPerson.shortName')} defaultValue={words.shortName} />
      </SettingsSection>
    </Stack>
  );
}

export const SettingsSectionStates = platesOf('SettingsSection', ({ name }) => (
  <SettingsSectionSample name={name} />
));

/** The numbering boxes, drawn by the part itself: the example line moves as the boxes are typed; a refusal is said under the prefix box. */
function NumberingFieldsSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const [value, setValue] = useState({
    prefix: 'DH-',
    digits: name === 'Not a numbering' ? '0' : '3',
  });
  return (
    <Stack w={name === 'On a phone' ? 394 : 600} maw="100%">
      <NumberingFields
        value={value}
        onChange={setValue}
        error={
          name === 'Refused'
            ? t('documents.prefixTaken', { other: t('settings.group.deliveries.name') })
            : undefined
        }
        example={({ prefix, digits }) =>
          t('documents.example', { code: `${prefix}261218-${'1'.padStart(digits, '0')}` })
        }
      />
    </Stack>
  );
}

export const NumberingFieldsStates = platesOf('NumberingFields', ({ name }) => (
  <NumberingFieldsSample name={name} />
));

/** A switch at each of its states, drawn by the part itself: the first side chosen, the second; a side pressed is drawn chosen. */
function SideSwitchSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const [side, setSide] = useState(name === 'Second side' ? 'by' : 'to');
  const counted = name === 'With counts';
  return (
    <Stack w={394} maw="100%">
      <SideSwitch
        label={t('history.title')}
        value={side}
        sides={[
          { value: 'to', label: t('history.side.to'), count: counted ? 7 : undefined },
          { value: 'by', label: t('history.side.by'), count: counted ? 1 : undefined },
        ]}
        onChange={setSide}
      />
    </Stack>
  );
}

export const SideSwitchStates = platesOf('SideSwitch', ({ name }) => (
  <SideSwitchSample name={name} />
));

/** The rights box at each of its states, drawn by the part itself: a department's ticks, a right that needs another, a position's dash and dots, a person's dots, the customers' box; a press changes the layer. */
function RightsBoxSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const [layer, setLayer] = useState<PermissionLayer>(
    {
      'A right that needs another': { 'customers.canView': false, 'customers.canCreate': true },
      'A position’s dash and dots': { 'staff.canEdit': true, 'staff.canCreate': false },
      'A person’s dots': { 'staff.canView': false, 'staff.canCreate': true },
      'Folded on a phone': { 'staff.canView': false, 'staff.canCreate': true },
      'A whole box ticked': Object.fromEntries(
        PERMISSIONS.filter((id) => id.startsWith('staff.')).map((id) => [id, true]),
      ),
      'A whole box empty': {},
      'A position’s pale dash': {},
      'A box read only': { 'staff.canView': true },
      'A box of one right': {},
    }[name as 'A person’s dots'] ?? {
      'staff.canView': true,
      'staff.canEdit': true,
      'customers.canView': true,
    },
  );
  const [staff, , customers] = rightsBoxes(t);
  const [, settings] = rightsBoxes(t);
  const box =
    name === 'A right that needs another' || name === 'The customers’ box'
      ? customers
      : name === 'A box of one right'
        ? settings
        : staff;
  // a position's departments agree on view and refuse the rest but "add", on which they differ; a person's department and position give view and add
  const parent: ((id: PermissionId) => Parent) | null =
    name === 'A position’s dash and dots'
      ? (id) => (id === 'staff.canCreate' ? 'depends' : id === 'staff.canView')
      : name === 'A person’s dots' || name === 'Folded on a phone'
        ? (id) => id === 'staff.canView' || id === 'staff.canCreate'
        : name === 'A position’s pale dash'
          ? (id) => (id === 'staff.canCreate' ? 'depends' : false)
          : null;
  return (
    <Stack w={720} maw="100%">
      {parent && (
        <RightsKey
          depends={
            name === 'A position’s dash and dots' || name === 'A position’s pale dash'
              ? t('permissions.dependsDepartment')
              : undefined
          }
          differs={t(
            name === 'A person’s dots' || name === 'Folded on a phone'
              ? 'permissions.differsPerson'
              : 'permissions.differsDepartment',
          )}
        />
      )}
      <RightsBox
        box={box}
        shown={(id) => shownOf(layer[id], parent?.(id))}
        dotted={(id) => differs(layer[id], parent?.(id))}
        differs={t(
          name === 'A person’s dots' || name === 'Folded on a phone'
            ? 'permissions.differsPerson'
            : 'permissions.differsDepartment',
        )}
        needs={(id) =>
          layer[id] === true && layer['customers.canView'] === false && id !== 'customers.canView'
            ? `“${t('permissions.act.view')}”`
            : undefined
        }
        reading={name === 'A box read only' || name === 'Folded on a phone'}
        fold={name === 'Folded on a phone'}
        all={t('permissions.all', { area: box.title })}
        onPressAll={() =>
          setLayer((now) =>
            pressedAll(
              now,
              [...box.first, ...box.second].map(({ id }) => id),
              (id) => parent?.(id),
            ),
          )
        }
        onPress={(id) =>
          setLayer(({ [id]: own, ...rest }) => {
            const next = pressed(own, parent?.(id));
            return next === undefined ? rest : { ...rest, [id]: next };
          })
        }
      />
    </Stack>
  );
}

export const RightsBoxStates = platesOf('RightsBox', ({ name }) => <RightsBoxSample name={name} />);

/** The password's five rules at each of its states, drawn by the part itself: none met, the first three met, all met. */
function CheckListSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const met = { 'None met': 0, 'Some met': 3, 'All met': 5 }[name as 'None met'];
  return (
    <Stack w={394} maw="100%">
      <CheckList
        lines={PASSWORD_CHECKS.map(({ key }, at) => ({
          text: t(`person.passwordRules.${key}`),
          met: at < met,
        }))}
      />
    </Stack>
  );
}

/** A setting's switch drawn at each of its looks, pressed to flip as a screen would. */
function SettingSwitchSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const [on, setOn] = useState(false);
  return (
    <Stack w={394} maw="100%">
      <SettingSwitch
        label={t('settings.prices.switch')}
        checked={on}
        onChange={setOn}
        start={name === 'At the row’s end'}
        named={name === 'Named only'}
      />
    </Stack>
  );
}

/** The switch after its word, at the row's end, and named for a reader of the screen only. */
export const SettingSwitchStates = platesOf('SettingSwitch', ({ name }) => (
  <SettingSwitchSample name={name} />
));

/** Pills as a filter's radios, its ticks and a day's presses, pressed as a screen would. */
function ChoicePillsSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const id = useId();
  const several = name === 'Several at once';
  const [on, setOn] = useState<string[]>(several ? ['today', 'tomorrow'] : ['today']);
  return (
    <Stack w={394} maw="100%" gap="xs">
      <span id={id}>{t('orders.deliverOn')}</span>
      <ChoicePills
        mode={several ? 'several' : name === 'Presses' ? 'press' : 'one'}
        labelledBy={id}
        pills={[
          { value: 'today', label: t('fields.presetToday') },
          { value: 'tomorrow', label: t('fields.presetTomorrow') },
          { value: 'other', label: t('fields.dayOther') },
        ]}
        isOn={(value) => on.includes(value)}
        onPress={(value) =>
          setOn(
            several
              ? on.includes(value)
                ? on.filter((one) => one !== value)
                : [...on, value]
              : [value],
          )
        }
      />
    </Stack>
  );
}

/** Radios, ticks and presses. */
export const ChoicePillsStates = platesOf('ChoicePills', ({ name }) => (
  <ChoicePillsSample name={name} />
));

/** A delivery day's pills at each of their looks, pressed as a screen would. */
function DayPillsSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const [chosen, setChosen] = useState<string | null>(
    name.startsWith('No day') ? null : name.startsWith('Another') ? 'other' : 'tomorrow',
  );
  return (
    <Stack w={358} maw="100%">
      <DayPills
        label={t('orders.deliverOn')}
        day={chosen === null ? '' : weekdayDay(DAY, language)}
        pills={[
          { value: 'tomorrow', label: t('fields.presetTomorrow') },
          { value: 'today', label: t('fields.presetToday') },
          { value: 'other', label: t('fields.dayOther') },
        ]}
        chosen={chosen}
        onPress={setChosen}
        error={name.startsWith('Refused') ? t('orders.orderDateNeeded') : undefined}
      />
    </Stack>
  );
}

/** A near day, another, none, and a refused one. */
export const DayPillsStates = platesOf('DayPills', ({ name }) => <DayPillsSample name={name} />);

/** A column of ticks drawn at each of its looks, pressed as a screen would. */
function TickListSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const [ticked, setTicked] = useState<Record<string, boolean>>({ shortName: true });
  const held = name === 'A line and a held tick';
  return (
    <Stack w={394} maw="100%">
      <TickList
        items={SAMPLE_ITEMS.slice(0, 3).map(([key, word], at) => ({
          key,
          label: t(word),
          ticked: held && at === 0 ? true : (ticked[key] ?? false),
          disabled: held && at === 0,
          description: held && at === 0 ? t('setup.fieldPersonal') : undefined,
        }))}
        onChange={(key, value) => setTicked((was) => ({ ...was, [key]: value }))}
      />
    </Stack>
  );
}

/** Plain ticks, and a tick with a line that is held. */
export const TickListStates = platesOf('TickList', ({ name }) => <TickListSample name={name} />);

/** A framed list of rules, none, some and all of them met. */
export const CheckListStates = platesOf('CheckList', ({ name }) => <CheckListSample name={name} />);

/** The act menu at each of its states, drawn by the part itself and opened by a press: plain acts, and a danger last. */
function ActionMenuSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const acts = [
    {
      label: t('person.emailChange'),
      icon: <IconMail size={ICON_SIZES.field} />,
      onClick: NOTHING,
    },
    ...(name === 'With a danger'
      ? [
          {
            label: t('person.switchOff'),
            icon: <IconPower size={ICON_SIZES.field} />,
            onClick: NOTHING,
            danger: true,
          },
        ]
      : [
          {
            label: t('person.openPassword'),
            icon: <IconKey size={ICON_SIZES.field} />,
            onClick: NOTHING,
          },
        ]),
  ];
  return (
    <Stack mih={160} w={394} maw="100%" align="flex-end">
      <ActionMenu label={t('person.moreActs')} acts={acts} />
    </Stack>
  );
}

/** The menu of acts with plain acts, and with a danger. */
export const ActionMenuStates = platesOf('ActionMenu', ({ name }) => (
  <ActionMenuSample name={name} />
));

/** The tabs of a person's page at each state: the first open, and a later one, each pressable. */
function PageTabsSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  const [open, setOpen] = useState(
    name === 'First open' || name === 'With counts' ? 'profile' : 'history',
  );
  const [step, setStep] = useState('0');
  if (name === 'Four long tabs, on a phone') {
    const labels = [...words.stepTabs.slice(0, 3), words.longStepTab];
    return (
      <PageTabs
        tabs={labels.map((label, index) => ({
          value: String(index),
          label,
          panel: <Text>{label}</Text>,
        }))}
        value={step}
        onChange={setStep}
      />
    );
  }
  if (name === 'Tallies, on a phone')
    return (
      <PageTabs
        tally
        tabs={words.stepTabs.slice(0, 3).map((label, index) => ({
          value: String(index),
          label: label.split(' · ')[0],
          count: Number(label.split(' · ')[1]),
          panel: <Text>{label}</Text>,
        }))}
        value={step}
        onChange={setStep}
      />
    );
  const counted = name === 'With counts';
  const tab = (value: 'profile' | 'signIn' | 'permissions' | 'history', count: number) => ({
    value,
    label: t(`person.tab.${value}`),
    panel: <Text>{`${t(`person.tab.${value}`)}: ${words.person}`}</Text>,
    ...(counted ? { count } : {}),
  });
  return (
    <Stack w={520} maw="100%">
      <PageTabs
        tabs={[tab('profile', 3), tab('signIn', 0), tab('permissions', 12), tab('history', 5)]}
        value={open}
        onChange={setOpen}
      />
    </Stack>
  );
}

/** The tabs open on the first and on a later one. */
export const PageTabsStates = platesOf('PageTabs', ({ name }) => <PageTabsSample name={name} />);

/** The save bar at each state, in a form: counting changes and holding the save back for a problem. */
function SaveBarSample({ name }: { name: string }) {
  const { t } = useTranslation();
  return (
    <Stack w={640} maw="100%">
      <SaveBar
        fields={[t('person.phone'), t('person.note')]}
        problem={name === 'A problem' ? t('fields.invalidDate') : null}
        count={name !== 'Changes, not counted'}
        busy={false}
        onUndo={NOTHING}
      />
    </Stack>
  );
}

/** The bar with its changes, and with a problem; each in a PC frame, since the bar is pinned to its screen's foot and two bars would otherwise stack at the gallery window's. */
export const SaveBarStates = platesOf('SaveBar', ({ name }) => <SaveBarSample name={name} />).map(
  (plate) => ({ ...plate, pc: true as const }),
);

/** The foot of a page with no bar under it, in the page and pinned on a phone. */
function PageFootSample() {
  const { t } = useTranslation();
  return (
    <Stack w={394} maw="100%" mih={160} justify="flex-end">
      <PageFoot
        message={<FormMessage kind="error">{t('person.saveFailed')}</FormMessage>}
        main={
          <ActionButton meaning="main" onClick={NOTHING}>
            {t('settings.save')}
          </ActionButton>
        }
        quiet={
          <ActionButton meaning="quiet" onClick={NOTHING}>
            {t('parts.cancel')}
          </ActionButton>
        }
      />
    </Stack>
  );
}

export const PageFootStates = platesOf('PageFoot', () => <PageFootSample />);

/** A record page's dock, on a phone: the back, and the list's and the home page's presses in one pill. */
function RecordDockSample() {
  const { t } = useTranslation();
  return (
    <Stack w={394} maw="100%" mih={120} justify="flex-end">
      <RecordDock
        back={t('dock.back')}
        onBack={NOTHING}
        list={{ to: '/orders', label: t('nav.orders'), icon: IconClipboardList }}
        home={{ to: '/home', label: t('dock.home'), icon: IconHome }}
      />
    </Stack>
  );
}

export const RecordDockStates = platesOf('RecordDock', () => <RecordDockSample />);

/** A page's bottom bar, on a phone: the back press and the main press filling the rest; drawn by the part at its measures. */
function BottomBarSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return (
    <Stack w={394} maw="100%" mih={120} justify="flex-end">
      <BottomBar
        note={name === 'With a note, on a phone' && <Text size="sm">{words.shopAddress}</Text>}
      >
        <ActionIcon variant="default" aria-label={t('dock.back')} onClick={NOTHING}>
          <IconArrowLeft aria-hidden />
        </ActionIcon>
        <ActionButton meaning="main" wide onClick={NOTHING}>
          {t('settings.save')}
        </ActionButton>
      </BottomBar>
    </Stack>
  );
}

export const BottomBarStates = platesOf('BottomBar', ({ name }) => <BottomBarSample name={name} />);

/** The line over a list read in days, growing, stopped at a day it could not read, and whole. */
function MadeDaysSample({ name }: { name: string }) {
  return (
    <Stack w={394} maw="100%">
      <MadeDays
        kind="deliveries"
        readFrom={name === 'Whole' ? '2026-09-17' : '2026-11-03'}
        to="2026-12-15"
        whole={name === 'Whole'}
        stopped={name === 'Stopped'}
        onRetry={NOTHING}
      />
    </Stack>
  );
}

export const MadeDaysStates = platesOf('MadeDays', ({ name }) => <MadeDaysSample name={name} />);

/** A record's card: a customer's facts with a pencil, a choice as a badge and a full row, and two subjects with a foot. */
function RecordFactsSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  const cells = [
    {
      key: 'phone',
      label: t('person.phone'),
      value: words.phone,
      act: { words: t('person.edit'), onPress: NOTHING, pencil: true },
    },
    { key: 'department', label: t('person.department'), value: words.departmentValue, badge: true },
    { key: 'address', node: <Text size="sm">{words.shopAddress}</Text>, full: true },
  ];
  return (
    <Stack w={720} maw="100%">
      <RecordFacts
        groups={
          name === 'Two subjects'
            ? [
                { key: 'who', facts: cells },
                {
                  key: 'own',
                  facts: [{ key: 'name', label: t('addPerson.name'), value: words.person }],
                  foot: (
                    <ActionButton meaning="quiet" onClick={NOTHING}>
                      {t('person.edit')}
                    </ActionButton>
                  ),
                },
              ]
            : [{ key: 'who', facts: cells }]
        }
      />
    </Stack>
  );
}

export const RecordFactsStates = platesOf('RecordFacts', ({ name }) => (
  <RecordFactsSample name={name} />
));

export const TurnUprightStates = platesOf('TurnUpright', () => (
  <WindowRoot value={everyMatch}>
    <Box h={320}>
      <TurnUpright />
    </Box>
  </WindowRoot>
));
