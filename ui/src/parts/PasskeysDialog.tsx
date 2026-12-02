import type { Employee } from '@credo/shared';
import { IconFingerprint } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../components/organisms/Dialog';
import { ICON_SIZES } from '../design-system/tokens';
import { type PageProps, refusal } from '../page';
import { personLine, spokenName } from '../staffNames';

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
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function removeAll() {
    setFailed(false);
    setBusy(true);
    try {
      await page.api.removePersonPasskeys(person.id);
      onRemoved();
      onClose();
      return;
    } catch (error) {
      refusal(error, page);
      setFailed(true);
    }
    setBusy(false);
  }

  return (
    <Dialog
      opened
      sheet
      onClose={onClose}
      title={t('person.passkeysAsk')}
      subject={personLine(person)}
      problem={failed ? t('person.passkeysFailed') : undefined}
      acts={{
        main: { label: t('person.passkeysConfirm'), onClick: () => void removeAll(), busy },
        others: [{ label: t('person.passkeysCancel'), onClick: onClose }],
        danger: true,
      }}
      confirm={{
        tone: 'danger',
        icon: <IconFingerprint size={ICON_SIZES.mark} />,
        lines: [
          t('person.passkeysSignOut', { name }),
          t('person.passkeysAgain', { name }),
          t('person.passkeysGone'),
        ],
      }}
    />
  );
}
