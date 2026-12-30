import type { OrderDoc, OrderMessage } from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { ActionRow } from '../components/atoms/ActionRow';
import { FormMessage } from '../components/molecules/FormMessage';
import type { PageProps } from '../page';
import type { Lines } from './orderFormState';
import { RepackSays } from './RepackSays';

/** What the correction's form ends with: where the save would take the order, that photos did not go, and its presses. */
export function OrderCorrectEnd({
  page,
  doc,
  sent,
  message,
  repacks,
  unsent,
  sending,
  busy,
  disabled,
  onSave,
  onClose,
}: {
  page: PageProps;
  doc: OrderDoc;
  sent: Lines;
  message: OrderMessage | null | undefined;
  /** Whether the figures in the form are whole, so that where they would take the order can be said. */
  repacks: boolean;
  /** A photo did not go, so nothing was saved. */
  unsent: boolean;
  sending: boolean;
  busy: boolean;
  disabled: boolean;
  onSave: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      {repacks && <RepackSays page={page} doc={doc} sent={sent} message={message} />}
      {unsent && <FormMessage kind="warning">{t('orders.correctPhotosUnsent')}</FormMessage>}
      <ActionRow>
        <ActionButton meaning="main" busy={busy || sending} disabled={disabled} onClick={onSave}>
          {t('orders.correctSave')}
        </ActionButton>
        <ActionButton meaning="other" disabled={sending} onClick={onClose}>
          {t('person.stopEdit')}
        </ActionButton>
      </ActionRow>
    </>
  );
}
