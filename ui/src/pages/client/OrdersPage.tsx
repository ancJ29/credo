import { addDays, can, type Language, ORDER_LIST_DAYS, type Order } from '@credo/shared';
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
import { useMoney } from '../../parts/OrderParts';
import { StatusBadge } from '../../components/atoms/StatusBadge';
import { type PageProps, useLoad } from '../../page';
import { ActionButton } from '../../components/atoms/ActionButton';
import { ListTitleRow } from '../../parts/ListTitleRow';
import { PageHeader } from '../../components/organisms/PageHeader';

/** The last `weeks` weeks of orders ending today, newest first: each week is one call, since the
 * BFF answers at most seven days. */
async function readWeeks(page: PageProps, weeks: number) {
  const today = page.today();
  const calls = Array.from({ length: weeks }, (_, week) => {
    const to = addDays(today, -week * ORDER_LIST_DAYS);
    return page.api.listOrders(addDays(to, 1 - ORDER_LIST_DAYS), to);
  });
  return (await Promise.all(calls)).flat();
}

/** The orders of the last 7 days, newest first, each with its number, day, customer, total, state
 * and the driver of the one sent; the 7 days before are one click away. */
export function OrdersPage(page: PageProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const money = useMoney();
  const [weeks, setWeeks] = useState(1);
  const navigate = useNavigate();
  const phone = usePhone();
  const loaded = useLoad(['orders', weeks], () => readWeeks(page, weeks), page);
  const rows: Order[] = loaded.data ?? [];
  const from = addDays(page.today(), 1 - weeks * ORDER_LIST_DAYS);

  /** The orders as one group a day, in the list's order (newest first), each titled by its day and its count; a row says its total and, once sent, its driver (the day is the group's). */
  const dayGroups = () => {
    const days = new Map<string, Order[]>();
    for (const order of rows) days.set(order.day, [...(days.get(order.day) ?? []), order]);
    return [...days].map(([day, orders]) => ({
      key: day,
      title: `${shownDay(day, language)} · ${orders.length}`,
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
        <ListTitleRow
          title={t('nav.orders')}
          add={
            can(page.user, 'orders.canEdit')
              ? { label: t('orders.new'), to: '/orders/new' }
              : undefined
          }
        />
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
      <Loaded status={loaded.status} onRetry={loaded.reload}>
        {rows.length === 0 ? (
          <PageState state="empty">{t('orders.empty')}</PageState>
        ) : phone ? (
          <GroupedList groups={dayGroups()} />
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
                {rows.map((order) => (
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
      <ActionRow>
        <ActionButton meaning="other" onClick={() => setWeeks(weeks + 1)}>
          {t('orders.earlier')}
        </ActionButton>
      </ActionRow>
    </Stack>
  );
}
