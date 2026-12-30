import { Group, Stack } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { FormMessage } from '../components/molecules/FormMessage';
import { sendOrderPhotos } from '../orderPhotos';
import type { PageProps } from '../page';
import { usePhone } from '../usePhone';
import { PhotoSquares } from './PhotoSquares';
import { type PhotosOf, useMessagePhotos } from './useMessagePhotos';

/** The photos a saved draft names that did not go from this device, said, with the press that sends them; nothing where
 * there are none. */
export function UnsentPhotos({
  page,
  orderId,
  ids,
  unsent,
  onSent,
}: {
  page: PageProps;
  orderId: string;
  ids: readonly string[];
  /** How many of them are still on this device and not arrived. */
  unsent: number;
  /** Reads again what arrived. */
  onSent: () => void;
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  const [sending, setSending] = useState(false);
  if (unsent === 0) return null;
  const send = async () => {
    setSending(true);
    await sendOrderPhotos(page, orderId, ids);
    setSending(false);
    onSent();
  };
  return (
    <Group gap="xs">
      <FormMessage kind="warning">
        {t(unsent === 1 ? 'orders.photosUnsentOne' : 'orders.photosUnsent', { count: unsent })}
      </FormMessage>
      <ActionButton meaning="other" wide={phone} busy={sending} onClick={() => void send()}>
        {t('orders.photosSendAgain')}
      </ActionButton>
    </Group>
  );
}

/** The photos of what a customer sent, where they are read. A photo still on this device is drawn from it; where `send`
 * names the order they belong to, a press sends them again. */
export function MessagePhotos({
  page,
  of,
  ids,
  send,
}: {
  page: PageProps;
  of: PhotosOf;
  ids: readonly string[] | undefined;
  /** The draft these are of, for whoever may send them. */
  send?: string | undefined;
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  const named = ids ?? [];
  const { local, urls, reading, failed, again } = useMessagePhotos(page, of, named);
  if (named.length === 0) return null;
  const unsent = reading ? 0 : named.filter((id) => !urls[id] && local[id]).length;
  return (
    <Stack gap="xs">
      <PhotoSquares
        across={phone ? 2 : 4}
        photos={named.map((id) => ({
          id,
          src: urls[id] ?? local[id],
          busy: reading && !local[id],
        }))}
        onRetry={again}
      />
      {failed && (
        <FormMessage
          kind="warning"
          act={
            <ActionButton meaning="plain" onClick={again}>
              {t('common.retry')}
            </ActionButton>
          }
        >
          {t('orders.proofMissing')}
        </FormMessage>
      )}
      {send !== undefined && (
        <UnsentPhotos page={page} orderId={send} ids={named} unsent={unsent} onSent={again} />
      )}
    </Stack>
  );
}
