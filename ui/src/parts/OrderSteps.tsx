import {
  can,
  FLOW_KINDS,
  type Language,
  mayReopen,
  newFiledId,
  orderDayOf,
  type OrderDoc,
  type OrderCustomer,
  type OrderLine,
  restOf,
  type SavedOrder,
} from '@credo/shared';
import { Stack } from '@mantine/core';
import { type ReactNode, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError, type OrderResult } from '../api';
import { newId } from '../ids';
import type { RowAct, RowTake } from '../components/molecules/MoveRow';
import { BottomBar } from '../components/organisms/BottomBar';
import { Dialog } from '../components/organisms/Dialog';
import { SaveMessage } from '../components/organisms/SaveMessage';
import { Loaded } from '../frame/Loaded';
import { failedWords } from '../failedWords';
import {
  nextMoveFor,
  useFlow,
  useGiveAct,
  usePressActs,
  usePressColours,
  usePressIcons,
  useStateWord,
  useStatusWords,
} from '../flow';
import { ActionButton } from '../components/atoms/ActionButton';
import { STATUS_COLOUR } from '../components/atoms/StatusBadge';
import { flowIconNode, ICON_SIZES, PRESS_QUERY } from '../design-system/tokens';
import { useMatches } from '../useMatches';
import { usePhone } from '../usePhone';
import { StatusNote } from './OrderHead';
import { type useOutside } from './OrderOutside';
import { IconSend } from '@tabler/icons-react';
import { type PageProps } from '../page';
import { callHref } from '../staffNames';
import { type Outcome, useSave } from '../useSave';
import { movesFor } from '../sees';
import { OrderMoves } from './StatusMoves';
import {
  CancelAsk,
  hasParts,
  neverGiven,
  orderReasons,
  type SendChoice,
  SendForm,
  type SendLines,
  type SendPlace,
  useSendBoxes,
} from './OrderParts';

/** What the page tells after a step that went through. */
export type Done = 'given' | 'confirmedAlone' | 'sent' | 'cancelled' | 'reopened';

/** The steps an order's page takes, one at a time: what a step that sends or cancels asks of the api, and what the page says when it goes through. Held by the page, since the page draws the steps' card or dialog by its width and a failed step's message and its busy must outlive that. */
export function useSteps(page: PageProps, onDoc: (saved: SavedOrder, done: Done) => void) {
  // A send's busy and message are kept apart from a cancel's: on a phone the send's are the dialog's and the
  // cancel's are the page's danger row's, and neither shows the other's.
  const sending = useSave<OrderDoc>(page);
  const cancelling = useSave<OrderDoc>(page);
  const reopening = useSave<OrderDoc>(page);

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
    (doc: OrderDoc, confirming: boolean) =>
    (driverId: string, day: string, lines?: SendLines, place?: SendPlace) => {
      // "again" only where the order had a note before this press (a live one is not sent over): a dropped one or a
      // delivered part. Read on the order as it stands now, never on the answer.
      const again = doc.record.dropped !== undefined || hasParts(doc.record);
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
            ...(place === undefined ? {} : { place }),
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
        again ? 'sent' : 'given',
      );
    };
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
  /** A confirmed order taken back to draft; its waiting delivery is cancelled with it. */
  const reopen = (doc: OrderDoc) => () =>
    void run(
      reopening.run,
      () => page.api.reopenOrder(doc.record.id, { version: doc.v }),
      'reopened',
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
  const quietReopening = calm(reopening);
  return {
    sending: quietSending,
    cancelling: quietCancelling,
    reopening: quietReopening,
    refusal:
      sending.outcome?.kind === 'forbidden'
        ? ('orders.sendForbidden' as const)
        : cancelling.outcome?.kind === 'forbidden'
          ? ('orders.cancelOrderForbidden' as const)
          : reopening.outcome?.kind === 'forbidden'
            ? ('orders.reopenForbidden' as const)
            : null,
    // from 768 one card reads both: it is busy while either runs and says the one that failed
    busy: sending.busy || cancelling.busy || reopening.busy,
    outcome: quietSending.outcome ?? quietCancelling.outcome ?? quietReopening.outcome,
    send,
    confirmAlone,
    cancel,
    reopen,
    clearSend: sending.clear,
    clear: () => {
      sending.clear();
      cancelling.clear();
      reopening.clear();
    },
  };
}
/** Whether the order page's main press on a draft is the plain confirm, which this person may make: the company confirms first and the person may change orders. The page and a new order's "Lưu" read it alike. */
export function useConfirmsAlone(page: PageProps): boolean {
  const words = useStatusWords(page);
  return can(page.user, 'orders.canEdit') && words.flow.kinds['order']?.confirmFirst === true;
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

/** The act that takes a confirmed order back to draft, for the page's "⋯" menu (its press is `reopenPressed` of `OrderStatusRow`, whose confirm window it opens); none where it may not be offered. */
export function useReopenAct(
  page: PageProps,
  doc: OrderDoc | null,
  mayEdit: boolean,
): { word: string; icon: ReactNode } | undefined {
  const { t } = useTranslation();
  const actOf = usePressActs(page);
  const iconOf = usePressIcons(page);
  if (doc === null || !mayEdit || !mayReopen(doc.record)) return undefined;
  return {
    word: actOf('order', 'reopen') ?? t('flow.button.order.reopen'),
    // The reopen brings an order to `draft`, a stage's own status: `statusIcon` always has an icon for it (`STAGE_LOOKS`).
    icon: flowIconNode(iconOf('order', 'reopen')!, ICON_SIZES.button),
  };
}

/** The window of a press that asks first: the give's, the cancel's or the reopen's; none is closed. */
export type Asking = 'give' | 'cancel' | 'reopen' | null;

/** An order's status buttons in one row, where the legacy app puts them: the main act filled (the confirm of a draft, the give of a confirmed order whose delivery is gone, else the company's next move), the company's moves, the give again or of the rest, and last the take-away in red (the rest's cancel, or the order's), each for whoever may. The confirm and the give open one dialog for the driver and the day, at every width; a company that confirms first confirms at once. The cancel's question is `CancelAsk`. */
export function OrderStatusRow({
  page,
  doc,
  steps,
  choice,
  unsaved,
  confirmFirst,
  mayEdit,
  mayCancel,
  urgent,
  outside,
  plain = false,
  filled,
  part = 'row',
  asking,
  onAsk,
  onDone,
  onTheirs,
}: {
  page: PageProps;
  doc: OrderDoc;
  steps: Steps;
  choice: SendChoice;
  /** The page draws another filled button (an open correction): the confirm and the give are plain beside it. */
  plain?: boolean;
  /** The page draws no other main act: the company's next move is the row's filled button. */
  filled: boolean;
  /** The page holds changes not saved yet: a confirm would send the version read. */
  unsaved: boolean;
  /** The company confirms first: a draft is confirmed with no driver and day. */
  confirmFirst: boolean;
  /** Whoever changes orders: the confirm and the give are drawn only then. */
  mayEdit: boolean;
  /** Whoever cancels orders: the cancel is drawn only then. */
  mayCancel: boolean;
  /** The press that marks the order urgent or takes the mark off, plain, after the give and the reopen; none draws none (a phone has it in the "⋯" menu). */
  urgent?: { word: string; icon: ReactNode; onPress: () => void };
  /** The page's "Giao ngoài" (`useOutside`): its press after the give, the finish of an order sent with a carrier ("Xác nhận đã giao", filled where the row's next step is not), the window, and what the last press said; none draws none. */
  outside?: ReturnType<typeof useOutside>;
  /** `row`: the forward presses and the note (and the windows of the give and of the reopen); `cancel`: the take-away alone, with its window, drawn last on the page. Both parts are drawn from the same props. */
  part?: 'row' | 'cancel';
  /** The window open (the page's, so that a turn of the width or a new draw of the row keeps it open); the reopen's is opened by the page's "⋯" menu. */
  asking: Asking;
  onAsk: (asking: Asking) => void;
  onDone: (saved: SavedOrder) => void;
  onTheirs: (current: OrderDoc) => void;
}) {
  const { t, i18n } = useTranslation();
  const phone = usePhone();
  const actOf = usePressActs(page);
  const colourOf = usePressColours(page);
  const iconOf = usePressIcons(page);
  const flow = useFlow(page);
  const words = useStatusWords(page);
  const stateWord = useStateWord();
  const { send, confirmAlone, cancel, reopen, clearSend } = steps;
  const { record: order } = doc;
  const rest = restOf(order);
  const resting = hasParts(order);
  const confirming = order.state === 'draft';
  const alone = confirming && confirmFirst;
  // where a company confirms first, a confirmed order's filled button is its next step while it has one, the give plain beside it
  const steps1 = confirmFirst && !confirming;
  const hasNext =
    nextMoveFor(
      flow,
      'order',
      order,
      movesFor(page.user, flow, 'order', order, i18n.language as Language),
    ) !== undefined;
  const giveMain = !plain && (!steps1 || (filled && !hasNext));
  // a confirmed order never given is given as a first send reads: "Giao đơn này"
  const first = confirming || neverGiven(order);
  const cancelAct = actOf('order', 'cancel');
  const confirmAct = actOf('order', 'confirm');
  const giveAct = useGiveAct(page);
  const confirmColour = colourOf('order', 'confirm');
  const gives =
    mayEdit &&
    (confirming ||
      (order.state === 'confirmed' && order.request === null && order.outside === undefined));
  // the confirm of a draft says the act the company named for it, a first give the act of the step it lands on; the rest are credo's words
  const giveLabel =
    confirming && confirmAct !== undefined
      ? confirmAct
      : first && !confirming && giveAct !== undefined
        ? giveAct
        : t(
            alone
              ? 'orders.confirmAlone'
              : resting
                ? 'orders.giveRest'
                : first
                  ? 'orders.confirm'
                  : 'orders.sendAgain',
          );
  // the colour belongs to the confirm of a draft alone: the gives keep the page's look
  const giveColour = confirming ? confirmColour : undefined;
  const acts: RowAct[] = gives
    ? [
        {
          key: confirming ? 'confirm' : 'send',
          word: giveLabel,
          colour: giveColour,
          icon: confirming ? iconOf('order', 'confirm') : undefined,
          uiIcon: !confirming,
          main: giveMain,
          onPress: alone ? confirmAlone(doc) : () => onAsk('give'),
        },
      ]
    : [];
  // a confirmed order whose goods have not left goes back to draft, before the take-away
  const reopens = mayEdit && mayReopen(order);
  const reopenAct = actOf('order', 'reopen');
  const reopenWord = reopenAct ?? t('flow.button.order.reopen');
  if (outside?.go) {
    acts.push({
      key: 'outside',
      word: outside.go.word,
      symbol: <IconSend size={ICON_SIZES.button} />,
      onPress: outside.go.onPress,
    });
  }
  if (outside?.done) {
    // the legacy's own act for delivered: drawn as the delivered step is, filled where the row has no next step
    acts.push({
      key: 'outside-done',
      word: outside.done.word,
      colour: colourOf('order', 'fulfil'),
      icon: iconOf('order', 'fulfil'),
      main: !plain && filled && !hasNext,
      onPress: outside.done.onPress,
    });
  }
  if (urgent !== undefined) {
    acts.push({ key: 'urgent', word: urgent.word, symbol: urgent.icon, onPress: urgent.onPress });
  }
  const takeRest = mayCancel && resting && order.request === null && order.returning !== true;
  // the engine's cancel is drawn only where it can be pressed: never on an order already delivered or cancelled
  const takeOrder =
    mayCancel && !resting && FLOW_KINDS.order.buttons.cancel.from.includes(order.state);
  const takeWord = takeRest ? t('orders.cancelRest') : (cancelAct ?? t('orders.cancelOrder'));
  const take: RowTake | undefined =
    takeRest || takeOrder
      ? {
          word: takeWord,
          colour: takeRest ? undefined : colourOf('order', 'cancel'),
          icon: takeRest ? undefined : iconOf('order', 'cancel'),
          onPress: () => onAsk('cancel'),
        }
      : undefined;
  const closeAsk = () => onAsk(null);
  // the confirm made at once says what it left under the row, else the reopen's outcome; the give's dialog says its own, and the cancel's outcome is said under the cancel
  const said = alone ? steps.sending : steps.reopening;
  // Where no step is left to press, the row says why, in the status's own look: the end of the road (delivered, cancelled, a company's own last step) or a sent order that moves by itself.
  const note =
    order.state === 'cancelled'
      ? t('orders.endNote.cancelled')
      : order.request !== null && order.state !== 'fulfilled' && !hasNext && !gives
        ? t('orders.endNote.sent', {
            word: words.named('order', 'fulfilled') ?? stateWord('fulfilled'),
          })
        : undefined;
  const cancelling = take !== undefined && (
    <CancelAsk
      asking={asking === 'cancel'}
      title={takeWord}
      text={
        takeRest
          ? t('orders.cancelRestText')
          : t(order.request ? 'orders.cancelOrderSentText' : 'orders.cancelOrderText')
      }
      confirm={
        takeRest
          ? t('orders.cancelRest')
          : cancelAct === undefined
            ? t('orders.cancelOrderConfirm', { number: order.number })
            : t('orders.actOn', { act: cancelAct, number: order.number })
      }
      busy={steps.cancelling.busy}
      reasons={takeRest ? undefined : orderReasons(t)}
      onCancel={cancel(doc)}
      onClose={closeAsk}
    />
  );
  if (part === 'cancel') {
    if (take === undefined) return null;
    return (
      <Stack gap={8} align={phone ? 'stretch' : 'flex-start'}>
        <ActionButton
          meaning="other"
          wide={phone}
          actColour={take.colour ?? 'danger'}
          actIcon={take.icon ?? 'circle-x'}
          busy={steps.busy}
          onClick={take.onPress}
        >
          {take.word}
        </ActionButton>
        <StepSays
          outcome={steps.cancelling.outcome}
          forbidden={t('orders.cancelOrderForbidden')}
          onTheirs={onTheirs}
        />
        {cancelling}
      </Stack>
    );
  }
  return (
    <Stack gap={8}>
      <OrderMoves
        page={page}
        doc={doc}
        unsaved={unsaved}
        filled={filled && (!gives || steps1)}
        acts={acts}
        busy={steps.busy || outside?.busy === true}
        below={
          <>
            <StepSays
              outcome={said.outcome}
              forbidden={t('orders.cancelOrderForbidden')}
              onTheirs={onTheirs}
            />
            {outside?.says}
          </>
        }
        onDone={onDone}
        onTheirs={onTheirs}
      />
      {note !== undefined && (
        <StatusNote
          colour={words.colourOf('order', order) ?? STATUS_COLOUR[order.state]}
          icon={words.iconOf('order', order)}
        >
          {note}
        </StatusNote>
      )}
      {gives && asking === 'give' && !alone && (
        <SendDialog
          page={page}
          title={t('orders.confirmSubmit')}
          subject={t('orders.sendSubject', {
            number: order.number,
            name: order.customer.name,
          })}
          submit={first ? (giveAct ?? t('orders.confirmSubmit')) : t('orders.sendAgainSubmit')}
          minDay={orderDayOf(order)}
          busy={steps.sending.busy}
          outcome={steps.sending.outcome}
          choice={choice}
          rest={rest}
          customer={order.customer}
          onSend={send(doc, confirming)}
          onTheirs={(current) => {
            closeAsk();
            clearSend();
            onTheirs(current);
          }}
          onClose={() => {
            closeAsk();
            clearSend();
          }}
        />
      )}
      {outside?.dialog}
      {reopens && (
        <CancelAsk
          calm
          asking={asking === 'reopen'}
          title={reopenWord}
          text={t(order.request ? 'orders.reopenSentText' : 'orders.reopenText', {
            number: order.request?.number,
          })}
          confirm={reopenWord}
          keep={t('orders.keepAsIs')}
          busy={steps.reopening.busy}
          onCancel={reopen(doc)}
          onClose={closeAsk}
        />
      )}
    </Stack>
  );
}

/** A step's boxes in a full-screen dialog: the driver and the day, the step's outcome inside it, its main at the foot. */
function SendDialog({
  page,
  title,
  subject,
  submit,
  minDay,
  busy,
  outcome,
  choice,
  rest,
  customer,
  onSend,
  onTheirs,
  onClose,
}: {
  page: PageProps;
  title: string;
  /** The line under the title: the order's number and its customer. */
  subject: string;
  submit: string;
  minDay: string;
  choice: SendChoice;
  /** What of the order is left to deliver, for the give's boxes of a part; none draws none. */
  rest?: readonly OrderLine[];
  busy: boolean;
  outcome: Outcome<OrderDoc>;
  /** The order's customer or buyer, whose addresses the delivery's address is chosen from. */
  customer?: OrderCustomer;
  onSend: (driverId: string, day: string, lines?: SendLines, place?: SendPlace) => void;
  onTheirs: (current: OrderDoc) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const boxes = useSendBoxes(page, minDay, false, choice, rest, customer);
  // On a phone and a tablet (below the `lg` break, the app's `PRESS_QUERY`) the window opens with nothing focused: the driver's list would open over the day and the address, and its search raise the keyboard.
  const touch = useMatches(null, PRESS_QUERY);
  const { loaded, drivers, driverId, day, ready, give, place } = boxes;
  // Decided once, as the boxes are first ready: wherever "Giao" can be pressed at the opening (the driver held or chosen) the window opens on it, not on a box whose list would open over the day. Never again: a later change would move the focus under her hands (and `Dialog` keeps to it).
  const [mainFirst, setMainFirst] = useState<boolean | null>(null);
  if (mainFirst === null && ready) setMainFirst(true);
  return (
    <Dialog
      opened
      onClose={onClose}
      title={title}
      subject={subject}
      bar={{
        back: t('orders.sendBack'),
        draw: (back, main) => (
          <BottomBar>
            {back}
            {main}
          </BottomBar>
        ),
      }}
      mainFirst={mainFirst === true}
      quiet={touch}
      hold={choice.adding !== null}
      acts={
        drivers.length > 0
          ? {
              main: {
                label: submit,
                onClick: () => ready && onSend(driverId, day, give?.lines, place),
                disabled: !ready,
                busy,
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

/** The link that calls the order's customer, where the order kept a number the phone can dial; none otherwise. */
export function orderCallHref(doc: OrderDoc) {
  const number = doc.record.customer.extra['phone'];
  return typeof number === 'string' ? callHref(number) : undefined;
}
