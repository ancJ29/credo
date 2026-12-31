import { useTranslation } from 'react-i18next';
import { type PhoneTickProps, PhoneTickSettings } from './PhoneTickSettings';

/** The paper slip, a section of Settings > Delivery notes: whether slips are printed and the shop's phone on them. */
export function SlipSettings(props: PhoneTickProps) {
  const { t } = useTranslation();
  const words = {
    title: t('slip.setting'),
    tick: t('slip.tick'),
    phone: t('slip.phone'),
    hint: t('slip.hint'),
  };
  return <PhoneTickSettings field="deliverySlip" words={words} {...props} />;
}
