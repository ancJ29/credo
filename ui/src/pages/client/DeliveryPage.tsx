import { can, type DeliveryDoc, type Language } from '@credo/shared';
import { Anchor, Stack, Text } from '@mantine/core';
import { IconPhone } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { shownDay } from '../../day';
import { Loaded } from '../../frame/Loaded';
import { ContactBlock, FilledCustomer } from '../../parts/CustomerContact';
import { OpenToDeliver } from '../../parts/OpenToDeliver';
import { CancelPanel, LinesTable, OutcomeAlert, ProofPhoto } from '../../parts/OrderParts';
import { useMoney } from '../../number';
import { type PageProps, useLoad } from '../../page';
import { useSave } from '../../useSave';
import { ICON_SIZES, TYPE } from '../../design-system/tokens';
import { ActionButton } from '../../components/atoms/ActionButton';
import { CopyFailed } from '../../parts/CopyAge';
import { PageShell } from '../../parts/PageShell';
import { FormMessage } from '../../components/molecules/FormMessage';
import { DetailField } from '../../components/molecules/DetailField';
import { MenuRow } from '../../components/atoms/MenuRow';
import { QuickActs, type QuickAct } from '../../components/atoms/QuickActs';
import { Panel } from '../../components/organisms/Panel';
import { SectionCard } from '../../components/organisms/SectionCard';
import { callHref } from '../../staffNames';
import { usePhone } from '../../usePhone';
import { usePullMark } from '../../usePull';

const textOf = (value: unknown) => (typeof value === 'string' ? value : '');

/** A delivery request opened to be read: its number, day and driver, the order it came from, the
 * customer with their phone and address, the lines and the total to collect, and for a delivered one
 * its photo. The office cancels a waiting one after a check; its order then offers to send it again.
 * On a phone it is a card and a register: the way back over the title, the call under the card, the
 * driver and the order it came from open, then the customer, the goods and the photo each a fold. */
export function DeliveryPage(page: PageProps) {
  const { api } = page;
  const { day = '', id = '' } = useParams();
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const money = useMoney();
  const loaded = useLoad(['delivery', day, id], () => api.getDelivery(day, id), page);
  const phone = usePhone();
  // A pull from the page's top reads the request again with what is drawn kept, while the page is read.
  const pulling = usePullMark(loaded.check, phone, t('common.copyRefresh'));
  const { busy, outcome, run, clear } = useSave<DeliveryDoc>(page);
  const [cancelled, setCancelled] = useState(false);
  const doc = loaded.data;
  // The way to the order is a link only for whoever may open orders; others read its number as words.
  const mayOpenOrder = can(page.user, 'orders.canView');

  async function cancel(version: string) {
    const result = await run(() => api.cancelDelivery(day, id, { version }));
    if (result) {
      loaded.put(result.doc);
      setCancelled(true);
    }
  }

  /** Their newer record is shown, or read again when the answer held none. */
  function showTheirs(current: DeliveryDoc | null) {
    clear();
    if (current === null) loaded.reload();
    else loaded.put(current);
  }

  // The call under the card, where the customer has a number; a phone's row alone.
  const call = doc ? callHref(textOf(doc.request.customer.extra['phone'])) : undefined;
  const proof = doc?.request.state === 'delivered' && (
    <ProofPhoto page={page} day={doc.request.day} id={doc.request.id} fold={phone} />
  );
  const quickOf = (href: string | undefined): QuickAct[] =>
    href
      ? [
          {
            key: 'call',
            label: t('staff.call'),
            icon: <IconPhone size={ICON_SIZES.button} />,
            href,
            only: 'phone',
          },
        ]
      : [];
  const quick = quickOf(call);
  const callRow = (acts: QuickAct[]) =>
    acts.length > 0 && <QuickActs label={t('orders.requestActs')} acts={acts} />;

  return (
    <Loaded status={loaded.status} onRetry={loaded.reload}>
      {doc && (
        <PageShell
          title={t('orders.requestTitle', { number: doc.request.number })}
          back={{ href: `/deliveries?day=${doc.request.day}`, children: t('reconcile.back') }}
          card={{
            words: t('orders.forDay', { day: shownDay(doc.request.day, language) }),
            parent: t('nav.short.deliveries'),
          }}
          recordStatus={doc.request.state}
          status="ready"
          onRetry={loaded.reload}
        >
          {pulling}
          <CopyFailed failed={loaded.checkFailed} />
          {cancelled && (
            <FormMessage
              kind="success"
              act={
                mayOpenOrder ? (
                  <ActionButton
                    meaning="other"
                    to={`/orders/${doc.request.order.day}/${doc.request.order.id}`}
                  >
                    {t('orders.openOrder')}
                  </ActionButton>
                ) : undefined
              }
            >
              {t('orders.requestCancelled')}
            </FormMessage>
          )}
          <OutcomeAlert
            outcome={outcome}
            failed={t('orders.cancelFailed')}
            forbidden={t('orders.cancelRequestForbidden')}
            conflict={t('orders.conflict')}
            onTheirs={showTheirs}
          />
          <OpenToDeliver page={page} request={doc.request} />
          {phone ? (
            <>
              {doc.request.state === 'waiting' ? (
                <FilledCustomer page={page} customer={doc.request.customer}>
                  {(filled) => callRow(quickOf(callHref(textOf(filled.extra['phone']))))}
                </FilledCustomer>
              ) : (
                callRow(quick)
              )}
              {/* One ruled list: the register's rows hold no gap between them. */}
              <Stack gap={0}>
                <SectionCard fold bare title={t('orders.driver')}>
                  <DetailField label={t('orders.driver')} value={doc.request.driver.name} />
                  {mayOpenOrder ? (
                    <MenuRow
                      inset
                      to={`/orders/${doc.request.order.day}/${doc.request.order.id}`}
                      line={doc.request.order.number}
                    >
                      {t('orders.fromOrder')}
                    </MenuRow>
                  ) : (
                    <DetailField label={t('orders.fromOrder')} value={doc.request.order.number} />
                  )}
                </SectionCard>
                <SectionCard fold title={t('orders.customer')} line={doc.request.customer.name}>
                  <ContactBlock
                    page={page}
                    customer={doc.request.customer}
                    fill={doc.request.state === 'waiting'}
                  />
                </SectionCard>
                <SectionCard
                  fold
                  title={t('orders.lines')}
                  line={t('orders.collect', { total: money(doc.request.total) })}
                >
                  <LinesTable lines={doc.request.lines} total={doc.request.total} />
                </SectionCard>
                {proof}
              </Stack>
            </>
          ) : (
            <>
              <Panel>
                <Stack gap="sm">
                  <Text>{t('orders.forDay', { day: shownDay(doc.request.day, language) })}</Text>
                  <Text>{t('orders.byDriver', { name: doc.request.driver.name })}</Text>
                  <Text>
                    {t('orders.fromOrder')}{' '}
                    {mayOpenOrder ? (
                      <Anchor
                        component={Link}
                        to={`/orders/${doc.request.order.day}/${doc.request.order.id}`}
                      >
                        {doc.request.order.number}
                      </Anchor>
                    ) : (
                      doc.request.order.number
                    )}
                  </Text>
                  <ContactBlock
                    page={page}
                    customer={doc.request.customer}
                    fill={doc.request.state === 'waiting'}
                  />
                </Stack>
              </Panel>
              <LinesTable lines={doc.request.lines} total={doc.request.total} />
              <Text {...TYPE.bodyStrong}>
                {t('orders.collect', { total: money(doc.request.total) })}
              </Text>
            </>
          )}
          {!phone && proof}
          {doc.request.state === 'waiting' && can(page.user, 'deliveries.canDelete') && (
            <CancelPanel
              title={t('orders.cancelRequest')}
              text={t('orders.cancelRequestText')}
              confirm={t('orders.cancelRequestConfirm', { number: doc.request.number })}
              busy={busy}
              onCancel={() => void cancel(doc.version)}
            />
          )}
        </PageShell>
      )}
    </Loaded>
  );
}
