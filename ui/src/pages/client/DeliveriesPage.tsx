import { dayCopy, daySchema, type DeliveryRequest, driverDay, type Language } from '@credo/shared';
import { Group, Stack, Text } from '@mantine/core';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';
import { MOST_DAYS, together, useCopy } from '../../copies';
import { shownDay } from '../../day';
import { useCodesNow } from '../../codeNow';
import { seesCollect, seesPrices, useDeliveriesFor } from '../../sees';
import { DaysBox } from '../../parts/DaysBox';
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
import {
  type Cell,
  DeliveryTable,
  useDeliveryQuick,
  useDeliveryRow,
} from '../../parts/DayDeliveries';

/** The keys the page's address holds its days under, and the address of the page: the page reads the keys, and every
 * page that links back writes the address. One day is `?day=`, as every old link writes it; a range adds `to`, written
 * only when it is after `day`. They are plain keys and not rule 15's `?f=`: the page has no search, status, sort or
 * page to keep, and a second plain key leaves every old link and scene path as it is. */
const DAY_KEY = 'day';
const TO_KEY = 'to';
export const deliveriesAddress = (day: string, to?: string) =>
  to !== undefined && to > day
    ? `/deliveries?${DAY_KEY}=${day}&${TO_KEY}=${to}`
    : `/deliveries?${DAY_KEY}=${day}`;

/** Where a request's way back goes: the range the list was last drawn for, kept on the device, when the request's day is in
 * it, else the request's own day. */
export function deliveriesBack(lists: PageProps['lists'], day: string) {
  const kept = lists?.read('deliveryDays');
  const from = daySchema.safeParse(kept?.['day']);
  const until = daySchema.safeParse(kept?.['to']);
  return from.success && until.success && from.data <= day && day <= until.data
    ? deliveriesAddress(from.data, until.data)
    : deliveriesAddress(day);
}

/** How many days `day` to `to` hold, both counted. */
const daysIn = (day: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(day)) / 86_400_000) + 1;

/** The cells a table asks for: the sum to collect, then the state, the sum left out for whoever is not drawn it. */
const withTotal = (before: readonly Cell[], collects: boolean): Cell[] => [
  ...before,
  ...(collects ? (['total'] as const) : []),
  'state',
];

/** The delivery requests of one day, or of a range of at most `MOST_DAYS` days (`?day=` and `&to=`), today unless another
 * is picked. A range is drawn by day, oldest first, each request naming its driver, with no cash to bring back and no
 * close: those belong to one day. One day is one group for each driver,
 * each request with its number, customer, address, order number, total and state; the office opens
 * one to read it. On a phone the group's first row is the driver's day (the cash to bring back, or
 * that it is reconciled and the gap) and each request a row with its total and state. */
export function DeliveriesPage(page: PageProps) {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  // The sum a delivery collects is drawn to whoever delivers or sees prices.
  const collects = seesCollect(page.user);
  const [params, setParams] = useSearchParams();
  const asked = daySchema.safeParse(params.get(DAY_KEY));
  const day = asked.success ? asked.data : page.today();
  // A `to` that is no day, or not after `day`, is one day; a link of more than `MOST_DAYS` days is its first day, said so.
  const askedTo = daySchema.safeParse(params.get(TO_KEY));
  const longer = askedTo.success && askedTo.data > day ? daysIn(day, askedTo.data) : 0;
  const to = askedTo.success && askedTo.data > day && longer <= MOST_DAYS ? askedTo.data : day;
  const inRange = to !== day;
  // The range is kept on the device while it is drawn (and forgotten for one day), so a request opened from it goes back to it.
  useEffect(() => {
    page.lists?.write('deliveryDays', inRange ? { day, to } : {});
  }, [page.lists, inRange, day, to]);
  const language = i18n.language as Language;
  const gapText = useGapText();
  const navigate = useNavigate();
  const phone = usePhone();
  const codes = useCodesNow(page, ['customers', 'products', 'staff']);
  const copy = useDeliveriesFor(page, day, codes, to);
  const { made } = copy;
  // The days' closes belong to one day: a range reads none (a copy not enabled stays loading, so it is left out of what the page waits for).
  const closedCopy = useCopy(dayCopy('closed-days', day), page, { every: true, enabled: !inRange });
  const rows = copy.data?.records.map(({ record }) => record) ?? [];
  const closedDays = closedCopy.data?.records.map(({ record }) => record) ?? [];
  const dayRows = [...new Set(rows.map((row) => row.day))].map((one) => ({
    day: one,
    rows: rows.filter((row) => row.day === one),
  }));
  const words = useStatusWords(page);
  const wordOf = (request: DeliveryRequest) => words.of('request', request);
  const colourOf = (request: DeliveryRequest) => words.colourOf('request', request);
  const iconOf = (request: DeliveryRequest) => words.iconOf('request', request);
  const quick = useDeliveryQuick(rows, codes, {
    word: wordOf,
    colour: colourOf,
    icon: iconOf,
    prices: seesPrices(page.user),
    collects,
  });
  const rowOf = useDeliveryRow(page.today(), wordOf, colourOf, iconOf);
  const drivers = [...new Map(rows.map((row) => [row.driver.id, row.driver])).values()];

  return (
    <Stack gap="lg">
      {phone ? (
        <TitleRow title={t('nav.deliveries')} />
      ) : (
        <PageHeader title={t('nav.deliveries')} />
      )}
      <DaysBox
        label={t('orders.sendDay')}
        w="100%"
        maw={280}
        day={day}
        to={to}
        most={MOST_DAYS}
        error={
          longer > MOST_DAYS ? t('fields.daysTooMany', { most: MOST_DAYS, n: longer }) : undefined
        }
        onChange={(next) =>
          setParams(
            next.to > next.day
              ? { [DAY_KEY]: next.day, [TO_KEY]: next.to }
              : { [DAY_KEY]: next.day },
            { replace: true },
          )
        }
      />
      <CopyFailed failed={copy.checkFailed || (!inRange && closedCopy.checkFailed)} />
      <Loaded
        status={inRange ? copy.status : together(copy.status, closedCopy.status)}
        onRetry={() => {
          copy.reload();
          if (!inRange) closedCopy.reload();
        }}
      >
        <MadeDays {...made.line} />
        {rows.length === 0 ? (
          // Until every day is read the day may hold requests made earlier: no "there is none" before.
          made.whole && (
            <Text c="dimmed">{t(inRange ? 'orders.noRequestsDays' : 'orders.noRequests')}</Text>
          )
        ) : inRange ? (
          phone ? (
            <GroupedList
              groups={dayRows.map(({ day: one, rows: mine }) => ({
                key: one,
                title: made.whole
                  ? `${shownDay(one, language)} · ${mine.length}`
                  : shownDay(one, language),
                rows: mine.map((request) =>
                  rowOf(
                    request,
                    [collects ? money(request.total) : undefined, request.driver.name],
                    { state: true },
                  ),
                ),
              }))}
            />
          ) : (
            dayRows.map(({ day: one, rows: mine }) => (
              <SectionCard key={one} record title={shownDay(one, language)}>
                <DeliveryTable
                  requests={mine}
                  word={wordOf}
                  colour={colourOf}
                  icon={iconOf}
                  today={page.today()}
                  cells={withTotal(['driver', 'customer', 'address', 'order'], collects)}
                  label={shownDay(one, language)}
                  onQuick={quick.open}
                />
              </SectionCard>
            ))
          )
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
                      : made.whole && collects
                        ? t('reconcile.bringBack', {
                            total: money(driverDay(rows, driver.id).toCollect),
                          })
                        : undefined,
                    onOpen: () => void navigate(`/deliveries/${day}/drivers/${driver.id}`),
                  },
                  ...mine.map((one) =>
                    rowOf(one, [collects ? money(one.total) : undefined], { state: true }),
                  ),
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
                          {collects &&
                            `${t('reconcile.bringBack', {
                              total: money(closed ? closed.toCollect : figures.toCollect),
                            })} · `}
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
                    colour={colourOf}
                    icon={iconOf}
                    today={page.today()}
                    cells={withTotal(['customer', 'address', 'order'], collects)}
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
