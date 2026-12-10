import { IconTrash } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import type { DeleteResult } from '../api';
import { Dialog } from '../components/organisms/Dialog';
import { ICON_SIZES } from '../design-system/tokens';
import type { ListKind } from '../listSheet';
import type { PageProps } from '../page';
import { useSave } from '../useSave';

/** Deleting a customer or a product for good, behind one confirm that names the record and says it cannot be undone and that orders already made keep what they were made with: a bottom sheet on a phone, a centred dialog from 768, the red press last. A newer record says so and the next press goes over it; a refusal and a failure are said in words and the record stays. */
export function DeleteRecordDialog({
  page,
  kind,
  name,
  code,
  remove,
  onClose,
  onDeleted,
  onConflict,
}: {
  page: PageProps;
  kind: ListKind;
  name: string;
  code: string;
  /** The call that deletes, over the version the page read. */
  remove: () => Promise<DeleteResult>;
  onClose: () => void;
  onDeleted: () => void;
  onConflict: () => void;
}) {
  const { t } = useTranslation();
  const { busy, outcome, run } = useSave<null>(page);

  async function confirm() {
    const done = await run(async () => {
      const result = await remove();
      if (result.kind === 'conflict') onConflict();
      return result;
    });
    if (done) onDeleted();
  }

  const problem =
    outcome === null
      ? undefined
      : outcome.kind === 'conflict'
        ? t('lists.deleteConflict')
        : t(`lists.${kind}.${outcome.kind === 'forbidden' ? 'deleteForbidden' : 'deleteFailed'}`);

  return (
    <Dialog
      opened
      sheet
      onClose={onClose}
      title={t('lists.deleteTitle', { name })}
      subject={code}
      problem={problem}
      acts={{
        main: { label: t('lists.deleteConfirm'), onClick: () => void confirm(), busy },
        others: [{ label: t('parts.cancel'), onClick: onClose }],
        danger: true,
      }}
      confirm={{
        tone: 'danger',
        icon: <IconTrash size={ICON_SIZES.mark} />,
        lines: [t('lists.deleteText')],
      }}
    />
  );
}
