import { type DeliveredPart, type Language, type Order } from '@credo/shared';
import { numberOf } from '../number';
import { Stack, Text } from '@mantine/core';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { MenuRow } from '../components/atoms/MenuRow';
import { dayOf, minuteOf, shownDay } from '../day';
import type { PageProps } from '../page';
import { textIn } from '../listSheet';
import { customerCodeNow, useCodesNow } from '../codeNow';
import { useDelivery } from '../sees';
import { ContactBlock } from './CustomerContact';
import { deliveryPath } from './DayDeliveries';
import { CustomerBlock } from './OrderParts';
import { ProofPhotos } from './ProofPhotos';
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
  labelled = false,
  headed = false,
}: {
  page: PageProps;
  order: Order;
  seesDeliveries: boolean;
  /** The customer, the phone and the address as labelled rows (the order's information tab). Left out, the plain block. */
  labelled?: boolean;
  /** With `labelled`: the page's head draws the order's customer (name, phone and address), so the rows hold only what it lacks. */
  headed?: boolean;
}) {
  const said = headed
    ? {
        phone: textIn(order.customer.extra['phone']),
        address: textIn(order.customer.extra['address']),
      }
    : undefined;
  if (order.state === 'confirmed') {
    return <ContactBlock page={page} customer={order.customer} labelled={labelled} headed={said} />;
  }
  if (order.state === 'fulfilled' && order.request && seesDeliveries) {
    return <DeliveredCustomer page={page} order={order} labelled={labelled} headed={said} />;
  }
  return <KeptCustomer page={page} customer={order.customer} labelled={labelled} headed={said} />;
}

/** A customer as the document kept them, their code as it is today. */
function KeptCustomer({
  page,
  customer,
  labelled,
  headed,
}: {
  page: PageProps;
  customer: Order['customer'];
  labelled: boolean;
  headed: { phone: string; address: string } | undefined;
}) {
  const codes = useCodesNow(page, ['customers']);
  return (
    <CustomerBlock
      customer={customer}
      code={customerCodeNow(codes, customer)}
      to={customerPathFor(page.user, customer)}
      labelled={labelled}
      headed={headed}
    />
  );
}

function DeliveredCustomer({
  page,
  order,
  labelled,
  headed,
}: {
  page: PageProps;
  order: Order;
  labelled: boolean;
  headed: { phone: string; address: string } | undefined;
}) {
  const { doc } = useDelivery(page, order.request!);
  const { customer } = doc?.record.state === 'delivered' ? doc.record : order;
  return <KeptCustomer page={page} customer={customer} labelled={labelled} headed={headed} />;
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
          <ProofPhotos page={page} id={delivery.id} />
        </>
      )}
      <MenuRow inset to={to} line={delivery.number}>
        {t('orders.sentTitle')}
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
  mayOpen,
  rest,
}: {
  parts: readonly DeliveredPart[];
  mayOpen: boolean;
  rest: ReactNode;
}) {
  const { i18n } = useTranslation();
  const language = i18n.language as Language;
  return (
    <Stack gap="sm">
      {parts.map((part) => {
        const goods = part.lines
          .map((line) => `${line.name} ${numberOf(line.quantity, language)} ${line.unit}`)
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
