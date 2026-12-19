import {
  orderDayOf,
  addDays,
  can,
  DAY_CLOSED,
  dayCopy,
  type DeliveryDoc,
  filedKindOf,
  type Language,
  madeOn,
  SEND_AHEAD_DAYS,
  SEND_BEHIND_DAYS,
} from '@credo/shared';
import { Anchor, Stack, Text } from '@mantine/core';
import { IconPhone } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { deliveriesBack } from './DeliveriesPage';
import { putDelivery, putDoc } from '../../copies';
import { usePressActs, usePressColours, useStatusWords } from '../../flow';
import { DeliveryMoves } from '../../parts/StatusMoves';
import { shownDay } from '../../day';
import { Loaded } from '../../frame/Loaded';
import { ContactBlock, FilledCustomer, KeepPlace } from '../../parts/CustomerContact';
import { NotThere } from '../../parts/NotThere';
import { OpenToDeliver } from '../../parts/OpenToDeliver';
import {
  CancelAsk,
  deliveryReasons,
  LinesTable,
  MovePanel,
  NoteLine,
  ProofPhoto,
} from '../../parts/OrderParts';
import { useMoney } from '../../number';
import type { PageProps } from '../../page';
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
import { SaveMessage } from '../../components/organisms/SaveMessage';
import { SectionCard } from '../../components/organisms/SectionCard';
import { textIn } from '../../listSheet';
import { seesCollect, seesPrices, useDelivery } from '../../sees';
import { callHref } from '../../staffNames';
import { NAME_MARK, NamedIn, PersonName } from '../../components/atoms/PersonName';
import { staffPathFor } from '../../parts/personPaths';
import { useCodesNow } from '../../codeNow';
import { usePhone } from '../../usePhone';
import { usePullMark } from '../../usePull';

/** A delivery request opened to be read: its number, day and driver, the order it came from, the
 * customer with their phone and address, the lines and the total to collect, and for a delivered one
 * its photo. The office cancels a waiting one after a check; its order then offers to send it again.
 * On a phone it is a card and a register: the way back over the title, the call under the card, the
 * driver and the order it came from open, then the customer, the goods and the photo each a fold. */
export function DeliveryPage(page: PageProps) {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  // An address that is no delivery's id (an old one with a day in it, from a kept link) names none, and asks nothing.
  return madeOn(id) === null || filedKindOf(id) !== 'deliveries' ? (
    <NotThere back={{ href: '/deliveries', children: t('reconcile.back') }}>
      {t('orders.requestNotThere')}
    </NotThere>
  ) : (
    <DeliveryOf page={page} id={id} />
  );
}

/** The page of a delivery whose id is one, the day it was made read from it. */
function DeliveryOf({ page, id }: { page: PageProps; id: string }) {
  const { api } = page;
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const money = useMoney();
  const prices = seesPrices(page.user);
  const collects = seesCollect(page.user);
  const client = useQueryClient();
  const copy = useDelivery(page, { id });
  const phone = usePhone();
  // A pull from the page's top reads the request again with what is drawn kept, while the page is read.
  const pulling = usePullMark(copy.check, phone, t('common.copyRefresh'));
  const { busy, outcome, run, clear } = useSave<DeliveryDoc>(page);
  const [cancelled, setCancelled] = useState(false);
  const [asking, setAsking] = useState(false);
  // The day's box of the card that moves a waiting delivery (the day picked, none until picked), and the day it was last moved to.
  const moving = useSave<DeliveryDoc>(page);
  const [picked, setPicked] = useState<string | null>(null);
  const [movedTo, setMovedTo] = useState<string | null>(null);
  const { doc } = copy;
  const request = doc?.record;
  const codes = useCodesNow(page, ['products']);
  const words = useStatusWords(page);
  const cancelAct = usePressActs(page)('request', 'cancel');
  const cancelColour = usePressColours(page)('request', 'cancel');
  // The way to the order is a link only for whoever may open orders; others read its number as words.
  const mayOpenOrder = can(page.user, 'orders.canView');

  async function cancel(version: string, reason?: string) {
    const result = await run(() => api.cancelDelivery(id, { version, reason }));
    if (result) {
      putDelivery(client, result.doc);
      setCancelled(true);
    }
  }

  async function move(version: string, day: string) {
    setMovedTo(null);
    const result = await moving.run(() => api.moveDelivery(id, { version, day }));
    if (result) {
      putDelivery(client, result.doc);
      setPicked(null);
      setMovedTo(result.doc.record.day);
    }
  }

  /** Their newer record is shown: a refusal here always carries it. */
  function showTheirs(current: DeliveryDoc) {
    clear();
    moving.clear();
    putDoc(client, dayCopy('deliveries', madeOn(current.record.id) as string), current);
  }

  // The call under the card, where the customer has a number; a phone's row alone.
  const call = request ? callHref(textIn(request.customer.extra['phone'])) : undefined;
  const proof = request?.state === 'delivered' && (
    <ProofPhoto page={page} id={request.id} fold={phone} />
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
  const mayCancel =
    request?.state === 'waiting' && can(page.user, 'deliveries.canDelete') && doc !== null;
  // Every status button of the delivery in one row: after the register on a phone, where the moves were from 768; the cancel is its last, asked by `CancelAsk`.
  const statusRow = doc && request && (
    <>
      <DeliveryMoves
        key={`moves:${doc.v}`}
        page={page}
        doc={doc}
        take={
          mayCancel
            ? {
                word: cancelAct ?? t('orders.cancelRequest'),
                colour: cancelColour,
                onPress: () => setAsking(true),
              }
            : undefined
        }
        busy={busy}
        onDone={(saved) => putDelivery(client, saved)}
        onTheirs={showTheirs}
      />
      {mayCancel && (
        <CancelAsk
          asking={asking}
          title={cancelAct ?? t('orders.cancelRequest')}
          text={t('orders.cancelRequestText')}
          confirm={
            cancelAct === undefined
              ? t('orders.cancelRequestConfirm', { number: request.number })
              : t('orders.actOn', { act: cancelAct, number: request.number })
          }
          busy={busy}
          reasons={deliveryReasons(t)}
          onCancel={(reason) => void cancel(doc.v, reason)}
          onClose={() => setAsking(false)}
        />
      )}
    </>
  );
  const callRow = (acts: QuickAct[]) =>
    acts.length > 0 && <QuickActs label={t('orders.requestActs')} acts={acts} />;

  return (
    <Loaded status={copy.status} onRetry={copy.reload}>
      {request === undefined ? (
        <NotThere back={{ href: '/deliveries', children: t('reconcile.back') }}>
          {t('orders.requestNotThere')}
        </NotThere>
      ) : (
        <PageShell
          title={t('orders.requestTitle', { number: request.number })}
          back={{ href: deliveriesBack(page.lists, request.day), children: t('reconcile.back') }}
          card={{
            words: t('orders.forDay', { day: shownDay(request.day, language) }),
            parent: t('nav.short.deliveries'),
          }}
          recordStatus={request.state}
          recordWord={words.of('request', request)}
          recordColour={words.colourOf('request', request)}
          recordIcon={words.iconOf('request', request)}
          status="ready"
          onRetry={copy.reload}
        >
          {pulling}
          <CopyFailed failed={copy.checkFailed} />
          {statusRow}
          {cancelled && (
            <FormMessage
              kind="success"
              act={
                mayOpenOrder ? (
                  <ActionButton meaning="other" to={`/orders/${request.order.id}`}>
                    {t('orders.openOrder')}
                  </ActionButton>
                ) : undefined
              }
            >
              {t('orders.requestCancelled')}
            </FormMessage>
          )}
          <SaveMessage
            outcome={outcome?.kind ?? null}
            words={{
              failed: t('orders.cancelFailed'),
              forbidden: t('orders.cancelRequestForbidden'),
              conflict: t('orders.conflict'),
              reload: t('orders.showTheirs'),
            }}
            onReload={() => outcome?.kind === 'conflict' && showTheirs(outcome.current!)}
          />
          {movedTo !== null && (
            <FormMessage kind="success">
              {t('orders.dayMoved', { day: shownDay(movedTo, language) })}
            </FormMessage>
          )}
          <SaveMessage
            outcome={moving.outcome?.kind ?? null}
            words={{
              failed: t(moving.detail === DAY_CLOSED ? 'orders.moveClosed' : 'orders.moveFailed'),
              forbidden: t('orders.moveForbidden'),
              conflict: t('orders.conflict'),
              reload: t('orders.showTheirs'),
            }}
            onReload={() =>
              moving.outcome?.kind === 'conflict' && showTheirs(moving.outcome.current!)
            }
          />
          {request.state === 'cancelled' && request.cancelReason !== undefined && (
            <Text>{t('orders.cancelledWhy', { reason: request.cancelReason })}</Text>
          )}
          <NoteLine note={request.note} />
          <OpenToDeliver page={page} request={request} />
          {phone ? (
            <>
              {request.state === 'waiting' ? (
                <FilledCustomer page={page} customer={request.customer}>
                  {(filled) => callRow(quickOf(callHref(textIn(filled.extra['phone']))))}
                </FilledCustomer>
              ) : (
                callRow(quick)
              )}
              {/* One ruled list: the register's rows hold no gap between them. */}
              <Stack gap={0}>
                <SectionCard fold bare title={t('orders.driver')}>
                  <DetailField
                    label={t('orders.driver')}
                    value={
                      <PersonName
                        name={request.driver.name}
                        to={staffPathFor(page.user, request.driver.id)}
                      />
                    }
                  />
                  {mayOpenOrder ? (
                    <MenuRow inset to={`/orders/${request.order.id}`} line={request.order.number}>
                      {t('orders.fromOrder')}
                    </MenuRow>
                  ) : (
                    <DetailField label={t('orders.fromOrder')} value={request.order.number} />
                  )}
                </SectionCard>
                <SectionCard fold title={t('orders.customer')} line={request.customer.name}>
                  <ContactBlock
                    page={page}
                    customer={request.customer}
                    fill={request.state === 'waiting'}
                  />
                  <KeepPlace page={page} customer={request.customer} />
                </SectionCard>
                <SectionCard
                  fold
                  title={t('orders.lines')}
                  line={collects ? t('orders.collect', { total: money(request.total) }) : undefined}
                >
                  <LinesTable
                    lines={request.lines}
                    total={request.total}
                    codes={codes}
                    prices={prices}
                    totalShown={collects}
                  />
                </SectionCard>
                {proof}
              </Stack>
            </>
          ) : (
            <>
              <Panel>
                <Stack gap="sm">
                  <Text>{t('orders.forDay', { day: shownDay(request.day, language) })}</Text>
                  <Text>
                    <NamedIn
                      sentence={t('orders.byDriver', { name: NAME_MARK })}
                      name={request.driver.name}
                      to={staffPathFor(page.user, request.driver.id)}
                    />
                  </Text>
                  <Text>
                    {t('orders.fromOrder')}{' '}
                    {mayOpenOrder ? (
                      <Anchor component={Link} to={`/orders/${request.order.id}`}>
                        {request.order.number}
                      </Anchor>
                    ) : (
                      request.order.number
                    )}
                  </Text>
                  <ContactBlock
                    page={page}
                    customer={request.customer}
                    fill={request.state === 'waiting'}
                  />
                  <KeepPlace page={page} customer={request.customer} />
                </Stack>
              </Panel>
              <LinesTable
                lines={request.lines}
                total={request.total}
                codes={codes}
                prices={prices}
                totalShown={collects}
              />
              {collects && (
                <Text {...TYPE.bodyStrong}>
                  {t('orders.collect', { total: money(request.total) })}
                </Text>
              )}
            </>
          )}
          {!phone && proof}
          {request.state === 'waiting' && can(page.user, 'orders.canEdit') && (
            <MovePanel
              title={t('orders.moveDay')}
              label={t('orders.moveDayLabel')}
              hint={t('orders.moveDayLast', {
                day: shownDay(addDays(madeOn(request.id) as string, SEND_AHEAD_DAYS), language),
              })}
              minDay={
                [
                  orderDayOf(request.order),
                  addDays(madeOn(request.id) as string, -SEND_BEHIND_DAYS),
                ].sort()[1]
              }
              maxDay={addDays(madeOn(request.id) as string, SEND_AHEAD_DAYS)}
              current={request.day}
              day={picked ?? request.day}
              busy={moving.busy}
              onDay={setPicked}
              onMove={(day) => void move(doc!.v, day)}
            />
          )}
        </PageShell>
      )}
    </Loaded>
  );
}
