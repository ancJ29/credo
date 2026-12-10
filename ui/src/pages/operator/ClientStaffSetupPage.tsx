import type { ClientStaffSetupReply, SaveStaffSetupRequest } from '@credo/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { companyAddress } from '../../companyGroups';
import { type ClientFormProps, type OperatorPageProps, refusal } from '../../page';
import { ClientPage } from '../../parts/ClientPage';
import { StaffForm } from '../../parts/StaffSettings';
import { useSave } from '../../useSave';

/** The root's own form of the staff setup, drawn over a client's: a save goes by the operator's call, in the root's place, with the people in each unit as counts. */
function ClientStaffSetupForm({
  api,
  client,
  doc: first,
  onSignedOut,
}: ClientFormProps<ClientStaffSetupReply>) {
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
        subtitle: t('operator.asRootIntro'),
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
  return (
    <ClientPage
      api={api}
      onSignedOut={onSignedOut}
      readKey="client-staff-setup"
      read={(code) => api.getClientStaffSetup(code)}
      form={(props) => <ClientStaffSetupForm {...props} />}
    />
  );
}
