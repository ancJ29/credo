import { normaliseClientCode, passwordIsValid } from '@credo/shared';
import { Box, PasswordInput, Stack, Text, TextInput } from '@mantine/core';
import { ActionRow } from '../../components/atoms/ActionRow';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CopyText } from '../../components/molecules/CopyText';
import { companyAddress } from '../../companyGroups';
import { type ClientFormProps, type OperatorPageProps, refusal } from '../../page';
import { PasskeyNotGiven, type Passkeys } from '../../passkeys';
import { touch } from '../../touch';
import { TYPE } from '../../design-system/tokens';
import { FormMessage } from '../../components/molecules/FormMessage';
import { ActionButton } from '../../components/atoms/ActionButton';
import { Panel } from '../../components/organisms/Panel';
import { ClientPage, noRecord } from '../../parts/ClientPage';
import { PageShell } from '../../parts/PageShell';

type Problem = 'code' | 'invalid' | 'mismatch' | 'notGiven' | 'failed';

const PROBLEM = {
  code: 'operator.rootCodeWrong',
  invalid: 'person.passwordInvalid',
  mismatch: 'person.passwordMismatch',
  notGiven: 'passkey.notGiven',
  failed: 'operator.rootFailed',
} as const;

function RootPasswordForm({
  api,
  client,
  passkeys,
  onSignedOut,
}: ClientFormProps<null> & { passkeys: Passkeys }) {
  const { t } = useTranslation();
  const { code } = client;
  const [typed, setTyped] = useState({ code: '', first: '', again: '' });
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  /** Set once the act went through: the password the app made, or null for a typed one. */
  const [done, setDone] = useState<{ made: string | null } | null>(null);

  async function give(password: string | null) {
    setBusy(true);
    try {
      const confirm = await touch(api, passkeys, 'root-password');
      const reply = await api.setRootPassword(code, { password, confirm });
      setTyped({ code: '', first: '', again: '' });
      setDone(reply);
    } catch (error) {
      refusal(error, { onSignedOut });
      setProblem(error instanceof PasskeyNotGiven ? 'notGiven' : 'failed');
    }
    setBusy(false);
  }

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    setProblem(null);
    const none = typed.first === '' && typed.again === '';
    if (normaliseClientCode(typed.code) !== code) return setProblem('code');
    if (!none && !passwordIsValid(typed.first)) return setProblem('invalid');
    if (typed.first !== typed.again) return setProblem('mismatch');
    void give(none ? null : typed.first);
  };

  const backLink = { href: companyAddress(code), children: client.name };

  return done ? (
    <PageShell
      title={t(done.made === null ? 'operator.rootDoneTitle' : 'operator.rootMadeTitle')}
      back={backLink}
      status="ready"
    >
      <FormMessage kind="success">
        {t(done.made === null ? 'operator.rootDoneIntro' : 'operator.rootMadeIntro')}
      </FormMessage>
      {done.made !== null && (
        <Box data-open-form>
          <CopyText
            value={done.made}
            label={t('operator.copy')}
            about={t('operator.rootMadePassword')}
            field={t('operator.rootMadePassword')}
          />
        </Box>
      )}
    </PageShell>
  ) : (
    <PageShell
      title={t('operator.rootTitle', { name: client.name })}
      subtitle={t('operator.rootIntro', { name: client.name })}
      back={backLink}
      status="ready"
    >
      {problem !== null && <FormMessage kind="error">{t(PROBLEM[problem])}</FormMessage>}
      <form onSubmit={submit}>
        <Panel>
          <Stack gap="lg">
            <TextInput
              label={t('operator.rootCodeLabel')}
              description={t('operator.rootCodeHint', { code: client.code })}
              autoCapitalize="none"
              autoComplete="off"
              required
              value={typed.code}
              onChange={(event) => setTyped({ ...typed, code: event.currentTarget.value })}
            />
            <PasswordInput
              label={t('person.passwordNew')}
              description={t('person.passwordHint')}
              autoComplete="new-password"
              value={typed.first}
              onChange={(event) => setTyped({ ...typed, first: event.currentTarget.value })}
            />
            <PasswordInput
              label={t('person.passwordAgain')}
              autoComplete="new-password"
              value={typed.again}
              onChange={(event) => setTyped({ ...typed, again: event.currentTarget.value })}
            />
            <Text {...TYPE.caption}>
              {t('operator.rootEmptyHint')} {t('passkey.willAsk')}
            </Text>
            <ActionRow>
              <ActionButton meaning="other" to={companyAddress(code)}>
                {t('parts.cancel')}
              </ActionButton>
              <ActionButton meaning="main" submit busy={busy}>
                {t('operator.rootSet')}
              </ActionButton>
            </ActionRow>
          </Stack>
        </Panel>
      </form>
    </PageShell>
  );
}

/**
 * A client's root password set anew, at `/operator/clients/:code/root-password`: the page names the
 * company and what the act ends, asks for the client's code typed, then a password twice under the
 * staff rule, or none for the app to make one, and a fresh touch of the operator's passkey. What
 * the app made is held in this page's state alone and shown once; a typed one is never shown.
 */
export function RootPasswordPage({
  api,
  passkeys,
  onSignedOut,
}: OperatorPageProps & { passkeys: Passkeys }) {
  return (
    <ClientPage
      api={api}
      onSignedOut={onSignedOut}
      readKey="root-password"
      read={noRecord}
      form={(props) => <RootPasswordForm {...props} passkeys={passkeys} />}
    />
  );
}
