import type { ListSetupDoc, SaveListSetupRequest, SetupList } from '@credo/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { companyAddress } from '../../companyGroups';
import type { ClientFormProps, OperatorPageProps } from '../../page';
import { ClientPage } from '../../parts/ClientPage';
import { ListSettings, type ListOutcome } from '../../parts/ListSettings';
import { useSave } from '../../useSave';

/** The root's own form of a list's own fields, drawn over a client's: a save goes by the operator's call, in the root's place. */
function ClientListSetupForm({
  list,
  api,
  client,
  doc,
  put,
  check,
  onSignedOut,
}: ClientFormProps<ListSetupDoc> & { list: SetupList }) {
  const { t } = useTranslation();
  /** What the form itself says: saved, or a field it would not send. */
  const [said, setSaid] = useState<'saved' | 'invalidFields' | null>(null);
  const save = useSave<ListSetupDoc>({ onSignedOut }, { refusedOn400: true });

  async function send(setup: SaveListSetupRequest['setup']) {
    setSaid(null);
    const done = await save.run(() =>
      list === 'customers'
        ? api.setClientCustomerSetup(client.code, setup, doc.version)
        : api.setClientProductSetup(client.code, setup, doc.version),
    );
    if (done) {
      put(done.doc);
      setSaid('saved');
    }
  }

  async function reload() {
    // A read that failed leaves the conflict said, and Reload can be tried again.
    if (await check()) {
      save.clear();
      setSaid(null);
    }
  }

  const failed: ListOutcome = save.outcome?.kind === 'refused' ? 'refused' : 'failed';
  return (
    <ListSettings
      key={doc.version}
      head={{
        title: t(`settings.group.${list}.name`),
        subtitle: t('operator.asRootIntro'),
        back: { href: companyAddress(client.code), children: client.name },
      }}
      setup={doc.setup}
      saving={save.busy}
      outcome={save.outcome ? (save.outcome.kind === 'conflict' ? 'conflict' : failed) : said}
      onSave={(setup) => void send(setup)}
      onRefused={setSaid}
      onReload={() => void reload()}
    />
  );
}

/**
 * A client's own fields of a list as its root sees them, at `/operator/clients/:code/customer-setup` or `product-setup`:
 * the root's own form over the client's stored setup, saved by the operator in the root's place without
 * signing in as it, whether or not credo shows the company the list's group. A code that is not in
 * the list is said so, with the way back.
 */
export function ClientListSetupPage({
  list,
  api,
  onSignedOut,
}: OperatorPageProps & { list: SetupList }) {
  return (
    <ClientPage
      api={api}
      onSignedOut={onSignedOut}
      readKey={`client-${list}-setup`}
      read={(code) =>
        list === 'customers' ? api.getClientCustomerSetup(code) : api.getClientProductSetup(code)
      }
      form={(props) => <ClientListSetupForm list={list} {...props} />}
    />
  );
}
