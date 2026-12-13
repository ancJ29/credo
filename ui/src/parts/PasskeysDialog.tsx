import type { Employee } from '@credo/shared';
import { IconFingerprint } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../components/organisms/Dialog';
import { ICON_SIZES } from '../design-system/tokens';
import type { PageProps } from '../page';
import { personLine, spokenName } from '../staffNames';
import { useSave } from '../useSave';

/** The confirm that removes every passkey a person holds, the root's alone, opened from the person's danger zone: it says the person is signed out everywhere and the keys cannot be brought back, and one press removes them; a failure is told inside the dialog and the keys stay. */
export function PasskeysDialog({
  page,
  person,
  onClose,
  onRemoved,
}: {
  page: PageProps;
  person: Pick<Employee, 'id' | 'name' | 'code' | 'shortName'>;
  onClose: () => void;
  /** The keys are gone: the page is told, and the dialog closes. */
  onRemoved: () => void;
}) {
  const { t } = useTranslation();
  const name = spokenName(person);
  const { busy, outcome, run } = useSave<null>(page);

  async function removeAll() {
    const done = await run(async () => {
      await page.api.removePersonPasskeys(person.id);
      return { kind: 'removed' as const };
    });
    if (!done) return;
    onRemoved();
    onClose();
  }

  return (
    <Dialog
      opened
      sheet
      onClose={onClose}
      title={t('person.passkeysAsk')}
      subject={personLine(person)}
      problem={outcome ? t('person.passkeysFailed') : undefined}
      acts={{
        main: { label: t('person.passkeysConfirm'), onClick: () => void removeAll(), busy },
        others: [{ label: t('person.passkeysCancel'), onClick: onClose }],
        danger: true,
      }}
      confirm={{
        tone: 'danger',
        icon: <IconFingerprint size={ICON_SIZES.mark} />,
        lines: [t('person.passkeysSignOut', { name }), t('person.passkeysGone')],
      }}
    />
  );
}
