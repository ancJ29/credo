import { type Language, type Order } from '@credo/shared';
import { Anchor, Stack, Text } from '@mantine/core';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { MenuRow } from '../components/atoms/MenuRow';
import { dayOf, minuteOf } from '../day';
import { type PageProps, useLoad } from '../page';
import { usePhone } from '../usePhone';
import { ContactBlock } from './CustomerContact';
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
  return <CustomerBlock customer={order.customer} />;
}

function DeliveredCustomer({ page, order }: { page: PageProps; order: Order }) {
  const { request } = order;
  const loaded = useLoad(
    ['delivery', request!.day, request!.id],
    () => page.api.getDelivery(request!.day, request!.id),
    page,
  );
  return <CustomerBlock customer={loaded.data?.request.customer ?? order.customer} />;
}

/**
 * What the request row of a delivered order says without another press: who delivered it and when, the
 * photo, then the link to the delivery. While the delivery is not read (or its read failed) the row says
 * what it says today, `fallback`. A delivery with no time kept says the name alone.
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
  const { request } = order;
  const loaded = useLoad(
    ['delivery', request!.day, request!.id],
    () => page.api.getDelivery(request!.day, request!.id),
    page,
  );
  const delivery = loaded.data?.request;
  if (!delivery) return <>{fallback}</>;
  const at = delivery.deliveredAt;
  const to = `/deliveries/${delivery.day}/${delivery.id}`;
  return (
    <Stack gap="sm">
      <Text>
        {at === undefined
          ? t('orders.deliveredByOnly', { name: delivery.driver.name })
          : t('orders.deliveredBy', {
              name: delivery.driver.name,
              time: minuteOf(at, language),
              day: dayOf(at, language),
            })}
      </Text>
      <ProofPhoto page={page} day={delivery.day} id={delivery.id} bare />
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
