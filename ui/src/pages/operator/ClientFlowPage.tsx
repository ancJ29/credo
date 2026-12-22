import type { ClientFlowReply } from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { companyAddress } from '../../companyGroups';
import type { ClientFormProps, OperatorPageProps } from '../../page';
import { ClientPage } from '../../parts/ClientPage';
import { FlowSetup } from '../../parts/FlowSetup';
import { useRootTag } from './useRootTag';

function ClientFlow({ api, client, doc, put, onSignedOut }: ClientFormProps<ClientFlowReply>) {
  const { t } = useTranslation();
  const tag = useRootTag(api, client.code, 'flow', onSignedOut);
  return (
    <FlowSetup
      head={{
        title: t('settings.group.flow.name'),
        tag,
        back: { href: companyAddress(client.code), children: client.name },
      }}
      doc={doc}
      keys
      page={{ onSignedOut }}
      save={(request) => api.setFlow(client.code, request)}
      put={put}
    />
  );
}

/**
 * A client's statuses and rules as credo's operator reads and changes them, at `/operator/clients/:code/flow`:
 * the client's config as the settings file holds it, each status with its key (the file's) while read, a stored
 * config the check refuses saying why above the map as far as it can be drawn. The page is the root's own, saved
 * by the operator in the root's place.
 */
export function ClientFlowPage({ api, onSignedOut }: OperatorPageProps) {
  return (
    <ClientPage
      api={api}
      onSignedOut={onSignedOut}
      readKey="client-flow"
      read={(code) => api.getFlow(code)}
      form={(props) => <ClientFlow {...props} />}
    />
  );
}
