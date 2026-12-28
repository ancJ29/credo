import { avatarLetters } from '@credo/shared';
import { Box, Stack } from '@mantine/core';
import { IconBuilding, IconKey, IconLockOpen, IconQrcode } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { PersonAvatar } from '../components/atoms/PersonAvatar';
import type { QuickAct } from '../components/atoms/QuickActs';
import { Tag } from '../components/atoms/Tag';
import { DetailField } from '../components/molecules/DetailField';
import { type Move, MoveRow } from '../components/molecules/MoveRow';
import { RecordActs } from '../components/molecules/RecordActs';
import { PageHeader } from '../components/organisms/PageHeader';
import { RecordSections, SectionCard } from '../components/organisms/SectionCard';
import { FormMessage } from '../components/molecules/FormMessage';
import { NewVersion } from '../components/organisms/NewVersion';
import { SaveMessage } from '../components/organisms/SaveMessage';
import { NOTHING, SAMPLES, useLanguage, SAMPLE_SLOT } from './samples';
import { ICON_SIZES } from './tokens';

type State = { name: string; node: ReactNode; phone?: true; tablet?: true; pc?: true };

/** The sign-in acts of a person's head, the first two `tight`. */
function useActs(): QuickAct[] {
  const { t } = useTranslation();
  return [
    {
      key: 'qr',
      label: t('person.openQr'),
      icon: <IconQrcode size={ICON_SIZES.button} />,
      onClick: NOTHING,
      tight: true,
    },
    {
      key: 'password',
      label: t('person.openPassword'),
      icon: <IconKey size={ICON_SIZES.button} />,
      onClick: NOTHING,
      tight: true,
    },
  ];
}

/** The head's acts as a person's page draws them from 768: the acts, the edit, the "⋯" menu. */
function RecordActsSample({ state }: { state: 'A person’s acts' | 'Editing' | 'A locked person' }) {
  const { t } = useTranslation();
  const acts = useActs();
  const edit = (editing: boolean) => ({
    editing,
    edit: t('person.edit'),
    stop: t('person.stopEdit'),
    onEdit: NOTHING,
    onStop: NOTHING,
  });
  // A tablet's menu holds the invitation beside the email's change; a lone act is a button of its own, never a menu of one.
  const menu = {
    label: t('person.moreActs'),
    acts: [
      { label: t('invite.act'), onClick: NOTHING },
      { label: t('person.emailChange'), onClick: NOTHING },
    ],
  };
  return (
    <Box w={640} maw="100%">
      {state === 'A person’s acts' ? (
        <RecordActs acts={acts} edit={edit(false)} menu={menu} />
      ) : state === 'Editing' ? (
        <RecordActs acts={acts} edit={edit(true)} menu={menu} keepPlace />
      ) : (
        <RecordActs
          acts={[
            {
              key: 'unlock',
              label: t('person.switchOn'),
              icon: <IconLockOpen size={ICON_SIZES.button} />,
              onClick: NOTHING,
            },
          ]}
        />
      )}
    </Box>
  );
}

export const RecordActsStates: State[] = [
  { name: 'A person’s acts', node: <RecordActsSample state="A person’s acts" /> },
  { name: 'Editing', node: <RecordActsSample state="Editing" /> },
  { name: 'A locked person', node: <RecordActsSample state="A locked person" /> },
];

/** The moves a company's own map allows from where a record stands, each button named for its act: the company's own where it named one, else “Chuyển sang” and the status's name. */
const SAMPLE_MOVES: Record<'one' | 'three' | 'none named', Move[]> = {
  'none named': [
    { key: 'on-the-way', word: 'Chuyển sang Đang giao' },
    { key: 'confirmed', word: 'Chuyển sang Chờ giao' },
  ],
  one: [{ key: 'on-the-way', word: 'Bắt đầu giao' }],
  three: [
    { key: 'on-the-way', word: 'Bắt đầu giao' },
    { key: 'at-the-door', word: 'Chuyển sang Đã đến nơi' },
    { key: 'confirmed', word: 'Chuyển sang Chờ giao' },
  ],
};

/** The moves row in one of its states: none (it draws nothing), one, three, busy, or a move refused. */
function MoveRowSample({
  state,
}: {
  state:
    | 'none'
    | 'one'
    | 'three'
    | 'unnamed'
    | 'busy'
    | 'held'
    | 'refused'
    | 'coloured'
    | 'draft'
    | 'confirmed'
    | 'long';
}) {
  const { t } = useTranslation();
  const moves =
    state === 'none' || state === 'draft'
      ? []
      : state === 'confirmed'
        ? SAMPLE_MOVES.one
        : state === 'coloured'
          ? COLOURED_MOVES.moves
          : state === 'long'
            ? LONG_MOVES
            : SAMPLE_MOVES[state === 'one' ? 'one' : state === 'unnamed' ? 'none named' : 'three'];
  return (
    <Box w={480} maw="100%">
      <MoveRow
        label={t('orders.statusMoves')}
        moves={moves}
        main={state === 'coloured' ? COLOURED_MOVES.main : undefined}
        acts={
          state === 'draft'
            ? [{ key: 'give', word: 'Tạo phiếu giao', main: true, onPress: NOTHING }]
            : undefined
        }
        arranged={['draft', 'confirmed', 'coloured', 'long'].includes(state)}
        take={
          state === 'draft' || state === 'confirmed'
            ? { word: 'Hủy đơn hàng', onPress: NOTHING }
            : undefined
        }
        busy={state === 'busy'}
        disabled={state === 'held' || state === 'draft'}
        hint={state === 'held' || state === 'draft' ? t('orders.saveFirst') : undefined}
        onMove={NOTHING}
        says={
          state === 'refused' ? (
            <FormMessage kind="error">{t('orders.statusMoveRefused')}</FormMessage>
          ) : undefined
        }
      />
    </Box>
  );
}

/** A filled main and two others in the colours a company picked, and one with none picked. */
const COLOURED_MOVES: { main: Move; moves: Move[] } = {
  main: { key: 'confirmed', word: 'Chốt đơn', colour: 'hue-2' },
  moves: [
    { key: 'on-the-way', word: 'Bắt đầu giao', colour: 'success' },
    { key: 'at-the-door', word: 'Đã đến nơi', colour: 'danger' },
    { key: 'back', word: 'Chuyển sang Chờ giao' },
  ],
};

/** Two acts whose words do not fit a phone's line together. */
const LONG_MOVES: Move[] = [
  { key: 'on-the-way', word: 'Chuyển sang Đang giao cho khách' },
  { key: 'confirmed', word: 'Chuyển sang Chờ kho soạn hàng' },
];

export const MoveRowStates: State[] = [
  { name: 'No move', node: <MoveRowSample state="none" /> },
  { name: 'One move', node: <MoveRowSample state="one" /> },
  { name: 'Three moves', node: <MoveRowSample state="three" /> },
  { name: 'No act named', node: <MoveRowSample state="unnamed" /> },
  { name: 'Busy', node: <MoveRowSample state="busy" /> },
  { name: 'Held', node: <MoveRowSample state="held" /> },
  { name: 'Refused', node: <MoveRowSample state="refused" /> },
  { name: 'In colours', node: <MoveRowSample state="coloured" /> },
  { name: 'A draft order, held while unsaved', node: <MoveRowSample state="draft" /> },
  { name: 'A confirmed order, a move and the cancel', node: <MoveRowSample state="confirmed" /> },
  { name: 'Two long acts, one a line on a phone', node: <MoveRowSample state="long" /> },
];

/** What a save left, one outcome a state, in the words of the person's page. */
function SaveMessageSample({
  outcome,
}: {
  outcome: 'saved' | 'failed' | 'forbidden' | 'refused' | 'conflict';
}) {
  const { t } = useTranslation();
  return (
    <Box w={480} maw="100%">
      <SaveMessage
        outcome={outcome}
        words={{
          saved: t('person.saved'),
          failed: t('person.saveFailed'),
          forbidden: t('person.saveForbidden'),
          refused: t('lists.products.saveRefused'),
          conflict: t('person.conflict'),
          reload: t('person.conflictReload'),
        }}
        onReload={NOTHING}
      />
    </Box>
  );
}

export const SaveMessageStates: State[] = [
  { name: 'Saved', node: <SaveMessageSample outcome="saved" /> },
  { name: 'Failed', node: <SaveMessageSample outcome="failed" /> },
  { name: 'Not allowed', node: <SaveMessageSample outcome="forbidden" /> },
  { name: 'Refused', node: <SaveMessageSample outcome="refused" /> },
  { name: 'Changed by someone else', node: <SaveMessageSample outcome="conflict" /> },
];

/** The bar of an old page: the offer in the flow, the refusal fixed at the top edge of the box it sits in (a transform makes the box the fixed bar's own screen). */
function NewVersionSample({ state }: { state: 'offer' | 'refused' }) {
  return (
    <Box
      w={480}
      maw="100%"
      mih={state === 'refused' ? 140 : undefined}
      style={{ transform: 'translateZ(0)' }}
    >
      <NewVersion state={state} onReload={NOTHING} />
    </Box>
  );
}

export const NewVersionStates: State[] = [
  { name: 'The offer', node: <NewVersionSample state="offer" /> },
  { name: 'The refusal', node: <NewVersionSample state="refused" /> },
];

/** A record's sections inside `RecordSections`: one folded with its line, one empty (the `nothing` words), one a save changed, open; edited, they stay folded and the one whose box is refused opens. */
function RegisterSample({ editing }: { editing?: boolean }) {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  const section = (fold: string, title: string, line: string, failed?: boolean) => (
    <SectionCard
      fold={fold}
      failed={failed}
      icon={<IconBuilding size={ICON_SIZES.field} />}
      title={title}
      line={line}
    >
      <DetailField label={t('staff.colName')} value={words.shop} />
    </SectionCard>
  );
  return (
    <Box w={394} maw="100%" px="md">
      <RecordSections
        editing={editing === true}
        foldEditing={editing}
        keptOpen={editing ? [] : ['note']}
        nothing={t('person.nothingYet')}
      >
        {section('contacts', t('person.contacts'), words.phone, editing)}
        {section('personal', t('fields.personalCard'), '')}
        {section('note', t('person.note'), words.shop)}
      </RecordSections>
    </Box>
  );
}

export const RegisterStates: State[] = [
  { name: 'A record’s sections, set once', node: <RegisterSample />, phone: true },
  {
    name: 'Editing on a phone, folded',
    node: <RegisterSample editing />,
    phone: true,
  },
];

/** A value's own act, on a PC and on a phone: the add of a value not there yet, in its words, or the change of the one held, a pencil. */
function FieldActSample({ pencil }: { pencil?: boolean }) {
  const { t } = useTranslation();
  return (
    <Stack gap="xs" w={394} maw="100%">
      <DetailField
        label={t('person.emailTitle')}
        value={pencil ? 'lan@example.com' : undefined}
        act={{
          words: t(pencil ? 'person.emailChange' : 'person.emailAdd'),
          onPress: NOTHING,
          pencil,
        }}
      />
    </Stack>
  );
}

export const FieldActStates: State[] = [
  { name: 'With its own act', node: <FieldActSample /> },
  { name: 'With its own act, on a phone', node: <FieldActSample />, phone: true },
  { name: 'With a pencil', node: <FieldActSample pencil /> },
  { name: 'With a pencil, on a phone', node: <FieldActSample pencil />, phone: true },
];

/** A person's head on a phone: the title row (the way back, the pencil or "Cancel") over the card. */
function CardSample({ editing }: { editing?: boolean }) {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return (
    <Box w={394} maw="100%" px="md">
      <PageHeader
        title={words.person}
        back={{ href: '/staff', children: t('staff.back') }}
        status="active"
        lead={
          <PersonAvatar
            name={words.person}
            letters={avatarLetters(words.person)}
            slot={SAMPLE_SLOT}
            place="page"
          />
        }
        card={{
          code: words.codeValue,
          words: words.shortName,
          unit: { department: words.departmentValue, slot: SAMPLE_SLOT },
          parent: t('staff.title'),
          edit: {
            editing: editing === true,
            edit: t('person.edit'),
            stop: t('person.stopEdit'),
            onEdit: NOTHING,
            onStop: NOTHING,
          },
        }}
      />
    </Box>
  );
}

/** The way back with the page's main act, on a phone (the settings pages' form: no card). */
function WayBackSample() {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return (
    <Box w={394} maw="100%" px="md">
      <PageHeader
        title={words.staffMember}
        back={{ href: '/staff', children: t('staff.back') }}
        phoneAct={<Tag>{words.shortName}</Tag>}
      />
    </Box>
  );
}

/** A record named by its number, on a phone: an order's head, with its chip and the customer as its line, no code face, no picture, no pencil. */
function NumberedCardSample() {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return (
    <Box w={394} maw="100%" px="md">
      <PageHeader
        title={t('orders.orderTitle', { number: 'DH-261216-015' })}
        back={{ href: '/orders', children: t('nav.orders') }}
        status="draft"
        card={{ words: words.shop, parent: t('nav.orders') }}
      />
    </Box>
  );
}

export const CardStates: State[] = [
  { name: 'A person on a phone', node: <CardSample />, phone: true },
  { name: 'A person on a phone, editing', node: <CardSample editing />, phone: true },
  { name: 'With a way back, on a phone', node: <WayBackSample />, phone: true },
  { name: 'A record named by its number, on a phone', node: <NumberedCardSample />, phone: true },
];
