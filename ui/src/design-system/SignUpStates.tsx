import { normalisePhone, PASSWORD_CHECKS } from '@credo/shared';
import { Box, Button, Group, PasswordInput, Stack, Text, TextInput, Title } from '@mantine/core';
import { IconCheck, IconLock, IconPhone, IconX } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { DoorHeading } from '../components/atoms/DoorHeading';
import { CheckList } from '../components/atoms/CheckList';
import { DoorCard } from '../components/organisms/DoorCard';
import { PageShell } from '../parts/PageShell';
import { UnknownClient } from '../pages/client/UnknownClient';
import { RefusedSignUp } from '../pages/client/RefusedSignUp';
import { WaitingClient } from '../pages/client/WaitingClient';
import { Dialog } from '../components/organisms/Dialog';
import { RecordList } from '../components/organisms/RecordList';
import { CREDO_BRAND } from '../brand';
import { dayOf } from '../day';
import { NOTHING, SAMPLES, useLanguage } from './samples';
import { ICON_SIZES } from './tokens';

/** The company the sign-up samples name, and the address it asked for: invented, no client's. */
const COMPANY = 'Gạch Men Phú Quý';
const CODE = 'phu-quy';
const ADDRESS = 'phu-quy.example.test';
/** The day the console's waiting row was asked on, at noon UTC. */
const ASKED = Date.UTC(2026, 10, 24, 12);

/** A company's sign-up on credo's own card, no company's logo, with its four boxes: the company's name, her own full name with the address made from it as one grey line and "Change" under it (an address she chose is the box, here with its refusal), the phone with what it is for, and the password with its rules ticked as it is typed, and one press. */
export function SignUpCard({ state }: { state: 'form' | 'taken' | 'typing' }) {
  const { t } = useTranslation();
  const typed = state === 'typing' ? 'Gach-Men-9' : '';
  return (
    <DoorCard name={CREDO_BRAND.name}>
      <Stack gap="md">
        <DoorHeading title={t('signUp.title')} subtitle={t('signUp.intro')} />
        <Stack gap="xs">
          <TextInput label={t('signUp.name')} defaultValue={COMPANY} required />
          {state === 'taken' ? (
            <TextInput
              label={t('signUp.code')}
              description={t('signUp.codeHint')}
              defaultValue={CODE}
              error={t('signUp.taken')}
              required
            />
          ) : (
            <Group gap="xs" justify="space-between" wrap="nowrap" align="center">
              <Text size="sm" c="dimmed">
                {t('signUp.address', { address: ADDRESS })}
              </Text>
              <ActionButton meaning="quiet" onClick={NOTHING}>
                {t('signUp.changeAddress')}
              </ActionButton>
            </Group>
          )}
        </Stack>
        <TextInput label={t('signUp.contactName')} autoComplete="name" required />
        <TextInput
          label={t('signUp.contactPhone')}
          description={t('signUp.phoneHint')}
          type="tel"
          leftSection={<IconPhone size={18} />}
          required
        />
        <Stack gap="xs">
          <PasswordInput
            label={t('signUp.password')}
            description={typed === '' ? t('person.passwordHint') : undefined}
            defaultValue={typed}
            leftSection={<IconLock size={18} />}
            required
          />
          {typed !== '' && (
            <CheckList
              lines={PASSWORD_CHECKS.map(({ key, met }) => ({
                text: t(`person.passwordRules.${key}`),
                met: met(typed),
              }))}
            />
          )}
        </Stack>
        <Button variant="gradient" size="md" fullWidth>
          {t('signUp.submit')}
        </Button>
      </Stack>
    </DoorCard>
  );
}

/** The screen at an address no company holds, or one that signed up and waits (for anybody, or on the phone that made the sign-up, with its address to copy), or the refusal that phone alone sees, as the app draws them, on a door's page cut to the plate's height. */
export function UnknownAddressSample({
  waiting,
  own,
  refused,
}: {
  waiting?: boolean;
  own?: boolean;
  refused?: boolean;
}) {
  return (
    <Box style={{ '--door-page-height': own ? '520px' : '360px' }}>
      {refused ? (
        <RefusedSignUp onAgain={NOTHING} />
      ) : own ? (
        <WaitingClient address={ADDRESS} />
      ) : waiting ? (
        <WaitingClient />
      ) : (
        <UnknownClient />
      )}
    </Box>
  );
}

/** The console's Clients page with one company waiting above the list, drawn as the list draws a record: its name and code, contact and the day asked, "Approve" the main act and refusing in the menu; `asked` opens the refusal's dialog over it. */
export function WaitingRows({ asked }: { asked?: boolean }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const words = SAMPLES[language];
  const day = dayOf(ASKED, language);
  return (
    <Stack p="md">
      <PageShell
        title={t('nav.clients')}
        status="ready"
        actions={
          <ActionButton meaning="main" to="/operator/clients/new">
            {t('operator.add')}
          </ActionButton>
        }
      >
        <Stack gap="sm">
          <Title order={3}>{t('operator.waitingTitle')}</Title>
          <RecordList
            words={{
              name: t('operator.colName'),
              status: '',
              acts: t('operator.colActs'),
              menu: t('person.moreActs'),
              call: t('staff.call'),
            }}
            columns={[
              { heading: t('operator.colContact') },
              { heading: t('operator.colAsked'), oneLine: true },
            ]}
            items={[
              {
                key: CODE,
                title: COMPANY,
                subtitle: CODE,
                lines: [`${CODE} · ${words.phone}`, day],
                cells: [[words.phone], day],
                call: `tel:${normalisePhone(words.phone)}`,
                quick: [
                  {
                    label: t('operator.approve'),
                    icon: <IconCheck size={ICON_SIZES.button} />,
                    onClick: NOTHING,
                    main: true,
                  },
                ],
                menu: [
                  {
                    label: t('operator.refuse'),
                    icon: <IconX size={ICON_SIZES.field} />,
                    onClick: NOTHING,
                    danger: true,
                  },
                ],
              },
            ]}
          />
          {asked && (
            <Dialog
              opened
              onClose={NOTHING}
              title={t('operator.refuseTitle', { name: COMPANY })}
              subject={CODE}
              acts={{
                main: { label: t('operator.refuseConfirm'), onClick: NOTHING },
                others: [{ label: t('operator.refuseCancel'), onClick: NOTHING }],
                danger: true,
              }}
              confirm={{
                tone: 'danger',
                icon: <IconX size={ICON_SIZES.mark} />,
                lines: [t('operator.refuseAsk')],
              }}
            />
          )}
        </Stack>
      </PageShell>
    </Stack>
  );
}
