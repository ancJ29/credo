import {
  countSteps,
  type ClientFlowReply,
  DEFAULT_LINE,
  flowOfLine,
  LINE_STEPS_MAX,
  type Language,
  LANGUAGES,
  type OrderState,
  type RequestState,
  sameValue,
  STAGE_LOOKS,
  statusIcon,
  statusWord,
} from '@credo/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SaveFlowResult } from '../api';
import { newId } from '../ids';
import {
  actOfRow,
  countWord,
  credoButton,
  lineRows,
  movedStep,
  newStepKey,
  stateWords,
  type StepChange,
  type StepRow,
  type Words,
  withNewStep,
  withoutStep,
  withStep,
} from '../lineView';
import { useSave } from '../useSave';
import { STATUS_COLOUR } from '../components/atoms/StatusBadge';
import { stepColourOf } from './FlowPath';
import { ResetAsk, type StepDraft, StepGone, StepSheet } from './StepSheet';

/** The empty words of a box. */
const NONE: Words = { vi: '', en: '' };

/** The steps with `key` on the path: what a side step would be, once its tick is taken off in the sheet. */
const onPath = (steps: ClientFlowReply['line']['steps'], key: string) =>
  steps.map(({ aside, ...step }) =>
    step.key === key || !aside ? step : { ...step, aside: true as const },
  );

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
  stockKept = true,
  stockBelow = false,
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
  /** False where the company keeps no stock: no step is held back from removal for the goods. */
  stockKept?: boolean | undefined;
  /** The page draws the two stock choices under its steps (the console's), so the refusal of a step goods are
   * held from sends there and not to the company's stock settings. */
  stockBelow?: boolean;
  onSignedOut: () => void;
  onForbidden?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [asked, setAsked] = useState<Asked | null>(null);
  /** Every key a step has had while the page is open: an order may still stand at it. */
  const [had, setHad] = useState<readonly string[]>([]);
  /** Why the sheet's last press was not saved: a name or a button said twice. */
  const [twice, setTwice] = useState<string>();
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
  const hintOf = (row: StepRow, language: Language) =>
    credoButton(row, i18n.getFixedT(language), wordOf(row.kind, row.key)[language]);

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
      // an end emptied is saved under credo's own name
      hint: ends
        ? stateWords(row.key === 'delivered' ? 'fulfilled' : 'cancelled')
        : (read ?? { vi: keeps('vi'), en: keeps('en') }),
    };
  };

  const draftOf = (row: StepRow): StepDraft => ({
    name: wordOf(row.kind, row.key),
    act: actOfRow(doc!.line, row) ?? NONE,
    hint: { vi: hintOf(row, 'vi'), en: hintOf(row, 'en') },
    colour: stepColourOf(config!, row.kind, row.key),
    icon: statusIcon(config!, row.kind, row.key),
    alwaysIcon: Object.hasOwn(STAGE_LOOKS, row.key),
    ...(row.kind === 'request' ? { orderName: orderNameOf(row) } : {}),
    ...(row.key === 'waiting' || row.key === 'left' ? { records: !!doc!.line.left } : {}),
    ...(row.key === 'left' ? { first: !!doc!.line.left?.first } : {}),
    ...(row.kind === 'order' && row.key !== 'draft' ? { ways: waysOf(row.key) } : {}),
    ...(row.key === 'delivered'
      ? {
          parted: doc!.line.parted?.word ?? NONE,
          // without a colour of its own, an order in part is drawn in its stage's
          partedLook: {
            colour: doc!.line.parted?.colour ?? STATUS_COLOUR.confirmed,
            icon: doc!.line.parted?.icon,
          },
        }
      : {}),
  });

  /** How a step of the order's own is gone by; "confirmed" is never a side step. */
  const waysOf = (key: string): NonNullable<StepDraft['ways']> => {
    const { line } = doc!;
    const step = line.steps.find((one) => one.key === key);
    return {
      ...(step ? { aside: !!step.aside } : {}),
      giveFrom: line.giveFrom === key,
      rest: line.rest === key,
      // every step of the shop's own, closed where the steps make no count at it, read as on the path
      ...(step
        ? {
            count: line.count === key,
            // the words are the line's: they stay with the company where the tick moves
            countAct: line.countAct ?? NONE,
            countHint: {
              vi: i18n.getFixedT('vi')('orders.count'),
              en: i18n.getFixedT('en')('orders.count'),
            },
            ...(line.count === key || countSteps(onPath(line.steps, key), key)
              ? {}
              : { countClosed: true }),
          }
        : {}),
    };
  };

  /** What a button says: the company's words, else credo's. */
  const buttonOf = (row: StepRow): Words =>
    actOfRow(doc!.line, row) ?? { vi: hintOf(row, 'vi'), en: hintOf(row, 'en') };
  /**
   * Why a change may not be saved: a name the order already reads at another step, its own or a delivery one, or a button another step on the
   * same record draws. Only what is typed now is judged, so a line stored so still opens and saves. `row` none:
   * a new step.
   */
  const saidTwice = (
    row: StepRow | undefined,
    { word, act, orderWord, parted, count, countAct }: StepChange,
  ) => {
    const { line } = doc!;
    const plain = (word: string) => word.trim().toLocaleLowerCase();
    // judged in the languages whose word changes: a box left alone says what was stored
    const same = (typed: Words, other: Words, was: Words | undefined) =>
      LANGUAGES.some(
        (language) =>
          (was === undefined || plain(typed[language]) !== plain(was[language])) &&
          plain(typed[language]) === plain(other[language]),
      );
    const rows = lineRows(line);
    const others = (of: StepRow[]) => of.filter(({ key }) => key !== row?.key);
    // what the order reads at every other step: its own steps', and the names it takes at the delivery's
    const read = [
      ...others(rows.order).map(({ kind, key }) => wordOf(kind, key)),
      ...others(rows.request).flatMap(({ order }) =>
        order === undefined ? [] : [wordOf('order', order)],
      ),
      ...(line.parted && row?.key !== 'delivered' ? [line.parted.word] : []),
    ];
    // the names the change gives the order: a step's own, or the order's at a delivery step
    const together =
      row?.order !== undefined && sameValue(wordOf('order', row.order), wordOf('request', row.key));
    const names = [
      ...(word && (row === undefined || row.kind === 'order' || together)
        ? [{ typed: word, was: row && wordOf(row.kind, row.key) }]
        : []),
      ...(orderWord
        ? [{ typed: orderWord, was: row!.order ? wordOf('order', row!.order) : undefined }]
        : []),
      ...(parted ? [{ typed: parted, was: line.parted?.word }] : []),
    ];
    // at the delivery's end the order's name and its name in part are judged against each other too
    const parts = parted === undefined ? line.parted?.word : parted;
    const twin = (() => {
      if (row?.key !== 'delivered' || !parts) return undefined;
      const was = wordOf('order', row.order!);
      const whole = orderWord ?? (together ? word : undefined);
      if (parted)
        return same(parted, whole ?? was, line.parted?.word) ? { typed: parted } : undefined;
      return whole && same(whole, parts, was) ? { typed: whole } : undefined;
    })();
    const name =
      twin ?? names.find(({ typed, was }) => read.some((word) => same(typed, word, was)));
    if (name)
      return t('flow.sheet.sameName', { name: name.typed[i18n.language as Language].trim() });
    // the order draws its own buttons, the give's and the cancel's; a note its other two
    const onOrder = (one: StepRow) =>
      one.kind === 'order' || one.key === 'waiting' || one.key === 'cancelled';
    const said = (button: Words) =>
      t('flow.sheet.sameAct', { name: button[i18n.language as Language].trim() });
    const counting: Words = line.countAct ?? {
      vi: i18n.getFixedT('vi')('orders.count'),
      en: i18n.getFixedT('en')('orders.count'),
    };
    // the count's button stands among the order's, so its words are judged against every one of them
    if (
      countAct &&
      [...rows.order, ...rows.request]
        .filter(onOrder)
        .some((one) => same(countAct, buttonOf(one), counting))
    )
      return said(countAct);
    if (!act) return undefined;
    const mine = row === undefined || onOrder(row);
    const beside = others([...rows.order, ...rows.request]).filter((one) => onOrder(one) === mine);
    const counted =
      mine && line.count !== undefined && count !== false ? [countAct ?? counting] : [];
    return [...counted, ...beside.map(buttonOf)].some((one) =>
      same(act, one, row && buttonOf(row)),
    )
      ? said(act)
      : undefined;
  };

  const open = (next: Asked) => {
    setTwice(undefined);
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
    setTwice(undefined);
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
    twice ??
    (write.outcome === null
      ? undefined
      : t(write.outcome.kind === 'conflict' ? 'setup.conflict' : 'setup.saveFailed'));
  const sheetProps = { languages, keys, busy: write.busy, problem, onClose: close };

  /** Said where `next`, the line as a press would leave it, counts no more though the line does. */
  const countGone = (next: ClientFlowReply['line']) => {
    const { line } = doc!;
    return line.count !== undefined && next.count === undefined
      ? t('flow.sheet.countGoes', { word: countWord(line, i18n.language as Language, t) })
      : undefined;
  };

  /** "Xóa bước" of an own step: where its orders will show, and whose list goes with it. */
  const removalOf = (key: string) => {
    const { line } = doc!;
    if (stockKept && line.stock?.hold === key)
      return { refused: t(stockBelow ? 'flow.sheet.holdsHere' : 'flow.sheet.holds') };
    const who = listed(`order/${key}`);
    const gone = countGone(withoutStep(line, key));
    return {
      lines: [
        t('flow.sheet.removed', { name: wordOf('order', 'confirmed')[i18n.language as Language] }),
        // the two rules of the line that go with the step
        ...(line.giveFrom === key ? [t('flow.sheet.giveFromGoes')] : []),
        ...(line.rest === key ? [t('flow.sheet.restGoes')] : []),
        ...(who === undefined ? [] : [t('flow.sheet.listGoes', { who })]),
        ...(gone === undefined ? [] : [gone]),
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

  const stepSheet = ({ row: opened, draft }: { row: StepRow; draft: StepDraft }) => {
    const { line } = doc!;
    // the step as the line now holds it: someone else may have changed it, or taken it away
    const row = lineRows(line)[opened.kind].find(({ key }) => key === opened.key);
    if (!row) return <StepGone onClose={close} />;
    const at = row.kind === 'order' ? line.steps.findIndex(({ key }) => key === row.key) : -1;
    const move = (by: -1 | 1) => () => void store(movedStep(line, row.key, by), true);
    const who = listed('request/left');
    // the order's half is said only where its own step "left" goes with the switch
    const orderLeaves = config!.kinds['order'].statuses.some(({ key }) => key === 'left');
    // the switch stands on two sheets ("given" and "left"): the step that goes is named
    const leaving = wordOf('request', 'left')[i18n.language as Language];
    return (
      <StepSheet
        {...sheetProps}
        key={`${row.kind}/${row.key}`}
        draft={draft}
        onUp={at > 0 ? move(-1) : undefined}
        onDown={at >= 0 && at < line.steps.length - 1 ? move(1) : undefined}
        removal={at >= 0 ? removalOf(row.key) : undefined}
        countGoes={
          at >= 0
            ? {
                up: at > 0 ? countGone(movedStep(line, row.key, -1)) : undefined,
                down:
                  at < line.steps.length - 1
                    ? countGone(movedStep(line, row.key, 1))
                    : undefined,
                aside: countGone(
                  withStep(line, row, { aside: !line.steps[at].aside }, wordOf),
                ),
              }
            : undefined
        }
        unnamedLines={unnamedLines(row)}
        offLines={[
          t(orderLeaves ? 'flow.sheet.leftOff' : 'flow.sheet.leftOffNote', { name: leaving }),
          ...carrierLines('left'),
          ...(line.stock?.out === 'left' ? [t('flow.sheet.leftStock')] : []),
          ...(who === undefined ? [] : [t('flow.sheet.leftListGoes', { name: leaving, who })]),
        ]}
        onSave={(change: StepChange) => {
          // saved as it opened: nothing to write
          if (Object.keys(change).length === 0) return close();
          const said = saidTwice(row, change);
          if (said) return setTwice(said);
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
      onSave={({ word, act, colour = draft.colour, icon }) => {
        const said = saidTwice(undefined, { word, act });
        if (said) return setTwice(said);
        const taken = new Set([
          ...had,
          ...stepsListed.map((step) => step.slice(step.indexOf('/') + 1)),
        ]);
        const key = newStepKey(taken, () => newId().slice(-8).toLowerCase());
        // "Lưu" waits for a name, so there is always one
        void store(
          withNewStep(doc!.line, {
            key,
            word: word!,
            ...(act ? { act } : {}),
            colour,
            ...(icon ? { icon } : {}),
          }),
        );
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
