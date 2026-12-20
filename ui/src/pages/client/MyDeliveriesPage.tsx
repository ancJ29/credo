import { useState } from 'react';
import type { DeliveryRequest, Language } from '@credo/shared';
import { Drawer, SegmentedControl, Stack, Text } from '@mantine/core';
import { IconBolt, IconFilter2, IconMapPin } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { shownDay } from '../../day';
import { Loaded } from '../../frame/Loaded';
import { useMoney } from '../../number';
import { useStateWord, useStatusWords } from '../../flow';
import { StatusBadge } from '../../components/atoms/StatusBadge';
import { NoteMark } from '../../components/atoms/NoteMark';
import { Tag } from '../../components/atoms/Tag';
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
import { driverVars, mapTarget } from '../../design-system/driverTokens';
import { PageHeader } from '../../components/organisms/PageHeader';
import { CopyFailed } from '../../parts/CopyAge';
import { MadeDays } from '../../parts/MadeDays';
import { useCodesNow } from '../../codeNow';
import { deliveryPath, useDeliveryQuick } from '../../parts/DayDeliveries';
import { addressOf, mapUrlOf } from '../../parts/OrderParts';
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
    const target = mapTarget(mapUrlOf(request), address);
    return (
      <div key={request.id} className={classes.card} data-late={late} data-testid="driver-card">
        <div className={classes.row}>
          <span className={classes.number}>{request.number}</span>
          {request.state === 'waiting' ? (
            (late || isUrgent(request)) && (
              <span className={classes.marks}>
                {late && <NoteMark kind="late" size="driver" />}
                {isUrgent(request) && <NoteMark kind="urgent" size="driver" />}
              </span>
            )
          ) : (
            <StatusBadge
              status={request.state}
              word={words.of('request', request)}
              stepColour={words.colourOf('request', request)}
              stepIcon={words.iconOf('request', request)}
              size="driver"
            />
          )}
        </div>
        {request.day !== day && (
          <p className={classes.since}>{t('myDeliveries.since', { day: shown(request.day) })}</p>
        )}
        {request.state === 'waiting' && request.corrected && (
          <div>
            <Tag meaning="warning">{correctedWords(request.corrected.at)}</Tag>
          </div>
        )}
        <Link
          to={deliveryPath(request, true)}
          className={classes.open}
          onClick={phone ? undefined : plainPress(() => quick.open(request.id))}
        >
          {request.customer.name}
        </Link>
        {address !== '' && (
          <div className={classes.row}>
            <span className={classes.address}>{address}</span>
            {target !== '' && (
              // The map is its own press, above the card's link.
              <a
                className={classes.map}
                href={target}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t('myDeliveries.mapOf', { name: request.customer.name })}
              >
                <IconMapPin size={22} aria-hidden />
              </a>
            )}
          </div>
        )}
        {request.note !== undefined && (
          <p className={classes.note}>{t('orders.noteShown', { note: request.note })}</p>
        )}
        {request.state === 'cancelled' && request.cancelReason !== undefined && (
          <p className={classes.note}>
            {t('orders.cancelledWhy', { reason: request.cancelReason })}
          </p>
        )}
        <div className={classes.money}>
          <span className={classes.moneyLabel}>{t('myDeliveries.collectLabel')}</span>
          <span className={classes.amount}>{money(request.total)}</span>
        </div>
      </div>
    );
  };

  const heading = (key: string, title: string, count: number) => (
    <h3
      key={key}
      className={key === 'late' ? `${classes.head} ${classes.late}` : classes.head}
    >{`${title} · ${count}`}</h3>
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
          rows: rows.filter((one) => groupOf(one, day) === group),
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
          .filter(({ rows: group }) => group.length > 0)
          .map(({ key, title, rows: group }) => (
            <Stack key={key} gap="sm">
              {heading(key, title, group.length)}
              {group.map(card)}
            </Stack>
          ))}
        {/* Until every day is read the list may be missing a request made long ago: no "none" before. */}
        {rows.length === 0 && made.whole && <Text c="dimmed">{t('myDeliveries.tabEmpty')}</Text>}
      </Stack>
    );
  };

  return (
    <Stack gap="md" className={classes.page} style={driverVars()}>
      <PageHeader title={t('nav.myDeliveries')} />
      <CopyFailed failed={copies.checkFailed} />
      <Loaded status={copies.status} onRetry={copies.reload}>
        <SegmentedControl
          fullWidth
          className={classes.tabs}
          value={open}
          onChange={(next) => setParams({ [TAB_KEY]: next }, { replace: true })}
          data={keys.map((tab) => ({
            value: tab,
            label: (
              <span className={classes.tab}>
                {made.whole && <span className={classes.count}>{rowsOf(tab).length}</span>}
                {label(tab)}
              </span>
            ),
          }))}
          transitionDuration={0}
          styles={{ label: { padding: 0 } }}
        />
        {panel(open)}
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
          <IconFilter2 size={22} aria-hidden />
          {t('myDeliveries.filterDay', { day: dayWords[filter.day] })}
        </button>
        <button
          type="button"
          className={filter.urgent ? `${classes.filter} ${classes.on}` : classes.filter}
          aria-pressed={filter.urgent}
          onClick={() => onChange({ ...filter, urgent: !filter.urgent })}
        >
          <IconBolt size={22} className={classes.bolt} aria-hidden />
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
