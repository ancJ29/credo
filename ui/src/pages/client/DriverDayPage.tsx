import {
  can,
  closeRequestFor,
  driverDay,
  gapOf,
  handedInSchema,
  type Language,
  TOTAL_MAX,
} from '@credo/shared';
import { Anchor, NumberInput, Stack, Text } from '@mantine/core';
import type { ReactNode } from 'react';
import { ActionRow } from '../../components/atoms/ActionRow';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { DataTable } from '../../components/molecules/DataTable';
import { DetailField } from '../../components/molecules/DetailField';
import { GroupedList } from '../../components/molecules/GroupedList';
import { usePhone } from '../../usePhone';
import { usePullMark } from '../../usePull';
import { shownDay } from '../../day';
import { Loaded } from '../../frame/Loaded';
import { marksOf, useMoney } from '../../number';
import { type PageProps, useLoad } from '../../page';
import { useSave } from '../../useSave';
import { useGapText } from '../../ReconcileParts';
import { TYPE, WEIGHTS } from '../../design-system/tokens';
import { ActionButton } from '../../components/atoms/ActionButton';
import { CopyFailed } from '../../parts/CopyAge';
import { PageShell } from '../../parts/PageShell';
import { DeliverySheet } from '../../parts/DeliverySheet';
import { plainPress, useQuick } from '../../quick';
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
  const loaded = useLoad(
    ['driver-day', day],
    () => Promise.all([api.listDeliveries(day), api.listReconciliations(day)]),
    page,
  );
  const navigate = useNavigate();
  const phone = usePhone();
  // A pull from the page's top reads the day again with what is drawn kept, while the page is read.
  const pulling = usePullMark(loaded.check, phone, t('common.copyRefresh'));
  const [cash, setCash] = useState<number | ''>('');
  const [asking, setAsking] = useState(false);
  const { busy, outcome, run } = useSave<never>(page);
  const [answer, setAnswer] = useState<Answer>(null);
  const [requests, closedDays] = loaded.data ?? [[], []];
  // The request whose quick view is open, found among all the day's requests.
  const quick = useQuick(requests, ({ id }) => id);
  const driver = requests.find((one) => one.driver.id === driverId)?.driver;
  const closed = closedDays.find((one) => one.driver.id === driverId) ?? null;
  const figures = driverDay(requests, driverId);
  const typed = handedInSchema.safeParse(cash);
  const handedIn = typed.success ? typed.data : null;
  const closedBy =
    closed === null
      ? ''
      : closed.closedBy.code === null
        ? t('reconcile.byRoot', { name: closed.closedBy.name })
        : `${closed.closedBy.code} · ${closed.closedBy.name}`;

  async function close(amount: number) {
    setAnswer(null);
    const result = await run(() => api.closeDay(day, driverId, closeRequestFor(figures, amount)));
    if (result) {
      setAnswer(result.kind === 'closed' ? 'closed' : 'moved');
      // Either way the day is read again: Closed, or the figures as they now are.
      loaded.reload();
    }
    setAsking(false);
  }

  // On a phone each request is a row, its sum under the rows as the table's foot says it; from 768 the app's table.
  const requestTable = (rows: typeof requests, withTotal: boolean) =>
    phone ? (
      <>
        <GroupedList
          groups={[
            {
              key: 'requests',
              rows: rows.map((request) => ({
                key: request.id,
                name: `${request.number} · ${request.customer.name}`,
                line: withTotal
                  ? `${request.order.number} · ${money(request.total)}`
                  : request.order.number,
                onOpen: () => void navigate(`/deliveries/${request.day}/${request.id}`),
              })),
            },
          ]}
        />
        {withTotal && (
          <Text fw={WEIGHTS.emphasis}>
            {t('reconcile.toCollect')} {money(figures.toCollect)}
          </Text>
        )}
      </>
    ) : (
      <DataTable
        columns={[
          { heading: t('orders.requestNumber'), oneLine: true },
          { heading: t('orders.customer') },
          { heading: t('orders.orderNumber'), oneLine: true },
          ...(withTotal ? [{ heading: t('orders.total'), number: true, oneLine: true }] : []),
        ]}
        rows={rows.map((request) => ({
          key: request.id,
          cells: [
            <Anchor
              key="number"
              component={Link}
              to={`/deliveries/${request.day}/${request.id}`}
              underline="never"
              onClick={plainPress(() => {
                // The panel and the confirm of the close never stand open together; the cash typed stays.
                setAsking(false);
                quick.open(request.id);
              })}
            >
              {request.number}
            </Anchor>,
            request.customer.name,
            request.order.number,
            ...(withTotal ? [money(request.total)] : []),
          ],
        }))}
        total={withTotal ? [t('reconcile.toCollect'), '', '', money(figures.toCollect)] : undefined}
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
    <Loaded status={loaded.status} onRetry={loaded.reload}>
      {driver === undefined ? (
        <Text c="dimmed">{t('reconcile.noRequests')}</Text>
      ) : (
        <PageShell
          title={phone ? t('reconcile.open') : t('reconcile.title', { name: driver.name })}
          subtitle={t('orders.forDay', { day: shownDay(day, language) })}
          back={{ href: `/deliveries?day=${day}`, children: t('reconcile.back') }}
          card={{
            words: `${driver.name} · ${t('orders.forDay', { day: shownDay(day, language) })}`,
            parent: t('nav.short.deliveries'),
          }}
          status="ready"
          onRetry={loaded.reload}
        >
          {pulling}
          <CopyFailed failed={loaded.checkFailed} />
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
                figures.delivered.length === 0 ? (
                  <Text c="dimmed">{t('reconcile.noDelivered')}</Text>
                ) : (
                  requestTable(figures.delivered, true)
                ),
                { line: t('reconcile.bringBack', { total: money(figures.toCollect) }) },
              )}
              {figures.waiting.length > 0 &&
                section(t('reconcile.waitingTitle'), requestTable(figures.waiting, false), {
                  line: t('orders.requestCount', { n: figures.waiting.length }),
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
                </SectionCard>
              ) : (
                can(page.user, 'deliveries.canEdit') &&
                (day > page.today() ? (
                  <Text c="dimmed">{t('reconcile.notYet')}</Text>
                ) : (
                  <>
                    {section(
                      t('reconcile.cashTitle'),
                      <Stack gap={0}>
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
                        <Text c="dimmed">{t('reconcile.closeText')}</Text>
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
                              {t('reconcile.closeGap', {
                                gap: gapText(gapOf(figures.toCollect, handedIn)),
                              })}
                            </Text>
                            <Text>
                              {figures.waiting.length === 0
                                ? t('reconcile.closeNoWaiting')
                                : t('reconcile.closeWaiting', { count: figures.waiting.length })}
                            </Text>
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
