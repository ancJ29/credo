import {
  addDays,
  CANCEL_REASON_MAX,
  can,
  type Language,
  leftOf,
  mayTakePayment,
  NOTE_MAX,
  type Order,
  ORDER_BEHIND_DAYS,
  type OrderDoc,
  overOf,
  paidOf,
  type Payment,
  type PaymentMethod,
  paymentShown,
  paymentStateOf,
  paymentStateShown,
  readNumberText,
  type SavedOrder,
} from '@credo/shared';
import { Group, Stack, Text, TextInput } from '@mantine/core';
import { useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { Caption } from '../components/atoms/Caption';
import { SideSwitch } from '../components/atoms/SideSwitch';
import { Tag } from '../components/atoms/Tag';
import { Dialog } from '../components/organisms/Dialog';
import { SectionCard } from '../components/organisms/SectionCard';
import { putOrder } from '../copies';
import { TYPE } from '../design-system/tokens';
import { shownDay } from '../day';
import { newId } from '../ids';
import { plainNumberOf, useMoney } from '../number';
import type { PageProps } from '../page';
import { seesPrices } from '../sees';
import { usePhone } from '../usePhone';
import { useSave } from '../useSave';
import { DayBox } from './DayBox';
import { StepSays } from './StepSays';
import { NAME_MARK, NamedIn } from '../components/atoms/PersonName';
import { deliveryPathFor, staffPathFor } from './personPaths';

/** The tone of each payment state: red stays the urgent's and the late's. */
const TONE = { unpaid: 'brand', partial: 'warning', paid: 'success' } as const;

/** An order's payment state as a tag, for whoever sees the order (no sum in it): drawn on a confirmed or fulfilled order, or any holding a payment. */
export function PaymentTag({
  order,
}: {
  order: Pick<Order, 'state' | 'total' | 'payments' | 'paid'>;
}) {
  const { t } = useTranslation();
  if (!paymentStateShown(order)) return null;
  const state = paymentStateOf(order);
  return <Tag meaning={TONE[state]}>{t(`payments.state.${state}`)}</Tag>;
}

/** One payment as the section reads it: the day, how and how much, who recorded it (or the close that did), its note; a cancelled one struck and dimmed with who cancelled it. */
function PaymentRow({
  payment,
  user,
  onCancel,
}: {
  payment: Payment;
  /** Who reads: who took or cancelled it, and the delivery it closed from, are links for whoever may open them. */
  user: PageProps['user'];
  /** The press that cancels it; none where this person may not or it is cancelled already. */
  onCancel?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const { cancelled } = payment;
  return (
    <Stack gap={2} data-testid="payment">
      <Text
        {...TYPE.bodyStrong}
        td={cancelled ? 'line-through' : undefined}
        c={cancelled ? TYPE.caption.c : undefined}
      >
        {t('payments.row', {
          day: shownDay(payment.day, i18n.language as Language),
          method: t(`payments.${payment.method}`),
          amount: money(payment.amount),
        })}
      </Text>
      <Caption>
        {payment.from ? (
          <NamedIn
            quiet
            sentence={t('payments.fromClose', { number: NAME_MARK })}
            name={payment.from.number}
            to={deliveryPathFor(user, payment.from.id)}
          />
        ) : (
          <NamedIn
            quiet
            sentence={t('payments.byWho', { name: NAME_MARK })}
            name={payment.by.name}
            to={payment.by.id === null ? undefined : staffPathFor(user, payment.by.id)}
          />
        )}
      </Caption>
      {payment.note !== undefined && <Caption>{payment.note}</Caption>}
      {cancelled && (
        <Caption>
          <NamedIn
            quiet
            sentence={[
              t('payments.cancelledBy', { name: NAME_MARK }),
              ...(cancelled.reason === undefined ? [] : [cancelled.reason]),
            ].join(' · ')}
            name={cancelled.by.name}
            to={cancelled.by.id === null ? undefined : staffPathFor(user, cancelled.by.id)}
          />
        </Caption>
      )}
      {onCancel && (
        <Group>
          <ActionButton meaning="other" onClick={onCancel}>
            {t('payments.cancel')}
          </ActionButton>
        </Group>
      )}
    </Stack>
  );
}

/** The amount typed, whole đồng from 1 to what is left: none until it is one. */
const amountOf = (text: string, language: string, left: number) => {
  const read = readNumberText(text, language, { minus: false, decimals: 0 });
  return read.kind === 'number' && read.value >= 1 && read.value <= left ? read.value : null;
};

/** What a page draws of an order's payments: what was taken and what is left, and the press and the rows under it. */
export type PaymentsShown = { summary: string; body: ReactNode };

/** The section a phone's information draws them in. */
export function PaymentsSection({ summary, body }: PaymentsShown) {
  const { t } = useTranslation();
  const phone = usePhone();
  return (
    <SectionCard fold plain title={t('payments.title')} line={summary}>
      <Stack gap="xs">
        {!phone && <Text {...TYPE.bodyStrong}>{summary}</Text>}
        {body}
      </Stack>
    </SectionCard>
  );
}

const sectionOf = (shown: PaymentsShown | null) => shown && <PaymentsSection {...shown} />;

/**
 * The payments taken against an order, a section of its information: what was taken and what is left (what is left alone while nothing is taken; or what was taken over), a
 * row for each payment, and for whoever holds `payments.canEdit` "Ghi nhận thanh toán" while something is left, and on
 * each payment not cancelled "Hủy khoản thu". Drawn only to whoever sees prices, since it is all sums; the state's words
 * show to everyone in the head (`PaymentTag`). The window's payment gets its id at the first press, so a press again is
 * the same payment.
 * Given `children`, the page draws them its own way, and the windows stay held here whatever it draws, so that a turn of
 * the width keeps what was typed; `null` is given where there is nothing to draw.
 */
export function OrderPayments({
  page,
  doc,
  children = sectionOf,
}: {
  page: PageProps;
  doc: OrderDoc;
  children?: (shown: PaymentsShown | null) => ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const money = useMoney();
  const save = useSave<OrderDoc>(page);
  const cancelSave = useSave<OrderDoc>(page);
  const [open, setOpen] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [day, setDay] = useState<string | null>(null);
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [note, setNote] = useState('');
  const [cancelling, setCancelling] = useState<Payment | null>(null);
  const [reason, setReason] = useState('');
  const { record: order } = doc;
  if (!seesPrices(page.user) || !paymentShown(order)) return <>{children(null)}</>;
  const language = i18n.language;
  const left = leftOf(order);
  const over = overOf(order);
  const mayRecord = can(page.user, 'payments.canEdit');
  const mayTake = mayRecord && mayTakePayment(order) && left > 0;
  const today = page.today();
  const typed = amountOf(amount, language, left);
  const stored = (saved: SavedOrder) => putOrder(client, saved);
  const press = (paymentId: string) => {
    if (typed === null || day === null) return;
    void save
      .run(() =>
        page.api.recordPayment(order.id, {
          id: paymentId,
          amount: typed,
          day,
          method,
          ...(note.trim() === '' ? {} : { note: note.trim() }),
        }),
      )
      .then((done) => {
        if (!done) return;
        setOpen(null);
        if (done.doc) stored(done.doc);
      });
  };
  const cancelPress = (payment: Payment) => {
    void cancelSave
      .run(() =>
        page.api.cancelPayment(order.id, payment.id, {
          ...(reason.trim() === '' ? {} : { reason: reason.trim() }),
        }),
      )
      .then((done) => {
        if (!done) return;
        setCancelling(null);
        if (done.doc) stored(done.doc);
      });
  };
  const summary =
    order.state === 'cancelled'
      ? t('payments.cancelledOrder', { paid: money(paidOf(order)) })
      : over > 0
        ? t('payments.summaryOver', {
            paid: money(paidOf(order)),
            total: money(order.total),
            over: money(over),
          })
        : paidOf(order) === 0
          ? t('payments.left', { left: money(left) })
          : t('payments.summary', { paid: money(paidOf(order)), left: money(left) });
  const payments = order.payments ?? [];
  const body = (
    <>
      {mayTake && (
        <Group>
          <ActionButton
            meaning="other"
            onClick={() => {
              save.clear();
              setAmount(plainNumberOf(left, language));
              setDay(today);
              setMethod('cash');
              setNote('');
              setOpen(newId());
            }}
          >
            {t('payments.record')}
          </ActionButton>
        </Group>
      )}
      {payments.map((one) => (
        <PaymentRow
          key={one.id}
          payment={one}
          user={page.user}
          onCancel={
            mayRecord && !one.cancelled
              ? () => {
                  cancelSave.clear();
                  setReason('');
                  setCancelling(one);
                }
              : undefined
          }
        />
      ))}
    </>
  );
  return (
    <>
      {children({ summary, body })}
      {open !== null && (
        <Dialog
          opened
          onClose={() => setOpen(null)}
          title={t('payments.record')}
          subject={order.number}
          acts={{
            main: {
              label: t('payments.record'),
              onClick: () => press(open),
              disabled: typed === null || day === null,
              busy: save.busy,
            },
          }}
        >
          <Stack gap="sm">
            <TextInput
              label={t('payments.amount')}
              inputMode="numeric"
              autoComplete="off"
              value={amount}
              error={typed === null ? t('payments.amountBad', { left: money(left) }) : undefined}
              onChange={(event) => setAmount(event.currentTarget.value)}
            />
            <DayBox
              label={t('payments.day')}
              minDate={addDays(today, -ORDER_BEHIND_DAYS)}
              maxDate={today}
              value={day}
              onChange={(next) => setDay(next)}
            />
            <SideSwitch
              label={t('payments.method')}
              value={method}
              sides={[
                { value: 'cash', label: t('payments.cash') },
                { value: 'transfer', label: t('payments.transfer') },
              ]}
              onChange={(next) => setMethod(next as PaymentMethod)}
            />
            <TextInput
              label={t('payments.note')}
              autoComplete="off"
              maxLength={NOTE_MAX}
              value={note}
              onChange={(event) => setNote(event.currentTarget.value)}
            />
            <StepSays
              save={save}
              failed={t('payments.failed')}
              forbidden={t('payments.forbidden')}
              words={{ conflict: t('payments.conflict'), reload: t('payments.reload') }}
              onClose={() => setOpen(null)}
            />
          </Stack>
        </Dialog>
      )}
      {cancelling !== null && (
        <Dialog
          opened
          onClose={() => setCancelling(null)}
          title={t('payments.cancel')}
          subject={order.number}
          acts={{
            main: {
              label: t('payments.cancelConfirm'),
              onClick: () => cancelPress(cancelling),
              busy: cancelSave.busy,
            },
            danger: true,
          }}
        >
          <Stack gap="sm">
            <TextInput
              label={t('payments.cancelReason')}
              autoComplete="off"
              maxLength={CANCEL_REASON_MAX}
              value={reason}
              onChange={(event) => setReason(event.currentTarget.value)}
            />
            <StepSays
              save={cancelSave}
              failed={t('payments.cancelFailed')}
              forbidden={t('payments.forbidden')}
              words={{ conflict: t('payments.conflict'), reload: t('payments.reload') }}
              onClose={() => setCancelling(null)}
            />
          </Stack>
        </Dialog>
      )}
    </>
  );
}
