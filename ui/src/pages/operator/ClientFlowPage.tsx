import type { ClientFlowReply, ClientPressesDoc, StaffSetup } from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { companyAddress } from '../../companyGroups';
import type { ClientFormProps, OperatorPageProps } from '../../page';
import { ClientPage } from '../../parts/ClientPage';
import { useClientPresses } from '../../parts/ClientPresses';
import { FlowSetup } from '../../parts/FlowSetup';
import { useRootTag } from './useRootTag';

type Doc = {
  flow: ClientFlowReply;
  presses: ClientPressesDoc;
  departments: StaffSetup['departments'];
};

function ClientFlow({ api, client, doc, put, onSignedOut }: ClientFormProps<Doc>) {
  const { t } = useTranslation();
  const tag = useRootTag(api, client.code, 'flow', onSignedOut);
  const who = useClientPresses({
    api,
    code: client.code,
    flow: doc.flow.flow,
    departments: doc.departments,
    doc: doc.presses,
    put: (presses) => put({ ...doc, presses }),
    onSignedOut,
  });
  return (
    <>
      <FlowSetup
        head={{
          title: t('settings.group.flow.name'),
          tag,
          back: { href: companyAddress(client.code), children: client.name },
        }}
        doc={doc.flow}
        keys
        under={who.under}
        limited={who.limited}
        page={{ onSignedOut }}
        save={(request) => api.setFlow(client.code, request)}
        put={(flow) => put({ ...doc, flow })}
      />
      {who.sheet}
    </>
  );
}

/**
 * A client's statuses and rules as credo's operator reads and changes them, at `/operator/clients/:code/flow`:
 * the client's config as the settings file holds it, each status with its key (the file's) while read, a stored
 * config the check refuses saying why above the map as far as it can be drawn. The page is the root's own, saved
 * by the operator in the root's place. Who presses each step is set on it too, by departments, so that a
 * group's default can be prepared here.
 */
export function ClientFlowPage({ api, onSignedOut }: OperatorPageProps) {
  return (
    <ClientPage
      api={api}
      onSignedOut={onSignedOut}
      readKey="client-flow"
      read={async (code) => {
        const [flow, presses, staff] = await Promise.all([
          api.getFlow(code),
          api.getClientPresses(code),
          api.getClientStaffSetup(code),
        ]);
        return { flow, presses, departments: staff.setup.departments };
      }}
      form={(props) => <ClientFlow {...props} />}
    />
  );
}
