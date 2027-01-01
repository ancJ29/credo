import {
  FLOW_KINDS,
  type Language,
  newFiledId,
  orderDayOf,
  type OrderDoc,
  type OrderCustomer,
  type OrderLine,
  restOf,
  type SavedOrder,
  type SendOrderRequest,
  statusOf,
} from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError, type OrderResult } from '../api';
import { newId } from '../ids';
import type { RowAct, RowTake } from '../components/molecules/MoveRow';
import { Dialog } from '../components/organisms/Dialog';
import { Loaded } from '../frame/Loaded';
import {
  backMovesFor,
  nextMoveFor,
  useFlow,
  useGiveAct,
  usePressActs,
  usePressColours,
  usePressIcons,
} from '../flow';
import { ActionButton } from '../components/atoms/ActionButton';
import { ICON_SIZES, PRESS_QUERY } from '../design-system/tokens';
import { useMatches } from '../useMatches';
import { usePhone } from '../usePhone';
import { type useOutside } from './OrderOutside';
import { IconFileArrowLeft, IconSend } from '@tabler/icons-react';
import { type PageProps } from '../page';
import { type Outcome, useSave } from '../useSave';
import { usePresses } from '../presses';
import { OrderMoves } from './StatusMoves';
import { CancelAsk, hasParts, neverGiven, orderReasons } from './OrderParts';
import { type SendChoice, SendForm, useSendBoxes } from './OrderSend';
import { StepSays } from './StepSays';
import { FormMessage } from '../components/molecules/FormMessage';

/** What the page tells after a step that went through. */
export type Done = 'given' | 'confirmedAlone' | 'sent' | 'cancelled' | 'reopened';

/** What a give says of the delivery it makes: the request's own shape, less the id and the version the press adds. */
type SendAsk = Omit<SendOrderRequest, 'id' | 'version'>;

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
  const send = (doc: OrderDoc) => (ask: SendAsk) => {
    // "again" only where the order had a note before this press (a live one is not sent over): a dropped one or a
    // delivered part. Read on the order as it stands now, never on the answer.
    const again = doc.record.dropped !== undefined || hasParts(doc.record);
    void run(
      sending.run,
      async () => {
        if (made.current?.over !== doc.v) {
          made.current = { id: newFiledId('deliveries', page.today(), newId()), over: doc.v };
        }
        const result = await page.api
          .sendOrder(doc.record.id, { id: made.current.id, version: doc.v, ...ask })
          .catch((error: unknown) => {
            if (error instanceof ApiError && error.status === 400) made.current = null;
            throw error;
          });
        if (result.kind === 'conflict') made.current = null;
        return result;
      },
      again ? 'sent' : 'given',
    );
  };
  /** A draft confirmed. */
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
/** A new order, before it has an id: where the confirm of "Lưu" starts from. */
const NEW_DRAFT = { id: '', state: 'draft' as const, request: null };

/** Whether this person may confirm a draft (`usePresses`), the order page's main press on one. The page and a new order's "Lưu" read it alike. */
export function useConfirmsAlone(page: PageProps): boolean {
  return usePresses(page).acts(NEW_DRAFT).has('confirm');
}

export type Steps = ReturnType<typeof useSteps>;

/** The act that takes a confirmed order back to draft, for the page's "⋯" menu (its press is `reopenPressed` of `OrderStatusRow`, whose confirm window it opens); none where it may not be offered. */
export function useReopenAct(
  page: PageProps,
  doc: OrderDoc | null,
): { word: string; icon: ReactNode } | undefined {
  const { t } = useTranslation();
  const actOf = usePressActs(page);
  const presses = usePresses(page);
  if (doc === null || !presses.acts(doc.record).has('reopen')) return undefined;
  return {
    word: actOf('order', 'reopen') ?? t('flow.button.order.reopen'),
    // A way back wears the arrow back, never the draft's pencil: the pencil is "Sửa đơn".
    // its own, not the arrow of "Trở lại" beside it in the menu
    icon: <IconFileArrowLeft size={ICON_SIZES.button} />,
  };
}

/** The window of a press that asks first: the give's, the cancel's or the reopen's; none is closed. */
export type Asking = 'give' | 'cancel' | 'reopen' | null;

/** An order's status buttons in one row, where the legacy app puts them: the main act filled (the confirm of a draft, the give of a confirmed order whose delivery is gone, else the company's next move), the company's moves, the give again or of the rest, and last the take-away in red (the rest's cancel, or the order's), each for whoever may press its step (`usePresses`), and above them whose turn it is where the next step's list leaves the reader out, with none filled then. The confirm and the give open one dialog for the driver and the day, at every width; a company that confirms first confirms at once. The cancel's question is `CancelAsk`. */
export function OrderStatusRow({
  page,
  doc,
  steps,
  choice,
  unsaved,
  urgent,
  lone,
  says,
  outside,
  back,
  filled,
  part = 'row',
  inline = false,
  asking,
  onAsk,
  onDone,
  onTheirs,
}: {
  page: PageProps;
  doc: OrderDoc;
  steps: Steps;
  choice: SendChoice;
  /** The page draws no other main act: the company's next move is the row's filled button. */
  filled: boolean;
  /** The page holds changes not saved yet: a confirm would send the version read. */
  unsaved: boolean;
  /** The press that marks the order urgent or takes the mark off, plain, after the give and the reopen; none draws none (a phone has it in the "⋯" menu). */
  urgent?: { word: string; icon: ReactNode; onPress: () => void };
  /** The one act that would have been alone in the "⋯" menu, a press of the row after the others. */
  lone?: { label: string; icon?: ReactNode; onClick: () => void; disabled?: boolean } | undefined;
  /** What a press of the page's that is not the row's own was left with (the urgent mark's): said where the row says its own. */
  says?: ReactNode;
  /** The page's "Giao ngoài" (`useOutside`): its press after the give, the finish of an order sent with a carrier ("Xác nhận đã giao", filled where the row's next step is not), the window, and what the last press said; none draws none. */
  outside?: ReturnType<typeof useOutside>;
  /** The step back of the "⋯" menu (`useBackAct`): the row waits while it runs and says what it was refused with. */
  back?: { busy: boolean; says: ReactNode };
  /** `row`: the forward presses and the note (and the windows of the give and of the reopen); `cancel`: the take-away alone, with its window, drawn last on the page. Both parts are drawn from the same props. */
  part?: 'row' | 'cancel';
  /** From 768: the part joins the head's one row of acts (`OrderHead`), the cancel at its end, and what each says goes under the row. */
  inline?: boolean;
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
  const presses = usePresses(page);
  const { send, confirmAlone, cancel, reopen, clearSend } = steps;
  const { record: order } = doc;
  const rest = restOf(order);
  const resting = hasParts(order);
  const confirming = order.state === 'draft';
  // while it is another's turn, every press of the row is a second act: none is filled
  const turn = presses.turnOf(order);
  // the question the presses of this step answer, for whoever may press one, while no note lives
  const answers = presses.moves('order', order, i18n.language as Language);
  const forward = answers.length - backMovesFor(flow, 'order', order, answers).length;
  const asked =
    turn === null && order.state === 'confirmed' && order.request === null && forward > 0
      ? flow.kinds['order']?.statuses.find(
          ({ key }) => key === statusOf(FLOW_KINDS, flow, 'order', order),
        )?.ask?.[i18n.language as Language]
      : undefined;
  // a confirmed order's filled button is its next step while it has one, the give plain beside it
  const hasNext = nextMoveFor(flow, 'order', order, answers) !== undefined;
  const giveMain = turn === null && (confirming || (filled && !hasNext));
  // an order never given is given as a first send reads: "Giao đơn này"
  const first = neverGiven(order);
  const cancelAct = actOf('order', 'cancel');
  const confirmAct = actOf('order', 'confirm');
  const giveAct = useGiveAct(page);
  const confirmColour = colourOf('order', 'confirm');
  const offered = presses.acts(order);
  const gives = offered.has('confirm') || offered.has('give');
  // the confirm of a draft says the act the company named for it, a first give the line's word for it; the rest are credo's words
  const giveLabel = confirming
    ? (confirmAct ?? t('orders.confirmAlone'))
    : first && giveAct !== undefined
      ? giveAct
      : t(resting ? 'orders.giveRest' : first ? 'orders.confirm' : 'orders.sendAgain');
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
          onPress: confirming
            ? confirmAlone(doc)
            : () => {
                // an earlier refusal is not said over the window asked for anew
                clearSend();
                onAsk('give');
              },
        },
      ]
    : [];
  // a confirmed order whose goods have not left goes back to draft, before the take-away
  const reopens = offered.has('reopen');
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
      main: turn === null && filled && !hasNext,
      onPress: outside.done.onPress,
    });
  }
  if (urgent !== undefined) {
    acts.push({
      key: 'urgent',
      word: urgent.word,
      symbol: urgent.icon,
      aside: true,
      onPress: urgent.onPress,
    });
  }
  if (lone !== undefined) {
    acts.push({
      key: 'lone',
      word: lone.label,
      symbol: lone.icon,
      // an act that waits for what was typed (the urgent mark) is held with the row
      open: lone.disabled !== true,
      aside: true,
      onPress: lone.onClick,
    });
  }
  // a rest already cancelled leaves the order done: nothing is left to cancel
  const takeRest = offered.has('cancelRest');
  // the cancel is drawn only where it can be pressed: never on an order already delivered or cancelled
  const takeOrder = offered.has('cancel');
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
  // a question whose act the order no longer offers goes, never to come back by itself; so does a give the server
  // refused this person, which the page says (`steps.refusal`): the window would call the order locked over it
  const withdrawn =
    (asking === 'cancel' && take === undefined) ||
    (asking === 'reopen' && !reopens) ||
    (asking === 'give' && steps.refusal === 'orders.sendForbidden');
  useEffect(() => {
    if (withdrawn) onAsk(null);
  }, [withdrawn, onAsk]);
  // the give's window stays once the order moved past a give, saying why it cannot be made
  const stopped = order.request
    ? t('orders.alreadyGiven', { number: order.request.number })
    : gives && !confirming
      ? undefined
      : t('orders.locked');
  // the record a window of this row asks about
  const named = t('orders.sendSubject', { number: order.number, name: order.customer.name });
  // the confirm made at once says what it left under the row, else the reopen's outcome; the give's dialog says its own, and the cancel's outcome is said under the cancel
  const said = confirming ? steps.sending : steps.reopening;
  const cancelling = take !== undefined && (
    <CancelAsk
      asking={asking === 'cancel'}
      title={takeWord}
      subject={named}
      text={
        takeRest
          ? t('orders.cancelRestText')
          : t(order.request ? 'orders.cancelOrderSentText' : 'orders.cancelOrderText')
      }
      // the last press is the act alone
      confirm={takeWord}
      busy={steps.cancelling.busy}
      reasons={takeRest ? undefined : orderReasons(t, page.cancelReasons)}
      onCancel={cancel(doc)}
      onClose={closeAsk}
    />
  );
  if (part === 'cancel') {
    if (take === undefined) return null;
    const press = (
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
    );
    const said = (
      <StepSays
        save={steps.cancelling}
        failed={t('orders.stepFailed')}
        forbidden={t('orders.cancelOrderForbidden')}
        onTheirs={onTheirs}
      />
    );
    if (inline)
      return (
        <div data-act="through">
          <div data-act="take">{press}</div>
          <div data-act="under">{said}</div>
          <div data-act="window">{cancelling}</div>
        </div>
      );
    return (
      // a phone's last red press: the page's shell keeps it off the dock (`PageShell.module.css`)
      <div data-last-press>
        <Stack gap={8} mt="md" align="stretch">
          {press}
          {said}
          {cancelling}
        </Stack>
      </div>
    );
  }
  // From 768 a closed window still draws an element of no size, which would take a gap of the acts' row: the windows stand
  // out of the row's flow.
  const windows = (
    <>
      {asking === 'give' && (
        <SendDialog
          page={page}
          stopped={stopped}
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
          // an order with no products is given whole: there is no line to take a part of
          rest={rest.length > 0 ? rest : undefined}
          customer={order.customer}
          onSend={send(doc)}
          onTheirs={(current) => {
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
          icon={<IconFileArrowLeft size={ICON_SIZES.mark} />}
          asking={asking === 'reopen'}
          title={reopenWord}
          subject={named}
          text={t(order.request ? 'orders.reopenSentText' : 'orders.reopenText', {
            number: order.request?.number,
          })}
          // the server drops the carrier and its code with the way back to draft
          more={
            order.outside?.how === 'carrier'
              ? t('orders.reopenCarrierText', { carrier: order.outside.carrier })
              : undefined
          }
          confirm={reopenWord}
          keep={t('orders.keepAsIs')}
          busy={steps.reopening.busy}
          onCancel={reopen(doc)}
          onClose={closeAsk}
        />
      )}
    </>
  );
  const body = (
    <>
      {/* beside the buttons, at whichever side the row puts them */}
      {turn !== null && (inline ? <Text data-act="turn">{turn}</Text> : <Text>{turn}</Text>)}
      {asked !== undefined &&
        (inline ? <Text data-act="turn">{asked}</Text> : <Text>{asked}</Text>)}
      <OrderMoves
        page={page}
        doc={doc}
        unsaved={unsaved}
        filled={turn === null && filled && (!gives || !confirming)}
        acts={acts}
        inline={inline}
        busy={steps.busy || outside?.busy === true || back?.busy === true}
        below={
          <>
            <StepSays
              save={said}
              failed={t('orders.stepFailed')}
              forbidden={t('orders.cancelOrderForbidden')}
              onTheirs={onTheirs}
            />
            {outside?.says}
            {back?.says}
            {says}
          </>
        }
        onDone={onDone}
        onTheirs={onTheirs}
      />
      {inline ? <div data-act="window">{windows}</div> : windows}
    </>
  );
  return inline ? <div data-act="through">{body}</div> : <Stack gap={8}>{body}</Stack>;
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
  stopped,
}: {
  page: PageProps;
  title: string;
  /** Why the give can no longer be made: said in the window, its main closed. */
  stopped?: string | undefined;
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
  onSend: (ask: SendAsk) => void;
  onTheirs: (current: OrderDoc) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const boxes = useSendBoxes(page, minDay, choice, rest, customer);
  // On a phone and a tablet (below the `lg` break, the app's `PRESS_QUERY`) the window opens with nothing focused: the driver's list would open over the day and the address, and its search raise the keyboard.
  const touch = useMatches(null, PRESS_QUERY);
  const { loaded, drivers, driverId, day, ready, give, place, memo } = boxes;
  // Decided once, as the boxes are first ready: wherever "Giao" can be pressed at the opening (the driver held or chosen) the window opens on it, not on a box whose list would open over the day. Never again: a later change would move the focus under her hands (and `Dialog` keeps to it).
  const [mainFirst, setMainFirst] = useState<boolean | null>(null);
  if (mainFirst === null && ready) setMainFirst(true);
  return (
    <Dialog
      opened
      onClose={onClose}
      title={title}
      subject={subject}
      mainFirst={mainFirst === true}
      quiet={touch}
      hold={choice.adding !== null || choice.pinning || choice.picking !== null}
      acts={
        drivers.length > 0
          ? {
              main: {
                label: submit,
                onClick: () => {
                  // a refused box of the note's own values holds the give and is said at the box
                  const extra = ready ? boxes.own.take() : null;
                  if (extra === null) return;
                  // what is not said is left out of the request, never sent empty
                  onSend({
                    driverId,
                    day,
                    ...(give?.lines && { lines: give.lines }),
                    ...(place && { place }),
                    ...(memo !== undefined && { driverNote: memo }),
                    ...(Object.keys(extra).length > 0 && { extra }),
                  });
                },
                disabled: !ready || stopped !== undefined,
                busy,
              },
              others: [{ label: t('parts.cancel'), onClick: onClose }],
            }
          : undefined
      }
    >
      {stopped !== undefined && (
        <FormMessage kind="warning" reveal>
          {stopped}
        </FormMessage>
      )}
      <Loaded status={loaded.status} onRetry={loaded.reload}>
        <SendForm {...boxes} />
      </Loaded>
      <StepSays
        save={{ outcome }}
        failed={t('orders.stepFailed')}
        forbidden={t('orders.sendForbidden')}
        onTheirs={onTheirs}
      />
    </Dialog>
  );
}
