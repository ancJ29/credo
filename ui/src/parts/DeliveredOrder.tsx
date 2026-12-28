import {
  type DeliveredPart,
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
 * The customer of an order as its page draws them, on the card a delivery note has: the name, the whole address and the phone,
 * then the call (a phone alone) and the map. A confirmed order's copy has its empty phone and address filled on the screen from
 * the customer's list (for whoever may see and change customers); a delivered one draws the delivery's copy, which the press
 * "Mark as delivered" fixed, for whoever may see deliveries; any other the copy the order kept.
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
  const card = (customer: Order['customer']) => (
    <OrderCustomerCard page={page} customer={customer} />
  );
  if (order.state === 'confirmed') {
    return (
      <FilledCustomer page={page} customer={order.customer}>
        {card}
      </FilledCustomer>
    );
  }
  if (order.state === 'fulfilled' && order.request && seesDeliveries) {
    return <DeliveredCustomer page={page} order={order} />;
  }
  return card(order.customer);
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

function DeliveredCustomer({ page, order }: { page: PageProps; order: Order }) {
  const { doc } = useDelivery(page, order.request!);
  const { customer } = doc?.record.state === 'delivered' ? doc.record : order;
  return <OrderCustomerCard page={page} customer={customer} />;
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
