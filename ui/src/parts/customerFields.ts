import { phoneShown } from '@credo/shared';
import type { TFunction } from 'i18next';
import type { SheetSection } from '../components/organisms/Sheet';
import { textIn } from '../listSheet';
import { addressWithMap } from './OrderParts';

/** The customer as both quick views say them: the code, the phone, then the address across the whole width. */
export function customerFields(
  t: TFunction,
  code: string | undefined,
  customer: { extra: Record<string, unknown> },
): NonNullable<SheetSection['fields']> {
  const phone = textIn(customer.extra['phone']);
  return [
    { label: t('lists.columns.code'), value: code },
    { label: t('lists.columns.phone'), value: phone && phoneShown(phone) },
    { label: t('lists.columns.address'), value: addressWithMap(customer), whole: true },
  ];
}
