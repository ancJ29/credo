import type { Employee, EmployeeDoc } from '@credo/shared';
import { IconLock, IconLockOpen } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../components/organisms/Dialog';
import { ICON_SIZES } from '../design-system/tokens';
import { type PageProps, refusal } from '../page';
import { personLine, spokenName } from '../staffNames';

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
  onDone: (doc: EmployeeDoc) => void;
  onConflict: () => void;
}) {
  const { t } = useTranslation();
  const name = spokenName(person);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function confirm() {
    setProblem(null);
    setBusy(true);
    try {
      const result = back
        ? await page.api.restoreEmployee(person.id, version)
        : await page.api.archiveEmployee(person.id, version);
      if (result.kind === 'conflict') {
        setProblem(t('person.dialogConflict'));
        onConflict();
      } else {
        onDone(result.doc);
        onClose();
        return;
      }
    } catch (error) {
      refusal(error, page);
      setProblem(t(back ? 'person.restoreFailed' : 'person.archiveFailed'));
    }
    setBusy(false);
  }

  return (
    <Dialog
      opened
      onClose={onClose}
      sheet
      title={t(back ? 'person.switchOnTitle' : 'person.switchOffTitle')}
      subject={personLine(person)}
      problem={problem ?? undefined}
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
              lines: [t('person.switchOnSignIn', { name }), t('person.switchOnKept')],
            }
          : {
              tone: 'danger',
              icon: <IconLock size={ICON_SIZES.mark} />,
              lines: [
                t('person.switchOffSignOut', { name }),
                t('person.switchOffKept'),
                t('person.switchOffBack', { name }),
              ],
            }
      }
    />
  );
}
