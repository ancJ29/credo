import type { OperatorItem } from '@credo/shared';
import { Text } from '@mantine/core';
import { IconTrash } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError, type Api } from '../../api';
import { Dialog } from '../../components/organisms/Dialog';
import { ICON_SIZES, TYPE } from '../../design-system/tokens';
import { refusal } from '../../page';
import { PasskeyNotGiven, type Passkeys } from '../../passkeys';
import { touch } from '../../touch';

type Problem = 'notGiven' | 'failed';

const PROBLEM = { notGiven: 'passkey.notGiven', failed: 'team.deleteFailed' } as const;

/**
 * Deleting a colleague, asked in a confirm over the operators' list (a bottom sheet on a phone): it
 * says what goes and that it cannot be undone, and a fresh touch of the operator's own passkey is asked
 * inside the press. Once it is done, or the colleague is already gone (404), `onDone` closes it and
 * reads the list again, now without them.
 */
export function DeleteOperatorDialog({
  api,
  passkeys,
  colleague,
  onClose,
  onDone,
  onSignedOut,
}: {
  api: Api;
  passkeys: Passkeys;
  colleague: OperatorItem;
  onClose: () => void;
  onDone: () => void;
  onSignedOut: () => void;
}) {
  const { t } = useTranslation();
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);

  async function give() {
    setBusy(true);
    setProblem(null);
    try {
      const confirm = await touch(api, passkeys, 'delete-operator');
      await api.deleteOperator(colleague.id, { confirm });
      return onDone();
    } catch (error) {
      refusal(error, { onSignedOut });
      if (error instanceof ApiError && error.status === 404) return onDone();
      setProblem(error instanceof PasskeyNotGiven ? 'notGiven' : 'failed');
    }
    setBusy(false);
  }

  return (
    <Dialog
      opened
      sheet
      hold={busy}
      onClose={onClose}
      title={t('team.deleteTitle', { name: colleague.name })}
      problem={problem === null ? undefined : t(PROBLEM[problem])}
      acts={{
        main: { label: t('team.deleteMake'), onClick: () => void give(), busy },
        others: [{ label: t('parts.cancel'), onClick: onClose }],
        danger: true,
      }}
      confirm={{
        tone: 'danger',
        icon: <IconTrash size={ICON_SIZES.mark} />,
        lines: [t('team.undoneTitle'), t('team.deleteIntro')],
      }}
    >
      <Text {...TYPE.caption}>{t('passkey.willAsk')}</Text>
    </Dialog>
  );
}
