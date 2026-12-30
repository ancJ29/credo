import { type Employee, type IssueQrReply, QR_MINUTES } from '@credo/shared';
import { Box, Stack, Text } from '@mantine/core';
import { IconInfoCircle, IconPhoto, IconQrcode } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { QrCode } from '../components/atoms/QrCode';
import { CopyText } from '../components/molecules/CopyText';
import { FormMessage } from '../components/molecules/FormMessage';
import { NoteBlock } from '../components/molecules/NoteBlock';
import { Dialog } from '../components/organisms/Dialog';
import { PageState } from '../components/organisms/PageState';
import { ICON_SIZES } from '../design-system/tokens';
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

/** A code issued, as the window shows it: the whole address, when it stops signing in, and whether it took a live one's place. */
export type ShownCode = { link: string; endsAt: number; replaced?: true };

/** The server's answer as the window shows it. */
export const shownCode = (reply: IssueQrReply): ShownCode => ({
  link: new URL(reply.link, window.location.origin).href,
  endsAt: reply.expiresAt,
  replaced: reply.replaced,
});

/** A QR code for one sign-in on a phone, in a dialog: issued when it opens, and drawn by `QrWindow`. The code and its address are held in this state alone. */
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
    async () => shownCode(await page.api.issueQr(person.id)),
    page,
    { fresh: true },
  );
  return (
    <QrWindow
      sheet
      subject={personLine(person)}
      issued={qr.data}
      loading={qr.status === 'loading'}
      problem={qr.status === 'failed' ? t('person.qrFailed') : undefined}
      again={qr.reload}
      onClose={onClose}
    />
  );
}

/** The window of a code once asked for: the code, a button to copy it as a picture, a line of how long it holds (and `note` under it) and a button to copy its address; the time is up when the service's time is, said in the same line; a new code, which cancels the last, is asked for first while one is live and made at once when it has expired, drawn faded. */
export function QrWindow({
  sheet,
  subject,
  note,
  issued,
  loading,
  problem,
  again: askAnew,
  onClose,
}: {
  sheet?: boolean;
  subject: string;
  note?: string;
  issued: ShownCode | null;
  loading: boolean;
  problem?: string;
  again: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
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
    askAnew();
  };

  return (
    <Dialog
      opened
      onClose={onClose}
      sheet={sheet}
      title={t('person.qrTitle')}
      subject={subject}
      problem={problem}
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
          loading && <PageState state="loading" />
        ) : (
          <>
            {issued.replaced && (
              <FormMessage kind="warning">{t('person.signInReplaced')}</FormMessage>
            )}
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
            <NoteBlock icon={<IconInfoCircle size={ICON_SIZES.button} />}>
              {expired ? t('person.qrExpired') : t('person.qrOnce', { minutes: QR_MINUTES })}
            </NoteBlock>
            {note !== undefined && !expired && <Text ta="center">{note}</Text>}
            <CopyText
              value={issued.link}
              label={t('operator.copyLink')}
              about={t('person.qrTitle')}
            />
          </>
        )}
        {asking ? (
          <Text>{t('person.qrNewAsk')}</Text>
        ) : (
          <ActionButton
            meaning="quiet"
            icon={<IconQrcode size={ICON_SIZES.button} />}
            onClick={live ? () => setAsking(true) : again}
            busy={loading}
          >
            {t('person.qrNewConfirm')}
          </ActionButton>
        )}
      </Stack>
    </Dialog>
  );
}
