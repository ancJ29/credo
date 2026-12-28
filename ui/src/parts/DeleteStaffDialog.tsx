import {
  type CopyMoved,
  type Employee,
  type EmployeeDoc,
  normaliseEmployeeCode,
} from '@credo/shared';
import { TextInput } from '@mantine/core';
import { IconTrash } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../components/organisms/Dialog';
import { ICON_SIZES } from '../design-system/tokens';
import type { PageProps } from '../page';
import { useMayDeliver } from '../sees';
import { personLine, spokenName } from '../staffNames';
import { useSave } from '../useSave';

/** Deleting a person, the root's alone, behind a confirm in a dialog that says what goes (the lists, the search and the drivers to choose from), for a person still working that they are signed out at once, what stays (their orders and deliveries as written, their code never given again) and that there is no way back (for a person still working, with the advice to lock instead), with the last press, red, off until the staff code is typed (in any case, with spaces round it ignored). A newer record says so and the next press goes over it; one already deleted is the same end. */
export function DeleteStaffDialog({
  page,
  person,
  version,
  onClose,
  onDeleted,
  onConflict,
}: {
  page: PageProps;
  person: Pick<Employee, 'id' | 'name' | 'shortName' | 'code' | 'archived'>;
  version: string;
  onClose: () => void;
  onDeleted: (copy: CopyMoved | null) => void;
  onConflict: (theirs: EmployeeDoc) => void;
}) {
  const { t } = useTranslation();
  const name = spokenName(person);
  const waiting = useMayDeliver(page, person.id) ? [t('person.stillWaiting', { name })] : [];
  const [typed, setTyped] = useState('');
  const { busy, outcome, run } = useSave<EmployeeDoc>(page);
  const matches = normaliseEmployeeCode(typed) === normaliseEmployeeCode(person.code);

  async function confirm() {
    if (!matches) return;
    const done = await run(
      () => page.api.deleteEmployee(person.id, version),
      (theirs) => onConflict(theirs!),
    );
    if (done) onDeleted(done.copy);
  }

  return (
    <Dialog
      opened
      onClose={onClose}
      title={t('person.deleteTitle')}
      subject={personLine(person)}
      problem={
        outcome
          ? t(outcome.kind === 'conflict' ? 'person.dialogConflict' : 'person.deleteFailed')
          : undefined
      }
      acts={{
        main: {
          label: t('person.delete'),
          onClick: () => void confirm(),
          busy,
          disabled: !matches,
        },
        others: [{ label: t('parts.cancel'), onClick: onClose }],
        danger: true,
      }}
      confirm={{
        tone: 'danger',
        icon: <IconTrash size={ICON_SIZES.mark} />,
        lines: person.archived
          ? [
              t('person.deleteGone', { name }),
              t('person.deleteKept', { name }),
              ...waiting,
              t('person.deleteUndoneLocked'),
            ]
          : [
              t('person.deleteGone', { name }),
              t('person.switchOffSignOut', { name }),
              t('person.deleteKept', { name }),
              ...waiting,
              t('person.deleteUndone'),
            ],
      }}
    >
      <TextInput
        label={t('person.deleteCodeLabel')}
        autoCapitalize="characters"
        autoComplete="off"
        value={typed}
        onChange={(event) => setTyped(event.currentTarget.value)}
      />
    </Dialog>
  );
}
