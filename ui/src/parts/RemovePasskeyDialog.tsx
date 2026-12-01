import { IconFingerprint } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../components/organisms/Dialog';
import { ICON_SIZES } from '../design-system/tokens';

/** Removing one of the operator's passkeys, behind a confirm in a dialog that names the key by the name it reads by (the day it was added where it has none): the device that uses it is signed out for good and the others keep working, so its last press is the danger. The page does the removing, the touch included, and says whether it is under way. */
export function RemovePasskeyDialog({
  name,
  busy,
  onConfirm,
  onClose,
}: {
  /** The name the key reads by in the list. */
  name: string;
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Dialog
      opened
      onClose={onClose}
      title={t('passkey.removeTitle', { name })}
      acts={{
        main: { label: t('passkey.removeConfirm'), onClick: onConfirm, busy },
        others: [{ label: t('parts.cancel'), onClick: onClose }],
        danger: true,
      }}
      confirm={{
        tone: 'danger',
        icon: <IconFingerprint size={ICON_SIZES.mark} />,
        lines: [t('passkey.removeGone'), t('passkey.removeKept'), t('team.undoneTitle')],
      }}
    />
  );
}
