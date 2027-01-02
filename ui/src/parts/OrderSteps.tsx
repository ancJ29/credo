import {
  type AskedLine,
  newFiledId,
  type OrderDoc,
  type SavedOrder,
  type SendOrderRequest,
  type ShortAnswer,
} from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import { type ReactNode, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError, type OrderResult } from '../api';
import { newId } from '../ids';
import { dropCount } from '../goodsCount';
import { usePressActs } from '../flow';
import { ActionButton } from '../components/atoms/ActionButton';
import { ICON_SIZES } from '../design-system/tokens';
import { usePhone } from '../usePhone';
import { IconFileArrowLeft } from '@tabler/icons-react';
import { type PageProps } from '../page';
import { type Outcome, useSave } from '../useSave';
import { usePresses } from '../presses';
import { OrderMoves } from './StatusMoves';
import { hasParts } from './OrderParts';
import { StepSays } from './StepSays';
import { type OrderPressProps, useOrderPresses } from './useOrderPresses';

/** What the page tells after a step that went through. */
export type Done =
  'given' | 'confirmedAlone' | 'sent' | 'cancelled' | 'reopened' | 'counted' | 'answered';

/** What a give says of the delivery it makes: the request's own shape, less the id and the version the press adds. */
type SendAsk = Omit<SendOrderRequest, 'id' | 'version'>;

/** The steps an order's page takes, one at a time: what a step that sends or cancels asks of the api, and what the page says when it goes through. Held by the page, since the page draws the steps' card or dialog by its width and a failed step's message and its busy must outlive that. */
export function useSteps(page: PageProps, onDoc: (saved: SavedOrder, done: Done) => void) {
  // A send's busy and message are kept apart from a cancel's: on a phone the send's are the dialog's and the
  // cancel's are the page's danger row's, and neither shows the other's.
  const sending = useSave<OrderDoc>(page);
  const cancelling = useSave<OrderDoc>(page);
  const reopening = useSave<OrderDoc>(page);
  const counting = useSave<OrderDoc>(page);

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
  /** The goods counted; what was typed of the count is let go once it is stored. */
  const count = (doc: OrderDoc) => (short: AskedLine[]) =>
    void run(
      counting.run,
      async () => {
        const result = await page.api.countOrder(doc.record.id, { version: doc.v, short });
        if (result.kind === 'done') dropCount(doc.record.id);
        return result;
      },
      'counted',
    );
  /** The customer's answer to what is short. */
  const answer = (doc: OrderDoc) => (choice: ShortAnswer) =>
    void run(
      counting.run,
      () => page.api.answerShort(doc.record.id, { version: doc.v, answer: choice }),
      'answered',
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
  const quietCounting = calm(counting);
  return {
    sending: quietSending,
    cancelling: quietCancelling,
    reopening: quietReopening,
    counting: quietCounting,
    refusal:
      sending.outcome?.kind === 'forbidden'
        ? ('orders.sendForbidden' as const)
        : cancelling.outcome?.kind === 'forbidden'
          ? ('orders.cancelOrderForbidden' as const)
          : reopening.outcome?.kind === 'forbidden'
            ? ('orders.reopenForbidden' as const)
            : counting.outcome?.kind === 'forbidden'
              ? ('orders.pressForbidden' as const)
              : null,
    // from 768 one card reads both: it is busy while either runs and says the one that failed
    busy: sending.busy || cancelling.busy || reopening.busy || counting.busy,
    outcome:
      quietSending.outcome ??
      quietCancelling.outcome ??
      quietReopening.outcome ??
      quietCounting.outcome,
    send,
    confirmAlone,
    cancel,
    reopen,
    count,
    answer,
    clearSend: sending.clear,
    clear: () => {
      sending.clear();
      cancelling.clear();
      reopening.clear();
      counting.clear();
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
export type Asking = 'give' | 'cancel' | 'reopen' | 'count' | 'short' | null;

/** An order's status buttons in one row, where the legacy app puts them from 768: the main act filled (the confirm of a draft, the give of a confirmed order whose delivery is gone, else the company's next move), the company's moves, the give again or of the rest, and last the take-away in red (the rest's cancel, or the order's), and above them whose turn it is where the next step's list leaves the reader out, with none filled then (`useOrderPresses`). A phone draws the take-away alone from here; its other presses are the foot's and "⋯"'s (`PhoneOrderPresses`). */
export function OrderStatusRow(
  props: OrderPressProps & {
    /** The page holds changes not saved yet: a confirm would send the version read. */
    unsaved: boolean;
    /** What a press of the page's that is not the row's own was left with (the urgent mark's): said where the row says its own. */
    says?: ReactNode;
    /** The step back of the "⋯" menu (`useBackAct`): the row waits while it runs and says what it was refused with. */
    back?: { busy: boolean; says: ReactNode };
    /** `row`: the forward presses and the note (and the windows of the give and of the reopen); `cancel`: the take-away alone, with its window, drawn last on the page. Both parts are drawn from the same props. */
    part?: 'row' | 'cancel';
    /** The cancel from 768: it stands at the end of the head's one row of acts (`OrderHead`), and what it says goes under the row. The row part always joins that row. */
    inline?: boolean;
    onDone: (saved: SavedOrder) => void;
  },
) {
  const {
    page,
    doc,
    steps,
    unsaved,
    says,
    back,
    outside,
    part = 'row',
    inline = false,
    onDone,
    onTheirs,
  } = props;
  const { t } = useTranslation();
  const phone = usePhone();
  const { turn, asked, acts, movesFilled, shortSaid, said, take, cancelling, windows } =
    useOrderPresses(props);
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
    const left = (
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
          <div data-act="under">{left}</div>
          <div data-act="window">{cancelling}</div>
        </div>
      );
    return (
      // a phone's last red press: the page's shell keeps it off the foot (`PageShell.module.css`)
      <div data-last-press>
        <Stack gap={8} mt="md" align="stretch">
          {press}
          {left}
          {cancelling}
        </Stack>
      </div>
    );
  }
  const body = (
    <>
      {/* beside the buttons, at whichever side the row puts them */}
      {turn !== null && <Text data-act="turn">{turn}</Text>}
      {asked !== undefined && <Text data-act="turn">{asked}</Text>}
      {shortSaid !== undefined && <Text data-act="turn">{shortSaid}</Text>}
      <OrderMoves
        page={page}
        doc={doc}
        unsaved={unsaved}
        filled={movesFilled}
        acts={acts}
        busy={steps.busy || outside?.busy === true || back?.busy === true}
        below={
          <>
            {said}
            {outside?.says}
            {back?.says}
            {says}
          </>
        }
        onDone={onDone}
        onTheirs={onTheirs}
      />
      <div data-act="window">{windows}</div>
    </>
  );
  return <div data-act="through">{body}</div>;
}
