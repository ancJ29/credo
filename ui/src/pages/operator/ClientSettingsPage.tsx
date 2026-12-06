import type { ClientListItem, ConfigDoc } from '@credo/shared';
import { Stack } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { ActionButton } from '../../components/atoms/ActionButton';
import { PageState } from '../../components/organisms/PageState';
import { companyAddress } from '../../companyGroups';
import { Loaded } from '../../frame/Loaded';
import type { Api } from '../../api';
import { useLoad, type OperatorPageProps } from '../../page';
import { clientCalls, SavedSettings } from '../../parts/SavedSettings';
import type { SavedGroup } from '../../settingsGroups';

/** The words of each page's title, by the group it draws. */
const TITLES = {
  branding: 'operator.brandingTitle',
  languages: 'operator.languagesTitle',
} as const satisfies Record<SavedGroup['id'], string>;

type FormProps = {
  api: Api;
  client: ClientListItem;
  /** The client's settings as first read. */
  first: ConfigDoc;
  group: keyof typeof TITLES;
  onSignedOut: () => void;
};

/** The root's own page of one group, drawn over a client's settings: a save goes by the operator's calls, in the root's place. */
function ClientSettingsForm({ api, client, first, group, onSignedOut }: FormProps) {
  const { t } = useTranslation();
  /** The settings as read, as saved, or as a conflict's reload showed them. */
  const [doc, setDoc] = useState(first);
  return (
    <SavedSettings
      calls={clientCalls(api, client.code)}
      group={group}
      doc={doc}
      onDoc={setDoc}
      onSignedOut={onSignedOut}
      head={{
        title: t(TITLES[group], { name: client.name }),
        subtitle: t('operator.asRootIntro', { name: client.name }),
        back: { href: companyAddress(client.code), children: client.name },
      }}
    />
  );
}

/**
 * One group of a client's settings (its brand, or its languages) as its root sees them, at
 * `/operator/clients/:code/branding` and `…/languages`: the root's own page over the client's
 * stored settings, saved by the operator in the root's place, without signing in as it. A code that
 * is not in the list is said so, with the way back.
 */
export function ClientSettingsPage({
  api,
  onSignedOut,
  group,
}: OperatorPageProps & { group: keyof typeof TITLES }) {
  const { t } = useTranslation();
  const { code = '' } = useParams();
  const loaded = useLoad(
    ['client-settings', code],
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
        <ClientSettingsForm
          api={api}
          client={loaded.data.client}
          first={loaded.data.doc}
          group={group}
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
