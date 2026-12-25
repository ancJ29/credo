import {
  type ClientFlowReply,
  type ClientPressesDoc,
  flowOfLine,
  type Language,
  type StaffSetup,
  stockOn,
} from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { companyAddress } from '../../companyGroups';
import { giveActOf } from '../../flow';
import type { ClientFormProps, OperatorPageProps } from '../../page';
import { ClientPage } from '../../parts/ClientPage';
import { useClientPresses } from '../../parts/ClientPresses';
import { FlowSetup } from '../../parts/FlowSetup';
import { SavedStockChoices } from '../../parts/StockSteps';
import { useStepEditor } from '../../parts/useStepEditor';
import { useRootTag } from './useRootTag';

type Doc = {
  flow: ClientFlowReply;
  presses: ClientPressesDoc;
  departments: StaffSetup['departments'];
  languages: Language[];
  stockKept: boolean;
};

function ClientFlow({ api, client, doc, put, onSignedOut }: ClientFormProps<Doc>) {
  const { t, i18n } = useTranslation();
  const tag = useRootTag(api, client.code, 'flow', onSignedOut);
  const who = useClientPresses({
    api,
    code: client.code,
    flow: flowOfLine(doc.flow.line),
    giveAct: giveActOf(doc.flow.line, i18n.language as Language),
    departments: doc.departments,
    doc: doc.presses,
    put: (presses) => put({ ...doc, presses }),
    onSignedOut,
  });
  const step = useStepEditor({
    doc: doc.flow,
    put: (flow) => put({ ...doc, flow }),
    save: (request) => api.setFlow(client.code, request),
    languages: doc.languages,
    keys: true,
    listed: who.listed,
    stepsListed: Object.keys(doc.presses.presses),
    stockKept: doc.stockKept,
    stockBelow: true,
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
        onEdit={step.edit}
        onAdd={step.add}
        onReset={step.reset}
      >
        {/* where goods are held and leave: the choice the removal of a step they are held from sends to */}
        {doc.stockKept && (
          <SavedStockChoices
            doc={doc.flow}
            put={(flow) => put({ ...doc, flow })}
            save={(request) => api.setFlow(client.code, request)}
            onSignedOut={onSignedOut}
          />
        )}
      </FlowSetup>
      {who.sheet}
      {step.sheet}
    </>
  );
}

/**
 * A client's steps as credo's operator reads them, at `/operator/clients/:code/flow`: the root's own page, each
 * status with its key (the settings file's), a stored line the check refuses saying why above the path. A
 * step's name, button and colour are set on it, and who presses it, by departments.
 */
export function ClientFlowPage({ api, onSignedOut }: OperatorPageProps) {
  return (
    <ClientPage
      api={api}
      onSignedOut={onSignedOut}
      readKey="client-flow"
      read={async (code) => {
        const [flow, presses, staff, settings] = await Promise.all([
          api.getFlow(code),
          api.getClientPresses(code),
          api.getClientStaffSetup(code),
          api.getClientSettings(code),
        ]);
        return {
          flow,
          presses,
          departments: staff.setup.departments,
          languages: settings.config.languages,
          stockKept: stockOn(settings.config),
        };
      }}
      form={(props) => <ClientFlow {...props} />}
    />
  );
}
