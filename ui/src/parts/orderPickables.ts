import { type Customer, phoneShown, type Product } from '@credo/shared';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { textIn } from '../listSheet';
import { useMoney } from '../number';
import { byLetters } from '../order';
import type { Pickable } from './RecordPicker';

/** What an order's boxes offer customers and products by: each one's line, and the words it is found by, a customer by name and phone alone. */
export function usePickables(customers: Customer[], products: Product[], prices: boolean) {
  const { t } = useTranslation();
  const money = useMoney();
  // Each list's lines are made once for the list, never at a key typed: a company may hold ten thousand of each.
  const pickableCustomers = useMemo(
    () =>
      customers
        .map((one): Pickable => {
          const phoneText = phoneShown(textIn(one.extra['phone']));
          return {
            id: one.id,
            name: one.name,
            code: one.code,
            line: [phoneText, one.code].filter(Boolean).join(' · '),
            words: [one.name, phoneText],
            phone: phoneText,
          };
        })

        // A to Z, as Vietnamese orders its letters
        .toSorted((a, b) => byLetters(a.name, b.name)),
    [customers],
  );
  const pickableProducts = useMemo(
    () =>
      products.map((one): Pickable => ({
        id: one.id,
        name: one.name,
        code: one.code,
        // the code alone; a price says what it is for
        line:
          prices && one.price !== undefined
            ? `${t('lists.products.priceLine', { price: money(one.price), unit: one.unit })} · ${one.code}`
            : one.code,
        words: [one.name, one.code, one.unit],
        phone: '',
      })),
    [products, t, money, prices],
  );
  return { pickableCustomers, pickableProducts };
}
