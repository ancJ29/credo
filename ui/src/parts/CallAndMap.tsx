import { normalisePhone, type OrderCustomer } from '@credo/shared';
import { IconMapPin, IconPhone } from '@tabler/icons-react';
import { Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { ICON_SIZES, TYPE } from '../design-system/tokens';
import { textIn } from '../listSheet';
import { mapTarget, mapUrlOf } from './OrderParts';
import classes from './CallAndMap.module.css';

/** How a driver reaches a customer: "Gọi" to their phone and "Bản đồ" to their address, side by side, one alone where the
 * customer holds one; where they hold neither, one line says so, with "Thêm" beside it for whoever may add them (`onAdd`
 * opens the page's window). The one home of the two presses, on the delivery's page and on the driver's home. */
export function CallAndMap({ customer, onAdd }: { customer: OrderCustomer; onAdd?: () => void }) {
  const { t } = useTranslation();
  const number = textIn(customer.extra['phone']);
  const target = mapTarget(mapUrlOf({ customer }), textIn(customer.extra['address']));
  if (number === '' && target === '')
    return (
      <div className={classes.none}>
        <Text {...TYPE.caption}>{t('contact.none')}</Text>
        {onAdd && (
          <ActionButton meaning="other" onClick={onAdd}>
            {t('contact.add')}
          </ActionButton>
        )}
      </div>
    );
  return (
    <div
      className={number !== '' && target !== '' ? classes.pair : `${classes.pair} ${classes.one}`}
    >
      {number !== '' && (
        <ActionButton
          meaning="other"
          wide
          icon={<IconPhone size={ICON_SIZES.button} />}
          href={`tel:${normalisePhone(number)}`}
        >
          {t('myDeliveries.call')}
        </ActionButton>
      )}
      {target !== '' && (
        <ActionButton
          meaning="other"
          wide
          icon={<IconMapPin size={ICON_SIZES.button} />}
          href={target}
        >
          {t('myDeliveries.mapButton')}
        </ActionButton>
      )}
    </div>
  );
}
