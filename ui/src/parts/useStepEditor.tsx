import {
  type ClientFlowReply,
  DEFAULT_LINE,
  flowOfLine,
  LINE_STEPS_MAX,
  type Language,
  type OrderState,
  type RequestState,
  sameValue,
  statusWord,
} from '@credo/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SaveFlowResult } from '../api';
import { newId } from '../ids';
import {
  actOfRow,
  movedStep,
  newStepKey,
  type StepChange,
  type StepRow,
  type Words,
  withNewStep,
  withoutStep,
  withStep,
} from '../lineView';
import { useSave } from '../useSave';
import { stepColourOf } from './FlowPath';
import { ResetAsk, type StepDraft, StepSheet } from './StepSheet';

/** The empty words of a box. */
const NONE: Words = { vi: '', en: '' };

/** What is open: a step's sheet, the sheet of a new step, or the question of taking credo's default. */
type Asked = { row: StepRow; draft: StepDraft } | { add: StepDraft } | { reset: true };

/**
 * The sheets of the company's page, the root's and credo's console's alike: each saves the whole line over
 * the version read. Where someone else saved first the page takes theirs and the sheet keeps what was typed, so
 * that "Lưu" again writes it over theirs.
 */
export function useStepEditor({
  doc,
  put,
  save,
  languages,
  keys,
  listed,
  stepsListed,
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
  /** Who the list of who may press a step names, in words; none where the step has no list. */
  listed: (step: string) => string | undefined;
  /** The steps a list of who may press names, whose keys no new step takes. */
  stepsListed: string[];
  onSignedOut: () => void;
  onForbidden?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [asked, setAsked] = useState<Asked | null>(null);
  /** Every key a step has had while the page is open: an order may still stand at it. */
  const [had, setHad] = useState<readonly string[]>([]);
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

  /** The order's own name at a delivery step, and what it reads where it has none. */
  const orderNameOf = (row: StepRow) => {
    const { line } = doc!;
    const own = {
      waiting: line.given?.order,
      left: line.left?.order,
      delivered: line.delivered?.order,
      cancelled: line.cancelled?.order,
    }[row.key as 'waiting' | 'left' | 'delivered' | 'cancelled'];
    const keeps = (language: Language) => i18n.getFixedT(language)('flow.sheet.keepsName');
    const read = row.order === undefined ? undefined : wordOf('order', row.order);
    const ends = row.key === 'delivered' || row.key === 'cancelled';
    return {
      value: own?.word ?? (ends ? read! : NONE),
      hint: ends ? read! : (read ?? { vi: keeps('vi'), en: keeps('en') }),
    };
  };

  const draftOf = (row: StepRow): StepDraft => ({
    name: wordOf(row.kind, row.key),
    act: actOfRow(doc!.line, row) ?? NONE,
    hint: { vi: hintOf(row, 'vi'), en: hintOf(row, 'en') },
    colour: stepColourOf(config!, row.kind, row.key),
    ...(row.kind === 'request' ? { orderName: orderNameOf(row) } : {}),
    ...(row.key === 'waiting' || row.key === 'left' ? { records: !!doc!.line.left } : {}),
  });

  const open = (next: Asked) => {
    write.clear();
    setAsked(next);
  };
  const edit = (row: StepRow) => open({ row, draft: draftOf(row) });
  const add =
    doc && doc.line.steps.length < LINE_STEPS_MAX
      ? () => open({ add: { name: NONE, act: NONE, hint: NONE, colour: 'hue-3' } })
      : undefined;
  const reset = doc && !sameValue(doc.line, DEFAULT_LINE) ? () => open({ reset: true }) : undefined;

  /** The whole line over the version read; the sheet closes once it is kept, unless `stays`. */
  const store = async (line: ClientFlowReply['line'], stays = false) => {
    const { version } = doc!;
    setHad((was) => [...was, ...doc!.line.steps.map(({ key }) => key)]);
    const done = await write.run(
      () => save({ line, version }),
      (current) => current && put(current),
    );
    if (done) {
      put(done.doc);
      if (!stays) setAsked(null);
    }
  };
  const close = () => setAsked(null);
  const problem =
    write.outcome === null
      ? undefined
      : t(write.outcome.kind === 'conflict' ? 'setup.conflict' : 'setup.saveFailed');
  const sheetProps = { languages, keys, busy: write.busy, problem, onClose: close };

  /** "Xóa bước" of an own step: where its orders will show, and whose list goes with it. */
  const removalOf = (key: string) => {
    const { line } = doc!;
    if (line.stock?.hold === key) return { refused: t('flow.sheet.holds') };
    const who = listed(`order/${key}`);
    return {
      lines: [
        t('flow.sheet.removed', { name: wordOf('order', 'confirmed')[i18n.language as Language] }),
        ...(who === undefined ? [] : [t('flow.sheet.listGoes', { who })]),
      ],
      onRemove: () => void store(withoutStep(line, key)),
    };
  };

  /** Said where the order takes no step of `key` any more: what a carrier's orders there then read. */
  const carrierLines = (key: 'given' | 'left') =>
    config!.kinds['order'].carrierSent === key
      ? [
          t('flow.sheet.carrierReads', {
            name: wordOf('order', 'confirmed')[i18n.language as Language],
          }),
        ]
      : [];
  /** What is said as the order's own name at a delivery step is emptied, where the order's step goes with it. */
  const unnamedLines = (row: StepRow) => {
    const key = row.key === 'waiting' ? 'given' : row.key === 'left' ? 'left' : undefined;
    if (key === undefined) return [];
    const has = (line: ClientFlowReply['line']) =>
      flowOfLine(line).kinds['order'].statuses.some((one) => one.key === key);
    const { line } = doc!;
    return has(line) && !has(withStep(line, row, { orderWord: null }, wordOf))
      ? [t('flow.sheet.unnamed'), ...carrierLines(key)]
      : [];
  };

  const stepSheet = ({ row, draft }: { row: StepRow; draft: StepDraft }) => {
    const { line } = doc!;
    // a step someone else took away meanwhile has no place among the others
    const at = row.kind === 'order' ? line.steps.findIndex(({ key }) => key === row.key) : -1;
    const move = (by: -1 | 1) => () => void store(movedStep(line, row.key, by), true);
    const who = listed('request/left');
    return (
      <StepSheet
        {...sheetProps}
        key={`${row.kind}/${row.key}`}
        draft={draft}
        onUp={at > 0 ? move(-1) : undefined}
        onDown={at >= 0 && at < line.steps.length - 1 ? move(1) : undefined}
        removal={at >= 0 ? removalOf(row.key) : undefined}
        unnamedLines={unnamedLines(row)}
        offLines={[
          t('flow.sheet.leftOff'),
          ...carrierLines('left'),
          ...(line.stock?.out === 'left' ? [t('flow.sheet.leftStock')] : []),
          ...(who === undefined ? [] : [t('flow.sheet.listGoes', { who })]),
        ]}
        onSave={(change: StepChange) => {
          // saved as it opened: nothing to write
          if (Object.keys(change).length === 0) return close();
          void store(withStep(line, row, change, wordOf));
        }}
      />
    );
  };

  const newSheet = (draft: StepDraft) => (
    <StepSheet
      {...sheetProps}
      adding
      draft={draft}
      onSave={({ word, act, colour = draft.colour }) => {
        const taken = new Set([
          ...had,
          ...stepsListed.map((step) => step.slice(step.indexOf('/') + 1)),
        ]);
        const key = newStepKey(taken, () => newId().slice(-8).toLowerCase());
        // "Lưu" waits for a name, so there is always one
        void store(withNewStep(doc!.line, { key, word: word!, ...(act ? { act } : {}), colour }));
      }}
    />
  );

  const resetAsk = () => {
    const { line } = doc!;
    return (
      <ResetAsk
        lines={[
          t('flow.reset.words'),
          ...(line.steps.length > 0 ? [t('flow.reset.steps')] : []),
          ...(line.stock ? [t('flow.reset.stock')] : []),
          t('flow.reset.lists'),
        ]}
        busy={write.busy}
        problem={problem}
        onConfirm={() => void store(DEFAULT_LINE)}
        onClose={close}
      />
    );
  };

  const sheet =
    asked && doc
      ? 'row' in asked
        ? stepSheet(asked)
        : 'add' in asked
          ? newSheet(asked.add)
          : resetAsk()
      : null;

  return { edit, add, reset, sheet };
}
