import {
  type ClientFlowReply,
  flowOfLine,
  type Language,
  type OrderState,
  type RequestState,
  statusWord,
} from '@credo/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SaveFlowResult } from '../api';
import { actOfRow, type StepChange, type StepRow, type Words, withStep } from '../lineView';
import { useSave } from '../useSave';
import { stepColourOf } from './FlowPath';
import { type StepDraft, StepSheet } from './StepSheet';

/**
 * The sheet of a step on the company's page, the root's and credo's console's alike: it saves the whole line over
 * the version read. Where someone else saved first the page takes theirs and the sheet keeps what was typed, so
 * that "Lưu" again writes it over theirs.
 */
export function useStepEditor({
  doc,
  put,
  save,
  languages,
  keys,
  onSignedOut,
  onForbidden,
}: {
  doc: ClientFlowReply | null | undefined;
  put: (doc: ClientFlowReply) => void;
  save: (request: {
    line: ClientFlowReply['line'];
    version: string | null;
  }) => Promise<SaveFlowResult>;
  languages?: readonly Language[] | undefined;
  keys?: boolean;
  onSignedOut: () => void;
  onForbidden?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [asked, setAsked] = useState<{ row: StepRow; draft: StepDraft } | null>(null);
  const write = useSave<ClientFlowReply>({ onSignedOut, onForbidden }, { refusedOn400: true });
  const config = doc ? flowOfLine(doc.line) : undefined;

  const wordOf = (kind: StepRow['kind'], key: string): Words => {
    // a step the line says nothing of is one of the states, and says the state's word
    const in_ = (language: Language) =>
      statusWord(config!, kind, key, language) ??
      i18n.getFixedT(language)(`orders.state.${key as OrderState | RequestState}`);
    return { vi: in_('vi'), en: in_('en') };
  };
  /** What the step's button says where the company named nothing. */
  const hintOf = ({ kind, key }: StepRow, language: Language) => {
    const say = i18n.getFixedT(language);
    if (kind === 'request') {
      if (key === 'waiting') return say('orders.confirm');
      if (key === 'delivered') return say('flow.button.request.deliver');
      if (key === 'cancelled') return say('flow.button.order.cancel');
    }
    if (key === 'draft') return say('flow.button.order.reopen');
    if (key === 'confirmed') return say('orders.confirmAlone');
    return say('orders.nextTo', { status: wordOf(kind, key)[language] });
  };

  const edit = (row: StepRow) => {
    write.clear();
    setAsked({
      row,
      draft: {
        name: wordOf(row.kind, row.key),
        act: actOfRow(doc!.line, row) ?? { vi: '', en: '' },
        hint: { vi: hintOf(row, 'vi'), en: hintOf(row, 'en') },
        colour: stepColourOf(config!, row.kind, row.key),
      },
    });
  };

  const store = async (row: StepRow, change: StepChange, held: ClientFlowReply) => {
    // saved as it opened: nothing to write
    if (Object.keys(change).length === 0) return setAsked(null);
    const line = withStep(held.line, row, change, wordOf);
    const done = await write.run(
      () => save({ line, version: held.version }),
      (current) => current && put(current),
    );
    if (done) {
      put(done.doc);
      setAsked(null);
    }
  };

  const sheet = asked && doc && (
    <StepSheet
      key={`${asked.row.kind}/${asked.row.key}`}
      draft={asked.draft}
      languages={languages}
      keys={keys}
      busy={write.busy}
      problem={
        write.outcome === null
          ? undefined
          : t(write.outcome.kind === 'conflict' ? 'setup.conflict' : 'setup.saveFailed')
      }
      onSave={(change) => void store(asked.row, change, doc)}
      onClose={() => setAsked(null)}
    />
  );

  return { edit, sheet };
}
