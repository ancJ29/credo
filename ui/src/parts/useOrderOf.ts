import {
  can,
  dayCopy,
  orderDayOf,
  type OrderDoc,
  type SavedOrder,
  type SaveOrderRequest,
} from '@credo/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useSearchParams } from 'react-router';
import { useSendChoice } from './OrderSend';
import { type Asking, type Done, useSteps } from './OrderSteps';
import { putDoc, putOrder } from '../copies';
import { heldDays } from '../deliveryMarks';
import { useStateWord, useStatusWords } from '../flow';
import { useUrgent } from './OrderUrgent';
import { useOutside } from './OrderOutside';
import { usePresses } from '../presses';
import { useTurns } from '../turns';
import { type OrderResult } from '../api';
import { useOrder } from '../orders';
import { useBefore } from '../useBefore';
import { useRecordEdit } from '../useRecordEdit';
import { useMoney } from '../number';
import { useMatches } from '../useMatches';
import { TABLET_QUERY } from '../design-system/tokens';
import type { PageProps } from '../page';
import { usePhone } from '../usePhone';
import { usePullMark } from '../usePull';

/** The state of the order's page (`OrderOf`): what it read, what a person chose or has open, and the acts that change it. */
export function useOrderOf(page: PageProps, id: string, day: string) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const copy = useOrder(page, id);
  const { doc } = copy;
  // What a step left, with the order as the step left it: its message names the status reached then.
  const [done, setDone] = useState<{ what: Done; record: OrderDoc['record'] } | null>(null);
  const editor = can(page.user, 'orders.canEdit');
  const presses = usePresses(page);
  const words = useStatusWords(page);
  const stateWord = useStateWord();
  const turns = useTurns(page, words.flow);
  const today = page.today();
  const held = doc ? heldDays(doc.record, today) : null;
  const confirmFirst = words.flow.kinds['order']?.confirmFirst === true;
  const phone = usePhone();
  const tablet = useMatches(null, TABLET_QUERY);
  const money = useMoney();
  const { i18n } = useTranslation();
  // The open tab is in the address (`?tab=`), so a phone's way back returns to it.
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'info';
  const onTab = (next: string) =>
    setParams(
      (was) => {
        const kept = new URLSearchParams(was);
        kept.set('tab', next);
        return kept;
      },
      { replace: true },
    );
  // A draft opens editing where the address's state says so (the quick view's "Sửa đơn"); from 768 its form is open anyway.
  const routed = useLocation().state as { edit?: unknown } | null;
  const record = useRecordEdit(page, doc, { editing: routed?.edit === true });
  // An add pressed again that met its earlier press opened this page: said until the order is saved here.
  const { before, drop } = useBefore();
  const drafting = doc?.record.state === 'draft' && editor;
  // The form holds typed changes not saved yet: it stays drawn, as a phone's edit, if the window narrows.
  const [typed, setTyped] = useState(false);
  // "Sửa lại đơn" is open: its save is the page's one filled button, every other act draws plain.
  const [correcting, setCorrecting] = useState(false);
  // A phone's "⋯" menu opens the correction (each press counts one) and the day's window.
  const [askedCorrect, setAskedCorrect] = useState(0);
  const [movingDay, setMovingDay] = useState(false);
  // The window a press asks first (the give's, the cancel's, the reopen's) is the page's, as the choice is: the rows are drawn again with each version and by the window's width.
  const [asking, setAsking] = useState<Asking>(null);
  const editing = record.editing || (phone && typed);
  // A pull from the page's top reads the order again while it is read, never over a draft's boxes.
  const pulling = usePullMark(copy.check, phone && !editing, t('common.copyRefresh'));

  const onDoc = (saved: SavedOrder, what: Done) => {
    record.clear();
    putOrder(client, saved);
    setAsking(null);
    setDone({ what, record: saved.record });
  };
  // What the steps hold (the driver and the day chosen, a step's busy and its message) is the page's,
  // since the card or dialog that shows it is drawn by the window's width, which can change under a
  // person's hand; it starts fresh when the order does (a new version, a write's answer or a newer one).
  const steps = useSteps(presses.page, onDoc);
  const choice = useSendChoice(page, doc ? orderDayOf(doc.record) : '', doc?.record.deliverOn);
  const stepsOf = doc ? `${doc.record.id}:${doc.v}` : '';
  const [stepsFor, setStepsFor] = useState(stepsOf);
  // The version this page's own save made: the driver and the day chosen go on through it (a person added, then "save first", comes back to the same choice); a version from elsewhere forgets them.
  const [ownSave, setOwnSave] = useState<string | null>(null);
  if (stepsFor !== stepsOf) {
    setStepsFor(stepsOf);
    steps.clear();
    if (ownSave !== stepsOf) choice.reset();
  }
  /** Their newer order, as the refusal carried it, is shown and the form drawn again from it. Its request may
   * have moved with it, so both are checked. */
  const onTheirs = (current: OrderDoc) => {
    putDoc(client, dayCopy('orders', day), current);
    void copy.check();
    setDone(null);
    steps.clear();
    setAsking(null);
    choice.reset();
    record.clear();
    record.restart();
  };
  const urgent = useUrgent(page, doc, typed, (saved) => putOrder(client, saved), onTheirs);
  const outside = useOutside(page, doc, (saved) => putOrder(client, saved), onTheirs);
  const save = (request: SaveOrderRequest, changed: string[]) =>
    void record.save<Extract<OrderResult, { kind: 'done' }>>(
      () => page.api.saveOrder(id, request),
      // `typed` goes false with the record the save took, so a phone draws the read at once, not one more form
      {
        put: (_order, { doc: saved }) => {
          setTyped(false);
          setOwnSave(`${saved.record.id}:${saved.v}`);
          putOrder(client, saved);
          drop();
        },
        sections: changed,
      },
    );

  return {
    client,
    copy,
    doc,
    done,
    editor,
    presses,
    words,
    stateWord,
    turns,
    held,
    confirmFirst,
    phone,
    tablet,
    money,
    i18n,
    tab,
    onTab,
    record,
    before,
    drafting,
    typed,
    setTyped,
    correcting,
    setCorrecting,
    askedCorrect,
    setAskedCorrect,
    movingDay,
    setMovingDay,
    asking,
    setAsking,
    editing,
    pulling,
    steps,
    choice,
    onTheirs,
    urgent,
    outside,
    save,
  };
}
