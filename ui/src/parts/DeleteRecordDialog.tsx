import { IconTrash } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import type { CopyMoved } from '@credo/shared';
import type { DeleteRecordResult } from '../api';
import { Dialog } from '../components/organisms/Dialog';
import { ICON_SIZES } from '../design-system/tokens';
import type { ListKind } from '../listSheet';
import type { PageProps } from '../page';
import { useSave } from '../useSave';

/** Deleting a customer or a product for good, behind one confirm that names the record and says it cannot be undone and that orders already made keep what they were made with: a bottom sheet on a phone, a centred dialog from 768, the red press last. A newer record says so and the next press goes over it; a refusal and a failure are said in words and the record stays. */
export function DeleteRecordDialog<Doc>({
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
  remove: () => Promise<DeleteRecordResult<Doc>>;
  onClose: () => void;
  /** The record is gone: how its list moved, or null where someone had deleted it first. */
  onDeleted: (moved: CopyMoved | null) => void;
  /** A newer record stands in the way: the page takes it, and the next press goes over it. */
  onConflict: (theirs: Doc) => void;
}) {
  const { t } = useTranslation();
  const { busy, outcome, run } = useSave<Doc>(page);

  async function confirm() {
    const done = await run(async () => {
      const result = await remove();
      if (result.kind === 'conflict') onConflict(result.current);
      return result;
    });
    if (done) onDeleted(done.copy);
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
        main: { label: t(`lists.${kind}.delete`), onClick: () => void confirm(), busy },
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
