import { useTranslation } from 'react-i18next';
import { Caption } from '../components/atoms/Caption';

/** The line under a customer's address whose point a delivery photo gave. */
export function PhotoPlaceLine() {
  const { t } = useTranslation();
  return <Caption component="div">{t('places.fromPhoto')}</Caption>;
}
