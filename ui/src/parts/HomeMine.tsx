import {
  dayCopy,
  type DeliveryRequest,
  type Language,
  type Reconciliation,
  toCollectOf,
} from '@credo/shared';
import { Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { NoteMark } from '../components/atoms/NoteMark';
import { StopNumber } from '../components/atoms/StopNumber';
import { TYPE } from '../design-system/tokens';
import { useCopy } from '../copies';
import { textIn } from '../listSheet';
import { isLate, isUrgent } from '../deliveryMarks';
import { timeOn } from '../day';
import { carriedToday } from '../home';
import { useCollectWords, useMoney } from '../number';
import type { PageProps } from '../page';
import { carries, useCarried } from '../sees';
import { useWide } from '../useWide';
import { type Stops, useStops } from '../stops';
import { useChangedNotes } from '../useChanged';
import { CallAndMap } from './CallAndMap';
import { CopyFailed } from './CopyAge';
import { deliveryPath } from './DayDeliveries';
import { ClosedBox } from './DayClose';
import { FilledCustomer, useContactFix } from './CustomerContact';
import { HomeBlock, type HomeRow } from './HomeBlock';
import { MadeDays } from './MadeDays';
import { SectionCard } from '../components/organisms/SectionCard';
import classes from './HomeBlock.module.css';

/** What the home reads of a person's own deliveries: what they carry, the close of today's day and the figures of it. `nothing` is no note left and none delivered; `empty` that, with every day read. Where the person is not shown the block (`shown` false) nothing is read and the answer is none. */
export function useHomeMine(page: PageProps): HomeMineRead;
export function useHomeMine(page: PageProps, shown: boolean): HomeMineRead | undefined;
export function useHomeMine(page: PageProps, shown = true): HomeMineRead | undefined {
  const carried = useCarried(page, { enabled: shown });
  const day = page.today();
  // A company that does not reconcile is asked for no close, and one held from before is not drawn.
  const reconciles = page.reconciles !== false;
  const closedCopy = useCopy(dayCopy('closed-days', day), page, {
    every: true,
    enabled: shown && reconciles,
  });
  const stops = useStops(page, carried.all);
  const figures = carriedToday(carried, day, stops?.sort);
  const closed = reconciles
    ? closedCopy.data?.records.find(({ record }) => carries(page.user, record))?.record
    : undefined;
  const nothing = figures.left === 0 && figures.delivered === 0;
  return shown
    ? {
        carried,
        day,
        figures,
        stops,
        closed,
        nothing,
        empty: carried.made.whole && nothing,
        stopped: carried.all.some((one) => one.day === day && one.state === 'cancelled'),
      }
    : undefined;
}
export type HomeMineRead = {
  carried: ReturnType<typeof useCarried>;
  day: string;
  figures: ReturnType<typeof carriedToday>;
  /** The driver's round, null where the company has none. */
  stops: Stops | null;
  closed: Reconciliation | undefined;
  nothing: boolean;
  empty: boolean;
  /** A note of today was cancelled or not delivered: "all delivered" and "none today" would both be untrue. */
  stopped: boolean;
};

/** What a driver's home says where they hold no note: the read's failure and how far it has read, and, once every day is read, that there is none today with the way to the list. */
export function HomeNoNotes({ mine }: { mine: HomeMineRead }) {
  const { t } = useTranslation();
  const { made } = mine.carried;
  return (
    <HomeBlock title={t('nav.myDeliveries')}>
      <CopyFailed failed={mine.carried.checkFailed} />
      {!made.stopped && <MadeDays {...made.line} />}
      {made.whole && (
        <>
          <Text {...TYPE.caption}>{t(mine.stopped ? 'home.noneWaiting' : 'home.noNotes')}</Text>
          <ActionButton meaning="other" wide to="/my-deliveries">
            {t('nav.myDeliveries')}
          </ActionButton>
        </>
      )}
    </HomeBlock>
  );
}

/**
 * A person's own deliveries on the home (only for whoever may be named a driver, who is shown every sum a delivery collects): from two notes left how many and the cash on them, the next one as a card (the late first,
 * then the urgent, then by number: the office's order of a driver's day) with the customer, the address, the money to collect
 * and "Gọi", "Bản đồ" and "Mở phiếu giao" (on a PC no press and no row's link to a note: the driver's page is not for a PC); the others as rows, and one row for what was delivered today. With nothing left and
 * something delivered, "Đã giao hết" and the cash to hand in, or the close's box once the office closed the day. Drawn only
 * where there is something (`mine.nothing` false); the driver's own home says the rest (`HomeNoNotes`).
 */
export function HomeMine({ page, mine }: { page: PageProps; mine: HomeMineRead }) {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const collectWords = useCollectWords();
  const { carried, day, figures, stops, closed } = mine;
  const { made } = carried;
  const language = i18n.language as Language;
  const { next, rest, left, delivered } = figures;
  // The driver's page is a phone's and a tablet's: a PC is offered no way to it.
  const wide = useWide();
  // The next one's missing phone and address are added from here, by the delivery page's own window.
  const fix = useContactFix(page, next?.customer, true);
  const failure = <CopyFailed failed={carried.checkFailed} />;
  const reading = !made.stopped && <MadeDays {...made.line} />;
  const nextSlot = next && stops?.slot(next);
  const changed = useChangedNotes(page);
  const nextChanged = next !== undefined && changed(next) !== undefined;
  /** What a round says of a note with no number yet: that it has no point, or was given since. */
  const markOf = (one: DeliveryRequest) =>
    stops?.noPlace(one) ? t('stops.noPlace') : stops?.notYet(one) ? t('stops.notYet') : undefined;
  const nextMark = next && markOf(next);
  const rows: HomeRow[] = [
    ...rest.map((one) => {
      const slot = stops?.slot(one);
      const late = isLate(one, day);
      const mark = markOf(one);
      const urgent = isUrgent(one);
      const moved = changed(one) !== undefined;
      const number = mark === undefined ? one.number : `${one.number} · ${mark}`;
      return {
        key: one.id,
        ...(slot ? { lead: <StopNumber n={slot.n} /> } : {}),
        name: one.customer.name,
        // Every late or urgent one is marked, not only the card's: the number, then "Quá hạn", "Gấp" and, on a changed one, "Vừa đổi".
        line:
          late || urgent || moved ? (
            <span className={classes.marks}>
              <span>{number}</span>
              {late && <NoteMark kind="late" />}
              {urgent && <NoteMark kind="urgent" />}
              {moved && <NoteMark kind="changed" />}
            </span>
          ) : (
            number
          ),
        side: collectWords(toCollectOf(one)),
        ...(wide ? {} : { to: deliveryPath(one, true) }),
      };
    }),
    ...(delivered > 0 && left > 0
      ? [
          {
            key: 'delivered',
            name: `${t('home.delivered')} · ${delivered}`,
            side: figures.handIn > 0 ? money(figures.handIn) : undefined,
            to: '/my-deliveries?tab=delivered',
          },
        ]
      : []),
  ];
  return (
    <HomeBlock title={t('nav.myDeliveries')} rows={rows}>
      {failure}
      {reading}
      {fix.dialog}
      {next && (
        <>
          {/* With one note the line would only repeat the card under it. */}
          {made.whole && left > 1 && (
            <Text {...TYPE.caption}>
              {figures.toCollect > 0
                ? `${t('home.left', { n: left })} · ${money(figures.toCollect)}`
                : t('home.left', { n: left })}
            </Text>
          )}
          <SectionCard title={next.customer.name} asWritten>
            <FilledCustomer page={page} customer={next.customer}>
              {(customer) => (
                <>
                  <Text {...TYPE.caption}>{textIn(customer.extra['address'])}</Text>
                  <CallAndMap customer={customer} onAdd={fix.act?.onClick} />
                </>
              )}
            </FilledCustomer>
            {(isLate(next, day) || isUrgent(next) || nextChanged || nextSlot || nextMark) && (
              <div className={nextSlot ? `${classes.marks} ${classes.round}` : classes.marks}>
                {nextSlot && <StopNumber n={nextSlot.n} />}
                {isLate(next, day) && <NoteMark kind="late" />}
                {isUrgent(next) && <NoteMark kind="urgent" />}
                {nextChanged && <NoteMark kind="changed" />}
                {nextMark && <span className={classes.line}>{nextMark}</span>}
              </div>
            )}
            {next.total !== undefined && (
              <div className={classes.collect}>
                <span>{t('myDeliveries.collectLabel')}</span>
                <span>{collectWords(toCollectOf(next))}</span>
              </div>
            )}
            {!wide && (
              <ActionButton meaning="main" wide to={deliveryPath(next, true)}>
                {t('home.openNote')}
              </ActionButton>
            )}
          </SectionCard>
        </>
      )}
      {made.whole && !next && delivered > 0 && (
        <>
          {closed ? (
            <ClosedBox
              title={t('reconcile.closedTitle')}
              text={timeOn(closed.closedAt, day, language)}
              recorded={
                closed.handedIn === undefined
                  ? undefined
                  : t('reconcile.closeCash', { amount: money(closed.handedIn) })
              }
            />
          ) : (
            <SectionCard title={t(mine.stopped ? 'home.noneWaiting' : 'home.allDone')}>
              {figures.handIn > 0 && (
                <div className={classes.collect}>
                  <span>{t('home.toHandIn')}</span>
                  <span>{money(figures.handIn)}</span>
                </div>
              )}
            </SectionCard>
          )}
        </>
      )}
    </HomeBlock>
  );
}
