import {
  type FlowColour,
  newFiledId,
  type OrderDoc,
  type OrderLine,
  restOf,
  type SavedOrder,
} from '@credo/shared';
import { Stack } from '@mantine/core';
import { IconPhone, IconRepeat, IconTruck } from '@tabler/icons-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError, type OrderResult } from '../api';
import { newId } from '../ids';
import { ActionButton } from '../components/atoms/ActionButton';
import { type QuickAct, QuickActs } from '../components/atoms/QuickActs';
import { Dialog } from '../components/organisms/Dialog';
import { SaveMessage } from '../components/organisms/SaveMessage';
import { Loaded } from '../frame/Loaded';
import { ICON_SIZES } from '../design-system/tokens';
import { failedWords } from '../failedWords';
import { usePressActs, usePressColours } from '../flow';
import { type PageProps } from '../page';
import { callHref } from '../staffNames';
import { usePhone } from '../usePhone';
import { type Outcome, useSave } from '../useSave';
import {
  CancelPanel,
  ConfirmPanel,
  hasParts,
  neverGiven,
  orderReasons,
  type SendChoice,
  SendForm,
  type SendLines,
  SendPanel,
  useSendBoxes,
} from './OrderParts';

/** What the page tells after a step that went through. */
export type Done = 'confirmed' | 'confirmedAlone' | 'sent' | 'cancelled';

/** The steps an order's page takes, one at a time: what a step that sends or cancels asks of the api, and what the page says when it goes through. Held by the page, since the page draws the steps' card or dialog by its width and a failed step's message and its busy must outlive that. */
export function useSteps(page: PageProps, onDoc: (saved: SavedOrder, done: Done) => void) {
  // A send's busy and message are kept apart from a cancel's: on a phone the send's are the dialog's and the
  // cancel's are the page's danger row's, and neither shows the other's.
  const sending = useSave<OrderDoc>(page);
  const cancelling = useSave<OrderDoc>(page);

  async function run(save: typeof sending.run, call: () => Promise<OrderResult>, done: Done) {
    const result = await save(call);
    if (result) onDoc(result.doc, done);
  }
  /** The delivery's own id, made at the first press from this device's date, over the version of the order it was
   * pressed on, and sent at every press over that version: a press again after a lost answer is the same delivery,
   * found on its first day. Dropped when the server refused it or the order moved (a delivery made and then cancelled
   * keeps its id for good, so a send again makes a new one), so the next press makes it anew from the date as it stands. */
  const made = useRef<{ id: string; over: string } | null>(null);
  const send =
    (doc: OrderDoc, confirming: boolean) => (driverId: string, day: string, lines?: SendLines) =>
      void run(
        sending.run,
        async () => {
          if (made.current?.over !== doc.v) {
            made.current = { id: newFiledId('deliveries', page.today(), newId()), over: doc.v };
          }
          const request = {
            id: made.current.id,
            version: doc.v,
            driverId,
            day,
            ...(lines === undefined ? {} : { lines }),
          };
          const result = await (
            confirming
              ? page.api.confirmOrder(doc.record.id, request)
              : page.api.sendOrder(doc.record.id, request)
          ).catch((error: unknown) => {
            if (error instanceof ApiError && error.status === 400) made.current = null;
            throw error;
          });
          if (result.kind === 'conflict') made.current = null;
          return result;
        },
        confirming ? 'confirmed' : 'sent',
      );
  /** A draft confirmed with no driver and no day, for a company that confirms first. */
  const confirmAlone = (doc: OrderDoc) => () =>
    void run(
      sending.run,
      () => page.api.confirmOrder(doc.record.id, { version: doc.v }),
      'confirmedAlone',
    );
  const cancel = (doc: OrderDoc) => (reason?: string) =>
    void run(
      cancelling.run,
      () => page.api.cancelOrder(doc.record.id, { version: doc.v, reason }),
      'cancelled',
    );
  // A refusal is said by the page itself (`refusal`): a 403 makes the app read the person again, so the right
  // that was refused may be gone and with it the card or dialog that held the step. The step's own block
  // and dialog say every other outcome.
  const calm = <T extends { outcome: Outcome<OrderDoc> }>(step: T): T => ({
    ...step,
    outcome: step.outcome?.kind === 'forbidden' ? null : step.outcome,
  });
  const quietSending = calm(sending);
  const quietCancelling = calm(cancelling);
  return {
    sending: quietSending,
    cancelling: quietCancelling,
    refusal:
      sending.outcome?.kind === 'forbidden'
        ? ('orders.sendForbidden' as const)
        : cancelling.outcome?.kind === 'forbidden'
          ? ('orders.cancelOrderForbidden' as const)
          : null,
    // from 768 one card reads both: it is busy while either runs and says the one that failed
    busy: sending.busy || cancelling.busy,
    outcome: quietSending.outcome ?? quietCancelling.outcome,
    send,
    confirmAlone,
    cancel,
    clearSend: sending.clear,
    clear: () => {
      sending.clear();
      cancelling.clear();
    },
  };
}
export type Steps = ReturnType<typeof useSteps>;

/** What a step left, over its button: failed (a deleted record named), not allowed, or over someone else's newer
 * order, which its press shows. */
function StepSays({
  outcome,
  forbidden,
  onTheirs,
}: {
  outcome: Outcome<OrderDoc>;
  forbidden: string;
  onTheirs: (current: OrderDoc) => void;
}) {
  const { t } = useTranslation();
  const detail = outcome?.kind === 'failed' ? outcome.detail : null;
  return (
    <SaveMessage
      outcome={outcome?.kind ?? null}
      words={{
        failed: failedWords(t, t('orders.stepFailed'), detail),
        forbidden,
        conflict: t('orders.conflict'),
        reload: t('orders.showTheirs'),
      }}
      onReload={() => outcome?.kind === 'conflict' && onTheirs(outcome.current!)}
    />
  );
}

/** The steps an order offers, by its state: a draft is confirmed or cancelled, a confirmed order
 * whose request is gone is sent again, and one that is confirmed is cancelled with its request. On a
 * phone the cancel alone is drawn here (the danger row at the page's end); the other steps are the
 * quick acts' (`OrderQuick`). */
export function OrderActions({
  page,
  doc,
  steps,
  choice,
  unsaved,
  confirmFirst,
  mayEdit,
  mayCancel,
  plain = false,
  onTheirs,
}: {
  page: PageProps;
  doc: OrderDoc;
  steps: Steps;
  choice: SendChoice;
  /** The page draws another filled button (an open form's save): the send is plain beside it. */
  plain?: boolean;
  /** The form holds changes not saved yet: a confirm would send the version read. */
  unsaved: boolean;
  /** The company confirms first: a draft is confirmed with no driver and day. */
  confirmFirst: boolean;
  /** Whoever changes orders: the confirm and the send again are drawn only then. */
  mayEdit: boolean;
  /** Whoever cancels orders: the cancel is drawn only then. */
  mayCancel: boolean;
  onTheirs: (current: OrderDoc) => void;
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  const actOf = usePressActs(page);
  const confirmAct = actOf('order', 'confirm');
  const cancelAct = actOf('order', 'cancel');
  const colourOf = usePressColours(page);
  const confirmColour = colourOf('order', 'confirm');
  const { record: order } = doc;
  const { send, confirmAlone, cancel } = steps;
  const rest = restOf(order);
  const resting = hasParts(order);
  // a phone's block under the quick acts is the cancel's alone; the send's is its dialog's
  const { busy, outcome } = phone ? steps.cancelling : steps;

  return (
    <Stack gap="lg">
      <StepSays
        outcome={outcome}
        forbidden={t('orders.cancelOrderForbidden')}
        onTheirs={onTheirs}
      />
      {mayEdit && !phone && order.state === 'draft' && confirmFirst && (
        <ConfirmPanel
          title={confirmAct ?? t('orders.confirmAlone')}
          submit={confirmAct ?? t('orders.confirmAlone')}
          colour={confirmColour}
          disabled={unsaved}
          hint={unsaved ? t('orders.saveFirst') : undefined}
          busy={busy}
          onConfirm={confirmAlone(doc)}
        />
      )}
      {mayEdit && !phone && order.state === 'draft' && !confirmFirst && (
        <SendPanel
          page={page}
          title={confirmAct ?? t('orders.confirm')}
          submit={t('orders.confirmSubmit')}
          colour={confirmColour}
          minDay={order.day}
          disabled={unsaved}
          hint={unsaved ? t('orders.saveFirst') : undefined}
          busy={busy}
          choice={choice}
          rest={rest}
          onSend={send(doc, true)}
        />
      )}
      {mayEdit && !phone && order.state === 'confirmed' && order.request === null && (
        <SendPanel
          page={page}
          title={t(
            resting ? 'orders.giveRest' : neverGiven(order) ? 'orders.confirm' : 'orders.sendAgain',
          )}
          submit={t(neverGiven(order) ? 'orders.confirmSubmit' : 'orders.sendAgainSubmit')}
          minDay={order.day}
          disabled={false}
          busy={busy}
          choice={choice}
          rest={rest}
          plain={plain}
          onSend={send(doc, false)}
        />
      )}
      {mayCancel && resting && order.request === null && order.returning !== true && (
        <CancelPanel
          title={t('orders.cancelRest')}
          text={t('orders.cancelRestText')}
          confirm={t('orders.cancelRest')}
          busy={busy}
          onCancel={cancel(doc)}
        />
      )}
      {mayCancel && !resting && (
        <CancelPanel
          title={cancelAct ?? t('orders.cancelOrder')}
          text={t(order.request ? 'orders.cancelOrderSentText' : 'orders.cancelOrderText')}
          confirm={
            cancelAct === undefined
              ? t('orders.cancelOrderConfirm', { number: order.number })
              : t('orders.actOn', { act: cancelAct, number: order.number })
          }
          busy={busy}
          reasons={orderReasons(t)}
          colour={colourOf('order', 'cancel')}
          onCancel={cancel(doc)}
        />
      )}
    </Stack>
  );
}

/** A step's boxes in a full-screen dialog: the driver and the day, the step's outcome inside it, its main at the foot. */
function SendDialog({
  page,
  title,
  submit,
  minDay,
  busy,
  outcome,
  choice,
  rest,
  colour,
  onSend,
  onTheirs,
  onClose,
}: {
  page: PageProps;
  title: string;
  submit: string;
  /** The colour the company gave the confirm's button, where this dialog is the confirm's; none keeps the page's look. */
  colour?: FlowColour;
  minDay: string;
  choice: SendChoice;
  /** What of the order is left to deliver, for the give's boxes of a part; none draws none. */
  rest?: readonly OrderLine[];
  busy: boolean;
  outcome: Outcome<OrderDoc>;
  onSend: (driverId: string, day: string, lines?: SendLines) => void;
  onTheirs: (current: OrderDoc) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const boxes = useSendBoxes(page, minDay, false, choice, rest);
  const { loaded, drivers, driverId, day, ready, give } = boxes;
  // Decided once, as the boxes are first ready: wherever "Giao" can be pressed at the opening (the driver held or chosen) the window opens on it, not on a box whose list would open over the day. Never again: a later change would move the focus under her hands (and `Dialog` keeps to it).
  const [mainFirst, setMainFirst] = useState<boolean | null>(null);
  if (mainFirst === null && ready) setMainFirst(true);
  return (
    <Dialog
      opened
      onClose={onClose}
      title={title}
      mainFirst={mainFirst === true}
      hold={choice.adding !== null}
      acts={
        drivers.length > 0
          ? {
              main: {
                label: submit,
                onClick: () => ready && onSend(driverId, day, give?.lines),
                disabled: !ready,
                busy,
                colour,
              },
            }
          : undefined
      }
    >
      <Loaded status={loaded.status} onRetry={loaded.reload}>
        <SendForm {...boxes} />
      </Loaded>
      <StepSays outcome={outcome} forbidden={t('orders.sendForbidden')} onTheirs={onTheirs} />
    </Dialog>
  );
}

/** A phone's quick acts under the order's card: the call where the customer's number is held, and for whoever may edit (`may`) the step the state allows, which opens its dialog: Confirm on a draft that is read (not while it is edited), Send again on a confirmed order whose request is gone. */
export function OrderQuick({
  page,
  doc,
  may,
  confirmFirst,
  steps,
  choice,
  filled = false,
  onTheirs,
}: {
  page: PageProps;
  doc: OrderDoc;
  may: boolean;
  /** The page's main act is this step (the confirm or the send): it is drawn as the page's one filled, full-width button above the row, and left out of it. */
  filled?: boolean;
  /** The company confirms first: a draft is confirmed with one press, no driver and day. */
  confirmFirst: boolean;
  steps: Steps;
  choice: SendChoice;
  onTheirs: (current: OrderDoc) => void;
}) {
  const { t } = useTranslation();
  const confirmAct = usePressActs(page)('order', 'confirm');
  const confirmColour = usePressColours(page)('order', 'confirm');
  const [asking, setAsking] = useState(false);
  const { send, confirmAlone, clearSend } = steps;
  const { busy, outcome } = steps.sending;
  const { record: order } = doc;
  const number = order.customer.extra['phone'];
  const call = typeof number === 'string' ? callHref(number) : undefined;
  const confirming = order.state === 'draft';
  const alone = confirming && confirmFirst;
  // a confirmed order never given is given as a first send reads: "Giao đơn này"
  const first = confirming || neverGiven(order);
  const step =
    may && (confirming || (order.state === 'confirmed' && order.request === null))
      ? {
          key: confirming ? 'confirm' : 'send',
          // the confirm of a draft says the act the company named for it; a send of a confirmed order says credo's words
          label:
            confirming && confirmAct !== undefined
              ? confirmAct
              : t(
                  alone
                    ? 'orders.confirmAlone'
                    : hasParts(order)
                      ? 'orders.giveRest'
                      : first
                        ? 'orders.confirm'
                        : 'orders.sendAgain',
                ),
          submit: t(first ? 'orders.confirmSubmit' : 'orders.sendAgainSubmit'),
          // the colour belongs to the confirm of a draft alone: the sends keep the page's look
          colour: confirming ? confirmColour : undefined,
        }
      : null;
  const main = filled && step !== null;
  const press = alone ? confirmAlone(doc) : () => setAsking(true);
  const acts: QuickAct[] = [
    ...(call
      ? [
          {
            key: 'call',
            label: t('staff.call'),
            icon: <IconPhone size={ICON_SIZES.button} />,
            href: call,
          },
        ]
      : []),
    ...(step && !main
      ? [
          {
            key: step.key,
            label: step.label,
            icon: first ? (
              <IconTruck size={ICON_SIZES.button} />
            ) : (
              <IconRepeat size={ICON_SIZES.button} />
            ),
            onClick: press,
            colour: step.colour,
          },
        ]
      : []),
  ];
  if (acts.length === 0 && !main) return null;
  return (
    <>
      {main && (
        <ActionButton meaning="main" wide actColour={step.colour} onClick={press}>
          {step.label}
        </ActionButton>
      )}
      {acts.length > 0 && <QuickActs label={t('orders.acts')} acts={acts} />}
      {step && asking && !alone && (
        <SendDialog
          page={page}
          title={step.label}
          submit={step.submit}
          minDay={order.day}
          busy={busy}
          outcome={outcome}
          choice={choice}
          rest={restOf(order)}
          colour={step.colour}
          onSend={send(doc, confirming)}
          onTheirs={(current) => {
            setAsking(false);
            clearSend();
            onTheirs(current);
          }}
          onClose={() => {
            setAsking(false);
            clearSend();
          }}
        />
      )}
    </>
  );
}
