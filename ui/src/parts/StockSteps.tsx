import type { ClientFlowReply } from '@credo/shared';
import { useTranslation } from 'react-i18next';
import type { SaveFlowResult } from '../api';
import { type PageProps, type Refusal, useLoad } from '../page';
import { useSave } from '../useSave';
import { StockChoices } from './StockChoices';

/** The two choices saved as the line they are part of, each change over the version read: the root's page's and
 * credo's console's alike. */
export function SavedStockChoices({
  doc,
  put,
  save,
  ...refusals
}: Refusal & {
  doc: ClientFlowReply;
  put: (doc: ClientFlowReply) => void;
  save: (request: {
    line: ClientFlowReply['line'];
    version: string | null;
  }) => Promise<SaveFlowResult>;
}) {
  const { t } = useTranslation();
  const write = useSave<ClientFlowReply>(refusals, { refusedOn400: true });
  const change = async (stock: ClientFlowReply['line']['stock']) => {
    const { stock: _was, ...rest } = doc.line;
    const line = stock ? { ...rest, stock } : rest;
    const done = await write.run(
      () => save({ line, version: doc.version }),
      (current) => current && put(current),
    );
    if (done) put(done.doc);
  };
  return (
    <StockChoices
      line={doc.line}
      busy={write.busy}
      problem={
        write.outcome === null
          ? undefined
          : t(write.outcome.kind === 'conflict' ? 'setup.conflict' : 'setup.saveFailed')
      }
      onChange={(stock) => void change(stock)}
    />
  );
}

/** The two choices under the stock switch, for who may set the company's steps (the root, where credo shows
 * them: the server reads them to the root either way and refuses only the save). Nothing where the
 * company keeps no stock. */
function Choices(page: PageProps) {
  const { api } = page;
  // refused to who may not set the steps: the page then says nothing of them
  const loaded = useLoad(['flow-setup'], () => api.getFlowSetup(), {
    ...page,
    onForbidden: undefined,
  });
  const doc = loaded.data;
  if (!doc) return null;
  return (
    <SavedStockChoices
      doc={doc}
      put={loaded.put}
      save={(request) => api.saveFlowSetup(request)}
      onSignedOut={page.onSignedOut}
      onForbidden={page.onForbidden}
    />
  );
}

export function StockSteps(page: PageProps) {
  return page.stockKept === false || page.stepsShown === false ? null : <Choices {...page} />;
}
