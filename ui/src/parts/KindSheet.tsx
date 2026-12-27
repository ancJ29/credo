import type { CustomField, Language } from '@credo/shared';
import { IconPencil } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Sheet, type SheetSection } from '../components/organisms/Sheet';
import { ICON_SIZES } from '../design-system/tokens';
import type { ListKind, Shown } from '../listSheet';
import { addressWithMap } from './OrderParts';
import { ownSection } from './ownFields';

/** What a kind's quick view asks of its list: the record's page, or the page opened for editing. */
export type KindAct = 'open' | 'edit';

/** What a kind's quick view holds: its sections over the record's cells and the words of its foot. A kind added to `LISTS` without an entry is a type error. */
const KINDS: Record<
  ListKind,
  {
    sections: (t: TFunction, record: Shown, prices: boolean, stockKept: boolean) => SheetSection[];
    open: 'staff.openFull' | 'parts.openPage';
  }
> = {
  customers: {
    sections: (t, record) => [
      {
        title: t('lists.customers.contacts'),
        fields: [{ label: t('person.phone'), value: record.phone }],
      },
      {
        title: t('lists.customers.address'),
        body: addressWithMap({ extra: record.own }),
        words: true,
      },
      { title: t('lists.customers.note'), body: record.note },
    ],
    open: 'staff.openFull',
  },
  products: {
    sections: (t, record, prices, stockKept) => [
      {
        // headed as the product's page heads it: by the right to see prices, with a price or none
        title: t(prices ? 'lists.products.unitPrice' : 'lists.columns.unit'),
        fields: [
          { label: t('lists.columns.unit'), value: record.unit },
          ...(prices && record.price !== undefined
            ? [
                {
                  label: t('lists.products.price'),
                  value: t('orders.money', { amount: record.price }),
                },
              ]
            : []),
        ],
      },
      ...(stockKept ? [{ title: t('lists.products.stock'), body: record.stocked }] : []),
      { title: t('lists.products.note'), body: record.note },
    ],
    open: 'parts.openPage',
  },
};

/** A customer's or a product's quick view over its list, drawn from the cells the list already holds, with no call of its own: the name, the code, "Sửa" for whoever may edit and, each only where it holds a value, a customer's phone, address and note, or a product's unit, price (with its đ), stock and note; at its foot the full page. */
export function KindSheet({
  kind,
  record,
  mayEdit,
  onClose,
  onAct,
  fields = [],
  prices = true,
  stockKept = true,
}: {
  kind: ListKind;
  record: Shown;
  mayEdit: boolean;
  onClose: () => void;
  onAct: (act: KindAct) => void;
  /** The company's own fields of the kind: the section after the others, one line each. */
  fields?: readonly CustomField[];
  /** Draw a product's price: off for a person who does not see prices. */
  prices?: boolean;
  /** Draw a product's stock: off where the company manages no inventory. */
  stockKept?: boolean;
}) {
  const { t, i18n } = useTranslation();
  return (
    <Sheet
      opened
      onClose={onClose}
      title={record.name!}
      line={record.code}
      acts={
        mayEdit
          ? [
              {
                label: t('person.edit'),
                icon: <IconPencil size={ICON_SIZES.button} />,
                onClick: () => onAct('edit'),
              },
            ]
          : []
      }
      sections={[
        ...KINDS[kind].sections(t, record, prices, stockKept),
        ...ownSection(t('person.ownFields'), fields, record.own, i18n.language as Language),
      ]}
      foot={{
        main: {
          label: t(KINDS[kind].open),
          onClick: () => onAct('open'),
        },
      }}
    />
  );
}
