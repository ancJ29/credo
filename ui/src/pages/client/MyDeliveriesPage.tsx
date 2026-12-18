import type { DeliveryRequest, Language } from '@credo/shared';
import { Group, Paper, Stack, Text, Title } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { shownDay } from '../../day';
import { Loaded } from '../../frame/Loaded';
import { useMoney } from '../../number';
import { useStatusWords } from '../../flow';
import { StatusBadge } from '../../components/atoms/StatusBadge';
import type { PageProps } from '../../page';
import { TYPE, WEIGHTS } from '../../design-system/tokens';
import { PageHeader } from '../../components/organisms/PageHeader';
import { CopyFailed } from '../../parts/CopyAge';
import { MadeDays } from '../../parts/MadeDays';
import { useCodesNow } from '../../codeNow';
import { deliveryPath, useDeliveryQuick } from '../../parts/DayDeliveries';
import { addressOf, NoteLine } from '../../parts/OrderParts';
import { plainPress } from '../../quick';
import { useCarried } from '../../sees';
import { usePhone } from '../../usePhone';

/** The signed-in driver's own requests: first those of earlier days still waiting, under a heading of their own and
 * each with its day, then the phone's today, those waiting first and then those delivered. Each is a card to open
 * with its number, customer, address and the total to collect. */
export function MyDeliveriesPage(page: PageProps) {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const day = page.today();
  const { earlier, today: rows, made, ...copies } = useCarried(page);
  // A phone's press goes to the page at once.
  const codes = useCodesNow(page, ['customers', 'products']);
  const words = useStatusWords(page);
  const quick = useDeliveryQuick([...earlier, ...rows], codes, {
    own: true,
    word: (request) => words.of('request', request),
  });
  const phone = usePhone();
  const shown = (one: string) => shownDay(one, i18n.language as Language);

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
          <StatusBadge status={request.state} word={words.of('request', request)} />
        </Group>
        {request.day !== day && (
          <Text {...TYPE.caption}>{t('myDeliveries.since', { day: shown(request.day) })}</Text>
        )}
        <Text>{request.customer.name}</Text>
        <Text {...TYPE.caption}>{addressOf(request)}</Text>
        <NoteLine note={request.note} />
        <Text {...TYPE.bodyStrong}>{t('orders.collect', { total: money(request.total) })}</Text>
      </Stack>
    </Paper>
  );

  return (
    <Stack gap="md">
      <PageHeader title={t('nav.myDeliveries')} />
      <CopyFailed failed={copies.checkFailed} />
      <Loaded status={copies.status} onRetry={copies.reload}>
        {earlier.length > 0 && (
          <>
            <Title order={3} {...TYPE.rowTitle}>
              {t('myDeliveries.earlier')}
            </Title>
            {earlier.map(card)}
          </>
        )}
        <Text c="dimmed">{t('myDeliveries.forDay', { day: shown(day) })}</Text>
        {rows.map(card)}
        {/* Until every day is read the list may be missing a request made long ago: no "none" before. */}
        {rows.length === 0 && made.whole && <Text c="dimmed">{t('myDeliveries.none')}</Text>}
        <MadeDays {...made.line} />
      </Loaded>
      {quick.sheet}
    </Stack>
  );
}
