import {
  FLOW_KINDS,
  type Language,
  orderDayOf,
  type OrderDoc,
  type OrderCustomer,
  type OrderLine,
  hereOf,
  type SendOrderRequest,
  statusOf,
  statusWord,
} from '@credo/shared';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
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
import { ICON_SIZES, PRESS_QUERY } from '../design-system/tokens';
import { useMatches } from '../useMatches';
import { type useOutside } from './OrderOutside';
import { IconFileArrowLeft, IconSend } from '@tabler/icons-react';
import { type PageProps } from '../page';
import { seesPrices } from '../sees';
import { type Outcome } from '../useSave';
import { usePresses } from '../presses';
import { GoodsCount } from './GoodsCount';
import { ShortSheet } from './ShortAnswer';
import { CancelAsk, hasParts, neverGiven, orderReasons } from './OrderParts';
import { useCountActs } from './useCountActs';
import { type SendChoice, SendForm, useSendBoxes } from './OrderSend';
import { StepSays } from './StepSays';
import { FormMessage } from '../components/molecules/FormMessage';
import type { Asking, Steps } from './OrderSteps';

/** What a give says of the delivery it makes: the request's own shape, less the id and the version the press adds. */
type SendAsk = Omit<SendOrderRequest, 'id' | 'version'>;

/** What the page holds of an order's presses that the row and the foot both draw. */
export type OrderPressProps = {
  page: PageProps;
  doc: OrderDoc;
  steps: Steps;
  choice: SendChoice;
  /** The page draws no other main act: the company's next move is the row's filled button. */
  filled: boolean;
  /** The press that marks the order urgent or takes the mark off, plain, after the give and the reopen; none draws none (a phone has it in the "⋯" menu). */
  urgent?: { word: string; icon: ReactNode; onPress: () => void };
  /** The one act that would have been alone in the "⋯" menu, a press of the row after the others. */
  lone?: { label: string; icon?: ReactNode; onClick: () => void; disabled?: boolean } | undefined;
  /** The page's "Giao ngoài" (`useOutside`): its press after the give, the finish of an order sent with a carrier ("Xác nhận đã giao", filled where the row's next step is not), the window, and what the last press said; none draws none. */
  outside?: ReturnType<typeof useOutside>;
  /** The window open (the page's, so that a turn of the width or a new draw of the row keeps it open); the reopen's is opened by the page's "⋯" menu. */
  asking: Asking;
  onAsk: (asking: Asking) => void;
  onTheirs: (current: OrderDoc) => void;
};

/** An order's presses beside the company's moves, which the row from 768 and a phone's foot draw alike: the confirm of a draft or the give, "Giao ngoài" and its finish, each for whoever may press its step (`usePresses`), whose turn it is and the step's question, the take-away with its window, and the windows of the give and of the reopen. The confirm and the give open one dialog for the driver and the day, at every width; a company that confirms first confirms at once. The cancel's question is `CancelAsk`. */
export function useOrderPresses({
  page,
  doc,
  steps,
  choice,
  filled,
  urgent,
  lone,
  outside,
  asking,
  onAsk,
  onTheirs,
}: OrderPressProps) {
  const { t, i18n } = useTranslation();
  const actOf = usePressActs(page);
  const colourOf = usePressColours(page);
  const iconOf = usePressIcons(page);
  const flow = useFlow(page);
  const language = i18n.language as Language;
  const presses = usePresses(page);
  const { send, confirmAlone, cancel, reopen, clearSend } = steps;
  const { record: order } = doc;
  // what a give may carry: never more than was counted
  const rest = hereOf(flow, order);
  const resting = hasParts(order);
  const confirming = order.state === 'draft';
  // while it is another's turn, every press of the row is a second act: none is filled
  const turn = presses.turnOf(order);
  const counted = useCountActs(page, order);
  // a shortage the customer has not answered: its press, and the words over it
  const unanswered = counted.missing !== undefined && order.count?.answer === undefined;
  const asksShort = unanswered && counted.answers.length > 0;
  // nothing at all to give now: waiting is the one answer, made at the press with no sheet of one choice
  const onlyWaits = asksShort && rest.length === 0 && counted.answers.join() === 'wait';
  const shortSaid = unanswered
    ? t(asksShort ? 'orders.shortAsk' : 'orders.shortOnly', { sum: counted.missing })
    : undefined;
  // the question the presses of this step answer, for whoever may press one, while no note lives
  const answers = presses.moves('order', order, i18n.language as Language);
  const forward = answers.length - backMovesFor(flow, 'order', order, answers).length;
  const asked =
    !counted.count &&
    turn === null &&
    order.state === 'confirmed' &&
    order.request === null &&
    forward > 0
      ? flow.kinds['order']?.statuses.find(
          ({ key }) => key === statusOf(FLOW_KINDS, flow, 'order', order),
        )?.ask?.[i18n.language as Language]
      : undefined;
  // a confirmed order's filled button is its next step while it has one, the give plain beside it
  const hasNext = nextMoveFor(flow, 'order', order, answers) !== undefined;
  const counting = counted.count || asksShort;
  const giveMain = !counting && turn === null && (confirming || (filled && !hasNext));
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
  // the goods not counted yet: the count is the step's one filled press
  if (counted.count) {
    acts.unshift({
      key: 'count',
      word: t('orders.count'),
      main: true,
      onPress: () => {
        steps.clear();
        onAsk('count');
      },
    });
  }
  if (asksShort) {
    acts.unshift({
      key: 'short',
      word: onlyWaits ? t('orders.answerWait') : t('orders.shortChoose'),
      main: true,
      onPress: () => {
        steps.clear();
        if (onlyWaits) steps.answer(doc)('wait');
        else onAsk('short');
      },
    });
  }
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
      menuOnPhone: outside.done.inDriversPlace,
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
      {asking === 'count' && (
        <GoodsCount
          doc={doc}
          busy={steps.counting.busy}
          outcome={steps.counting.outcome}
          onCount={steps.count(doc)}
          onTheirs={(current) => {
            steps.clear();
            onTheirs(current);
          }}
          onClose={() => {
            closeAsk();
            steps.clear();
          }}
        />
      )}
      {asking === 'short' && (
        <ShortSheet
          flow={flow}
          waitStep={statusWord(flow, 'order', flow.kinds['order'].rest ?? '', language)}
          doc={doc}
          answers={counted.answers}
          prices={seesPrices(page.user)}
          busy={steps.counting.busy}
          outcome={steps.counting.outcome}
          onAnswer={steps.answer(doc)}
          onTheirs={(current) => {
            steps.clear();
            onTheirs(current);
          }}
          onClose={() => {
            closeAsk();
            steps.clear();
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
  return {
    turn,
    asked,
    acts,
    /** The company's next move is filled where the page draws no other main act and the row no confirm. */
    /** What is missing of a shortage not answered yet. */
    shortSaid,
    movesFilled: !counting && turn === null && filled && (!gives || !confirming),
    /** What the confirm made at once, or else the reopen, was left with. */
    said: (
      <StepSays
        save={said}
        failed={t('orders.stepFailed')}
        forbidden={t('orders.cancelOrderForbidden')}
        onTheirs={onTheirs}
      />
    ),
    take,
    cancelling,
    windows,
  };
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
