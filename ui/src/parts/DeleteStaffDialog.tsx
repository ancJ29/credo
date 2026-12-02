import { type Employee, normaliseEmployeeCode } from '@credo/shared';
import { TextInput } from '@mantine/core';
import { IconTrash } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../components/organisms/Dialog';
import { ICON_SIZES } from '../design-system/tokens';
import { type PageProps, refusal } from '../page';
import { spokenName } from '../staffNames';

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
  onDeleted: () => void;
  onConflict: () => void;
}) {
  const { t } = useTranslation();
  const name = spokenName(person);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const matches = normaliseEmployeeCode(typed) === normaliseEmployeeCode(person.code);

  async function confirm() {
    if (!matches) return;
    setProblem(null);
    setBusy(true);
    try {
      const result = await page.api.deleteEmployee(person.id, version);
      if (result.kind === 'conflict') {
        setProblem(t('person.dialogConflict'));
        onConflict();
      } else {
        onDeleted();
        return;
      }
    } catch (error) {
      refusal(error, page);
      setProblem(t('person.deleteFailed'));
    }
    setBusy(false);
  }

  return (
    <Dialog
      opened
      onClose={onClose}
      title={t('person.deleteTitle', { name: person.name })}
      subject={person.code}
      problem={problem ?? undefined}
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
              t('person.deleteKept', { name, code: person.code }),
              t('person.deleteUndoneLocked'),
            ]
          : [
              t('person.deleteGone', { name }),
              t('person.switchOffSignOut', { name }),
              t('person.deleteKept', { name, code: person.code }),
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
