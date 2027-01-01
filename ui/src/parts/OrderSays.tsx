import {
  orderOpen,
  type DeliveryRequest,
  type Language,
  type Order,
  type Outside,
} from '@credo/shared';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { NoteMark } from '../components/atoms/NoteMark';
import { Tag } from '../components/atoms/Tag';
import type { FieldAct } from '../components/molecules/DetailField';
import { dayOf, minuteOf } from '../day';
import { heldDays } from '../deliveryMarks';
import { orderIsLate } from '../orderFilter';
import type { PageProps } from '../page';
import { PaymentTag } from './OrderPayments';

/* What an order's page and its quick view both say of it. */

/** The marks beside an order's state: "Quá hạn" where the company counts what it owes (`owedLate`), "Gấp",
 * "Giữ N ngày" and the payment state. */
export function OrderMarks({ order, page }: { order: Order; page: PageProps }) {
  const { t } = useTranslation();
  const today = page.today();
  const held = heldDays(order, today);
  return (
    <>
      {page.owedLate && orderIsLate(order, today, true) && <NoteMark kind="late" />}
      {order.urgent === true && orderOpen(order) && <NoteMark kind="urgent" />}
      {held ? <Tag meaning="warning">{t('orders.heldDays', { count: held })}</Tag> : null}
      <PaymentTag order={order} />
    </>
  );
}

/** A value's change, a pencil beside it, where it is given. */
const pencil = (words: string, onPress: (() => void) | undefined): { act?: FieldAct } =>
  onPress ? { act: { words, onPress, pencil: true } } : {};

/** The carrier and its tracking code. A code not there yet is said to whoever may add it, and to nobody else. */
export function carrierFacts(
  t: TFunction,
  outside: Extract<Outside, { how: 'carrier' }>,
  onMend: ((field: 'carrier' | 'code') => void) | undefined,
) {
  const carrier = {
    key: 'carrier',
    label: t('orders.outsideCarrierName'),
    value: outside.carrier,
    ...pencil(t('orders.changeCarrier'), onMend && (() => onMend('carrier'))),
  };
  if (outside.code === undefined && !onMend) return [carrier];
  const code = {
    key: 'code',
    label: t('orders.outsideCode'),
    value: outside.code ?? t('orders.noCode'),
    ...pencil(t('orders.changeCode'), onMend && (() => onMend('code'))),
  };
  return [carrier, code];
}

/** The delivery's day: the planned one, or once delivered the day it was, under the delivery note's word. */
export function deliveryDayFact(
  t: TFunction,
  language: Language,
  order: Order,
  note: DeliveryRequest | undefined,
  planned: string,
  onMoveDay: (() => void) | undefined,
) {
  const done = order.state === 'fulfilled';
  const at = done ? note?.deliveredAt : undefined;
  return {
    label: t(done ? 'orders.noteDay' : 'orders.deliverOn'),
    value: at === undefined ? planned : `${minuteOf(at, language)} · ${dayOf(at, language)}`,
    ...pencil(t('orders.moveDay'), onMoveDay),
  };
}

/** How many of an order's lines came back from its customer. */
export const returnedLines = (order: Order) =>
  (order.returns ?? []).reduce((sum, { lines }) => sum + lines.length, 0);
