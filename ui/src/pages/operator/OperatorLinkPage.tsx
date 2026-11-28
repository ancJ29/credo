import { Paper, Stack, Text, TextInput } from '@mantine/core';
import { ActionRow } from '../../components/molecules/ActionRow';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { ApiError, type Api } from '../../api';
import { CopyText } from '../../components/molecules/CopyText';
import { Loaded } from '../../frame/Loaded';
import { refusal, useLoad } from '../../page';
import { PasskeyNotGiven, type Passkeys } from '../../passkeys';
import { touch } from '../../touch';
import { TYPE } from '../../design-system/tokens';
import { FormMessage } from '../../components/molecules/FormMessage';
import { PageState } from '../../components/organisms/PageState';
import { ActionButton } from '../../components/atoms/ActionButton';
import { PageHeader } from '../../components/organisms/PageHeader';

type Props = { api: Api; passkeys: Passkeys; onSignedOut: () => void };

type Problem = 'notGiven' | 'failed' | 'gone';

const PROBLEM = {
  notGiven: 'passkey.notGiven',
  failed: 'team.linkFailed',
  gone: 'team.unknown',
} as const;

const READ_ONLY = { input: { fontFamily: 'ui-monospace, monospace' } };

/**
 * A colleague's new link, at `/operator/operators/:id/link`: the page names them and says what the
 * link does (it replaces their last link; an active colleague's passkeys stop only when it is used),
 * then a fresh touch of the operator's own passkey, then the link shown once to copy and send. The
 * link is held in this page's state alone, so a reload or a step away loses it. Oneself, or one not
 * on the list, has no page.
 */
export function OperatorLinkPage({ api, passkeys, onSignedOut }: Props) {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const loaded = useLoad(['operators'], () => api.listOperators(), { onSignedOut });
  const colleague = loaded.data?.find((one) => one.id === id && !one.you);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  /** Set once the link is made: the full address to send. */
  const [made, setMade] = useState<string | null>(null);

  async function give() {
    setBusy(true);
    setProblem(null);
    try {
      const confirm = await touch(api, passkeys, 'operator-link');
      const reply = await api.newOperatorLink(id, { confirm });
      setMade(`${window.location.origin}${reply.link}`);
    } catch (error) {
      refusal(error, { onSignedOut });
      if (error instanceof ApiError && error.status === 404) setProblem('gone');
      else setProblem(error instanceof PasskeyNotGiven ? 'notGiven' : 'failed');
    }
    setBusy(false);
  }

  const back = (
    <ActionButton meaning={made ? 'main' : 'other'} to="/operator/operators">
      {t('team.back')}
    </ActionButton>
  );

  return (
    <Loaded status={loaded.status} onRetry={loaded.reload}>
      {!colleague || problem === 'gone' ? (
        <Stack align="flex-start" gap="lg">
          <PageState state="notFound">{t('team.unknown')}</PageState>
          {back}
        </Stack>
      ) : made ? (
        <Stack gap="lg">
          <PageHeader title={t('team.linkMadeTitle')} />
          <FormMessage kind="success">
            {t('team.linkMadeIntro', { name: colleague.name })}
          </FormMessage>
          <Paper withBorder p="md">
            <TextInput
              label={t('team.link')}
              value={made}
              readOnly
              styles={READ_ONLY}
              rightSectionWidth={96}
              rightSection={
                <CopyText value={made} label={t('operator.copy')} about={t('team.link')} />
              }
            />
          </Paper>
          <ActionRow>{back}</ActionRow>
        </Stack>
      ) : (
        <Stack gap="lg">
          <div>
            <PageHeader title={t('team.linkTitle', { name: colleague.name })} />
            <Text c="dimmed">
              {t(colleague.state === 'active' ? 'team.linkIntroActive' : 'team.linkIntroInvited', {
                name: colleague.name,
              })}
            </Text>
          </div>
          {problem !== null && <FormMessage kind="error">{t(PROBLEM[problem])}</FormMessage>}
          <Paper withBorder p="md">
            <Stack gap="lg">
              <Text {...TYPE.caption}>{t('team.linkTouch')}</Text>
              <ActionRow>
                <ActionButton meaning="main" busy={busy} onClick={() => void give()}>
                  {t('team.linkMake')}
                </ActionButton>
                {back}
              </ActionRow>
            </Stack>
          </Paper>
        </Stack>
      )}
    </Loaded>
  );
}
