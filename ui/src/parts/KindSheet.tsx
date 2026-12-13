import { IconPencil } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Sheet } from '../components/organisms/Sheet';
import { ICON_SIZES } from '../design-system/tokens';
import type { ListKind, Shown } from '../listSheet';

/** What a kind's quick view asks of its list: the record's page, or the page opened for editing. */
export type KindAct = 'open' | 'edit';

/** A customer's or a product's quick view over its list, drawn from the cells the list already holds, with no call of its own: the name, the code, "Sửa" for whoever may edit and, each only where it holds a value, a customer's phone, address and note, or a product's unit, price (with its đ), stock and note; at its foot the full page. */
export function KindSheet({
  kind,
  record,
  mayEdit,
  onClose,
  onAct,
}: {
  kind: ListKind;
  record: Shown;
  mayEdit: boolean;
  onClose: () => void;
  onAct: (act: KindAct) => void;
}) {
  const { t } = useTranslation();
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
      sections={
        kind === 'customers'
          ? [
              {
                title: t('lists.customers.contacts'),
                fields: [{ label: t('person.phone'), value: record.phone }],
              },
              { title: t('lists.customers.address'), body: record.address },
              { title: t('lists.customers.note'), body: record.note },
            ]
          : [
              {
                title: t('lists.products.unitPrice'),
                fields: [
                  { label: t('lists.columns.unit'), value: record.unit },
                  {
                    label: t('lists.columns.price'),
                    value: t('orders.money', { amount: record.price }),
                  },
                ],
              },
              {
                title: t('lists.products.stock'),
                fields: [{ label: t('lists.columns.stocked'), value: record.stocked }],
              },
              { title: t('lists.products.note'), body: record.note },
            ]
      }
      foot={{
        main: {
          label: t(kind === 'customers' ? 'staff.openFull' : 'parts.openPage'),
          onClick: () => onAct('open'),
        },
      }}
    />
  );
}
