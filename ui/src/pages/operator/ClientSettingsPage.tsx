import type { ConfigDoc } from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { companyAddress } from '../../companyGroups';
import type { ClientFormProps, OperatorPageProps } from '../../page';
import { ClientPage } from '../../parts/ClientPage';
import { clientCalls, SavedSettings } from '../../parts/SavedSettings';
import type { SavedGroup } from '../../settingsGroups';
import { useRootTag } from './useRootTag';

/** The root's own page of one group, drawn over a client's settings: a save goes by the operator's calls, in the root's place. */
function ClientSettingsForm({
  api,
  client,
  doc,
  put,
  check,
  group,
  onSignedOut,
}: ClientFormProps<ConfigDoc> & { group: SavedGroup['id'] }) {
  const { t } = useTranslation();
  const tag = useRootTag(api, client.code, group, onSignedOut);
  return (
    <SavedSettings
      calls={clientCalls(api, client.code)}
      code={client.code}
      group={group}
      logoMaker
      doc={doc}
      onDoc={put}
      check={check}
      onSignedOut={onSignedOut}
      head={{
        title: t(`settings.group.${group}.name`),
        tag,
        back: { href: companyAddress(client.code), children: client.name },
      }}
    />
  );
}

/**
 * One group of a client's settings (its brand, its languages, its prices, its stock or its reconciling) as its root sees them, at
 * `/operator/clients/:code/branding`, `…/languages`, `…/prices`, `…/stock` and `…/reconcile`: the root's own page over the client's
 * stored settings, saved by the operator in the root's place, without signing in as it. A code that
 * is not in the list is said so, with the way back.
 */
export function ClientSettingsPage({
  api,
  onSignedOut,
  group,
}: OperatorPageProps & { group: SavedGroup['id'] }) {
  return (
    <ClientPage
      api={api}
      onSignedOut={onSignedOut}
      readKey="client-settings"
      read={(code) => api.getClientSettings(code)}
      form={(props) => <ClientSettingsForm {...props} group={group} />}
    />
  );
}
