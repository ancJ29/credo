import { avatarLetters, FLOW_COLOURS, type FlowColour } from '@credo/shared';
import { CountSelectStates, DaysFilterStates } from './FilterStates';
import {
  Badge,
  Box,
  Button,
  Checkbox,
  Divider,
  Group,
  Paper,
  Stack,
  Text,
  TextInput,
  useMantineTheme,
} from '@mantine/core';
import { PasswordBox } from '../components/atoms/PasswordBox';
import { type ReactNode, useState } from 'react';
import type { Language } from '@credo/shared';
import { useTranslation } from 'react-i18next';
import {
  IconBuilding,
  IconDeviceDesktop,
  IconHistory,
  IconInfoCircle,
  IconFingerprint,
  IconKey,
  IconKeyboard,
  IconLock,
  IconTrash,
  IconQrcode,
  IconUser,
} from '@tabler/icons-react';
import { BackLink } from '../components/atoms/BackLink';
import { BrandName } from '../components/atoms/BrandName';
import { DoorButton } from '../components/atoms/DoorButton';
import { DoorHeading } from '../components/atoms/DoorHeading';
import { Caption } from '../components/atoms/Caption';
import { PHOTO_SIDE, PhotoGap } from '../components/atoms/PhotoGap';
import { CardFrame } from '../components/atoms/CardFrame';
import { StepPress } from '../components/atoms/StepPress';
import { ToneFrame } from '../components/atoms/ToneFrame';
import { FieldLabel } from '../components/atoms/FieldLabel';
import { FrameVersion } from '../parts/FrameVersion';
import { HeaderLogo } from '../components/atoms/HeaderLogo';
import { LanguageFlag } from '../components/atoms/LanguageFlag';
import { PickerSheet } from '../components/organisms/PickerSheet';
import { LanguageRow } from '../components/molecules/LanguageRow';
import { LogoTile } from '../components/atoms/LogoTile';
import { PersonAvatar } from '../components/atoms/PersonAvatar';
import { StatusBadge, type Status } from '../components/atoms/StatusBadge';
import { NoteMark } from '../components/atoms/NoteMark';
import { StopNumber } from '../components/atoms/StopNumber';
import { BrandBand } from '../components/molecules/BrandBand';
import { ActList } from '../components/atoms/ActList';
import { RecordCode } from '../components/atoms/RecordCode';
import { DetailField } from '../components/molecules/DetailField';
import { PasswordBoxStates } from './PasswordStates';
import { PhoneInputStates, PhoneTextStates } from './PhoneStates';
import {
  CardStates,
  FieldActStates,
  MoveRowStates,
  RecordActsStates,
  RegisterStates,
  SaveMessageStates,
  NewVersionStates,
} from './RecordStates';
import { SectionTitle } from '../components/molecules/SectionTitle';
import { DoorCard } from '../components/organisms/DoorCard';
import { DoorPage } from '../components/organisms/DoorPage';
import { PageHeader } from '../components/organisms/PageHeader';
import { DangerZone } from '../components/organisms/DangerZone';
import { SectionCard } from '../components/organisms/SectionCard';
import { NoteBlock } from '../components/molecules/NoteBlock';
import { CREDO_BRAND } from '../brand';
import { headerLook } from '../frame/Shell';
import { LANGUAGE_NAMES } from '../i18n';
import { languageChoices } from '../languageChoices';
import { Charter } from './Charter';
import { ScanCard } from './ScanStates';
import { SignUpCard, UnknownAddressSample } from './SignUpStates';
import { ColourScope } from './ColourScope';
import { PALETTES } from './palettes';
import { drawnLogos } from '../logoSet';
import { ICON_SIZES, TYPE, WEIGHTS } from './tokens';
import { ChoiceCardStates, ChoiceStates } from './Choices';
import {
  AmountBoxStates,
  BarPressStates,
  CustomerBoxStates,
  HeldPhotosStates,
  LineRowsStates,
  PickLinesStates,
  PicksTableStates,
  OpenPressStates,
  ToneBoxStates,
} from './DeliveryStates';
import { MenuStates } from './Menus';
import { SwatchStates } from './SwatchStates';
import { PhotoStates, PICTURE_ON_COLOUR } from './Photos';
import { CameraViewStates } from './CameraStates';
import { LinkStates } from './Links';
import { DialogStates } from './Dialog';
import { FieldStates } from './Fields';
import { NOTHING, SAMPLES, useLanguage, SAMPLE_SLOT } from './samples';
import { OnTheBrand, OnTheLinks } from './OnTheBrand';
import {
  ConfirmPageStates,
  RecordPageStates,
  SettingsPageStates,
  BrandPreviewStates,
  IconPreviewStates,
  IdentityFieldsStates,
  PictureFieldStates,
  FormPageStates,
  ImportPageStates,
  ListPageStates,
  MenuPageStates,
} from './Pages';
import { DaySheetStates } from './DayCloseStates';
import { PhonePageStates } from './DriverPageStates';
import { FlowViewStates, StepSheetStates } from './FlowViewStates';
import { StepPeopleStates } from './StepPeopleStates';
import { StockChoicesStates } from './StockChoicesStates';
import { ProductStockStates } from './ProductStockStates';
import { TicksPageStates } from './TicksPageStates';
import { PagerStates } from './PagerStates';
import { LinesStates } from './LinesStates';
import { PickTableStates } from './PickTableStates';
import { OwnFieldStates } from './OwnFieldStates';
import { OrderMessageStates } from './OrderMessageStates';
import {
  FilterDrawerStates,
  SearchRowStates,
  GroupedListStates,
  ListTitleRowStates,
  ListRowStates,
  PickerSheetStates,
  MenuSheetStates,
  TextSizeChoiceStates,
  PlaceholderStates,
  PullMarkStates,
  BottomSheetStates,
  SearchBoxStates,
  QuickActsStates,
  TitleRowStates,
} from './PhoneParts';
import {
  ActionButtonStates,
  ActionRowStates,
  AddActStates,
  CopyTextStates,
  DataTableStates,
  FormMessageStates,
  GroupColumnsStates,
  MenuGroupStates,
  MenuRowStates,
  TagStates,
  CountBoxStates,
  MapLinkStates,
  PersonNameStates,
  PageStateStates,
  PanelStates,
  TableScrollStates,
  TickGroupStates,
  OpenableRowStates,
  RowListStates,
  PersonAvatarStates,
  ValueBadgeStates,
  UnitWordsStates,
  PhotoPreviewStates,
  FoldStates,
  QrCodeStates,
  NumberingFieldsStates,
  SettingsSectionStates,
  SideSwitchStates,
  RightsBoxStates,
  CheckListStates,
  SettingSwitchStates,
  ChoicePillsStates,
  DayPillsStates,
  TickListStates,
  ActionMenuStates,
  PageTabsStates,
  SaveBarStates,
  PageFootStates,
  RecordTopStates,
  BottomBarStates,
  MadeDaysStates,
  RecordFactsStates,
  TurnUprightStates,
} from './Contract';
import {
  IconActionStates,
  TooltipStates,
  RecordListStates,
  ColumnMenuStates,
  FilterBarStates,
  ColumnChoiceStates,
  ButtonPopoverStates,
  SheetStates,
  StatusSwitchStates,
  RemovableChipsStates,
} from './StaffRecords';
import {
  DetailColumnsStates,
  FieldPairStates,
  CopyAgeStates,
  PageFrame,
  PageSample,
  PageShellStates,
} from './PageBase';
import {
  Formats,
  Icons,
  Roles,
  Shapes,
  Sizes,
  Spacing,
  Departments,
  Tones,
  Type,
  Weights,
  Widths,
} from './Values';

/** A sample company logo for the tile: Tabler's Adobe icon (3.49.0) at stroke 2, in teal, the human's choice for the gallery's sample. */
const SAMPLE_LOGO =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='teal' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M12.893 4.514l7.977 14a.993 .993 0 0 1 -.394 1.365a1.04 1.04 0 0 1 -.5 .127h-3.476l-4.5 -8l-2.5 4h1.5l2 4h-8.977c-.565 0 -1.023 -.45 -1.023 -1c0 -.171 .045 -.34 .13 -.49l7.977 -13.993a1.034 1.034 0 0 1 1.786 0l0 -.009'/%3E%3C/svg%3E";

/** The header's logo in one case, on the coloured header and on the white one, each ground the height of the header. */
function HeaderLogoSample({ logo, logoOnColour }: { logo?: string; logoOnColour?: string }) {
  const drawn = drawnLogos('An Phat', PALETTES[2].shades[7]);
  return (
    <Group align="flex-start" gap="lg">
      {([false, true] as const).map((white) => (
        <ColourScope key={String(white)} colour={PALETTES[2].shades[7]}>
          <div data-ground={white ? 'white' : 'coloured'} {...headerLook(white)}>
            <Group h={56} px="md">
              <HeaderLogo logo={logo} logoOnColour={logoOnColour} drawn={drawn} white={white} />
            </Group>
          </div>
        </ColourScope>
      ))}
    </Group>
  );
}

/** One badge in each of the thirteen colours a company may give a step, each named by its name in the list. */
function ColourRow() {
  return (
    <Group>
      {FLOW_COLOURS.map((colour) => (
        <StatusBadge key={colour} status="confirmed" word={colour} stepColour={colour} />
      ))}
    </Group>
  );
}

/** Each status of a row, as the person reads it: the part draws its words from the stage's dictionary. */
function StatusRow({
  statuses,
  words = {},
  colours = {},
}: {
  statuses: Status[];
  words?: Partial<Record<Status, string>>;
  colours?: Partial<Record<Status, FlowColour>>;
}) {
  return (
    <Group>
      {statuses.map((status) => (
        <StatusBadge
          key={status}
          status={status}
          word={words[status]}
          stepColour={colours[status]}
        />
      ))}
    </Group>
  );
}

/** The company name in the four ways the atom draws it, on white or on the coloured header: plain, formatted, the colours given way, and a formatted name with nothing left after cleaning. */
function BrandNameSample({ state }: { state: 'plain' | 'formatted' | 'header' | 'nothing' }) {
  const words = SAMPLES[useLanguage()];
  const formatted = state === 'formatted' || state === 'header';
  const name = (
    <BrandName
      name={words.shop}
      formatted={
        state === 'nothing'
          ? '<script>x</script> <br>'
          : formatted
            ? words.shopFormatted
            : undefined
      }
      colours={state !== 'header'}
    />
  );
  if (state !== 'header') return <Text fw={WEIGHTS.title}>{name}</Text>;
  return (
    <ColourScope colour={PALETTES[2].shades[7]}>
      <div {...headerLook(false)}>
        <Group h={56} px="md">
          <Text fw={WEIGHTS.title} c="inherit">
            {name}
          </Text>
        </Group>
      </div>
    </ColourScope>
  );
}

/** The company's formatted name and description on a band, in the picked language. */
function FormattedBand() {
  const words = SAMPLES[useLanguage()];
  return (
    <BrandBand
      name={words.shop}
      logo={SAMPLE_LOGO}
      formatted={words.shopFormatted}
      description={words.shopDescription}
    />
  );
}

/** The old app's sign-in page as the card holds it, in sentence case: the first of the door card's two states. */
function SignInState() {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return (
    <DoorCard name={words.shop} logo={SAMPLE_LOGO}>
      <Stack gap="md">
        <DoorHeading title={t('auth.title')} />
        <TextInput label={t('auth.username')} leftSection={<IconUser size={18} />} />
        <PasswordBox label={t('auth.password')} leftSection={<IconLock size={18} />} />
        <Checkbox defaultChecked label={t('auth.remember')} />
        <DoorButton>{t('auth.submit')}</DoorButton>
        <Divider label={t('auth.or')} />
        <Button variant="default" fullWidth leftSection={<IconKey size={18} />}>
          {t('auth.passkey')}
        </Button>
        <Button variant="default" fullWidth leftSection={<IconQrcode size={18} />}>
          {t('qrScan.button')}
        </Button>
      </Stack>
    </DoorCard>
  );
}

/** One door's screen as the gallery draws it: the sweep, the switch where there are two languages, a card of the company's or credo's own. */
function DoorPageSample({
  credo,
  languages,
}: {
  credo?: boolean;
  languages?: readonly Language[];
}) {
  const { t, i18n } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return (
    <Box style={{ '--door-page-height': '460px' }}>
      <DoorPage
        languages={languages?.map((language) => ({ language, name: LANGUAGE_NAMES[language] }))}
        onLanguage={languages ? (language) => void i18n.changeLanguage(language) : undefined}
      >
        <DoorCard
          name={credo ? CREDO_BRAND.name : words.shop}
          logo={credo ? undefined : SAMPLE_LOGO}
        >
          <Stack gap="md">
            <DoorHeading title={t('auth.title')} />
            <TextInput label={t('auth.username')} leftSection={<IconUser size={18} />} />
            <DoorButton>{t('auth.submit')}</DoorButton>
          </Stack>
        </DoorCard>
      </DoorPage>
    </Box>
  );
}

/** Mantine's own button, field, badge, gradient button, default button and labelled divider, worded in the picked language. */
function MantineSample({ state }: { state: string }) {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  if (state === 'Gradient button') {
    return (
      <Button variant="gradient" w={394} leftSection={<IconQrcode size={18} />}>
        {words.scanQr}
      </Button>
    );
  }
  if (state === 'Default button') {
    return (
      <Button variant="default" w={394} leftSection={<IconKeyboard size={18} />}>
        {words.enterCode}
      </Button>
    );
  }
  if (state === 'Labelled divider') return <Divider w={394} label={words.or} />;
  return (
    <Group align="flex-end">
      <Button>{words.save}</Button>
      <Button variant="default">{words.cancel}</Button>
      <TextInput label={t('staff.colName')} placeholder={words.aField} />
      <Badge>{words.aBadge}</Badge>
    </Group>
  );
}

/** A part's two or three plates of the sample kind that reads the stage's language, one component each. */
function DoorHeadingSample({ withSubtitle }: { withSubtitle: boolean }) {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return (
    <Stack w={394} gap={0}>
      {withSubtitle ? (
        <DoorHeading title={words.linkTitle} subtitle={words.linkSubtitle} />
      ) : (
        <DoorHeading title={t('auth.title')} />
      )}
    </Stack>
  );
}

/** A door's main button over a card's width: its words alone, with an icon before them, and with long words that wrap. */
function DoorButtonSample({ state }: { state: 'plain' | 'icon' | 'wrap' }) {
  const { t } = useTranslation();
  return (
    <Stack w={394} gap={0}>
      {state === 'plain' && <DoorButton>{t('auth.submit')}</DoorButton>}
      {state === 'icon' && (
        <DoorButton icon={<IconFingerprint size={ICON_SIZES.button} />}>
          {t('passkey.signInButton')}
        </DoorButton>
      )}
      {state === 'wrap' && (
        <DoorButton wrap icon={<IconFingerprint size={ICON_SIZES.button} />}>
          {t('passkey.signInButton')}
        </DoorButton>
      )}
    </Stack>
  );
}

/** The language row, over the picked language, with the sheet of the languages it opens, which a choice changes. */
function LanguageRowSample() {
  const { t, i18n } = useTranslation();
  const [opened, setOpened] = useState(false);
  const current = i18n.language as Language;
  return (
    <Box w={394} maw="100%" px="md">
      <Paper withBorder>
        <LanguageRow
          label={t('user.language')}
          current={current}
          name={LANGUAGE_NAMES[current]}
          onOpen={() => setOpened(true)}
        />
      </Paper>
      <PickerSheet
        opened={opened}
        onClose={() => setOpened(false)}
        title={t('user.language')}
        choices={languageChoices(['vi', 'en'])}
        chosen={current}
        onPick={(value) => {
          void i18n.changeLanguage(value);
          setOpened(false);
        }}
      />
    </Box>
  );
}

/** The back link, worded in the picked language. */
function BackLinkSample() {
  return <BackLink href="#">{SAMPLES[useLanguage()].backToSignIn}</BackLink>;
}

/** The field label, worded by the dictionary's phone column. */
function FieldLabelSample() {
  const { t } = useTranslation();
  return <FieldLabel>{t('staff.colPhone')}</FieldLabel>;
}

/** The caption, worded by the dictionary's phone column, plain and italic. */
function CaptionSample({ italic }: { italic?: boolean }) {
  const { t } = useTranslation();
  return <Caption italic={italic}>{t('staff.colPhone')}</Caption>;
}

/** Why a stored photo has no picture, in a square of a grid. */
function PhotoGapSample({ kind }: { kind: 'old' | 'none' }) {
  return (
    <Box w={PHOTO_SIDE} h={PHOTO_SIDE}>
      <PhotoGap kind={kind} />
    </Box>
  );
}

/** The tone box in a colour, with no colour, and the card frame and step press around the dictionary's words. */
function ToneFrameSample({ colour }: { colour?: 'success' | 'danger' }) {
  const { t } = useTranslation();
  return (
    <ToneFrame {...(colour === undefined ? {} : { tone: colour })}>{t('staff.colPhone')}</ToneFrame>
  );
}

function CardFrameSample() {
  const { t } = useTranslation();
  return <CardFrame label={t('staff.colPhone')}>{t('staff.colPhone')}</CardFrame>;
}

function StepPressSample() {
  const { t } = useTranslation();
  return (
    <StepPress label={t('orders.dayBefore')} onClick={NOTHING}>
      {'‹'}
    </StepPress>
  );
}

/** The detail field with a value, and with none. */
function DetailFieldSample() {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return (
    <Group gap="xl">
      <DetailField label={t('staff.colPhone')} value={words.phone} />
      <DetailField label={words.email} />
    </Group>
  );
}

/** The detail field with a mark beside its value. */
function DetailFieldMarkSample() {
  const { t } = useTranslation();
  return (
    <DetailField
      label={t('fields.licenceExpires')}
      value="14/02/2027"
      mark={{ text: t('person.licenceLeft', { count: 78 }), meaning: 'warning' }}
    />
  );
}

/** A person's history card: the acts under a heading a day, parted by a hairline, each with its icon, its words, the person it names with their letter, and its time; on a phone a row that names something is one press. */
function ActListSample() {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return (
    <SectionCard record icon={<IconHistory size={ICON_SIZES.inline} />} title={t('history.title')}>
      <ActList
        acts={[
          {
            id: 'save',
            kind: 'person',
            title: t('history.did.save'),
            changed: t('history.changed', {
              fields: `${t('person.phone')}, ${t('person.position')}`,
            }),
            at: '09:30',
            day: '14/02/2027',
            to: '/staff/1',
            object: (
              <Group gap="xs" wrap="nowrap">
                <Text {...TYPE.caption}>{t('history.for')}</Text>
                <PersonAvatar
                  name={words.person}
                  letters={avatarLetters(words.person)}
                  place="row"
                />
                <Text {...TYPE.bodyStrong}>{words.person}</Text>
              </Group>
            ),
          },
          {
            id: 'order',
            kind: 'order',
            title: t('history.by.orderConfirm'),
            at: '16:05',
            day: '13/02/2027',
            to: '/orders/O2027021301M9W6D68DB8P0CTFC188J9J76',
            object: (
              <RecordCode code="DH-261216-012" to="/orders/O2027021301M9W6D68DB8P0CTFC188J9J76" />
            ),
          },
          { id: 'qr', kind: 'key', title: t('history.did.qr'), at: '08:12', day: '12/02/2027' },
        ]}
      />
    </SectionCard>
  );
}

/** The note of a page made for a PC alone, with its way back. */
function NoteBlockSample() {
  const { t } = useTranslation();
  return (
    <NoteBlock
      icon={<IconDeviceDesktop size={ICON_SIZES.bar} />}
      act={{ label: t('staff.back'), to: '/staff' }}
    >
      {t('import.pcOnly')}
    </NoteBlock>
  );
}

/** The staff list's reminder: its words, the way on and the close cross that silences it for good. */
function NoteBlockQuietSample() {
  const { t } = useTranslation();
  return (
    <NoteBlock
      icon={<IconInfoCircle size={ICON_SIZES.bar} />}
      act={{ label: t('firstSetup.reminderSetupAct'), to: '/first-setup' }}
      quiet={{ label: t('firstSetup.reminderQuiet'), onClick: NOTHING }}
    >
      {t('firstSetup.reminderSetup')}
    </NoteBlock>
  );
}

/** The section title, worded by the dictionary's basics line. */
function SectionTitleSample({ bare }: { bare?: boolean }) {
  const { t } = useTranslation();
  return (
    <SectionTitle
      icon={bare ? undefined : <IconBuilding size={ICON_SIZES.inline} />}
      label={t('person.basic')}
    />
  );
}

/** The danger zone, with the person page's two rows. */
function DangerZoneSample({
  one,
  collapsible,
  coloured,
}: {
  one?: boolean;
  collapsible?: boolean;
  coloured?: boolean;
}) {
  const { t } = useTranslation();
  const rows = [
    {
      title: t('person.switchOff'),
      line: t('person.lockLine'),
      icon: <IconLock size={ICON_SIZES.field} />,
      onAct: NOTHING,
    },
  ];
  const remove = {
    title: t('person.delete'),
    icon: <IconTrash size={ICON_SIZES.field} />,
    onAct: NOTHING,
  };
  const shown = one
    ? [remove]
    : [...rows, { ...remove, colour: coloured ? ('hue-4' as const) : undefined }];
  // The coloured state is seen opened: the plate opens the zone's fold once it is drawn.
  const opening = (node: HTMLDivElement | null) => {
    if (coloured) node?.querySelector('button')?.click();
  };
  return (
    <div ref={opening}>
      <DangerZone rows={shown} collapsible={collapsible} />
    </div>
  );
}

/** The section card, with a field in it. */
function SectionCardSample({
  record,
  plain,
  fold,
  bare,
  asWritten,
  figure,
}: {
  record?: boolean;
  plain?: boolean;
  asWritten?: boolean;
  /** A figure at the title's end. */
  figure?: string;
  /** Folded as a record's register row, the grey line under the title being the shop's name. */
  fold?: true;
  bare?: boolean;
}) {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return (
    <SectionCard
      record={record}
      plain={plain}
      fold={fold}
      line={fold ? words.shop : undefined}
      bare={bare}
      figure={figure}
      icon={asWritten ? undefined : <IconBuilding size={ICON_SIZES.inline} />}
      title={asWritten ? words.shop : t('person.basic')}
      asWritten={asWritten}
    >
      <DetailField label={t('staff.colName')} value={words.shop} />
    </SectionCard>
  );
}

/** The page header at each state, worded by the dictionary's staff line. */
function PageHeaderSample({ state }: { state: string }) {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return (
    <Stack w={640} maw="100%">
      {state === 'With actions' ? (
        <PageHeader title={t('nav.staff')} actions={<Button>{t('staff.add')}</Button>} />
      ) : state === 'Title only' ? (
        <PageHeader title={t('nav.staff')} />
      ) : state === 'With a tag' ? (
        <PageHeader
          title={t('settings.group.branding.name')}
          tag={t('settings.rootTag')}
          back={{ href: '/clients/acme', children: words.shop }}
        />
      ) : state === 'On a phone' ? (
        <PageHeader
          title={words.person}
          status="active"
          subtitle="EMP-0001 · 0903 111 001"
          actions={
            <Group gap="xs">
              <Button>{t('person.edit')}</Button>
              <Button variant="default">{t('person.openQr')}</Button>
            </Group>
          }
        />
      ) : state === 'A person' ? (
        <PageHeader
          title={words.person}
          lead={
            <PersonAvatar
              name={words.person}
              letters={avatarLetters(words.person)}
              slot={SAMPLE_SLOT}
              place="page"
            />
          }
          status="active"
          subtitle="EMP-0001 · 0903 111 001"
          actions={<Button>{t('person.edit')}</Button>}
        />
      ) : (
        <PageHeader title={words.person} status="inactive" subtitle="NV-001" />
      )}
    </Stack>
  );
}

/** The levels of the list, in order. */
export const GROUPS = [
  'Start here',
  'Foundations',
  'Pages',
  'Atoms',
  'Molecules',
  'Organisms',
] as const;

/** One part of the list: where it sits, its words, its props as the file declares them, its states. */
export type Entry = {
  group: (typeof GROUPS)[number];
  name: string;
  /** The kind it sits under inside its group in the list; a part with none sits straight under the group. */
  kind?: string;
  description: string;
  /** A part's typed props as its file declares them; an entry that is not a part has none, or names what it lists in `propsHeading`. */
  props?: string;
  /** The heading over `props` where the entry is not a part (Foundations); a part's is "Props". */
  propsHeading?: string;
  /** A page's parts, by the names of their entries: each is drawn as a link to its entry, and every name is an entry. */
  drawnFrom?: string[];
  /** One to three short lines: when a screen builder uses this part. */
  useWhen: string[];
  /** One to three short lines: when not to, each saying what is right instead. */
  dontUseWhen: string[];
  /** The name of the entry to use instead, drawn as a link to it. */
  instead?: string;
  /** A part with a contract and no code yet: its entry is drawn from Mantine at the values it decides. */
  toCome?: true;
  /** What a new page of this kind must have, one short line each: only a kind of page has them. */
  mustHave?: string[];
  /** A state drawn `phone`, `tablet` or `pc` stands in a frame as wide as that screen, where the app's breakpoints answer to it. */
  states: {
    name: string;
    node: ReactNode;
    phone?: true;
    tablet?: true;
    pc?: true;
    tall?: true;
  }[];
};

/** The kind a page of the app's own sits under in Pages: each entry in it carries `mustHave`. */
export const KIND_OF_PAGE = 'Kinds of page';

/** A part's address segment: its name in lower case, hyphenated. */
export const slugOf = (name: string) =>
  name
    .replace(/([a-z])([A-Z])/g, '$1-$2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

function Palette() {
  const theme = useMantineTheme();
  return (
    <Group gap={0}>
      {theme.colors['brand'].map((shade, at) => (
        <Paper key={shade} h={40} w={40} bg={shade} radius={0} title={`brand ${at}`} />
      ))}
    </Group>
  );
}

/** Every part of the design system, by level, each in its states: the table the gallery's list is drawn from. */
export const ENTRIES: Entry[] = [
  {
    group: 'Start here',
    name: 'The charter',
    description:
      'What the guideline is for, what credo is, where a coder looks for a choice, and the rules that hold for every screen.',
    useWhen: [
      'You are about to code a screen and have not read the guideline.',
      'A choice of look or feel comes up and you do not know where to look.',
    ],
    dontUseWhen: [
      'You need a colour, a text style or a gap: that is Values.',
      'A part already draws what you need: use the part.',
    ],
    instead: 'Values',
    states: [{ name: 'The charter', node: <Charter /> }],
  },
  {
    group: 'Foundations',
    name: 'Values',
    description:
      "The brand's ten shades, each text style with its size, line height, weight and spacing, each spacing step, width, icon size, corner and shadow with its use, the formats' places, each colour role with its value for the chosen colour and what it is for, the nine department colours with their slots, and the four meanings a colour carries, each in its filled shade. Every colour is made from the company's one colour (its greys, text, tints, ramp, danger, success and warning), so each company's colour changes them all.",
    propsHeading: 'Tokens',
    props:
      'theme.colors.brand · TYPE · WEIGHTS · SIZES · SPACING · WIDTHS · ICON_SIZES · RADII · ROLES · TONES',
    useWhen: [
      'You need a colour, a text style or a gap for a screen.',
      "You are choosing between the brand's shades or the colour roles.",
    ],
    dontUseWhen: [
      'A part already draws what you need: use the part, not its raw values.',
      "The text sits on the client's colour: that is On the brand's.",
    ],
    instead: 'On the brand',
    states: [
      { name: 'Palette', node: <Palette /> },
      { name: 'Type', node: <Type /> },
      { name: 'Weights', node: <Weights /> },
      { name: 'Sizes', node: <Sizes /> },
      { name: 'Spacing', node: <Spacing /> },
      { name: 'Widths', node: <Widths /> },
      { name: 'Icons', node: <Icons /> },
      { name: 'Corners and shadows', node: <Shapes /> },
      { name: 'Formats', node: <Formats /> },
      { name: 'Roles', node: <Roles /> },
      { name: 'Departments', node: <Departments /> },
      { name: 'Meanings', node: <Tones /> },
    ],
  },
  {
    group: 'Foundations',
    name: 'On the brand',
    description:
      "The text on a client's colour, the white before the rule beside the rule's pick (white where it reaches 4.5:1, else the colour's own dark grey), for each of the six stock colours and two typed ones (each one colour, its ten shades made from it), with the least ratio against the surface's shades; and the links, the ramp's shade 6 beside the rule's pick on white, from shade 7.",
    propsHeading: 'Helpers',
    props: 'onBrand(shades, surface) · surface: filled | header | menu · onWhite(shades, from)',
    useWhen: [
      "Text or a link sits on the client's colour, in a button, the header or the menu.",
      'You need to know which text colour a surface takes.',
    ],
    dontUseWhen: ["The text sits on white or a pale ground: Values' roles hold it."],
    instead: 'Values',
    states: [
      { name: 'Buttons', node: <OnTheBrand surface="filled" /> },
      { name: 'Header', node: <OnTheBrand surface="header" /> },
      { name: 'Menu', node: <OnTheBrand surface="menu" /> },
      { name: 'Links', node: <OnTheLinks /> },
    ],
  },
  {
    group: 'Foundations',
    name: 'Mantine, in the theme',
    kind: 'Mantine’s own',
    description:
      "Mantine's own button, field and badge, as the theme dresses them; the gradient button, the default button and the labelled divider each have their own row.",
    propsHeading: 'Mantine pieces',
    props: 'Button · TextInput · Badge · Divider',
    useWhen: [
      'You need a button, a field, a badge or a divider no part of ours draws.',
      "You want to see how the theme dresses Mantine's own parts.",
    ],
    dontUseWhen: [
      'A part of ours already draws it: use that part.',
      'You want to choose a colour yourself: the theme gives them.',
    ],
    states: ['Button, field, badge', 'Gradient button', 'Default button', 'Labelled divider'].map(
      (name) => ({ name, node: <MantineSample state={name} /> }),
    ),
  },
  {
    group: 'Foundations',
    name: 'Fields',
    kind: 'Mantine’s own',
    description:
      'Mantine’s own fields as the theme dresses them: text, password, number, long text, drop-down (one value, searchable or not, and a list of values), file and colour, each with a label and a hint, with an error and read-only, and the staff list’s filter bar of a search and three drop-downs. A label is semibold; a field in focus is edged 2 px in the company’s colour and one in error 2 px in red, its error said under it in red words after a small alert icon; on a phone a field is 48 px high.',
    propsHeading: 'Mantine pieces',
    props:
      'TextInput · NumberInput · Textarea · Select · MultiSelect · FileInput · ColorInput · label · description · error · readOnly',
    useWhen: [
      'A person types or picks one value: a name, a password, an amount, a note or one of a list.',
      'A list narrows by a search and drop-downs: the filter bar.',
    ],
    dontUseWhen: [
      'A record’s value is only read: that is DetailField’s.',
      'A choice of a few shown at once: a tick box or a switch.',
    ],
    instead: 'DetailField',
    states: FieldStates,
  },
  {
    group: 'Foundations',
    name: 'Choices',
    kind: 'Mantine’s own',
    description:
      'Mantine’s own choices as the theme dresses them: a tick box and a list of them, a switch, a one-of-many list and the segmented pick, as the settings page and the permission editor draw them.',
    propsHeading: 'Mantine pieces',
    props:
      'Checkbox · Checkbox.Group · Switch · Radio.Group · SegmentedControl · label · description',
    useWhen: [
      'A person ticks any of a few, shown all at once: a tick box in a list.',
      'A setting is on or off and acts at once: a switch.',
      'A person picks one of a few shown at once: a one-of-many list, or the segmented pick when the words are short.',
    ],
    dontUseWhen: [
      'One value picked from a long list: a drop-down, under Fields.',
      'A choice made on a button that acts: the button itself.',
    ],
    instead: 'Fields',
    states: ChoiceStates,
  },
  {
    group: 'Foundations',
    name: 'Menus',
    kind: 'Mantine’s own',
    description:
      'Mantine’s own menus as the theme dresses them: the frame’s language menu and person menu, each a button that a press opens onto a list.',
    propsHeading: 'Mantine pieces',
    props: 'Menu · Menu.Target · Menu.Dropdown · Menu.Label · Menu.Item',
    useWhen: [
      'A few choices or acts sit behind one button in the header: the language, the person.',
      'The list is short and each item acts at once or opens a page.',
    ],
    dontUseWhen: [
      'A page of rows on a phone: that is MenuRow’s.',
      'One value picked from a long list in a form: a drop-down, under Fields.',
    ],
    instead: 'MenuRow',
    states: MenuStates,
  },
  {
    group: 'Foundations',
    name: 'Photos and codes',
    kind: 'Mantine’s own',
    description:
      'Mantine’s own picture as the theme dresses it, with the sign-in QR code beside it: what the photo dialog holds (the picture as it will be kept, and its choose button), a delivery’s proof, a company’s logo, the code a phone reads to sign in. Its link and the question a new code asks are the dialog’s, under Organisms.',
    propsHeading: 'Pieces used',
    props: 'Image · FileButton · PhotoPreview · QrCode (value, label)',
    useWhen: [
      'A person’s or a company’s picture is shown, or chosen from a file on the device.',
      'A delivery’s proof is shown under its title.',
      'A sign-in link is shown as a code a phone reads.',
    ],
    dontUseWhen: [
      'A small mark of the client’s beside a name: that is LogoTile’s.',
      'A link to copy or follow as words: that is under Links.',
    ],
    instead: 'LogoTile',
    states: PhotoStates,
  },
  {
    group: 'Foundations',
    name: 'Links',
    kind: 'Mantine’s own',
    description:
      'Mantine’s own link as the theme dresses it, in the link colour: a name that opens its page or its quick view in a row, a phone number a tap calls and a link inside a sentence.',
    propsHeading: 'Mantine pieces',
    props: 'Anchor · component · to · href',
    useWhen: [
      'A name or a number in a row or a sentence opens a page or calls a phone.',
      'The link is words inside text, not a button.',
    ],
    dontUseWhen: [
      'A way back above a page: that is BackLink’s.',
      'An act that changes something: a button, under ActionButton.',
    ],
    instead: 'BackLink',
    states: LinkStates,
  },
  {
    group: 'Pages',
    name: 'The page base',
    description:
      'The frame every signed-in page sits in, then one page drawn from parts only, each slot named: the back link, the title, the actions, the body’s blocks and their fields, a status, the table and a message. A new page is built from these slots, and no style is chosen in it.',
    drawnFrom: [
      'BackLink',
      'PageShell',
      'DetailColumns',
      'SectionCard',
      'FieldPair',
      'DataTable',
      'DetailField',
      'StatusBadge',
      'PageHeader',
      'SectionTitle',
      'FieldLabel',
      'TableScroll',
      'ListRow',
    ],
    useWhen: [
      'You are about to build a signed-in page and need to know which parts it is made of.',
      'You need to know where a page’s back link, title, actions and blocks go.',
    ],
    dontUseWhen: [
      'A page a person reaches before signing in: that is DoorCard’s.',
      'A look the parts do not give: ask, and the guideline gains a part.',
    ],
    instead: 'DoorCard',
    states: [
      { name: 'The frame', node: <PageFrame /> },
      { name: 'A page, from parts', node: <PageSample /> },
    ],
  },
  {
    group: 'Pages',
    name: 'PageShell',
    kind: 'Layout',
    description:
      'The shell of a page: a way back above, its heading with the record’s status chip and what acts on it beside, then its body, drawn only when its data is ready. Given `card` and a way back to a list, a record’s page on a phone draws RecordTop over it (the way back, with “⋯” or “Hủy”) and `foot` last, after the page’s red press; `ownBack` is a page whose own foot holds the way back, which gets no top row.',
    props:
      "title: string · actions?: ReactNode · status: 'loading' | 'failed' | 'ready' · onRetry?: () => void · back?: WayBack · recordStatus?: Status · subtitle?: ReactNode · lead?: ReactNode · head?: ReactNode · card?: RecordCard · level?: 'list' | 'page' · foot?: ReactNode · ownBack?: boolean · children: ReactNode",
    useWhen: ['A signed-in page loads its data and shows it under its title.'],
    dontUseWhen: [
      'A page before sign-in: that is DoorCard’s.',
      'A heading alone, with no data to wait for: that is PageHeader’s.',
    ],
    instead: 'PageHeader',
    states: PageShellStates,
  },
  {
    group: 'Pages',
    name: 'DetailColumns',
    kind: 'Layout',
    description:
      'The two columns of a detail page: what identifies the record, and what acts on it beside; one column on a phone.',
    props: 'main: ReactNode · side?: ReactNode',
    useWhen: ['A record’s page holds its details and its actions in separate blocks.'],
    dontUseWhen: ['Two fields in a row: that is FieldPair’s.'],
    instead: 'FieldPair',
    states: DetailColumnsStates,
  },
  {
    group: 'Pages',
    name: 'FieldPair',
    kind: 'Layout',
    description: 'Two fields a row on a wide window, one over the other on a phone.',
    props: 'children: ReactNode',
    useWhen: [
      'Two fields of a block belong side by side, each a DetailField when it is read, not edited.',
    ],
    dontUseWhen: ['The blocks of a page: that is DetailColumns’.'],
    instead: 'DetailColumns',
    states: FieldPairStates,
  },
  {
    group: 'Pages',
    name: 'CopyAge',
    kind: 'Text',
    description:
      'The icon that checks a copy now and, once the copy is a minute old or more, when it was last checked in words that grow with the age; a fresh copy says nothing. A check that failed says so, and a phone’s pull to refresh draws the words alone. The failure alone is `CopyFailed`.',
    props:
      'checkedAt: number · failed: boolean · checking: boolean · onRefresh: () => void · quiet?: boolean',
    useWhen: [
      'A page draws a copy it read earlier and says how old it is.',
      'A re-read failed and the page says the data drawn is the one held before.',
    ],
    dontUseWhen: [
      'A page that draws no age but needs the failure line: that is `CopyFailed`, no age.',
    ],
    states: CopyAgeStates,
  },
  {
    group: 'Pages',
    name: 'FlowView',
    kind: 'Text',
    description:
      'A company’s line of steps drawn as one numbered path under two small heads, “Đơn hàng” and “Phiếu giao hàng”: at each step its name as its badge, its button as the order’s page draws it (never pressed here), the order’s name where it reads another than the delivery’s, and a small framed word at the two steps where the goods are held and leave. The cancel stands last under a dashed line, with a ×. Where the company counts its goods, the count’s words stand beside that step and a line under the two steps the count brings an order to. Each step may hold a press that opens its sheet and the page’s own line of who may press. A company that set nothing is told it uses credo’s default. It knows no company: it reads the line (the path itself is FlowPath).',
    props:
      'line: Line · keys?: boolean · stockKept?: boolean · under?: (kind, step: FlowStep, named: boolean) => ReactNode · onEdit?: (row: StepRow) => void · onAdd?: () => void · onReset?: () => void',
    useWhen: [
      'A page shows how an order goes from start to finish, and opens the sheet of a step.',
      'The console shows the same, with each step’s key beside its word, for the one who writes the file.',
    ],
    dontUseWhen: [
      'A page where a person moves one record to a status: that is MoveRow’s.',
      'One status on its own: that is StatusBadge’s.',
    ],
    instead: 'MoveRow',
    states: FlowViewStates,
  },
  {
    group: 'Pages',
    name: 'StepPeople',
    kind: 'Overlays',
    description:
      'Who may press one step’s button, set in one window that is a sheet on a phone: everybody with the right, by department (the departments ticked, with a fold that adds people and one of their own people, each ticked, where an untick leaves a person out) or one by one, the owner first and always ticked. People are listed whole by name, with a search only above twenty. A person who cannot see the records is said so on their row, and a list that ticks nobody says that only the owner may press. Where the page has no staff to name, the departments alone are ticked and the people already chosen are counted. Under each step the line StepLine says who may press and opens it.',
    props:
      "title: string · owner?: string · departments: Unit[] · people: Person[] · list: PressList | undefined · unlisted?: string · record: 'order' | 'request' · kept?: boolean · busy?: boolean · problem?: string · onSave: (list: PressList | undefined) => void · onClose: () => void",
    useWhen: [
      'The owner says who may press the button of one step of an order or a delivery note.',
    ],
    dontUseWhen: ['A person’s rights by feature: that is PermissionEditor’s.'],
    instead: 'RightsBox',
    states: StepPeopleStates,
  },
  {
    group: 'Pages',
    name: 'StepSheet',
    kind: 'Overlays',
    description:
      '“Sửa bước”: one step’s name, its button’s name, its colour and its icon, in a window that is a sheet on a phone; the count’s tick and the words of its button; a delivery step’s order name and whether the goods’ leaving is recorded; a step of the shop’s own its places and its removal; a new step’s sheet, and the question that takes credo’s default back (ResetAsk). A box a language where the company uses both, one box where it uses one. “Lưu” hands over only what was changed; a refused save says why and keeps what was typed.',
    props:
      'draft: StepDraft · languages?: Language[] · keys?: boolean · busy?: boolean · problem?: string · adding?: boolean · onUp?: () => void · onDown?: () => void · removal?: Removal · countGoes?: { up?: string; down?: string; aside?: string } · offLines?: string[] · unnamedLines?: string[] · onSave: (change: StepChange) => void · onClose: () => void',
    useWhen: ['The owner renames a step or its button, or gives the step another colour.'],
    dontUseWhen: ['Who may press the step: that is StepPeople’s.'],
    instead: 'StepPeople',
    states: StepSheetStates,
  },
  {
    group: 'Pages',
    name: 'StockChoices',
    kind: 'Forms',
    description:
      'Under the stock switch: whether orders hold goods and take them out, and at which two moments, each a set of cards: from the confirm, from a step of the shop’s own or never; as the goods leave the shop, where the line records it, or as the customer has them. A line under them says to count again. Each change is handed over at once.',
    props: 'line: Line · busy?: boolean · problem?: string · onChange: (stock) => void',
    useWhen: ['The owner says when an order’s goods are held and when they leave the stock.'],
    dontUseWhen: ['A product’s two figures: that is ProductStock’s.'],
    instead: 'ProductStock',
    states: StockChoicesStates,
  },
  {
    group: 'Pages',
    name: 'RecordOwn',
    kind: 'Forms',
    description:
      'A record’s own fields, as a company set them: a form’s boxes (given `own`, two a row from 768) or the values read (given `sources`, only those held). Up to three stand open; four or more stand in one fold, “Thông tin thêm”, its grey line the number held, closed as the page opens and opened by a refused box. No field draws nothing.',
    props:
      'own?: Own · bare?: boolean · sources?: readonly OwnSource[] · titled?: boolean · folded?: boolean · act?: { words: string; onPress: () => void } | undefined',
    useWhen: ['An order or a delivery note shows or takes the values of the company’s own fields.'],
    dontUseWhen: [
      'A customer’s, a product’s or a person’s own fields: that is their record’s card.',
    ],
    instead: 'SectionCard',
    states: OwnFieldStates,
  },
  {
    group: 'Pages',
    name: 'OrderMessage',
    kind: 'Text',
    description:
      'Where an order’s or a delivery note’s goods are read. With lines, the goods as given and, where the customer sent something, that in a closed fold, “Nội dung khách đặt”. With none, “Không nhập sản phẩm” in grey, then the customer’s words whole at the reading size, their line breaks kept, the rest of a long one behind “Xem hết” unless `whole`, and the press that types the products where `onType` is given. With lines and nothing sent it draws the goods alone. Given `firstWords`, the closed fold says the message’s first words in grey under its title.',
    props:
      'count: number · message: OrderMessage | undefined · whole?: boolean · onType?: () => void · photos?: ReactNode · /** The goods above end with a line at the width drawn: the closed fold under them draws none of its own. */ · ruledAbove?: boolean · /** The closed fold says the message’s first words in grey under its title. */ · firstWords?: boolean · children?: ReactNode',
    useWhen: ['An order or a delivery note shows its goods.'],
    dontUseWhen: ['The order form’s switch and box: those are typed, and this is read.'],
    instead: 'SectionCard',
    states: OrderMessageStates,
  },
  {
    group: 'Pages',
    name: 'PickTable',
    kind: 'Forms',
    description:
      'The figures of one product’s sizes and colours, typed in place: the first field across, the last down, each row with its total, and the minus, plus and ready numbers once, under the row in hand. Where a column would be narrower than a press it draws a block a row, the name and total over its boxes. A new order holds each such product as a card of its own (`PickCard`): its name, its total and the table, with the presses that add a colour or a size and take the product off; folded it says its figures and “Sửa”.',
    props:
      'grid: Grid · texts: Record<string, string> · onTexts: (texts: Record<string, string>) => void · picks?: readonly number[] · most?: Record<string, number> · atMost?: boolean · marked?: readonly string[] · focus?: { box: string; ask: number; done?: () => void }',
    useWhen: [
      'A quantity is made up of two of a product’s own fields, or one: an order’s line, a correction’s and a give’s.',
    ],
    dontUseWhen: ['Goods that are read, not typed: that is RecordLines’s.'],
    instead: 'RecordLines',
    states: PickTableStates,
  },
  {
    group: 'Pages',
    name: 'ProductStock',
    kind: 'Text',
    description:
      'A product’s two figures, the one in the warehouse and the one held for orders, in the units of the product, with the button that counts what is on the shelf, the button that takes goods in and the changes of the last days, a line each: when, what moved the figures (a count, goods received, an order), who, and what it did in words (goods out, back, held or let go; a count with its difference) with the figure left. Counting opens one box over the figures as they were read: a figure that moved meanwhile says so and shows the new one, and what was typed stays. A shortage is shown as it is, a figure below zero too, in the danger tone with its minus kept; nothing is refused for it. One who may not count sees the figures alone.',
    props:
      'reply: StockReply | "failed" | null · unit: string · canCount: boolean · onCount: (thousandths: number, version: string) => Promise<"counted" | "moved" | "failed"> · onReceive: (thousandths: number, version: string) => Promise<"received" | "moved" | "failed"> · opened?: boolean · receiving?: boolean · typed?: string · said?: "moved" | "failed" | null · user?: PageProps["user"]',
    useWhen: [
      'A product’s page shows how much of it is in the warehouse and how much is set aside for orders, and who counted it last.',
    ],
    dontUseWhen: [
      'A figure of an order or a delivery: those are the order’s own lines.',
      'A product whose stock is not kept: its card says no and draws none of this.',
    ],
    instead: 'FlowView',
    states: ProductStockStates,
  },
  {
    group: 'Pages',
    name: 'MadeDays',
    kind: 'Text',
    description:
      'The line over a list read in days, five days at a time, newest first: how far back it is read and that it is not complete yet, the stop at a day that could not be read with a press to try again, and, once every day is held, the days it covers. Until it says whole, the page draws no count, no sum and no “there is none”.',
    props:
      'kind: MadeKind · readFrom: string | null · to: string · whole: boolean · stopped: boolean · onRetry: () => void',
    useWhen: [
      'A page draws a list that is read in days (the deliveries of a day, made in the last 90) and may still be missing days.',
    ],
    dontUseWhen: [
      'A list that is one copy: its age is CopyAge’s.',
      'A list that is whole at once: it needs no line.',
    ],
    instead: 'CopyAge',
    states: MadeDaysStates,
  },
  {
    group: 'Pages',
    kind: KIND_OF_PAGE,
    name: 'The list page',
    description:
      'A list of records, drawn from parts only: the title with its acts beside it, the customers’ or the products’ records in a table (and, from 768, a framed row each), the staff list filtered by a status chip, the staff list acting from its rows (a table with quick acts, rows, its quick view open), empty with its add, loading, failed, and at a phone’s width the staff list drawn from the phone’s parts.',
    drawnFrom: [
      'PageShell',
      'TitleRow',
      'SearchBox',
      'FilterDrawer',
      'FilterBar',
      'ActionRow',
      'ActionButton',
      'IconAction',
      'DataTable',
      'RecordList',
      'ColumnMenu',
      'GroupedList',
      'StatusBadge',
      'ValueBadge',
      'UnitWords',
      'PersonAvatar',
      'PhoneInput',
      'PageState',
      'Panel',
      'Sheet',
      'Dialog',
      'StatusSwitch',
      'Placeholder',
    ],
    useWhen: [
      'You are about to build a page that lists records and opens each one.',
      'You need a page whose add is the main act beside its title.',
    ],
    dontUseWhen: [
      'A page that takes a form: that is the form page’s.',
      'A page for a phone only: that is the phone page’s.',
    ],
    instead: 'The phone page',
    mustHave: [
      'The title with its acts beside it, the add the main.',
      'A kind’s records in RecordList, any other table in DataTable.',
      'A status as a StatusBadge column.',
      'Empty said by PageState with its add.',
      'At the phone’s width, from the phone’s parts: TitleRow (the title, the add as the brand’s icon), then one row of the search box, always shown, and FilterDrawer’s button “Filter” at its end (`| box button |`; its drawer holds a section a filter, the status, working or locked, the last, applied together with “Show N”), GroupedList of ListRows with their acts on a left swipe, and a pull from the top to refresh.',
      'A switch that changes a record asks first: a press opens the confirm and the switch stays as it was until it is confirmed.',
    ],
    states: ListPageStates,
  },
  {
    group: 'Pages',
    kind: KIND_OF_PAGE,
    name: 'The form page',
    description:
      'A form that saves one thing: adding a person as the staff list does it, in the app’s own window over the list (the name, what else in a fold, and after the add the sign-in made, a made-up one), and a page of one block, as the own password’s: the head with its way back, the words under it, the fields and one main.',
    drawnFrom: ['PageHeader', 'Dialog', 'PageState', 'PasswordBox', 'ActionButton'],
    useWhen: [
      'You are about to build an add, or a page where someone fills in a few fields and saves.',
      'You need to say what an add made.',
    ],
    dontUseWhen: [
      'A page that lists records: that is the list page’s.',
      'A page that asks before an act that cannot be undone: that is the confirm page’s.',
    ],
    instead: 'The list page',
    mustHave: [
      'An add is a window over its list, never a page.',
      'A page’s way back above its title.',
      'A field’s refusal on its field, a whole form’s said by the form.',
      'One main at the foot.',
      'After an add, what was made, in the same window.',
    ],
    states: FormPageStates,
  },
  {
    group: 'Pages',
    kind: KIND_OF_PAGE,
    name: 'The phone page',
    description:
      'The driver’s one delivery on a phone, drawn from the app’s own parts: the head, the customer with the call and the map, the money to collect, the goods and the bar at the foot, waiting, with the photo taken, delivered, a send that failed and cancelled by the office.',
    drawnFrom: [
      'IconAction',
      'PersonName',
      'TitleRow',
      'PageShell',
      'StatusBadge',
      'CustomerBox',
      'AmountBox',
      'LineRows',
      'HeldPhotos',
      'OpenPress',
      'ChoiceCard',
      'ToneBox',
      'BottomBar',
      'BarPress',
      'ActionButton',
    ],
    useWhen: [
      'You are about to build a page a person reads on a phone, outdoors, with a thumb.',
      'You need a page whose acts are one main press a state.',
    ],
    dontUseWhen: [
      'A page the office reads at a desk: that is the page base’s.',
      'A list of records with columns: that is RecordList’s.',
    ],
    instead: 'The page base',
    mustHave: [
      'The phone’s width: the page is drawn at 390 px, in a frame whose breakpoints are the phone’s.',
      'One main press a state, in the bar at the foot.',
      'The money to collect above the goods.',
      'Every press at least 44 × 44 px, as the theme makes every press below 1200.',
    ],
    states: PhonePageStates,
  },
  {
    group: 'Pages',
    kind: KIND_OF_PAGE,
    name: 'The day sheet',
    description:
      'The office’s day, drawn from the app’s own parts: the day’s drivers each a card with the way into their close and their notes, one driver’s day with the money card, the delivered and the waiting and the close asked in its window, and the closed day; on a phone the close stands in the bar at the foot.',
    drawnFrom: [
      'PersonAvatar',
      'PageHeader',
      'PageShell',
      'CardFrame',
      'StatusBadge',
      'FormMessage',
      'ActionButton',
      'BottomBar',
      'BarPress',
      'Dialog',
      'ToneFrame',
      'DataTable',
      'NoteMark',
    ],
    useWhen: [
      'You are about to build a page that gathers a day’s money by driver.',
      'You need a page that asks once before it closes something for good.',
    ],
    dontUseWhen: [
      'A page for the driver on a phone: that is the phone page’s.',
      'A page that lists one kind of record: that is the list page’s.',
    ],
    instead: 'The list page',
    mustHave: [
      'The day under the title or in its box.',
      'A card a driver on the list, a card a part on one driver’s day.',
      'The sum to collect over the cash and the gap under it.',
      'The close asked once, in its own window.',
    ],
    states: DaySheetStates,
  },
  {
    group: 'Pages',
    kind: KIND_OF_PAGE,
    name: 'The import page',
    description:
      'The page that adds many records from a spreadsheet, drawn from parts only and one step at a time: choose the file, the preview that counts what will be added and says each row’s result, and done.',
    drawnFrom: [
      'PageHeader',
      'Panel',
      'Fields',
      'DataTable',
      'ActionRow',
      'ActionButton',
      'FormMessage',
    ],
    useWhen: [
      'You are about to build a page that adds many records from one file.',
      'You need a page that shows what a file will do before it does it.',
    ],
    dontUseWhen: [
      'A page that adds one record: that is the form page’s.',
      'A page that lists the records already held: that is the list page’s.',
    ],
    instead: 'The form page',
    mustHave: [
      'One step drawn at a time, one main each.',
      'The preview counts what will be added.',
      'A row’s result by its meaning, never a colour’s name.',
    ],
    states: ImportPageStates,
  },
  {
    group: 'Pages',
    kind: KIND_OF_PAGE,
    name: 'The menu page',
    description:
      'The page of rows a phone opens from its bar’s last place, drawn from parts only at the phone’s width: “My profile” and then the pages the bar leaves out in one group, the language and the text size in another, and sign-out last, each a row in a group of plain rows.',
    drawnFrom: ['PageHeader', 'MenuGroup', 'MenuRow', 'LanguageRow', 'TextSizeChoice'],
    useWhen: [
      'You are about to build the page a phone’s bar opens for what it has no room for.',
      'You need a page whose whole content is a few places to go and one act.',
    ],
    dontUseWhen: [
      'A page that lists the records already held: that is the list page’s.',
      'The menu beside a wide page: that is the frame’s, not a page.',
    ],
    instead: 'The list page',
    mustHave: [
      'The phone’s width.',
      '“My profile” and the pages first, the language and the text size next, sign-out last.',
      'Each place or act a MenuRow.',
    ],
    states: MenuPageStates,
  },
  {
    group: 'Pages',
    kind: KIND_OF_PAGE,
    name: 'The confirm page',
    description:
      'The page that asks before an act that changes a company for good, drawn from parts only: what will happen first, a standing warning at a delete, the code to type, the last press, and once made, the new value read-only beside its copy button.',
    drawnFrom: [
      'Placeholder',
      'PageHeader',
      'PageShell',
      'PageState',
      'Panel',
      'SectionCard',
      'DetailField',
      'Fields',
      'DangerZone',
      'Dialog',
      'RecordList',
      'Tag',
      'IconAction',
      'FormMessage',
      'ActionRow',
      'ActionButton',
      'CopyText',
    ],
    useWhen: [
      'You are about to build the page that asks before a delete, a move or a new password.',
      'You need a page that hands back a made value once and never again.',
    ],
    dontUseWhen: [
      'An act on one record that asks over its page: that is a dialog’s. This page is for what changes a company for good.',
      'A form that only saves what was typed: that is the form page’s.',
    ],
    instead: 'The form page',
    mustHave: [
      'What will happen first, and a standing warning where it cannot be undone.',
      'One thing to type where the act cannot be undone.',
      'Red only on a delete’s last press.',
      'A made value read-only beside its copy button.',
    ],
    states: ConfirmPageStates,
  },
  {
    group: 'Pages',
    kind: KIND_OF_PAGE,
    name: 'The ticks page',
    description:
      'A page of ticks saved as the settings are, drawn from parts only: the way back above the title, the intro as the title’s subtitle, the “Saved” mark by the title for a few seconds after a save, what the last save said, the ticks in the settings’ column, and the save bar at the foot while a tick differs from what is saved. The operator’s staff record items and a company’s sign-in methods are drawn from it, and the sections its root may set as tick rows in four groups.',
    drawnFrom: [
      'PageHeader',
      'Choices',
      'TickGroup',
      'MenuGroup',
      'MenuRow',
      'GroupColumns',
      'FormMessage',
      'SaveBar',
    ],
    useWhen: [
      'You are about to build a page whose whole job is to switch a few things on and off for one record, saved together.',
      'You need a page that keeps what was ticked when a save fails.',
    ],
    dontUseWhen: [
      'Fields to type into: that is the form page’s or the settings page’s.',
      'A page that asks before an act that cannot be undone: that is the confirm page’s.',
    ],
    instead: 'The settings page',
    mustHave: [
      'The way back above the title, the intro as its subtitle.',
      'The ticks in the settings’ column, each with the line saying what it does.',
      'The save bar at the foot while a tick differs from what is saved: the changes counted by name, Undo and one main save.',
      'The “Saved” mark by the title after a save; what the save said above the ticks, and a failure keeps the ticks.',
    ],
    states: TicksPageStates,
  },
  {
    group: 'Pages',
    kind: KIND_OF_PAGE,
    name: 'The record page',
    description:
      'One record read first, as a staff member’s page: a head with the picture, the name and one line of who it is with its badges, the record’s acts beside it from 768, one main; on a phone the card under a title row, the acts in one row of quick acts, no chip but a lock’s; and tabs for what is not the profile. The main act turns the profile’s values into boxes in place, and a bar at the foot counts the changes; a save that lost shows what the others saved, under each field. The office’s other records are drawn the same way on a phone, named by their number where they have no name (an order: its card, quick acts, a folded register and its danger row, its step asked in a dialog); a delivery note says on a phone its number and the order it came from, then the day with its pencil, the driver and the customer’s card with the call and the map in the first tab, its cancel last. A customer’s page is read first the same way, “Sửa” beside the name, the note and the danger zone at the side; a product’s page ends, for whoever holds its delete right, in the danger zone with the one act. Drawn from parts only.',
    drawnFrom: [
      'RecordFacts',
      'ActionMenu',
      'BackLink',
      'MoveRow',
      'StatusBadge',
      'SettingSwitch',
      'PageShell',
      'RecordActs',
      'QuickActs',
      'PageTabs',
      'SectionCard',
      'DetailField',
      'Fields',
      'RightsBox',
      'ActList',
      'DangerZone',
      'SaveBar',
      'SaveMessage',
      'PersonAvatar',
      'PersonName',
      'Tag',
      'GroupedList',
      'MenuRow',
      'Dialog',
      'RecordLines',
      'OrderMessage',
      'PhoneText',
      'ActionButton',
      'ActionRow',
      'FormMessage',
      'FieldPair',
      'ValueBadge',
      'UnitWords',
      'DetailColumns',
      'IconAction',
      'PhoneInput',
      'Placeholder',
      'Caption',
      'CustomerBox',
      'TitleRow',
      'PageFoot',
    ],
    useWhen: [
      'You are about to build the page of one record that people read far more than they change.',
      'You need a record whose edit stays on its page, with its changes counted.',
    ],
    dontUseWhen: [
      'A form that makes a new record and then shows what was made: that is the form page’s.',
      'A page that edits one company-wide group of settings: that is the settings page’s.',
    ],
    instead: 'The form page',
    mustHave: [
      'The record read first, its values as text and not as boxes.',
      'The record’s acts beside its title from 768, one main; on a phone the pencil in the title row, the rest in one row of quick acts.',
      'Tabs for what is not the profile; a tab reads when it opens.',
      'Editing in place with the save bar, which counts the changes.',
      'On a phone, the card and the register: the title row with the way back and the pencil over the record’s card (its picture, its name, the code in the code face, the unit’s words on their own line, no chip but a lock’s), then under the tabs one ruled register in sentence case, each section folded at first with a grey line of what it holds, drawn only while it is folded, all open while editing, the danger zone its last row in red words.',
      'A conflict shows the newer values under their fields.',
    ],
    states: RecordPageStates,
  },
  {
    group: 'Pages',
    kind: KIND_OF_PAGE,
    name: 'The settings page',
    description:
      'Settings as a landing of cards, one for every group, and a page for each group, drawn from parts only: a back link, a title, sections divided by hairlines, a save that stays on the page and says saved by the title, and a refusal said through a message, the logo’s too; a colour that is none of the six palettes shows a tag naming it the company’s own.',
    drawnFrom: [
      'TickList',
      'SettingSwitch',
      'PageHeader',
      'MenuGroup',
      'MenuRow',
      'BackLink',
      'PageShell',
      'SectionCard',
      'DetailColumns',
      'GroupColumns',
      'FieldPair',
      'IdentityFields',
      'PictureField',
      'FieldLabel',
      'SectionTitle',
      'Swatch',
      'BrandPreview',
      'IconPreview',
      'Fields',
      'Choices',
      'FormMessage',
      'PageState',
      'SaveBar',
      'SaveMessage',
      'Tag',
      'ActionButton',
      'BrandName',
      'HeaderLogo',
      'OpenableRow',
      'RowList',
      'SettingsSection',
    ],
    useWhen: [
      'You are about to build a page that edits one record in place and stays on it after the save.',
      'You need a field that takes a picture, with its refusal under it.',
    ],
    dontUseWhen: [
      'A form that makes a new record and then shows what was made: that is the form page’s.',
      'A page that asks before an act that cannot be undone: that is the confirm page’s.',
    ],
    instead: 'The form page',
    mustHave: [
      'Fields in sections divided by hairlines.',
      'The save stays on the page and says saved by its title.',
      'A refusal through a message, the logo’s too.',
    ],
    states: SettingsPageStates,
  },
  {
    group: 'Pages',
    name: 'BrandPreview',
    kind: 'Layout',
    description:
      'A block titled Preview that shows a company header and the title of its sign-in card in the colour given, with the logo on the card, the logos of the header (which chooses between them as the app header does), the formatted name and the description where given, before anything is saved; both pictures are hidden from a reader and take no focus, only the title and two captions are read.',
    props:
      'code?: string · name: string · logo?: string · headerLogo?: string · headerLogoOnColour?: string · formatted?: string · description?: string · brand: string · letters?: string · whiteHeader?: boolean · changed?: { name?: boolean · description?: boolean }',
    useWhen: ['A page sets a company look and shows it before the save, beside its fields.'],
    dontUseWhen: [
      'The real header or a real door: those are Shell and DoorCard, which the app draws.',
    ],
    instead: 'DoorCard',
    states: BrandPreviewStates,
  },
  {
    group: 'Pages',
    name: 'IconPreview',
    kind: 'Layout',
    description:
      'The company’s tab icon in a browser tab beside its plain name, and its phone-app icon in a home-screen tile under the name cut at one line, each under its caption; both pictures are hidden from a reader and take no focus, only the two captions are read.',
    props: 'name: string · tabIcon: string · appIcon: string',
    useWhen: ['A page sets the company’s icons and shows them before the save, beside the fields.'],
    dontUseWhen: ['The real tab or the real home screen: the browser and the phone draw those.'],
    instead: 'BrandPreview',
    states: IconPreviewStates,
  },
  {
    group: 'Pages',
    name: 'IdentityFields',
    kind: 'Fields',
    description:
      'The fields of the Identity block: the company name, the name with formatting typed as HTML with its hint and a preview of it as the company draws it, and the short description for the sign-in card; each is told what was typed.',
    props:
      "name: string · formattedName: string · description: string · changed?: { name?: boolean · formattedName?: boolean · description?: boolean } · foldOpen?: boolean · onChange: (field: 'name' | 'formattedName' | 'description', value: string) => void",
    useWhen: ['A page sets the company name, its formatted name and its description in one block.'],
    dontUseWhen: ['The picture of the header and the card: that is BrandPreview’s.'],
    instead: 'BrandPreview',
    states: IdentityFieldsStates,
  },
  {
    group: 'Pages',
    name: 'PictureField',
    kind: 'Fields',
    description:
      'A tile for one picture of the company: the picture as it stands, or the mark drawn from the first letter of the name on the brand colour where none is stored, then its name, a button to choose another and, with a picture, red words after it to remove it, then the message of the last try; each word comes from the screen, so the field serves any picture, and what is chosen or removed is told to the screen, which saves it.',
    props:
      "label: string · picture?: string · none: string · letter: string · brand: string · choose: string · chooseText?: string · remove: string · removeText?: string · message?: { kind: 'saved' | 'error'; text: string } · onChoose: (file: File | null) => void · onRemove: () => void",
    useWhen: [
      'A page lets a company choose one of its pictures: a logo, and later its icons.',
      'A picture is shown beside its choose and remove, with its refusal under it.',
    ],
    dontUseWhen: [
      'A person’s photo, shown larger and chosen only: that is the photo panel’s.',
      'The picture as the header or the card draws it: that is HeaderLogo’s and BrandPreview’s.',
    ],
    instead: 'BrandPreview',
    states: PictureFieldStates,
  },
  {
    group: 'Atoms',
    name: 'FieldLabel',
    kind: 'Text',
    description:
      "A label in small capitals, bold and spaced: the legacy's field and section label. On a phone it is 14 px grey in sentence case.",
    props: 'children: string',
    useWhen: ['A small capitalised label sits over a field or a value in a form.'],
    dontUseWhen: [
      "A section's title: that is SectionTitle's.",
      "A page's title: that is PageHeader's.",
    ],
    instead: 'SectionTitle',
    states: [
      { name: 'A label', node: <FieldLabelSample /> },
      { name: 'On a phone', node: <FieldLabelSample />, phone: true as const },
    ],
  },
  {
    group: 'Atoms',
    name: 'Caption',
    kind: 'Text',
    description:
      'The one look of muted words: a note under or beside content, small and in the secondary grey.',
    props: "children: ReactNode · component?: 'span' | 'div' | 'p' · italic?: boolean",
    useWhen: ['A note sits under or beside content in the muted grey.'],
    dontUseWhen: [
      'A label over a field or a value: that is FieldLabel’s.',
      "A section's title: that is SectionTitle's.",
    ],
    instead: 'FieldLabel',
    states: [
      { name: 'A caption', node: <CaptionSample /> },
      { name: 'Italic', node: <CaptionSample italic /> },
    ],
  },
  {
    group: 'Atoms',
    name: 'PhotoGap',
    kind: 'Frame',
    description:
      'Where a stored photo would be and is not: the picture mark and one line, in a soft frame that fills its place. Not pressable.',
    props: "kind?: 'old' | 'none' | undefined",
    useWhen: [
      'A delivery’s or a customer’s photo is past the time its company keeps photos (`old`), or the store has none (`none`).',
    ],
    dontUseWhen: [
      'A picture that did not load may load on another try: say it with FormMessage and a press.',
    ],
    instead: 'FormMessage',
    states: [
      { name: 'Past its time', node: <PhotoGapSample kind="old" /> },
      { name: 'No photo', node: <PhotoGapSample kind="none" /> },
    ],
  },
  {
    group: 'Atoms',
    name: 'ToneFrame',
    kind: 'Layout',
    description:
      "A box in a status colour's three values (`--tone-bg`, `--tone-edge`, `--tone-ink`), which the stylesheet of the `className` given reads; given none, or a name that is not a colour, it sets none and the stylesheet's own fallback shows; its `data` marks are kept on the box for a reader of the page.",
    props:
      "tone?: FlowColour · className?: string · role?: 'status' | 'note' · data?: Record<`data-${string}`, string> · children: ReactNode",
    useWhen: ['A line or a note is drawn in one status colour (a gap, a closed day, a warning).'],
    dontUseWhen: ['A badge or a button of a status: that is StatusBadge or ActionButton.'],
    instead: 'StatusBadge',
    states: [
      { name: 'Success', node: <ToneFrameSample colour="success" /> },
      { name: 'Danger', node: <ToneFrameSample colour="danger" /> },
      { name: 'No colour', node: <ToneFrameSample /> },
    ],
  },
  {
    group: 'Atoms',
    name: 'CardFrame',
    kind: 'Layout',
    description:
      'The frame of a card of rows: a white section with a thin line and rounded corners, named for a reader of the page by its `label`.',
    props: 'label: string · children: ReactNode',
    useWhen: ['A card of rows or links needs its frame.'],
    dontUseWhen: ["A record's section: that is SectionCard."],
    instead: 'SectionCard',
    states: [{ name: 'A card', node: <CardFrameSample /> }],
  },
  {
    group: 'Atoms',
    name: 'StepPress',
    kind: 'Button',
    description:
      "A square press with an icon alone (the day control's back and forward), named for a screen reader by its `label`; its size is the `--day-h` its parent sets.",
    props: 'label: string · onClick: () => void · children: ReactNode',
    useWhen: ['The day control moves a day back or forward.'],
    dontUseWhen: ['Any act with words: that is ActionButton.'],
    instead: 'ActionButton',
    states: [{ name: 'A press', node: <StepPressSample /> }],
  },
  {
    group: 'Atoms',
    name: 'BrandName',
    kind: 'Text',
    description:
      'The company name, plain, or formatted where one is typed as HTML: cleaned at each draw to bold, line breaks and one colour on a span, built as elements, hidden from a reader beside the plain name; colours false lets the colour of the text show.',
    props: 'name: string · formatted?: string · colours?: boolean',
    useWhen: [
      'The company name is drawn where it may be formatted: a heading, a band, a preview.',
      'The name sits on the coloured header: give colours false, and the text colour wins.',
    ],
    dontUseWhen: [
      'The name with its logo: that is BrandBand’s.',
      'A name read by the browser, as the tab or a logo’s alt: that stays the plain name.',
    ],
    instead: 'BrandBand',
    states: [
      { name: 'Plain', node: <BrandNameSample state="plain" /> },
      { name: 'Formatted', node: <BrandNameSample state="formatted" /> },
      { name: 'On the coloured header', node: <BrandNameSample state="header" /> },
      { name: 'Nothing left', node: <BrandNameSample state="nothing" /> },
    ],
  },
  {
    group: 'Atoms',
    name: 'DoorHeading',
    kind: 'Text',
    description:
      "A door's title as the second heading, in the third's size, bold and centred, and a small dimmed subtitle beneath only when given.",
    props: 'title: string · subtitle?: string',
    useWhen: ["A door's title, and a subtitle only if it has one, at the top of a card."],
    dontUseWhen: [
      "A page's title with actions beside it: that is PageHeader's.",
      "A section's title inside a page: that is SectionTitle's.",
    ],
    instead: 'PageHeader',
    states: [
      { name: 'With subtitle', node: <DoorHeadingSample withSubtitle /> },
      { name: 'Title only', node: <DoorHeadingSample withSubtitle={false} /> },
    ],
  },
  {
    group: 'Atoms',
    name: 'DoorButton',
    kind: 'Buttons',
    description:
      "A door's one main button: the full width of its card, in the brand's gradient with the header's words on it; given `icon`, drawn before the words at the phone's size on a phone, where the words are then small and the sides narrow so that they keep one line; its words have a line height that holds Vietnamese marks and tails; given `wrap`, its words break onto more lines on a narrow phone and the button grows taller, never cut; busy shows the loader and takes no second press.",
    props:
      'children: string · onClick?: () => void · submit?: boolean · busy?: boolean · icon?: ReactNode · wrap?: boolean',
    useWhen: ['The main act of a door before sign-in: sign in, join, sign up.'],
    dontUseWhen: ['An act inside the app: that is an ActionButton.'],
    instead: 'ActionButton',
    states: [
      { name: 'Words only', node: <DoorButtonSample state="plain" /> },
      { name: 'With an icon', node: <DoorButtonSample state="icon" /> },
      { name: 'Words wrapping', node: <DoorButtonSample state="wrap" /> },
    ],
  },
  {
    group: 'Atoms',
    name: 'BackLink',
    kind: 'Text',
    description:
      "A link back to where its caller says: a small arrow before its words, in the brand's shade 7; a caller that gives `onClick` is told the click and may stop the move to ask first. Given `label`, a reader of the screen hears it as the link's name beside the words drawn; given `tall`, the link is a chevron and its words, at most its whole row wide (given `alone`, where no title stands beside it, the room the row leaves before its acts): a long name breaks inside its place, even a word wider than it, never cut, and a short one draws as it is. It is 44 px to press below 1200 (a phone and a tablet), as an icon act is, and its own height from 1200.",
    props:
      'href: string · children: string · onClick?: (event: MouseEvent) => void · label?: string · tall?: boolean · alone?: boolean',
    useWhen: ['A page leads back to where it came from, as one line under its content.'],
    dontUseWhen: ['A button that does something: use a button.', 'A link inside running text.'],
    states: [{ name: 'Default', node: <BackLinkSample /> }],
  },
  {
    group: 'Atoms',
    name: 'LanguageFlag',
    kind: 'Marks',
    description:
      "A language's flag as a small picture, Vietnam's for Vietnamese and the United Kingdom's for English, named by the language's own name for a screen reader.",
    props: 'language: Language · name: string',
    useWhen: [
      'A language is shown as a choice or as the current one: the header button, a menu of languages.',
    ],
    dontUseWhen: ['A language written in running text: write its name.'],
    states: [
      {
        name: 'Both flags',
        node: (
          <Group gap="md">
            <LanguageFlag language="vi" name="Tiếng Việt" />
            <LanguageFlag language="en" name="English" />
          </Group>
        ),
      },
    ],
  },
  {
    group: 'Atoms',
    name: 'LogoTile',
    kind: 'Marks',
    description:
      "A company's logo in a small tile with a pale brand line; with no logo, or one that fails to load, the drawn one where given, else nothing.",
    props: 'logo?: string · drawn?: string · alt: string',
    useWhen: ["A company's logo appears alone, small, in a tile."],
    dontUseWhen: ["The logo beside the company's name: that is BrandBand's."],
    instead: 'BrandBand',
    states: [
      { name: 'With a logo', node: <LogoTile logo={SAMPLE_LOGO} alt="Sample company" /> },
      {
        name: 'No logo',
        node: (
          <Text size="sm" c="dimmed">
            <LogoTile alt="Sample company" />
            draws nothing
          </Text>
        ),
      },
    ],
  },
  {
    group: 'Atoms',
    name: 'HeaderLogo',
    kind: 'Marks',
    description:
      'The mark at the start of the header, in the 36-pixel square: on the coloured header the logo for the coloured header bare, else the one logo on a white tile; on the white header the logo; the drawn logo (the maker’s letter) where none applies or the picture fails to load.',
    props:
      'logo?: string · logoOnColour?: string · drawn?: { logo: string · onColour: string } · white: boolean',
    useWhen: ['The header draws the company at its start, before its name.'],
    dontUseWhen: [
      'The logo on a card: that is LogoTile’s.',
      'The whole header brand, its name too: that is the shell’s.',
    ],
    instead: 'LogoTile',
    states: [
      {
        name: 'Both set',
        node: <HeaderLogoSample logo={SAMPLE_LOGO} logoOnColour={PICTURE_ON_COLOUR} />,
      },
      { name: 'Only the logo', node: <HeaderLogoSample logo={SAMPLE_LOGO} /> },
      {
        name: 'Only the coloured header’s',
        node: <HeaderLogoSample logoOnColour={PICTURE_ON_COLOUR} />,
      },
      { name: 'None', node: <HeaderLogoSample /> },
    ],
  },
  {
    group: 'Atoms',
    name: 'BuildVersion',
    kind: 'Marks',
    description:
      'The running version in quiet text; a press copies the whole value and the text says the copied word for a moment after. The press is `PRESS` tall below the wide break (`PRESS_QUERY`). It holds no words: the screen gives them.',
    props: 'value: string · label: string · copied: string',
    useWhen: ['The foot of the user’s menu and of More says which version of the app is running.'],
    dontUseWhen: [
      'The services’ table of builds: that is the operator’s page, which shows each build in code.',
    ],
    instead: 'CopyText',
    states: [
      {
        name: 'A commit',
        node: <FrameVersion build="6165041c0ffee0123456789abcdef0123456789a" builtAt={null} />,
      },
      {
        name: 'A commit and its time',
        node: (
          <FrameVersion
            build="6165041c0ffee0123456789abcdef0123456789a"
            builtAt={new Date(2026, 11, 29, 17, 2).getTime()}
          />
        ),
      },
      { name: 'No stamp', node: <FrameVersion build="dev" builtAt={null} /> },
    ],
  },
  {
    group: 'Atoms',
    name: 'MenuRow',
    kind: 'Lists',
    description:
      "A row of a menu page: an optional icon, its words and, where it opens an address or a sheet, an arrow at the end; `outside` is the address of another site, a real link opened in a new tab (`noopener noreferrer`); a line between rows and a lit row under the pointer. `end` is what sits before the arrow (the language row's flag and name); a row with it draws the arrow too. `opens` marks a row that opens a dialog, and `hiddenFrom` hides it from a width up. `line` is a second line under its words, grey, wrapping at its size and stopping at two lines with “…” (the icon and the arrow never shrink beside it); `inset` sits the row at a section's inset, with no side padding. A settings list's rows take more, each opt-in: `tag` is a `Tag` beside the name (it wraps under a long name before the name is cut), `danger` draws the icon and the name in the danger tone, `swatch` a colour before the grey line, `tick` a checkbox at the row's end in the arrow's place (the whole row its label, no grey line, never under 44 px), and `even` one height for every row of a list, that of a row with a grey line, a name with no line centred in it.",
    props:
      "icon?: typeof IconChevronRight · to?: string · outside?: string · onClick?: () => void · end?: ReactNode · opens?: 'dialog' · hiddenFrom?: 'sm' · line?: string · inset?: boolean · tag?: ReactNode · danger?: boolean · swatch?: string · tick?: Tick · even?: boolean · children: string",
    useWhen: ['A page lists ways on or acts as rows, as the phone’s More does.'],
    dontUseWhen: [
      'A list behind a header button: that is Menus, Mantine’s own.',
      'A row of data with columns: that is DataTable’s.',
    ],
    instead: 'DataTable',
    states: MenuRowStates,
  },
  {
    group: 'Atoms',
    name: 'MenuGroup',
    kind: 'Lists',
    description:
      "One group of a list page's rows (More's, the settings landing's): below 768 plain rows running to the screen's edges, as every list of a phone, and from 768 the same rows in a bordered panel, or with no panel where `framed` is false (the rows then draw their own frames, and the group a hairline above and below at every width, no side margin from 768). A group that follows another draws no line above, and `last`, the last thing in a section that a hairline divides from the next, none below: one line stands between two things. The rows are the page's own parts; the group holds no state.",
    props: 'children: ReactNode · framed?: boolean · last?: boolean',
    useWhen: ['A page groups its rows, as the phone’s More and the settings landing do.'],
    dontUseWhen: ['A list of records: that is the list page’s.', 'One row: that is MenuRow’s.'],
    instead: 'MenuRow',
    states: MenuGroupStates,
  },
  {
    group: 'Atoms',
    name: 'GroupColumns',
    kind: 'Lists',
    description:
      "The groups of a settings list (the company page's, the root's ticks, the settings landing's), each whole in its own column: one column at most `WIDTHS.column` wide, two side by side where the page's own width holds two fields and a gap, in the order given. A shorter group leaves space under it, never a row out of its group. The groups are the page's own parts; this one holds no state.",
    props: 'children: ReactNode',
    useWhen: ['A settings list has several groups, each under its own label.'],
    dontUseWhen: [
      'The rows of one group: that is MenuGroup’s.',
      'A list of records: that is the list page’s.',
    ],
    instead: 'MenuGroup',
    states: GroupColumnsStates,
  },
  {
    group: 'Atoms',
    name: 'StatusBadge',
    kind: 'Marks',
    description:
      "A status as a chip: the part decides its tone and its word, in the language of the person reading; a company’s own `word` for the status stands in the stage’s colour, where it has one. Drawn from one colour name's fixed values (the tint as ground, the text), with no edge and no icon: a status the company gave none is drawn in its stage's own name. `stepColour` (a name of the company’s thirteen, `FLOW_COLOURS`) draws the chip in that colour in place of the stage’s; a step’s icon is worn by its button, never by the chip; `size` (`md`, `sm` for a list row, `xs` for a chip in a line) is its height; a phone's text size grows its height and words. Plain case at every width. It is never cut: its word stays whole at every width, as a tag’s.",
    props:
      'status: Status · word?: string | undefined · stepColour?: FlowColour | undefined · size?: keyof typeof SIZES',
    useWhen: ['A record’s status is shown as a chip beside its name or in its row.'],
    dontUseWhen: [
      'A message to the person: that is FormMessage’s.',
      'A word that is no status of a record, as a colleague’s “you”: that is Tag’s.',
    ],
    instead: 'Tag',
    states: [
      {
        name: 'An order',
        node: <StatusRow statuses={['draft', 'confirmed', 'fulfilled', 'cancelled']} />,
      },
      {
        name: 'A delivery request',
        node: <StatusRow statuses={['waiting', 'delivered', 'cancelled']} />,
      },
      { name: 'A person', node: <StatusRow statuses={['active', 'inactive']} /> },
      {
        name: 'With the company’s own word',
        node: (
          <StatusRow
            statuses={['confirmed', 'waiting', 'fulfilled']}
            words={{ confirmed: 'Đang giao', waiting: 'Chờ lấy hàng', fulfilled: 'Hoàn tất' }}
          />
        ),
      },
      {
        name: 'In the company’s colours',
        node: (
          <StatusRow
            statuses={['confirmed', 'waiting', 'fulfilled']}
            words={{ confirmed: 'Chờ soạn hàng', waiting: 'Chờ lấy hàng', fulfilled: 'Hoàn tất' }}
            colours={{ confirmed: 'hue-1', waiting: 'hue-7', fulfilled: 'info' }}
          />
        ),
      },
      {
        name: 'The thirteen colours',
        node: <ColourRow />,
      },
    ],
  },
  {
    group: 'Atoms',
    name: 'NoteMark',
    kind: 'Marks',
    description:
      'The mark a delivery note wears when it is late (`late`, "Quá hạn") or urgent (`urgent`, "Gấp") holds a photo not sent yet (`unsent`, "Chưa gửi ảnh") or changed since its driver last opened it (`changed`, "Vừa đổi"): a solid pill with an icon, never a status\'s pale badge: late and unsent amber with dark words, urgent red with white, changed an information\'s blue with white. One size on every screen, the driver\'s too (20 high, words 11), grown by a phone\'s text size. Its words are the dictionary\'s `orders.late`, `orders.urgent`, `myDeliveries.notSentMark` and `myDeliveries.changedMark`, or the ones given (`words`: a count, where the line beside it already names the mark); it is never cut.',
    props: 'kind: keyof typeof MARKS · words?: string',
    useWhen: [
      'A delivery note is late or urgent, or holds a photo not sent: beside its number or its status.',
      'A driver’s own note changed since they last opened it: in their list, on their home, and beside the day or the goods that changed.',
    ],
    dontUseWhen: [
      'A record’s status: that is StatusBadge’s.',
      'A word that marks a person or a setting: that is Tag’s.',
    ],
    instead: 'StatusBadge',
    states: [
      {
        name: 'Late',
        node: (
          <Group>
            <NoteMark kind="late" />
          </Group>
        ),
      },
      {
        name: 'Urgent',
        node: (
          <Group>
            <NoteMark kind="urgent" />
          </Group>
        ),
      },
      {
        name: 'A photo not sent',
        node: (
          <Group>
            <NoteMark kind="unsent" />
          </Group>
        ),
      },
      {
        name: 'Changed since last opened',
        node: (
          <Group>
            <NoteMark kind="changed" />
          </Group>
        ),
      },
      {
        name: 'A count in place of the word',
        node: (
          <Group>
            <NoteMark kind="urgent" words="5" />
            <NoteMark kind="late" words="2" />
          </Group>
        ),
      },
    ],
  },
  {
    group: 'Atoms',
    name: 'StopNumber',
    kind: 'Marks',
    description:
      "A delivery note's number on its driver's round: a circle of 24, dark ink on grey, read \"Điểm giao 2\" (`stops.number`), grown by a phone's text size and never shrunk by its row. With no number (`n` left out) it is a quiet dot in the same room, said to no reader, so the rows of one list stay in line.",
    props: 'n?: number | undefined',
    useWhen: ["A list of one driver's waiting notes is in the order to drive: before each name."],
    dontUseWhen: [
      'A count of records: that is text.',
      "A state or a flag of a note: that is StatusBadge's or NoteMark's.",
    ],
    instead: 'NoteMark',
    states: [
      {
        name: 'A stop, two figures, none',
        node: (
          <Group>
            <StopNumber n={2} />
            <StopNumber n={14} />
            <StopNumber />
          </Group>
        ),
      },
    ],
  },
  {
    group: 'Atoms',
    name: 'CountBox',
    kind: 'Fields',
    description:
      'A number she gives by pressing, or by typing in the box between the two presses: a minus, a box and a plus. An empty box is none (`null`) and shows a dash; the minus stops at none, and the plus from none gives one. What is typed is only figures, and the number keyboard opens on a phone. A press is `PRESS` below the wide break (`PRESS_QUERY`) and the height of a small input from it, as every press.',
    props:
      'value: number | null · onChange: (value: number | null) => void · label: string · lessLabel: string · moreLabel: string · invalid?: boolean · disabled?: boolean',
    useWhen: [
      'A small count of things she gives and may press up or down, as the people in a department.',
    ],
    dontUseWhen: [
      'A quantity on an order, a price or any number with units: that is a field of the form’s own.',
      'A number she only reads: that is text.',
    ],
    instead: 'FieldLabel',
    states: CountBoxStates,
  },
  {
    group: 'Atoms',
    name: 'CountSelect',
    kind: 'Fields',
    description:
      'A filter’s select that takes several choices and never grows: Mantine’s `MultiSelect` with no pills, its box saying `all` while none is chosen, the one choice’s words for one, and `many(count)` for more ("3 trạng thái"), always in the text’s colour; a ✕ clears the choice while any is chosen. It is as wide as its longest words, so none is cut, but in a tablet’s filter bar, where it fills its place and its value ends in “…”. Where it stands in a popover (`inPopover`) its list draws inside it, so a press on a choice is no press outside.',
    props:
      'label: string · all: string · many: (count: number) => string · data: Choice[] · value: string[] · onChange: (value: string[]) => void · inPopover?: boolean',
    useWhen: [
      'A filter of a list’s bar that may take several choices and must stay one box wide: the statuses of the orders.',
    ],
    dontUseWhen: [
      'One value to pick for one setting: that is Mantine’s Select.',
      'Several choices a person reads and removes one by one, as pills: that is Mantine’s MultiSelect.',
    ],
    instead: 'FilterBar',
    states: CountSelectStates,
  },
  {
    group: 'Atoms',
    name: 'MapLink',
    kind: 'Marks',
    description:
      'A place’s Google Maps link: a map pin and the words “Xem bản đồ” in the link’s colour, opening the map in a new tab, a press high (44 px on a phone). It is drawn only where the place has a link, and never on a print: a sheet shows the address alone.',
    props: 'url: string',
    useWhen: [
      'An address is read and it has a Google Maps link: a customer’s, an order’s or a delivery’s.',
    ],
    dontUseWhen: [
      'A link inside a sentence: that is Mantine’s own link, under Links.',
      'A print or a sheet: it shows the address alone.',
    ],
    instead: 'Links',
    states: MapLinkStates,
  },
  {
    group: 'Atoms',
    name: 'PersonName',
    kind: 'Marks',
    description:
      "The name of a record that has a page (a person's, a customer's, a product's, an order's or a delivery note's number): bold, and a link to their page where `to` says it (whoever may open it); a name with no page to go to (a walk-in buyer, a person with no right to open it, a name the log kept with no id) is bold alone. `quiet` is for a table's cell or a small line: the weight of what surrounds it, and with no page the words alone, exactly as they were; its link is a press of `PRESS` where a finger presses, by padding that moves nothing. `onClick` is for a window that closes as the link is followed.",
    props:
      "name: string · to?: string | undefined · onClick?: (event: MouseEvent) => void · quiet?: boolean · /** Kept on one line: a table's cell whose column the others squeeze. */ · whole?: boolean",
    useWhen: [
      'A person’s or a customer’s name stands in an order, a delivery or a history line, where it may open their page.',
      'A name or a number of a record stands in a table’s cell or a small line: `quiet`.',
    ],
    dontUseWhen: [
      'A name inside a row that is itself the press, in a form, or on the record’s own page: that is plain text.',
      'A link inside a sentence of the page’s own: that is Mantine’s own link, under Links.',
    ],
    instead: 'Links',
    states: PersonNameStates,
  },
  {
    group: 'Atoms',
    name: 'Tag',
    kind: 'Marks',
    description:
      'A word beside a name or in a row, drawn light at the chip’s size (plain case at every width): in the brand’s tone, or in the tone of its meaning (danger, success, warning or info); a value given with its words (a colour’s code) is data and keeps its own case. It is never cut: its word stays whole and a row that is too tight wraps it.',
    props:
      "meaning?: 'brand' | 'danger' | 'success' | 'warning' | 'info' · children: string · value?: string",
    useWhen: [
      'A word marks a person or a setting, as a colleague’s “you” or a permission that is custom.',
      'A state of a thing that is no record’s status, as a service’s health or a build that differs: give it its meaning.',
    ],
    dontUseWhen: [
      'A record’s status, an order’s or a person’s: that is StatusBadge’s.',
      'A message to the person: that is FormMessage’s.',
    ],
    instead: 'StatusBadge',
    states: TagStates,
  },
  {
    group: 'Atoms',
    name: 'TextSizeChoice',
    kind: 'Fields',
    description:
      "The user menu's text-size row on a phone: its name and the sizes as a segmented control, each segment 44 px tall; a press applies at once. It holds nothing: the screen gives the choices and says which is chosen.",
    props:
      'label: string · value: string · data: { value: string · label: string }[] · onChange: (value: string) => void',
    useWhen: [
      'The user menu’s sheet on a phone offers the text size: a name over its sizes, a press applies at once.',
    ],
    dontUseWhen: [
      'A setting saved with a button: that is a form page.',
      'A choice on a tablet or a PC: the size never grows there.',
    ],
    instead: 'MenuSheet',
    states: TextSizeChoiceStates,
  },
  {
    group: 'Atoms',
    name: 'ValueBadge',
    kind: 'Marks',
    description:
      "A choice from a list (a contract type) as a small tone: the brand's light shade as the ground and its deep shade as the words, no solid fill, plain case at 12 px at every width, one tone for every value (the word says which). It takes the line's own height and its word is never cut: it is a `span`, so it may stand in a paragraph or a button, and one wider than its line is the line's width with an ellipsis. A person's department and position are never a badge: they are `UnitWords`.",
    props: 'value: string',
    useWhen: [
      'A choice field’s value is shown as a value, in a table’s cell or a record’s fields.',
    ],
    dontUseWhen: [
      'A person’s department or position: that is UnitWords’.',
      'A missing value: that is Placeholder’s, in italic.',
      'A record’s status: that is StatusBadge’s; a word that marks a person or a setting, as a colleague’s “you”: that is Tag’s.',
    ],
    instead: 'Tag',
    states: ValueBadgeStates,
  },
  {
    group: 'Atoms',
    name: 'UnitWords',
    kind: 'Marks',
    description:
      "A person's department and position as words, wherever a screen names them (a list's row and table cell, a head's line, a card's field, an import's preview): the department's name in its colour (`slot`, 1 to 9: `--credo-dept-<slot>`) at the emphasis weight, then \" · \" and the position, the separator and a locked department in the secondary text's grey (`text-muted`) wherever they stand; a person with no department (`department` null) has the app's words for it, plain in the placeholder's grey, the separator kept with them as with a department; a missing position draws nothing. `noneHidden` (a company that holds no department) draws no words for a missing department, nor the separator; a person with neither then draws nothing, `before` alone where given. A line breaks between the department and the position, never inside either (each is one piece, wrapping within its place only where it is longer than the place), and the app's words for no department break balanced where they need two lines; the separator stays at the department's end. `before` is a head's plain words (a short name, a code) ahead of the unit, then \" · \" too. Each word is its own element, so a lookup by the department's or the position's words finds it. It takes the size of the line it stands in.",
    props:
      'department: string | null · slot?: number · position?: string | null · locked?: boolean · before?: ReactNode · noneHidden?: boolean',
    useWhen: [
      'A person’s department and position are said, in a list’s row or table cell, a record’s head or a card’s field.',
    ],
    dontUseWhen: [
      'A choice from a list (a contract type): that is ValueBadge’s.',
      'A missing value in a section: that is Placeholder’s, in italic.',
    ],
    instead: 'ValueBadge',
    states: UnitWordsStates,
  },
  {
    group: 'Atoms',
    name: 'PersonAvatar',
    kind: 'Marks',
    description:
      'A person’s picture: their photo, or their one letter in white on their department’s colour (`slot`, 1 to 9: `--credo-dept-<slot>`, the colour of the department’s name beside it). A person with no department (`slot` null) is a white avatar in a 1.5-px dashed ring with a muted letter; a locked one is pale grey (`--credo-avatar-off`) with a muted letter and a small padlock at its corner. Where the caller does not know the department (`slot` not given) the colour is the one the person’s name hashes to (`colourSlotOfName`), a colour of the same nine. It is drawn small in a table’s row, medium (`SIZES.avatarList`, its letter at the medium text size and `WEIGHTS.emphasis`) in a phone list’s row and large and round on the person’s page (`SIZES.avatarPagePhone` on a phone, its letter at `SIZES.avatarLetterPhone` and `WEIGHTS.emphasis`); its letters are a mark beside the name, so a reader of the screen skips them, and its photo is named by the person. A person not named yet (`nameless`) draws the person icon in place of the letter, since a code has no first letter to give, about half the circle (`SIZES.avatarIconRow`, `avatarIconList`, `avatarIconPage`, `avatarIconPagePhone`). Given an act to change the photo, it draws a camera at its corner, named for what it does, drawn 28 px and pressed over 44.',
    props:
      "name: string · letters: string · photo?: string | null · slot?: number | null · locked?: boolean · nameless?: boolean · place: 'row' | 'list' | 'page' · onChange?: () => void",
    useWhen: [
      'A person is shown with a picture beside their name, in a list’s row or on their page, where the company keeps avatars.',
      'The person’s page lets the photo be changed from the avatar itself: give it the act, and its camera is drawn.',
    ],
    dontUseWhen: [
      'A company’s logo or a client’s mark: that is LogoTile’s.',
      'A photo that is the content of a page, as a delivery’s proof: that is an image.',
    ],
    instead: 'LogoTile',
    states: PersonAvatarStates,
  },
  {
    group: 'Atoms',
    name: 'QrCode',
    kind: 'Marks',
    description:
      'A QR code drawn as SVG in the browser: `value` is what a phone reads, `label` what a screen reader says. Given `mark`, a scan mark sits in its middle, over the modules it clears, and the error correction rises from M to H (30 % of the code may be lost) so a phone still reads it. Only the page that shows a sign-in link imports this, so no other page loads it.',
    props: 'value: string · label: string · mark?: boolean',
    useWhen: ['A sign-in link is shown as a code a phone reads.'],
    dontUseWhen: [
      'A link to copy or follow as words: that is CopyText’s.',
      'A person’s picture or a company’s mark: that is PersonAvatar’s or LogoTile’s.',
    ],
    instead: 'CopyText',
    states: QrCodeStates,
  },
  {
    group: 'Molecules',
    name: 'DayPills',
    kind: 'Forms',
    description:
      'A day on a phone as presses: the label with the chosen day in words at the end of its line, and under it the near days and “another day” as ChoicePills, the chosen one filled, four of them sharing the row equally (two rows of two where the text is large); a refusal under them. It holds no day: the screen says what is chosen and what a press does.',
    props:
      "label: string · /** The chosen day in words; '' for none. */ · day: string · pills: Pill[] · /** The filled pill's key; none while no day is chosen. */ · chosen: string | null · onPress: (value: string, pill: HTMLButtonElement) => void · error?: ReactNode",
    useWhen: ['A phone’s form asks for a day that is mostly today or next to it.'],
    dontUseWhen: [
      'Any day, none of them near: that is the date box.',
      'A tablet’s or a PC’s form: the day is typed in its box there.',
    ],
    instead: 'ChoicePills',
    states: DayPillsStates,
  },
  {
    group: 'Molecules',
    name: 'SettingsSection',
    kind: 'Headings',
    description:
      "One section of a group's page: its title (16 px, at the title weight), an optional line under it, and what it holds. Where `split` says so, from 1280 the section is two columns: the title with its line under it in a fixed column of 9 rem at the left, what it holds beside it at the right, at most `WIDTHS.column` wide, the same on every page of a settings group; where `wide` says so too (a head that is a sentence), the head's column is 18 rem and what it holds is not held to a width; below 1280 it is stacked as always. Given `fold`, on a phone the section is a ruled `Fold` closed at first, its title in the row title and `fold.line` the grey line of what it holds (a page of one section gives none and stays open); `fold.opens` opens it the moment it turns true and the person may close it again, and the fold is never drawn anew, so the box being typed in keeps its focus and its keyboard; from 768 `fold` changes nothing. An `id` makes it the target of an address's `#`, and it comes to rest below the fixed header. The page puts a hairline between sections, never a card around one.",
    props:
      'title?: string · line?: string · split?: boolean · wide?: boolean · id?: string · fold?: Folded · children: ReactNode',
    useWhen: ['A settings group’s page is divided into sections, each a title over its fields.'],
    dontUseWhen: [
      'A block of a detail page, with its icon and a border: that is SectionCard’s.',
      'The title of a whole page: that is PageHeader’s.',
    ],
    instead: 'SectionCard',
    states: SettingsSectionStates,
  },
  {
    group: 'Atoms',
    name: 'Fold',
    kind: 'Forms',
    description:
      "A folded block, closed until a press opens it: its title, which names the press, and, where it is given, a grey line naming what it holds, which describes it, over what is inside. The press is the whole head (44 px tall at least) with a chevron at its end that turns when it is open; it holds `aria-expanded` and `aria-controls`. The line is drawn only while the fold is closed, so an open row says once what is inside. What is inside is hidden from the keyboard and the reader while closed; with Mantine 9's `Collapse` it stays in the tree, hidden in a React `Activity`, so its state is kept and its effects stop: a part inside that loads its own data waits for the first opening. `titleProps` sets the title's text style (a section's row title) and `danger` draws it in the danger tone; `lineEmpty` sets the line in italic (nothing held); the line is one line, or two given `lineTwo`; a fold is a row across the full width with a thin line above and below it and no frame (`ruled` is a row of a list: a line under it only, the next row’s line being its top); `last` is the last thing inside what draws its own line under it (a section, a window’s foot): it draws none, so one line stands between the two; `open` forces it open while the screen needs every box seen (an edited record), shown as a plain title with no arrow, no press and no line, and the leave of that returns it to what the person last chose; `startOpen` opens it as it is first drawn; `reveal` opens it the moment it turns true (a box inside is refused), and again each time a count of refused presses rises, and the person may close it again, so a section that is opened stays as chosen. Given `call` (a link or a press of 44 px, the call of the number the line says) while the row is closed with its line, it stands right after the number on the line's own row, outside the press, which it never nests in.",
    props:
      "title: string · /** Drawn on the closed head in place of the title's words, which stay the press's name. */ · heading?: ReactNode · line?: string · lineEmpty?: boolean · /** The grey line may take two lines: one that names several things. */ · lineTwo?: boolean · titleProps?: TextProps · danger?: boolean · open?: boolean · startOpen?: boolean · reveal?: boolean | number · ruled?: boolean · last?: boolean · /** The first of a window's folds: no line over it, its space alone parts it from what stands above. */ · first?: boolean · call?: ReactNode · children: ReactNode",
    useWhen: [
      'A form asks a few fields always and keeps the rest for those who need them: fold the rest and say in its line what it holds.',
    ],
    dontUseWhen: [
      'Pages of a screen that each have their own address: those are tabs.',
      'A block that is always read: that is SectionCard’s.',
    ],
    instead: 'SectionCard',
    states: FoldStates,
  },
  {
    group: 'Atoms',
    name: 'RecordCode',
    kind: 'Marks',
    description:
      "A record's code as people read it (an order's number, a customer's code) in the code face, the link to the record's page inside the app where there is one, else the code alone. On a tablet the link is a press of `PRESS`, its extra height padding that a margin of the same size takes back, so the words stay where they are; on a phone the code is no link, the row it sits in is the press, and the code stays in the brand's text colour; where no row is the press, `onPhone` keeps it a link there.",
    props:
      'code: string · to?: string · onClick?: MouseEventHandler<HTMLAnchorElement> · onPhone?: boolean',
    useWhen: [
      'A record’s code is shown in a line, and a person may open the record’s page from it.',
    ],
    dontUseWhen: ['A word beside a name: that is Tag’s.'],
    instead: 'Tag',
    states: [
      {
        name: 'A link',
        node: <RecordCode code="DH-261216-012" to="/orders/O2027021301M9W6D68DB8P0CTFC188J9J76" />,
      },
      { name: 'The code alone', node: <RecordCode code="DH-261216-012" /> },
      {
        name: 'On a phone',
        node: <RecordCode code="DH-261216-012" />,
        phone: true as const,
      },
      {
        name: 'A link on a phone',
        node: (
          <RecordCode
            code="DH-261216-012"
            to="/orders/O2027021301M9W6D68DB8P0CTFC188J9J76"
            onPhone
          />
        ),
        phone: true as const,
      },
    ],
  },
  {
    group: 'Atoms',
    name: 'SideSwitch',
    kind: 'Forms',
    description:
      'A switch between the sides of one card: one of a few sides shown at a time, the chosen one marked, each side’s words on its own segment across the card’s width, and after them its count (what the side holds, in muted text) where it is given one. Each segment is 44 px tall below 1200. It holds nothing: the screen says which side is chosen.',
    props: 'label: string · value: string · sides: Side[] · onChange: (value: string) => void',
    useWhen: [
      'One card shows the same kind of thing from two sides, as what was done to a person and what the person did.',
    ],
    dontUseWhen: [
      'Pages of a screen that each have their own address: those are tabs, with a link each.',
      'A choice of one among settings to save: that is a radio group in a form.',
    ],
    states: SideSwitchStates,
  },
  {
    group: 'Organisms',
    name: 'RightsBox',
    kind: 'Lists',
    description:
      "One feature's rights as a framed box: its title, a first row of rights (see, add, change, delete, those the feature has) and a second row of the feature's other rights, `box` read from the catalogue. Every right is one tick with its short word, the row wrapping where it does not fit and, on a phone, two equal columns each 44 px high (36 px from 1200); a tick's accessible name is the right's whole name. `shown` says what each right comes to here: ticked, not, or `undefined` where a position's departments differ, drawn as a dash in a pale box, not a filled one, so that it does not read as granted. A right this level sets differently from the level above carries an orange dot (`dotted`), and `differs` is the dot's words for a reader of the screen. A press (`onPress`) turns the tick over; the screen decides what it stores. `reading` draws the ticks disabled. `needs` gives the line of a right granted while the one it needs is refused, drawn at the box's foot in the warning tone and tied to its control. Where the box has more than one right and `onPressAll` is given, a tick stands before the title, in the title's row, the title being its label: ticked where every right is, empty where none is, else a dash (a pale one where none is allowed for sure and some right depends on the department); `all` is its accessible name, and a press calls `onPressAll` once, the screen deciding what the whole box stores. `fold` (opt-in, a phone only) draws the box as one closed ruled `Fold` row, the box's title its head and, as its grey line, the short words of the rights `shown` gives (\"Không có quyền\" where none, \"Tùy phòng ban\" where every right depends on the department), the orange dot on its head where any right is dotted; the ticks are inside, and a box that is edited has the tick before the title heading them, with its words, where it is left out of the head; without it, or off a phone, the box is drawn as before.",
    props:
      'box: BoxRights · shown: (id: PermissionId) => boolean | undefined · dotted: (id: PermissionId) => boolean · reading?: boolean · differs: string · onPress: (id: PermissionId) => void · needs: (id: PermissionId) => string | undefined · all?: string · onPressAll?: () => void · fold?: boolean',
    useWhen: [
      'The rights of a feature are ticked on a department, set on a position or on one person: Settings > Staff and a person’s tab.',
    ],
    dontUseWhen: ['One permission alone: that is a tick.'],
    instead: 'TickGroup',
    states: RightsBoxStates,
  },
  {
    group: 'Atoms',
    name: 'CheckList',
    kind: 'Forms',
    description:
      "A framed list of rules, each ticked in the success tone when it is met and marked dimmed with a square dashed box when it is not, as a password is typed; a reader of the screen hears each one's state.",
    props: 'lines: CheckLine[]',
    useWhen: ['A field has rules that tick as they are met while it is typed: a new password.'],
    dontUseWhen: [
      'A list of items the person ticks themselves: that is TickGroup’s.',
      'One problem with a field: that is the field’s own error under it.',
    ],
    instead: 'TickGroup',
    states: CheckListStates,
  },
  {
    group: 'Atoms',
    name: 'ActionMenu',
    kind: 'Buttons',
    description:
      'The button of three dots and the menu of acts it opens (open by itself, or held open by `opened` and `onChange` where its parent draws it in more than one form), each with its words and icon: the dangers come last, after a line, in the danger tone, so what opens a confirm is never read as a plain act. On a phone the acts are not a popover but a bottom sheet, one row of 52 px an act (its icon, grey, before its words, which are at weight 500, where it has one; a hairline between every act, the dangers last in their tone). A `bare` menu is that sheet alone, with no button, for a parent that opens it from a press elsewhere (a phone’s row): it is open as `opened` says and `onChange(false)` closes it. On the sheet, as on a page’s foot, a second tap where an act was, within half a second, takes nothing.',
    props:
      'label: string · acts: MenuAct[] · opened?: boolean · onChange?: (opened: boolean) => void · describedBy?: string · bare?: boolean',
    useWhen: [
      'A record’s page or row has acts beside its main ones, and one of them may switch it off.',
    ],
    dontUseWhen: [
      'The frame’s own menus, the language’s and the person’s: those are under Menus.',
      'One act that is the page’s: that is an ActionButton in the header.',
    ],
    instead: 'ActionButton',
    states: ActionMenuStates,
  },
  {
    group: 'Atoms',
    name: 'IconAction',
    kind: 'Buttons',
    description:
      'An act drawn as its icon alone, named by its words for a reader of the screen and as a tip under the pointer: pressed, followed to an address in the app (`to`, a router link) or to one outside it (`href`, a phone call’s `tel:`). Framed in the default look where it stands among buttons, bare in a table’s row, filled where it is a record’s main act, and in the brand’s colour (`accent`) where it is a phone title row’s main act. It may be held (`disabled`) or busy (`busy`, a spinner in place of the icon). It is 44 px square below 1200 (a phone and a tablet) and the height of a small input from 1200.',
    props:
      'label: string · icon: ReactNode · onClick?: () => void · href?: string · to?: string · framed?: boolean · main?: boolean · accent?: boolean · /** An act that takes away: drawn red. */ · danger?: boolean · describedBy?: string · disabled?: boolean · busy?: boolean',
    useWhen: [
      'A row’s quick act, where the icon says it and the table has no room for words: the QR code, the password, a call.',
    ],
    dontUseWhen: [
      'An act with room for its words: that is ActionButton’s.',
      'A list of acts behind three dots: that is ActionMenu’s.',
    ],
    instead: 'ActionButton',
    states: IconActionStates,
  },
  {
    group: 'Atoms',
    name: 'Tooltip',
    kind: 'Buttons',
    description:
      'The app’s one tooltip: the name of what it wraps, shown under a pointer that hovers. On a phone, and on any device that cannot hover (a tablet held by touch), it draws nothing but its child, so a press never flashes a bubble; the child keeps its own name for a reader of the screen. Where its look and its timing are decided; Mantine’s `Tooltip` is imported nowhere else.',
    props: 'label: string · withArrow?: boolean · withinPortal?: boolean · children: ReactElement',
    useWhen: [
      'An icon alone, which needs its name shown to a pointer: IconAction and a column’s sort draw through it.',
    ],
    dontUseWhen: [
      'A name every reader must see, a phone’s too: that is a visible label, not a tooltip.',
      'Mantine’s own `Tooltip`: the lint refuses its import outside this part.',
    ],
    instead: 'IconAction',
    states: TooltipStates,
  },
  {
    group: 'Atoms',
    name: 'ButtonPopover',
    kind: 'Buttons',
    description:
      'A button that opens a popover under it, at the end of its row: the screen gives the button (`button`, a function of whether the popover is open, drawing any one button, with its badge where it has one, and saying that open state on it) and what the popover holds (`children`); the popover is `WIDTHS.popover` wide, or, given `wide`, the width of two columns (`WIDTHS.popoverTwo`), or given `wide="choices"` that of choices with long names (`WIDTHS.popoverChoices`), neither wider than the page less its margins, drawn where the part stands (a press on what it holds is no press outside). A press on the button opens and closes it; a press outside or Escape closes it and the focus goes back to the button; a drop-down inside it answers its own Escape first, so the popover closes on the next one. Its `children` may be a function of its close, for a choice that ends it (the colour picker’s).',
    props:
      "button: (opened: boolean) => ReactElement · children: ReactNode | ((close: () => void) => ReactNode) · wide?: boolean | 'choices'",
    useWhen: [
      'A row’s button that opens a few controls under it: the filter bar’s “More” and the columns’ choice draw through it.',
    ],
    dontUseWhen: [
      'A button that opens a dialog or a sheet over the page: that is Dialog’s or Sheet’s.',
      'A column’s own menu of a sort, values or a formula: that is ColumnMenu’s, which reads the same width.',
    ],
    instead: 'Dialog',
    states: ButtonPopoverStates,
  },
  {
    group: 'Atoms',
    name: 'PhoneInput',
    kind: 'Fields',
    description:
      'The box a phone is typed in: the digits only, at most 11. A paste or an autofill is read at once, "+84" becoming 0 and every dash, space, dot or bracket dropped; "+84" typed by hand stays as typed until it is whole. A phone that is filled but not valid (from 0, 10 or 11 digits) is said under the box once it is left, or once the form was sent (`showError`); the screen refuses the save while a filled phone is not valid.',
    props:
      'label: string · value: string · onChange: (digits: string) => void · showError?: boolean · description?: string · required?: boolean · leftSection?: ReactNode · error?: string',
    useWhen: [
      'Any box that asks for a phone number: a person’s, a customer’s, a company’s contact.',
    ],
    dontUseWhen: ['A number that is not a phone (a code, a price): use a text or number field.'],
    instead: 'FieldLabel',
    states: PhoneInputStates,
  },
  {
    group: 'Atoms',
    name: 'PasswordBox',
    kind: 'Fields',
    description:
      'The app’s one password box: what is typed is hidden until its eye is pressed, and the eye is named in the person’s language, “Show password”. `door` makes it a step taller, as the other boxes of a door’s card are. Mantine’s `PasswordInput` is imported nowhere else, the theme aside.',
    props:
      'label: string · description?: string · /** The rules a new password must meet, said with the box to a reader of the screen and not drawn. */ · rules?: string · error?: string · leftSection?: ReactNode · door?: boolean · withAsterisk?: boolean · value?: string · defaultValue?: string · onChange?: ChangeEventHandler<HTMLInputElement> · placeholder?: string · autoComplete?: string · required?: boolean · disabled?: boolean · readOnly?: boolean',
    useWhen: [
      'Any box a secret is typed in: a sign-in’s password, a new one and its second typing.',
    ],
    dontUseWhen: ['A code or a name that is not secret: use a text field.'],
    instead: 'PhoneInput',
    states: PasswordBoxStates,
  },
  {
    group: 'Atoms',
    name: 'StatusSwitch',
    kind: 'Buttons',
    description:
      'A person’s working switch with the word “left” beside it when off (on is the normal state and is not said), named for the person it acts on. It never flips by itself: it shows the state it is given, and a press only asks the screen, which decides. The word never wraps.',
    props: 'name: string · on: boolean · onPress: () => void',
    useWhen: [
      'A person’s row says whether they work, and a press asks first before switching them off or back on.',
    ],
    dontUseWhen: [
      'A status that only reads: that is StatusBadge’s.',
      'A setting that flips at once and is saved with its page: that is a choice under Choices.',
    ],
    instead: 'StatusBadge',
    states: StatusSwitchStates,
  },
  {
    group: 'Atoms',
    name: 'ChoicePills',
    kind: 'Forms',
    description:
      'Choices as pills that wrap, each a press: the filled ones are on, in the company’s colour. It holds no state: the screen says which are on and what a press does. A pill of a department begins with a dot of its colour.',
    props:
      'mode: keyof typeof MODES · /** The id of what names the group. */ · labelledBy: string · describedBy?: string | undefined · pills: Pill[] · isOn: (value: string) => boolean · onPress: (value: string, pill: HTMLButtonElement) => void',
    useWhen: [
      'A few choices that are all shown at once: a filter’s choices in its drawer, a day’s near days.',
    ],
    dontUseWhen: [
      'A long list of choices: that is a box with a search.',
      'A day with its label and its near days: that is DayPills.',
    ],
    instead: 'DayPills',
    states: ChoicePillsStates,
  },
  {
    group: 'Atoms',
    name: 'SettingSwitch',
    kind: 'Forms',
    description:
      'A switch for a setting or a choice, with its word beside it: after the switch, or, given `start`, before it with the switch at the far end of the row, the whole width and a press high. It never keeps its own state: it shows what it is given and says the new state.',
    props: 'label: string · checked: boolean · onChange: (on: boolean) => void · start?: boolean',
    useWhen: [
      'A setting or a choice that is on or off and is saved with its page: the prices switch, a filter’s switch, a form’s “walk-in customer”.',
    ],
    dontUseWhen: [
      'A person’s working switch, which asks before it flips: that is StatusSwitch’s.',
      'Items ticked among several: that is TickList’s.',
    ],
    instead: 'StatusSwitch',
    states: SettingSwitchStates,
  },
  {
    group: 'Atoms',
    name: 'TickList',
    kind: 'Forms',
    description:
      'A column of ticks, each its label and its own box, one under another: a press says the item’s key and its new state, and the screen decides. A tick may carry a line under its label and may be held (it shows its state and does not change).',
    props:
      "items: TickLine[] · onChange: (key: string, ticked: boolean) => void · spacing?: 'close' | 'usual' | 'wide'",
    useWhen: [
      'Several items are ticked on or off with no name over them: the sign-in ways, the languages in use, the departments of the drivers.',
    ],
    dontUseWhen: [
      'Items under one name that a tick of the whole takes in: that is TickGroup’s.',
      'Rules that tick as they are met: that is CheckList’s.',
      'Items that exclude each other: that is a choice of one.',
    ],
    instead: 'TickGroup',
    states: TickListStates,
  },
  {
    group: 'Atoms',
    name: 'ActionButton',
    kind: 'Buttons',
    description:
      'The button a page offers an act with: its meaning (the main action, another, a quiet one, a danger, a quiet danger, or a plain one that moves no status) decides its look, at one size and the width of its words, or the width of its block when it is wide (and always on a phone in an `ActionRow`, which makes it as high as any full-width button); an address makes it a link (one outside the app, as a phone call’s `tel:`, is `href`), busy shows the loader and takes no second press. Given an `actColour` (the colour name of the status the act moves a record to, one of the thirteen), a main is a `StatusButton` filled in it and another is outlined in it, with the status\'s own `actIcon` before its words; a `plain` one ("Giao đơn này", an act that moves no status) is a `StatusButton` plain; a quiet one, a danger and a quiet danger (red words with no fill, an act that removes what is saved and sits in a row of quiet acts) never take a colour, and with none the button is drawn as it always was.',
    props:
      "meaning: 'main' | 'other' | 'quiet' | 'danger' | 'quietDanger' | 'plain' · children: string · onClick?: () => void · to?: string · href?: string · submit?: boolean · busy?: boolean · disabled?: boolean · icon?: ReactNode · label?: string · wide?: boolean · visibleFrom?: 'sm' | 'lg' · actColour?: FlowColour · actIcon?: FlowIcon · /** That its press opens a dialog (the page's own sheet), which a screen reader is told; for the looks that are not a status's. */ · opens?: 'dialog' · /** That what its press opens is open now, which a screen reader is told; for the looks that are not a status's. */ · expanded?: boolean · /** A main or another with no colour at a status button's size, for a row where the two stand together. */ · tall?: boolean",
    useWhen: [
      'A page offers an act: one main action a page, the others as other or quiet.',
      'A delete’s last step, on the page that confirms it, is a danger.',
      'A move to another page that is itself the act, an add or an open: give it an address and it is drawn as a link.',
    ],
    dontUseWhen: [
      'A move back to where the person came from: that is BackLink’s.',
      'A second main action on one page: ask which is the main.',
    ],
    instead: 'BackLink',
    states: ActionButtonStates,
  },
  {
    group: 'Atoms',
    name: 'ActionRow',
    kind: 'Buttons',
    description:
      "The buttons of a block in one row, in the order they are read, at the end of the block, with one gap between them. On a phone they stand one under another at the block's full width, the main one and a danger first, in the order they are given, then the others as given; each is as high as a full-width button. Mantine Group, at the values it decides.",
    props: 'children: ReactNode',
    useWhen: ['A block of a page ends in two or more buttons, or in one: give them to the row.'],
    dontUseWhen: [
      'A single button beside a page’s title: that is PageHeader’s actions; two or more go in a row there, an ActionRow handed to its actions.',
      'A button under a message: that is FormMessage’s act.',
    ],
    instead: 'PageHeader',
    states: ActionRowStates.map((plate) =>
      plate.name === 'On a phone' ? { ...plate, phone: true as const } : plate,
    ),
  },
  {
    group: 'Atoms',
    name: 'ActList',
    kind: 'Lists',
    description:
      "A record's acts one under another (each title a heading one level under the section's title, which on a phone is the section's own level: the history has no title over its rows there), newest first as it is given, each a plain row across the full width with a hairline between one and the next: the kind's icon, the act's words and what it was done to, the time at the row's end (under the words on a phone, muted), and under them the sentence of the fields a save changed. Rows given a `day` sit under a grey sentence-case heading a day, at every width. A row given `to` is, on a phone, one press of 44 px at least with a chevron at its end. It takes its words as props.",
    props: 'acts: ActLine[]',
    useWhen: ['A record’s history lists what was done, one act to a row.'],
    dontUseWhen: [
      'Rows that open a record: that is RowList’s.',
      'A table of records: that is DataTable’s.',
    ],
    instead: 'RowList',
    states: [
      { name: 'In a record’s card, on a phone', node: <ActListSample />, phone: true as const },
      { name: 'In a record’s card, on a PC', node: <ActListSample /> },
    ],
  },
  {
    group: 'Molecules',
    name: 'TickGroup',
    kind: 'Forms',
    description:
      'A tick for a whole group over its items: ticked when every item is, a dash when some are, empty when none; pressed, it ticks all, or clears all when all were ticked. The items sit indented in a tinted box under it, each its own tick.',
    props: 'label: string · items: TickItem[] · onChange: (key: string, ticked: boolean) => void',
    useWhen: [
      'Several items belong under one name and each is ticked on or off: the personal items of a person’s record.',
    ],
    dontUseWhen: [
      'One tick alone, or items with no name over them: that is a plain checkbox.',
      'Items that exclude each other: that is a choice of one.',
    ],
    states: TickGroupStates,
  },
  {
    group: 'Molecules',
    name: 'ColumnChoice',
    kind: 'Lists',
    description:
      'The button that lets a person choose which facts of a list’s records stand as columns of its table: “Columns” (an icon and the word), opening a popover (`ButtonPopover`, `WIDTHS.popover` wide), scrolling inside where it is long, with the ticks under their groups’ small headings. A press on a tick applies at once; “Back to default” stands at the foot only while the screen gives it a press (the choice differs from the default); the popover closes as `ButtonPopover` says. It knows no record: the screen gives its words, its groups and what a tick does.',
    props:
      'words: ColumnWords · groups: ColumnTicks[] · onTick: (key: string, ticked: boolean) => void · onReset?: () => void',
    useWhen: [
      'A list drawn as a table lets each person choose which facts of its records stand as columns: the staff list’s “Columns”, at the end of its filter line.',
    ],
    dontUseWhen: [
      'A filter or a sort of one column: that is ColumnMenu’s.',
      'A choice of which records the list holds: that is FilterBar’s.',
    ],
    instead: 'ColumnMenu',
    states: ColumnChoiceStates,
  },
  {
    group: 'Molecules',
    name: 'OpenableRow',
    kind: 'Lists',
    description:
      "A row of a list that opens in place: its name (in a department's colour where it has a `slot`), then a note (a count), a mark and a tick where it has them, and a pencil that shows it opens (a row with a tick, at every width, puts its name on a line of its own with the pencil at its end, and its mark in a light tag, note and tick with its words on a line under it); the whole row is the press that opens what the screen puts under it, and the tick keeps a press of its own (44 px on a phone). On a phone, open draws what it holds as a full-screen step instead (the row's name its title, `Done` fixed at its foot, above what scrolls, closing it), nothing saved by it; from 768 it stays under the row. The row says only whether it is open; the screen holds that.",
    props:
      "name: string · /** A department's colour slot (1 to 9): its name is drawn in the colour the department has on every other screen. */ · slot?: number · note?: string · mark?: string · tick?: Tick · open: boolean · onToggle: () => void · openLabel: string · children?: ReactNode",
    useWhen: [
      'A list of units a person edits where they stand, a department or a company’s own field: a press anywhere on the row opens its inputs under it.',
    ],
    dontUseWhen: [
      'A row that opens a page of its own: that is MenuRow’s.',
      'A table of records: that is DataTable’s.',
    ],
    instead: 'MenuRow',
    states: OpenableRowStates,
  },
  {
    group: 'Atoms',
    name: 'TableScroll',
    kind: 'Lists',
    description:
      'A frame for a table (its `least` width the table’s own, else `WIDTHS.table`): below its least width the table scrolls sideways inside it and its columns keep their room, never the page. Mantine table scroll container, at the width it decides.',
    props: 'children: ReactNode · least?: number',
    useWhen: ['A page draws a table of its own: wrap it, so it has the one least width.'],
    dontUseWhen: [
      'A kind’s list of customers or products: that is RecordList’s, which scrolls itself.',
    ],
    instead: 'RecordList',
    states: TableScrollStates,
  },
  {
    group: 'Molecules',
    name: 'DataTable',
    kind: 'Lists',
    description:
      'A table of rows under headings, in a scrolling frame: numbers at the right, a one-line column (a phone number, a status) kept on one line, an optional total line in bold, an optional band across the table above a row (a group’s head, in sentence case), every row lit under the pointer; a row’s `under` stands below it across every column, with no rule between; given `stickyFirst`, the first column stays in sight while the table scrolls sideways; a column may carry a control after its heading, its parts kept whole; given the way to read the widths kept and a way to keep them (`widths`, `onWidths`; the widths are read each time the table is drawn anew), each heading has a grip on its right edge that resizes the column, the page keeping them on this device only; `label` names the table for a reader; `least` replaces its least width. It takes its words as props.',
    props:
      'columns: Column[] · rows: Row[] · total?: ReactNode[] · widths?: () => Record<string, number> · onWidths?: (widths: Record<string, number>) => void · /** The first column stays in sight while the table scrolls sideways: its ground is opaque, so what scrolls under it is hidden, and the row’s lit ground is kept. */ · stickyFirst?: boolean · label?: string · least?: number',
    useWhen: [
      'A page draws a table of its own: an order’s lines with their total, or a list whose name opens its quick view or its page.',
    ],
    dontUseWhen: [
      'A kind’s list of customers or products: that is RecordList’s, through `KindRecords`.',
      'A few facts about one record: that is DetailField’s.',
    ],
    instead: 'RecordList',
    states: DataTableStates,
  },
  {
    group: 'Organisms',
    name: 'RecordLines',
    kind: 'Lists',
    description:
      "A record’s goods read whole: from 768 a table under its headings, the three numbers at the right and the total’s label in the quantity column beside its amount, in bold; on a phone the rows of `LineRows`, inside the page’s edges, each the name over its grey `each` line with the `sum` at its end, the total last in bold, a long name wrapping, never cut. A row on a phone or in `rows` with no `sum` and no act says its `each` at its end instead, in bold, with nothing grey under the name. A line’s picks given as a table stand in a row of their own under the line’s, across every column. A line may carry a `note` (a line in the warning tone: under the price from 768, under the grey line on a phone) and an `act` (a plain quiet button: the table’s last column from 768, with no heading, under the amount at the row’s end on a phone, 44 px), for the goods of a record being edited. With `rows` the phone’s ruled list is drawn at every width, for goods in a narrow place (a quick view’s panel, 480 px) where a table of five columns would not fit. Given `prices` false the price and amount columns and each row's sum are not drawn, and given `totalShown` false the total is not (a person who does not see prices, but the sum a delivery collects); both default to drawing all, as before. With `unitUnder`, for a card narrower than the table, the unit stands under the name in place of its column and the table takes the card’s width, so that nothing at its end is cut. A line with `to` draws its name as a quiet link. It takes its words as props.",
    props:
      "headings: Headings · lines: RecordLine[] · total: Total · rows?: boolean · prices?: boolean · totalShown?: boolean · unitUnder?: boolean · /** The phone's list stands under a tab's line, so its first row draws none of its own (`LineRows`). */ · underLine?: boolean · /** The table's names bold: an order's goods, read or being edited; the phone's list has them bold always. */ · strong?: boolean · /** The press that draws the next lines of a long record, under the rows and over the total. */ · more?: ReactNode",
    useWhen: [
      'An order or a request is read: its goods, line by line, with the total last.',
      'The lines of an order being edited: each with its removal and, where its price moved, the note.',
      'The goods in a narrow panel at any width (a quick view): `rows`, the ruled list in place of the table.',
    ],
    dontUseWhen: ['A list whose name opens its quick view or its page: that is DataTable’s.'],
    instead: 'DataTable',
    states: LinesStates,
  },
  {
    group: 'Molecules',
    name: 'PicksTable',
    kind: 'Lists',
    description:
      'A picked line’s figures to count by: a real table, the first field’s values across and the last field’s down, nothing where there is none, a total a row where there are two columns or more. Where its place is too narrow for its columns it reads as text, a colour a line with its total at the end. With `paper` it is drawn for the paper slip, in millimetres, black on white.',
    props:
      'table: Table · /** The language its figures and its total’s head are said in; left out, the reader’s. */ · language?: Language | undefined · /** Drawn for the paper slip, which is never measured. */ · paper?: boolean | undefined',
    useWhen: ['An order’s or a note’s picked line is read: the order, the note, the paper.'],
    dontUseWhen: ['The figures are typed: that is PickTable’s.'],
    instead: 'PickTable',
    states: PicksTableStates,
  },
  {
    group: 'Molecules',
    name: 'ColumnMenu',
    kind: 'Lists',
    description:
      'The small button after a column’s heading: a sort, one icon pressed to turn the order on to A to Z, Z to A, then none (an arrow up or down while set, a tooltip naming it), or a filter by values (a search and a ticked list) or by a formula such as >=01/01/2025. The button is grey at rest and takes the theme’s colour, its name saying so, while something is set; the ticks are a draft that Apply keeps.',
    props:
      'column: string · sort?: SortState · onSort?: (next: SortState) => void · values?: ColumnValues · onValues?: (chosen: string[]) => void · formula?: ColumnFormula · onFormula?: (typed: string) => void',
    useWhen: [
      'A table’s heading lets a manager order or narrow the rows by that column, as in a spreadsheet.',
    ],
    dontUseWhen: [
      'A filter of the whole list, above it: that is a select or the search box.',
      'A list of acts behind three dots: that is ActionMenu’s.',
    ],
    instead: 'ActionMenu',
    states: ColumnMenuStates,
  },
  {
    group: 'Molecules',
    name: 'LanguageRow',
    kind: 'Lists',
    description:
      "A row of a menu page for the language: its icon and label, then the current language's flag and name and a chevron at the end; a tap asks the screen to open the sheet of the languages (`onOpen`): the picker’s bottom sheet titled by the label, one radio row a language as its flag beside its name, the current one checked, where a choice applies at once and closes it and the scrim closes it unchanged. It is a `MenuRow`. Hidden from the `sm` break up, where the header's own button serves.",
    props: 'label: string · current: Language · name: string · onOpen: () => void',
    useWhen: [
      "A phone's More page lets the person change the language, where the header has no button.",
    ],
    dontUseWhen: [
      'The door pages’ switch of two or more languages in the corner: that is DoorPage’s.',
      'A row that opens an address: that is MenuRow’s.',
    ],
    instead: 'MenuRow',
    states: [{ name: 'Two languages', node: <LanguageRowSample />, phone: true, tall: true }],
  },
  {
    group: 'Molecules',
    name: 'CopyText',
    kind: 'Buttons',
    description:
      'A button that copies a value and says the copied word for a moment after; given a field, it is one framed card (corners of `RADII.lg`), a row: the label over the value, large in `TYPE.credential`’s style, and the button at the row’s end (a press of `PRESS` below the wide break, Mantine’s `sm` from it) with its own whole width, so its word is never cut; a long value (past `LONG_VALUE` characters) wraps whole under itself, never cut (a web address is drawn smaller and breaks only after a “/” or before a “?”, its field lying over it unseen), and on a phone takes the row’s whole width with the button standing under it, as wide as the row; `CopyCard` draws several rows in one card, the credentials after adding a person.',
    props: 'value: string · label: string · about: string · field?: string',
    useWhen: [
      'A page shows a link or a password once, to be sent on: give the button the value and the field’s label.',
      'A table row holds a link to copy: the button alone, its words naming what it copies.',
    ],
    dontUseWhen: [
      'A value that is only read: that is DetailField’s.',
      'A button that does anything but copy: that is ActionButton’s.',
    ],
    instead: 'ActionButton',
    states: CopyTextStates,
  },
  {
    group: 'Molecules',
    name: 'PhotoPreview',
    kind: 'Marks',
    description:
      'A picture as it will be kept: the large picture, and the small circle it becomes in a list, in one row at every width, each centred in its half and named for a reader of the screen, the small one level with the large picture’s middle; the person’s letters stand where there is no picture, the person icon where they are not named yet (`nameless`). The large picture’s name says it will be saved, so it is given only once a picture is chosen (`chosen`, set unless said otherwise).',
    props:
      'name: string · letters: string · photo?: string | null · slot?: number | null · nameless?: boolean · chosen?: boolean',
    useWhen: ['A person’s photo is chosen and the person sees what will be kept before saving it.'],
    dontUseWhen: [
      'A person beside their name: that is PersonAvatar’s.',
      'A picture that is the content of a page, as a delivery’s proof: that is an image.',
    ],
    instead: 'PersonAvatar',
    states: PhotoPreviewStates,
  },
  {
    group: 'Molecules',
    name: 'BrandBand',
    kind: 'Headings',
    description:
      'The company logo tile beside its name as the first heading, formatted where a formatted name is given, with a short description in a caption under the name, bold and centred on the brand palest shade, a brand-1 line beneath; where the name or the description is marked changed, that text is outlined with a dashed line.',
    props:
      'name: string · logo?: string · drawn?: string · formatted?: string · description?: string · changed?: ChangedTexts',
    useWhen: ["The company's logo and name lead a door or a card."],
    dontUseWhen: ["The logo alone: that is LogoTile's.", "A page's title: that is PageHeader's."],
    instead: 'LogoTile',
    states: [
      {
        name: 'Default',
        node: (
          <Stack w={474} maw="100%" gap={0}>
            <BrandBand name="Công ty TNHH Acme" logo={SAMPLE_LOGO} />
          </Stack>
        ),
      },
      {
        name: 'Formatted, with a description',
        node: (
          <Stack w={474} maw="100%" gap={0}>
            <FormattedBand />
          </Stack>
        ),
      },
    ],
  },
  {
    group: 'Molecules',
    name: 'DetailField',
    kind: 'Fields',
    description:
      "A label over its value (words, or a node such as a department's `UnitWords`); with no value, a dash. A mark may stand beside the value, a tag in a meaning, as a licence’s days left; `children` stand in place of the text where the value is a part of its own (a phone with its call button). A long value (an email) wraps inside the room it has, so the act beside it keeps its size. A value's own act (`act`) takes one of two forms. The change of the value it stands beside is a pencil (`pencil`) right after the value at every width, named by the act's words, drawn only for whoever may change it. The add of a value not there yet, and an act that is no edit, is a button with its words: on a phone the field and a quiet button in one row, the act at its end; from 768 the field, then a button under it. It takes its words as props.",
    props:
      "label: string · value?: ReactNode · mark?: Mark · /** The value is a choice from a list (a contract type), drawn as its tone, its `value` then its words. */ · badge?: boolean · /** The value's own act (a code's change, an email's): a pencil right beside the value, or a button beside it on a phone, under it from 768. */ · act?: FieldAct · children?: ReactNode",
    useWhen: ["A record's label and its value are read, not edited."],
    dontUseWhen: [
      'The value is edited: use a field.',
      "A section's title: that is SectionTitle's.",
      'Two of them in a row: put them in a FieldPair, which lays out the row.',
    ],
    instead: 'FieldLabel',
    states: [
      {
        name: 'With a value, and with none',
        node: <DetailFieldSample />,
      },
      { name: 'With a mark', node: <DetailFieldMarkSample /> },
      { name: 'On a phone', node: <DetailFieldSample />, phone: true as const },
      ...FieldActStates,
    ],
  },
  {
    group: 'Molecules',
    name: 'PhoneText',
    kind: 'Fields',
    description:
      'A phone as it is read, `0912-345-678`. On a phone (below `sm`, by the stylesheet) a call button stands beside it: 44 px, a phone icon, a `tel:` link named "Call 0912-345-678". No number draws a dash.',
    props: 'phone: string',
    useWhen: ['A phone is read: a person’s page, a customer, an order.'],
    dontUseWhen: ['The phone is typed: that is PhoneInput’s.'],
    instead: 'PhoneInput',
    states: PhoneTextStates,
  },
  {
    group: 'Molecules',
    name: 'NoteBlock',
    kind: 'Messages',
    description:
      "A note that stands where a page has nothing else to show: its words in a muted panel beside an icon, and, where there is a way on, one button under the words. Given a quiet act as well, it is one line at every width: the words, the way on's button and a close cross named by the quiet act's label.",
    props: 'icon: ReactNode · children: string · act?: NoteAct · quiet?: NoteQuiet',
    useWhen: [
      'A page is drawn only as a note, as the staff import below a PC’s width, and says where to go instead.',
    ],
    dontUseWhen: [
      'The result of an act or a problem in a form: that is FormMessage’s.',
      'A page that cannot load, or has nothing: that is PageState’s.',
    ],
    instead: 'FormMessage',
    states: [
      { name: 'With a way on', node: <NoteBlockSample /> },
      { name: 'On a phone', node: <NoteBlockSample />, phone: true as const },
      { name: 'With a quiet act', node: <NoteBlockQuietSample /> },
      {
        name: 'With a quiet act, on a phone',
        node: <NoteBlockQuietSample />,
        phone: true as const,
      },
    ],
  },
  {
    group: 'Molecules',
    name: 'ChoiceCard',
    kind: 'Fields',
    description:
      "One choice of a group of radio cards: a card of at least 56 px holding the radio's circle and the choice's words, which wrap at any letter. The chosen one is framed in the brand's colour, its words weightier, on the brand's tint. It stands inside a `Radio.Group`, which holds the value and the change. Given `disabled` the card is dimmed and cannot be picked. Given `small` its words are 14 px, for a short line that holds figures and must stay on one line on a phone (a box's free disk and companies).",
    props: 'value: string · on: boolean · children: string · disabled?: boolean · small?: boolean',
    useWhen: [
      'A question with a few long answers, each a sentence or an address, where one is picked.',
    ],
    dontUseWhen: [
      'Short options to tick or switch: that is Choices’ (a Radio, a Checkbox, a Switch).',
      'Three options at a glance: that is a segmented control.',
    ],
    instead: 'Choices',
    states: ChoiceCardStates,
  },
  {
    group: 'Atoms',
    name: 'BarPress',
    kind: 'Buttons',
    description:
      "A press of a page's bottom bar: 52 high at the least, growing with the text size, corners 12, words 16 at weight 700, breaking onto a further line where the bar is too narrow for them, its icon before them. The main one wears the company's colour, the plain one the office's grey, a success and a danger the status colours' solids (a success in the colour the company gave its act, where it gave one), an outline one the danger's ink in a red line, for a second act beside the filled one. A link where it has an address; one as wide as its words where it is `auto`, not the rest of the bar.",
    props:
      "tone: 'main' | 'plain' | 'success' | 'danger' | 'outline' · stepColour?: FlowColour | undefined · icon?: ReactNode · children: string · to?: string · onClick?: () => void · disabled?: boolean | undefined · auto?: boolean",
    useWhen: [
      'A page with no app bar holds its acts in its own bottom bar, as the driver’s delivery.',
    ],
    dontUseWhen: [
      'An act in the page or a window: that is ActionButton’s.',
      'The bar that holds the presses: that is BottomBar’s.',
    ],
    instead: 'ActionButton',
    states: BarPressStates,
  },
  {
    group: 'Atoms',
    name: 'OpenPress',
    kind: 'Buttons',
    description:
      'A press that opens what an act needs before it is made, as the driver’s "Không giao được" opens its reasons: a white row, 44 high at the least, growing with the text size, its icon, its words and a chevron at its end, edged and worded in a status colour, the chevron up while it is open.',
    props:
      'stepColour: FlowColour · icon: ReactNode · open: boolean · onToggle: () => void · children: string',
    useWhen: [
      'An act that asks for a choice first opens it under its own row, in a status colour.',
    ],
    dontUseWhen: [
      'Content that only folds away: that is Fold’s.',
      'An act that is made at once: that is ActionButton’s.',
    ],
    instead: 'Fold',
    states: OpenPressStates,
  },
  {
    group: 'Atoms',
    name: 'AmountBox',
    kind: 'Text',
    description:
      'One sum with its label in a white box with a thin line and corners of 12: the label at the start, the sum large at the end with its figures lined up. It takes its words as props.',
    props: 'label: string · amount: string',
    useWhen: ['The money a driver is to collect stands alone on a delivery.'],
    dontUseWhen: [
      'A table’s total: that is DataTable’s.',
      'A sum among a record’s lines: that is LineRows’ last row.',
    ],
    instead: 'LineRows',
    states: AmountBoxStates,
  },
  {
    group: 'Atoms',
    name: 'LineRows',
    kind: 'Lists',
    description:
      'A list of rows each ruled above: a name in bold over its grey line, a figure at its end (a quantity, an amount). A long name wraps; a total is a last row with a name and a figure. A row’s name may be its record’s quiet link. A picked line’s sizes and colours take the row’s whole width under it, a table or a text a line; a line in the warning tone, acts under the figure, and the press for more rows over a total stand where given. It takes its words as props.',
    props:
      "rows: LineRow[] · underLine?: boolean · /** The press that draws the next rows, under them and over the total. */ · more?: ReactNode · /** The sum under the rows, where `more` stands between them; else it is the last row. */ · total?: Pick<LineRow, 'name' | 'figure'> | undefined",
    useWhen: [
      'The goods of a delivery or the lines of a note are read, one row each, at every width.',
    ],
    dontUseWhen: [
      'A record’s goods with prices at a computer’s width: that is RecordLines’ table.',
      'A list of records: that is a RowList.',
    ],
    instead: 'RecordLines',
    states: LineRowsStates,
  },
  {
    group: 'Atoms',
    name: 'PickLines',
    kind: 'Text',
    description:
      'A picked line’s sizes and colours as text, a colour a line (“Đen: M 10, L 20”): what wraps hangs, so three colours read as three. With `totals` each line says its total at its end; `act` stands beside the last line. It takes its words as props.',
    props:
      'texts: readonly string[] · /** Each text’s own total, said at its end. */ · totals?: readonly string[] | undefined · /** What stands beside the last text (“Chọn”). */ · act?: ReactNode · /** The words take the size of where they stand (a table’s cell). */ · inherit?: boolean | undefined',
    useWhen: [
      'A line’s choice is said in a sentence’s place: a correction’s row, a give, a folded card.',
    ],
    dontUseWhen: ['A line’s figures are read and counted by: that is PicksTable’s.'],
    instead: 'PicksTable',
    states: PickLinesStates,
  },
  {
    group: 'Atoms',
    name: 'Swatch',
    kind: 'Marks',
    description:
      'A sample of a colour: a palette’s button, the colour picker’s trigger and choices, a step’s number in its tint, a picture’s mark drawn on the company’s colour. Its size is the place it stands in; what stands in it (a tick, a number, a letter) is centred.',
    props:
      "hue: string | undefined · place: 'palette' | 'trigger' | 'choice' | 'step' | 'tile' · ink?: string · label?: string · className?: string · children?: ReactNode",
    useWhen: ['A screen shows a colour as a sample: a swatch before its name, a tick on a choice.'],
    dontUseWhen: [
      'A status in words: that is StatusBadge’s.',
      'A box tinted for a record’s state: that is ToneBox’s.',
    ],
    instead: 'StatusBadge',
    states: SwatchStates,
  },
  {
    group: 'Atoms',
    name: 'ToneBox',
    kind: 'Marks',
    description:
      'A box that says where a record stands, in the tint of a status colour: its icon, its title in bold and a line under it; text and edge are that colour’s. A news that must be read is announced as an alert.',
    props:
      'stepColour: FlowColour · icon: ReactNode · title: string · line?: ReactNode · alert?: boolean · state?: string',
    useWhen: ['A page says in a box where a record stands, in the colour of its status.'],
    dontUseWhen: [
      'The result of an act or a problem in a form: that is FormMessage’s.',
      'A note where a page has nothing to show: that is NoteBlock’s.',
    ],
    instead: 'FormMessage',
    states: ToneBoxStates,
  },
  {
    group: 'Atoms',
    name: 'CustomerBox',
    kind: 'Marks',
    description:
      "A person's card on a sunken ground: their round letters, their name, under it each line in plain text, then their acts. Its words wrap, never cut; `whole`, a run of a line (a phone number), is never broken across two lines.",
    props:
      'letters: string · name: ReactNode · lines: string[] · whole?: string | undefined · acts: ReactNode',
    useWhen: ['A delivery shows its customer: their name, where and how to reach them.'],
    dontUseWhen: [
      'A person beside their name in a list: that is PersonAvatar’s.',
      'A record’s own fields: that is DetailField’s.',
    ],
    instead: 'PersonAvatar',
    states: CustomerBoxStates,
  },
  {
    group: 'Atoms',
    name: 'HeldPhotos',
    kind: 'Marks',
    description:
      'The photos a person holds before sending them: the one shown drawn whole at 16 to 9 with a round remove press at its corner, the others as 64-px squares, each pressed to be drawn whole and with a remove press of its own, and a grey caption under all. It takes its words as props.',
    props:
      'photos: HeldPhoto[] · shown: HeldPhoto · onShow: (id: string) => void · onRemove: (id: string) => void · alt: string · thumb: (place: number) => string · remove: string · caption: string',
    useWhen: ['A driver reads their photos again before the delivery is reported.'],
    dontUseWhen: [
      'A person’s photo to keep: that is PhotoPreview’s.',
      'A photo that was sent, read in a record: that is an image.',
    ],
    instead: 'PhotoPreview',
    states: HeldPhotosStates,
  },
  {
    group: 'Molecules',
    name: 'SectionTitle',
    kind: 'Headings',
    description:
      "A section's title: a grey icon tile beside a small, bold label in capitals; with no icon, the label alone.",
    props: 'icon?: ReactNode · label: string',
    useWhen: ['A section of a page or a card opens with its icon and a short label.'],
    dontUseWhen: [
      "The page's own title: that is PageHeader's.",
      "A label over one field: that is FieldLabel's.",
    ],
    instead: 'PageHeader',
    states: [
      { name: 'Default', node: <SectionTitleSample /> },
      { name: 'With no icon', node: <SectionTitleSample bare /> },
    ],
  },
  {
    group: 'Molecules',
    name: 'NumberingFields',
    kind: 'Forms',
    description:
      'The two boxes of a code’s numbering, the prefix and the digits, and under them the example line of the first code the numbering would make, drawn only while what is typed is a numbering the back end would take. The prefix is read in capitals. `example` is given the numbering and says the whole line, so each kind of code words its own; `error` is a refusal said under the prefix box.',
    props:
      'value: NumberingDraft · onChange: (next: NumberingDraft) => void · example: (numbering: Numbering) => string · error?: string · /** A save was not sent for what these boxes hold: the wrong one is brought into view, and again as a count of refused presses rises. */ · refused?: boolean | number',
    useWhen: [
      'A settings page asks how a kind of code is numbered: its prefix and its digits, with the first code as an example.',
    ],
    dontUseWhen: [
      'A single box for a code a person types: that is a plain field.',
      'The title and the explaining line of the section: that is SettingsSection’s.',
    ],
    instead: 'SettingsSection',
    states: NumberingFieldsStates,
  },
  {
    group: 'Molecules',
    name: 'FormMessage',
    kind: 'Messages',
    description:
      'A message to the person, by its kind: its colour and spoken role follow the kind, and a standing note from the page load is spoken as a note. Given `onClose`, a cross at its end closes it, and that is all the cross does.',
    props:
      "kind: 'error' | 'warning' | 'success' | 'info' | 'saved' · title?: string · standing?: boolean · act?: ReactNode · onClose?: () => void · /** Brought into view as it appears: what a press came to, which may stand far from the press. A count of refused presses brings it again as it rises. */ · reveal?: boolean | number · children: ReactNode",
    useWhen: [
      'A form or an act tells the person what happened: it failed, it needs care, it worked.',
      'The message of a save, once, in the column of the form it saved.',
      'A message the person may close and that comes back only with the next act, as the notice of what a setup made: give it `onClose`.',
    ],
    dontUseWhen: [
      'A page that cannot load, or has nothing: that is PageState’s.',
      'A mark on a record, as active or not: that is StatusBadge’s.',
    ],
    instead: 'PageState',
    states: FormMessageStates,
  },
  {
    group: 'Organisms',
    name: 'SaveMessage',
    kind: 'Messages',
    description:
      "What a record's save left, said once: the save done (a green note), failed or not allowed (an error), refused by the server (an error; this and the save done only where the record has words for them) or met a newer record (a warning with its act, which the page answers by drawing the newer one). It takes the outcome and each outcome's words as props, and draws nothing for none.",
    props:
      'outcome: RecordOutcome · words: { · saved?: string · failed: string · forbidden: string · refused?: string · conflict: string · reload: string · } · onReload: () => void',
    useWhen: ['A record’s page tells the person what its save did, in the column of its form.'],
    dontUseWhen: [
      'Any other message to the person: that is FormMessage’s.',
      'A page that cannot load, or has nothing: that is PageState’s.',
    ],
    instead: 'FormMessage',
    states: SaveMessageStates,
  },
  {
    group: 'Organisms',
    name: 'NewVersion',
    kind: 'Messages',
    description:
      'The bar of a page that is older than the app: the offer (the site serves a newer page, drawn in the page’s flow above its content and only while no form is open) or the refusal (a save turned away because the page is behind, fixed at the top edge above a dialog, what was typed still in its box). One button reloads.',
    props: "state: 'offer' | 'refused' · onReload: () => void",
    useWhen: ['The page is older than the back end or the site, and the person is to reload it.'],
    dontUseWhen: [
      'Any other message to the person: that is FormMessage’s.',
      'A save that met a newer record: that is SaveMessage’s.',
    ],
    instead: 'FormMessage',
    states: NewVersionStates,
  },
  {
    group: 'Organisms',
    name: 'DoorCard',
    kind: 'Cards',
    description:
      "A door's card: a bar in the brand's gradient across its top, the company's band with its formatted name and description where given, then what it holds.",
    props:
      'name: string · logo?: string · drawn?: string · formatted?: string · description?: string · changed?: ChangedTexts · children: ReactNode',
    useWhen: ['A page a person reaches before sign-in, the card holding its words and buttons.'],
    dontUseWhen: [
      "A block inside a signed-in page: that is SectionCard's.",
      "A card of a screen's own on a door: `SignInFrame` (`ui/src/pages/SignIn.tsx`) draws this one for the four doors.",
    ],
    instead: 'SectionCard',
    states: [
      {
        name: 'Sign-in',
        node: (
          <Stack w={474} maw="100%">
            <SignInState />
          </Stack>
        ),
      },
      ...(
        [
          ['Login link', 'link'],
          ['The camera', 'camera'],
          ['A picture', 'picture'],
          ['Paste the link', 'paste'],
          ['Signed in', 'signedIn'],
          ['A code refused', 'refused'],
          ['No camera', 'noCamera'],
        ] as const
      ).map(([name, state]) => ({
        name,
        node: (
          <Stack w={474} maw="100%">
            <ScanCard state={state} />
          </Stack>
        ),
      })),
      ...(['form', 'taken'] as const).map((state) => ({
        name: {
          form: 'A company’s sign-up',
          taken: 'A name taken',
        }[state],
        node: (
          <Stack w={474} maw="100%">
            <SignUpCard state={state} />
          </Stack>
        ),
      })),
    ],
  },
  {
    group: 'Organisms',
    name: 'DoorPage',
    kind: 'Layout',
    description:
      "A door's whole screen: the brand's gradient sweeping all of it, the language switch in its top right corner, and the card centred, with no menu, bar or header.",
    props:
      'languages?: readonly Choice[] · onLanguage?: (language: Language) => void · children: ReactNode',
    useWhen: ['A page a person reaches before sign-in, round its DoorCard.'],
    dontUseWhen: [
      'A signed-in page, with its menu and header: that is PageShell’s.',
      'The card alone: that is DoorCard’s.',
    ],
    instead: 'DoorCard',
    states: [
      {
        name: 'Company, two languages',
        node: <DoorPageSample languages={['vi', 'en']} />,
      },
      {
        name: 'Credo, no logo',
        node: <DoorPageSample credo languages={['vi', 'en']} />,
      },
      {
        name: 'One language, no switch',
        node: <DoorPageSample />,
      },
      { name: 'An address with no company', node: <UnknownAddressSample /> },
      { name: 'Waiting for approval', node: <UnknownAddressSample waiting /> },
    ],
  },
  {
    group: 'Organisms',
    name: 'SectionCard',
    kind: 'Cards',
    description:
      "A bordered block: a section title over what it holds. No edit mode. Given `asWritten`, the title is a record’s own name (data): the card draws it as written, in `TYPE.rowTitle`, never in capitals, and with no icon. Given `record`, the section is one of a record’s page: on a phone it is the register's open row, its title in `TYPE.rowTitle` (sentence case, still a level-3 heading) over what it holds with a thin line under it edge to edge (`unlined` draws none and leaves no space under it, where what it holds ends in a line of its own; `figure` stands at the title’s end, a sum of pieces), no fold, no small capitals, tile or padding box; from 768 it is the card. Given `plain`, it is drawn plain at every width, its title in small grey capitals over what it holds (given `asWritten` too, in `TYPE.rowTitle` and with the form’s own gap: a section among a form’s boxes), for a section that already sits inside a frame of its own (a fold), so the frames are not nested. Given `fold`, on a phone the section is a record's register row (`record` too): its title row is a press of 44 px that opens and closes what it holds, the rows one ruled list with no gap, each title in sentence case (`TYPE.rowTitle`); `bare` draws it with no title and no fold, open, where the tab already names it; a tablet and a PC are unchanged. Its fold is what `RecordSections` sets once: open while the record is edited (unless `RecordSections` folds the edit, then it is closed until pressed, and a section whose box is refused, `failed`, opens and stays as chosen), open where a save changed it (`fold` names it by its id; `true` names none), and `line` is its grey line, the `nothing` words of `RecordSections` in italic where it is empty; outside `RecordSections` nothing is edited or kept. Given `call` (the words and the `tel:` address of the number the line says), the folded row draws a call glyph after its number (`Fold`); the line is drawn only while the row is folded.",
    props:
      'icon?: ReactNode · title: string · asWritten?: boolean · children: ReactNode · record?: boolean · plain?: boolean · bare?: boolean · fold?: string | true · line?: string · lineTwo?: boolean · call?: Call · failed?: boolean · unlined?: boolean · figure?: string | undefined',
    useWhen: ['A signed-in page groups its fields or details in a block with a title.'],
    dontUseWhen: [
      "A page before sign-in: that is DoorCard's.",
      'Content with no section title: that is Panel’s.',
    ],
    instead: 'Panel',
    states: [
      {
        name: 'Default',
        node: <SectionCardSample />,
      },
      {
        name: 'A record’s, on a phone',
        node: <SectionCardSample record />,
        phone: true as const,
      },
      {
        name: 'A record’s, a figure at its title’s end, on a phone',
        node: <SectionCardSample record figure="134" />,
        phone: true as const,
      },
      {
        name: 'Plain, inside a frame',
        node: <SectionCardSample plain />,
      },
      {
        name: 'Titled by a record’s own name',
        node: <SectionCardSample asWritten />,
      },
      {
        name: 'A record’s, folded, closed, on a phone',
        node: <SectionCardSample record fold />,
        phone: true as const,
      },
      {
        name: 'A record’s, folded, named by its tab (no title, no fold), on a phone',
        node: <SectionCardSample record fold bare />,
        phone: true as const,
      },
      ...RegisterStates,
    ],
  },
  {
    group: 'Organisms',
    name: 'DangerZone',
    kind: 'Cards',
    description:
      "The card of a record's dangerous acts: a card in the danger tone's light tint with a danger border, its title in capitals beside a warning triangle, and each act a bold title, over a caption line where it has one, with a framed icon button at the right, named by the title; the rows are parted by a dashed line. The buttons are not red: red is a delete's last step. Given `collapsible`, on a phone the card goes: the zone is the page's last row, its title in red words with a chevron at the end (one press of 44 px, folded when the page opens), and opened each act is a whole-row press in red words (icon and title, the reason line in grey under them) as the list's ⋯ sheet draws a red act, or in the colour a row is given (its icon and title; the zone's title, triangle and fold stay red); a tablet and a PC are unchanged.",
    props: 'rows: DangerRow[] · collapsible?: boolean',
    useWhen: ['A record’s page gathers the acts that lock it out or remove it, in one place.'],
    dontUseWhen: [
      'An act that is not dangerous: that is a header’s ActionButton.',
      'A block of details: that is SectionCard’s.',
    ],
    instead: 'SectionCard',
    states: [
      { name: 'Two rows', node: <DangerZoneSample /> },
      { name: 'One row', node: <DangerZoneSample one /> },
      {
        name: 'Collapsible, closed, on a phone',
        node: <DangerZoneSample collapsible />,
        phone: true as const,
      },
      {
        name: 'A row in a colour, on a phone',
        node: <DangerZoneSample collapsible coloured />,
        phone: true as const,
      },
    ],
  },
  {
    group: 'Organisms',
    name: 'RowList',
    kind: 'Lists',
    description:
      'A list of openable rows with no frame, a hairline above the first and between them, and under them the act that adds one, a hairline over it, both left out where the list is fixed; with no rows, the words that say so in their place.',
    props: 'rows: ReactNode[] · addLabel?: string · onAdd?: () => void · empty: string',
    useWhen: [
      'A page lists units the person adds to and edits in place, with OpenableRows as its rows.',
    ],
    dontUseWhen: [
      'A list of records with columns: that is DataTable’s.',
      'A list whose rows open pages: that is a menu page’s rows.',
    ],
    instead: 'DataTable',
    states: RowListStates,
  },
  {
    group: 'Organisms',
    name: 'Panel',
    kind: 'Cards',
    description:
      'A framed block: what it holds, at the edge, padding and gap the design system decides.',
    props: 'children: ReactNode',
    useWhen: ['A page frames a few lines or fields.'],
    dontUseWhen: [
      'A block with a section title and its icon: that is SectionCard’s.',
      'A page before sign-in: that is DoorCard’s.',
    ],
    instead: 'SectionCard',
    states: PanelStates,
  },
  {
    group: 'Organisms',
    name: 'Dialog',
    kind: 'Overlays',
    description:
      "The dialog an act on one record opens over its page: a title (on a phone’s full screen at the page title’s size; `whole`, a code inside it, is never broken across two lines) and the subject under it, what it holds, an optional problem and a foot of acts (the main one drawn in the colour it is given, never in a danger's; on a phone’s full screen it stays fixed at the bottom under a hairline while the form scrolls), or none when it is given none and its content holds its own buttons, the main last and a danger set at the start; a confirm adds a tile at the start of the title row and the lines of what will happen under it. It is centred from 768 and fills the screen on a phone, its buttons at full width with the main on top; given `wide` it is from 768 as wide as `SIZES.dialogWide` for two columns; given `sheet` it is instead, on a phone, a bottom sheet as tall as what it holds (never over nine tenths of the screen), the page dimmed behind it, with the grab handle, the title row and the close every bottom sheet has; given `mainFirst` it opens with its main act focused in place of its first box (for a dialog whose boxes come filled in).",
    props:
      "opened: boolean · onClose: () => void · title: string · whole?: string · subject?: string · acts?: DialogActs · problem?: string · confirm?: DialogConfirm · sheet?: boolean · wide?: boolean · hold?: boolean · mainFirst?: boolean · /** Opens with no box focused (a box's list or the keyboard would open over what the window shows); a press on a box does as usual. */ · quiet?: boolean · children?: ReactNode",
    useWhen: [
      'An act on one record asks for words or a check over the page it came from: a password, a code, switching a person off.',
      'A made value is handed back once, with its copy button.',
    ],
    dontUseWhen: [
      'A message that needs no answer: that is FormMessage’s.',
      'What changes a company for good: that is the confirm page’s, a page of its own.',
      'A list of choices behind a header button: that is ActionMenu’s.',
    ],
    instead: 'FormMessage',
    states: DialogStates,
  },
  {
    group: 'Atoms',
    name: 'ListRow',
    kind: 'Lists',
    description:
      'One record of a phone’s list: 66 px on a white ground, its picture (`lead`; with `leadFirst` what stands there is part of what the row says, as a stop’s number: on the name’s first line and heard before the name), its name (grey where `dim` says the record is locked) and under it one muted line (or, where that is empty, the `placeholder` it is given: a `Placeholder`), a tag after the line (never shrunk or cut: the line’s words give way to it), the words wrapping, never cut, and a hairline across the full width between rows (none above a group’s first row). It is one press that opens the record, named by the name alone, the line its description. The acts it is given wait behind it: a drag to the left, more across than down, slides the row over them (a vertical drag still scrolls the page) and a press on the open row closes it; the acts follow the row in the tab order and the row slides open while one holds the keyboard’s focus (not a tap’s, nor a focus returned after a dialog closed), so a keyboard and a reader reach them. At its end sits an action icon (three dots, a 48 px press 4 px from the edge, beside the row’s press, never inside it) named for a reader of the screen by the name, that calls `onMenu` (the list draws the sheet it opens; none given draws no icon). It holds no state: the screen says whether the swipe is open (`swiped`) and hears each change.',
    props:
      "lead?: ReactNode · /** `lead` is part of what the row says, not its picture: it stands on the name's first line and is heard before the name. */ · leadFirst?: boolean | undefined · name: string · line?: ReactNode · placeholder?: ReactNode · tag?: ReactNode · dim?: boolean · first?: boolean · acts?: RowAct[] · onMenu?: () => void · swiped: boolean · onSwiped: (open: boolean) => void · onOpen: () => void",
    useWhen: [
      'A phone’s list of people or records, each opening its page and having one or two other acts.',
    ],
    dontUseWhen: [
      'A list on a tablet or a PC: that is RecordList’s rows and table.',
      'A row that only goes on to another page, with an icon and an arrow: that is MenuRow’s.',
    ],
    instead: 'RecordList',
    states: ListRowStates,
  },
  {
    group: 'Atoms',
    name: 'RemovableChips',
    kind: 'Marks',
    description:
      "A row of chips each with a remove button, reached by the keyboard and named by `removeLabel`: a press on one asks the screen to take that chip's narrowing away. It draws what it is given and removes nothing itself.",
    props: 'chips: RemovableChip[] · onRemove: (key: string) => void',
    useWhen: ['A list shows what narrows it that a filter’s own box cannot say, one chip each.'],
    dontUseWhen: [
      'A choice a person makes: that is a choice under Choices.',
      'A phone’s filter that opens a drawer: that is FilterDrawer’s.',
    ],
    instead: 'FilterDrawer',
    states: RemovableChipsStates,
  },
  {
    group: 'Atoms',
    name: 'PullMark',
    kind: 'Marks',
    description:
      'The spinner a pull from the top draws, above the list it refreshes: as tall as the pull (`offset`, in px) while a finger pulls, fading in as it goes, and a steady 40 px while the copy checks (`checking`), so the list below moves down for it and back after. It draws nothing at rest, and is named for a reader of the screen by `label` while it is there.',
    props: 'offset: number · checking: boolean · label: string',
    useWhen: ['A phone’s list refreshes by a pull from its top, with `usePull`.'],
    dontUseWhen: [
      'A page that is loading for the first time: that is PageState’s loading.',
      'A button that is busy: that is ActionButton’s `busy`.',
    ],
    instead: 'PageState',
    states: PullMarkStates,
  },
  {
    group: 'Atoms',
    name: 'BottomSheet',
    kind: 'Marks',
    description:
      'The frame of every bottom sheet on a phone, drawn where it stands, never in a portal: the scrim, a panel as tall as what it holds (never over nine tenths of the screen) pinned to the screen’s foot, the grab handle (a pull of its strip down closes the sheet), and the title with its close; what the sheet holds follows as `children`, a drawer body of its own. A `hold`ing sheet is shut only by its own act: not by the scrim, Escape, the handle or a close. `closeLabel` names the close for a reader of the screen where it is not the app’s own word.',
    props:
      'opened: boolean · onClose: () => void · title: ReactNode · closeLabel?: string · hold?: boolean · /** Where the sheet stands and how tall, past its own: over an open keyboard, or one height while its rows change. */ · contentStyle?: CSSProperties | undefined · children: ReactNode',
    useWhen: [
      'A phone’s menu, picker, filters or dialog that rises from the bottom of the screen.',
    ],
    dontUseWhen: [
      'A drawer from the right edge: it has no handle.',
      'A centred dialog: it has no handle.',
    ],
    instead: 'Sheet',
    states: BottomSheetStates,
  },
  {
    group: 'Atoms',
    name: 'Placeholder',
    kind: 'Text',
    description:
      'The words that stand where a value is missing: italic and muted, so a screen never reads as broken. Drawn as a line of its own (small text) where a section has nothing to show, or `inline` inside a line of a row, taking the line’s own size.',
    props: 'children: ReactNode · inline?: boolean',
    useWhen: [
      'A section of a record’s page, or a row’s line, has no value to show: say so in these words.',
    ],
    dontUseWhen: [
      'A list with no records at all: that is PageState’s empty.',
      'A field that is empty and editable: that is the field’s own hint.',
    ],
    instead: 'PageState',
    states: PlaceholderStates,
  },
  {
    group: 'Atoms',
    name: 'SearchBox',
    kind: 'Fields',
    description:
      "A search box: a text field with a magnifier at its start, named for a reader of the screen by `label` and hinting at what it searches by `hint`. It keeps what is typed as the screen holds it (`typed`, `onType` at every change) and says a search only once a syllable is whole (`onSearch`): a Vietnamese letter is composed from several keystrokes, and a search rewritten mid-way would break it. Given `clear` (its words), a small x at the end empties the box while it holds words. On a phone the box draws its own look: its words and hint at the medium text size on the sunken grey with no edge at rest, drawn 40 high in a press of 44, its hint, magnifier and x (light, at the `inline` size) in the muted grey; focused, the brand's ring runs round the grey.",
    props:
      'label: string · hint: string · typed: string · onType: (text: string) => void · onSearch: (text: string) => void · clear?: string',
    useWhen: [
      'A list’s search: on a phone in SearchRow, under the title row (in the staff list’s, beside FilterDrawer’s button), and on a tablet or a PC always shown above the list.',
    ],
    dontUseWhen: [
      'A field that picks one of a few values: that is Mantine’s Select (or a MultiSelect for several), never the browser’s own NativeSelect.',
      'A field that is filled in a form: that is a TextInput with its own label.',
    ],
    instead: 'SearchRow',
    states: SearchBoxStates,
  },
  {
    group: 'Atoms',
    name: 'SearchRow',
    kind: 'Fields',
    description:
      'A phone list’s search row, under its title row: the list’s search box (`children`) taking the row’s width and, given `end`, what stands at its end (the filter button), both `PRESS` tall. The row sticks at the screen’s top, under a list’s title row, while the list scrolls, on the page’s own ground, and keeps the room round it that every phone list shares: the space of a phone list’s own, `SPACING.xs` from the title row and a step more to the first row. It draws no box of its own: the screen gives it the one `SearchBox` it draws.',
    props: 'children?: ReactNode · end?: ReactNode',
    useWhen: [
      'A phone list with records: its search box in a row under the title row, always shown, on the customers, the products, the orders and the staff.',
    ],
    dontUseWhen: [
      'A tablet’s or a PC’s list: the search stands in FilterBar.',
      'A list with no record at all: the title row and the empty state alone.',
    ],
    instead: 'FilterBar',
    states: SearchRowStates,
  },
  {
    group: 'Molecules',
    name: 'FilterBar',
    kind: 'Navigation',
    description:
      'A list’s filters on one line that never runs past the page’s margin: the search taking the free width (never narrower than its least, `SIZES.searchLeast`; where even that leaves no room, the last control wraps under the row), the filters that sit in the row at the screen’s width, then, only where filters are left over, a “More” button (a sliders icon, the word and a badge counting the left-over filters that are set) opening a popover where they stand stacked, each under its name; given `columns` (the button that chooses the table’s columns), that button after “More”, drawn from a PC’s width alone, where the list is a table; given `clear` (a list passes it only while a search or a filter narrows), an icon button “Clear filters” (a filter-off icon, 44 px below a PC) ends the row, outside “More”; given `link` (what the page’s address is), an icon button “Copy link” (a link icon, framed as “Clear filters”, drawn from 768) after “More” and the columns’ button, which copies the address and says “Copied” for two seconds. A filter may take a `look`: `switch`, a switch with its own sentence beside it and no name above it, its row a press tall below a PC; or `range`, a range of days that names itself, standing in the popover’s right column. Where “More” holds a range its popover is two columns, as wide as the page allows less its margins and scrolling inside where it is taller than the window: the filters left of it, the ranges right. Without a `look` and a `link` the bar is drawn as it was. The stylesheet decides by width which sit in the row; a change in the popover applies at once; a press outside or Escape closes it and the focus goes back to “More”; a drop-down inside it draws its list inside the popover, so a press on an option is no press outside, and an Escape on an open list closes the list first.',
    props:
      'search: ReactNode · filters: BarFilter[] · columns?: ReactNode · clear?: () => void · link?: () => string',
    useWhen: ['A tablet’s or a PC’s list has a search and several filters to set above its rows.'],
    dontUseWhen: [
      'A phone’s list: the filters are FilterDrawer’s.',
      'A filter on one column of a table: that is ColumnMenu’s.',
    ],
    instead: 'FilterDrawer',
    states: FilterBarStates,
  },
  {
    group: 'Molecules',
    name: 'DaysFilter',
    kind: 'Fields',
    description:
      'A filter of a range of days, for the filter bar’s popover: its name, the range box the screen draws (pressed, never typed, its calendar drawn inside the popover) and under it the presets as choice pills, three a row, the one the range is lit. A press on a pill calls its own `onPress`; the screen makes a lit preset’s press clear the range.',
    props: 'label: string · box: ReactNode · presets: Preset[]',
    useWhen: [
      'A filter of the filter bar’s popover that narrows a list by a range of days: an order’s day, its delivery day.',
    ],
    dontUseWhen: [
      'A phone’s list: a range is a section of FilterDrawer’s (its presets as chips, the box under them).',
      'A day to type or a range of a form’s field: that is a date box’s.',
    ],
    instead: 'FilterDrawer',
    states: DaysFilterStates,
  },
  {
    group: 'Molecules',
    name: 'Pager',
    kind: 'Navigation',
    description:
      'A list’s pager, drawn under it only while the list holds more rows than the smallest page (20), or, from a tablet’s width, while a search or a filter narrows it (the range alone, "1–8 / 8", then). From a tablet’s width: the range shown over the total at its start, the page numbers and the page size (20, 50 or 100) at its end. On a phone: no numbers, one full-width quiet button with the count left, each press showing 20 more rows.',
    props:
      'total: number · page: number · pageSize: PageSize · shown: number · onPage: (page: number) => void · onSize: (size: PageSize) => void · onMore: () => void · /** Whether a search or a filter narrows the list: from a tablet’s width the range is drawn even for one page. */ · narrowed?: boolean',
    useWhen: ['A list can hold more rows than one screen: draw the pager under it.'],
    dontUseWhen: [
      'A list of 20 rows or fewer: it draws nothing, so leave it out.',
      'Tabs that are pages of a screen: that is PageTabs’s.',
    ],
    instead: 'PageTabs',
    states: PagerStates,
  },
  {
    group: 'Molecules',
    name: 'TitleRow',
    kind: 'Navigation',
    description:
      'A phone page’s one title row, at least 44 px tall: the way back at its start where the page has a parent (a chevron and the parent’s name, the full words its name for a reader, on every page, whatever the title’s length; beside a title it takes at most the whole row, with none the room the acts leave, and a long name breaks inside its place), the title where it has one (a level-2 heading at the size of its page’s `level`: a list’s or a tab page’s, the default, at the list title’s size, a form’s or a record’s at the page title’s, with a way back before it or not; it takes a second line where it is long, never cut), and the page’s icon acts at its end (drawn after the way back and before the title, so a reader of the screen meets them in the order the eye does), the last of them its main act in the brand’s colour. A list’s title is `TYPE.listTitle`, and the acts reach 8 px into the page’s side, so the last stands 8 px from the screen’s edge; given `flush` (a filled press with its word at the end), they stop at the page’s own edge.',
    props:
      "title?: string · /** Drawn in the heading in place of the title's words. */ · heading?: ReactNode · level?: 'list' | 'page' · whole?: string · back?: TitleBack · acts?: ReactNode · flush?: boolean",
    useWhen: ['A phone page needs its title and its icon acts on one line.'],
    dontUseWhen: [
      'A page on a tablet or a PC: that is PageHeader’s.',
      'A list’s title: that is ListTitleRow’s, with SearchRow under it.',
    ],
    instead: 'ListTitleRow',
    states: TitleRowStates,
  },
  {
    group: 'Atoms',
    name: 'QuickActs',
    kind: 'Buttons',
    description:
      "A record’s acts in one row: equal columns (up to four), each an icon over its words, 64 px tall, a press or a link to an address outside the app (a phone call’s `tel:`). The words are whole, wrapping to a second line and never cut. The row is named for a reader of the screen by `label`. An act that has `short` draws it under its icon, and is still named by its whole `label`. An act that is `only: 'pc'` is left out of the row: it is the head's (`RecordActs`). An act given a `colour` draws its icon in it.",
    props: 'label: string · acts: QuickAct[]',
    useWhen: ['A record’s page on a phone has three or four acts besides its main one.'],
    dontUseWhen: [
      'The page’s main act: that is the title row’s brand icon, IconAction’s.',
      'A page on a tablet or a PC, where the acts are the header’s ActionButtons.',
    ],
    instead: 'IconAction',
    states: QuickActsStates,
  },
  {
    group: 'Molecules',
    name: 'MoveRow',
    kind: 'Buttons',
    description:
      "The moves a record allows from where it stands: one button for each status the company’s map allows, each named for its act (the status’s own act, or “Chuyển sang” and its name), a press moving at once and asking nothing, drawn in the colour the company gave it where it gave one (the main filled, another outlined). The label names the group for a screen reader and is not drawn. Busy while a move is made, it takes no second press; `disabled` takes every press but one that saves nothing of the record, which stays open, while the page cannot move yet, and `hint` says why under the buttons; what the move left (a refusal, a newer record) is `says`, drawn under the buttons. The row is one wrapped line of the moves. Given `arranged` (the order page’s) it stands in a fixed order, the filled button first, then the page’s plain press, the other moves and presses, joined to the acts row it stands in (a phone draws these presses at its foot instead); only this row draws `acts` (the page's own presses: the confirm, the give; the one marked `main` is the filled button) and `main` (a move that is the page’s one filled button, pressed as any other; the row then keeps the rest). With no move to offer it draws nothing, so a company that sets none has no row. On a phone a button whose words are wider than the screen breaks them onto further lines and grows with them, so it never leaves the edge.",
    props:
      'label: string · moves: readonly Move[] · busy: boolean · disabled?: boolean · hint?: string · main?: Move · acts?: readonly RowAct[] · /** The order page\'s row from a tablet\'s width: the main step, the plain press ("Giao đơn này"), then the outlined ones (`orderedPresses`), joined to the acts row it stands in. */ · arranged?: boolean · /** The row has no box of its own: its presses join the acts row it stands in, as wide as their words, and what it says goes under that row (`data-act`). */ · inline?: boolean · onMove: (key: string) => void · says?: ReactNode',
    useWhen: [
      'A record’s page offers the statuses its company allows it to move to inside its stage.',
    ],
    dontUseWhen: [
      'A step that asks a question first (a cancel, a send): that is the page’s Panel.',
      'One act on its own: that is ActionButton’s.',
    ],
    instead: 'ActionButton',
    states: MoveRowStates,
  },
  {
    group: 'Molecules',
    name: 'RecordActs',
    kind: 'Buttons',
    description:
      "A record's acts in the head from 768, one row: each act of the list (the ones that are not `only` a phone's) as a framed button with its icon and words, a `tight` one as `TightAct` is; then the edit, the main act, or \"stop\" in a quiet button, as tall as the read head's edit, while editing.",
    props: 'acts: QuickAct[] · edit?: EditAct',
    useWhen: ['A record’s page lists its acts in its head, from 768, beside the title.'],
    dontUseWhen: [
      'A phone’s acts: that is QuickActs’, drawn from the same list.',
      'One act on its own: that is ActionButton’s.',
    ],
    instead: 'ActionButton',
    states: RecordActsStates,
  },
  {
    group: 'Organisms',
    name: 'ListTitleRow',
    kind: 'Navigation',
    description:
      'A phone list\'s title row: the title and, where the page has one, its main act at the end (with no `add` the title stands alone), a filled press with a "+" and its short word where the act gives one (`short`), else a "+" alone, either named for a reader of the screen by the act\'s whole words; given `back`, the way back stands before the title. It stays at the screen’s top while the list scrolls, 8 px of its ground over it, and writes its height for the search row to stay under it.',
    props: 'title: string · add?: ListAdd · back?: TitleBack',
    useWhen: [
      'A phone list: the title and its add, with SearchRow under it where the list has records.',
    ],
    dontUseWhen: [
      'A list’s search: that is SearchRow’s, under the title row.',
      'A record’s page: that is TitleRow with its way back.',
    ],
    instead: 'SearchRow',
    states: ListTitleRowStates,
  },
  {
    group: 'Molecules',
    name: 'AddAct',
    kind: 'Navigation',
    description:
      "A list's add on a phone: the page's main act as a \"+\" in the brand's colour (an address to go to, or a press), or, given `short`, as a filled press with the \"+\" and that word, named for a reader of the screen by the act's whole words either way. `ListTitleRow` draws it at the end of its row; a page that draws its own head (a PC's title, a way back) draws it through this part.",
    props: 'label: string · short?: string · to?: string · onClick?: () => void',
    useWhen: ["A page that draws its own head and needs the list's add beside it."],
    dontUseWhen: [
      "A phone list's title row with its add: that is ListTitleRow's, which draws this.",
      "An act with room for its words: that is ActionButton's.",
    ],
    instead: 'ListTitleRow',
    states: AddActStates,
  },
  {
    group: 'Organisms',
    name: 'FilterDrawer',
    kind: 'Overlays',
    description:
      'A phone list’s filters as one button and the drawer it opens from the bottom: the button (a three-line filter icon at `ICON_SIZES.field` and its words in `TYPE.filterButton`, `PRESS` tall, on a phone drawn as the search box beside it (the sunken grey, no edge, 40 high in its press), in the brand’s tint (from 768 its line too) with the number of filters set in a small brand-coloured count beside its words while any is set), and, given `lead` (the list’s search box), the row’s start: the box takes the row’s width and the button sits at its end (`| box button |`), both `PRESS` tall. The drawer has a grab handle, its title with a close, then one section a filter, each its name (`TYPE.fieldLabelPhone`, at `WEIGHTS.emphasis`) over its choices as chips that wrap (`PRESS` tall, one chosen at a time, the chosen one filled with the company’s colour, its words in the ink that colour takes; a department’s chip begins with a dot of its colour, the department words’ and the avatars’), and a foot that stays while the sections scroll: “Clear filters” (puts every filter that has a `reset` back to it) and the main act “Show N”, N the live count `countOf` gives the draft (where the draft keeps nobody it reads `none` and is disabled, since it would lead to an empty list). The choices are a draft until the main act applies them (`onApply`, with the key chosen of each filter) and closes the drawer; the close, a press outside, Escape and a pull down on the handle close it and drop the draft. A section whose group is of `kind` `select` draws a searchable select in place of its chips (a long list such as the customers, “All” first), and one of `kind` `range` draws its chips, each a range of days, and under them the range box, its draft the two days joined by `..`; a group of no kind draws as before. It holds the draft and nothing else: the screen says what is chosen and what applying does.',
    props:
      "/** A `select` section's box, the screen's own, a part the components never import; left out, Mantine's. */ · selectBox?: SelectBox · words: FilterWords · groups: FilterGroup[] · /** How many filters are set now (a view that is only a default does not count). */ · set: number · /** What stands before the button in its row and takes the room left: the list’s search box. */ · lead?: ReactNode · /** How many records the filters of a draft keep. */ · countOf: (draft: Record<string, string>) => number · onApply: (draft: Record<string, string>) => void",
    useWhen: [
      'A phone’s list can be narrowed by filters: all of them in one drawer, the status last.',
    ],
    dontUseWhen: [
      'A tablet’s or a PC’s list: that is FilterBar’s.',
      'One value to pick for one setting, applied at once: that is PickerSheet.',
    ],
    instead: 'FilterBar',
    states: FilterDrawerStates,
  },
  {
    group: 'Organisms',
    name: 'PickerSheet',
    kind: 'Overlays',
    description:
      'The pick of one value for one filter, as a bottom sheet as tall as its rows (never over nine tenths of the screen, the rows scrolling past that) drawn where it stands, never in a portal: a grab handle, the filter’s name as its title with a close, and one row of 52 px a choice, each a radio with its words and, at its end in muted text, how many records it keeps. A choice may carry a mark before its words, which a reader of the screen skips. The chosen row is on the brand’s tint. A press on a row applies the choice and closes the sheet; the scrim, the close, Escape and a pull down on the handle close it unchanged. It holds no state: the screen says which is chosen and what a pick does.',
    props:
      'opened: boolean · onClose: () => void · title: string · choices: PickerChoice[] · chosen: string · onPick: (value: string) => void',
    useWhen: [
      'One value to pick on its own, by its words: a setting’s choices (the language), pressed from a row.',
    ],
    dontUseWhen: [
      'A record’s quick view: that is Sheet’s.',
      'Several settings to set together, with a button to apply: a form page.',
    ],
    instead: 'Sheet',
    states: PickerSheetStates,
  },
  {
    group: 'Organisms',
    name: 'MenuSheet',
    kind: 'Overlays',
    description:
      'A menu on a phone, as a bottom sheet as tall as its rows (never over nine tenths of the screen) drawn where it stands, never in a portal: a grab handle, the menu’s name as its title with a close, and one row of 52 px an act, each a link to an address in the app or a button. A press on a row does it and closes the sheet; the scrim, the close, Escape and a pull down on the handle close it unchanged. It holds no state: the screen says whether it is open.',
    props:
      'opened: boolean · onClose: () => void · title: string · acts: MenuSheetAct[] · /** A row of the screen’s own drawn above the acts (the phone’s text size). */ · above?: ReactNode',
    useWhen: [
      'The header’s user menu on a phone: the person’s own pages and sign out, and above them the text-size row.',
    ],
    dontUseWhen: [
      'One value to pick for a filter: that is PickerSheet.',
      'A menu on a screen from 768: that is a popover menu.',
    ],
    instead: 'PickerSheet',
    states: MenuSheetStates,
  },
  {
    group: 'Molecules',
    name: 'GroupedList',
    kind: 'Lists',
    description:
      'A phone’s list as plain rows under small grey capitals, one header a group (a group with no title has none), no divider above a group’s first row, running to the screen’s edges (the page’s 16 px given back). One row is swiped open at a time: a press anywhere else closes it. One hairline stands under the last row of each group. Each row whose sheet holds two acts or more (its own `menu`, else its swipe’s acts) has the action icon at its end (one act alone is the swipe’s to give), opening them as a bottom sheet titled by the row’s name: its own `menu`, else its swipe’s acts.',
    props: 'groups: RowGroup[]',
    useWhen: ['A phone’s list of records that fall into groups (a department, a day).'],
    dontUseWhen: [
      'A list on a tablet or a PC: that is RecordList’s.',
      'Records in no groups, with no swipe: a list of MenuRows in a panel.',
    ],
    instead: 'RecordList',
    states: GroupedListStates,
  },
  {
    group: 'Organisms',
    name: 'RecordList',
    kind: 'Lists',
    description:
      "The records of a list at every width: from 1200 a table (the name, the columns it is given, the status and the quick acts as icons), from 768 one row a record, below 768 plain rows (`GroupedList`), one a record, under the headers of `groups` where it is given them (none: one group with no header). A row of the tablet keeps the first quick act, the others joining the top of the menu. A phone's row says the record's lead, its title, its first line and its tag (else its status), a mark and never a control (a switch there would sit inside the row's button: a record that has a switch gives its own `row`); a record with a press opens on it, its quick acts and its call on a left swipe, and one with none opens on a press its acts (the quick acts, then the menu, the dangers last in their tone) in a bottom sheet. A record's own `row` says its phone row where it says other than that. Each record gives its parts and the list places them, in the same order at every width. In the table a column may carry a control after its heading (a column menu), the name's being `nameControl`, a table whose columns are `firm` is at least as wide as their start widths and scrolls in its frame, a list given `stickyName` keeps the name in sight while the table scrolls sideways, and a list given `onWidths` lets each column be resized, the page keeping the `widths` on this device only, by each column’s `id` where it has one, so a language switch keeps them.",
    props:
      "words: RecordWords · columns: Column[] · nameControl?: ReactNode · /** The table's name column starts at this width (px); none: `PERSON_WIDTH`, room for a person's name beside an avatar. */ · nameWidth?: number · groups?: RecordGroup[] · widths?: () => Record<string, number> · onWidths?: (widths: Record<string, number>) => void · /** The table’s name column stays in sight while the table scrolls sideways, as a list of many columns asks. */ · stickyName?: boolean · items: RecordItem[]",
    useWhen: [
      'A list of people or records acts from its rows: a switch, quick acts, a menu, and a name that opens a quick view, links to the record’s page, or both: a link whose plain press opens the quick view.',
    ],
    dontUseWhen: ['A table of figures with a total: that is DataTable’s.'],
    instead: 'DataTable',
    states: RecordListStates,
  },
  {
    group: 'Organisms',
    name: 'Sheet',
    kind: 'Overlays',
    description:
      'A record’s quick view over its list: a drawer from the right edge of the screen from 768, the full height of the screen, 480 px wide or 30 % of the screen’s width, the larger, whatever it holds, and never wider than the screen, and a bottom sheet on a phone, drawn where it stands, never in a portal. Its head is a lead (the avatar), the title (`whole`, a code inside it, is never broken across two lines), tags and the line under them; a row of acts (two to a row on a phone, none given draws no row), the sections (fields two to a row, one on a phone, only those that hold a value, or a body in place of fields (plain words in the text style, any other body as it is given); a section with nothing is not drawn) and, where it is given one, a foot that stays in view, an act at the start that opens a confirm, in the danger tone where it is a danger and never filled, the main at the end. As it opens it remembers what held the focus, and gives it back when a press outside, the cross or Escape closes it (not when an act or the foot leads away).',
    props:
      'opened: boolean · onClose: () => void · lead?: ReactNode · title: string · whole?: string · tags?: ReactNode · line?: ReactNode · acts: SheetAct[] · sections: SheetSection[] · foot?: SheetFoot',
    useWhen: [
      'A record opens from its list to be read and acted on at a glance, with no page of its own to load.',
    ],
    dontUseWhen: [
      'An act on one record that asks for words or a check: that is Dialog’s.',
      'The record’s whole page with its tabs: that is the record page’s.',
    ],
    instead: 'Dialog',
    states: SheetStates,
  },
  {
    group: 'Organisms',
    name: 'PageTabs',
    kind: 'Navigation',
    description:
      'The tabs of one page: a line of tab names over the open tab’s panel. Only the open panel is drawn, so what a panel reads, it reads when its tab opens; names that do not fit one row wrap onto the next, each whole. On a phone the panel starts 8 px under the names, so a ruled list of rows sits close to them. A tab may carry a count, drawn as a small pill after its name (the open tab’s on the brand’s colour), with less room beside the name and in the pill on a phone, so three counted names stand in one row; without one a tab is its name alone. It holds nothing: the screen says which tab is open.',
    props:
      "tabs: readonly PageTab[] · value: string · onChange: (value: string) => void · /** On a phone, one row of equal columns, each its count large over its name, whatever the names' length; from 768 as without it. */ · tally?: boolean",
    useWhen: ['A record’s page holds more than its profile: sign-in, permissions, history.'],
    dontUseWhen: [
      'Two sides of one card: that is SideSwitch’s.',
      'A way to other pages: that is the frame’s menu, under Menus.',
    ],
    instead: 'SideSwitch',
    states: PageTabsStates,
  },
  {
    group: 'Organisms',
    name: 'CameraView',
    kind: 'Overlays',
    description:
      'The app’s own camera over the whole screen, for a photo that must be taken now and never picked from the phone’s roll: the live picture whole (never cropped) on a dark ground, “Đóng” at the top, one line of what the camera is doing (opening, live, refused or none) and, at the foot, one round shutter of 72 px. Where the camera is refused or there is none, the shutter goes and one press leads on to the phone’s own camera app. On the shot the frame freezes and the foot holds “Chụp lại” and “Dùng ảnh này”, which waits until the picture as it will be sent stands whole in its place; “Chụp lại” opens the live camera again. It stops the stream on the shot, on Close and when it is left. `contained` keeps it inside the box it stands in, as here.',
    props:
      'camera: Camera | undefined · onShot: (frame: HTMLVideoElement) => void · onClose: () => void · onFile: () => void · taken?: Taken | undefined · contained?: boolean · cancelled?: boolean | undefined',
    useWhen: ['A photo is to be taken live on a phone, with no way to an old picture.'],
    dontUseWhen: [
      'A picture is chosen from a file, as a person’s photo or the logo: that is under Photos and codes.',
      'The scan of a code at sign-in: that is the scan page’s own window.',
    ],
    instead: 'Photos and codes',
    states: CameraViewStates,
  },
  {
    group: 'Organisms',
    name: 'PageFoot',
    kind: 'Overlays',
    description:
      "The foot of a page that has no bar of its own under it: the message over the acts, the one main act and the quiet one beside it; on a phone it is a record page's next act. From a tablet's width it is the page's last block, one row at the end with the quiet act first and the main one last, each as wide as its words; on a phone the two share one row in equal halves, the quiet one at the left and the main one at the right, and where a name does not fit its half on one line they stand one a line at full width, the main one on top (a name wider than the line breaks and its press grows); one act alone takes the width, its name broken where it is long; it is pinned to the foot of the screen, over the keyboard when one is open, and the page is padded by its height so no box is covered, and the frame is told it is drawn so that the app's bar is left out under it for as long as it is; the box being typed in is scrolled clear of it, where the focus moves into a box, the keyboard opens or its height changes, and never while the page is only read. The second tap of a double tap, where a press of the foot was and within half a second of it, takes nothing, since the press under the thumb may be another by then; `unheld` takes it, for a press meant again and again (the sort page’s “Hoàn tác”).",
    props:
      "message?: ReactNode · main: ReactNode · quiet?: ReactNode · /** Pinned at every width, from a tablet's over the page's column and clear of the side menu. */ · pinned?: boolean · /** On a phone pinned over the company's bar, which stays. */ · overBar?: boolean · /** Its presses are meant again and again at one place (\"Hoàn tác\"): a second tap is not held off. */ · unheld?: boolean · /** Names the presses as one group, for a reader of the screen. */ · label?: string",
    useWhen: ['A full-screen form with its own foot: the quick naming, the first setup.'],
    dontUseWhen: [
      'A form edited in place whose changes are counted: that is SaveBar’s.',
      'A page under the phone’s menu bar whose act can stand in the page: that is ActionButton’s. A press that must stay in reach over that bar is the foot’s `overBar`.',
    ],
    instead: 'SaveBar',
    states: PageFootStates,
  },
  {
    group: 'Organisms',
    name: 'RecordFacts',
    kind: 'Cards',
    description:
      'A record’s facts in one framed card from 768: two columns, four from 1200, a dashed line between the subjects. A cell is a label over its value (a badge for a choice from a list) with its pencil, or what else is drawn as it is; `wide` takes two columns, `full` the whole row. A cell left out leaves no hole, and a group with no cell and no foot no line.',
    props: 'groups: readonly FactGroup[]',
    useWhen: [
      'A record’s page is read from 768: a customer, a product, a person, an order, a note.',
    ],
    dontUseWhen: ['A phone’s record page: its facts are the rows and folds of its tabs.'],
    instead: 'DetailField',
    states: RecordFactsStates,
  },
  {
    group: 'Organisms',
    name: 'TurnUpright',
    kind: 'States',
    description:
      'A phone held sideways is asked to be turned upright: a phone that turns itself and one line over the whole screen, gone the moment it is turned. What is under it stays, so nothing typed or taken is lost; the camera stands over it.',
    useWhen: ['The app’s one frame draws it over every page; no screen draws it.'],
    dontUseWhen: ['A page with nothing to read: that is PageState’s.'],
    instead: 'PageState',
    states: TurnUprightStates,
  },
  {
    group: 'Organisms',
    name: 'BottomBar',
    kind: 'Overlays',
    description:
      "The fixed bar at the foot of a page that has a main action (a \"Tạo phiếu giao\" window, the driver's note): white, a line above it, over the page's content. Its children are laid out in one row, the first (a back press, 52 px square) at its own size and the last, the main press, filling the rest. While it is drawn the phone's bottom bar is left out; a block as tall as the bar is drawn in the page's flow, so nothing hides behind it. Given `column` (the width of the page's content column), at a PC (1200 and up) its presses are held to that width, centred under the content; a phone and a tablet are as without it.",
    props:
      "children: ReactNode · column?: number · /** What must stay in view over the presses, a strip of the bar's own; none draws the presses alone. */ · note?: ReactNode",
    useWhen: ['A page’s foot holds its way back beside its main act.'],
    dontUseWhen: ['A foot with its acts alone: that is PageFoot’s.'],
    instead: 'PageFoot',
    states: BottomBarStates,
  },
  {
    group: 'Organisms',
    name: 'RecordTop',
    kind: 'Overlays',
    description:
      'The top row of a record\'s page on a phone, which has no app bar and no bottom bar: the way back, a chevron and the list\'s name, and at the end "⋯", or "Hủy" while the record is edited. It stays on top however far the page is scrolled, edge to edge, a line under it, its layer over the foot\'s so that the "⋯" sheet opens over the foot. The way back is the browser\'s back where the list is the page before, so that its scroll is as it was; else the list\'s own address, with the range or the search the page kept. None is drawn while an edit that would be lost is open.',
    props:
      '/** None while an edit that would be lost with the page is open. */ · back?: TopBack | undefined · /** "⋯", or "Hủy" while the record is edited. */ · acts?: ReactNode · editing?: boolean · /** The path the browser\'s back would show (`pathBefore`): where it is the list\'s, "‹" takes that back. */ · before?: () => string | undefined',
    useWhen: ['A record’s page on a phone; `PageShell` draws it from the page’s `card`.'],
    dontUseWhen: [
      'A list or a tab page: those keep the app bar and the bottom bar.',
      'The next act of the record: that is PageFoot’s, at the foot.',
    ],
    instead: 'PageFoot',
    states: RecordTopStates,
  },
  {
    group: 'Organisms',
    name: 'SaveBar',
    kind: 'Overlays',
    description:
      "The bar a form shows while it holds unsaved changes: how many (the count alone: the boxes show which; given `count` false, only that there are some, for a page whose fields are cards that each hold many changes), why it cannot be saved yet if so, Undo (quiet) and the one Save, one word at every width. It is pinned to the foot of the screen, above a phone's menu bar, and the page is padded by its height, so it covers no box.",
    props:
      'fields: readonly string[] · problem: string | null · count?: boolean · busy: boolean · onUndo: () => void',
    useWhen: [
      'A form is edited in place and its changes are saved together: a settings group, a person’s profile.',
    ],
    dontUseWhen: [
      'A form that is only sent once, with no changes to count: that is its own main ActionButton.',
      'A message after the save: that is FormMessage’s.',
    ],
    instead: 'ActionButton',
    states: SaveBarStates,
  },
  {
    group: 'Organisms',
    name: 'PageHeader',
    kind: 'Headings',
    description:
      "A page's heading, with what acts on the page beside it; given `level` `'list'` (a tab page's), a phone draws the title at the list title's size. A record's status is a chip beside the title, and a subtitle the line under it, dimmed and close to it; a record's picture (`lead`) stands before the title. The title, its chip and its line are one block and the acts another, which wraps under the whole block where the width runs out, so a wrap never splits the title from its line. On a phone the acts are one row below the block, and a record's picture stays at the left of its words. Given `card` (a record's), a phone draws the lead block (under a title row with the way back named by `card.parent`, where `back` is given; a record's own page has RecordTop instead): the picture, the title, the chip of a status other than active, and the line of words, the code in the code face and the unit's words below (a locked record's chip stands on a line of its own under the code and the unit) (a record named by its number has no code, and its line is its words alone); the other forms are as before. Given `tag`, a word beside the title (the console's Root, on a page the root may set) is drawn after it where the title is drawn in the page (a PC's), and not in a phone's title row. Given `phoneBack` and no `back`, a phone draws the same title row with that way back before the title (More's, for a page a row of the More page opened).",
    props:
      "title: string · /** Drawn in the page's own heading in place of the title's words. */ · heading?: ReactNode · actions?: ReactNode · status?: Status · statusWord?: string | undefined · statusColour?: FlowColour | undefined · subtitle?: ReactNode · lead?: ReactNode · back?: WayBack · phoneAct?: ReactNode · titleless?: boolean · card?: RecordCard · level?: 'list' | 'page' · phoneBack?: TitleBack · tag?: string | undefined",
    useWhen: ['A page opens with its title, and the actions that act on the whole page beside it.'],
    dontUseWhen: [
      "A section inside the page: that is SectionTitle's.",
      "The title of a card before sign-in: that is DoorHeading's.",
    ],
    instead: 'SectionTitle',
    states: [
      {
        name: 'With actions',
        node: <PageHeaderSample state="With actions" />,
      },
      {
        name: 'Title only',
        node: <PageHeaderSample state="Title only" />,
      },
      {
        name: 'With status and subtitle',
        node: <PageHeaderSample state="With status and subtitle" />,
      },
      { name: 'With a tag', node: <PageHeaderSample state="With a tag" /> },
      { name: 'A person', node: <PageHeaderSample state="A person" /> },
      {
        name: 'On a phone',
        node: <PageHeaderSample state="On a phone" />,
        phone: true as const,
      },
      ...CardStates,
    ],
  },
  {
    group: 'Organisms',
    name: 'PageState',
    kind: 'States',
    description:
      "What a whole page shows in the place of its body when its data is not a list or a record: loading, failed with a retry, forbidden, nothing, empty with an add, or not found. Nothing and empty are drawn centred: the title over its grey line, then the add; given a `mark` (a list with nobody yet: the list’s icon) the empty state begins with it in a round pale mark. On a phone the centred block has room above and below and at the sides, its title in `TYPE.stateTitle` in the text's ink under the mark, its words under the title in `TYPE.caption` and its acts under them. A failed load is an error message with a default-look retry under it, the rest a title over words, spoken as a status; the loader is named and with a least height.",
    props:
      "state: 'loading' | 'failed' | 'forbidden' | 'nothing' | 'empty' | 'notFound' · title?: string · onRetry?: () => void · add?: ReactNode · mark?: ReactNode · children?: string",
    useWhen: [
      'A page’s data is loading, failed, forbidden, empty or missing, and the page says so in the place of its body.',
    ],
    dontUseWhen: [
      'A message under a form’s buttons: that is FormMessage’s.',
      'A page with its data: draw the page.',
    ],
    instead: 'FormMessage',
    states: PageStateStates,
  },
];
