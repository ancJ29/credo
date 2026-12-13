import {
  addDays,
  can,
  type Language,
  ORDER_LIST_DAYS,
  type Order,
  phoneShown,
} from '@credo/shared';
import { Anchor, Stack, Table, Text } from '@mantine/core';
import { IconClipboardList, IconPlus } from '@tabler/icons-react';
import { ICON_SIZES } from '../../design-system/tokens';
import { ActionRow } from '../../components/atoms/ActionRow';
import { ONE_LINE, TableScroll } from '../../components/atoms/TableScroll';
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
import { type PageProps, useLoads } from '../../page';
import { ActionButton } from '../../components/atoms/ActionButton';
import { useListNarrowing } from '../../parts/ListNarrowing';
import { WaitingForMe } from '../../parts/WaitingForMe';
import { ListTitleRow } from '../../components/organisms/ListTitleRow';
import { PageHeader } from '../../components/organisms/PageHeader';
import { SearchRow } from '../../components/atoms/SearchRow';
import { holdsTyped, searchSetup } from '../../listSearch';
import { textIn } from '../../listSheet';
import { groupsShown, pageOfRows } from '../../paging';
import { useListState } from '../../useListState';
import { OrderSheet } from '../../parts/OrderSheet';
import { plainPress, useQuick } from '../../quick';

/** The most weeks kept on a device: what a kept value holds beyond it is read as one week. */
const MOST_WEEKS = 52;

/** The weeks this device kept for the orders, 1 where none (or an unreadable value) is kept. */
function keptWeeks(lists: PageProps['lists']) {
  const weeks = lists?.read('orderWeeks')?.['weeks'];
  return typeof weeks === 'number' && Number.isInteger(weeks) && weeks >= 1 && weeks <= MOST_WEEKS
    ? weeks
    : 1;
}

/** The last `weeks` weeks of orders ending today, newest first, one read a week (the BFF answers at most `ORDER_LIST_DAYS`) under a key of its own: a week added is read alone and the weeks above it stay drawn. `data` is `null` until the newest week is read; a week that failed fails the list. */
function useWeeks(page: PageProps, weeks: number) {
  const today = page.today();
  const spans = Array.from({ length: weeks }, (_, week) => {
    const to = addDays(today, -week * ORDER_LIST_DAYS);
    return { to, from: addDays(to, 1 - ORDER_LIST_DAYS) };
  });
  const reads = useLoads(
    spans.map(({ from, to }) => ['orders', from, to]),
    (index) => page.api.listOrders(spans[index].from, spans[index].to),
    page,
  );
  return { ...reads, data: reads.data === null ? null : reads.data.flat() };
}

/** The orders of the last `ORDER_LIST_DAYS`, newest first, each with its number, day, customer, total, state
 * and the driver of the one sent; the `ORDER_LIST_DAYS` before are one click away once the last row is shown. The search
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
  // The order whose quick view is open, found among all the orders read (every week on screen), so a search or a page changed under it never closes it.
  const quick = useQuick(rows, ({ id }) => id);
  const state = useListState(searchSetup(page.lists, 'orders'));
  const { criteria, rowsShown } = state;
  const narrowing = useListNarrowing({
    list: state,
    words: {
      search: t('staff.search'),
      hint: t('orders.searchPlaceholder'),
      searchClear: t('staff.searchClear'),
      clear: t('staff.filtersClear'),
      noMatch: t('orders.noMatch'),
    },
    phone,
  });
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
  const add = can(page.user, 'orders.canCreate')
    ? { label: t('orders.new'), to: '/orders/new' }
    : undefined;
  const pager = found.length > 0 && narrowing.pager(found.length, at);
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

  // The list under the head: the one `Loaded` block, drawn by both widths.
  const list = (
    <Loaded status={loaded.status} onRetry={loaded.reload}>
      {rows.length === 0 ? (
        <PageState
          state="empty"
          title={t('orders.emptyTitle')}
          mark={<IconClipboardList size={ICON_SIZES.mark} />}
          add={
            add && (
              <ActionButton
                meaning="main"
                to={add.to}
                wide={phone}
                icon={phone ? <IconPlus size={ICON_SIZES.button} /> : undefined}
              >
                {add.label}
              </ActionButton>
            )
          }
        >
          {t('orders.empty')}
        </PageState>
      ) : found.length === 0 ? (
        narrowing.noMatch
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
                <Table.Th style={ONE_LINE}>{t('orders.number')}</Table.Th>
                <Table.Th style={ONE_LINE}>{t('orders.day')}</Table.Th>
                <Table.Th>{t('orders.customer')}</Table.Th>
                <Table.Th ta="right" style={ONE_LINE}>
                  {t('orders.total')}
                </Table.Th>
                <Table.Th style={ONE_LINE}>{t('orders.stateHeading')}</Table.Th>
                <Table.Th>{t('orders.driver')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {pageRows.map((order) => (
                <Table.Tr key={order.id}>
                  <Table.Td style={ONE_LINE}>
                    <Anchor
                      component={Link}
                      to={`/orders/${order.day}/${order.id}`}
                      underline="never"
                      onClick={plainPress(() => quick.open(order.id))}
                    >
                      {order.number}
                    </Anchor>
                  </Table.Td>
                  <Table.Td style={ONE_LINE}>{shownDay(order.day, language)}</Table.Td>
                  <Table.Td>{order.customer.name}</Table.Td>
                  <Table.Td ta="right" style={ONE_LINE}>
                    {money(order.total)}
                  </Table.Td>
                  <Table.Td style={ONE_LINE}>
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
  );

  return (
    <Stack gap="lg">
      {phone ? (
        // The title row, then the search row with the list in a stack of no gap: the row's room (8 px above, 10 below) is its own, as on the staff list, and its sticky run is the whole list. With no order the title row keeps the page's own gap to the empty line.
        <Stack gap={nobody ? 'lg' : 'xs'}>
          <ListTitleRow title={t('nav.orders')} add={nobody ? undefined : add} />
          <Stack gap={0}>
            {!nobody && <SearchRow>{narrowing.searchBox}</SearchRow>}
            <WaitingForMe page={page} searching={criteria.q !== ''} />
            {list}
          </Stack>
        </Stack>
      ) : (
        <PageHeader
          title={t('nav.orders')}
          actions={
            !nobody &&
            can(page.user, 'orders.canCreate') && (
              <ActionButton meaning="main" to="/orders/new">
                {t('orders.new')}
              </ActionButton>
            )
          }
        />
      )}
      {!phone && <Text c="dimmed">{t('orders.since', { day: shownDay(from, language) })}</Text>}
      {!phone && !nobody && narrowing.bar()}
      {!phone && list}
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
      {quick.shown && (
        <OrderSheet
          order={quick.shown}
          mayEdit={can(page.user, 'orders.canEdit')}
          onClose={quick.close}
          onAct={(act) => {
            const { day, id } = quick.shown!;
            quick.close();
            void navigate(
              `/orders/${day}/${id}`,
              act === 'edit' ? { state: { edit: true } } : undefined,
            );
          }}
        />
      )}
    </Stack>
  );
}
