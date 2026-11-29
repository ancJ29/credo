import {
  type ClientListItem,
  type ClientSignInMethodsReply,
  type SignInMethods,
  signInMethodsIsValid,
} from '@credo/shared';
import { Checkbox, Paper, Stack, Text } from '@mantine/core';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { ApiError, type Api } from '../../api';
import { ActionButton } from '../../components/atoms/ActionButton';
import { ActionRow } from '../../components/molecules/ActionRow';
import { FormMessage } from '../../components/molecules/FormMessage';
import { PageHeader } from '../../components/organisms/PageHeader';
import { PageState } from '../../components/organisms/PageState';
import { Loaded } from '../../frame/Loaded';
import { refusal, useLoad } from '../../page';

type Props = { api: Api; onSignedOut: () => void };

type Outcome = 'saved' | 'failed' | 'conflict' | 'noWayIn' | null;

const OUTCOME = {
  saved: { kind: 'success', word: 'operator.methodsSaved' },
  failed: { kind: 'error', word: 'operator.methodsFailed' },
  conflict: { kind: 'warning', word: 'operator.methodsConflict' },
  noWayIn: { kind: 'error', word: 'operator.methodsNoWayIn' },
} as const;

/** The four methods in the order the mock draws them, each with its label and its line. */
const METHODS = [
  ['code', 'operator.methodCode', 'operator.methodCodeLine'],
  ['email', 'operator.methodEmail', 'operator.methodEmailLine'],
  ['qr', 'operator.methodQr', 'operator.methodQrLine'],
  ['passkey', 'operator.methodPasskey', 'operator.methodPasskeyLine'],
] as const;

type FormProps = {
  api: Api;
  client: ClientListItem;
  /** The methods as first read. */
  first: ClientSignInMethodsReply;
  onSignedOut: () => void;
};

function MethodsForm({ api, client, first, onSignedOut }: FormProps) {
  const { t } = useTranslation();
  /** The methods as read, as saved, or as a conflict showed them. */
  const [doc, setDoc] = useState(first);
  /** The ticks as changed here and not yet saved. */
  const [draft, setDraft] = useState<SignInMethods | null>(null);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [busy, setBusy] = useState(false);
  const ticks = draft ?? doc.methods;
  const tick = (key: keyof SignInMethods, ticked: boolean) =>
    setDraft((was) => ({ ...(was ?? doc.methods), [key]: ticked }));

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (!signInMethodsIsValid(ticks)) {
      setOutcome('noWayIn');
      return;
    }
    setBusy(true);
    try {
      const result = await api.setClientSignInMethods(client.code, {
        methods: ticks,
        version: doc.version,
      });
      setDoc(result.kind === 'saved' ? result.doc : result.current);
      setDraft(null);
      setOutcome(result.kind === 'saved' ? 'saved' : 'conflict');
    } catch (error) {
      refusal(error, { onSignedOut });
      setOutcome(error instanceof ApiError && error.status === 400 ? 'noWayIn' : 'failed');
    }
    setBusy(false);
  }

  return (
    <Stack gap="lg">
      <div>
        <PageHeader title={t('operator.methodsTitle', { name: client.name })} />
        <Text c="dimmed">{t('operator.methodsIntro', { name: client.name })}</Text>
      </div>
      {outcome !== null && (
        <FormMessage kind={OUTCOME[outcome].kind}>{t(OUTCOME[outcome].word)}</FormMessage>
      )}
      <form onSubmit={(event) => void save(event)}>
        <Paper withBorder p="md">
          <Stack gap="lg">
            {METHODS.map(([key, label, line]) => (
              <Checkbox
                key={key}
                label={t(label)}
                description={t(line)}
                checked={ticks[key]}
                onChange={(event) => tick(key, event.currentTarget.checked)}
              />
            ))}
            <ActionRow>
              <ActionButton meaning="main" submit busy={busy}>
                {t('operator.methodsSave')}
              </ActionButton>
              <ActionButton meaning="other" to="/operator/clients">
                {t('operator.back')}
              </ActionButton>
            </ActionRow>
          </Stack>
        </Paper>
      </form>
    </Stack>
  );
}

/**
 * How a company's people may sign in, as credo's operator sets it, at
 * `/operator/clients/:code/sign-in-methods`: four ticks (code + password, email + password, QR,
 * passkey), saved on one button over the tag read. A save with none ticked is said in one line and
 * not sent. A save over a newer one shows the ticks as they are now; a failure keeps what was
 * ticked.
 */
export function SignInMethodsPage({ api, onSignedOut }: Props) {
  const { t } = useTranslation();
  const { code = '' } = useParams();
  const loaded = useLoad(
    ['sign-in-methods', code],
    async () => {
      const client = (await api.listClients()).find((item) => item.code === code);
      return client ? { client, first: await api.getClientSignInMethods(code) } : null;
    },
    { onSignedOut },
    { fresh: true },
  );
  return (
    <Loaded status={loaded.status} onRetry={loaded.reload}>
      {loaded.data ? (
        <MethodsForm api={api} onSignedOut={onSignedOut} {...loaded.data} />
      ) : (
        <Stack align="flex-start" gap="lg">
          <PageState state="notFound">{t('operator.rootUnknown')}</PageState>
          <ActionButton meaning="other" to="/operator/clients">
            {t('operator.back')}
          </ActionButton>
        </Stack>
      )}
    </Loaded>
  );
}
