import { type Language, type Order, picksShown } from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { Caption } from '../components/atoms/Caption';
import { numberOf } from '../number';

/** Under an order's goods, what the customer went without of a shortage, by product and, where it has sizes, by size.
 * Nothing for an order that gave up nothing. */
export function GivenUp({ order }: { order: Order }) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  if (!order.givenUp?.length) return null;
  const list = order.givenUp
    .map(({ code, picks, quantity, unit }) =>
      picks
        ? `${code}, ${picksShown(picks, language).join(' · ')}`
        : `${code}, ${numberOf(quantity, i18n.language)} ${unit}`,
    )
    .join('; ');
  return <Caption>{t('orders.givenUp', { list })}</Caption>;
}
