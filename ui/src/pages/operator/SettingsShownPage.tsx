import type { ClientSettingsShownReply, SettingsShown } from '@credo/shared';
import { Checkbox, Stack } from '@mantine/core';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { companyAddress, SHOWN_WORDS } from '../../companyGroups';
import type { ClientFormProps, OperatorPageProps } from '../../page';
import { ClientPage } from '../../parts/ClientPage';
import { TicksPage, useSavedFades } from '../../parts/TicksPage';
import { useSave } from '../../useSave';

function ShownForm({
  api,
  client,
  doc: first,
  onSignedOut,
}: ClientFormProps<ClientSettingsShownReply>) {
  const { t } = useTranslation();
  /** The groups as read, as saved, or as a conflict showed them. */
  const [doc, setDoc] = useState(first);
  /** The ticks as changed here and not yet saved. */
  const [draft, setDraft] = useState<SettingsShown | null>(null);
  /** Whether the "Saved" mark is by the title: it fades after a few seconds. */
  const [saved, setSaved] = useState<'saved' | null>(null);
  const { busy, outcome, run, clear } = useSave<ClientSettingsShownReply>({ onSignedOut });
  useSavedFades(saved, setSaved);
  const ticks = draft ?? doc.shown;
  const changed = SHOWN_WORDS.filter(([key]) => ticks[key] !== doc.shown[key]).map(([, word]) =>
    t(word),
  );
  const tick = (key: keyof SettingsShown, ticked: boolean) =>
    setDraft((was) => ({ ...(was ?? doc.shown), [key]: ticked }));

  async function save(event: SubmitEvent) {
    event.preventDefault();
    setSaved(null);
    const done = await run(async () => {
      const result = await api.setSettingsShown(client.code, {
        shown: ticks,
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
      title={t('operator.shownTitle', { name: client.name })}
      intro={t('operator.shownIntro', { name: client.name })}
      back={{ href: companyAddress(client.code), children: client.name }}
      saved={saved === 'saved'}
      message={
        outcome === null
          ? undefined
          : outcome.kind === 'conflict'
            ? { kind: 'warning', text: t('operator.shownConflict') }
            : { kind: 'error', text: t('operator.shownFailed') }
      }
      changed={changed}
      busy={busy}
      onUndo={() => {
        setDraft(null);
        clear();
      }}
      onSubmit={(event) => void save(event)}
    >
      <Stack gap="lg">
        {SHOWN_WORDS.map(([key, label, line]) => (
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
 * The groups of its Settings a company is shown, as credo's operator chooses them, at
 * `/operator/clients/:code/settings-shown`: three ticks (Branding, Languages, Staff), each the root's
 * group's name over what it holds, any of them off; saved as the root's settings are, over the tag
 * read: the save bar while a tick differs from what is saved, "Saved" by the title for a few seconds
 * after. A save over a newer one shows the ticks as they are now; a failure keeps what was ticked.
 * Credo sees and sets every group whatever is ticked here.
 */
export function SettingsShownPage({ api, onSignedOut }: OperatorPageProps) {
  return (
    <ClientPage
      api={api}
      onSignedOut={onSignedOut}
      readKey="settings-shown"
      read={(code) => api.getSettingsShown(code)}
      form={(props) => <ShownForm {...props} />}
    />
  );
}
