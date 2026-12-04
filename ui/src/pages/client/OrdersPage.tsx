import { addDays, can, type Language, ORDER_LIST_DAYS, type Order } from '@credo/shared';
import { Anchor, Stack, Table, Text } from '@mantine/core';
import { ActionRow } from '../../components/atoms/ActionRow';
import { TableScroll } from '../../components/atoms/TableScroll';
import { PageState } from '../../components/organisms/PageState';
import { useState } from 'react';
import { GroupedList } from '../../components/molecules/GroupedList';
import { useMatches } from '../../components/atoms/useMatches';
import { PHONE_QUERY } from '../../design-system/tokens';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { shownDay } from '../../day';
import { Loaded } from '../../frame/Loaded';
import { useMoney } from '../../parts/OrderParts';
import { StatusBadge } from '../../components/atoms/StatusBadge';
import { type PageProps, useLoad } from '../../page';
import { ActionButton } from '../../components/atoms/ActionButton';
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
  const [node, watch] = useState<HTMLDivElement | null>(null);
  const phone = useMatches(node, PHONE_QUERY);
  const loaded = useLoad(['orders', weeks], () => readWeeks(page, weeks), page);
  const rows: Order[] = loaded.data ?? [];
  const from = addDays(page.today(), 1 - weeks * ORDER_LIST_DAYS);

  return (
    <Stack gap="lg" ref={watch}>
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
      <Text c="dimmed">{t('orders.since', { day: shownDay(from, language) })}</Text>
      <Loaded status={loaded.status} onRetry={loaded.reload}>
        {rows.length === 0 ? (
          <PageState state="empty">{t('orders.empty')}</PageState>
        ) : phone ? (
          <GroupedList
            groups={[
              {
                key: 'orders',
                rows: rows.map((order) => ({
                  key: order.id,
                  name: `${order.number} · ${order.customer.name}`,
                  line: `${money(order.total)} · ${shownDay(order.day, language)}`,
                  tag: <StatusBadge status={order.state} />,
                  onOpen: () => void navigate(`/orders/${order.day}/${order.id}`),
                })),
              },
            ]}
          />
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
