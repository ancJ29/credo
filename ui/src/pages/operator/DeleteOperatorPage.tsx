import { Stack, Text } from '@mantine/core';
import { ActionRow } from '../../components/atoms/ActionRow';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { ApiError, type Api } from '../../api';
import { Loaded } from '../../frame/Loaded';
import { refusal, useLoad } from '../../page';
import { PasskeyNotGiven, type Passkeys } from '../../passkeys';
import { touch } from '../../touch';
import { TYPE } from '../../design-system/tokens';
import { FormMessage } from '../../components/molecules/FormMessage';
import { PageState } from '../../components/organisms/PageState';
import { ActionButton } from '../../components/atoms/ActionButton';
import { Panel } from '../../components/organisms/Panel';
import { PageShell } from '../../parts/PageShell';

type Props = { api: Api; passkeys: Passkeys; onSignedOut: () => void };

type Problem = 'notGiven' | 'failed';

const PROBLEM = { notGiven: 'passkey.notGiven', failed: 'team.deleteFailed' } as const;

/**
 * Deleting a colleague, at `/operator/operators/:id/delete`: the page names them and says what goes
 * and that they are signed out at their next step, then a fresh touch of the operator's own
 * passkey, and the list comes back without them. One already gone (404) is the same list. Oneself,
 * or one not on the list, has no page.
 */
export function DeleteOperatorPage({ api, passkeys, onSignedOut }: Props) {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const loaded = useLoad(['operators'], () => api.listOperators(), { onSignedOut });
  const colleague = loaded.data?.find((one) => one.id === id && !one.you);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);

  async function give() {
    setBusy(true);
    setProblem(null);
    try {
      const confirm = await touch(api, passkeys, 'delete-operator');
      await api.deleteOperator(id, { confirm });
      void navigate('/operator/operators');
      return;
    } catch (error) {
      refusal(error, { onSignedOut });
      if (error instanceof ApiError && error.status === 404) {
        void navigate('/operator/operators');
        return;
      }
      setProblem(error instanceof PasskeyNotGiven ? 'notGiven' : 'failed');
    }
    setBusy(false);
  }

  return (
    <Loaded status={loaded.status} onRetry={loaded.reload}>
      {!colleague ? (
        <Stack align="flex-start" gap="lg">
          <PageState state="notFound">{t('team.unknown')}</PageState>
          <ActionButton meaning="other" to="/operator/operators">
            {t('team.back')}
          </ActionButton>
        </Stack>
      ) : (
        <PageShell
          title={t('team.deleteTitle', { name: colleague.name })}
          back={{ href: '/operator/operators', children: t('nav.operators') }}
          status="ready"
        >
          <FormMessage kind="error" standing title={t('team.undoneTitle')}>
            {t('team.deleteIntro', { name: colleague.name })}
          </FormMessage>
          {problem !== null && <FormMessage kind="error">{t(PROBLEM[problem])}</FormMessage>}
          <Panel>
            <Stack gap="lg">
              <Text {...TYPE.caption}>{t('team.deleteTouch')}</Text>
              <ActionRow>
                <ActionButton meaning="danger" busy={busy} onClick={() => void give()}>
                  {t('team.deleteMake')}
                </ActionButton>
                <ActionButton meaning="other" to="/operator/operators">
                  {t('parts.cancel')}
                </ActionButton>
              </ActionRow>
            </Stack>
          </Panel>
        </PageShell>
      )}
    </Loaded>
  );
}
