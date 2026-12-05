import {
  readSettingsFile,
  SETTINGS_FILE_MAX_BYTES,
  type ClientListItem,
  type ConfigDoc,
} from '@credo/shared';
import { Stack } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { ActionButton } from '../../components/atoms/ActionButton';
import { PageState } from '../../components/organisms/PageState';
import { companyAddress } from '../../companyGroups';
import { Loaded } from '../../frame/Loaded';
import { useLoad, type OperatorPageProps } from '../../page';
import { PageShell } from '../../parts/PageShell';
import { SettingsFile, type ChosenRead } from '../../parts/SettingsFile';

type FormProps = {
  client: ClientListItem;
  /** The client's settings as read. */
  doc: ConfigDoc;
};

/** A chosen file read at once: refused unread when it is over the bound, a decode that fails (not UTF-8) read as text that is not JSON, else the file's text read. (Never `FileReader`: the walks page's jsdom refuses it for a file of another realm.) */
async function readChosen(file: File): Promise<ChosenRead> {
  if (file.size > SETTINGS_FILE_MAX_BYTES) {
    return { kind: 'refused', problems: [{ kind: 'tooBig' }] };
  }
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
      await file.arrayBuffer(),
    );
  } catch {
    return { kind: 'refused', problems: [{ kind: 'not-json' }] };
  }
  return readSettingsFile(text);
}

/** The page of one client's settings file: its title, what it is for, the way back, the file, and the file chosen to read (held here, where the save will take it from). */
function SettingsFileForm({ client, doc }: FormProps) {
  const { t } = useTranslation();
  const [read, setRead] = useState<ChosenRead | null>(null);
  const choose = (file: File | null) => {
    if (file === null) setRead(null);
    else void readChosen(file).then(setRead);
  };
  return (
    <PageShell
      title={t('operator.settingsFileTitle', { name: client.name })}
      subtitle={t('operator.settingsFileIntro', { name: client.name })}
      back={{ href: companyAddress(client.code), children: client.name }}
      status="ready"
    >
      <SettingsFile config={doc.config} code={client.code} read={read} onChoose={choose} />
    </PageShell>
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
        <SettingsFileForm {...loaded.data} />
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
