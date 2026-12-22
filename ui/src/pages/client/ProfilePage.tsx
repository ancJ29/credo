import {
  avatarLetters,
  can,
  type Language,
  notNamed,
  phoneShown,
  type Ref,
  staffConfig,
} from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import { IconFingerprint, IconHistory, IconId, IconKey, IconPhone } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { ActList } from '../../components/atoms/ActList';
import { ActionButton } from '../../components/atoms/ActionButton';
import { PersonAvatar } from '../../components/atoms/PersonAvatar';
import { type QuickAct, QuickActs } from '../../components/atoms/QuickActs';
import { UnitWords } from '../../components/atoms/UnitWords';
import { FormMessage } from '../../components/molecules/FormMessage';
import { DetailField } from '../../components/molecules/DetailField';
import { RecordActs } from '../../components/molecules/RecordActs';
import type { RecordCard } from '../../components/organisms/PageHeader';
import { SectionCard } from '../../components/organisms/SectionCard';
import { ICON_SIZES } from '../../design-system/tokens';
import { mayOpen } from '../../nav';
import { useRows } from '../../parts/PersonHistory';
import { type PageProps, useLoad } from '../../page';
import { DetailColumns, FieldPair } from '../../parts/DetailCards';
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
export function ProfilePage({ passkeysOn, ...page }: PageProps & { passkeysOn: boolean }) {
  const { t, i18n } = useTranslation();
  const { user, api } = page;
  const phone = usePhone();
  const navigate = useNavigate();
  // The copy is asked for everyone: the acts name the people they were done to from it.
  const copy = useStaff(page);
  const doc = mineOf(copy.data?.people ?? [], user) ?? null;
  const setup = copy.data?.setup ?? null;
  const employee = doc?.employee ?? null;
  const fields = setup && staffConfig(setup).fields;
  // The photo is read only where the server lets this person: the right to view the staff, and the company keeping avatars.
  const photoWanted = employee !== null && !!fields?.avatar && can(user, 'staff.canView');
  // The key of the person's own page, so the two share the read.
  const photo = useLoad(
    ['employee-photo', employee?.id ?? '', photoWanted],
    async () => (photoWanted ? await api.getPhoto(employee.id) : null),
    page,
  );
  // A root with no person record has no row in the copy: her head draws at once.
  const status = hasRecord(user) ? copy.status : 'ready';
  const recent = useLoad(['own-acts'], () => api.ownActs(), page);
  const rowsOf = useRows(page.today());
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
    {
      key: 'password',
      label: t('user.password'),
      icon: <IconKey size={ICON_SIZES.button} />,
      onClick: () => void navigate('/password'),
      tight: true,
    },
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
  const numbers = employee
    ? [
        { label: t('person.phone'), value: phoneOf(employee) },
        {
          label: t('person.personalPhone'),
          value: fields?.personalPhone ? personalPhoneOf(employee) : '',
        },
      ].map(({ label, value }) => ({ label, value: phoneShown(value) }))
    : [];
  const contacts = [
    ...numbers,
    { label: t('person.emailTitle'), value: fields?.email ? (employee?.email ?? '') : '' },
  ].filter(({ value }) => value !== '');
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
  const refTo = ({ kind, id, day }: Ref) => {
    switch (kind) {
      case 'order':
        return mayOpen(user, 'orders') ? `/orders/${id}` : undefined;
      case 'delivery':
        if (mayOpen(user, 'deliveries')) return `/deliveries/${id}`;
        return mayOpen(user, 'my-deliveries') ? `/my-deliveries/${id}` : undefined;
      case 'driverDay':
        return mayOpen(user, 'deliveries') ? `/deliveries/${day}/drivers/${id}` : undefined;
      case 'customer':
        return mayOpen(user, 'customers') ? `/customers/${id}` : undefined;
      case 'product':
        return mayOpen(user, 'products') ? `/products/${id}` : undefined;
      default:
        return undefined;
    }
  };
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
    recentBody = <Text c="dimmed">{t('common.loading')}</Text>;
  } else if (lines.length === 0) {
    recentBody = <Text c="dimmed">{t('history.empty')}</Text>;
  } else {
    recentBody = (
      <ActList acts={rowsOf(lines, nameOf, { ref: refTo, person: mayOpen(user, 'staff') })} />
    );
  }
  const recentCard = (
    <SectionCard record icon={<IconHistory size={ICON_SIZES.inline} />} title={t('user.recent')}>
      {recentBody}
    </SectionCard>
  );

  const contactCard = contacts.length > 0 && (
    <SectionCard record icon={<IconPhone size={ICON_SIZES.inline} />} title={t('person.contacts')}>
      <FieldPair>
        {contacts.map(({ label, value }) => (
          <DetailField key={label} label={label} value={value} />
        ))}
      </FieldPair>
    </SectionCard>
  );
  const personalCard = personal.length > 0 && (
    <SectionCard record icon={<IconId size={ICON_SIZES.inline} />} title={t('fields.personalCard')}>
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
        <Stack gap={0}>
          {contactCard}
          {personalCard}
          {recentCard}
        </Stack>
      ) : (
        <DetailColumns
          main={
            (contactCard || personalCard) && (
              <Stack gap="lg">
                {contactCard}
                {personalCard}
              </Stack>
            )
          }
          side={recentCard}
        />
      )}
    </PageShell>
  );
}
