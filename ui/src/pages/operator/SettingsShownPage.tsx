import type { ClientSettingsShownReply } from '@credo/shared';
import { Checkbox, Stack } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { companyAddress, SHOWN_WORDS } from '../../companyGroups';
import type { ClientFormProps, OperatorPageProps } from '../../page';
import { ClientPage } from '../../parts/ClientPage';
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
      title={t('operator.shownTitle', { name: client.name })}
      back={{ href: companyAddress(client.code), children: client.name }}
      {...page}
    >
      <Stack gap="lg">
        {SHOWN_WORDS.map(([key, label]) => (
          <Checkbox
            key={key}
            label={t(label)}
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
 * `/operator/clients/:code/settings-shown`: nine ticks, one for each section of the root's Settings (Branding, Languages,
 * Staff, Customers, Orders, Delivery notes, Products, Selling prices, Statuses and rules), any of them off; saved as the root's settings are, over the tag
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
