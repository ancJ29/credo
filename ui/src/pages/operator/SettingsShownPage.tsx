import type { ClientSettingsShownReply } from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { companyAddress } from '../../companyGroups';
import { SHOWN_WORDS } from '../../companySections';
import type { ClientFormProps, OperatorPageProps } from '../../page';
import { ClientPage } from '../../parts/ClientPage';
import { ShownTicks } from '../../parts/ShownTicks';
import { TicksPage, useTicks } from '../../parts/TicksPage';

function ShownForm({ api, client, doc, onSignedOut }: ClientFormProps<ClientSettingsShownReply>) {
  const { t } = useTranslation();
  const { ticks, tick, page } = useTicks({
    doc,
    ticksOf: (read) => read.shown,
    words: SHOWN_WORDS,
    text: { failed: t('operator.shownFailed'), conflict: t('operator.shownConflict') },
    save: (shown, version) => api.setSettingsShown(client.code, { shown, version }),
    onSignedOut,
  });
  return (
    <TicksPage
      title={t('operator.shown')}
      back={{ href: companyAddress(client.code), children: client.name }}
      {...page}
    >
      <ShownTicks ticks={ticks} onTick={tick} />
    </TicksPage>
  );
}

/**
 * The groups of its Settings a company is shown, as credo's operator chooses them, at
 * `/operator/clients/:code/settings-shown`: ten ticks, one for each section of the root's Settings, in the four groups the company's page draws, any of them off; saved as the root's settings are, over the tag
 * read: the save bar while a tick differs from what is saved, "Saved" by the title for a few seconds
 * after. A save over a newer one keeps what was ticked and offers the other's version; a failure keeps it too.
 * Credo sees and sets every section whatever is ticked here.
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
