import {
  addDays,
  type Language,
  ORDER_AHEAD_DAYS,
  ORDER_BEHIND_DAYS,
  SEND_AHEAD_DAYS,
} from '@credo/shared';
import { SimpleGrid, Stack } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { SettingSwitch } from '../components/atoms/SettingSwitch';
import { WIDTHS } from '../design-system/tokens';
import { usePhone } from '../usePhone';
import { DayPick } from './DayPick';
import { dayRange } from './orderFormState';

/** The order form's two day boxes, stacked on a phone, side by side from 768, and under them a new order's "Đơn gấp"
 * switch (`onUrgent` left out, none). */
export function OrderFormDays({
  madeDay,
  orderedOn,
  onOrderedOn,
  orderedReady,
  deliverOn,
  onDeliverOn,
  deliverReady,
  urgent,
  onUrgent,
  mayHaveNoDay,
}: {
  /** The day the order is typed in. */
  madeDay: string;
  /** '' while the box is cleared. */
  orderedOn: string;
  onOrderedOn: (day: string) => void;
  orderedReady: boolean;
  /** '' for no planned day. */
  deliverOn: string;
  onDeliverOn: (day: string) => void;
  deliverReady: boolean;
  urgent: boolean;
  onUrgent: ((on: boolean) => void) | undefined;
  /** "Chưa hẹn" is offered as an answer for the delivery day. */
  mayHaveNoDay?: boolean | undefined;
}) {
  const { t, i18n } = useTranslation();
  const phone = usePhone();
  /** A day box's refusal, with the first and the last day it takes. */
  const range = (key: 'orders.orderDateRange' | 'orders.deliverDateRange') =>
    t(key, dayRange(key, madeDay, orderedOn, i18n.language as Language));
  const orderedBox = (
    <DayPick
      offer="ordered"
      label={t('orders.day')}
      w="100%"
      maw={WIDTHS.field}
      minDate={addDays(madeDay, -ORDER_BEHIND_DAYS)}
      maxDate={addDays(madeDay, ORDER_AHEAD_DAYS)}
      value={orderedOn || null}
      onChange={(next) => onOrderedOn(next ?? '')}
      needed={t('orders.orderDateNeeded')}
      error={orderedOn !== '' && !orderedReady ? range('orders.orderDateRange') : undefined}
    />
  );
  const deliverBox = (
    <DayPick
      offer="delivery"
      label={t('orders.deliverOn')}
      w="100%"
      maw={WIDTHS.field}
      clearable
      undated={mayHaveNoDay ? t('fields.dayNone') : undefined}
      minDate={orderedOn || madeDay}
      maxDate={addDays(madeDay, SEND_AHEAD_DAYS)}
      value={deliverOn || null}
      onChange={(next) => onDeliverOn(next ?? '')}
      error={deliverReady ? undefined : range('orders.deliverDateRange')}
    />
  );
  const urgentSwitch = onUrgent && (
    <SettingSwitch
      label={t('orders.urgentSwitch')}
      start={phone}
      checked={urgent}
      onChange={onUrgent}
    />
  );
  return phone ? (
    <Stack gap="md">
      {orderedBox}
      {deliverBox}
      {urgentSwitch}
    </Stack>
  ) : (
    <Stack gap="md">
      <SimpleGrid cols={2}>
        {orderedBox}
        {deliverBox}
      </SimpleGrid>
      {urgentSwitch}
    </Stack>
  );
}
