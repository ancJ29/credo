import type { StaffSwitches, StaffSwitchesReply } from '@credo/shared';
import { Checkbox, Stack } from '@mantine/core';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TickGroup } from '../../components/molecules/TickGroup';
import { companyAddress, SWITCH_WORDS } from '../../companyGroups';
import type { ClientFormProps, OperatorPageProps } from '../../page';
import { ClientPage } from '../../parts/ClientPage';
import { TicksPage, useSavedFades } from '../../parts/TicksPage';
import { useSave } from '../../useSave';

/** The items under "personal information", after the three above them. */
const PERSONAL = SWITCH_WORDS.slice(3);

function SwitchesForm({
  api,
  client,
  doc: first,
  onSignedOut,
}: ClientFormProps<StaffSwitchesReply>) {
  const { t } = useTranslation();
  /** The switches as read, as saved, or as a conflict showed them. */
  const [doc, setDoc] = useState(first);
  /** The ticks as changed here and not yet saved. */
  const [draft, setDraft] = useState<StaffSwitches | null>(null);
  /** Whether the "Saved" mark is by the title: it fades after a few seconds. */
  const [saved, setSaved] = useState<'saved' | null>(null);
  const { busy, outcome, run } = useSave<StaffSwitchesReply>({ onSignedOut });
  useSavedFades(saved, setSaved);
  const ticks = draft ?? doc.switches;
  const changed = SWITCH_WORDS.filter(([key]) => ticks[key] !== doc.switches[key]).map(([, word]) =>
    t(word),
  );
  const tick = (key: keyof StaffSwitches, ticked: boolean) =>
    setDraft((was) => ({ ...(was ?? doc.switches), [key]: ticked }));

  async function save(event: SubmitEvent) {
    event.preventDefault();
    setSaved(null);
    const done = await run(async () => {
      const result = await api.setStaffSwitches(client.code, {
        switches: ticks,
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
      title={t('operator.switchesTitle', { name: client.name })}
      intro={t('operator.switchesIntro')}
      back={{ href: companyAddress(client.code), children: client.name }}
      saved={saved === 'saved'}
      message={
        outcome === null
          ? undefined
          : outcome.kind === 'conflict'
            ? { kind: 'warning', text: t('operator.switchesConflict') }
            : { kind: 'error', text: t('operator.switchesFailed') }
      }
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
          checked={ticks.personalPhone}
          onChange={(event) => tick('personalPhone', event.currentTarget.checked)}
        />
        <TickGroup
          label={t('setup.fieldPersonal')}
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
export function StaffSwitchesPage({ api, onSignedOut }: OperatorPageProps) {
  return (
    <ClientPage
      api={api}
      onSignedOut={onSignedOut}
      readKey="staff-switches"
      read={(code) => api.getStaffSwitches(code)}
      form={(props) => <SwitchesForm {...props} />}
    />
  );
}
