import {
  type ClientListItem,
  type ClientSignInMethodsReply,
  type SignInMethods,
  signInMethodsIsValid,
} from '@credo/shared';
import { Checkbox, Stack } from '@mantine/core';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { ApiError, type Api } from '../../api';
import { ActionButton } from '../../components/atoms/ActionButton';
import { PageState } from '../../components/organisms/PageState';
import { companyAddress, METHOD_WORDS } from '../../companyGroups';
import { Loaded } from '../../frame/Loaded';
import { refusal, useLoad } from '../../page';
import { TicksPage, useSavedFades } from '../../parts/TicksPage';

type Props = { api: Api; onSignedOut: () => void };

type Outcome = 'saved' | 'failed' | 'conflict' | 'noWayIn' | null;

const OUTCOME = {
  failed: { kind: 'error', word: 'operator.methodsFailed' },
  conflict: { kind: 'warning', word: 'operator.methodsConflict' },
  noWayIn: { kind: 'error', word: 'operator.methodsNoWayIn' },
} as const;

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
  useSavedFades(outcome, setOutcome);
  const ticks = draft ?? doc.methods;
  const changed = METHOD_WORDS.filter(([key]) => ticks[key] !== doc.methods[key]).map(([, word]) =>
    t(word),
  );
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
    <TicksPage
      title={t('operator.methodsTitle', { name: client.name })}
      intro={`${t('operator.methodsIntro', { name: client.name })} ${t('settings.savesWithBar')}`}
      back={{ href: companyAddress(client.code), children: client.name }}
      saved={outcome === 'saved'}
      message={
        outcome === null || outcome === 'saved'
          ? undefined
          : { kind: OUTCOME[outcome].kind, text: t(OUTCOME[outcome].word) }
      }
      subject={t('operator.methodsButton')}
      changed={changed}
      busy={busy}
      onUndo={() => setDraft(null)}
      onSubmit={(event) => void save(event)}
    >
      <Stack gap="lg">
        {METHOD_WORDS.map(([key, label, line]) => (
          <Checkbox
            key={key}
            label={t(label)}
            description={t(line)}
            checked={ticks[key]}
            onChange={(event) => tick(key, event.currentTarget.checked)}
          />
        ))}
      </Stack>
    </TicksPage>
  );
}

/**
 * How a company's people may sign in, as credo's operator sets it, at
 * `/operator/clients/:code/sign-in-methods`: four ticks (code + password, email + password, QR,
 * passkey), saved as the root's settings are: the save bar while a tick differs from what is saved,
 * "Saved" by the title for a few seconds after. A save with none ticked is said in one line and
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
