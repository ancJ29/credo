import type { DeliveryRequest, Language } from '@credo/shared';
import { Group, Paper, Stack, Text, Title } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { shownDay } from '../../day';
import { Loaded } from '../../frame/Loaded';
import { useMoney } from '../../number';
import { StatusBadge } from '../../components/atoms/StatusBadge';
import { type PageProps, useLoad } from '../../page';
import { TYPE, WEIGHTS } from '../../design-system/tokens';
import { PageHeader } from '../../components/organisms/PageHeader';
import { CopyFailed } from '../../parts/CopyAge';
import { DeliverySheet } from '../../parts/DeliverySheet';
import { plainPress, useQuick } from '../../quick';
import { usePhone } from '../../usePhone';

const addressOf = (request: DeliveryRequest) => {
  const address = request.customer.extra['address'];
  return typeof address === 'string' ? address : '';
};

/** The signed-in driver's own requests: first those of earlier days still waiting, under a heading of their own and
 * each with its day, then the phone's today, those waiting first and then those delivered. Each is a card to open
 * with its number, customer, address and the total to collect. */
export function MyDeliveriesPage(page: PageProps) {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const day = page.today();
  const loaded = useLoad(['my-deliveries', day], () => page.api.myDeliveries(day), page);
  const all = loaded.data ?? [];
  const earlier = all.filter((one) => one.day !== day);
  const rows = all.filter((one) => one.day === day);
  // The request whose quick view is open, found among those read; a phone's press goes to the page at once.
  const quick = useQuick(all, ({ id }) => id);
  const navigate = useNavigate();
  const phone = usePhone();
  const shown = (one: string) => shownDay(one, i18n.language as Language);

  const card = (request: DeliveryRequest) => (
    <Paper
      key={request.id}
      component={Link}
      to={`/my-deliveries/${request.day}/${request.id}`}
      withBorder
      p="md"
      td="none"
      c="inherit"
      onClick={phone ? undefined : plainPress(() => quick.open(request.id))}
    >
      <Stack gap={4}>
        <Group justify="space-between">
          <Text fw={WEIGHTS.title}>{request.number}</Text>
          <StatusBadge status={request.state} />
        </Group>
        {request.day !== day && (
          <Text {...TYPE.caption}>{t('myDeliveries.since', { day: shown(request.day) })}</Text>
        )}
        <Text>{request.customer.name}</Text>
        <Text {...TYPE.caption}>{addressOf(request)}</Text>
        <Text {...TYPE.bodyStrong}>{t('orders.collect', { total: money(request.total) })}</Text>
      </Stack>
    </Paper>
  );

  return (
    <Stack gap="md">
      <PageHeader title={t('nav.myDeliveries')} />
      <CopyFailed failed={loaded.checkFailed} />
      <Loaded status={loaded.status} onRetry={loaded.reload}>
        {earlier.length > 0 && (
          <>
            <Title order={3} {...TYPE.rowTitle}>
              {t('myDeliveries.earlier')}
            </Title>
            {earlier.map(card)}
          </>
        )}
        <Text c="dimmed">{t('myDeliveries.forDay', { day: shown(day) })}</Text>
        {rows.length === 0 ? <Text c="dimmed">{t('myDeliveries.none')}</Text> : rows.map(card)}
      </Loaded>
      {quick.shown && (
        <DeliverySheet
          own
          request={quick.shown}
          onClose={quick.close}
          onOpen={() => {
            const { day: at, id } = quick.shown!;
            quick.close();
            void navigate(`/my-deliveries/${at}/${id}`);
          }}
        />
      )}
    </Stack>
  );
}
