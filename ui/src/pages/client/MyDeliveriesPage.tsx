import type { DeliveryRequest, Language } from '@credo/shared';
import { Group, Paper, Stack, Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { shownDay } from '../../day';
import { Loaded } from '../../frame/Loaded';
import { useMoney } from '../../number';
import { StatusBadge } from '../../components/atoms/StatusBadge';
import { type PageProps, useLoad } from '../../page';
import { TYPE, WEIGHTS } from '../../design-system/tokens';
import { PageHeader } from '../../components/organisms/PageHeader';
import { CopyFailed } from '../../parts/CopyAge';

const addressOf = (request: DeliveryRequest) => {
  const address = request.customer.extra['address'];
  return typeof address === 'string' ? address : '';
};

/** The signed-in driver's own requests for the phone's today, those waiting first and then those
 * delivered, each a card to open with its number, customer, address and the total to collect. */
export function MyDeliveriesPage(page: PageProps) {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const day = page.today();
  const loaded = useLoad(['my-deliveries', day], () => page.api.myDeliveries(day), page);
  const rows = loaded.data ?? [];

  return (
    <Stack gap="md">
      <PageHeader title={t('nav.myDeliveries')} />
      <CopyFailed failed={loaded.checkFailed} />
      <Text c="dimmed">
        {t('myDeliveries.forDay', { day: shownDay(day, i18n.language as Language) })}
      </Text>
      <Loaded status={loaded.status} onRetry={loaded.reload}>
        {rows.length === 0 ? (
          <Text c="dimmed">{t('myDeliveries.none')}</Text>
        ) : (
          rows.map((request) => (
            <Paper
              key={request.id}
              component={Link}
              to={`/my-deliveries/${request.day}/${request.id}`}
              withBorder
              p="md"
              td="none"
              c="inherit"
            >
              <Stack gap={4}>
                <Group justify="space-between">
                  <Text fw={WEIGHTS.title}>{request.number}</Text>
                  <StatusBadge status={request.state} />
                </Group>
                <Text>{request.customer.name}</Text>
                <Text {...TYPE.caption}>{addressOf(request)}</Text>
                <Text {...TYPE.bodyStrong}>
                  {t('orders.collect', { total: money(request.total) })}
                </Text>
              </Stack>
            </Paper>
          ))
        )}
      </Loaded>
    </Stack>
  );
}
