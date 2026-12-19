import { useState } from 'react';
import type { DeliveryRequest, Language } from '@credo/shared';
import { Group, Paper, Stack, Text, Title } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { shownDay } from '../../day';
import { Loaded } from '../../frame/Loaded';
import { useMoney } from '../../number';
import { useStateWord, useStatusWords } from '../../flow';
import { StatusMarked } from '../../parts/StatusMarked';
import { Tag } from '../../components/atoms/Tag';
import { useCorrectedWords } from '../../parts/CorrectedNotice';
import { PageTabs } from '../../components/organisms/PageTabs';
import { FilterDrawer, type FilterGroup } from '../../components/organisms/FilterDrawer';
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
import { TYPE, WEIGHTS } from '../../design-system/tokens';
import { PageHeader } from '../../components/organisms/PageHeader';
import { CopyFailed } from '../../parts/CopyAge';
import { MadeDays } from '../../parts/MadeDays';
import { useCodesNow } from '../../codeNow';
import { deliveryPath, useDeliveryQuick } from '../../parts/DayDeliveries';
import { MapLink } from '../../components/atoms/MapLink';
import { addressOf, mapUrlOf, NoteLine } from '../../parts/OrderParts';
import { plainPress } from '../../quick';
import { seesPrices, useCarried } from '../../sees';
import { usePhone } from '../../usePhone';

const TAB_KEY = 'tab';
const FILTER_DAYS = ['late', 'today', 'tomorrow'] as const;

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
  const label = (tab: string) => {
    const name =
      tab === 'cancelled'
        ? t('myDeliveries.tabNot')
        : (words.named('request', tab) ?? stateWord(tab));
    return made.whole ? `${name} · ${rowsOf(tab).length}` : name;
  };

  const card = (request: DeliveryRequest) => (
    <Paper
      key={request.id}
      component={Link}
      to={deliveryPath(request, true)}
      withBorder
      p="md"
      td="none"
      c="inherit"
      onClick={phone ? undefined : plainPress(() => quick.open(request.id))}
    >
      <Stack gap={4}>
        <Group justify="space-between">
          <Text fw={WEIGHTS.title}>{request.number}</Text>
          <StatusMarked
            status={request.state}
            word={words.of('request', request)}
            stepColour={words.colourOf('request', request)}
            stepIcon={words.iconOf('request', request)}
            late={isLate(request, day)}
            urgent={isUrgent(request)}
          />
        </Group>
        {request.day !== day && (
          <Text {...TYPE.caption}>{t('myDeliveries.since', { day: shown(request.day) })}</Text>
        )}
        <Text>{request.customer.name}</Text>
        <Text {...TYPE.caption}>{addressOf(request)}</Text>
        {addressOf(request) !== '' && mapUrlOf(request) !== '' && (
          // A press on the link opens the map, not the card.
          <div onClick={(event) => event.stopPropagation()}>
            <MapLink url={mapUrlOf(request)} />
          </div>
        )}
        <NoteLine note={request.note} />
        {request.state === 'waiting' && request.corrected && (
          <div>
            <Tag meaning="warning">{correctedWords(request.corrected.at)}</Tag>
          </div>
        )}
        {request.state === 'cancelled' && request.cancelReason !== undefined && (
          <Text {...TYPE.caption}>
            {t('orders.cancelledWhy', { reason: request.cancelReason })}
          </Text>
        )}
        <Text {...TYPE.bodyStrong}>{t('orders.collect', { total: money(request.total) })}</Text>
      </Stack>
    </Paper>
  );

  const heading = (key: string, title: string, count: number) => (
    <Title key={key} order={3} {...TYPE.rowTitle}>
      {`${title} · ${count}`}
    </Title>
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
        {isWaitingTab(tab) && (
          <DriverFilterDrawer
            filter={filter}
            onChange={setFilter}
            count={(draft) => kept(tab, draft).length}
          />
        )}
        {groups
          .filter(({ rows: group }) => group.length > 0)
          .map(({ key, title, rows: group }) => (
            <Stack key={key} gap="md">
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
    <Stack gap="md">
      <PageHeader title={t('nav.myDeliveries')} />
      <CopyFailed failed={copies.checkFailed} />
      <Loaded status={copies.status} onRetry={copies.reload}>
        <PageTabs
          tabs={keys.map((tab) => ({ value: tab, label: label(tab), panel: panel(tab) }))}
          value={open}
          onChange={(next) => setParams({ [TAB_KEY]: next }, { replace: true })}
        />
        <MadeDays {...made.line} />
      </Loaded>
      {quick.sheet}
    </Stack>
  );
}

/** "Lọc" over a waiting tab: the delivery day and "Đơn gấp" alone. */
function DriverFilterDrawer({
  filter,
  onChange,
  count,
}: {
  filter: DriverFilter;
  onChange: (next: DriverFilter) => void;
  count: (draft: DriverFilter) => number;
}) {
  const { t } = useTranslation();
  const all = t('staff.pickAll');
  const dayWords = {
    late: t('orders.late'),
    today: t('orders.dayToday'),
    tomorrow: t('orders.dayTomorrow'),
  };
  const groups: FilterGroup[] = [
    {
      key: 'day',
      label: t('orders.filterDay'),
      choices: [
        { value: '', label: all },
        ...FILTER_DAYS.map((one) => ({ value: one, label: dayWords[one] })),
      ],
      chosen: filter.day,
      reset: '',
    },
    {
      key: 'only',
      label: t('orders.filterOnly'),
      choices: [
        { value: '', label: all },
        { value: 'urgent', label: t('orders.onlyUrgent') },
      ],
      chosen: filter.urgent ? 'urgent' : '',
      reset: '',
    },
  ];
  const drafted = (draft: Record<string, string>): DriverFilter => ({
    day: FILTER_DAYS.find((one) => one === draft.day) ?? '',
    urgent: draft.only === 'urgent',
  });
  return (
    <FilterDrawer
      words={{
        button: t('staff.filterButton'),
        title: t('myDeliveries.filterTitle'),
        clear: t('staff.filtersClear'),
        show: (n) => t('myDeliveries.filterShow', { count: n }),
        none: t('myDeliveries.filterNone'),
        close: t('parts.close'),
      }}
      groups={groups}
      set={(filter.day === '' ? 0 : 1) + (filter.urgent ? 1 : 0)}
      countOf={(draft) => count(drafted(draft))}
      onApply={(draft) => onChange(drafted(draft))}
    />
  );
}
