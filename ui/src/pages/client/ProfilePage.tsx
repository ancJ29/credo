import {
  avatarLetters,
  type Language,
  notNamed,
  phoneShown,
  type Ref,
  ROOT_NAME,
  type SignInMethodsReply,
  staffConfig,
} from '@credo/shared';
import { Stack } from '@mantine/core';
import {
  IconFingerprint,
  IconHistory,
  IconId,
  IconKey,
  IconLogin,
  IconQrcode,
  IconUser,
} from '@tabler/icons-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { ActList } from '../../components/atoms/ActList';
import { ActionButton } from '../../components/atoms/ActionButton';
import { Caption } from '../../components/atoms/Caption';
import { Placeholder } from '../../components/atoms/Placeholder';
import { PersonAvatar } from '../../components/atoms/PersonAvatar';
import { type QuickAct, QuickActs } from '../../components/atoms/QuickActs';
import { UnitWords } from '../../components/atoms/UnitWords';
import { FormMessage } from '../../components/molecules/FormMessage';
import { DetailField } from '../../components/molecules/DetailField';
import { RecordActs } from '../../components/molecules/RecordActs';
import type { RecordCard } from '../../components/organisms/PageHeader';
import { RecordSections, SectionCard } from '../../components/organisms/SectionCard';
import { ICON_SIZES } from '../../design-system/tokens';
import { ApiError } from '../../api';
import { dayOf } from '../../day';
import { mayOpen } from '../../nav';
import { ownValueShown } from '../../ownValue';
import { useRows } from '../../parts/PersonHistory';
import { recordAddress } from '../../parts/recordPages';
import { type PageProps, useLoad } from '../../page';
import { useWide } from '../../useWide';
import { DetailColumns, FieldPair } from '../../parts/DetailCards';
import { OwnQrDialog } from '../../parts/OwnQrDialog';
import { PageShell } from '../../parts/PageShell';
import {
  hasRecord,
  mineOf,
  personalLines,
  personalTextsOf,
  seesPersonal,
  useStaff,
} from '../../sees';
import { codeOrNotNamed, personalPhoneOf, phoneOf, shortNameShown, unitOf } from '../../staffNames';
import { usePhone } from '../../usePhone';

/** The unit of a person the page has no record for: none, and none said. */
const NO_UNIT: ReturnType<typeof unitOf> = {
  department: null,
  slot: undefined,
  position: null,
  locked: false,
  noneHidden: true,
};

/** One's own page, "My profile", for anyone of the company signed in: the card the company keeps of them (the picture, the name, the code, the department and the position), the ways to their own acts (the password, the passkeys, their full record for whoever may open the staff) and their contact details; their personal information only where they hold the right to see it. Nothing on it is typed or set: it draws the staff copy as the person's own page in the staff list does, and asks for nothing the person may not read. A root with no person record, or a person the copy does not hold, has the card from their name and the acts, with no register. */
export function ProfilePage({
  methods,
  ...page
}: PageProps & { methods: SignInMethodsReply | null }) {
  const passkeysOn = methods?.passkey !== false;
  const { t, i18n } = useTranslation();
  const { user, api } = page;
  const phone = usePhone();
  const wide = useWide();
  const navigate = useNavigate();
  // The copy is asked for everyone: the acts name the people they were done to from it.
  const copy = useStaff(page);
  const doc = mineOf(copy.data?.people ?? [], user) ?? null;
  const setup = copy.data?.setup ?? null;
  const employee = doc?.employee ?? null;
  const fields = setup && staffConfig(setup).fields;
  // The photo is read where the company keeps avatars: the person's own, whatever their rights.
  const photoWanted = employee !== null && !!fields?.avatar;
  const photo = useLoad(
    ['own-photo', employee?.id ?? '', photoWanted],
    async () => (photoWanted ? await api.ownPhoto() : null),
    page,
  );
  // A root with no person record has no row in the copy: her head draws at once.
  const status = hasRecord(user) ? copy.status : 'ready';
  const recent = useLoad(['own-acts'], () => api.ownActs(), page);
  // How one signs in: the password's date, and the passkeys held (the passkeys page's own read, a 404 being none asked).
  const password = useLoad(['own-password'], () => api.ownPassword(), page);
  const held = useLoad(
    ['own-passkeys'],
    async () => {
      try {
        return await api.ownPasskeys();
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
    page,
    // Asked once the company's methods are known and say passkeys are on.
    { enabled: methods !== null && passkeysOn },
  );
  const rowsOf = useRows(page.today());
  const [qrOpen, setQrOpen] = useState(false);
  const people = copy.data?.people ?? [];
  const nameOf = (id: string) => people.find((doc) => doc.employee.id === id)?.employee ?? null;

  const code = employee ? codeOrNotNamed(employee, t('staffNames.notNamed')) : '';
  const short = employee && fields?.shortName ? shortNameShown(employee) : '';
  const isOwner = employee ? employee.owner === true : user.root;
  const words = [isOwner ? t('staff.owner') : '', short].filter(Boolean).join(' · ');
  // A root with no person record has no unit: the line holds its words alone.
  const unit = employee && setup ? unitOf(employee, setup) : NO_UNIT;
  const name = employee?.name ?? user.name;

  const lead = (
    <PersonAvatar
      name={name}
      letters={avatarLetters(name)}
      photo={photo.data?.photo}
      slot={employee ? (unit.slot ?? null) : undefined}
      nameless={employee ? notNamed(employee) : false}
      place="page"
    />
  );
  const acts: QuickAct[] = [
    // The password's page asks for the current one: not offered to a person who holds none.
    ...(password.data?.held === false
      ? []
      : [
          {
            key: 'password',
            label: t('user.password'),
            icon: <IconKey size={ICON_SIZES.button} />,
            onClick: () => void navigate('/password'),
            tight: true,
          },
        ]),
    ...(passkeysOn
      ? [
          {
            key: 'passkeys',
            label: t('user.passkey'),
            icon: <IconFingerprint size={ICON_SIZES.button} />,
            onClick: () => void navigate('/passkeys'),
            tight: true,
          },
        ]
      : []),
    // The root's own sign-in code, where the company has the QR switch on: it asks for the password.
    ...(user.root && fields?.qr && password.data?.held !== false
      ? [
          {
            key: 'qr',
            label: t('user.qr'),
            icon: <IconQrcode size={ICON_SIZES.button} />,
            onClick: () => setQrOpen(true),
            tight: true,
          },
        ]
      : []),
    ...(employee && mayOpen(user, 'staff')
      ? [
          {
            key: 'full',
            label: t('staff.openFull'),
            icon: <IconId size={ICON_SIZES.button} />,
            onClick: () => void navigate(`/staff/${employee.id}`),
          },
        ]
      : []),
  ];
  const card: RecordCard = {
    code,
    words,
    unit,
    parent: t('nav.more'),
  };

  // What the register holds: each fact only with a value, each section only with a fact.
  const language = i18n.language as Language;
  const basics =
    employee && setup
      ? [
          { label: t('person.shortName'), value: short },
          { label: t('person.phone'), value: phoneShown(phoneOf(employee)) },
          {
            label: t('person.personalPhone'),
            value: fields?.personalPhone ? phoneShown(personalPhoneOf(employee)) : '',
          },
          ...staffConfig(setup).customFields.map((field) => ({
            label: field.label[language],
            value: ownValueShown(field, employee.extra[field.key], language),
          })),
        ].filter((fact) => fact.value !== '')
      : [];
  const mail = methods?.email !== false && fields?.email ? (employee?.email ?? '') : '';
  const signedBy = doc?.signIn.name ?? (user.root ? ROOT_NAME : '');
  const passwordWords = !password.data
    ? null
    : password.data.held
      ? password.data.setAt === null
        ? t('user.passwordHeld')
        : t('user.passwordAt', { day: dayOf(password.data.setAt, language) })
      : null;
  const signIn = [
    ...(methods?.code !== false && signedBy
      ? [{ label: t('auth.username'), value: signedBy }]
      : []),
    ...(mail ? [{ label: t('person.emailTitle'), value: mail }] : []),
    ...(password.data
      ? [
          {
            label: t('person.password'),
            value: passwordWords ?? <Placeholder inline>{t('user.passwordNone')}</Placeholder>,
          },
        ]
      : []),
    ...(passkeysOn && held.data
      ? [
          {
            label: t('person.passkeysCount'),
            value:
              held.data.length > 0 ? (
                String(held.data.length)
              ) : (
                <Placeholder inline>{t('ownPasskeys.none')}</Placeholder>
              ),
          },
        ]
      : []),
  ];
  // The fold's grey line is the first fact the section shows that the head does not: the name one signs in with is left out where it is the code.
  const signInName = methods?.code !== false && signedBy !== employee?.code ? signedBy : '';
  const signInLine = signInName || mail || passwordWords || undefined;
  const hint = user.root && methods?.ownerPhone === true && methods.code && signedBy;
  const personal =
    employee && fields && seesPersonal(user, fields)
      ? personalLines(personalTextsOf(employee), fields, {
          t,
          language: i18n.language as Language,
          today: page.today(),
        })
          .map((pair) => pair.filter(({ value }) => value !== ''))
          .filter((pair) => pair.length > 0)
      : [];

  // A record's page is a link only where this person may open that kind of record (the server names a
  // record's code wherever they made the act); a delivery they cannot open as the office leads to their own.
  const refTo = (ref: Ref) => recordAddress(ref, (right) => mayOpen(user, right), wide);
  const lines = recent.data?.lines ?? [];
  let recentBody: ReactNode;
  if (recent.status === 'failed') {
    recentBody = (
      <Stack gap="sm" align="flex-start">
        <FormMessage kind="error">{t('history.failed')}</FormMessage>
        <ActionButton meaning="other" onClick={recent.reload}>
          {t('common.retry')}
        </ActionButton>
      </Stack>
    );
  } else if (recent.status === 'loading' || copy.status === 'loading') {
    recentBody = <Caption>{t('common.loading')}</Caption>;
  } else if (lines.length === 0) {
    recentBody = <Caption>{t('history.empty')}</Caption>;
  } else {
    recentBody = (
      <ActList acts={rowsOf(lines, nameOf, { ref: refTo, person: mayOpen(user, 'staff') })} />
    );
  }
  // The newest act's day is the history fold's grey line.
  const newest = lines.reduce((best, line) => Math.max(best, Date.parse(line.at)), -Infinity);
  const recentCard = (
    <SectionCard
      record
      fold="recent"
      line={lines.length > 0 ? dayOf(newest, language) : ''}
      icon={<IconHistory size={ICON_SIZES.inline} />}
      title={t('user.recent')}
    >
      {recentBody}
    </SectionCard>
  );

  const basicCard = basics.length > 0 && (
    <SectionCard
      record
      fold="basic"
      line={basics[0]?.value}
      icon={<IconUser size={ICON_SIZES.inline} />}
      title={t('person.basic')}
    >
      <FieldPair>
        {basics.map((fact) => (
          <DetailField key={fact.label} label={fact.label} value={fact.value} />
        ))}
      </FieldPair>
    </SectionCard>
  );
  const signInCard = signIn.length > 0 && (
    <SectionCard
      record
      fold="signIn"
      line={signInLine}
      icon={<IconLogin size={ICON_SIZES.inline} />}
      title={t('person.tab.signIn')}
    >
      <Stack gap="md">
        <FieldPair>
          {signIn.map(({ label, value }) => (
            <DetailField key={label} label={label} value={value} />
          ))}
        </FieldPair>
        {hint && <Caption>{t('auth.ownerHint')}</Caption>}
      </Stack>
    </SectionCard>
  );
  const personalCard = personal.length > 0 && (
    <SectionCard
      record
      fold="personal"
      line={personal
        .flat()
        .map(({ label }) => label)
        .join(', ')}
      lineTwo
      icon={<IconId size={ICON_SIZES.inline} />}
      title={t('fields.personalCard')}
    >
      <Stack gap="md">
        {personal.map((pair) => (
          <FieldPair key={pair[0].label}>
            {pair.map((line) => (
              <DetailField key={line.label} {...line} />
            ))}
          </FieldPair>
        ))}
      </Stack>
    </SectionCard>
  );

  return (
    <PageShell
      title={name}
      actions={<RecordActs acts={acts} />}
      back={phone ? { href: '/more', children: t('nav.more') } : undefined}
      card={card}
      subtitle={<UnitWords before={[words, code].filter(Boolean).join(' · ')} {...unit} />}
      lead={lead}
      status={status}
      onRetry={copy.reload}
    >
      {phone && <QuickActs label={t('user.profileActs')} acts={acts} />}
      {phone ? (
        <RecordSections editing={false} nothing={t('person.nothingYet')}>
          <Stack gap={0}>
            {basicCard}
            {signInCard}
            {personalCard}
            {recentCard}
          </Stack>
        </RecordSections>
      ) : (
        <DetailColumns
          main={
            (basicCard || signInCard || personalCard) && (
              <Stack gap="lg">
                {basicCard}
                {signInCard}
                {personalCard}
              </Stack>
            )
          }
          side={recentCard}
        />
      )}
      {qrOpen && <OwnQrDialog page={page} name={name} onClose={() => setQrOpen(false)} />}
    </PageShell>
  );
}
