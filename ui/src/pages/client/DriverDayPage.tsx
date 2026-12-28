import {
  can,
  closeRequestFor,
  type DeliveryRequest,
  dayCopy,
  driverDay,
  gapOf,
  handedInSchema,
  type Language,
  RECONCILE_OFF,
  toCollectOf,
} from '@credo/shared';
import { Box } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation, useParams } from 'react-router';
import { ApiError } from '../../api';
import { together, useCopy } from '../../copies';
import { personWords, useCodesNow } from '../../codeNow';
import { seesCollect } from '../../sees';
import { useDeliveriesFor } from '../../sees';
import { dayOf, minuteOf, shownDay } from '../../day';
import { Loaded } from '../../frame/Loaded';
import { useCollectWords, useMoney } from '../../number';
import type { PageProps } from '../../page';
import { usePhone } from '../../usePhone';
import { usePullMark } from '../../usePull';
import { useSave } from '../../useSave';
import { Caption } from '../../components/atoms/Caption';
import { Placeholder } from '../../components/atoms/Placeholder';
import { StatusBadge } from '../../components/atoms/StatusBadge';
import { FormMessage } from '../../components/molecules/FormMessage';
import { CopyFailed } from '../../parts/CopyAge';
import {
  ClosedBox,
  DayBar,
  DayConfirm,
  DayLayout,
  DayPress,
  MoneyCard,
  NoteCard,
} from '../../parts/DayClose';
import { deliveriesAddress, deliveryPath } from '../../parts/DayDeliveries';
import { NAME_MARK, NamedIn, PersonName } from '../../components/atoms/PersonName';
import { staffPathFor } from '../../parts/personPaths';
import { MadeDays } from '../../parts/MadeDays';
import { NotThere } from '../../parts/NotThere';
import { PageShell } from '../../parts/PageShell';
import { useStatusWords } from '../../flow';

/** A driver's day where the company reconciles; elsewhere there is no such page, and its address goes to the day's notes list.
 * A close refused because the switch went off under the open app reads the settings again, and the list then says why. */
export function DriverDayPage(page: PageProps) {
  const { day = '' } = useParams();
  const [refused, setRefused] = useState(false);
  if (page.reconciles === false) {
    const state = refused ? { reconcileOff: true } : undefined;
    return <Navigate to={deliveriesAddress(day)} replace state={state} />;
  }
  const onOff = async () => {
    setRefused(true);
    await page.readSettings?.();
  };
  return <DriverDay {...page} onOff={onOff} />;
}

/** The one line of the day's list a person was sent to by a close refused `reconcile-off`, while the company's Đối soát
 * reads off (the address's history keeps the refusal past a reload and Back); nothing on any other visit. */
export function ReconcileOffLine({ reconciles }: Pick<PageProps, 'reconciles'>) {
  const { t } = useTranslation();
  const state = useLocation().state as { reconcileOff?: boolean } | null;
  if (reconciles !== false || !state?.reconcileOff) return null;
  return (
    <Box mb="md">
      <FormMessage kind="warning">
        {`${t('settings.reconcile.switch')}: ${t('settings.reconcile.off')}`}
      </FormMessage>
    </Box>
  );
}

/** One driver's day, for the office to settle: the requests the driver delivered with the sum to
 * collect, those still waiting apart, the cash handed in and the difference at once. Close the day
 * asks first, then closes it for good; a closed day reads Closed, with who closed it. */
function DriverDay(page: PageProps & { onOff: () => Promise<void> }) {
  const { api } = page;
  const { day = '', driverId = '' } = useParams();
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const money = useMoney();
  const collectWords = useCollectWords();
  const codes = useCodesNow(page, ['customers', 'products', 'staff']);
  const copy = useDeliveriesFor(page, day, codes);
  /** How far the days are read: every sum, count and "none" below, and the cash box and the close, wait for all of them. */
  const { made } = copy;
  const closedCopy = useCopy(dayCopy('closed-days', day), page, { every: true });
  const reloadBoth = () => {
    copy.reload();
    closedCopy.reload();
  };
  const phone = usePhone();
  // A pull from the page's top reads the day again with what is drawn kept, while the page is read.
  const pulling = usePullMark(
    () => Promise.all([copy.check(), closedCopy.check()]),
    phone,
    t('common.copyRefresh'),
  );
  const [cash, setCash] = useState<number | ''>('');
  const [asking, setAsking] = useState(false);
  const { busy, outcome, run } = useSave<never>(page);
  /** A close answered that the day moved under the page (another set of requests, or closed already); a close that
   * went through is said by the closed box, a failure that kept the cash by the save. */
  const [moved, setMoved] = useState(false);
  const requests = copy.data?.records.map(({ record }) => record) ?? [];
  const words = useStatusWords(page);
  const wordOf = (request: DeliveryRequest) => words.of('request', request);
  const colourOf = (request: DeliveryRequest) => words.colourOf('request', request);
  const iconOf = (request: DeliveryRequest) => words.iconOf('request', request);
  const driver = requests.find((one) => one.driver.id === driverId)?.driver;
  const closed =
    closedCopy.data?.records.find(({ record }) => record.id === driverId)?.record ?? null;
  const figures = driverDay(requests, driverId);
  /** Delivered after the day was closed, or between its count and its close: in no closed day's sum, so said here, never left out. */
  const outside =
    closed === null
      ? []
      : figures.delivered.filter(({ id }) => !closed.requests.some((one) => one.id === id));
  const typed = handedInSchema.safeParse(cash);
  const handedIn = typed.success ? typed.data : null;
  const closedBy =
    closed === null
      ? ''
      : closed.closedBy.id === null || closed.closedBy.code === null
        ? t('reconcile.byRoot', { name: closed.closedBy.name })
        : personWords(
            {
              id: closed.closedBy.id,
              code: closed.closedBy.code,
              name: closed.closedBy.name,
            },
            codes,
          );

  async function close(amount: number | undefined) {
    setMoved(false);
    const result = await run(() =>
      api
        .closeDay(day, driverId, closeRequestFor(figures, amount))
        .catch(async (error: unknown) => {
          if (error instanceof ApiError && error.detail === RECONCILE_OFF) await page.onOff();
          throw error;
        }),
    );
    setAsking(false);
    if (result === null) return;
    // Either way the day is read again before anything is said: Closed, or the figures as they now are.
    await Promise.all([copy.check(), closedCopy.check()]);
    setMoved(result.kind !== 'closed');
  }

  // Who closed it is a person's name: their page for whoever may open staff; the owner has none.
  const closedWords =
    closed === null ? (
      ''
    ) : (
      <NamedIn
        quiet
        sentence={t('reconcile.closedLine', {
          name: NAME_MARK,
          time: minuteOf(closed.closedAt, language),
          day: dayOf(closed.closedAt, language),
        })}
        name={closedBy}
        to={closed.closedBy.id === null ? undefined : staffPathFor(page.user, closed.closedBy.id)}
      />
    );
  /** The notes the close cancelled, as the closed day names them. A day closed before it did is guessed: this driver's,
   * cancelled with no reason of their own, and not among the delivered. */
  const undelivered =
    closed === null
      ? []
      : requests.filter((one) =>
          closed.cancelled === undefined
            ? one.driver.id === driverId &&
              one.state === 'cancelled' &&
              one.cancelReason === undefined &&
              !closed.requests.some(({ id }) => id === one.id)
            : closed.cancelled.includes(one.id),
        );
  const canClose = made.whole && can(page.user, 'deliveries.canEdit');
  const notYet = day > page.today();
  const gap = closed
    ? (closed.difference ?? null)
    : handedIn === null
      ? null
      : gapOf(figures.toCollect, handedIn);
  // A day with no note holding a total has no money to collect: no cash box, and the close sends no cash.
  const cashed = figures.collects;
  const cashOf = cashed ? handedIn : undefined;
  const off = cashed && (handedIn === null || figures.tooLarge);
  const dayWords = shownDay(day, language);
  // A note's sum is drawn where it holds one: a delivered note of products with no price has none.
  const collects = seesCollect(page.user);
  const summed = collects && figures.collects;
  const badgeOf = (one: DeliveryRequest) => (
    <StatusBadge
      status={one.state}
      word={wordOf(one)}
      stepColour={colourOf(one)}
      stepIcon={iconOf(one)}
      size="sm"
    />
  );
  const back = deliveriesAddress(day);
  // The driver's name is a link to their page for whoever may open staff; anybody else reads one line of words.
  const driverTo = staffPathFor(page.user, driverId);
  const forDay = t('orders.forDay', { day: dayWords });
  const driverHead =
    driver === undefined ? undefined : driverTo === undefined ? (
      `${driver.name}\u00a0· ${forDay}`
    ) : (
      <>
        <PersonName quiet name={driver.name} to={driverTo} />
        {`\u00a0· ${forDay}`}
      </>
    );

  const deliveredCard = figures.delivered.length > 0 && (
    <NoteCard
      title={t('reconcile.deliveredHead', { n: figures.delivered.length })}
      aside={summed ? t('reconcile.collect') : undefined}
      rows={figures.delivered.map((one) => ({
        key: one.id,
        name: one.customer.name,
        number: one.number,
        to: deliveryPath(one),
        right: (collects ? collectWords(toCollectOf(one)) : undefined) ?? '',
      }))}
    />
  );
  const waitingRows = closed ? undelivered : figures.waiting;
  const waitingCard = waitingRows.length > 0 && (
    <NoteCard
      title={t(closed ? 'reconcile.undeliveredHead' : 'reconcile.waitingHead', {
        n: waitingRows.length,
      })}
      line={t(closed ? 'reconcile.undeliveredLine' : 'reconcile.waitingLine')}
      rows={waitingRows.map((one) => ({
        key: one.id,
        name: one.customer.name,
        number: one.number,
        to: deliveryPath(one),
        right: badgeOf(one),
      }))}
    />
  );
  // The cash and the close are of every day's requests: they wait for all to be read, as the server would refuse the close.
  const withMoney = closed !== null || (canClose && !notYet);
  const closing = closed === null && canClose && !notYet;

  return (
    <Loaded status={together(copy.status, closedCopy.status)} onRetry={reloadBoth}>
      {driver === undefined ? (
        <>
          <MadeDays {...made.line} />
          {/* A record's address has no app bar on a phone: the way back is the page's own. */}
          {made.whole && (
            <NotThere back={{ href: back, children: t('reconcile.back') }}>
              {t('reconcile.noRequests')}
            </NotThere>
          )}
        </>
      ) : (
        <PageShell
          title={t('reconcile.open')}
          subtitle={driverHead}
          back={{ href: back, children: t('reconcile.back') }}
          card={{
            words: driverHead,
            parent: t('nav.short.deliveries'),
          }}
          status="ready"
          onRetry={reloadBoth}
        >
          {pulling}
          <CopyFailed failed={copy.checkFailed || closedCopy.checkFailed} />
          <MadeDays {...made.line} />
          {outcome !== null && (
            <FormMessage kind="error">
              {t(outcome.kind === 'forbidden' ? 'reconcile.forbidden' : 'reconcile.failed')}
            </FormMessage>
          )}
          {moved && <FormMessage kind="warning">{t('reconcile.moved')}</FormMessage>}
          <DayLayout
            side={
              <>
                {closed && (
                  <ClosedBox
                    title={t('reconcile.closedTitle')}
                    text={closedWords}
                    recorded={
                      closed.handedIn === undefined
                        ? undefined
                        : t('reconcile.cashRecorded', {
                            // a note with nothing left to collect recorded no payment
                            n: closed.requests.filter((one) => toCollectOf(one)! > 0).length,
                          })
                    }
                  />
                )}
                {(closed ? closed.handedIn !== undefined : closing && cashed) && (
                  <MoneyCard
                    toCollect={closed?.toCollect ?? figures.toCollect}
                    cash={cash}
                    onCash={setCash}
                    readOnly={asking}
                    closed={closed?.handedIn === undefined ? null : { handedIn: closed.handedIn }}
                    gap={gap}
                  >
                    {figures.tooLarge && closed === null && (
                      <FormMessage kind="warning">{t('reconcile.tooLarge')}</FormMessage>
                    )}
                    {closing && !phone && (
                      <DayPress
                        off={off}
                        onClose={() => setAsking(true)}
                        words={t('reconcile.close')}
                      />
                    )}
                  </MoneyCard>
                )}
                {closing && !cashed && !phone && (
                  <DayPress
                    off={off}
                    onClose={() => setAsking(true)}
                    words={t('reconcile.close')}
                  />
                )}
                {closed === null && made.whole && notYet && (
                  <Caption>{t('reconcile.notYet')}</Caption>
                )}
              </>
            }
            main={
              <>
                {outside.map(
                  (one) =>
                    toCollectOf(one)! > 0 && (
                      <FormMessage key={one.id} kind="warning">
                        {t('reconcile.outside', {
                          number: one.number,
                          total: money(toCollectOf(one)!),
                        })}
                      </FormMessage>
                    ),
                )}
                {deliveredCard}
                {figures.delivered.length === 0 && made.whole && (
                  <Placeholder>{t('reconcile.noDelivered')}</Placeholder>
                )}
                {waitingCard}
              </>
            }
          />
          {phone && withMoney && (
            <DayBar
              back={back}
              backLabel={t('reconcile.back')}
              onClose={closing ? () => setAsking(true) : null}
              off={off}
              words={t('reconcile.close')}
            />
          )}
          {(!cashed || handedIn !== null) && closing && (
            <DayConfirm
              opened={asking}
              onClose={() => setAsking(false)}
              title={t('reconcile.closeAsk', { name: driver.name })}
              subject={forDay}
              toCollect={cashed ? figures.toCollect : undefined}
              handedIn={cashOf ?? undefined}
              waiting={figures.waiting.length}
              busy={busy}
              onConfirm={() => void close(cashOf ?? undefined)}
            />
          )}
        </PageShell>
      )}
    </Loaded>
  );
}
