import { can, type OrderDoc, type SavedOrder } from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { FormMessage } from '../components/molecules/FormMessage';
import { SaveMessage } from '../components/organisms/SaveMessage';
import type { PageProps } from '../page';
import { useSave } from '../useSave';

/** Whether "Đã nhận lại hàng" is drawn to this viewer: the order's goods are on their way back and she may count stock. */
export const mayReceiveBack = (page: PageProps, doc: OrderDoc) =>
  doc.record.returning === true && can(page.user, 'products.canEdit');

/**
 * The line on an order whose goods left the warehouse and are on their way back (its delivery or the order was
 * cancelled while they were out): drawn to everybody who reads the order, with "Đã nhận lại hàng" for whoever may count stock.
 * The press changes the order in place; the goods then count again at the order's status.
 */
export function GoodsBack({
  page,
  doc,
  filled,
  onDone,
  onTheirs,
}: {
  page: PageProps;
  doc: OrderDoc;
  /** The page draws no other main act: "Đã nhận lại hàng" is then its filled button. */
  filled: boolean;
  onDone: (saved: SavedOrder) => void;
  onTheirs: (current: OrderDoc) => void;
}) {
  const { t } = useTranslation();
  const save = useSave<OrderDoc>(page);
  if (doc.record.returning !== true) return null;
  const { outcome } = save;
  return (
    <>
      <FormMessage
        kind="warning"
        standing
        act={
          mayReceiveBack(page, doc) ? (
            <ActionButton
              meaning={filled ? 'main' : 'other'}
              busy={save.busy}
              onClick={() =>
                void save
                  .run(() => page.api.receiveOrderBack(doc.record.id, { version: doc.v }))
                  .then((done) => done && onDone(done.doc))
              }
            >
              {t('orders.receivedBack')}
            </ActionButton>
          ) : undefined
        }
      >
        {t('orders.returning')}
      </FormMessage>
      <SaveMessage
        outcome={outcome?.kind ?? null}
        words={{
          failed: t('orders.receivedBackFailed'),
          forbidden: t('orders.receivedBackForbidden'),
          conflict: t('orders.conflict'),
          reload: t('orders.showTheirs'),
        }}
        onReload={() =>
          outcome?.kind === 'conflict' && outcome.current && onTheirs(outcome.current)
        }
      />
    </>
  );
}
