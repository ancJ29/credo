import { useState } from 'react';
import { toCollectOf } from '@credo/shared';
import type { DeliveryRequest, Language } from '@credo/shared';
import { Stack } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { shortDay, shownDay } from '../../day';
import { Loaded } from '../../frame/Loaded';
import { useCollectWords } from '../../number';
import { useStateWord, useStatusWords } from '../../flow';
import { StatusBadge } from '../../components/atoms/StatusBadge';
import { NoteMark } from '../../components/atoms/NoteMark';
import { Tag } from '../../components/atoms/Tag';
import { Caption } from '../../components/atoms/Caption';
import { PageTabs } from '../../components/organisms/PageTabs';
import { DriverFilterBar } from '../../parts/DriverFilterBar';
import { DriverGroup } from '../../parts/DriverGroup';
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
  const collectWords = useCollectWords();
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
            <span className={classes.amount}>{collectWords(toCollectOf(request))}</span>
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
            <span>{`· ${t('myDeliveries.sinceShort', { date: shortDay(request.day) })}`}</span>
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
    <DriverGroup
      key={key}
      title={title}
      count={t('orders.notesOf', { n: rows.length })}
      late={key === 'late'}
    >
      {rows.map(card)}
    </DriverGroup>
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
        {rows.length === 0 && made.whole && <Caption>{t('myDeliveries.tabEmpty')}</Caption>}
      </Stack>
    );
  };

  return (
    <Stack gap="md" className={classes.page}>
      <PageHeader title={t('nav.myDeliveries')} />
      <CopyFailed failed={copies.checkFailed} />
      <Loaded status={copies.status} onRetry={copies.reload}>
        <PageTabs
          tabs={keys.map((tab) => ({
            value: tab,
            label: label(tab),
            // Only the open tab's rows are worked out.
            panel: tab === open ? panel(tab) : null,
            ...(made.whole ? { count: rowsOf(tab).length } : {}),
          }))}
          value={open}
          onChange={(next) => setParams({ [TAB_KEY]: next }, { replace: true })}
        />
        <MadeDays {...made.line} />
      </Loaded>
      {quick.sheet}
    </Stack>
  );
}
