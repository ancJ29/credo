import {
  type DeliveredPart,
  type DeliveryRequest,
  isWalkIn,
  type Language,
  type Order,
  type OrderLine,
  picksShown,
} from '@credo/shared';
import { numberOf } from '../number';
import { Stack, Text } from '@mantine/core';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { MenuRow } from '../components/atoms/MenuRow';
import { dayOf, minuteOf, shownDay } from '../day';
import type { PageProps } from '../page';
import { textIn } from '../listSheet';
import { useDelivery } from '../sees';
import { CallAndMap } from './CallAndMap';
import { FilledCustomer } from './CustomerContact';
import { deliveryPath } from './DayDeliveries';
import { CustomerCard } from './DeliveryNote';
import { ProofPhotos } from './ProofPhotos';
import { NAME_MARK, NamedIn } from '../components/atoms/PersonName';
import { staffPathFor } from './personPaths';

/**
 * The order's live delivery as read, given to `children`, for whoever may see deliveries (`sees`). None for anyone else
 * (nothing is then read), for an order with no live delivery, while it is not read or its read failed, and where the day held
 * is out of date: it has the delivery as cancelled, or as still waiting under a delivered order.
 */
export function LiveNote({
  page,
  order,
  sees,
  children,
}: {
  page: PageProps | undefined;
  order: Order;
  sees: boolean;
  children: (note: DeliveryRequest | undefined) => ReactNode;
}) {
  if (!page || !sees || !order.request) return <>{children(undefined)}</>;
  return <ReadNote page={page} order={order} request={order.request} children={children} />;
}

function ReadNote({
  page,
  order,
  request,
  children,
}: {
  page: PageProps;
  order: Order;
  request: NonNullable<Order['request']>;
  children: (note: DeliveryRequest | undefined) => ReactNode;
}) {
  const note = useDelivery(page, request).doc?.record;
  const old =
    note?.state === 'cancelled' || (order.state === 'fulfilled' && note?.state === 'waiting');
  return <>{children(old ? undefined : note)}</>;
}

/**
 * The customer of an order as its page draws them, on the card a delivery note has: the name, the whole address and the phone,
 * then the call (a phone alone) and the map. While the order has a live delivery, or was delivered in one, this is the
 * delivery's customer, where the goods go, for whoever may see deliveries; else the copy the order kept. As on the delivery's
 * own page, the empty phone and address of a waiting delivery, or of a confirmed order with none read, are filled on the
 * screen from the customer's list (for whoever may see and change customers).
 */
export function OrderCustomer({
  page,
  order,
  seesDeliveries,
}: {
  page: PageProps;
  order: Order;
  seesDeliveries: boolean;
}) {
  return (
    <OrderGoesTo page={page} order={order} sees={seesDeliveries}>
      {(customer) => <OrderCustomerCard page={page} customer={customer} />}
    </OrderGoesTo>
  );
}

/** Who the goods go to, as `OrderCustomer` says it, and the live delivery where it is read, given to `children`: the one
 * home of which copy of the customer an order's page draws. */
export function OrderGoesTo({
  page,
  order,
  sees,
  children,
}: {
  page: PageProps;
  order: Order;
  sees: boolean;
  children: (customer: Order['customer'], note: DeliveryRequest | undefined) => ReactNode;
}) {
  return (
    <LiveNote page={page} order={order} sees={sees}>
      {(note) => {
        const customer = note?.customer ?? order.customer;
        const filled = note ? note.state === 'waiting' : order.state === 'confirmed';
        return filled ? (
          <FilledCustomer page={page} customer={customer}>
            {(one) => children(one, note)}
          </FilledCustomer>
        ) : (
          children(customer, note)
        );
      }}
    </LiveNote>
  );
}

function OrderCustomerCard({ page, customer }: { page: PageProps; customer: Order['customer'] }) {
  // a buyer at the counter who left neither is said in one line, with nothing missing
  const reached = [customer.extra['phone'], customer.extra['address']].some(
    (one) => textIn(one) !== '',
  );
  return (
    <CustomerCard
      page={page}
      customer={customer}
      acts={
        isWalkIn(customer) && !reached ? null : <CallAndMap customer={customer} callOnPhoneAlone />
      }
    />
  );
}

/**
 * What the request row of a delivered order says without another press: who delivered it and when, the
 * photo, then the link to the delivery. While the delivery is not read, its read failed, or the day held is
 * from before the delivery, the row says what it says today, `fallback`.
 */
export function DeliveredBody({
  page,
  order,
  fallback,
}: {
  page: PageProps;
  order: Order;
  fallback: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const delivery = useDelivery(page, order.request!).doc?.record;
  const at = delivery?.deliveredAt;
  if (!delivery || at === undefined) return <>{fallback}</>;
  const to = deliveryPath(delivery);
  return (
    <Stack gap="sm">
      {delivery.markedBy ? (
        <>
          <Text>
            <NamedIn
              quiet
              sentence={t('orders.markedDelivered', {
                name: NAME_MARK,
                time: minuteOf(at, language),
                day: dayOf(at, language),
              })}
              name={delivery.markedBy.name}
              to={
                delivery.markedBy.id === null
                  ? undefined
                  : staffPathFor(page.user, delivery.markedBy.id)
              }
            />
          </Text>
          {/* what its driver photographed after the office marked it */}
          <ProofPhotos page={page} id={delivery.id} grid />
        </>
      ) : (
        <>
          <Text>
            <NamedIn
              sentence={t('orders.deliveredBy', {
                name: NAME_MARK,
                time: minuteOf(at, language),
                day: dayOf(at, language),
              })}
              name={delivery.driver.name}
              to={staffPathFor(page.user, delivery.driver.id)}
            />
          </Text>
          <ProofPhotos page={page} id={delivery.id} grid />
        </>
      )}
      <MenuRow inset to={to}>
        {delivery.number}
      </MenuRow>
    </Stack>
  );
}

/**
 * The deliveries an order was delivered in, one row a part: its number (a link to the delivery, where its proof photo is, for
 * whoever may open deliveries), its day and its goods; then `rest`, what is true of the rest of the order.
 */
export function DeliveredParts({
  parts,
  lines = [],
  mayOpen,
  rest,
}: {
  parts: readonly DeliveredPart[];
  /** The order's own lines: a part's colours read in their line's order. */
  lines?: readonly OrderLine[];
  mayOpen: boolean;
  rest: ReactNode;
}) {
  const { i18n } = useTranslation();
  const language = i18n.language as Language;
  return (
    <Stack gap="sm">
      {parts.map((part) => {
        const goods = part.lines
          .map((line) => {
            const said = `${line.name} ${numberOf(line.quantity, language)} ${line.unit}`;
            if (!line.picks) return said;
            const ordered = lines.find((one) => one.productId === line.productId)?.picks?.cells;
            return `${said} (${picksShown(line.picks, language, ordered).join(' · ')})`;
          })
          .join(', ');
        const day = shownDay(part.day, language);
        if (!mayOpen) return <Text key={part.id}>{`${part.number} · ${day} · ${goods}`}</Text>;
        const to = `/deliveries/${part.id}`;
        return (
          <MenuRow key={part.id} inset to={to} line={`${day} · ${goods}`}>
            {part.number}
          </MenuRow>
        );
      })}
      {rest}
    </Stack>
  );
}
