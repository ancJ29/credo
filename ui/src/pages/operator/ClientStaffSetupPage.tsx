import type { ClientListItem, ClientStaffSetupReply, SaveStaffSetupRequest } from '@credo/shared';
import { Stack } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { ActionButton } from '../../components/atoms/ActionButton';
import { PageState } from '../../components/organisms/PageState';
import { companyAddress } from '../../companyGroups';
import { Loaded } from '../../frame/Loaded';
import type { Api } from '../../api';
import { refusal, useLoad, type OperatorPageProps } from '../../page';
import { StaffForm } from '../../parts/StaffSettings';
import { useSave } from '../../useSave';

type FormProps = {
  api: Api;
  client: ClientListItem;
  /** The setup as first read. */
  first: ClientStaffSetupReply;
  onSignedOut: () => void;
};

/** The root's own form of the staff setup, drawn over a client's: a save goes by the operator's call, in the root's place, with the people in each unit as counts. */
function ClientStaffSetupForm({ api, client, first, onSignedOut }: FormProps) {
  const { t } = useTranslation();
  /** The setup as read, as saved, or as a conflict's reload showed it. */
  const [doc, setDoc] = useState(first);
  /** What the form itself says: saved, or a field or the numbering it would not send. */
  const [said, setSaid] = useState<'saved' | 'invalidFields' | 'invalidNumbering' | null>(null);
  const save = useSave<ClientStaffSetupReply>({ onSignedOut }, { refusedOn400: true });

  async function send(setup: SaveStaffSetupRequest['setup']) {
    setSaid(null);
    const done = await save.run(() => api.setClientStaffSetup(client.code, setup, doc.version));
    if (done) {
      setDoc(done.doc);
      setSaid('saved');
    }
  }

  async function reload() {
    try {
      setDoc(await api.getClientStaffSetup(client.code));
      save.clear();
      setSaid(null);
    } catch (error) {
      // A 401 signs out; any other failure leaves the conflict said, and Reload can be tried again.
      refusal(error, { onSignedOut });
    }
  }

  const failed = save.outcome?.kind === 'refused' ? 'refused' : 'failed';
  return (
    <StaffForm
      key={doc.version}
      setup={doc.setup}
      countOf={(kind, id) => doc.people[kind][id] ?? 0}
      head={{
        title: t('operator.staffSetupTitle', { name: client.name }),
        subtitle: t('operator.asRootIntro', { name: client.name }),
        back: { href: companyAddress(client.code), children: client.name },
      }}
      credoLine={false}
      saving={save.busy}
      outcome={save.outcome ? (save.outcome.kind === 'conflict' ? 'conflict' : failed) : said}
      onSave={(setup) => void send(setup)}
      onRefused={setSaid}
      onReload={() => void reload()}
    />
  );
}

/**
 * A client's departments and positions, own fields and numbering as its root sees them, at
 * `/operator/clients/:code/staff-setup`: the root's own form over the client's stored setup, with
 * the people in each unit counted, saved by the operator in the root's place without signing in as
 * it. A code that is not in the list is said so, with the way back.
 */
export function ClientStaffSetupPage({ api, onSignedOut }: OperatorPageProps) {
  const { t } = useTranslation();
  const { code = '' } = useParams();
  const loaded = useLoad(
    ['client-staff-setup', code],
    async () => {
      const client = (await api.listClients()).find((item) => item.code === code);
      return client ? { client, doc: await api.getClientStaffSetup(code) } : null;
    },
    { onSignedOut },
    { fresh: true },
  );
  return (
    <Loaded status={loaded.status} onRetry={loaded.reload}>
      {loaded.data ? (
        <ClientStaffSetupForm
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
