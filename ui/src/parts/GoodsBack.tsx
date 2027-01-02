import { can, type OrderDoc, type SavedOrder } from '@credo/shared';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormMessage } from '../components/molecules/FormMessage';
import type { PageProps } from '../page';
import { useSave } from '../useSave';
import { StepSays } from './StepSays';

/** Whether "Đã nhận lại hàng" is drawn to this viewer: the order's goods are on their way back and she may count stock. */
export const mayReceiveBack = (page: PageProps, doc: OrderDoc) =>
  doc.record.returning === true && can(page.user, 'products.canEdit');

/** "Đã nhận lại hàng" as the order's page holds it, for whoever may count stock: its press, over the version read,
 * and what it was refused with, said while the page shows that version. The press changes the order in place; the goods
 * then count again at the order's status. */
export function useGoodsBack(
  page: PageProps,
  doc: OrderDoc | null,
  onDone: (saved: SavedOrder) => void,
  onTheirs: (current: OrderDoc) => void,
) {
  const { t } = useTranslation();
  const save = useSave<OrderDoc>(page);
  // the version the last press was made over
  const [over, setOver] = useState<string>();
  return {
    busy: save.busy,
    press:
      doc && mayReceiveBack(page, doc)
        ? () => {
            setOver(doc.v);
            void save
              .run(() => page.api.receiveOrderBack(doc.record.id, { version: doc.v }))
              .then((done) => done?.doc && onDone(done.doc));
          }
        : undefined,
    says: over !== undefined && over === doc?.v && (
      <StepSays
        save={save}
        failed={t('orders.receivedBackFailed')}
        forbidden={t('orders.receivedBackForbidden')}
        onTheirs={onTheirs}
      />
    ),
  };
}

/** The line on an order whose goods left the warehouse and are on their way back (its delivery or the order was
 * cancelled while they were out): drawn to everybody who reads the order, with `act` under it where the page draws the
 * press here. */
export function GoodsBack({ doc, act }: { doc: OrderDoc; act?: ReactNode }) {
  const { t } = useTranslation();
  if (doc.record.returning !== true) return null;
  return (
    <FormMessage kind="warning" standing act={act}>
      {t('orders.returning')}
    </FormMessage>
  );
}
