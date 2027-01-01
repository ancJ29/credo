import {
  type DeliveryDoc,
  type FlowRecord,
  type Language,
  type OrderDoc,
  type SavedDelivery,
  type SavedOrder,
} from '@credo/shared';
import { IconArrowBackUp } from '@tabler/icons-react';
import type { TFunction } from 'i18next';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MoveRow, type RowAct } from '../components/molecules/MoveRow';
import { ICON_SIZES } from '../design-system/tokens';
import { backMovesFor, nextMoveFor, useFlow, useStateWord } from '../flow';
import type { PageProps } from '../page';
import { usePresses } from '../presses';
import { useSave } from '../useSave';
import { StepSays } from './StepSays';

const REFUSED = 'flow:';

/** What a press that moves a record's status answers. */
type Moving<Doc, Done> = (
  status: string,
) => Promise<{ kind: 'done'; doc: Done } | { kind: 'conflict'; current: Doc }>;

/** A move's state where the page holds it, so that the page's own press and the row's are one: one call under
 * way, and what it left said once, by the page. */
type Held = { busy: boolean; press: (status: string) => void };

/** What a refused or failed move says, and the newer record a conflict met. */
function MoveSays<Doc>({
  page,
  save,
  onTheirs,
}: {
  page: PageProps;
  save: ReturnType<typeof useSave<Doc>>;
  onTheirs: (current: Doc) => void;
}) {
  const { t } = useTranslation();
  const presses = usePresses(page);
  const refused = save.detail?.startsWith(REFUSED);
  return (
    <StepSays
      save={save}
      failed={refused ? t('orders.statusMoveRefused') : t('orders.statusMoveFailed')}
      forbidden={t(presses.on ? 'orders.pressForbidden' : 'orders.statusMoveForbidden')}
      onTheirs={onTheirs}
    />
  );
}

/** A move as its button says it: the act the company named, else "Chuyển sang" and the step's name, in the
 * button's own colour and icon. */
function buttonOf(
  { key, word, act, actColour, icon }: ReturnType<ReturnType<typeof usePresses>['moves']>[number],
  t: TFunction,
  stateWord: (key: string) => string,
) {
  return {
    key,
    word: act ?? t('orders.nextTo', { status: word ?? stateWord(key) }),
    colour: actColour,
    icon,
  };
}

/** The moves a record's presses offer, the way back left out (it is the page's "⋯" menu's, `useBackAct`), and the
 * next one where `filled`. */
function aheadOf(
  flow: ReturnType<typeof useFlow>,
  kind: 'order' | 'request',
  record: FlowRecord,
  moves: readonly ReturnType<typeof buttonOf>[],
  filled: boolean,
) {
  const back = backMovesFor(flow, kind, record, [...moves]);
  const ahead = moves.filter((move) => !back.includes(move));
  return { ahead, next: filled ? nextMoveFor(flow, kind, record, ahead) : undefined };
}

/** The moves row of an order or a delivery: a button for each status the company's map allows from where it stands, for
 * whoever may move it, and nothing for a company that sets none. A press moves at once; a refusal is said under the
 * buttons, and a newer record (`onTheirs`) is shown on the press of its act. */
function Moves<Doc extends { record: FlowRecord }, Done>({
  page,
  kind,
  doc,
  move,
  unsaved = false,
  filled = false,
  acts,
  busy = false,
  arranged = false,
  inline = false,
  held,
  below,
  onDone,
  onTheirs,
}: {
  page: PageProps;
  kind: 'order' | 'request';
  doc: Doc;
  move: Moving<Doc, Done>;
  /** Changes typed on the page and not saved: the move waits, as the confirm beside it does. */
  unsaved?: boolean;
  /** The page draws no other main act: the next move is drawn filled above the row and left out of it. */
  filled?: boolean;
  /** The page's own presses, drawn in the row after the moves (the confirm, the give): the one marked main is the row's filled button. */
  acts?: readonly RowAct[];
  /** Another step of the page is under way: every button of the row waits. */
  busy?: boolean;
  /** The order page's arrangement of the row (`MoveRow`'s). */
  arranged?: boolean;
  /** The row joins the acts row it stands in (`MoveRow`'s). */
  inline?: boolean;
  held?: Held | undefined;
  /** What the page's own presses left, drawn under the buttons. */
  below?: ReactNode;
  onDone: (saved: Done) => void;
  onTheirs: (current: Doc) => void;
}) {
  const { t, i18n } = useTranslation();
  const flow = useFlow(page);
  const stateWord = useStateWord();
  const presses = usePresses(page);
  const save = useSave<Doc>(presses.page);
  // every button names an act: the step's own, or “Chuyển sang” and its name, never the name alone
  const moves = presses
    .moves(kind, doc.record, i18n.language as Language)
    .map((move) => buttonOf(move, t, stateWord));
  const { ahead, next } = aheadOf(flow, kind, doc.record, moves, filled);
  const says = (
    <>
      {!held && <MoveSays page={page} save={save} onTheirs={onTheirs} />}
      {below}
    </>
  );
  // where the row has no button left (a refusal took the last one, or only the way back is left), what was said stays
  if (ahead.length === 0 && (acts?.length ?? 0) === 0)
    return inline ? <div data-act="under">{says}</div> : says;
  return (
    <MoveRow
      label={t('orders.statusMoves')}
      moves={ahead.filter((move) => move !== next)}
      main={next}
      acts={acts}
      arranged={arranged}
      inline={inline}
      busy={save.busy || held?.busy || busy}
      disabled={unsaved}
      hint={unsaved ? t('orders.saveFirst') : undefined}
      onMove={
        held?.press ??
        ((status) => {
          void save.run(() => move(status)).then((done) => done && onDone(done.doc));
        })
      }
      says={says}
    />
  );
}

/** A press the page draws apart from the row of moves, over the version read: what it was refused with is
 * `says`, drawn only while the page shows the version the press was made over, so a later act that saves
 * another takes the message with it. */
function usePressOver<Doc extends { v: string }, Done>(
  page: PageProps,
  doc: Doc | null | undefined,
  move: Moving<Doc, Done>,
  onDone: (saved: Done) => void,
  onTheirs: (current: Doc) => void,
) {
  const presses = usePresses(page);
  const save = useSave<Doc>(presses.page);
  // the version the last press was made over
  const [over, setOver] = useState<string>();
  return {
    busy: save.busy,
    press: (status: string) => {
      setOver(doc!.v);
      void save.run(() => move(status)).then((done) => done && onDone(done.doc));
    },
    says: over === doc?.v && <MoveSays page={page} save={save} onTheirs={onTheirs} />,
  };
}

/** A record's moves as a phone's foot and "⋯" take them: the moves ahead, the next one apart where `filled`, their
 * press over the version read, and what it was refused with. No record, no move. */
export function usePhoneMoves<Doc extends { record: FlowRecord; v: string }, Done>(
  page: PageProps,
  kind: 'order' | 'request',
  doc: Doc | null | undefined,
  move: Moving<Doc, Done>,
  filled: boolean,
  onDone: (saved: Done) => void,
  onTheirs: (current: Doc) => void,
) {
  const { t, i18n } = useTranslation();
  const flow = useFlow(page);
  const stateWord = useStateWord();
  const presses = usePresses(page);
  const { busy, press, says } = usePressOver(page, doc, move, onDone, onTheirs);
  const moves = doc
    ? presses
        .moves(kind, doc.record, i18n.language as Language)
        .map((one) => buttonOf(one, t, stateWord))
    : [];
  const { ahead, next } = aheadOf(
    flow,
    kind,
    doc?.record ?? { id: '', state: '' },
    moves,
    filled,
  );
  return { moves: ahead.filter((one) => one !== next), next, busy, press, says };
}

/** The record's next step as a press the page draws itself, apart from the row of moves (the driver's foot): the
 * move, over the version read, none where the person may not press it or the record has none. What the press was
 * refused with is `says`, which stays drawn when the move is gone. A row of moves drawn on the same page is
 * handed `held`, so that the step pressed there is this one press too. */
export function useNextAct<Doc extends { record: FlowRecord; v: string }, Done>(
  page: PageProps,
  kind: 'order' | 'request',
  doc: Doc | null | undefined,
  move: Moving<Doc, Done>,
  onDone: (saved: Done) => void,
  onTheirs: (current: Doc) => void,
) {
  const { t, i18n } = useTranslation();
  const flow = useFlow(page);
  const stateWord = useStateWord();
  const presses = usePresses(page);
  const { busy, press, says } = usePressOver(page, doc, move, onDone, onTheirs);
  const moves = doc ? presses.moves(kind, doc.record, i18n.language as Language) : [];
  const ahead = doc ? nextMoveFor(flow, kind, doc.record, moves) : undefined;
  const next = ahead && buttonOf(ahead, t, stateWord);
  return { next, busy, press: () => press(next!.key), says, held: { busy, press } };
}

/** The step before, for the page's "⋯" menu: an act that takes the record back to it at once, over the version
 * read, none where the person may not press it. What the press was refused with is `says`, drawn by the row. */
export function useBackAct<Doc extends { record: FlowRecord; v: string }, Done>(
  page: PageProps,
  kind: 'order' | 'request',
  doc: Doc | null | undefined,
  move: Moving<Doc, Done>,
  onDone: (saved: Done) => void,
  onTheirs: (current: Doc) => void,
) {
  const { t, i18n } = useTranslation();
  const flow = useFlow(page);
  const stateWord = useStateWord();
  const presses = usePresses(page);
  const { busy, press, says } = usePressOver(page, doc, move, onDone, onTheirs);
  const moves = doc ? presses.moves(kind, doc.record, i18n.language as Language) : [];
  const acts = backMovesFor(flow, kind, doc?.record ?? { id: '', state: '' }, moves).map(
    ({ key, word }) => ({
      label: t('orders.backTo', { status: word ?? stateWord(key) }),
      icon: <IconArrowBackUp size={ICON_SIZES.button} />,
      onClick: () => press(key),
    }),
  );
  return { acts, busy, says };
}

/** An order's moves, over the version read (with the next one filled where `filled`): the answer is put where the page puts what an act answers. */
export function OrderMoves({
  page,
  doc,
  unsaved,
  filled,
  acts,
  busy,
  inline,
  below,
  onDone,
  onTheirs,
}: {
  page: PageProps;
  doc: OrderDoc;
  unsaved: boolean;
  /** The page draws no other main act, so the next move is its filled button. */
  filled: boolean;
  /** The page's own presses, drawn in the row after the moves. */
  acts?: readonly RowAct[];
  busy?: boolean;
  inline?: boolean;
  below?: ReactNode;
  onDone: (saved: SavedOrder) => void;
  onTheirs: (current: OrderDoc) => void;
}) {
  return (
    <Moves
      page={page}
      kind="order"
      doc={doc}
      move={(status) => page.api.moveOrderStatus(doc.record.id, { version: doc.v, status })}
      unsaved={unsaved}
      filled={filled}
      acts={acts}
      busy={busy}
      arranged
      inline={inline}
      below={below}
      onDone={onDone}
      onTheirs={onTheirs}
    />
  );
}

/** A delivery's moves, by its own driver or the office. */
export function DeliveryMoves({
  page,
  doc,
  busy,
  held,
  inline,
  below,
  onDone,
  onTheirs,
}: {
  page: PageProps;
  doc: DeliveryDoc;
  busy?: boolean;
  inline?: boolean;
  held?: Held;
  below?: ReactNode;
  onDone: (saved: SavedDelivery) => void;
  onTheirs: (current: DeliveryDoc) => void;
}) {
  return (
    <Moves
      page={page}
      kind="request"
      doc={doc}
      move={(status) => page.api.moveDeliveryStatus(doc.record.id, { version: doc.v, status })}
      busy={busy}
      held={held}
      inline={inline}
      below={below}
      onDone={onDone}
      onTheirs={onTheirs}
    />
  );
}
