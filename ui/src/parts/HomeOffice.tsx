import { addDays, dayCopy, type Language } from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { FormMessage } from '../components/molecules/FormMessage';
import { Tag } from '../components/atoms/Tag';
import { useCodesNow } from '../codeNow';
import { useCopies } from '../copies';
import { shownDay } from '../day';
import { useStatusWords } from '../flow';
import { driversOf, openDaysOf, type OrderRowKey, orderRows } from '../home';
import { useMoney } from '../number';
import { keptWeeks, useOrders } from '../orders';
import type { PageProps } from '../page';
import { seesCollect, seesPrices, useDeliveriesFor } from '../sees';
import { useTurns } from '../turns';
import { MadeDays } from './MadeDays';
import { CopyFailed } from './CopyAge';
import { deliveriesAddress, driverDayPath } from './DayDeliveries';
import { HomeBlock, type HomeRow } from './HomeBlock';
import classes from './HomeBlock.module.css';

/** The days before today whose drivers' closes the home looks for. */
const DAYS_BACK = 6;

/** The words of an order row. */
const ORDER_WORDS = {
  urgent: 'home.urgent',
  late: 'home.late',
  turn: 'orders.yourTurn',
  none: 'orders.onlyNoNote',
  draft: 'home.draft',
  unpaid: 'home.unpaid',
} as const satisfies Record<OrderRowKey, string>;

/** What the home reads of the orders: the rows, whether the read failed, and whether the block has nothing to say once it is read; none where the person is not shown the block (`shown` false), which reads nothing. */
export function useHomeOrders(page: PageProps, shown = true) {
  const loaded = useOrders(page, keptWeeks(page.lists, page.owedLate), undefined, {
    enabled: shown,
  });
  const words = useStatusWords(page);
  const turns = useTurns(page);
  const prices = seesPrices(page.user);
  const rows =
    loaded.data === null
      ? []
      : orderRows(loaded.data, words.flow, page.today(), {
          turns: turns.mine,
          prices,
          mine: turns.isMine,
          owed: page.owedLate,
        });
  if (!shown) return undefined;
  return {
    rows,
    failed: loaded.status === 'failed',
    reload: loaded.reload,
    checkFailed: loaded.checkFailed,
    dayMissed: loaded.dayMissed,
    empty: loaded.settled && rows.length === 0,
  };
}
export type HomeOrdersRead = NonNullable<ReturnType<typeof useHomeOrders>>;

/**
 * "Đơn hàng" on the home: what waits on the person among the orders the orders' list itself reads, each row a count that
 * opens that list with the very filter set ("Đơn gấp", "Quá hạn", "Đang xử lý", "Chưa có tài xế", "Đơn nháp", "Chưa
 * thu tiền" with what is left to take), a row only when it is not 0. Nothing is drawn when no row is; where the orders cannot
 * be read it says so, with "Thử lại", and where a check failed over what is held it says so above the rows.
 */
export function HomeOrders({ orders }: { orders: HomeOrdersRead }) {
  const { t } = useTranslation();
  const money = useMoney();
  if (orders.failed) {
    return (
      <HomeBlock title={t('nav.orders')}>
        <FormMessage
          kind="error"
          act={
            <ActionButton meaning="other" onClick={orders.reload}>
              {t('common.retry')}
            </ActionButton>
          }
        >
          {t('common.loadFailed')}
        </FormMessage>
      </HomeBlock>
    );
  }
  if (orders.rows.length === 0) return null;
  const marks: HomeRow[] = orders.rows.map(({ key, count, link, sum }) => ({
    key,
    name: t(ORDER_WORDS[key]),
    // A count is a plain bold figure, the urgent one in the danger's ink and the late one in the warning's; a count beside a sum says what it counts.
    side:
      key === 'unpaid' ? (
        <span>
          {t(count === 1 ? 'home.unpaidSumOne' : 'home.unpaidSum', { count, sum: money(sum) })}
        </span>
      ) : (
        <strong
          className={key === 'urgent' ? classes.urgent : key === 'late' ? classes.late : undefined}
        >
          {count}
        </strong>
      ),
    to: link,
  }));
  return (
    <HomeBlock title={t('nav.orders')} rows={marks}>
      <CopyFailed failed={orders.checkFailed} missed={orders.dayMissed} />
    </HomeBlock>
  );
}

/** What the home reads of the deliveries of today and the six days before, and of the closes of those days. */
export function useHomeToday(page: PageProps, shown = true) {
  const collects = seesCollect(page.user);
  const day = page.today();
  const codes = useCodesNow(page, shown ? ['staff'] : []);
  const from = addDays(day, -DAYS_BACK);
  const copy = useDeliveriesFor(page, from, codes, day, { enabled: shown });
  const { made } = copy;
  const records = copy.data?.records.map(({ record }) => record) ?? [];
  const days = Array.from({ length: DAYS_BACK + 1 }, (_, back) => addDays(day, back - DAYS_BACK));
  // A company that does not reconcile is asked for no close, so no day reads closed or left open.
  const reconciles = page.reconciles !== false;
  const closes = useCopies(
    shown && reconciles ? days.map((one) => dayCopy('closed-days', one)) : [],
    page,
  );
  const closedOn = days.map((one, at) => ({
    day: one,
    closed: closes.held[at]?.records.map(({ record }) => record),
  }));
  const todays = driversOf(records, day, closedOn[DAYS_BACK].closed ?? []);
  const open = made.whole ? openDaysOf(records, closedOn.slice(0, DAYS_BACK)) : [];
  if (!shown) return undefined;
  return {
    collects,
    day,
    made,
    todays,
    open,
    reconciles,
    // whether today's closes are known: a day not read is no day left open
    closesRead: !reconciles || closedOn[DAYS_BACK].closed !== undefined,
    failed: copy.checkFailed || closes.heldFailed,
    missed: closes.dayMissed,
    empty: made.whole && todays.length === 0 && open.length === 0,
  };
}
export type HomeTodayRead = NonNullable<ReturnType<typeof useHomeToday>>;

/**
 * "Lịch giao hàng hôm nay" on the home: a row a driver who holds a note of today (how many notes and how many delivered, the cash to
 * hand in or "Đã chốt sổ" once the day is closed), each opening that driver's day (the day's notes list where the company does not reconcile, which reads no close); under it "Chưa chốt sổ", a row for each
 * driver and day of the six days before that delivered something and was never closed. No count and no sum is drawn before every
 * day is read.
 */
export function HomeToday({ today }: { today: HomeTodayRead }) {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const { collects, day, made, todays, open, reconciles, closesRead, failed, missed } = today;
  const failure = <CopyFailed failed={failed} missed={missed} />;
  if (todays.length === 0 && open.length === 0) {
    return made.whole ? null : (
      <HomeBlock title={t('home.today')}>
        <MadeDays {...made.line} />
      </HomeBlock>
    );
  }
  const notes = todays.reduce((sum, row) => sum + row.notes, 0);
  /** The cash a driver is to hand in, said to whoever is drawn it, where there is any. */
  const due = (held: boolean, toCollect: number) =>
    collects && held && toCollect > 0 ? t('home.dueCash', { amount: money(toCollect) }) : undefined;
  const rowsOfToday: HomeRow[] = todays.map(
    ({ driver, notes: n, done, toCollect, collects: held, closed }) => ({
      key: driver.id,
      name: driver.name,
      line: made.whole
        ? [
            t('orders.notesOfDone', { n, done }),
            closed || !closesRead ? undefined : due(held, toCollect),
          ]
            .filter(Boolean)
            .join(' · ')
        : undefined,
      side: closed ? <Tag meaning="success">{t('reconcile.closedTitle')}</Tag> : undefined,
      to: reconciles ? driverDayPath(day, driver.id) : deliveriesAddress(day),
    }),
  );
  const rowsOpen: HomeRow[] = open.map(({ day: one, driver, toCollect, collects: held }) => ({
    key: `${one}-${driver.id}`,
    name: `${driver.name} · ${shownDay(one, i18n.language as Language)}`,
    line: due(held, toCollect),
    to: driverDayPath(one, driver.id),
  }));
  return (
    <>
      {todays.length > 0 && (
        <HomeBlock
          title={made.whole ? `${t('home.today')} · ${notes}` : t('home.today')}
          rows={rowsOfToday}
        >
          {failure}
          <MadeDays {...made.line} />
        </HomeBlock>
      )}
      {rowsOpen.length > 0 && <HomeBlock title={t('home.open')} rows={rowsOpen} />}
    </>
  );
}
