import { type Employee, QR_MINUTES } from '@credo/shared';
import { Box, List, Stack, Text } from '@mantine/core';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Countdown } from '../components/atoms/Countdown';
import { CopyText } from '../components/molecules/CopyText';
import { Dialog } from '../components/organisms/Dialog';
import { PageState } from '../components/organisms/PageState';
import { type PageProps, useLoad } from '../page';
import { spokenName } from '../staffNames';
import { QrCode } from '../components/atoms/QrCode';

const MINUTE = 60_000;

/** A QR code for one sign-in on a phone, in a dialog: issued when it opens, with its link to copy and a countdown from the time the service gave; a new code, which cancels the last, is asked for first while one is live and made at once when it has expired, drawn faded. The code and its link are held in this state alone. */
export function QrDialog({
  page,
  person,
  onClose,
}: {
  page: PageProps;
  person: Pick<Employee, 'id' | 'name' | 'code' | 'shortName'>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  // The code is issued when the dialog opens (the press was the ask), and read again for a new one;
  // it is kept nowhere once the dialog leaves.
  const qr = useLoad(
    ['person-qr', person.id],
    async () => {
      const reply = await page.api.issueQr(person.id);
      return { link: new URL(reply.link, window.location.origin).href, endsAt: reply.expiresAt };
    },
    page,
    { fresh: true },
  );
  const issued = qr.data;
  const [asking, setAsking] = useState(false);
  // The code whose time was up, so that a new code is not drawn faded.
  const [timedOut, setTimedOut] = useState<number | null>(null);
  const endsAt = issued?.endsAt;
  useEffect(() => {
    if (endsAt === undefined) return;
    const timer = setTimeout(() => setTimedOut(endsAt), Math.max(0, endsAt - Date.now()));
    return () => clearTimeout(timer);
  }, [endsAt]);
  const expired = issued !== null && timedOut === issued.endsAt;
  const live = issued !== null && !expired;
  const again = () => {
    setAsking(false);
    qr.reload();
  };

  return (
    <Dialog
      opened
      onClose={onClose}
      sheet
      title={t('person.qrTitle')}
      subject={`${person.name} · ${person.code}`}
      problem={qr.status === 'failed' ? t('person.qrFailed') : undefined}
      acts={
        asking
          ? {
              main: { label: t('person.qrNewConfirm'), onClick: again },
              others: [{ label: t('person.qrNewCancel'), onClick: () => setAsking(false) }],
            }
          : {
              main: { label: t('parts.done'), onClick: onClose },
              others: [
                {
                  label: t('person.qrNewConfirm'),
                  onClick: live ? () => setAsking(true) : again,
                  busy: qr.status === 'loading',
                },
              ],
            }
      }
    >
      <Stack align="center">
        {issued === null ? (
          qr.status === 'loading' && <PageState state="loading" />
        ) : (
          <>
            <Box opacity={expired ? 0.3 : 1}>
              <QrCode value={issued.link} label={t('person.qrImage')} />
            </Box>
            <Countdown
              endsAt={issued.endsAt}
              total={QR_MINUTES * MINUTE}
              warnUnder={2 * MINUTE}
              ended={t('person.qrEnded')}
            />
            <Box w="100%">
              <CopyText
                value={issued.link}
                label={t('operator.copyLink')}
                about={t('person.qrTitle')}
                field={t('person.qrLink')}
              />
            </Box>
            <List type="ordered" w="100%">
              <List.Item>
                {t('person.qrStepOpen', { name: spokenName(person), button: t('qrScan.button') })}
              </List.Item>
              <List.Item>{t('person.qrStepScan', { minutes: QR_MINUTES })}</List.Item>
            </List>
          </>
        )}
        {asking && <Text>{t('person.qrNewAsk')}</Text>}
      </Stack>
    </Dialog>
  );
}
