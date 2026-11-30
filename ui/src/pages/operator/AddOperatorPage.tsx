import { operatorNameSchema } from '@credo/shared';
import { Stack, Text, TextInput } from '@mantine/core';
import { ActionRow } from '../../components/atoms/ActionRow';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Api } from '../../api';
import { CopyText } from '../../components/molecules/CopyText';
import { refusal } from '../../page';
import { PasskeyNotGiven, type Passkeys } from '../../passkeys';
import { touch } from '../../touch';
import { TYPE } from '../../design-system/tokens';
import { FormMessage } from '../../components/molecules/FormMessage';
import { ActionButton } from '../../components/atoms/ActionButton';
import { Panel } from '../../components/organisms/Panel';
import { PageShell } from '../../parts/PageShell';

type Props = { api: Api; passkeys: Passkeys; onSignedOut: () => void };

type Problem = 'invalid' | 'taken' | 'notGiven' | 'failed';

const PROBLEM = {
  invalid: 'team.nameInvalid',
  taken: 'team.taken',
  notGiven: 'passkey.notGiven',
  failed: 'team.failed',
} as const;

const READ_ONLY = { input: { fontFamily: 'ui-monospace, monospace' } };

/**
 * Adding an operator, at `/operator/operators/new`: a name, then a fresh touch of the operator's own
 * passkey, then the join link shown once to copy and send. The link is held in this page's state
 * alone, so a reload or a step away loses it. A name already there is refused and the name stays.
 */
export function AddOperatorPage({ api, passkeys, onSignedOut }: Props) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  /** Set once the operator is added: the name as made and the link to send. */
  const [made, setMade] = useState<{ name: string; link: string } | null>(null);

  async function give(checked: string) {
    setBusy(true);
    try {
      const confirm = await touch(api, passkeys, 'add-operator');
      const result = await api.addOperator({ name: checked, confirm });
      if (result.kind === 'taken') setProblem('taken');
      else {
        setName('');
        setMade({ name: checked, link: `${window.location.origin}${result.link}` });
      }
    } catch (error) {
      refusal(error, { onSignedOut });
      setProblem(error instanceof PasskeyNotGiven ? 'notGiven' : 'failed');
    }
    setBusy(false);
  }

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    setProblem(null);
    const checked = operatorNameSchema.safeParse(name);
    if (!checked.success) return setProblem('invalid');
    void give(checked.data);
  };

  const list = { href: '/operator/operators', children: t('nav.operators') };

  return made ? (
    <PageShell title={t('team.addedTitle')} back={list} status="ready">
      <FormMessage kind="success">{t('team.addedIntro', { name: made.name })}</FormMessage>
      <Panel>
        <TextInput
          label={t('team.link')}
          value={made.link}
          readOnly
          styles={READ_ONLY}
          rightSectionWidth={96}
          rightSection={
            <CopyText value={made.link} label={t('operator.copy')} about={t('team.link')} />
          }
        />
      </Panel>
      <ActionRow>
        <ActionButton meaning="main" to="/operator/operators">
          {t('team.back')}
        </ActionButton>
        <ActionButton meaning="other" onClick={() => setMade(null)}>
          {t('team.another')}
        </ActionButton>
      </ActionRow>
    </PageShell>
  ) : (
    <PageShell title={t('team.newTitle')} subtitle={t('team.newIntro')} back={list} status="ready">
      {problem !== null && (
        <FormMessage kind={problem === 'taken' ? 'warning' : 'error'}>
          {t(PROBLEM[problem])}
        </FormMessage>
      )}
      <form onSubmit={submit}>
        <Panel>
          <Stack gap="lg">
            <TextInput
              label={t('team.nameLabel')}
              description={t('team.nameHint')}
              autoComplete="off"
              required
              error={problem === 'invalid' || problem === 'taken'}
              value={name}
              onChange={(event) => setName(event.currentTarget.value)}
            />
            <Text {...TYPE.caption}>{t('team.touch')}</Text>
            <ActionRow>
              <ActionButton meaning="main" submit busy={busy}>
                {t('team.make')}
              </ActionButton>
              <ActionButton meaning="other" to="/operator/operators">
                {t('parts.cancel')}
              </ActionButton>
            </ActionRow>
          </Stack>
        </Panel>
      </form>
    </PageShell>
  );
}
