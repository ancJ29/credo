import type { Employee, EmployeeDoc, SavedEmployee } from '@credo/shared';
import { IconLock, IconLockOpen } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../components/organisms/Dialog';
import { ICON_SIZES } from '../design-system/tokens';
import type { PageProps } from '../page';
import { useMayDeliver } from '../sees';
import { personLine, spokenName } from '../staffNames';
import { useSave } from '../useSave';

/** Switching a person off, or back on, behind a confirm in a dialog, worded by the state they are in: off is the staff's one way out, so its last press is the danger, with no reason asked and the record, orders and history kept; back on is the same check with their old password. A newer record says so and the next press goes over it. */
export function SwitchOffDialog({
  page,
  person,
  version,
  back,
  onClose,
  onDone,
  onConflict,
}: {
  page: PageProps;
  person: Pick<Employee, 'id' | 'name' | 'code' | 'shortName'>;
  version: string;
  /** Whether the person has left, so the dialog brings them back. */
  back: boolean;
  onClose: () => void;
  onDone: (doc: SavedEmployee) => void;
  onConflict: (theirs: EmployeeDoc) => void;
}) {
  const { t } = useTranslation();
  const name = spokenName(person);
  const delivers = useMayDeliver(page, person.id);
  const { busy, outcome, run } = useSave<EmployeeDoc>(page);
  const failed = back ? 'person.restoreFailed' : 'person.archiveFailed';

  async function confirm() {
    const done = await run(
      async () =>
        back
          ? await page.api.restoreEmployee(person.id, version)
          : await page.api.archiveEmployee(person.id, version),
      (theirs) => onConflict(theirs!),
    );
    if (!done) return;
    onDone(done.doc);
    onClose();
  }

  return (
    <Dialog
      opened
      onClose={onClose}
      sheet
      title={t(back ? 'person.switchOnTitle' : 'person.switchOffTitle')}
      subject={personLine(person)}
      problem={
        outcome ? t(outcome.kind === 'conflict' ? 'person.dialogConflict' : failed) : undefined
      }
      acts={{
        main: {
          label: t(back ? 'person.switchOnConfirm' : 'person.switchOffConfirm'),
          onClick: () => void confirm(),
          busy,
        },
        others: [{ label: t('parts.cancel'), onClick: onClose }],
        danger: !back,
      }}
      confirm={
        back
          ? {
              tone: 'success',
              icon: <IconLockOpen size={ICON_SIZES.mark} />,
              lines: [t('person.switchOnSignIn', { name })],
            }
          : {
              tone: 'danger',
              icon: <IconLock size={ICON_SIZES.mark} />,
              lines: [
                t('person.switchOffSignOut', { name }),
                ...(delivers ? [t('person.stillWaiting', { name })] : []),
              ],
            }
      }
    />
  );
}
