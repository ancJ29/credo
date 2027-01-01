import { PASSWORD_CHECKS, passwordIsValid, type SessionReply } from '@credo/shared';
import { Box, Stack } from '@mantine/core';
import { CheckList } from '../../components/atoms/CheckList';
import { PasswordBox } from '../../components/atoms/PasswordBox';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PageProps } from '../../page';
import { useSave } from '../../useSave';
import { waitWords } from '../../waitWords';
import { ActionButton } from '../../components/atoms/ActionButton';
import { SettingsSection } from '../../components/molecules/SettingsSection';
import { FormMessage } from '../../components/molecules/FormMessage';
import { Panel } from '../../components/organisms/Panel';
import { WIDTHS } from '../../design-system/tokens';
import { usePhone } from '../../usePhone';
import { OwnHead } from '../../parts/OwnHead';

const OUTCOME_WORDS = {
  changed: 'ownPassword.changed',
  empty: 'ownPassword.currentEmpty',
  wrong: 'ownPassword.wrong',
  invalid: 'ownPassword.invalid',
  mismatch: 'ownPassword.mismatch',
  failed: 'ownPassword.failed',
} as const;

type Props = PageProps & {
  /** The session that replaces the one held: every other device is signed out. */
  onSession: (session: SessionReply) => void;
};

/** One's own password, for anyone signed in: the current one first, then the new one typed twice. */
export function OwnPasswordPage(props: Props) {
  const { t } = useTranslation();
  const phone = usePhone();
  const [typed, setTyped] = useState({ current: '', next: '', again: '' });
  const save = useSave<never>(props);
  /** What the page or the call's own answer says; a call that failed is the save's outcome. */
  const [said, setSaid] = useState<keyof typeof OUTCOME_WORDS | 'wait' | null>(null);
  const [waitSeconds, setWaitSeconds] = useState(0);
  const outcome = save.outcome ? 'failed' : said;
  /** The words of an outcome that is one box's fault, drawn under that box. */
  const under = (...faults: (keyof typeof OUTCOME_WORDS)[]) => {
    const fault = faults.find((one) => one === outcome);
    return fault && t(OUTCOME_WORDS[fault]);
  };
  const boxed = ['empty', 'wrong', 'invalid', 'mismatch'].includes(outcome ?? '');

  async function change(event: SubmitEvent) {
    event.preventDefault();
    save.clear();
    if (typed.current === '') return setSaid('empty');
    if (!passwordIsValid(typed.next)) return setSaid('invalid');
    if (typed.next !== typed.again) return setSaid('mismatch');
    setSaid(null);
    const result = await save.run(() => props.api.changePassword(typed.current, typed.next));
    if (result === null) return;
    if (result.kind === 'wrong') return setSaid('wrong');
    if (result.kind === 'wait') {
      setWaitSeconds(result.seconds);
      return setSaid('wait');
    }
    setTyped({ current: '', next: '', again: '' });
    setSaid('changed');
    props.onSession(result.session);
  }

  return (
    <Stack gap="md">
      <OwnHead title={t('ownPassword.title')} parent="profile" />
      <SettingsSection split wide line={t('ownPassword.text')}>
        <Stack gap="md" maw={WIDTHS.column}>
          {outcome !== null && !boxed && (
            <FormMessage kind={outcome === 'changed' ? 'success' : 'error'}>
              {outcome === 'wait' ? waitWords(t, waitSeconds) : t(OUTCOME_WORDS[outcome])}
            </FormMessage>
          )}
          <Panel>
            <form onSubmit={(event) => void change(event)} noValidate>
              <Stack gap="sm">
                <PasswordBox
                  label={t('ownPassword.current')}
                  required
                  autoComplete="current-password"
                  error={under('empty', 'wrong')}
                  value={typed.current}
                  onChange={(event) => setTyped({ ...typed, current: event.currentTarget.value })}
                />
                <PasswordBox
                  label={t('ownPassword.new')}
                  rules={t('person.passwordHint')}
                  required
                  autoComplete="new-password"
                  error={under('invalid')}
                  value={typed.next}
                  onChange={(event) => setTyped({ ...typed, next: event.currentTarget.value })}
                />
                <PasswordBox
                  label={t('ownPassword.again')}
                  required
                  autoComplete="new-password"
                  error={under('mismatch')}
                  value={typed.again}
                  onChange={(event) => setTyped({ ...typed, again: event.currentTarget.value })}
                />
                <CheckList
                  lines={PASSWORD_CHECKS.map(({ key, met }) => ({
                    text: t(`person.passwordRules.${key}`),
                    met: met(typed.next),
                  }))}
                />
                <Box mt={phone ? 'md' : undefined}>
                  <ActionButton meaning="main" submit wide={phone} busy={save.busy}>
                    {t('ownPassword.submit')}
                  </ActionButton>
                </Box>
              </Stack>
            </form>
          </Panel>
        </Stack>
      </SettingsSection>
    </Stack>
  );
}
