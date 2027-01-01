import {
  DAY_CLOSED,
  goneOf,
  LIST_FULL,
  PAGE_BEHIND,
  WRONG_DATE,
  ORDER_DATE_REFUSED,
  DELIVER_DATE_REFUSED,
  PICKS_REFUSED,
  PHOTOS_UNSENT,
  NO_LINES_REFUSED,
  UNNAMED_REFUSED,
  MEMOS_OFF,
  MEMOS_FULL,
  MEMO_LATE,
} from '@credo/shared';
import type { TFunction } from 'i18next';

/** The words of a failed save, step, add or import: what the BFF's refusal marked, said as what it is (the
 * list is full; a customer or a product the lists no longer hold, and what to do); else the general failure. */
export function failedWords(t: TFunction, general: string, detail: string | null | undefined) {
  if (detail === PAGE_BEHIND) return t('newVersion.failed');
  if (detail === LIST_FULL) return t('lists.full');
  if (detail === WRONG_DATE) return t('orders.wrongDate');
  if (detail === ORDER_DATE_REFUSED) return t('orders.orderDateRefused');
  if (detail === DELIVER_DATE_REFUSED) return t('orders.deliverDateRefused');
  if (detail === PICKS_REFUSED) return t('orders.picksRefused');
  if (detail === PHOTOS_UNSENT) return t('orders.photosNotArrived');
  if (detail === NO_LINES_REFUSED) return t('orders.noLinesRefused');
  if (detail === UNNAMED_REFUSED) return t('orders.walkInNameNeeded');
  if (detail === MEMOS_OFF) return t('memos.off');
  if (detail === MEMOS_FULL) return t('memos.full');
  if (detail === MEMO_LATE) return t('memos.late');
  if (detail === DAY_CLOSED) return t('orders.moveClosed');
  const gone = goneOf(detail);
  if (gone === null) return general;
  if (gone.kind === 'customer') return t('orders.customerGone');
  if (gone.kind === 'unpriced') {
    return gone.code === null
      ? t('orders.lineUnpriced')
      : t('orders.productUnpriced', { code: gone.code });
  }
  return gone.code === null ? t('orders.lineGone') : t('orders.productGone', { code: gone.code });
}
