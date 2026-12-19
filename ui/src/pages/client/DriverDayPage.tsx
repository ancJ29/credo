import {
  can,
  closeRequestFor,
  dayCopy,
  type DeliveryRequest,
  driverDay,
  gapOf,
  handedInSchema,
  type Language,
  TOTAL_MAX,
} from '@credo/shared';
import { NumberInput, Stack, Text } from '@mantine/core';
import type { ReactNode } from 'react';
import { deliveriesAddress } from './DeliveriesPage';
import { ActionRow } from '../../components/atoms/ActionRow';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { together, useCopy } from '../../copies';
import { personWords, useCodesNow } from '../../codeNow';
import { seesCollect, seesPrices, useDeliveriesFor } from '../../sees';
import { DataTable } from '../../components/molecules/DataTable';
import { DetailField } from '../../components/molecules/DetailField';
import { GroupedList } from '../../components/molecules/GroupedList';
import { usePhone } from '../../usePhone';
import { usePullMark } from '../../usePull';
import { shownDay } from '../../day';
import { Loaded } from '../../frame/Loaded';
import { marksOf, useMoney } from '../../number';
import type { PageProps } from '../../page';
import { useSave } from '../../useSave';
import { useGapText } from '../../ReconcileParts';
import { TYPE, WEIGHTS } from '../../design-system/tokens';
import { ActionButton } from '../../components/atoms/ActionButton';
import { CopyFailed } from '../../parts/CopyAge';
import { MadeDays } from '../../parts/MadeDays';
import { PageShell } from '../../parts/PageShell';
import { useStatusWords } from '../../flow';
import { DeliveryTable, useDeliveryQuick, useDeliveryRow } from '../../parts/DayDeliveries';
import { FormMessage } from '../../components/molecules/FormMessage';
import { RecordSections, SectionCard } from '../../components/organisms/SectionCard';

/** What the page says of a try to close that was answered: nothing, a day closed, or a day that moved
 * under the page (another set of requests, or closed already); a failure that kept the cash is the save's. */
type Answer = 'closed' | 'moved' | null;

/** One driver's day, for the office to settle: the requests the driver delivered with the sum to
 * collect, those still waiting apart, the cash handed in and the difference at once. Close the day
 * asks first, then closes it for good; a closed day reads Closed, with who closed it. */
export function DriverDayPage(page: PageProps) {
  const { api } = page;
  const { day = '', driverId = '' } = useParams();
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const marks = marksOf(language);
  const money = useMoney();
  const gapText = useGapText();
  const codes = useCodesNow(page, ['customers', 'products', 'staff']);
  const copy = useDeliveriesFor(page, day, codes);
  /** How far the days are read: every sum, count and "none" below, and the cash box and the close, wait for all of them. */
  const { made } = copy;
  const closedCopy = useCopy(dayCopy('closed-days', day), page, { every: true });
  const reloadBoth = () => {
    copy.reload();
    closedCopy.reload();
  };
  const phone = usePhone();
  // A pull from the page's top reads the day again with what is drawn kept, while the page is read.
  const pulling = usePullMark(
    () => Promise.all([copy.check(), closedCopy.check()]),
    phone,
    t('common.copyRefresh'),
  );
  const [cash, setCash] = useState<number | ''>('');
  const [asking, setAsking] = useState(false);
  const { busy, outcome, run } = useSave<never>(page);
  const [answer, setAnswer] = useState<Answer>(null);
  const requests = copy.data?.records.map(({ record }) => record) ?? [];
  const words = useStatusWords(page);
  const wordOf = (request: DeliveryRequest) => words.of('request', request);
  const colourOf = (request: DeliveryRequest) => words.colourOf('request', request);
  const iconOf = (request: DeliveryRequest) => words.iconOf('request', request);
  const quick = useDeliveryQuick(requests, codes, {
    word: wordOf,
    colour: colourOf,
    icon: iconOf,
    prices: seesPrices(page.user),
    collects: seesCollect(page.user),
  });
  const rowOf = useDeliveryRow(page.today(), wordOf, colourOf, iconOf);
  const driver = requests.find((one) => one.driver.id === driverId)?.driver;
  const closed =
    closedCopy.data?.records.find(({ record }) => record.id === driverId)?.record ?? null;
  const figures = driverDay(requests, driverId);
  /** Delivered after the day was closed, or between its count and its close: in no closed day's sum, so said here, never left out. */
  const outside =
    closed === null
      ? []
      : figures.delivered.filter(({ id }) => !closed.requests.some((one) => one.id === id));
  const typed = handedInSchema.safeParse(cash);
  const handedIn = typed.success ? typed.data : null;
  const closedBy =
    closed === null
      ? ''
      : closed.closedBy.id === null || closed.closedBy.code === null
        ? t('reconcile.byRoot', { name: closed.closedBy.name })
        : personWords(
            {
              id: closed.closedBy.id,
              code: closed.closedBy.code,
              name: closed.closedBy.name,
            },
            codes,
          );

  async function close(amount: number) {
    setAnswer(null);
    const result = await run(() => api.closeDay(day, driverId, closeRequestFor(figures, amount)));
    setAsking(false);
    if (result === null) return;
    // Either way the day is read again before it is said: Closed, or the figures as they now are.
    await Promise.all([copy.check(), closedCopy.check()]);
    setAnswer(result.kind === 'closed' ? 'closed' : 'moved');
  }

  // On a phone each request is a row, its sum under the rows as the table's foot says it; from 768 the app's table.
  const requestTable = (rows: typeof requests, withTotal: boolean) =>
    phone ? (
      <>
        <GroupedList
          groups={[
            {
              key: 'requests',
              rows: rows.map((one) =>
                rowOf(one, [one.order.number, withTotal ? money(one.total) : undefined]),
              ),
            },
          ]}
        />
        {withTotal && made.whole && (
          <Text fw={WEIGHTS.emphasis}>
            {t('reconcile.toCollect')} {money(figures.toCollect)}
          </Text>
        )}
      </>
    ) : (
      <DeliveryTable
        requests={rows}
        word={wordOf}
        colour={colourOf}
        icon={iconOf}
        today={page.today()}
        cells={['customer', 'order', ...(withTotal ? (['total'] as const) : [])]}
        sum={
          withTotal && made.whole
            ? { words: t('reconcile.toCollect'), total: figures.toCollect }
            : undefined
        }
        onQuick={(id) => {
          // The panel and the confirm of the close never stand open together; the cash typed stays.
          setAsking(false);
          quick.open(id);
        }}
      />
    );

  // One section of the page: on a phone a register row (the delivered and the waiting folded with their grey line, the cash and the close open with no head: the box's label and the act's words name them), from 768 the card with its title.
  const section = (
    title: string,
    body: ReactNode,
    { line, bare, align }: { line?: string; bare?: boolean; align?: 'flex-start' } = {},
  ) => (
    <SectionCard fold bare={bare} title={title} line={line}>
      <Stack gap="sm" align={align}>
        {body}
      </Stack>
    </SectionCard>
  );

  return (
    <Loaded status={together(copy.status, closedCopy.status)} onRetry={reloadBoth}>
      {driver === undefined ? (
        <Stack gap="sm">
          <MadeDays {...made.line} />
          {made.whole && <Text c="dimmed">{t('reconcile.noRequests')}</Text>}
        </Stack>
      ) : (
        <PageShell
          title={phone ? t('reconcile.open') : t('reconcile.title', { name: driver.name })}
          subtitle={t('orders.forDay', { day: shownDay(day, language) })}
          back={{ href: deliveriesAddress(day), children: t('reconcile.back') }}
          card={{
            words: `${driver.name} · ${t('orders.forDay', { day: shownDay(day, language) })}`,
            parent: t('nav.short.deliveries'),
          }}
          status="ready"
          onRetry={reloadBoth}
        >
          {pulling}
          <CopyFailed failed={copy.checkFailed || closedCopy.checkFailed} />
          <MadeDays {...made.line} />
          {quick.sheet}
          {answer === 'closed' && (
            <FormMessage kind="success">{t('reconcile.closedNow')}</FormMessage>
          )}
          {outcome !== null && (
            <FormMessage kind="error">
              {t(outcome.kind === 'forbidden' ? 'reconcile.forbidden' : 'reconcile.failed')}
            </FormMessage>
          )}
          {answer === 'moved' && <FormMessage kind="warning">{t('reconcile.moved')}</FormMessage>}
          <RecordSections editing={false}>
            {/* On a phone one ruled list: the register's rows hold no gap between them. */}
            <Stack gap={phone ? 0 : 'lg'}>
              {section(
                t('reconcile.deliveredTitle'),
                figures.delivered.length === 0
                  ? made.whole && <Text c="dimmed">{t('reconcile.noDelivered')}</Text>
                  : requestTable(figures.delivered, true),
                {
                  line: made.whole
                    ? t('reconcile.bringBack', { total: money(figures.toCollect) })
                    : undefined,
                },
              )}
              {figures.waiting.length > 0 &&
                section(t('reconcile.waitingTitle'), requestTable(figures.waiting, false), {
                  line: made.whole
                    ? t('orders.requestCount', { n: figures.waiting.length })
                    : undefined,
                })}
              {closed ? (
                <SectionCard record title={t('reconcile.closedTitle')}>
                  {phone ? (
                    <Stack gap="sm">
                      <DetailField
                        label={t('reconcile.toCollect')}
                        value={money(closed.toCollect)}
                      />
                      <DetailField label={t('reconcile.handedIn')} value={money(closed.handedIn)} />
                      <DetailField
                        label={t('reconcile.difference')}
                        value={gapText(closed.difference)}
                      />
                      <DetailField label={t('reconcile.closedBy')} value={closedBy} />
                    </Stack>
                  ) : (
                    <DataTable
                      label={t('reconcile.closedTitle')}
                      columns={[
                        { heading: t('reconcile.toCollect'), number: true },
                        { heading: t('reconcile.handedIn'), number: true },
                        { heading: t('reconcile.difference') },
                        { heading: t('reconcile.closedBy') },
                      ]}
                      rows={[
                        {
                          key: 'closed',
                          cells: [
                            money(closed.toCollect),
                            money(closed.handedIn),
                            gapText(closed.difference),
                            closedBy,
                          ],
                        },
                      ]}
                    />
                  )}
                  {outside.map((one) => (
                    <FormMessage key={one.id} kind="warning">
                      {t('reconcile.outside', { number: one.number, total: money(one.total) })}
                    </FormMessage>
                  ))}
                </SectionCard>
              ) : (
                // The cash and the close are of every day's requests: they wait for all to be read, as the server would refuse the close.
                made.whole &&
                can(page.user, 'deliveries.canEdit') &&
                (day > page.today() ? (
                  <Text c="dimmed">{t('reconcile.notYet')}</Text>
                ) : (
                  <>
                    {section(
                      t('reconcile.cashTitle'),
                      <Stack gap={0} data-open-form={cash === '' ? undefined : true}>
                        <NumberInput
                          label={t('reconcile.cash')}
                          description={t('reconcile.wholeDong')}
                          allowDecimal={false}
                          allowNegative={false}
                          thousandSeparator={marks.group}
                          decimalSeparator={marks.decimal}
                          min={0}
                          max={TOTAL_MAX}
                          w="100%"
                          maw={320}
                          readOnly={asking}
                          value={cash}
                          onChange={(value) => setCash(typeof value === 'number' ? value : '')}
                        />
                        {/* On the page from the start and empty until a sum is typed, so a screen reader that watches it says the gap when it comes. */}
                        <Text role="status" mt={handedIn === null ? undefined : 'sm'}>
                          {handedIn === null ? '' : gapText(gapOf(figures.toCollect, handedIn))}
                        </Text>
                      </Stack>,
                      { bare: true },
                    )}
                    {section(
                      t('reconcile.close'),
                      <>
                        {figures.tooLarge && (
                          <FormMessage kind="warning">{t('reconcile.tooLarge')}</FormMessage>
                        )}
                        {asking && handedIn !== null ? (
                          <Stack gap="xs" align="flex-start">
                            <Text {...TYPE.bodyStrong}>
                              {t('reconcile.closeAsk', { name: driver.name })}
                            </Text>
                            <Text>{t('reconcile.closeCash', { amount: money(handedIn) })}</Text>
                            <Text>
                              {gapOf(figures.toCollect, handedIn) === 0
                                ? t('reconcile.closeGapExact')
                                : t('reconcile.closeGap', {
                                    gap: gapText(gapOf(figures.toCollect, handedIn)),
                                  })}
                            </Text>
                            <Text c="dimmed">{t('reconcile.closeText')}</Text>
                            {figures.waiting.length > 0 && (
                              <Text>
                                {t('reconcile.closeWaiting', { count: figures.waiting.length })}
                              </Text>
                            )}
                            <ActionRow>
                              <ActionButton meaning="other" onClick={() => setAsking(false)}>
                                {t('reconcile.keepOpen')}
                              </ActionButton>
                              <ActionButton
                                meaning="main"
                                busy={busy}
                                onClick={() => void close(handedIn)}
                              >
                                {t('reconcile.closeConfirm')}
                              </ActionButton>
                            </ActionRow>
                          </Stack>
                        ) : (
                          <ActionButton
                            meaning="other"
                            disabled={handedIn === null || figures.tooLarge}
                            onClick={() => setAsking(true)}
                          >
                            {t('reconcile.close')}
                          </ActionButton>
                        )}
                      </>,
                      { bare: true, align: 'flex-start' },
                    )}
                  </>
                ))
              )}
            </Stack>
          </RecordSections>
        </PageShell>
      )}
    </Loaded>
  );
}
