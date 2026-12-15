import { type Language, type Order } from '@credo/shared';
import { Anchor, Stack, Text } from '@mantine/core';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { MenuRow } from '../components/atoms/MenuRow';
import { dayOf, minuteOf } from '../day';
import type { PageProps } from '../page';
import { useCodesNow } from '../codeNow';
import { useDelivery } from '../sees';
import { usePhone } from '../usePhone';
import { ContactBlock } from './CustomerContact';
import { deliveryPath } from './DayDeliveries';
import { CustomerBlock, ProofPhoto } from './OrderParts';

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
}: {
  page: PageProps;
  order: Order;
  seesDeliveries: boolean;
}) {
  if (order.state === 'confirmed') return <ContactBlock page={page} customer={order.customer} />;
  if (order.state === 'fulfilled' && order.request && seesDeliveries) {
    return <DeliveredCustomer page={page} order={order} />;
  }
  return <KeptCustomer page={page} customer={order.customer} />;
}

/** A customer as the document kept them, their code as it is today. */
function KeptCustomer({ page, customer }: { page: PageProps; customer: Order['customer'] }) {
  const codes = useCodesNow(page, ['customers']);
  return <CustomerBlock customer={customer} code={codes('customers', customer)} />;
}

function DeliveredCustomer({ page, order }: { page: PageProps; order: Order }) {
  const { doc } = useDelivery(page, order.request!);
  const { customer } = doc?.record.state === 'delivered' ? doc.record : order;
  return <KeptCustomer page={page} customer={customer} />;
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
        {t('orders.deliveredBy', {
          name: delivery.driver.name,
          time: minuteOf(at, language),
          day: dayOf(at, language),
        })}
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
