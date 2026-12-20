import { normalisePhone, type OrderCustomer } from '@credo/shared';
import { IconMapPin, IconPhone } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { ICON_SIZES } from '../design-system/tokens';
import { textIn } from '../listSheet';
import { mapTarget, mapUrlOf } from './OrderParts';
import classes from './CallAndMap.module.css';

/** How a driver reaches a customer: "Gọi" to their phone and "Bản đồ" to their address, side by side, each pressed off where the customer holds none. The one home of the two presses, on the delivery's page and on the driver's home. */
export function CallAndMap({ customer }: { customer: OrderCustomer }) {
  const { t } = useTranslation();
  const number = textIn(customer.extra['phone']);
  const target = mapTarget(mapUrlOf({ customer }), textIn(customer.extra['address']));
  return (
    <div className={classes.pair}>
      <ActionButton
        meaning="other"
        wide
        icon={<IconPhone size={ICON_SIZES.button} />}
        disabled={number === ''}
        {...(number === '' ? {} : { href: `tel:${normalisePhone(number)}` })}
      >
        {t('myDeliveries.call')}
      </ActionButton>
      <ActionButton
        meaning="other"
        wide
        icon={<IconMapPin size={ICON_SIZES.button} />}
        disabled={target === ''}
        {...(target === '' ? {} : { href: target })}
      >
        {t('myDeliveries.mapButton')}
      </ActionButton>
    </div>
  );
}
