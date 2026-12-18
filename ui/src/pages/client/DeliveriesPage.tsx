import { dayCopy, daySchema, type DeliveryRequest, driverDay } from '@credo/shared';
import { Group, Stack, Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';
import { together, useCopy } from '../../copies';
import { useCodesNow } from '../../codeNow';
import { useDeliveriesFor } from '../../sees';
import { DayBox } from '../../parts/DayBox';
import { Loaded } from '../../frame/Loaded';
import { useMoney } from '../../number';
import type { PageProps } from '../../page';
import { useGapText } from '../../ReconcileParts';
import { ActionButton } from '../../components/atoms/ActionButton';
import { SectionCard } from '../../components/organisms/SectionCard';
import { PageHeader } from '../../components/organisms/PageHeader';
import { TitleRow } from '../../components/molecules/TitleRow';
import { GroupedList } from '../../components/molecules/GroupedList';
import { usePhone } from '../../usePhone';
import { CopyFailed } from '../../parts/CopyAge';
import { MadeDays } from '../../parts/MadeDays';
import { useStatusWords } from '../../flow';
import { DeliveryTable, useDeliveryQuick, useDeliveryRow } from '../../parts/DayDeliveries';

/** The key the page's address holds its day under, and the address of one day's page: the page reads
 * the key, and every page that links back writes the address. */
const DAY_KEY = 'day';
export const deliveriesAddress = (day: string) => `/deliveries?${DAY_KEY}=${day}`;

/** The delivery requests of one day, today unless another is picked, one group for each driver,
 * each request with its number, customer, address, order number, total and state; the office opens
 * one to read it. On a phone the group's first row is the driver's day (the cash to bring back, or
 * that it is reconciled and the gap) and each request a row with its total and state. */
export function DeliveriesPage(page: PageProps) {
  const { t } = useTranslation();
  const money = useMoney();
  const [params, setParams] = useSearchParams();
  const asked = daySchema.safeParse(params.get(DAY_KEY));
  const day = asked.success ? asked.data : page.today();
  const gapText = useGapText();
  const navigate = useNavigate();
  const phone = usePhone();
  const codes = useCodesNow(page, ['customers', 'products', 'staff']);
  const copy = useDeliveriesFor(page, day, codes);
  const { made } = copy;
  const closedCopy = useCopy(dayCopy('closed-days', day), page, { every: true });
  const rows = copy.data?.records.map(({ record }) => record) ?? [];
  const closedDays = closedCopy.data?.records.map(({ record }) => record) ?? [];
  const words = useStatusWords(page);
  const wordOf = (request: DeliveryRequest) => words.of('request', request);
  const quick = useDeliveryQuick(rows, codes, { word: wordOf });
  const rowOf = useDeliveryRow(page.today(), wordOf);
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
        onChange={(next) => setParams({ [DAY_KEY]: next as string }, { replace: true })}
      />
      <CopyFailed failed={copy.checkFailed || closedCopy.checkFailed} />
      <Loaded
        status={together(copy.status, closedCopy.status)}
        onRetry={() => {
          copy.reload();
          closedCopy.reload();
        }}
      >
        <MadeDays {...made.line} />
        {rows.length === 0 ? (
          // Until every day is read the day may hold requests made earlier: no "there is none" before.
          made.whole && <Text c="dimmed">{t('orders.noRequests')}</Text>
        ) : phone ? (
          <GroupedList
            groups={drivers.map((driver) => {
              const mine = rows.filter((row) => row.driver.id === driver.id);
              const closed = closedDays.find((one) => one.driver.id === driver.id);
              return {
                key: driver.id,
                // A count, like a sum, is of every day's requests: drawn only once all are read.
                title: made.whole ? `${driver.name} · ${mine.length}` : driver.name,
                rows: [
                  {
                    key: `day-${driver.id}`,
                    name: t('reconcile.open'),
                    line: closed
                      ? t('reconcile.dayClosedGap', { gap: gapText(closed.difference) })
                      : made.whole
                        ? t('reconcile.bringBack', {
                            total: money(driverDay(rows, driver.id).toCollect),
                          })
                        : undefined,
                    onOpen: () => void navigate(`/deliveries/${day}/drivers/${driver.id}`),
                  },
                  ...mine.map((one) => rowOf(one, money(one.total), { state: true })),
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
                      {made.whole && (
                        <Text>
                          {/* A closed day's sum is the one it was closed on: a delivery made beside it is not in it. */}
                          {t('reconcile.bringBack', {
                            total: money(closed ? closed.toCollect : figures.toCollect),
                          })}
                          {' · '}
                          {t('reconcile.deliveredOf', {
                            n: figures.delivered.length,
                            m: figures.delivered.length + figures.waiting.length,
                          })}
                        </Text>
                      )}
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
                  <DeliveryTable
                    requests={mine}
                    word={wordOf}
                    today={page.today()}
                    cells={['customer', 'address', 'order', 'total', 'state']}
                    label={driver.name}
                    onQuick={quick.open}
                  />
                </Stack>
              </SectionCard>
            );
          })
        )}
      </Loaded>
      {quick.sheet}
    </Stack>
  );
}
