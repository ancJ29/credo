import { type Language, type OrderAct, type OrderAction } from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import { IconHistory } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { ActList, type ActKind, type ActLine } from '../components/atoms/ActList';
import { FormMessage } from '../components/molecules/FormMessage';
import { SectionCard } from '../components/organisms/SectionCard';
import { shownDay } from '../day';
import { ICON_SIZES } from '../design-system/tokens';
import { type PageProps, useLoad } from '../page';
import { usePhone } from '../usePhone';
import { isState, useStateWord, useStatusWords } from '../flow';
import { Named, useStamp } from './PersonHistory';

/** What each act reads as where it names no driver: the words the person's history already has. */
const WORD = {
  'order.create': 'history.by.orderCreate',
  'order.save': 'history.by.orderSave',
  'order.confirm': 'history.by.orderConfirm',
  'order.send': 'history.by.orderSend',
  'order.cancel': 'history.by.orderCancel',
  'order.reopen': 'history.by.orderReopen',
  'order.status': 'history.by.orderStatus',
  'order.correct': 'history.by.orderCorrect',
  'order.return': 'history.by.orderReturn',
  'delivery.deliver': 'history.order.delivered',
  'delivery.cancel': 'history.by.deliveryCancel',
  'delivery.day': 'history.by.deliveryDay',
  'delivery.status': 'history.by.deliveryStatus',
} as const satisfies Record<OrderAction, string>;

/** The words of what set a rule off, by the act (`history.order.after`). */
const AFTER = {
  'delivery.deliver': 'delivered',
  'delivery.cancel': 'cancelled',
  'delivery.status': 'moved',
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
  const stateWord = useStateWord();
  /** A status's word: the company's, else the state's own (a status that is neither is said as written). */
  const said = (kind: 'order' | 'request', key: string) => words.named(kind, key) ?? stateWord(key);
  /** What a rule's line says came before it: the act that set it off. */
  const after = (action: OrderAction) =>
    t(`history.order.after.${AFTER[action as keyof typeof AFTER] ?? 'other'}`);
  const known: Record<string, (typeof WORD)[OrderAction] | undefined> = WORD;
  return (acts: OrderAct[]): ActLine[] =>
    acts.flatMap((act) => {
      const word = known[act.action];
      if (word === undefined) return [];
      // The line of a rule that moved the order is for a status the company gave a word: a status that is only
      // credo's own state says nothing the press's own line has not said. A key that is neither (a step since
      // removed) is said as written. The line of a delivery the order's rule moved is always drawn.
      if (
        act.ruled?.kind === 'order' &&
        words.named('order', act.ruled.status) === undefined &&
        isState(act.ruled.status)
      ) {
        return [];
      }
      const { day, time } = stamp(act.at);
      const title = act.ruled
        ? act.ruled.kind === 'request'
          ? t('history.order.ruledRequest', { word: said('request', act.ruled.status) })
          : t('history.order.ruled', {
              word: said('order', act.ruled.status),
              after: after(act.action),
            })
        : act.byClose
          ? t('history.order.closed')
          : act.status !== undefined
            ? t('history.order.movedTo', {
                word: said(act.action === 'order.status' ? 'order' : 'request', act.status),
              })
            : act.to !== undefined && act.action === 'order.confirm'
              ? t('history.order.given', { name: act.to })
              : act.to !== undefined && act.action === 'order.send'
                ? t('history.order.givenAgain', { name: act.to })
                : act.day !== undefined && act.action === 'delivery.day'
                  ? t('history.order.moved', { day: shownDay(act.day, language) })
                  : t(word);
      return [
        {
          id: act.id,
          kind: KIND(act.action),
          // a cancel's line ends with the reason given
          title: act.reason === undefined ? title : `${title}: ${act.reason}`,
          at: time,
          day,
          object: <Named word={t('history.byWho')} name={act.by ?? t('history.owner')} />,
        },
      ];
    });
}

/** The order's history, read when this is first drawn: the lines newest first, or the failure with a
 * press to read again, or the words for a log that holds nothing. */
function Body({ page, id, version }: { page: PageProps; id: string; version: string }) {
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
  return loaded.data.lines.length === 0 ? (
    <Text c="dimmed">{t('history.order.none')}</Text>
  ) : (
    <ActList acts={linesOf(loaded.data.lines)} />
  );
}

/** Who acted on an order, the last section of the order read: on a phone a folded row, read when it
 * is first opened; from 768 a card with "View history", read when pressed. */
export function OrderHistory({
  page,
  id,
  version,
}: {
  page: PageProps;
  id: string;
  version: string;
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  const [asked, setAsked] = useState(false);
  const body = <Body page={page} id={id} version={version} />;
  if (phone) {
    return (
      <SectionCard
        fold="history"
        icon={<IconHistory size={ICON_SIZES.inline} />}
        title={t('history.title')}
      >
        {body}
      </SectionCard>
    );
  }
  return (
    <SectionCard icon={<IconHistory size={ICON_SIZES.inline} />} title={t('history.title')}>
      {asked ? (
        body
      ) : (
        <ActionButton meaning="other" onClick={() => setAsked(true)}>
          {t('history.open')}
        </ActionButton>
      )}
    </SectionCard>
  );
}
