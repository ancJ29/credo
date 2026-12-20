import { addDays, dayCopy } from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { Tag } from '../components/atoms/Tag';
import { NoteMark } from '../components/atoms/NoteMark';
import { useCodesNow } from '../codeNow';
import { useCopies } from '../copies';
import { useStatusWords } from '../flow';
import { driversOf, openDaysOf, type OrderRowKey, orderRows } from '../home';
import { useMoney } from '../number';
import { keptWeeks, useOrders } from '../orders';
import type { PageProps } from '../page';
import { seesCollect, seesPrices, useDeliveriesFor } from '../sees';
import { useTurns } from '../turns';
import { MadeDays } from './MadeDays';
import { CopyFailed } from './CopyAge';
import { driverDayPath } from './DayDeliveries';
import { HomeBlock, type HomeRow, type Report, useReportEmpty } from './HomeBlock';

/** The days before today whose drivers' closes the home looks for. */
const DAYS_BACK = 6;

/** The words of an order row. */
const ORDER_WORDS = {
  urgent: 'home.urgent',
  late: 'home.late',
  turn: 'orders.yourTurn',
  none: 'orders.dayNone',
  draft: 'home.draft',
  unpaid: 'home.unpaid',
} as const satisfies Record<OrderRowKey, string>;

/**
 * "Đơn hàng" on the home: what waits on the person among the orders the orders' list itself reads, each row a count that
 * opens that list with the very filter set ("Đơn gấp", "Giao trễ", "Cần bạn xử lý", "Chưa hẹn ngày", "Đơn nháp", "Chưa
 * thu tiền" with what is left to take), a row only when it is not 0. Nothing is drawn when no row is.
 */
export function HomeOrders({ page, report }: { page: PageProps; report?: Report }) {
  const { t } = useTranslation();
  const money = useMoney();
  const loaded = useOrders(page, keptWeeks(page.lists));
  const words = useStatusWords(page);
  const turns = useTurns(page, words.flow);
  const prices = seesPrices(page.user);
  const rows =
    loaded.data === null
      ? []
      : orderRows(loaded.data, words.flow, page.today(), {
          turns: turns.mine,
          prices,
          mine: (order) => turns.isMine(order, loaded.liveOf(order.id)),
        });
  useReportEmpty(report, 'orders', loaded.settled && rows.length === 0);
  if (rows.length === 0) return null;
  const marks: HomeRow[] = rows.map(({ key, count, link, sum }) => ({
    key,
    name: t(ORDER_WORDS[key]),
    side: (
      <>
        {key === 'urgent' && <NoteMark kind="urgent" />}
        {key === 'late' && <NoteMark kind="late" />}
        {key === 'unpaid' && <span>{money(sum)}</span>}
        <strong>{count}</strong>
      </>
    ),
    to: link,
  }));
  return <HomeBlock title={t('nav.orders')} rows={marks} />;
}

/**
 * "Giao hàng hôm nay" on the home: a row a driver who holds a note of today (how many notes and how many delivered, the cash to
 * bring back or "Đã chốt sổ" once the day is closed), each opening that driver's day; under it "Chưa chốt sổ", a row for each
 * driver and day of the six days before that delivered something and was never closed. No count and no sum is drawn before every
 * day is read.
 */
export function HomeToday({ page, report }: { page: PageProps; report?: Report }) {
  const { t } = useTranslation();
  const money = useMoney();
  const collects = seesCollect(page.user);
  const day = page.today();
  const codes = useCodesNow(page, ['staff']);
  const from = addDays(day, -DAYS_BACK);
  const copy = useDeliveriesFor(page, from, codes, day);
  const { made } = copy;
  const records = copy.data?.records.map(({ record }) => record) ?? [];
  const days = Array.from({ length: DAYS_BACK + 1 }, (_, back) => addDays(day, back - DAYS_BACK));
  const closes = useCopies(
    days.map((one) => dayCopy('closed-days', one)),
    page,
  );
  const closedOn = days.map((one, at) => ({
    day: one,
    closed: closes.held[at]?.records.map(({ record }) => record),
  }));
  const todays = driversOf(records, day, closedOn[DAYS_BACK].closed ?? []);
  const open = made.whole ? openDaysOf(records, closedOn.slice(0, DAYS_BACK)) : [];
  useReportEmpty(report, 'today', made.whole && todays.length === 0 && open.length === 0);
  const failure = <CopyFailed failed={copy.checkFailed || closes.heldFailed} />;
  if (todays.length === 0 && open.length === 0) {
    return made.whole ? null : (
      <HomeBlock title={t('home.today')}>
        <MadeDays {...made.line} />
      </HomeBlock>
    );
  }
  const notes = todays.reduce((sum, row) => sum + row.notes, 0);
  const rowsOfToday: HomeRow[] = todays.map(
    ({ driver, notes: n, done, toCollect, collects: held, closed }) => ({
      key: driver.id,
      name: driver.name,
      line: made.whole ? t('orders.notesOfDone', { n, done }) : undefined,
      side: closed ? (
        <Tag meaning="success">{t('reconcile.closedTitle')}</Tag>
      ) : collects && held && made.whole ? (
        money(toCollect)
      ) : undefined,
      to: driverDayPath(day, driver.id),
    }),
  );
  const rowsOpen: HomeRow[] = open.map(({ day: one, driver, toCollect, collects: held }) => ({
    key: `${one}-${driver.id}`,
    name: `${driver.name} · ${`${one.slice(8)}/${one.slice(5, 7)}`}`,
    side: collects && held ? money(toCollect) : undefined,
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
