import {
  type ClientSignInMethodsReply,
  type SignInMethods,
  signInMethodsIsValid,
} from '@credo/shared';
import { Checkbox, Stack } from '@mantine/core';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { companyAddress, METHOD_WORDS } from '../../companyGroups';
import type { ClientFormProps, OperatorPageProps } from '../../page';
import { ClientPage } from '../../parts/ClientPage';
import { TicksPage, useSavedFades } from '../../parts/TicksPage';
import { useSave } from '../../useSave';

function MethodsForm({
  api,
  client,
  doc: first,
  onSignedOut,
}: ClientFormProps<ClientSignInMethodsReply>) {
  const { t } = useTranslation();
  /** The methods as read, as saved, or as a conflict showed them. */
  const [doc, setDoc] = useState(first);
  /** The ticks as changed here and not yet saved. */
  const [draft, setDraft] = useState<SignInMethods | null>(null);
  /** Whether the "Saved" mark is by the title: it fades after a few seconds. */
  const [saved, setSaved] = useState<'saved' | null>(null);
  const { busy, outcome, run } = useSave<ClientSignInMethodsReply>({ onSignedOut });
  useSavedFades(saved, setSaved);
  const ticks = draft ?? doc.methods;
  const changed = METHOD_WORDS.filter(([key]) => ticks[key] !== doc.methods[key]).map(([, word]) =>
    t(word),
  );
  const tick = (key: keyof SignInMethods, ticked: boolean) =>
    setDraft((was) => ({ ...(was ?? doc.methods), [key]: ticked }));

  async function save(event: SubmitEvent) {
    event.preventDefault();
    setSaved(null);
    const done = await run(async () => {
      const result = await api.setClientSignInMethods(client.code, {
        methods: ticks,
        version: doc.version,
      });
      // A newer save: the ticks as they are now, and what was ticked is not kept.
      if (result.kind === 'conflict') {
        setDoc(result.current);
        setDraft(null);
      }
      return result;
    });
    if (done) {
      setDoc(done.doc);
      setDraft(null);
      setSaved('saved');
    }
  }

  return (
    <TicksPage
      title={t('operator.methodsTitle', { name: client.name })}
      intro={t('operator.methodsIntro')}
      back={{ href: companyAddress(client.code), children: client.name }}
      saved={saved === 'saved'}
      message={
        outcome === null
          ? undefined
          : outcome.kind === 'conflict'
            ? { kind: 'warning', text: t('operator.methodsConflict') }
            : { kind: 'error', text: t('operator.methodsFailed') }
      }
      changed={changed}
      problem={signInMethodsIsValid(ticks) ? null : t('operator.methodsNoWayIn')}
      busy={busy}
      onUndo={() => setDraft(null)}
      onSubmit={(event) => void save(event)}
    >
      <Stack gap="lg">
        {METHOD_WORDS.map(([key, label, line]) => (
          <Checkbox
            key={key}
            label={t(label)}
            description={line === null ? undefined : t(line)}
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
 * "Saved" by the title for a few seconds after. With none ticked the save is held, the bar saying why.
 * A save over a newer one shows the ticks as they are now; a failure keeps what was
 * ticked.
 */
export function SignInMethodsPage({ api, onSignedOut }: OperatorPageProps) {
  return (
    <ClientPage
      api={api}
      onSignedOut={onSignedOut}
      readKey="sign-in-methods"
      read={(code) => api.getClientSignInMethods(code)}
      form={(props) => <MethodsForm {...props} />}
    />
  );
}
