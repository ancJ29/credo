import {
  clientAddress,
  normaliseClientCode,
  passwordIsValid,
  phoneShown,
  ROOT_NAME,
  type RootPasswordReply,
} from '@credo/shared';
import { Stack, TextInput } from '@mantine/core';
import { PasswordBox } from '../../components/atoms/PasswordBox';
import { ActionRow } from '../../components/atoms/ActionRow';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { companyAddress } from '../../companyGroups';
import { type ClientFormProps, type OperatorPageProps } from '../../page';
import { type Passkeys } from '../../passkeys';
import { touch } from '../../touch';
import { useSave } from '../../useSave';
import { WIDTHS } from '../../design-system/tokens';
import { FormMessage } from '../../components/molecules/FormMessage';
import { ActionButton } from '../../components/atoms/ActionButton';
import { Panel } from '../../components/organisms/Panel';
import { ClientPage, noRecord } from '../../parts/ClientPage';
import { OwnerMessageSheet } from '../../parts/OwnerMessageSheet';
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
  const navigate = useNavigate();
  const { code } = client;
  const [typed, setTyped] = useState({ code: '', first: '', again: '' });
  /** What is wrong with what was typed, before anything is sent. */
  const [typedWrong, setTypedWrong] = useState<'code' | 'invalid' | 'mismatch' | null>(null);
  const { busy, outcome, run, clear } = useSave<null>({ onSignedOut });
  const problem: Problem | null =
    typedWrong ??
    (outcome === null
      ? null
      : outcome.kind === 'failed' && outcome.why === 'notGiven'
        ? 'notGiven'
        : 'failed');
  /** Set once the act went through: the password the app made, or null for a typed one, and the
   * owner's sign-in phone where the company holds one. */
  const [done, setDone] = useState<RootPasswordReply | null>(null);

  async function give(password: string | null) {
    const reply = await run(async () => {
      const confirm = await touch(api, passkeys, 'root-password', code);
      return { kind: 'set' as const, ...(await api.setRootPassword(code, { password, confirm })) };
    });
    if (!reply) return;
    setTyped({ code: '', first: '', again: '' });
    setDone({ made: reply.made, ownerPhone: reply.ownerPhone });
  }

  /** A box's refusal goes as the box is typed in. */
  const type = (box: keyof typeof typed, value: string) => {
    setTyped({ ...typed, [box]: value });
    if (typedWrong === { code: 'code', first: 'invalid', again: 'mismatch' }[box])
      setTypedWrong(null);
  };

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    setTypedWrong(null);
    clear();
    const none = typed.first === '' && typed.again === '';
    if (normaliseClientCode(typed.code) !== code) return setTypedWrong('code');
    if (!none && !passwordIsValid(typed.first)) return setTypedWrong('invalid');
    if (typed.first !== typed.again) return setTypedWrong('mismatch');
    void give(none ? null : typed.first);
  };

  const backLink = { href: companyAddress(code), children: client.name };

  if (done && done.made === null) {
    return (
      <PageShell title={t('operator.rootDoneTitle')} back={backLink} status="ready">
        <Stack gap="lg" maw={WIDTHS.column}>
          <FormMessage kind="success">
            {done.ownerPhone === undefined
              ? t('operator.rootDoneIntro')
              : t('operator.rootDonePhone', { phone: phoneShown(done.ownerPhone) })}
          </FormMessage>
        </Stack>
      </PageShell>
    );
  }
  return (
    <PageShell
      title={t('operator.rootPassword')}
      subtitle={t('operator.rootIntro')}
      back={backLink}
      status="ready"
    >
      <Stack gap="lg" maw={WIDTHS.column}>
        {/* a refusal of what was typed is said under its box; this is for the touch and the save */}
        {typedWrong === null && problem !== null && (
          <FormMessage kind="error">{t(PROBLEM[problem])}</FormMessage>
        )}
        <form onSubmit={submit} noValidate>
          <Panel>
            <Stack gap="lg">
              <TextInput
                label={t('operator.rootCodeLabel')}
                description={t('operator.rootCodeHint', { code: client.code })}
                autoCapitalize="none"
                autoComplete="off"
                required
                error={typedWrong === 'code' ? t(PROBLEM.code) : undefined}
                value={typed.code}
                onChange={(event) => type('code', event.currentTarget.value)}
              />
              <PasswordBox
                label={t('person.passwordNew')}
                required
                description={t('person.passwordHint')}
                autoComplete="new-password"
                error={typedWrong === 'invalid' ? t(PROBLEM.invalid) : undefined}
                value={typed.first}
                onChange={(event) => type('first', event.currentTarget.value)}
              />
              <PasswordBox
                label={t('person.passwordAgain')}
                required
                autoComplete="new-password"
                error={typedWrong === 'mismatch' ? t(PROBLEM.mismatch) : undefined}
                value={typed.again}
                onChange={(event) => type('again', event.currentTarget.value)}
              />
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
      </Stack>
      {done?.made != null && (
        <OwnerMessageSheet
          message={{
            kind: 'again',
            company: client.name,
            code,
            link: clientAddress(window.location.origin, code),
            phone: done.ownerPhone ?? null,
            rootName: ROOT_NAME,
            password: done.made,
          }}
          onDone={() => void navigate(companyAddress(code))}
        />
      )}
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
