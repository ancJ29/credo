import { type SaveListSetupRequest, type SetupList } from '@credo/shared';
import { Stack } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../components/organisms/PageHeader';
import { Loaded } from '../frame/Loaded';
import { type PageProps, useLoad } from '../page';
import { settingsAddress } from '../settingsGroups';
import { useSave } from '../useSave';
import { ListSettings, type ListOutcome } from './ListSettings';

/** The root's page for the own fields of a list, in Settings: it keeps its own record and saves on
 * its own version; an outcome that is not "saved" keeps what was typed. */
function ListSetupPage({ list, ...page }: PageProps & { list: SetupList }) {
  const { api } = page;
  const { t } = useTranslation();
  const loaded = useLoad(
    [`${list}-setup-doc`],
    () => (list === 'customers' ? api.getCustomerSetup() : api.getProductSetup()),
    page,
  );
  const write = useSave<undefined>(page, { refusedOn400: true });
  /** What the form itself or a saved write says; a failed one is `write`'s. */
  const [said, setSaid] = useState<ListOutcome>(null);
  const outcome: ListOutcome =
    write.outcome === null
      ? said
      : write.outcome.kind === 'forbidden'
        ? 'failed'
        : write.outcome.kind;
  const doc = loaded.data;
  const head = {
    title: t(`settings.group.${list}.name`),
    back: { href: settingsAddress(), children: t('settings.title') },
  };

  async function save(setup: SaveListSetupRequest['setup'], version: string) {
    setSaid(null);
    const result = await write.run(() =>
      list === 'customers'
        ? api.saveCustomerSetup(setup, version)
        : api.saveProductSetup(setup, version),
    );
    if (result) {
      loaded.put(result.doc);
      setSaid('saved');
    }
  }

  return (
    <Stack gap="lg">
      {/* The form draws its own head; until the setup reads (or when it fails to), this one keeps the way back. */}
      {!doc && <PageHeader {...head} />}
      <Loaded status={doc ? 'ready' : loaded.status} onRetry={loaded.reload}>
        {doc && (
          <ListSettings
            key={doc.version}
            head={head}
            setup={doc.setup}
            stale={loaded.checkFailed}
            saving={write.busy}
            outcome={outcome}
            onSave={(setup) => void save(setup, doc.version)}
            onRefused={setSaid}
            onReload={() => {
              write.clear();
              setSaid(null);
              loaded.reload();
            }}
          />
        )}
      </Loaded>
    </Stack>
  );
}

/** The root's Settings > Customers. */
export const CustomerSettings = (page: PageProps) => <ListSetupPage list="customers" {...page} />;
/** The root's Settings > Products. */
export const ProductSettings = (page: PageProps) => <ListSetupPage list="products" {...page} />;
