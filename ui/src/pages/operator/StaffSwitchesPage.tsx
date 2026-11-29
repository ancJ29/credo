import type { ClientListItem, StaffSwitches, StaffSwitchesReply } from '@credo/shared';
import { Checkbox, Paper, Stack, Text } from '@mantine/core';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import type { Api } from '../../api';
import { ActionButton } from '../../components/atoms/ActionButton';
import { ActionRow } from '../../components/molecules/ActionRow';
import { FormMessage } from '../../components/molecules/FormMessage';
import { TickGroup } from '../../components/molecules/TickGroup';
import { PageHeader } from '../../components/organisms/PageHeader';
import { PageState } from '../../components/organisms/PageState';
import { Loaded } from '../../frame/Loaded';
import { refusal, useLoad } from '../../page';

type Props = { api: Api; onSignedOut: () => void };

type Outcome = 'saved' | 'failed' | 'conflict' | null;

const OUTCOME = {
  saved: { kind: 'success', word: 'operator.switchesSaved' },
  failed: { kind: 'error', word: 'operator.switchesFailed' },
  conflict: { kind: 'warning', word: 'operator.switchesConflict' },
} as const;

/** The items under "personal information", in the order the mock draws them. */
const PERSONAL = [
  ['idCard', 'setup.fieldIdCard'],
  ['licence', 'setup.fieldLicence'],
  ['birthDate', 'setup.fieldBirthDate'],
  ['startDate', 'setup.fieldStartDate'],
  ['address', 'setup.fieldAddress'],
] as const;

type FormProps = {
  api: Api;
  client: ClientListItem;
  /** The switches as first read. */
  first: StaffSwitchesReply;
  onSignedOut: () => void;
};

function SwitchesForm({ api, client, first, onSignedOut }: FormProps) {
  const { t } = useTranslation();
  /** The switches as read, as saved, or as a conflict showed them. */
  const [doc, setDoc] = useState(first);
  /** The ticks as changed here and not yet saved. */
  const [draft, setDraft] = useState<StaffSwitches | null>(null);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [busy, setBusy] = useState(false);
  const ticks = draft ?? doc.switches;
  const tick = (key: keyof StaffSwitches, ticked: boolean) =>
    setDraft((was) => ({ ...(was ?? doc.switches), [key]: ticked }));

  async function save(event: SubmitEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const result = await api.setStaffSwitches(client.code, {
        switches: ticks,
        version: doc.version,
      });
      setDoc(result.kind === 'saved' ? result.doc : result.current);
      setDraft(null);
      setOutcome(result.kind === 'saved' ? 'saved' : 'conflict');
    } catch (error) {
      refusal(error, { onSignedOut });
      setOutcome('failed');
    }
    setBusy(false);
  }

  return (
    <Stack gap="lg">
      <div>
        <PageHeader title={t('operator.switchesTitle', { name: client.name })} />
        <Text c="dimmed">{t('operator.switchesIntro', { name: client.name })}</Text>
      </div>
      {outcome !== null && (
        <FormMessage kind={OUTCOME[outcome].kind}>{t(OUTCOME[outcome].word)}</FormMessage>
      )}
      <form onSubmit={(event) => void save(event)}>
        <Paper withBorder p="md">
          <Stack gap="lg">
            <Checkbox
              label={t('setup.fieldShortName')}
              description={t('operator.switchesShortNameLine')}
              checked={ticks.shortName}
              onChange={(event) => tick('shortName', event.currentTarget.checked)}
            />
            <Checkbox
              label={t('setup.fieldPhoto')}
              description={t('operator.switchesPhotoLine')}
              checked={ticks.avatar}
              onChange={(event) => tick('avatar', event.currentTarget.checked)}
            />
            <Checkbox
              label={t('setup.fieldPersonalPhone')}
              description={t('operator.switchesPhoneLine')}
              checked={ticks.personalPhone}
              onChange={(event) => tick('personalPhone', event.currentTarget.checked)}
            />
            <TickGroup
              label={t('setup.fieldPersonal')}
              line={t('setup.fieldPersonalLine')}
              note={t('setup.fieldPersonalNote')}
              items={PERSONAL.map(([key, word]) => ({ key, label: t(word), ticked: ticks[key] }))}
              onChange={(key, ticked) => tick(key as keyof StaffSwitches, ticked)}
            />
            <ActionRow>
              <ActionButton meaning="main" submit busy={busy}>
                {t('operator.switchesSave')}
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
 * What credo's operator switches on for a company's people, at `/operator/clients/:code/staff`: the
 * short name, the photo, the second phone and the personal items, each a tick, saved on one button over the tag read.
 * A save over a newer one shows the ticks as they are now; a failure keeps what was ticked. The
 * company's root sees the result and cannot change it.
 */
export function StaffSwitchesPage({ api, onSignedOut }: Props) {
  const { t } = useTranslation();
  const { code = '' } = useParams();
  const loaded = useLoad(
    ['staff-switches', code],
    async () => {
      const client = (await api.listClients()).find((item) => item.code === code);
      return client ? { client, first: await api.getStaffSwitches(code) } : null;
    },
    { onSignedOut },
    { fresh: true },
  );
  return (
    <Loaded status={loaded.status} onRetry={loaded.reload}>
      {loaded.data ? (
        <SwitchesForm api={api} onSignedOut={onSignedOut} {...loaded.data} />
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
