import { operatorNameSchema } from '@credo/shared';
import { Box, Stack, TextInput } from '@mantine/core';
import { ActionRow } from '../../components/atoms/ActionRow';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CopyText } from '../../components/molecules/CopyText';
import { type OperatorPageProps } from '../../page';
import { type Passkeys } from '../../passkeys';
import { touch } from '../../touch';
import { useSave } from '../../useSave';
import { WIDTHS } from '../../design-system/tokens';
import { FormMessage } from '../../components/molecules/FormMessage';
import { ActionButton } from '../../components/atoms/ActionButton';
import { Panel } from '../../components/organisms/Panel';
import { PageShell } from '../../parts/PageShell';

type Problem = 'invalid' | 'taken' | 'notGiven' | 'failed';

const PROBLEM = {
  invalid: 'team.nameInvalid',
  taken: 'team.taken',
  notGiven: 'passkey.notGiven',
  failed: 'team.failed',
} as const;

/**
 * Adding an operator, at `/operator/operators/new`: a name, then a fresh touch of the operator's own
 * passkey, then the join link shown once to copy and send. The link is held in this page's state
 * alone, so a reload or a step away loses it. A name already there is refused and the name stays. The page keeps the
 * forms' column, as the new company's does, never the page's width.
 */
export function AddOperatorPage({
  api,
  passkeys,
  onSignedOut,
}: OperatorPageProps & { passkeys: Passkeys }) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  /** What is wrong with the name: not one the rule allows, or one already there. */
  const [nameWrong, setNameWrong] = useState<'invalid' | 'taken' | null>(null);
  const { busy, outcome, run, clear } = useSave<null>({ onSignedOut });
  const problem: Problem | null =
    nameWrong ??
    (outcome === null
      ? null
      : outcome.kind === 'failed' && outcome.why === 'notGiven'
        ? 'notGiven'
        : 'failed');
  /** Set once the operator is added: the name as made and the link to send. */
  const [made, setMade] = useState<{ name: string; link: string } | null>(null);

  async function give(checked: string) {
    const result = await run(async () => {
      const confirm = await touch(api, passkeys, 'add-operator');
      return await api.addOperator({ name: checked, confirm });
    });
    if (result === null) return;
    if (result.kind === 'taken') return setNameWrong('taken');
    setName('');
    setMade({ name: checked, link: `${window.location.origin}${result.link}` });
  }

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    setNameWrong(null);
    clear();
    const checked = operatorNameSchema.safeParse(name);
    if (!checked.success) return setNameWrong('invalid');
    void give(checked.data);
  };

  const list = { href: '/operator/operators', children: t('nav.operators') };

  return made ? (
    <PageShell title={t('team.addedTitle')} back={list} status="ready">
      <Stack gap="lg" maw={WIDTHS.column}>
        <FormMessage kind="success">{t('team.addedIntro', { name: made.name })}</FormMessage>
        <Box data-open-form>
          <CopyText
            value={made.link}
            label={t('operator.copy')}
            about={t('team.link')}
            field={t('team.link')}
          />
        </Box>
        <ActionRow>
          <ActionButton meaning="main" to="/operator/operators">
            {t('team.back')}
          </ActionButton>
          <ActionButton meaning="other" onClick={() => setMade(null)}>
            {t('team.another')}
          </ActionButton>
        </ActionRow>
      </Stack>
    </PageShell>
  ) : (
    <PageShell title={t('team.newTitle')} back={list} status="ready">
      <Stack gap="lg" maw={WIDTHS.column}>
        {/* a refusal of the name is said under its box; this is for the touch and the save */}
        {(problem === 'notGiven' || problem === 'failed') && (
          <FormMessage kind="error">{t(PROBLEM[problem])}</FormMessage>
        )}
        <form onSubmit={submit} noValidate>
          <Panel>
            <Stack gap="lg">
              <TextInput
                label={t('team.nameLabel')}
                autoComplete="off"
                required
                error={nameWrong !== null && t(PROBLEM[nameWrong])}
                value={name}
                onChange={(event) => {
                  setName(event.currentTarget.value);
                  setNameWrong(null);
                }}
              />
              <ActionRow>
                <ActionButton meaning="other" to="/operator/operators">
                  {t('parts.cancel')}
                </ActionButton>
                <ActionButton meaning="main" submit busy={busy}>
                  {t('team.make')}
                </ActionButton>
              </ActionRow>
            </Stack>
          </Panel>
        </form>
      </Stack>
    </PageShell>
  );
}
