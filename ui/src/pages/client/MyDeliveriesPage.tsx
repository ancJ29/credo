import { type CSSProperties, useState } from 'react';
import type { DeliveryRequest, Language } from '@credo/shared';
import { Drawer, Stack, Tabs, Text } from '@mantine/core';
import { IconBolt, IconFilter2 } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { shownDay } from '../../day';
import { Loaded } from '../../frame/Loaded';
import { useMoney } from '../../number';
import { useStateWord, useStatusWords } from '../../flow';
import { StatusBadge } from '../../components/atoms/StatusBadge';
import { NoteMark } from '../../components/atoms/NoteMark';
import { Tag } from '../../components/atoms/Tag';
import { flowTone } from '../../design-system/tokens';
import { BottomSheet } from '../../components/atoms/BottomSheet';
import { useCorrectedWords } from '../../parts/CorrectedNotice';
import {
  driverTabKeys,
  firstFilled,
  groupOf,
  isWaitingTab,
  NO_FILTER,
  passes,
  tabRows,
  WAITING_GROUPS,
  type DriverFilter,
} from '../../driverTabs';
import { isLate, isUrgent } from '../../deliveryMarks';
import type { PageProps } from '../../page';
import { PageHeader } from '../../components/organisms/PageHeader';
import { CopyFailed } from '../../parts/CopyAge';
import { MadeDays } from '../../parts/MadeDays';
import { useCodesNow } from '../../codeNow';
import { deliveryPath, useDeliveryQuick } from '../../parts/DayDeliveries';
import { addressOf } from '../../parts/OrderParts';
import { plainPress } from '../../quick';
import { seesPrices, useCarried } from '../../sees';
import { usePhone } from '../../usePhone';
import classes from './MyDeliveriesPage.module.css';

const TAB_KEY = 'tab';

/** The signed-in driver's own requests as tabs by where each stands (each status of the waiting stage, "Đã giao", "Không giao"), each tab with its count once every day is read. A waiting tab holds every waiting request of the driver, of any day, in groups by how soon (late, today, tomorrow, later) and is narrowed by "Lọc"; the other two the last seven days, a group a day. Each is a card to open with its number, customer, address and the total to collect. */
export function MyDeliveriesPage(page: PageProps) {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const day = page.today();
  const { all, made, ...copies } = useCarried(page);
  // A phone's press goes to the page at once.
  const codes = useCodesNow(page, ['customers', 'products']);
  const words = useStatusWords(page);
  const stateWord = useStateWord();
  const quick = useDeliveryQuick(all, codes, {
    own: true,
    prices: seesPrices(page.user),
    word: (request) => words.of('request', request),
    colour: (request) => words.colourOf('request', request),
    icon: (request) => words.iconOf('request', request),
  });
  const phone = usePhone();
  const correctedWords = useCorrectedWords();
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState<DriverFilter>(NO_FILTER);
  const shown = (one: string) => shownDay(one, i18n.language as Language);
  /** A day as day and month, "04/11". */
  const dateOf = (one: string) => `${one.slice(8)}/${one.slice(5, 7)}`;
  const keys = driverTabKeys(words.flow);
  const rowsOf = (tab: string) => tabRows(words.flow, all, tab, day);
  const asked = params.get(TAB_KEY);
  const open =
    asked !== null && keys.includes(asked) ? asked : firstFilled(keys, (tab) => rowsOf(tab).length);
  const label = (tab: string) =>
    tab === 'cancelled'
      ? t('myDeliveries.tabNot')
      : (words.named('request', tab) ?? stateWord(tab));

  const card = (request: DeliveryRequest) => {
    const late = isLate(request, day);
    const address = addressOf(request);
    return (
      <Link
        key={request.id}
        to={deliveryPath(request, true)}
        className={classes.row}
        data-late={late}
        data-testid="driver-card"
        onClick={phone ? undefined : plainPress(() => quick.open(request.id))}
      >
        <span className={classes.top}>
          <span className={classes.customer}>{request.customer.name}</span>
          {request.total !== undefined && (
            <span className={classes.amount}>{money(request.total)}</span>
          )}
        </span>
        {address !== '' && <span className={classes.address}>{address}</span>}
        <span className={classes.meta}>
          {request.state === 'waiting' ? (
            <>
              {late && <NoteMark kind="late" />}
              {isUrgent(request) && <NoteMark kind="urgent" />}
            </>
          ) : (
            <StatusBadge
              status={request.state}
              word={words.of('request', request)}
              stepColour={words.colourOf('request', request)}
              stepIcon={words.iconOf('request', request)}
              size="sm"
            />
          )}
          <span className={classes.number}>{request.number}</span>
          {request.day !== day && (
            <span>{`· ${t('myDeliveries.sinceShort', { date: dateOf(request.day) })}`}</span>
          )}
          {request.state === 'waiting' && request.corrected && (
            <Tag meaning="warning">{correctedWords(request.corrected.at)}</Tag>
          )}
        </span>
        {request.state === 'cancelled' && request.cancelReason !== undefined && (
          <span className={classes.why}>
            {t('orders.cancelledWhy', { reason: request.cancelReason })}
          </span>
        )}
      </Link>
    );
  };

  /** A group's card: its name (the late one in the danger's ink) and how many notes it holds, then its rows. */
  const group = (key: string, title: string, rows: DeliveryRequest[]) => (
    <section key={key} className={classes.card} aria-label={title}>
      <div className={classes.groupHead}>
        <h3
          className={classes.groupName}
          style={key === 'late' ? { color: flowTone('danger')?.text } : undefined}
        >
          {title}
        </h3>
        <span className={classes.count}>{t('orders.notesOf', { n: rows.length })}</span>
      </div>
      {rows.map(card)}
    </section>
  );

  const groupWords = {
    late: t('orders.late'),
    today: t('orders.dayToday'),
    tomorrow: t('orders.dayTomorrow'),
    later: t('myDeliveries.later'),
  };
  const kept = (tab: string, narrowed: DriverFilter) =>
    rowsOf(tab).filter((one) => passes(one, narrowed, day));
  const panel = (tab: string) => {
    const rows = isWaitingTab(tab) ? kept(tab, filter) : rowsOf(tab);
    const groups = isWaitingTab(tab)
      ? WAITING_GROUPS.map((group) => ({
          key: group,
          title: groupWords[group],
          // The urgent first in a group, the rest as the tab holds them (by day, then number): a stable sort.
          rows: rows
            .filter((one) => groupOf(one, day) === group)
            .sort((a, b) => Number(isUrgent(b)) - Number(isUrgent(a))),
        }))
      : [...new Set(rows.map((one) => one.day))].map((one) => ({
          key: one,
          title: shown(one),
          rows: rows.filter((row) => row.day === one),
        }));
    return (
      <Stack gap="md">
        {isWaitingTab(tab) && <DriverFilterBar filter={filter} onChange={setFilter} />}
        {groups
          .filter(({ rows: held }) => held.length > 0)
          .map(({ key, title, rows: held }) => group(key, title, held))}
        {/* Until every day is read the list may be missing a request made long ago: no "none" before. */}
        {rows.length === 0 && made.whole && <Text c="dimmed">{t('myDeliveries.tabEmpty')}</Text>}
      </Stack>
    );
  };

  return (
    <Stack gap="md" className={classes.page}>
      <PageHeader title={t('nav.myDeliveries')} />
      <CopyFailed failed={copies.checkFailed} />
      <Loaded status={copies.status} onRetry={copies.reload}>
        <Tabs
          value={open}
          onChange={(next) => setParams({ [TAB_KEY]: next as string }, { replace: true })}
          keepMounted={false}
        >
          <Tabs.List className={classes.tabs}>
            {keys.map((tab) => (
              <Tabs.Tab
                key={tab}
                value={tab}
                className={classes.tab}
                classNames={{ tabSection: classes.section }}
                rightSection={
                  made.whole ? (
                    <span className={classes.pill}>{rowsOf(tab).length}</span>
                  ) : undefined
                }
              >
                {label(tab)}
              </Tabs.Tab>
            ))}
          </Tabs.List>
          <Tabs.Panel value={open} pt="md">
            {panel(open)}
          </Tabs.Panel>
        </Tabs>
        <MadeDays {...made.line} />
      </Loaded>
      {quick.sheet}
    </Stack>
  );
}

/** The two filters of a waiting tab: "Lọc · <day>" opening a bottom sheet of the delivery day as big radio rows (every day, late, today, tomorrow, later), and "Chỉ gấp", a toggle of the urgent alone (an amber bolt; on, an amber ground and edge). */
function DriverFilterBar({
  filter,
  onChange,
}: {
  filter: DriverFilter;
  onChange: (next: DriverFilter) => void;
}) {
  const { t } = useTranslation();
  const [opened, setOpened] = useState(false);
  const warning = flowTone('warning');
  const dayWords = {
    '': t('myDeliveries.allDays'),
    late: t('orders.late'),
    today: t('orders.dayToday'),
    tomorrow: t('orders.dayTomorrow'),
    later: t('myDeliveries.later'),
  };
  return (
    <>
      <div className={classes.filters}>
        <button
          type="button"
          className={`${classes.filter} ${classes.day}`}
          aria-haspopup="dialog"
          onClick={() => setOpened(true)}
        >
          <IconFilter2 size={20} aria-hidden />
          {t('myDeliveries.filterDay', { day: dayWords[filter.day] })}
        </button>
        <button
          type="button"
          className={filter.urgent ? `${classes.filter} ${classes.on}` : classes.filter}
          style={{ '--warn-bg': warning?.tint, '--warn-edge': warning?.solid } as CSSProperties}
          aria-pressed={filter.urgent}
          onClick={() => onChange({ ...filter, urgent: !filter.urgent })}
        >
          <IconBolt size={20} className={classes.bolt} aria-hidden />
          {t('myDeliveries.onlyUrgent')}
        </button>
      </div>
      <BottomSheet
        opened={opened}
        onClose={() => setOpened(false)}
        title={t('myDeliveries.filterTitle')}
        closeLabel={t('parts.close')}
      >
        <Drawer.Body>
          <div role="radiogroup" aria-label={t('orders.filterDay')} className={classes.choices}>
            {(['', ...WAITING_GROUPS] as const).map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={filter.day === value}
                className={
                  filter.day === value ? `${classes.choice} ${classes.chosen}` : classes.choice
                }
                onClick={() => {
                  onChange({ ...filter, day: value });
                  setOpened(false);
                }}
              >
                <span className={classes.radio} aria-hidden />
                {dayWords[value]}
              </button>
            ))}
          </div>
        </Drawer.Body>
      </BottomSheet>
    </>
  );
}
