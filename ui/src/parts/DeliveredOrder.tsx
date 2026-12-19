import { type DeliveredPart, type Language, type Order } from '@credo/shared';
import { numberOf } from '../number';
import { Anchor, Stack, Text } from '@mantine/core';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { MenuRow } from '../components/atoms/MenuRow';
import { dayOf, minuteOf, shownDay } from '../day';
import type { PageProps } from '../page';
import { customerCodeNow, useCodesNow } from '../codeNow';
import { useDelivery } from '../sees';
import { usePhone } from '../usePhone';
import { ContactBlock } from './CustomerContact';
import { deliveryPath } from './DayDeliveries';
import { CustomerBlock, ProofPhoto } from './OrderParts';
import { NAME_MARK, NamedIn } from '../components/atoms/PersonName';
import { customerPathFor, staffPathFor } from './personPaths';

/**
 * The customer of an order as its page draws them. A confirmed order's copy has its empty phone and address
 * filled on the screen from the customer's list (for whoever may see and change customers); a delivered one
 * draws the delivery's copy, which the press "Mark as delivered" fixed, for whoever may see deliveries; any
 * other the copy the order kept.
 */
export function OrderCustomer({
  page,
  order,
  seesDeliveries,
  inHead = false,
}: {
  page: PageProps;
  order: Order;
  seesDeliveries: boolean;
  /** The order's head draws the order's own copy of the customer: each of its lines the same here is left out. Left out, all are drawn. */
  inHead?: boolean;
}) {
  const aside = inHead ? order.customer : undefined;
  if (order.state === 'confirmed') {
    return <ContactBlock page={page} customer={order.customer} aside={aside} />;
  }
  if (order.state === 'fulfilled' && order.request && seesDeliveries) {
    return <DeliveredCustomer page={page} order={order} aside={aside} />;
  }
  return <KeptCustomer page={page} customer={order.customer} aside={aside} />;
}

/** A customer as the document kept them, their code as it is today. */
function KeptCustomer({
  page,
  customer,
  aside,
}: {
  page: PageProps;
  customer: Order['customer'];
  aside?: Order['customer'] | undefined;
}) {
  const codes = useCodesNow(page, ['customers']);
  return (
    <CustomerBlock
      customer={customer}
      code={customerCodeNow(codes, customer)}
      to={customerPathFor(page.user, customer)}
      aside={aside}
    />
  );
}

function DeliveredCustomer({
  page,
  order,
  aside,
}: {
  page: PageProps;
  order: Order;
  aside?: Order['customer'] | undefined;
}) {
  const { doc } = useDelivery(page, order.request!);
  const { customer } = doc?.record.state === 'delivered' ? doc.record : order;
  return <KeptCustomer page={page} customer={customer} aside={aside} />;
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
  const phone = usePhone();
  const delivery = useDelivery(page, order.request!).doc?.record;
  const at = delivery?.deliveredAt;
  if (!delivery || at === undefined) return <>{fallback}</>;
  const to = deliveryPath(delivery);
  return (
    <Stack gap="sm">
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
      <ProofPhoto page={page} id={delivery.id} bare />
      {phone ? (
        <MenuRow inset to={to} line={delivery.number}>
          {t('orders.sentTitle')}
        </MenuRow>
      ) : (
        <Anchor component={Link} to={to}>
          {delivery.number}
        </Anchor>
      )}
    </Stack>
  );
}

/**
 * The deliveries an order was delivered in, one row a part: its number (a link to the delivery, where its proof photo is, for
 * whoever may open deliveries), its day and its goods; then `rest`, what is true of the rest of the order.
 */
export function DeliveredParts({
  parts,
  mayOpen,
  rest,
}: {
  parts: readonly DeliveredPart[];
  mayOpen: boolean;
  rest: ReactNode;
}) {
  const { i18n } = useTranslation();
  const language = i18n.language as Language;
  const phone = usePhone();
  return (
    <Stack gap="sm">
      {parts.map((part) => {
        const goods = part.lines
          .map((line) => `${line.name} ${numberOf(line.quantity, language)} ${line.unit}`)
          .join(', ');
        const day = shownDay(part.day, language);
        if (!mayOpen) return <Text key={part.id}>{`${part.number} · ${day} · ${goods}`}</Text>;
        const to = `/deliveries/${part.id}`;
        return phone ? (
          <MenuRow key={part.id} inset to={to} line={`${day} · ${goods}`}>
            {part.number}
          </MenuRow>
        ) : (
          <Text key={part.id}>
            <Anchor component={Link} to={to}>
              {part.number}
            </Anchor>
            {` · ${day} · ${goods}`}
          </Text>
        );
      })}
      {rest}
    </Stack>
  );
}
