import {
  can,
  dayCopy,
  orderDayOf,
  type OrderDoc,
  type SavedOrder,
  type SaveOrderRequest,
} from '@credo/shared';
import { letPhotosGo, sendOrderPhotos } from '../orderPhotos';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { useSendChoice } from './OrderSend';
import { type Asking, type Done, useSteps } from './OrderSteps';
import { putDoc, putOrder } from '../copies';
import { useStateWord, useStatusWords } from '../flow';
import { useUrgent } from './OrderUrgent';
import { useOutside } from './OrderOutside';
import { usePresses } from '../presses';
import { type OrderResult } from '../api';
import { useOrder } from '../orders';
import { useBefore } from '../useBefore';
import { useRecordEdit } from '../useRecordEdit';
import { useListFields, useRereadOnRefused } from '../listFields';
import { useTypedEdit } from './useTypedOrder';
import { saidDay } from './dayAwaited';
import { againOver, boxesOfRequest } from '../orderFollow';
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
  const [left, setDone] = useState<{ what: Done; v: string; record: OrderDoc['record'] } | null>(
    null,
  );
  // said of the order as that step left it alone: any later act on it saves a new version
  const done = left && left.v === doc?.v ? left : null;
  const editor = can(page.user, 'orders.canEdit');
  const presses = usePresses(page);
  const words = useStatusWords(page);
  const stateWord = useStateWord();
  const phone = usePhone();
  const tablet = useMatches(null, TABLET_QUERY);
  const money = useMoney();
  const { i18n } = useTranslation();
  // The open tab is in the address (`?tab=`), so a phone's way back returns to it.
  const [params, setParams] = useSearchParams();
  const asked = params.get('tab') ?? 'info';
  const routed = useLocation().state as { edit?: unknown; under?: unknown } | null;
  // On a phone the history is a screen over the page, an entry of its own in the browser's history, which holds the tab
  // under it; an address kept from the old tab holds none, and the page's first tab is under it.
  const over = phone && asked === 'history';
  const under = typeof routed?.under === 'string' ? routed.under : undefined;
  const tab = over ? (under ?? 'info') : asked;
  const navigate = useNavigate();
  const openHistory = () =>
    setParams(
      (was) => {
        const kept = new URLSearchParams(was);
        kept.set('tab', 'history');
        return kept;
      },
      { state: { under: tab } },
    );
  const dropTab = () =>
    setParams(
      (was) => {
        const kept = new URLSearchParams(was);
        kept.delete('tab');
        return kept;
      },
      { replace: true },
    );
  const closeHistory = () => (under === undefined ? dropTab() : void navigate(-1));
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
  const record = useRecordEdit(page, doc, { editing: routed?.edit === true });
  useRereadOnRefused(record.detail);
  // An add pressed again that met its earlier press opened this page: said until the order is saved here.
  const { before, drop } = useBefore();
  const drafting = doc?.record.state === 'draft' && editor;
  // The form holds typed changes not saved yet: it stays drawn, as a phone's edit, if the window narrows.
  const [typed, setTyped] = useState(false);
  // "Sửa lại đơn" is open: its save is the page's one filled button, every other act draws plain.
  const [correcting, setCorrecting] = useState(false);
  // A phone's "⋯" menu opens the correction (each press counts one).
  const [askedCorrect, setAskedCorrect] = useState(0);
  // The window a press asks first (the give's, the cancel's, the reopen's) is the page's, as the choice is: the rows are drawn again with each version and by the window's width.
  const [asking, setAsking] = useState<Asking>(null);
  const editing = record.editing || (phone && typed);
  // A pull from the page's top reads the order again while it is read, never over a draft's boxes.
  const pulling = usePullMark(copy.check, phone && !editing, t('common.copyRefresh'));

  const onDoc = (saved: SavedOrder, what: Done) => {
    record.clear();
    putOrder(client, saved);
    setAsking(null);
    setDone({ what, v: saved.v, record: saved.record });
  };
  // What the steps hold (the driver and the day chosen, a step's busy and its message) is the page's,
  // since the card or dialog that shows it is drawn by the window's width, which can change under a
  // person's hand. A step's message goes when the order does (a new version with no window open); what a
  // person chose and typed goes only when its window closes or its give goes through, never by a version.
  const steps = useSteps(presses.page, onDoc);
  // The give opens on the planned day; where the company counts what it owes, on the last day said, and on today once
  // that day has passed, so that a note is not late as it is made.
  const said = doc && saidDay(doc.record, page.owedLate);
  const planned = page.owedLate && said && said < page.today() ? page.today() : (said ?? undefined);
  const choice = useSendChoice(page, doc ? orderDayOf(doc.record) : '', planned);
  const stepsOf = doc && asking === null ? `${doc.record.id}:${doc.v}` : '';
  const [stepsFor, setStepsFor] = useState(stepsOf);
  if (stepsOf !== '' && stepsFor !== stepsOf) {
    setStepsFor(stepsOf);
    steps.clear();
  }
  const [chosenIn, setChosenIn] = useState({ id, asking });
  if (chosenIn.id !== id || chosenIn.asking !== asking) {
    setChosenIn({ id, asking });
    if (chosenIn.id !== id || chosenIn.asking === 'give') choice.reset();
  }
  /** Their newer order, as the refusal carried it, is shown and the form drawn again from it. Its request may
   * have moved with it, so both are checked. */
  const onTheirs = (current: OrderDoc) => {
    putDoc(client, dayCopy('orders', day), current);
    void copy.check();
    setDone(null);
    // a window open stays, with its words, while its act is still offered
    steps.clear();
    record.clear();
    // a form with something typed follows the newer order itself
    if (!typed) record.restart();
  };
  const urgent = useUrgent(page, doc, typed, (saved) => putOrder(client, saved), onTheirs);
  const outside = useOutside(page, doc, (saved) => putOrder(client, saved), onTheirs);
  // The status rows are drawn again with each version, but never under an open window, whose words would go.
  const [rowsAt, setRowsAt] = useState(doc?.v ?? '');
  const version = doc?.v ?? '';
  if (asking === null && !outside.open && rowsAt !== version) setRowsAt(version);
  const ownFields = useListFields('orders', page).fields;
  const kept = useTypedEdit(page, id, editor);
  /** A phone's "Hủy" of a draft's edit, and "Bỏ" of a kept one: what was typed goes, and the photos it added. While a
   * save is under way they are its own, and after one that failed they stay: its answer may only be lost, the saved
   * draft naming them. */
  const letEditGo = () => {
    if (!record.saving && record.outcome !== 'failed') {
      letPhotosGo(page, kept.kept?.boxes.photos, doc?.record.message?.photos);
    }
    kept.drop();
    record.edit(false);
  };
  /** The draft's save. Refused because the order moved, it goes again by itself where nothing of the form changed;
   * else the copy takes theirs, and the form says what changed and waits for the press. */
  const save = (request: SaveOrderRequest, changed: string[]) => {
    // the form follows every newer version as it lands (`useOrderFollow`), so what is sent is typed over this one
    const drawn = doc!;
    const again = (theirs: OrderDoc) =>
      theirs.record.state === 'draft'
        ? againOver(drawn, theirs, boxesOfRequest(request, drawn), (one) =>
            one.part === 'own' ? ownFields.some(({ key }) => key === one.id) : true,
          )
        : null;
    void record.save<Extract<OrderResult, { kind: 'done' }>>(
      async () => {
        const first = await page.api.saveOrder(id, request);
        const over = first.kind === 'conflict' ? again(first.current) : null;
        const result = over ? await page.api.saveOrder(id, { ...request, ...over }) : first;
        // the photos the save named go now; one that does not is said where the order is read, with its press
        if (result.kind === 'done') {
          await sendOrderPhotos(page, id, request.message?.photos ?? []);
        }
        return result;
      },
      // `typed` goes false with the record the save took, so a phone draws the read at once, not one more form
      {
        put: (_order, { doc: saved }) => {
          setTyped(false);
          kept.drop();
          putOrder(client, saved);
          drop();
        },
        sections: changed,
        onConflict: (theirs) => {
          putDoc(client, dayCopy('orders', day), theirs);
          void copy.check();
          // said by the form, line by line, in place of the refusal
          if (!again(theirs)) record.clear();
        },
      },
    );
  };

  return {
    client,
    copy,
    doc,
    done,
    editor,
    presses,
    words,
    stateWord,
    phone,
    tablet,
    money,
    i18n,
    tab,
    onTab,
    historyOver: over,
    openHistory,
    closeHistory,
    dropTab,
    record,
    before,
    drafting,
    typed,
    setTyped,
    correcting,
    setCorrecting,
    askedCorrect,
    setAskedCorrect,
    asking,
    setAsking,
    editing,
    pulling,
    steps,
    choice,
    onTheirs,
    urgent,
    outside,
    rowsAt,
    kept,
    letEditGo,
    save,
  };
}
