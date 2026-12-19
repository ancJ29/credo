import {
  type DeliveryDoc,
  type FlowRecord,
  type Language,
  type OrderDoc,
  type SavedDelivery,
  type SavedOrder,
} from '@credo/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { MoveRow, type RowAct, type RowTake } from '../components/molecules/MoveRow';
import { SaveMessage } from '../components/organisms/SaveMessage';
import { nextMoveFor, useFlow, useStateWord } from '../flow';
import type { PageProps } from '../page';
import { movesFor } from '../sees';
import { useSave } from '../useSave';

const REFUSED = 'flow:';

/** The moves row of an order or a delivery: a button for each status the company's map allows from where it stands, for
 * whoever may move it, and nothing for a company that sets none. A press moves at once; a refusal is said under the
 * buttons, and a newer record (`onTheirs`) is shown on the press of its act. */
export function Moves<Doc extends { record: FlowRecord }, Done>({
  page,
  kind,
  doc,
  move,
  unsaved = false,
  filled = false,
  acts,
  take,
  busy = false,
  arranged = false,
  below,
  onDone,
  onTheirs,
}: {
  page: PageProps;
  kind: 'order' | 'request';
  doc: Doc;
  move: (
    status: string,
  ) => Promise<{ kind: 'done'; doc: Done } | { kind: 'conflict'; current: Doc }>;
  /** Changes typed on the page and not saved: the move waits, as the confirm beside it does. */
  unsaved?: boolean;
  /** The page draws no other main act: the next move is drawn filled above the row and left out of it. */
  filled?: boolean;
  /** The page's own presses, drawn in the row after the moves (the confirm, the give): the one marked main is the row's filled button. */
  acts?: readonly RowAct[];
  /** The row's last button, the take-away (a cancel). */
  take?: RowTake;
  /** Another step of the page is under way: every button of the row waits. */
  busy?: boolean;
  /** The order page's arrangement of the row (`MoveRow`'s). */
  arranged?: boolean;
  /** What the page's own presses left, drawn under the buttons. */
  below?: ReactNode;
  onDone: (saved: Done) => void;
  onTheirs: (current: Doc) => void;
}) {
  const { t, i18n } = useTranslation();
  const flow = useFlow(page);
  const stateWord = useStateWord();
  const save = useSave<Doc>(page);
  const { user } = page;
  // every button names an act: the step's own, or “Chuyển sang” and its name, never the name alone
  const moves = movesFor(user, flow, kind, doc.record, i18n.language as Language).map(
    ({ key, word, act, actColour, icon }) => ({
      key,
      word: act ?? t('orders.nextTo', { status: word ?? stateWord(key) }),
      colour: actColour,
      icon,
    }),
  );
  const next = filled ? nextMoveFor(flow, kind, doc.record, moves) : undefined;
  const { outcome } = save;
  const refused = save.detail?.startsWith(REFUSED);
  return (
    <MoveRow
      label={t('orders.statusMoves')}
      moves={moves.filter((move) => move !== next)}
      main={next}
      acts={acts}
      take={take}
      arranged={arranged}
      busy={save.busy || busy}
      disabled={unsaved}
      hint={unsaved ? t('orders.saveFirst') : undefined}
      onMove={(status) => {
        void save.run(() => move(status)).then((done) => done && onDone(done.doc));
      }}
      says={
        <>
          <SaveMessage
            outcome={outcome?.kind ?? null}
            words={{
              failed: refused ? t('orders.statusMoveRefused') : t('orders.statusMoveFailed'),
              forbidden: t('orders.statusMoveForbidden'),
              conflict: t('orders.conflict'),
              reload: t('orders.showTheirs'),
            }}
            onReload={() =>
              outcome?.kind === 'conflict' && outcome.current && onTheirs(outcome.current)
            }
          />
          {below}
        </>
      }
    />
  );
}

/** An order's moves, over the version read (with the next one filled where `filled`): the answer is put where the page puts what an act answers. */
export function OrderMoves({
  page,
  doc,
  unsaved,
  filled,
  acts,
  take,
  busy,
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
  /** The row's last button, the cancel. */
  take?: RowTake;
  busy?: boolean;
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
      take={take}
      busy={busy}
      arranged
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
  take,
  busy,
  below,
  onDone,
  onTheirs,
}: {
  page: PageProps;
  doc: DeliveryDoc;
  /** The row's last button, the cancel. */
  take?: RowTake;
  busy?: boolean;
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
      take={take}
      busy={busy}
      below={below}
      onDone={onDone}
      onTheirs={onTheirs}
    />
  );
}
