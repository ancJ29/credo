import { Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../components/organisms/Dialog';

type Props = {
  /** Idle, waiting on the device, or why the last try did not sign in. */
  status: 'idle' | 'busy' | 'notGiven' | 'refused' | 'unavailable';
  onContinue: () => void;
  onSignOut: () => void;
};

const FAILED = {
  notGiven: 'passkey.notGiven',
  refused: 'passkey.refused',
  unavailable: 'common.unavailable',
} as const;

/** What the operator meets when the sign-in ends mid-task: the page stays beneath, with what was
 * typed, and one touch of the passkey goes on. It cannot be closed, since nothing beneath works
 * until the sign-in is back; signing out instead leaves for the door. */
export function SessionEnded({ status, onContinue, onSignOut }: Props) {
  const { t } = useTranslation();
  const failed = status === 'idle' || status === 'busy' ? null : FAILED[status];
  return (
    <Dialog
      opened
      hold
      sheet
      // Enter goes on: from 768 the first button is "Đăng xuất", which would drop what was typed beneath
      mainFirst
      onClose={onSignOut}
      title={t('passkey.endedTitle')}
      problem={failed ? t(failed) : undefined}
      acts={{
        main: { label: t('passkey.endedButton'), onClick: onContinue, busy: status === 'busy' },
        others: [{ label: t('user.signOut'), onClick: onSignOut }],
      }}
    >
      <Text>{t('passkey.endedText')}</Text>
    </Dialog>
  );
}
