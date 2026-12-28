import type { CustomField, ProductDoc } from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldLabel } from '../components/atoms/FieldLabel';
import { RecordFacts } from '../components/organisms/RecordFacts';
import { textIn } from '../listSheet';
import { useMoney } from '../number';
import { useOwnGroup } from './RecordCells';

/** A product read from 768, in one card: the unit and the price (for whoever sees prices), the stock across the card's
 * width, the company's own fields and the note. The name and the code are the head's. */
export function ProductFacts({
  product,
  fields,
  prices,
  pricesRequired,
  stockKept,
  stock,
}: {
  product: ProductDoc['record'];
  /** The company's own fields of its products. */
  fields: readonly CustomField[];
  prices: boolean;
  pricesRequired: boolean;
  stockKept: boolean;
  /** The product's figures and their acts, drawn where its stock is kept. */
  stock: ReactNode;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const ownGroup = useOwnGroup();
  const note = textIn(product.extra['note']);
  return (
    <RecordFacts
      groups={[
        {
          key: 'unitPrice',
          facts: [
            { key: 'unit', label: t('lists.columns.unit'), value: product.unit },
            prices &&
              (product.price !== undefined || pricesRequired) && {
                key: 'price',
                label: t('lists.products.price'),
                value:
                  product.price === undefined ? t('lists.products.noPrice') : money(product.price),
              },
          ],
        },
        {
          key: 'stock',
          facts: [
            stockKept && {
              key: 'stock',
              full: true,
              node: (
                <Stack gap={2}>
                  <FieldLabel>{t('lists.products.stock')}</FieldLabel>
                  {product.stocked ? stock : <Text size="sm">{t('lists.no')}</Text>}
                </Stack>
              ),
            },
          ],
        },
        ownGroup([{ fields, extra: product.extra }]),
        {
          key: 'note',
          facts: [
            note !== '' && {
              key: 'note',
              wide: true,
              label: t('lists.products.note'),
              value: note,
            },
          ],
        },
      ]}
    />
  );
}
