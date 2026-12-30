import { type Customer, type Language, TRACKING_OFF, vietnamDay } from '@credo/shared';
import { Box, Stack, Text, Textarea } from '@mantine/core';
import { IconInfoCircle, IconLinkOff } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../api';
import { ActionButton } from '../components/atoms/ActionButton';
import { Fold } from '../components/atoms/Fold';
import { QrCode } from '../components/atoms/QrCode';
import { NoteBlock } from '../components/molecules/NoteBlock';
import { Dialog } from '../components/organisms/Dialog';
import { PageState } from '../components/organisms/PageState';
import { shownDay } from '../day';
import { ICON_SIZES } from '../design-system/tokens';
import { type PageProps, useLoad } from '../page';
import { useMessageCopy } from '../useMessageCopy';
import { useSave } from '../useSave';

/**
 * A customer's private link to their own orders, in a window: given as it opens (the press was the ask, and Safari
 * refuses the share sheet where a call stands between the press and it), the same one while it holds. It holds the
 * message to send, who it opens for and until when, its QR code folded, the share sheet where the browser has one and
 * the copy. "Tắt link" is asked once; after it the window says so and offers a new one, the way back from a wrong
 * press.
 */
export function TrackLinkDialog({
  page,
  customer,
  onClose,
}: {
  page: PageProps;
  customer: Pick<Customer, 'id' | 'name' | 'code'>;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  /** `ask`: "Tắt link" pressed, not yet confirmed; `off`: turned off here. */
  const [state, setState] = useState<'on' | 'ask' | 'off'>('on');
  const given = useLoad(
    ['customer-link', customer.id],
    async () => {
      try {
        const reply = await page.api.giveTrackingLink(customer.id);
        return { link: new URL(reply.link, window.location.origin).href, endsAt: reply.endsAt };
      } catch (error) {
        // the setting turned off since the page was drawn: an answer, which no retry changes
        if (error instanceof ApiError && error.detail === TRACKING_OFF) return { link: null };
        throw error;
      }
    },
    page,
    // turned off, nothing asks again: an ask would make a new link
    { fresh: true, enabled: state !== 'off' },
  );
  const ending = useSave<undefined>(page);
  const link = given.data?.link ?? null;
  const settingOff = given.data !== null && given.data.link === null;
  const sentence = t('track.sentence', { company: page.company! });
  const message = `${sentence}\n${link}`;
  const [shareFailed, setShareFailed] = useState(false);
  const { box, copied, copy: copyMessage } = useMessageCopy(message);
  const shares = typeof navigator.share === 'function';

  // Both are called inside the press, with nothing awaited before them.
  const share = () => {
    setShareFailed(false);
    navigator.share({ text: sentence, url: link! }).catch((error: unknown) => {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setShareFailed(true);
    });
  };
  const copy = () => {
    setShareFailed(false);
    copyMessage();
  };
  const turnOff = async () => {
    const done = await ending.run(async () => {
      await page.api.removeTrackingLink(customer.id);
      return { kind: 'off' as const };
    });
    if (done) setState('off');
  };
  const again = () => {
    ending.clear();
    setState('on');
    given.reload();
  };

  const failed = state !== 'off' && given.status === 'failed';
  const copyAct = {
    label: copied ? t('operator.copied') : t('invite.copy'),
    onClick: copy,
    disabled: link === null,
  };
  const sendAct = { label: t('invite.send'), onClick: share, disabled: link === null };
  const acts =
    state === 'ask'
      ? {
          main: { label: t('track.off'), onClick: () => void turnOff(), busy: ending.busy },
          others: [{ label: t('parts.cancel'), onClick: () => setState('on') }],
          danger: true,
        }
      : state === 'off'
        ? { main: { label: t('track.again'), onClick: again } }
        : failed
          ? {
              main: { label: t('common.retry'), onClick: given.reload },
              others: [{ label: t('parts.cancel'), onClick: onClose }],
            }
          : settingOff
            ? { main: { label: t('parts.close'), onClick: onClose } }
            : { main: shares ? sendAct : copyAct, others: shares ? [copyAct] : [] };

  return (
    <Dialog
      opened
      onClose={onClose}
      sheet
      quiet
      title={t('track.title')}
      subject={customer.name}
      problem={
        failed
          ? t('track.failed')
          : ending.outcome
            ? t('track.offFailed')
            : shareFailed
              ? t('invite.sendFailed')
              : undefined
      }
      acts={acts}
    >
      <Stack>
        {state === 'off' ? (
          <Text role="status">{t('track.turnedOff')}</Text>
        ) : state === 'ask' ? (
          <Text>{t('track.offAsk')}</Text>
        ) : given.data === null ? (
          given.status === 'loading' && <PageState state="loading" />
        ) : given.data.link === null ? (
          <Text role="status">{t('track.settingOff')}</Text>
        ) : (
          <>
            <Textarea
              ref={box}
              label={t('invite.message')}
              value={message}
              readOnly
              autosize
              minRows={3}
              onFocus={(event) => event.currentTarget.select()}
            />
            <NoteBlock icon={<IconInfoCircle size={ICON_SIZES.button} />}>
              {t('track.anyone')}
            </NoteBlock>
            <Text>
              {t('track.until', {
                day: shownDay(vietnamDay(given.data.endsAt), i18n.language as Language),
              })}
            </Text>
            <Fold title={t('track.qr')}>
              <Stack align="center">
                <QrCode value={given.data.link} label={t('track.qr')} />
              </Stack>
            </Fold>
            <Box>
              <ActionButton
                meaning="quietDanger"
                icon={<IconLinkOff size={ICON_SIZES.button} />}
                onClick={() => setState('ask')}
              >
                {t('track.off')}
              </ActionButton>
            </Box>
          </>
        )}
      </Stack>
    </Dialog>
  );
}
