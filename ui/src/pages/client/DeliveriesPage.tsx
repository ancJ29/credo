import { daySchema, type DeliveryRequest, driverDay } from '@credo/shared';
import { Anchor, Group, Stack, Table, Text } from '@mantine/core';
import { ONE_LINE, TableScroll } from '../../components/atoms/TableScroll';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { DayBox } from '../../parts/DayBox';
import { Loaded } from '../../frame/Loaded';
import { useMoney } from '../../number';
import { StatusBadge } from '../../components/atoms/StatusBadge';
import { type PageProps, useLoad } from '../../page';
import { useGapText } from '../../ReconcileParts';
import { ActionButton } from '../../components/atoms/ActionButton';
import { SectionCard } from '../../components/organisms/SectionCard';
import { PageHeader } from '../../components/organisms/PageHeader';
import { TitleRow } from '../../components/molecules/TitleRow';
import { GroupedList } from '../../components/molecules/GroupedList';
import { usePhone } from '../../usePhone';
import { DeliverySheet } from '../../parts/DeliverySheet';
import { plainPress, useQuick } from '../../quick';

const addressOf = (request: DeliveryRequest) => {
  const address = request.customer.extra['address'];
  return typeof address === 'string' ? address : '';
};

/** The delivery requests of one day, today unless another is picked, one group for each driver,
 * each request with its number, customer, address, order number, total and state; the office opens
 * one to read it. On a phone the group's first row is the driver's day (the cash to bring back, or
 * that it is reconciled and the gap) and each request a row with its total and state. */
export function DeliveriesPage(page: PageProps) {
  const { t } = useTranslation();
  const money = useMoney();
  const [params, setParams] = useSearchParams();
  const asked = daySchema.safeParse(params.get('day'));
  const day = asked.success ? asked.data : page.today();
  const gapText = useGapText();
  const navigate = useNavigate();
  const phone = usePhone();
  const loaded = useLoad(
    ['deliveries', day],
    () => Promise.all([page.api.listDeliveries(day), page.api.listReconciliations(day)]),
    page,
  );
  const [rows, closedDays] = loaded.data ?? [[], []];
  // The request whose quick view is open, found among all the requests read.
  const quick = useQuick(rows, ({ id }) => id);
  const drivers = [...new Map(rows.map((row) => [row.driver.id, row.driver])).values()];

  return (
    <Stack gap="lg">
      {phone ? (
        <TitleRow title={t('nav.deliveries')} />
      ) : (
        <PageHeader title={t('nav.deliveries')} />
      )}
      <DayBox
        label={t('orders.sendDay')}
        w="100%"
        maw={240}
        clearable={false}
        value={day}
        // A box that cannot be cleared gives a day, never null.
        onChange={(next) => setParams({ day: next as string }, { replace: true })}
      />
      <Loaded status={loaded.status} onRetry={loaded.reload}>
        {rows.length === 0 ? (
          <Text c="dimmed">{t('orders.noRequests')}</Text>
        ) : phone ? (
          <GroupedList
            groups={drivers.map((driver) => {
              const mine = rows.filter((row) => row.driver.id === driver.id);
              const closed = closedDays.find((one) => one.driver.id === driver.id);
              return {
                key: driver.id,
                title: `${driver.name} · ${mine.length}`,
                rows: [
                  {
                    key: `day-${driver.id}`,
                    name: t('reconcile.open'),
                    line: closed
                      ? t('reconcile.dayClosedGap', { gap: gapText(closed.difference) })
                      : t('reconcile.bringBack', {
                          total: money(driverDay(rows, driver.id).toCollect),
                        }),
                    onOpen: () => void navigate(`/deliveries/${day}/drivers/${driver.id}`),
                  },
                  ...mine.map((request) => ({
                    key: request.id,
                    name: `${request.number} · ${request.customer.name}`,
                    line: money(request.total),
                    tag: <StatusBadge status={request.state} />,
                    onOpen: () => void navigate(`/deliveries/${request.day}/${request.id}`),
                  })),
                ],
              };
            })}
          />
        ) : (
          drivers.map((driver) => {
            const mine = rows.filter((row) => row.driver.id === driver.id);
            const figures = driverDay(rows, driver.id);
            const closed = closedDays.find((one) => one.driver.id === driver.id);
            return (
              <SectionCard key={driver.id} record title={driver.name}>
                <Stack gap="sm">
                  <Group justify="space-between" align="flex-end">
                    <Stack gap={2}>
                      <Text>
                        {t('reconcile.bringBack', { total: money(figures.toCollect) })}
                        {' · '}
                        {t('reconcile.deliveredOf', {
                          n: figures.delivered.length,
                          m: figures.delivered.length + figures.waiting.length,
                        })}
                      </Text>
                      <Text c="dimmed">
                        {closed
                          ? t('reconcile.dayClosedGap', { gap: gapText(closed.difference) })
                          : t('reconcile.dayOpen')}
                      </Text>
                    </Stack>
                    <ActionButton
                      meaning="other"
                      to={`/deliveries/${day}/drivers/${driver.id}`}
                      label={t('reconcile.openFor', { name: driver.name })}
                    >
                      {t('reconcile.open')}
                    </ActionButton>
                  </Group>
                  <TableScroll>
                    <Table highlightOnHover aria-label={driver.name}>
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th style={ONE_LINE}>{t('orders.requestNumber')}</Table.Th>
                          <Table.Th>{t('orders.customer')}</Table.Th>
                          <Table.Th>{t('orders.addressHeading')}</Table.Th>
                          <Table.Th style={ONE_LINE}>{t('orders.orderNumber')}</Table.Th>
                          <Table.Th ta="right" style={ONE_LINE}>
                            {t('orders.total')}
                          </Table.Th>
                          <Table.Th style={ONE_LINE}>{t('orders.stateHeading')}</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {mine.map((request) => (
                          <Table.Tr key={request.id}>
                            <Table.Td style={ONE_LINE}>
                              <Anchor
                                component={Link}
                                to={`/deliveries/${request.day}/${request.id}`}
                                underline="never"
                                onClick={plainPress(() => quick.open(request.id))}
                              >
                                {request.number}
                              </Anchor>
                            </Table.Td>
                            <Table.Td>{request.customer.name}</Table.Td>
                            <Table.Td>{addressOf(request)}</Table.Td>
                            <Table.Td style={ONE_LINE}>{request.order.number}</Table.Td>
                            <Table.Td ta="right" style={ONE_LINE}>
                              {money(request.total)}
                            </Table.Td>
                            <Table.Td style={ONE_LINE}>
                              <StatusBadge status={request.state} />
                            </Table.Td>
                          </Table.Tr>
                        ))}
                      </Table.Tbody>
                    </Table>
                  </TableScroll>
                </Stack>
              </SectionCard>
            );
          })
        )}
      </Loaded>
      {quick.shown && (
        <DeliverySheet
          request={quick.shown}
          onClose={quick.close}
          onOpen={() => {
            const { day: at, id } = quick.shown!;
            quick.close();
            void navigate(`/deliveries/${at}/${id}`);
          }}
        />
      )}
    </Stack>
  );
}
