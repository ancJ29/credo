import type { DeliveryRequest } from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { mayDrive } from '../nav';
import type { PageProps } from '../page';
import { carries } from '../sees';
import { usePhone } from '../usePhone';
import { deliveryPath } from './DayDeliveries';

/**
 * The one press from the page of a waiting delivery, or of the confirmed order that names it, to the driver's own page, so that the link
 * to the delivery is no dead end for the person it was given to; nobody else is drawn it.
 */
export function OpenToDeliver({
  page,
  request,
}: {
  page: PageProps;
  request: Pick<DeliveryRequest, 'id' | 'driver' | 'state'>;
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  const { user } = page;
  if (request.state !== 'waiting' || !mayDrive(user) || !carries(user, request)) return null;
  return (
    <ActionButton meaning="main" wide={phone} to={deliveryPath(request, true)}>
      {t('myDeliveries.open')}
    </ActionButton>
  );
}
