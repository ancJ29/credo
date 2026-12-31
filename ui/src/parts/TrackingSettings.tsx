import { useTranslation } from 'react-i18next';
import { type PhoneTickProps, PhoneTickSettings } from './PhoneTickSettings';

/** The customers' link, a section of Settings > Orders: whether customers follow their orders by a link and the phone
 * they call. */
export function TrackingSettings(props: PhoneTickProps) {
  const { t } = useTranslation();
  const words = { title: t('track.setting'), tick: t('track.tick'), phone: t('track.phone') };
  return <PhoneTickSettings field="customerTracking" words={words} {...props} />;
}
