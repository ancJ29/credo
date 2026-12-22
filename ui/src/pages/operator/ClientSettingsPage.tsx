import type { ConfigDoc } from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { companyAddress } from '../../companyGroups';
import type { ClientFormProps, OperatorPageProps } from '../../page';
import { ClientPage } from '../../parts/ClientPage';
import { clientCalls, SavedSettings } from '../../parts/SavedSettings';
import type { SavedGroup } from '../../settingsGroups';

/** The words of each page's title, by the group it draws: the company's own choice about prices is its own, never the operator's. */
const TITLES = {
  branding: 'operator.brandingTitle',
  languages: 'operator.languagesTitle',
} as const satisfies Record<Exclude<SavedGroup['id'], 'prices' | 'stock'>, string>;

/** The root's own page of one group, drawn over a client's settings: a save goes by the operator's calls, in the root's place. */
function ClientSettingsForm({
  api,
  client,
  doc,
  put,
  check,
  group,
  onSignedOut,
}: ClientFormProps<ConfigDoc> & { group: keyof typeof TITLES }) {
  const { t } = useTranslation();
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
        title: t(TITLES[group], { name: client.name }),
        subtitle: t('operator.asRootIntro'),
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
