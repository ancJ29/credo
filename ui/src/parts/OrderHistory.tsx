import {
  addDays,
  deliveryActsOf,
  HISTORY_DAYS,
  type Language,
  madeOn,
  type OrderAct,
  type OrderAction,
} from '@credo/shared';
import { Stack } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { ActList, type ActKind, type ActLine } from '../components/atoms/ActList';
import { Placeholder } from '../components/atoms/Placeholder';
import { FormMessage } from '../components/molecules/FormMessage';
import { shownDay } from '../day';
import { type PageProps, useLoad } from '../page';
import { isState, useLine, useStateWord, useStatusWords } from '../flow';
import { countWord } from '../lineView';
import { Named, useStamp } from './PersonHistory';
import { NAME_MARK, NamedIn } from '../components/atoms/PersonName';
import { staffPathFor } from './personPaths';
import { usePhone } from '../usePhone';

/** The line of each answer to a shortage. */
const ANSWERED = {
  part: 'history.order.shortPart',
  wait: 'history.order.shortWait',
  drop: 'history.order.shortDrop',
} as const;

/** What each act reads as where it names no driver: the words the person's history already has. */
const WORD = {
  'order.create': 'history.by.orderCreate',
  'order.save': 'history.by.orderSave',
  'order.confirm': 'history.by.orderConfirm',
  'order.send': 'history.by.orderSend',
  'order.cancel': 'history.by.orderCancel',
  'order.reopen': 'history.by.orderReopen',
  'order.status': 'history.by.orderStatus',
  'order.count': 'history.by.orderCount',
  'order.short': 'history.by.orderShort',
  'order.received-back': 'history.order.receivedBack',
  'order.correct': 'history.by.orderCorrect',
  'order.fields': 'history.by.orderFields',
  'order.urgent': 'history.by.orderUrgent',
  'order.return': 'history.by.orderReturn',
  'order.payment': 'history.by.orderPayment',
  'order.paymentCancel': 'history.by.orderPaymentCancel',
  'order.memoDelete': 'history.by.orderMemoDelete',
  'order.outside': 'history.by.orderOutside',
  'order.outside-done': 'history.by.orderOutsideDone',
  'order.carrier': 'history.by.orderCarrier',
  'order.delivered': 'history.by.orderDelivered',
  'delivery.deliver': 'history.order.delivered',
  'delivery.cancel': 'history.by.deliveryCancel',
  'delivery.day': 'history.by.deliveryDay',
  'delivery.driver': 'history.by.deliveryDriver',
  'delivery.driverNote': 'history.by.deliveryDriverNote',
  'delivery.first': 'history.by.deliveryFirst',
  'delivery.point': 'history.by.deliveryPoint',
  'delivery.fields': 'history.by.deliveryFields',
  'delivery.status': 'history.by.deliveryStatus',
} as const satisfies Record<OrderAction, string>;

/** A line that begins with a word said in the middle of others elsewhere. */
const capital = (line: string) => line.charAt(0).toUpperCase() + line.slice(1);

/** The words of what set a rule off, by the act (`history.order.after`). */
const AFTER = {
  'order.delivered': 'delivered',
  'delivery.deliver': 'delivered',
  'delivery.cancel': 'cancelled',
  'delivery.status': 'moved',
  'order.correct': 'corrected',
} as const;

/** The icon of an act: the order's own, or its delivery's. */
const KIND = (action: OrderAction): ActKind => (action.startsWith('order.') ? 'order' : 'delivery');

/** The lines an order's history reads, each with who did it (the account's owner in words, not the
 * log's `root`) and when. A line opens nothing. A line of an act this page has no word for (one a
 * newer release added) is left out. */
function useLines(page: PageProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const stamp = useStamp(page.today());
  const words = useStatusWords(page);
  const { line } = useLine(page);
  const stateWord = useStateWord();
  /** The page of a person a line names by their id, for whoever may open staff; none for a line that kept no id. */
  const personTo = (id: string | undefined) =>
    id === undefined ? undefined : staffPathFor(page.user, id);
  // On a phone the driver given stays words, as `Named` draws who did it.
  const phone = usePhone();
  /** A line that names the driver given: their name a link where the reader may open them. */
  const given = (
    act: OrderAct,
    key: 'history.order.given' | 'history.order.givenAgain' | 'history.order.driver',
  ) => (
    <NamedIn
      quiet
      sentence={t(key, { name: NAME_MARK })}
      name={act.to!}
      to={phone ? undefined : personTo(act.toId)}
    />
  );
  /** A carrier or tracking code put right: each that changed, from what to what. */
  const put = ({ carrier, code }: NonNullable<OrderAct['mended']>) =>
    [
      carrier && t('history.order.carrierChanged', carrier),
      code &&
        t(
          code.from === undefined
            ? 'history.order.codeAdded'
            : code.to === undefined
              ? 'history.order.codeRemoved'
              : 'history.order.codeChanged',
          code,
        ),
    ]
      .filter(Boolean)
      .join('; ');
  /** A status's word: the company's, else the state's own. A status that is neither is a step the company has
   * since taken off, whose name the log does not hold: it is said in words, never by its key. */
  const said = (kind: 'order' | 'request', key: string) =>
    words.named(kind, key) ?? (isState(key) ? stateWord(key) : t('history.order.gone'));
  /** What a rule's line says came before it: the act that set it off. */
  const after = (action: OrderAction) =>
    t(`history.order.after.${AFTER[action as keyof typeof AFTER] ?? 'other'}`);
  const known: Record<string, (typeof WORD)[OrderAction] | undefined> = WORD;
  return (acts: OrderAct[]): ActLine[] =>
    acts.flatMap((act, at) => {
      const word = known[act.action];
      if (word === undefined) return [];
      // The line of a rule that moved the order is for a status the company gave a word: a status that is only
      // credo's own state says nothing the press's own line has not said (but a correction's, whose line does not
      // say the order went back). A key that is neither (a step since
      // removed) is said in words. The line of a delivery the order's rule moved is always drawn.
      if (
        act.ruled?.kind === 'order' &&
        act.action !== 'order.correct' &&
        words.named('order', act.ruled.status) === undefined &&
        isState(act.ruled.status)
      ) {
        return [];
      }
      const { day, time } = stamp(act.at);
      // a cancel says what it was: a driver's report, or the rest of an order whose delivered part stands
      const cancel = act.failed
        ? t('history.order.failReported')
        : act.rest
          ? t('history.order.cancelRest')
          : undefined;
      const title = act.ruled
        ? act.ruled.kind === 'request'
          ? t('history.order.ruledRequest', { word: said('request', act.ruled.status) })
          : capital(
              t('history.order.ruled', {
                word: said('order', act.ruled.status),
                after: after(act.action),
              }),
            )
        : act.byClose
          ? t('history.order.closed')
          : act.status !== undefined && act.action === 'order.count'
            ? line.countAct
              ? `${countWord(line, language, t)}: ${said('order', act.status)}`
              : t('history.order.counted', { word: said('order', act.status) })
            : act.answer !== undefined
              ? t(ANSWERED[act.answer])
              : act.status !== undefined
                ? t('history.order.movedTo', {
                    word: said(act.action === 'order.status' ? 'order' : 'request', act.status),
                  })
                : act.to !== undefined && act.action === 'order.confirm'
                  ? given(act, 'history.order.given')
                  : act.to !== undefined && act.action === 'order.send'
                    ? // the lines come newest first: "again" only where an older one gave the order to somebody
                      given(
                        act,
                        acts.slice(at + 1).some((older) => older.to !== undefined)
                          ? 'history.order.givenAgain'
                          : 'history.order.given',
                      )
                    : act.to !== undefined && act.action === 'delivery.driver'
                      ? given(act, 'history.order.driver')
                      : act.action === 'order.confirm' && act.to === undefined
                        ? // confirmed with nobody given: the step it reached, in the company's word
                          t('history.order.movedTo', { word: said('order', 'confirmed') })
                        : act.day !== undefined && act.action === 'delivery.day'
                          ? t('history.order.moved', { day: shownDay(act.day, language) })
                          : act.urgent !== undefined && act.action === 'order.urgent'
                            ? t(act.urgent ? 'history.order.urgentOn' : 'history.order.urgentOff')
                            : act.outside !== undefined && act.action === 'order.outside'
                              ? act.outside.how === 'counter'
                                ? t('history.order.outsideCounter')
                                : t('history.order.outsideCarrier', {
                                    carrier: act.outside.carrier,
                                  })
                              : act.action === 'order.outside-done'
                                ? t('history.order.outsideDone')
                                : act.action === 'order.delivered'
                                  ? t('history.order.officeDelivered')
                                  : act.mended !== undefined
                                    ? put(act.mended)
                                    : (cancel ?? t(word));
      // a payment's line says how it was taken, and that a day's close recorded it
      const paid =
        act.action === 'order.payment'
          ? t(
              act.byClose
                ? 'history.order.paymentClosed'
                : act.method === 'transfer'
                  ? 'history.order.paymentTransfer'
                  : 'history.order.paymentCash',
            )
          : act.action === 'order.paymentCancel'
            ? t('history.order.paymentCancelled')
            : undefined;
      return [
        {
          id: act.id,
          kind: KIND(act.action),
          // a cancel's line ends with the reason given
          title:
            paid ??
            (act.reason === undefined ? (
              title
            ) : (
              <>
                {title}
                {`: ${act.reason}`}
              </>
            )),
          at: time,
          day,
          object: (
            <Named
              word={t('history.byWho')}
              name={act.by ?? t('history.owner')}
              to={personTo(act.byId)}
            />
          ),
        },
      ];
    });
}

type HistoryProps = {
  page: PageProps;
  /** The order's id. */
  id: string;
  version: string;
  /** One delivery of the order, whose part alone is shown. */
  delivery?: string;
};

/** The order's history, or with `delivery` that delivery's part of it, read when this is first drawn: the lines newest first, or the failure with a
 * press to read again, or the words for a log that holds nothing: none yet, or, for an order older than the log keeps, that it kept none. */
function Body({ page, id, version, delivery }: HistoryProps) {
  const { t } = useTranslation();
  const linesOf = useLines(page);
  const loaded = useLoad(['order-history', id, version], () => page.api.orderHistory(id), page);
  if (loaded.status === 'failed') {
    return (
      <Stack gap="sm" align="flex-start">
        <FormMessage kind="error">{t('history.failed')}</FormMessage>
        <ActionButton meaning="other" onClick={loaded.reload}>
          {t('history.open')}
        </ActionButton>
      </Stack>
    );
  }
  if (loaded.data === null) {
    return (
      <ActionButton meaning="other" busy>
        {t('history.open')}
      </ActionButton>
    );
  }
  // An order younger than the log keeps has simply none; only an older one's may have run out.
  const young = (madeOn(id) as string) > addDays(page.today(), -HISTORY_DAYS);
  const lines =
    delivery === undefined ? loaded.data.lines : deliveryActsOf(loaded.data.lines, delivery);
  return lines.length === 0 ? (
    <Placeholder>{t(young ? 'orders.historyNone' : 'history.order.none')}</Placeholder>
  ) : (
    <ActList acts={linesOf(lines)} />
  );
}

/** Who acted on an order, or on one of its deliveries: the history tab of either's page, read when the tab opens (only the open tab is drawn). */
export function OrderHistory(props: HistoryProps) {
  return <Body {...props} />;
}
