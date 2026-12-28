import type { OperatorItem } from '@credo/shared';
import { IconLink } from '@tabler/icons-react';
import { Stack } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError, type Api } from '../api';
import { CopyText } from '../components/molecules/CopyText';
import { FormMessage } from '../components/molecules/FormMessage';
import { Dialog } from '../components/organisms/Dialog';
import { ICON_SIZES } from '../design-system/tokens';
import { refusal } from '../page';
import { PasskeyNotGiven, type Passkeys } from '../passkeys';
import { touch } from '../touch';

type Problem = 'notGiven' | 'failed';

const PROBLEM = { notGiven: 'passkey.notGiven', failed: 'team.linkFailed' } as const;

/**
 * A colleague's new link, asked in a confirm over the operators' list (a bottom sheet on a phone): it
 * says what the link does (it replaces their last link; an active colleague's passkeys stop only when
 * it is used), a fresh touch of the operator's own passkey is asked inside the press, and then the
 * same dialog shows the link once to copy and send. The link is held in this dialog's state alone, so
 * closing it loses it. A colleague already gone (404) closes it and leaves the list to say so.
 */
export function OperatorLinkDialog({
  api,
  passkeys,
  colleague,
  onClose,
  onGone,
  onSignedOut,
}: {
  api: Api;
  passkeys: Passkeys;
  colleague: OperatorItem;
  onClose: () => void;
  onGone: () => void;
  onSignedOut: () => void;
}) {
  const { t } = useTranslation();
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  /** Set once the link is made: the full address to send. */
  const [made, setMade] = useState<string | null>(null);

  async function give() {
    setBusy(true);
    setProblem(null);
    try {
      const confirm = await touch(api, passkeys, 'operator-link', colleague.id);
      const reply = await api.newOperatorLink(colleague.id, { confirm });
      setMade(`${window.location.origin}${reply.link}`);
    } catch (error) {
      refusal(error, { onSignedOut });
      if (error instanceof ApiError && error.status === 404) return onGone();
      setProblem(error instanceof PasskeyNotGiven ? 'notGiven' : 'failed');
    }
    setBusy(false);
  }

  return made !== null ? (
    <Dialog
      opened
      sheet
      hold
      onClose={onClose}
      title={t('team.linkMadeTitle')}
      acts={{ main: { label: t('parts.done'), onClick: onClose } }}
    >
      <Stack data-open-form>
        <FormMessage kind="success">
          {t('team.linkMadeIntro', { name: colleague.name })}
        </FormMessage>
        <CopyText
          value={made}
          label={t('operator.copy')}
          about={t('team.link')}
          field={t('team.link')}
        />
      </Stack>
    </Dialog>
  ) : (
    <Dialog
      opened
      sheet
      hold={busy}
      onClose={onClose}
      // one who works already is invited to nothing: their link replaces the old one
      title={t(colleague.state === 'active' ? 'team.replaceTitle' : 'team.linkTitle', {
        name: colleague.name,
      })}
      problem={problem === null ? undefined : t(PROBLEM[problem])}
      acts={{
        main: { label: t('team.linkMake'), onClick: () => void give(), busy },
        others: [{ label: t('parts.cancel'), onClick: onClose }],
      }}
      confirm={{
        tone: 'warning',
        icon: <IconLink size={ICON_SIZES.mark} />,
        lines: [
          t(colleague.state === 'active' ? 'team.linkIntroActive' : 'team.linkIntroInvited', {
            name: colleague.name,
          }),
        ],
      }}
    ></Dialog>
  );
}
