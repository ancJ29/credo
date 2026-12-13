import type { DeliveryRequest } from '@credo/shared';
import { can } from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { type PageProps, useLoad } from '../page';
import { usePhone } from '../usePhone';

/** Whether the person is a driver who may open "My deliveries": allowed to deliver, and not the root, which holds no employee. */
export const mayDrive = (user: PageProps['user']) =>
  !user.root && can(user, 'deliveries.canDeliver');

/**
 * The one press from the office's page of a waiting delivery to the driver's own page, so that the link
 * to the delivery is no dead end for the person it was given to. The app does not hold its own user's id, so
 * it asks "My deliveries" of the delivery's own day whether this delivery is among them; for anyone else nothing is read.
 */
export function OpenToDeliver({ page, request }: { page: PageProps; request: DeliveryRequest }) {
  if (request.state !== 'waiting' || !mayDrive(page.user)) return null;
  return <Ask page={page} request={request} />;
}

function Ask({ page, request }: { page: PageProps; request: DeliveryRequest }) {
  const { t } = useTranslation();
  const phone = usePhone();
  const day = request.day;
  const loaded = useLoad(['my-deliveries', day], () => page.api.myDeliveries(day), page);
  if (!loaded.data?.some((one) => one.id === request.id)) return null;
  return (
    <ActionButton meaning="main" wide={phone} to={`/my-deliveries/${request.day}/${request.id}`}>
      {t('myDeliveries.open')}
    </ActionButton>
  );
}
