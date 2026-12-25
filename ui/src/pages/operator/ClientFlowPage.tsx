import {
  type ClientFlowReply,
  type ClientPressesDoc,
  flowOfLine,
  type StaffSetup,
} from '@credo/shared';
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
    flow: flowOfLine(doc.flow.line),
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
      />
      {who.sheet}
    </>
  );
}

/**
 * A client's steps as credo's operator reads them, at `/operator/clients/:code/flow`: the root's own page, each
 * status with its key (the settings file's), a stored line the check refuses saying why above the path. Who
 * presses each step is set on it, by departments, so that a group's default can be prepared here.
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
