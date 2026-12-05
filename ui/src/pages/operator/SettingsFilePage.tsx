import type { ClientListItem, ConfigDoc } from '@credo/shared';
import { Stack } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { ActionButton } from '../../components/atoms/ActionButton';
import { PageState } from '../../components/organisms/PageState';
import { companyAddress } from '../../companyGroups';
import { Loaded } from '../../frame/Loaded';
import { useLoad, type OperatorPageProps } from '../../page';
import { PageShell } from '../../parts/PageShell';
import { SettingsFile } from '../../parts/SettingsFile';

type FormProps = {
  client: ClientListItem;
  /** The client's settings as read. */
  doc: ConfigDoc;
};

/** The page of one client's settings file: its title, what it is for, the way back, and the file. */
function SettingsFileForm({ client, doc }: FormProps) {
  const { t } = useTranslation();
  return (
    <PageShell
      title={t('operator.settingsFileTitle', { name: client.name })}
      subtitle={t('operator.settingsFileIntro', { name: client.name })}
      back={{ href: companyAddress(client.code), children: client.name }}
      status="ready"
    >
      <SettingsFile config={doc.config} code={client.code} />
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
