import { type Employee, QR_MINUTES } from '@credo/shared';
import { Box, CopyButton, Group, Stack, Text } from '@mantine/core';
import { IconCopy, IconInfoCircle, IconPhoto, IconQrcode } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { QrCode } from '../components/atoms/QrCode';
import { FormMessage } from '../components/molecules/FormMessage';
import { Dialog } from '../components/organisms/Dialog';
import { PageState } from '../components/organisms/PageState';
import { ICON_SIZES, TYPE } from '../design-system/tokens';
import { personLine } from '../staffNames';
import { type PageProps, useLoad } from '../page';

const SCALE = 4;

/** The code drawn in `svg` as a PNG picture, at four times its size so it stays sharp when pasted. */
function pngOf(svg: SVGSVGElement): Promise<Blob> {
  const size = svg.getBoundingClientRect().width * SCALE;
  const address = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }),
  );
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      canvas.getContext('2d')?.drawImage(image, 0, 0, size, size);
      URL.revokeObjectURL(address);
      canvas.toBlob(
        (blob) => (blob === null ? reject(new Error('no picture')) : resolve(blob)),
        'image/png',
      );
    };
    image.onerror = () => {
      URL.revokeObjectURL(address);
      reject(new Error('no picture'));
    };
    image.src = address;
  });
}

/** A QR code for one sign-in on a phone, in a dialog: issued when it opens, with a button to copy it as a picture, a line of how long it holds and a button to copy its address; the time is up when the service's time is, said in the same line; a new code, which cancels the last, is asked for first while one is live and made at once when it has expired, drawn faded. The code and its address are held in this state alone. */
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
  // The picture copy: copied for a moment, or refused by the browser.
  const [picture, setPicture] = useState<'copied' | 'refused' | null>(null);
  const drawn = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (picture !== 'copied') return;
    const timer = setTimeout(() => setPicture(null), 2000);
    return () => clearTimeout(timer);
  }, [picture]);
  const copyPicture = () => {
    const svg = drawn.current?.querySelector('svg');
    setPicture(null);
    if (!svg || typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
      setPicture('refused');
      return;
    }
    // The picture is handed over as a promise inside the press, as Safari asks.
    navigator.clipboard
      .write([new ClipboardItem({ 'image/png': pngOf(svg) })])
      .then(() => setPicture('copied'))
      .catch(() => setPicture('refused'));
  };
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
      subject={personLine(person)}
      problem={qr.status === 'failed' ? t('person.qrFailed') : undefined}
      acts={
        asking
          ? {
              main: { label: t('person.qrNewConfirm'), onClick: again },
              others: [{ label: t('person.qrNewCancel'), onClick: () => setAsking(false) }],
            }
          : undefined
      }
    >
      <Stack align="center">
        {issued === null ? (
          qr.status === 'loading' && <PageState state="loading" />
        ) : (
          <>
            <Box ref={drawn} opacity={expired ? 0.3 : 1}>
              <QrCode value={issued.link} label={t('person.qrImage')} mark />
            </Box>
            <ActionButton
              meaning="quiet"
              icon={<IconPhoto size={ICON_SIZES.button} />}
              onClick={copyPicture}
            >
              {picture === 'copied' ? t('operator.copied') : t('person.qrCopyImage')}
            </ActionButton>
            {picture === 'refused' && (
              <FormMessage kind="error">{t('person.qrCopyRefused')}</FormMessage>
            )}
            <Group gap="xs" wrap="nowrap" align="flex-start" w="100%">
              <IconInfoCircle size={ICON_SIZES.button} style={{ flexShrink: 0, marginTop: 2 }} />
              <Text {...TYPE.caption} flex={1} miw={0}>
                {expired ? t('person.qrExpired') : t('person.qrOnce', { minutes: QR_MINUTES })}
              </Text>
            </Group>
            <CopyButton value={issued.link}>
              {({ copied, copy }) => {
                const shown = copied ? t('operator.copied') : t('operator.copyLink');
                return (
                  <ActionButton
                    meaning="other"
                    wide
                    icon={<IconCopy size={ICON_SIZES.button} />}
                    label={`${shown}: ${t('person.qrTitle')}`}
                    onClick={copy}
                  >
                    {shown}
                  </ActionButton>
                );
              }}
            </CopyButton>
          </>
        )}
        {asking ? (
          <Text>{t('person.qrNewAsk')}</Text>
        ) : (
          <ActionButton
            meaning="quiet"
            icon={<IconQrcode size={ICON_SIZES.button} />}
            onClick={live ? () => setAsking(true) : again}
            busy={qr.status === 'loading'}
          >
            {t('person.qrNewConfirm')}
          </ActionButton>
        )}
      </Stack>
    </Dialog>
  );
}
