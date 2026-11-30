import type { ClientListItem, StaffSwitches, StaffSwitchesReply } from '@credo/shared';
import { Checkbox, Stack } from '@mantine/core';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import type { Api } from '../../api';
import { ActionButton } from '../../components/atoms/ActionButton';
import { TickGroup } from '../../components/molecules/TickGroup';
import { PageState } from '../../components/organisms/PageState';
import { companyAddress, SWITCH_WORDS } from '../../companyGroups';
import { Loaded } from '../../frame/Loaded';
import { refusal, useLoad } from '../../page';
import { TicksPage, useSavedFades } from '../../parts/TicksPage';

type Props = { api: Api; onSignedOut: () => void };

type Outcome = 'saved' | 'failed' | 'conflict' | null;

const OUTCOME = {
  failed: { kind: 'error', word: 'operator.switchesFailed' },
  conflict: { kind: 'warning', word: 'operator.switchesConflict' },
} as const;

/** The items under "personal information", after the three above them. */
const PERSONAL = SWITCH_WORDS.slice(3);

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
  useSavedFades(outcome, setOutcome);
  const ticks = draft ?? doc.switches;
  const changed = SWITCH_WORDS.filter(([key]) => ticks[key] !== doc.switches[key]).map(([, word]) =>
    t(word),
  );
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
    <TicksPage
      title={t('operator.switchesTitle', { name: client.name })}
      intro={`${t('operator.switchesIntro', { name: client.name })} ${t('settings.savesWithBar')}`}
      back={{ href: companyAddress(client.code), children: client.name }}
      saved={outcome === 'saved'}
      message={
        outcome === null || outcome === 'saved'
          ? undefined
          : { kind: OUTCOME[outcome].kind, text: t(OUTCOME[outcome].word) }
      }
      subject={t('operator.staffSwitches')}
      changed={changed}
      busy={busy}
      onUndo={() => setDraft(null)}
      onSubmit={(event) => void save(event)}
    >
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
      </Stack>
    </TicksPage>
  );
}

/**
 * What credo's operator switches on for a company's people, at `/operator/clients/:code/staff`: the
 * short name, the photo, the second phone and the personal items, each a tick, saved as the root's settings are, over the tag read: the save bar while a tick differs from what is saved, "Saved" by the title for a few seconds after.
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
