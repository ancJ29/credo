import {
  readSettingsFile,
  SETTINGS_FILE_MAX_BYTES,
  type ClientListItem,
  type ConfigDoc,
} from '@credo/shared';
import { Stack } from '@mantine/core';
import { type SubmitEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { ActionButton } from '../../components/atoms/ActionButton';
import { PageState } from '../../components/organisms/PageState';
import { companyAddress } from '../../companyGroups';
import { Loaded } from '../../frame/Loaded';
import type { Api } from '../../api';
import { refusal, useLoad, type OperatorPageProps } from '../../page';
import { changedSettings, SettingsFile, type ChosenRead } from '../../parts/SettingsFile';
import { TicksPage, useSavedFades } from '../../parts/TicksPage';
import { FIELD_WORDS } from '../../settingsGroups';

type Outcome = 'saved' | 'failed' | 'conflict' | null;

const OUTCOME = {
  failed: { kind: 'error', word: 'settings.file.saveFailed' },
  conflict: { kind: 'warning', word: 'settings.file.conflict' },
} as const;

type FormProps = {
  api: Api;
  client: ClientListItem;
  /** The client's settings as first read. */
  first: ConfigDoc;
  onSignedOut: () => void;
};

/** A chosen file read at once: refused unread when it is over the bound, a decode that fails (not UTF-8) read as text that is not JSON, else the file's text read. (Never `FileReader`: the walks page's jsdom refuses it for a file of another realm.) */
async function readChosen(file: File): Promise<ChosenRead> {
  if (file.size > SETTINGS_FILE_MAX_BYTES) {
    return { kind: 'refused', problems: [{ kind: 'tooBig' }] };
  }
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
  } catch {
    return { kind: 'refused', problems: [{ kind: 'not-json' }] };
  }
  return readSettingsFile(text);
}

/**
 * The page of one client's settings file: its title, what it is for, the way back, the file, and the file chosen to read, saved as the staff switches are: the save bar names the settings the file would change, "Lưu thay đổi" sends the file's settings whole over the version read, "Hoàn tác" drops the file. Saved, the answer is the settings now and the file is cleared; over newer settings, the table compares the file with those and nothing is saved; any other refusal keeps the file.
 */
function SettingsFileForm({ api, client, first, onSignedOut }: FormProps) {
  const { t } = useTranslation();
  /** The settings as read, as saved, or as a conflict showed them. */
  const [doc, setDoc] = useState(first);
  const [read, setRead] = useState<ChosenRead | null>(null);
  /** Counts the files cleared, so the file field starts empty again. */
  const [cleared, setCleared] = useState(0);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [busy, setBusy] = useState(false);
  useSavedFades(outcome, setOutcome);
  const file = read?.kind === 'read' ? read.settings : null;
  const changed = file
    ? changedSettings(doc.config, file).map((setting) => t(FIELD_WORDS[setting]))
    : [];
  /** The file chosen last: a read that ends after another choice is not of it and is dropped. */
  const chosenLast = useRef<File | null>(null);
  const choose = (chosen: File | null) => {
    chosenLast.current = chosen;
    setOutcome(null);
    if (chosen === null) setRead(null);
    else
      void readChosen(chosen).then((result) => {
        if (chosenLast.current === chosen) setRead(result);
      });
  };
  const drop = () => {
    chosenLast.current = null;
    setOutcome(null);
    setRead(null);
    setCleared((count) => count + 1);
  };

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (file === null) return;
    setBusy(true);
    try {
      const result = await api.setClientSettings(client.code, {
        config: file,
        version: doc.version,
      });
      if (result.kind === 'saved') {
        setDoc(result.doc);
        drop();
      } else setDoc(result.current);
      setOutcome(result.kind);
    } catch (error) {
      refusal(error, { onSignedOut });
      setOutcome('failed');
    }
    setBusy(false);
  }

  return (
    <TicksPage
      title={t('operator.settingsFileTitle', { name: client.name })}
      intro={t('operator.settingsFileIntro', { name: client.name })}
      back={{ href: companyAddress(client.code), children: client.name }}
      saved={outcome === 'saved'}
      message={
        outcome === null || outcome === 'saved'
          ? undefined
          : { kind: OUTCOME[outcome].kind, text: t(OUTCOME[outcome].word) }
      }
      changed={changed}
      busy={busy}
      onUndo={drop}
      onSubmit={(event) => void save(event)}
    >
      <SettingsFile
        key={cleared}
        config={doc.config}
        code={client.code}
        read={read}
        onChoose={choose}
      />
    </TicksPage>
  );
}

/**
 * One client's settings as a JSON file, at `/operator/clients/:code/settings-file`: the stored
 * settings (name, description, colour, layout and languages) to download or to copy, so the same
 * settings can be taken to another client. A code that is not in the list is said so, with the
 * way back.
 */
export function SettingsFilePage({ api, onSignedOut }: OperatorPageProps) {
  const { t } = useTranslation();
  const { code = '' } = useParams();
  const loaded = useLoad(
    ['settings-file', code],
    async () => {
      const client = (await api.listClients()).find((item) => item.code === code);
      return client ? { client, doc: await api.getClientSettings(code) } : null;
    },
    { onSignedOut },
    { fresh: true },
  );
  return (
    <Loaded status={loaded.status} onRetry={loaded.reload}>
      {loaded.data ? (
        <SettingsFileForm
          api={api}
          client={loaded.data.client}
          first={loaded.data.doc}
          onSignedOut={onSignedOut}
        />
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
