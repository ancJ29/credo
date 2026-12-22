import { normaliseClientCode } from '@credo/shared';
import { Stack, Text, TextInput } from '@mantine/core';
import { ActionRow } from '../../components/atoms/ActionRow';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { type Api, ApiError } from '../../api';
import { companyAddress } from '../../companyGroups';
import { type ClientFormProps, type OperatorPageProps } from '../../page';
import { type Passkeys } from '../../passkeys';
import { touch } from '../../touch';
import { useSave } from '../../useSave';
import { TYPE, WIDTHS } from '../../design-system/tokens';
import { FormMessage } from '../../components/molecules/FormMessage';
import { ActionButton } from '../../components/atoms/ActionButton';
import { Panel } from '../../components/organisms/Panel';
import { ClientPage, noRecord } from '../../parts/ClientPage';
import { PageShell } from '../../parts/PageShell';

type Problem = 'notGiven' | 'failed' | 'refused';

const PROBLEM = {
  notGiven: 'passkey.notGiven',
  failed: 'operator.deleteClientFailed',
  refused: 'operator.deleteClientRefused',
} as const;

/** The red press's form, for a client still in the list. */
function DeleteForm({
  api,
  client,
  passkeys,
  onSignedOut,
}: ClientFormProps<null> & { passkeys: Passkeys }) {
  const { t } = useTranslation();
  const { code } = client;
  const navigate = useNavigate();
  const [typed, setTyped] = useState('');
  /** The red press stays shut until the client's code is typed, so no wrong code is ever sent. */
  const codeTyped = normaliseClientCode(typed) === code;
  // A 409 is the route's refusal before it removed anything (a wrong line, a company that changed, one moving), so
  // nothing is part way and the press keeps its first words.
  const { busy, outcome, run, clear } = useSave<null>({ onSignedOut }, { refusedOn409: true });
  const problem: Problem | null =
    outcome === null
      ? null
      : outcome.kind === 'refused'
        ? 'refused'
        : outcome.kind === 'failed' && outcome.why === 'notGiven'
          ? 'notGiven'
          : 'failed';
  /** The records the last press left, while the page presses on. */
  const [left, setLeft] = useState<number | null>(null);

  async function give() {
    // A 404 is the client already gone: the same list, so it is the call's own answer, not a failure.
    const done = await run(async () => {
      try {
        const confirm = await touch(api, passkeys, 'delete-client', code);
        let reply = await api.deleteClient(code, { confirm });
        while (reply.left > 0) {
          setLeft(reply.left);
          reply = await api.deleteClient(code, { confirm });
        }
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return { kind: 'gone' as const };
        throw error;
      }
      return { kind: 'deleted' as const };
    });
    if (done) void navigate('/operator/clients');
  }

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    clear();
    void give();
  };

  return (
    <PageShell
      title={t('operator.deleteCompany')}
      back={{ href: companyAddress(code), children: client.name }}
      status="ready"
    >
      <Stack gap="lg" maw={WIDTHS.column}>
        <FormMessage kind="error" standing title={t('operator.undoneTitle')}>
          {t('operator.deleteClientIntro', { name: client.name })}
        </FormMessage>
        {problem !== null && <FormMessage kind="error">{t(PROBLEM[problem])}</FormMessage>}
        {left !== null && (
          <FormMessage kind="info">{t('operator.deleteClientLeft', { count: left })}</FormMessage>
        )}
        <form onSubmit={submit}>
          <Panel>
            <Stack gap="lg">
              <TextInput
                label={t('operator.deleteClientCodeLabel')}
                description={t('operator.deleteClientCodeHint', { code: client.code })}
                autoCapitalize="none"
                autoComplete="off"
                required
                value={typed}
                onChange={(event) => setTyped(event.currentTarget.value)}
              />
              <Text {...TYPE.caption}>{t('passkey.willAsk')}</Text>
              <ActionRow>
                <ActionButton meaning="other" to={companyAddress(code)}>
                  {t('parts.cancel')}
                </ActionButton>
                <ActionButton meaning="danger" submit busy={busy} disabled={!codeTyped}>
                  {t(
                    problem === 'failed'
                      ? 'operator.deleteClientResume'
                      : 'operator.deleteClientMake',
                  )}
                </ActionButton>
              </ActionRow>
            </Stack>
          </Panel>
        </form>
      </Stack>
    </PageShell>
  );
}

/** The client is out of the list, so a deletion of it may have stopped part way: the route
 * continues one on the session alone, and answers 404 where there is none. */
function DeleteResume({
  api,
  code,
  onSignedOut,
}: {
  api: Api;
  code: string;
  onSignedOut: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { busy, outcome, run } = useSave<null>({ onSignedOut });
  const problem: Problem | null = outcome === null ? null : 'failed';
  /** The records the last press left, while the page presses on. */
  const [left, setLeft] = useState<number | null>(null);
  /** Set when a continued deletion found nothing left to continue. */
  const [finished, setFinished] = useState(false);

  async function resume() {
    // A 404 is the route's answer that there is nothing left to continue: the call's own, not a failure.
    const done = await run(async () => {
      try {
        let reply = await api.deleteClient(code, null);
        while (reply.left > 0) {
          setLeft(reply.left);
          reply = await api.deleteClient(code, null);
        }
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return { kind: 'gone' as const };
        throw error;
      }
      return { kind: 'deleted' as const };
    });
    if (done?.kind === 'gone') setFinished(true);
    else if (done) void navigate('/operator/clients');
  }

  return (
    <Stack align="flex-start">
      {finished ? (
        <FormMessage kind="success">{t('operator.deleteClientFinished')}</FormMessage>
      ) : (
        <>
          <FormMessage kind="warning" standing>
            {t('operator.deleteClientUnfinished')}
          </FormMessage>
          {problem !== null && <FormMessage kind="error">{t(PROBLEM[problem])}</FormMessage>}
          {left !== null && (
            <FormMessage kind="info">{t('operator.deleteClientLeft', { count: left })}</FormMessage>
          )}
          <ActionButton meaning="danger" busy={busy} onClick={() => void resume()}>
            {t('operator.deleteClientResume')}
          </ActionButton>
        </>
      )}
      <ActionButton meaning="other" to="/operator/clients">
        {t('operator.back')}
      </ActionButton>
    </Stack>
  );
}

/**
 * Deleting a client whole, at `/operator/clients/:code/delete`: the page names the company and says
 * that everything it owns goes and cannot come back, asks for the client's code typed, then a fresh
 * touch of the operator's own passkey. The route does a bounded part of the work and says how many
 * records are left; the page presses on, with the same touch, until none are, and the list comes
 * back without the client. One already gone (404) is the same list. A page opened for a client not
 * in the list offers to continue a deletion that may have stopped part way.
 */
export function DeleteClientPage({
  api,
  passkeys,
  onSignedOut,
}: OperatorPageProps & { passkeys: Passkeys }) {
  const { code = '' } = useParams();
  return (
    <ClientPage
      api={api}
      onSignedOut={onSignedOut}
      readKey="delete-client"
      read={noRecord}
      form={(props) => <DeleteForm {...props} passkeys={passkeys} />}
      missing={<DeleteResume api={api} code={code} onSignedOut={onSignedOut} />}
    />
  );
}
