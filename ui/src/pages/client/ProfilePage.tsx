import {
  avatarLetters,
  can,
  type Language,
  notNamed,
  phoneShown,
  staffConfig,
} from '@credo/shared';
import { Stack } from '@mantine/core';
import { IconFingerprint, IconId, IconKey, IconPhone } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { PersonAvatar } from '../../components/atoms/PersonAvatar';
import { type QuickAct, QuickActs } from '../../components/atoms/QuickActs';
import { UnitWords } from '../../components/atoms/UnitWords';
import { DetailField } from '../../components/molecules/DetailField';
import { RecordActs } from '../../components/molecules/RecordActs';
import type { RecordCard } from '../../components/organisms/PageHeader';
import { SectionCard } from '../../components/organisms/SectionCard';
import { ICON_SIZES } from '../../design-system/tokens';
import { mayOpen } from '../../nav';
import { type PageProps, useLoad } from '../../page';
import { DetailColumns, FieldPair } from '../../parts/DetailCards';
import { PageShell } from '../../parts/PageShell';
import { mineOf, personalLines, personalTextsOf, seesPersonal, useStaff } from '../../sees';
import {
  codeOrNotNamed,
  personalPhoneOf,
  phoneOf,
  shortNameShown,
  unitOf,
} from '../../staffNames';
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
  // A root with no person record has no row in the copy: it is not asked for.
  const copy = useStaff(page, { enabled: user.person !== undefined });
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
  const status = user.person === undefined ? 'ready' : copy.status;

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
        </Stack>
      ) : (
        (contactCard || personalCard) && (
          <DetailColumns main={contactCard} side={personalCard || undefined} />
        )
      )}
    </PageShell>
  );
}
