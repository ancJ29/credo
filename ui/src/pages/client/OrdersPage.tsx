import {
  addDays,
  can,
  type Language,
  ORDER_LIST_DAYS,
  type Order,
  phoneShown,
} from '@credo/shared';
import { Anchor, Stack, Table, Text } from '@mantine/core';
import { ActionRow } from '../../components/atoms/ActionRow';
import { TableScroll } from '../../components/atoms/TableScroll';
import { PageState } from '../../components/organisms/PageState';
import { useState } from 'react';
import { GroupedList } from '../../components/molecules/GroupedList';
import { usePhone } from '../../usePhone';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { shownDay } from '../../day';
import { Loaded } from '../../frame/Loaded';
import { useMoney } from '../../number';
import { StatusBadge } from '../../components/atoms/StatusBadge';
import { type PageProps, refusal } from '../../page';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import { ActionButton } from '../../components/atoms/ActionButton';
import { ListTitleRow } from '../../parts/ListTitleRow';
import { PageHeader } from '../../components/organisms/PageHeader';
import { SearchBox } from '../../components/atoms/SearchBox';
import { FilterBar } from '../../components/molecules/FilterBar';
import { Pager } from '../../components/molecules/Pager';
import { ListHead } from '../../components/organisms/ListHead';
import { holdsTyped, searchSetup } from '../../listSearch';
import { textIn } from '../../listSheet';
import { groupsShown, pageOfRows } from '../../paging';
import { useListState } from '../../useListState';

/** The most weeks kept on a device: what a kept value holds beyond it is read as one week. */
const MOST_WEEKS = 52;

/** The weeks this device kept for the orders, 1 where none (or an unreadable value) is kept. */
function keptWeeks(lists: PageProps['lists']) {
  const weeks = lists?.read('orderWeeks')?.['weeks'];
  return typeof weeks === 'number' && Number.isInteger(weeks) && weeks >= 1 && weeks <= MOST_WEEKS
    ? weeks
    : 1;
}

/** The last `weeks` weeks of orders ending today, newest first, one read a week (the BFF answers at most seven days) under a key of its own: a week added is read alone and the weeks above it stay drawn. `data` is `null` until the newest week is read; a week that failed fails the list. */
function useWeeks(page: PageProps, weeks: number) {
  const client = useQueryClient();
  const today = page.today();
  const keys = Array.from({ length: weeks }, (_, week) => {
    const to = addDays(today, -week * ORDER_LIST_DAYS);
    return { to, from: addDays(to, 1 - ORDER_LIST_DAYS) };
  });
  const reads = useQueries({
    queries: keys.map(({ from, to }) => ({
      queryKey: ['orders', from, to],
      queryFn: async () => {
        try {
          return await page.api.listOrders(from, to);
        } catch (error) {
          refusal(error, page);
          throw error;
        }
      },
    })),
  });
  const failed = reads.some((read) => read.isError && read.data === undefined);
  const first = reads[0]?.data;
  return {
    status: failed
      ? ('failed' as const)
      : first === undefined
        ? ('loading' as const)
        : ('ready' as const),
    data: first === undefined ? null : reads.flatMap((read) => read.data ?? []),
    // Every week's read is settled: a list empty before then may still fill.
    settled: reads.every((read) => !read.isPending),
    reload: () => void client.resetQueries({ queryKey: ['orders'] }),
  };
}

/** The orders of the last 7 days, newest first, each with its number, day, customer, total, state
 * and the driver of the one sent; the 7 days before are one click away once the last row is shown. The search
 * reads the number, the customer, the driver and the state's word over the weeks shown, and a page or a phone's "more" pages the found. */
export function OrdersPage(page: PageProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const money = useMoney();
  const [weeks, setWeeks] = useState(() => keptWeeks(page.lists));
  const navigate = useNavigate();
  const phone = usePhone();
  const loaded = useWeeks(page, weeks);
  const rows: Order[] = loaded.data ?? [];
  const { criteria, typed, setTyped, setSearchOpen, searching, narrow, rowsShown, showMore } =
    useListState(searchSetup(page.lists, 'orders'));
  // Every typed word among an order's number, its customer's code, name and phone, its driver and its state's word, over the weeks shown (a phone also by its digits).
  const found = rows.filter((order) => {
    const phoneText = phoneShown(textIn(order.customer.extra['phone']));
    return holdsTyped(
      criteria.q,
      [
        order.number,
        order.customer.code,
        order.customer.name,
        phoneText,
        order.request?.driver.name ?? '',
        t(`orders.state.${order.state}`),
      ],
      phoneText,
    );
  });
  // From a tablet's width a page of `size` orders; on a phone the first rows, more at each press of "more".
  const { page: at, rows: pageRows } = pageOfRows(found, criteria.page, criteria.size);
  // No order in the weeks loaded: the empty line alone, with no search and no pager.
  const nobody = loaded.data !== null && loaded.settled && rows.length === 0;
  // The week before is offered once the list's last row is on screen.
  const lastShown = phone ? rowsShown >= found.length : at * criteria.size >= found.length;
  // "Bỏ lọc" empties the words and closes a phone's box.
  const clearNarrowing = () => {
    setTyped('');
    setSearchOpen(false);
    narrow({ q: '' });
  };
  const add = can(page.user, 'orders.canEdit')
    ? { label: t('orders.new'), to: '/orders/new' }
    : undefined;
  const pager = found.length > 0 && (
    <Pager
      total={found.length}
      page={at}
      pageSize={criteria.size}
      shown={rowsShown}
      onPage={(next) => narrow({ page: next })}
      onSize={(size) => narrow({ size })}
      onMore={showMore}
    />
  );
  const from = addDays(page.today(), 1 - weeks * ORDER_LIST_DAYS);

  /** The orders found as one group a day, in the list's order (newest first), each titled by its day and the count found that day, cut to the first rows a phone shows; a row says its total and, once sent, its driver (the day is the group's). */
  const dayGroups = () => {
    const days = new Map<string, Order[]>();
    for (const order of found) days.set(order.day, [...(days.get(order.day) ?? []), order]);
    const groups = [...days].map(([day, orders]) => ({
      key: day,
      title: `${shownDay(day, language)} · ${orders.length}`,
      rows: orders,
    }));
    return groupsShown(groups, rowsShown).map(({ key, title, rows: orders }) => ({
      key,
      title,
      rows: orders.map((order) => ({
        key: order.id,
        name: `${order.number} · ${order.customer.name}`,
        line: [money(order.total), order.request?.driver.name].filter(Boolean).join(' · '),
        tag: <StatusBadge status={order.state} />,
        onOpen: () => void navigate(`/orders/${order.day}/${order.id}`),
      })),
    }));
  };

  return (
    <Stack gap="lg">
      {phone ? (
        nobody ? (
          <ListTitleRow title={t('nav.orders')} add={add} />
        ) : (
          <ListHead
            title={t('nav.orders')}
            searching={searching}
            onSearching={setSearchOpen}
            typed={typed}
            onType={setTyped}
            onSearch={(q) => narrow({ q })}
            words={{
              open: t('orders.searchOpen'),
              box: t('staff.search'),
              hint: t('orders.searchPlaceholder'),
              cancel: t('parts.cancel'),
            }}
            add={add}
          />
        )
      ) : (
        <PageHeader
          title={t('nav.orders')}
          actions={
            can(page.user, 'orders.canEdit') && (
              <ActionButton meaning="main" to="/orders/new">
                {t('orders.new')}
              </ActionButton>
            )
          }
        />
      )}
      {!phone && <Text c="dimmed">{t('orders.since', { day: shownDay(from, language) })}</Text>}
      {!phone && !nobody && (
        <FilterBar
          search={
            <SearchBox
              label={t('staff.search')}
              hint={t('orders.searchPlaceholder')}
              typed={typed}
              onType={setTyped}
              onSearch={(q) => narrow({ q })}
              clear={t('staff.searchClear')}
            />
          }
          filters={[]}
          clear={criteria.q.trim() !== '' ? clearNarrowing : undefined}
        />
      )}
      <Loaded status={loaded.status} onRetry={loaded.reload}>
        {rows.length === 0 ? (
          <PageState state="empty">{t('orders.empty')}</PageState>
        ) : found.length === 0 ? (
          <PageState
            state="empty"
            add={
              // From a tablet's width the bar's filter-off icon is the one "Bỏ lọc" in view.
              phone ? (
                <ActionButton meaning="other" onClick={clearNarrowing}>
                  {t('staff.filtersClear')}
                </ActionButton>
              ) : undefined
            }
          >
            {t('orders.noMatch')}
          </PageState>
        ) : phone ? (
          <Stack gap="xs">
            <GroupedList groups={dayGroups()} />
            {pager}
          </Stack>
        ) : (
          <TableScroll>
            <Table highlightOnHover>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>{t('orders.number')}</Table.Th>
                  <Table.Th>{t('orders.day')}</Table.Th>
                  <Table.Th>{t('orders.customer')}</Table.Th>
                  <Table.Th ta="right">{t('orders.total')}</Table.Th>
                  <Table.Th>{t('orders.stateHeading')}</Table.Th>
                  <Table.Th>{t('orders.driver')}</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {pageRows.map((order) => (
                  <Table.Tr key={order.id}>
                    <Table.Td>
                      <Anchor
                        component={Link}
                        to={`/orders/${order.day}/${order.id}`}
                        underline="never"
                      >
                        {order.number}
                      </Anchor>
                    </Table.Td>
                    <Table.Td>{shownDay(order.day, language)}</Table.Td>
                    <Table.Td>{order.customer.name}</Table.Td>
                    <Table.Td ta="right">{money(order.total)}</Table.Td>
                    <Table.Td>
                      <StatusBadge status={order.state} />
                    </Table.Td>
                    <Table.Td>{order.request?.driver.name ?? ''}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </TableScroll>
        )}
      </Loaded>
      {!phone && found.length > 0 && pager}
      {lastShown && (
        <ActionRow>
          <ActionButton
            meaning="other"
            onClick={() => {
              setWeeks(weeks + 1);
              page.lists?.write('orderWeeks', { weeks: weeks + 1 });
            }}
          >
            {t('orders.earlier')}
          </ActionButton>
        </ActionRow>
      )}
    </Stack>
  );
}
