import { type Language, type OrderCustomer, type OrderDoc, orderDayOf } from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Caption } from '../components/atoms/Caption';
import { PersonName } from '../components/atoms/PersonName';
import { StatusBadge } from '../components/atoms/StatusBadge';
import { PageTabs, type PageTab } from '../components/organisms/PageTabs';
import { type Fact, type FactGroup, RecordFacts } from '../components/organisms/RecordFacts';
import { SectionCard } from '../components/organisms/SectionCard';
import { dayOf, shownDay } from '../day';
import { useStatusWords } from '../flow';
import { useMoney } from '../number';
import { type PageProps, useLoad } from '../page';
import { seesPrices } from '../sees';
import { ReturnedLines } from './CustomerReturn';
import { DeliveredParts, type OrderGoesTo } from './DeliveredOrder';
import { deliveredWords, OrderCancelledBox } from './DeliveryNote';
import { hasParts, NoRequest } from './OrderParts';
import type { PaymentsShown } from './OrderPayments';
import { staffPathFor } from './personPaths';
import { ProofPhotos } from './ProofPhotos';
import { CustomerFact, useAddressFact, useOwnGroup } from './RecordCells';
import type { OwnSource } from './RecordOwn';

/** What an order read says from 768: every fact in one card, always in view, and under it the tabs, the goods first. */
export type OrderFactsProps = {
  doc: OrderDoc;
  viewer: PageProps;
  /** Who the goods go to, and the live delivery where it is read (`OrderGoesTo`). */
  customer: OrderCustomer;
  note: Parameters<Parameters<typeof OrderGoesTo>[0]['children']>[1];
  mayOpenRequest: boolean;
  own: readonly OwnSource[];
  ownAct?: { words: string; onPress: () => void } | undefined;
  payments: PaymentsShown | null;
  /** The delivery's day as said, where a day is asked at all. */
  planned: string;
  dayAsked: boolean;
  /** Whether the order has anything to say of a delivery. */
  noteBlock: boolean;
  onMoveDay?: (() => void) | undefined;
  onMend?: ((field: 'carrier' | 'code') => void) | undefined;
  goods: ReactNode;
  history: ReactNode;
  tab: string;
  onTab: (tab: string) => void;
};

export function OrderFacts({
  doc,
  viewer,
  customer,
  note,
  mayOpenRequest,
  own,
  ownAct,
  payments,
  planned,
  dayAsked,
  noteBlock,
  onMoveDay,
  onMend,
  goods,
  history,
  tab,
  onTab,
}: OrderFactsProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const money = useMoney();
  const words = useStatusWords(viewer);
  const addressFact = useAddressFact();
  const ownGroup = useOwnGroup();
  const { record: order } = doc;
  const { request, outside } = order;
  const cancelled = order.state === 'cancelled';
  const parted = hasParts(order);
  const returned = (order.returns ?? []).reduce((sum, { lines }) => sum + lines.length, 0);
  const none = <NoRequest page={viewer} order={order} />;
  const done = order.state === 'fulfilled';
  const at = done ? note?.deliveredAt : undefined;
  const delivered = request !== null && at !== undefined;
  // the photo of a delivery the office marked is there only where its driver took one
  const marked = note?.markedBy !== undefined;
  const photographed = useLoad(
    ['delivery-photo', request?.id],
    () => viewer.api.getDeliveryPhoto(request!.id),
    viewer,
    { fresh: true, enabled: delivered && marked },
  );
  const proof = delivered && (!marked || (photographed.data?.photos.length ?? 0) > 0);
  const driver: Fact | false = request !== null &&
    outside === undefined && {
      key: 'driver',
      label: t('orders.driver'),
      value: (
        <PersonName name={request.driver.name} to={staffPathFor(viewer.user, request.driver.id)} />
      ),
    };
  // the live delivery's number with its badge, and when it was delivered or, where no day stands, the day it is for
  const sent: Fact | false = noteBlock &&
    outside === undefined &&
    (request !== null || !parted) && {
      key: 'note',
      label: t('orders.sentTitle'),
      ...(request === null
        ? { value: <Caption component="span">{none}</Caption> }
        : {
            children: (
              <Stack gap={2} align="flex-start">
                <Text component="span" size="sm">
                  <PersonName
                    name={request.number}
                    to={mayOpenRequest ? `/deliveries/${request.id}` : undefined}
                    whole
                  />
                </Text>
                {note && (
                  <StatusBadge
                    status={note.state}
                    word={words.of('request', note)}
                    stepColour={words.colourOf('request', note)}
                    stepIcon={words.iconOf('request', note)}
                  />
                )}
                {!dayAsked && (
                  <Caption>{t('orders.forDay', { day: shownDay(request.day, language) })}</Caption>
                )}
                {delivered && <Caption>{deliveredWords(t, note!, language, viewer.user)}</Caption>}
              </Stack>
            ),
          }),
    };
  const carried: (Fact | false)[] =
    outside === undefined
      ? []
      : outside.how === 'counter'
        ? [{ key: 'counter', label: t('orders.outside'), value: t('orders.outsideCounter') }]
        : [
            {
              key: 'carrier',
              label: t('orders.outsideCarrierName'),
              value: outside.carrier,
              ...(onMend && {
                act: {
                  words: t('orders.changeCarrier'),
                  onPress: () => onMend('carrier'),
                  pencil: true,
                },
              }),
            },
            // a code not there yet is said to whoever may add it, and to nobody else
            (outside.code !== undefined || !!onMend) && {
              key: 'code',
              label: t('orders.outsideCode'),
              value: outside.code ?? t('orders.noCode'),
              ...(onMend && {
                act: {
                  words: t('orders.changeCode'),
                  onPress: () => onMend('code'),
                  pencil: true,
                },
              }),
            },
          ];
  const paid = seesPrices(viewer.user);
  const groups: FactGroup[] = [
    {
      key: 'customer',
      facts: [
        {
          key: 'customer',
          full: true,
          label: t('orders.customer'),
          children: <CustomerFact page={viewer} customer={customer} />,
        },
      ],
    },
    {
      key: 'delivery',
      facts: [
        dayAsked && {
          key: 'day',
          label: t('orders.day'),
          value: shownDay(orderDayOf(order), language),
        },
        dayAsked && {
          key: 'deliverOn',
          // once delivered it is the day it was, under the delivery note's word
          label: t(done ? 'orders.noteDay' : 'orders.deliverOn'),
          value: at === undefined ? planned : dayOf(at, language),
          ...(onMoveDay && {
            act: { words: t('orders.moveDay'), onPress: onMoveDay, pencil: true },
          }),
        },
        driver,
        sent,
        ...carried,
        addressFact(customer),
        order.note !== undefined && {
          key: 'orderNote',
          wide: true,
          label: t('orders.note'),
          value: order.note,
        },
      ],
    },
    {
      key: 'parts',
      facts: [
        parted && {
          key: 'parts',
          full: true,
          label: t('orders.sentTitle'),
          children: (
            <Stack gap={0} w="100%">
              <DeliveredParts
                parts={order.delivered!}
                lines={order.lines}
                mayOpen={mayOpenRequest}
                // a live delivery of the rest has its own cells above
                rest={cancelled || request !== null ? null : <Caption>{none}</Caption>}
              />
            </Stack>
          ),
        },
      ],
    },
    ownGroup(own, ownAct),
    {
      key: 'money',
      facts: [
        paid &&
          order.total !== undefined && {
            key: 'total',
            label: t('orders.total'),
            value: money(order.total),
          },
        payments !== null && {
          key: 'payments',
          wide: true,
          label: t('payments.title'),
          children: (
            <Stack gap="xs" align="flex-start">
              <Text size="sm" fw="bold">
                {payments.summary}
              </Text>
              {payments.body}
            </Stack>
          ),
        },
      ],
    },
  ];
  const tabs: [PageTab, ...PageTab[]] = [
    {
      value: 'lines',
      label: t('orders.lines'),
      panel: (
        <Stack gap="md">
          {goods}
          {returned > 0 && (
            <SectionCard plain title={t('orders.customerReturn')}>
              <ReturnedLines page={viewer} order={order} />
            </SectionCard>
          )}
        </Stack>
      ),
    },
    ...(proof
      ? [
          {
            value: 'photos',
            label: t('orders.proofTitle'),
            panel: <ProofPhotos page={viewer} id={request.id} grid />,
          },
        ]
      : []),
    { value: 'history', label: t('history.title'), panel: history },
  ];
  return (
    <Stack gap="md">
      {cancelled && <OrderCancelledBox page={viewer} doc={doc} />}
      <RecordFacts groups={groups} />
      <PageTabs
        tabs={tabs}
        value={tabs.some(({ value }) => value === tab) ? tab : tabs[0].value}
        onChange={onTab}
      />
    </Stack>
  );
}
