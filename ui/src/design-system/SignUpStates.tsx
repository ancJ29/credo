import { normalisePhone, ROOT_NAME } from '@credo/shared';
import { Box, Stack, Title } from '@mantine/core';
import { IconCheck, IconX } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { DoorCard } from '../components/organisms/DoorCard';
import { OwnerMessageSheet } from '../parts/OwnerMessageSheet';
import { PageShell } from '../parts/PageShell';
import { SignUpForm } from '../parts/SignUpForm';
import { UnknownClient } from '../pages/client/UnknownClient';
import { WaitingClient } from '../pages/client/WaitingClient';
import { Dialog } from '../components/organisms/Dialog';
import { RecordList } from '../components/organisms/RecordList';
import { CREDO_BRAND } from '../brand';
import { dayOf } from '../day';
import { NOTHING, SAMPLES, useLanguage } from './samples';
import { ICON_SIZES } from './tokens';

/** The company the sign-up samples name and the code its name makes: invented, no client's. */
const COMPANY = 'Gạch Men Phú Quý';
const CODE = 'phu-quy';
/** The day the console's waiting row was asked on, at noon UTC. */
const ASKED = Date.UTC(2026, 10, 24, 12);

/** A company's sign-up on credo's own card, no company's logo: the app's own form (`SignUpForm`) with sample values, its three boxes (the company's name, her own name and her phone), and the name's refusal where it is taken. */
export function SignUpCard({ state }: { state: 'form' | 'taken' }) {
  return (
    <DoorCard name={CREDO_BRAND.name}>
      <SignUpForm
        values={{ name: COMPANY, contactName: '', contactPhone: '' }}
        onValue={NOTHING}
        problem={state === 'taken' ? 'taken' : null}
        busy={false}
        onSubmit={(event) => event.preventDefault()}
      />
    </DoorCard>
  );
}

/** The screen at an address no company holds, or one that signed up and waits (for anybody, with its press to open the sign-in page), as the app draws them, on a door's page cut to the plate's height. */
export function UnknownAddressSample({ waiting }: { waiting?: boolean }) {
  return (
    <Box style={{ '--door-page-height': '360px' }}>
      {waiting ? <WaitingClient onOpen={NOTHING} /> : <UnknownClient />}
    </Box>
  );
}

/** The console's Clients page with one company waiting above the list, drawn as the list draws a record: its name and code, contact and the day asked, "Approve" the main act and refusing in the menu; `asked` opens the refusal's dialog over it, `approved` the sheet of what the approval made, to send her. */
export function WaitingRows({ asked, approved }: { asked?: boolean; approved?: boolean }) {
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
                line: `${CODE} · ${words.phone}`,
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
          {approved && (
            <OwnerMessageSheet
              message={{
                kind: 'approved',
                company: COMPANY,
                code: CODE,
                ownerName: words.person,
                link: `https://${CODE}.example.com/login`,
                phone: normalisePhone(words.phone),
                rootName: ROOT_NAME,
                password: 'Tbnkhmvrqc!4827',
              }}
              onDone={NOTHING}
            />
          )}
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
