import { IconPencil } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Sheet } from '../components/organisms/Sheet';
import { ICON_SIZES } from '../design-system/tokens';
import type { Shown } from '../listSheet';

/** What a kind's quick view asks of its list: the record's page, or the page opened for editing. */
export type KindAct = 'open' | 'edit';

/** A customer's quick view over the customers' list, drawn from the cells the list already holds, with no call of its own: their name, their code, "Sửa" for whoever may edit, their phone, address and note (each only where it holds a value) and at its foot the full page. */
export function KindSheet({
  record,
  mayEdit,
  onClose,
  onAct,
}: {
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
      sections={[
        {
          title: t('lists.customers.contacts'),
          fields: [{ label: t('person.phone'), value: record.phone }],
        },
        { title: t('lists.customers.address'), body: record.address },
        { title: t('lists.customers.note'), body: record.note },
      ]}
      foot={{ main: { label: t('staff.openFull'), onClick: () => onAct('open') } }}
    />
  );
}
