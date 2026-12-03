import { IconFingerprint } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../components/organisms/Dialog';
import { ICON_SIZES } from '../design-system/tokens';

/** Removing a passkey, behind a confirm in a bottom sheet on a phone and a dialog above it that names the key by its own name, or, where it has none, by the day it was added in a title of its own: the device that uses it is signed out for good and the others keep working, so its last press is the danger. The page does the removing, the touch included, and says whether it is under way. */
export function RemovePasskeyDialog({
  name,
  day,
  confirm,
  lines,
  busy,
  onConfirm,
  onClose,
}: {
  /** The key's own name, null where it has none. */
  name: string | null;
  /** The day it was added, as the list writes it. */
  day: string;
  /** The confirm's words, and the lines of what will happen: each area's own. */
  confirm: string;
  lines: string[];
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Dialog
      opened
      onClose={onClose}
      sheet
      title={
        name === null
          ? t('passkey.removeTitleUnnamed', { day })
          : t('passkey.removeTitle', { name })
      }
      acts={{
        main: { label: confirm, onClick: onConfirm, busy },
        others: [{ label: t('parts.cancel'), onClick: onClose }],
        danger: true,
      }}
      confirm={{
        tone: 'danger',
        icon: <IconFingerprint size={ICON_SIZES.mark} />,
        lines,
      }}
    />
  );
}
