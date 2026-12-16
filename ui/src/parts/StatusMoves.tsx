import {
  type DeliveryDoc,
  type FlowRecord,
  type Language,
  movesFrom,
  type OrderDoc,
  type SavedDelivery,
  type SavedOrder,
} from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { MoveRow } from '../components/molecules/MoveRow';
import { SaveMessage } from '../components/organisms/SaveMessage';
import { useFlow, useStateWord } from '../flow';
import type { PageProps } from '../page';
import { useSave } from '../useSave';

const REFUSED = 'flow:';

/** The moves row of an order or a delivery: a button for each status the company's map allows from where it stands, for
 * whoever may move it, and nothing for a company that sets none. A press moves at once; a refusal is said under the
 * buttons, and a newer record (`onTheirs`) is shown on the press of its act. */
function Moves<Doc extends { record: FlowRecord }, Done>({
  page,
  kind,
  doc,
  move,
  unsaved = false,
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
  onDone: (saved: Done) => void;
  onTheirs: (current: Doc) => void;
}) {
  const { t, i18n } = useTranslation();
  const flow = useFlow(page);
  const stateWord = useStateWord();
  const save = useSave<Doc>(page);
  const { user } = page;
  const moves = movesFrom(
    flow,
    kind,
    doc.record,
    { root: user.root, permissions: user.permissions, employeeId: user.person },
    i18n.language as Language,
  ).map(({ key, word }) => ({ key, word: word ?? stateWord(key) }));
  const { outcome } = save;
  const refused = save.detail?.startsWith(REFUSED);
  return (
    <MoveRow
      label={t('orders.statusMoveTo')}
      moves={moves}
      busy={save.busy}
      disabled={unsaved}
      hint={unsaved ? t('orders.saveFirst') : undefined}
      onMove={(status) => {
        void save.run(() => move(status)).then((done) => done && onDone(done.doc));
      }}
      says={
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
      }
    />
  );
}

/** An order's moves, over the version read: the answer is put where the page puts what an act answers. */
export function OrderMoves({
  page,
  doc,
  unsaved,
  onDone,
  onTheirs,
}: {
  page: PageProps;
  doc: OrderDoc;
  unsaved: boolean;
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
      onDone={onDone}
      onTheirs={onTheirs}
    />
  );
}

/** A delivery's moves, by its own driver or the office. */
export function DeliveryMoves({
  page,
  doc,
  onDone,
  onTheirs,
}: {
  page: PageProps;
  doc: DeliveryDoc;
  onDone: (saved: SavedDelivery) => void;
  onTheirs: (current: DeliveryDoc) => void;
}) {
  return (
    <Moves
      page={page}
      kind="request"
      doc={doc}
      move={(status) => page.api.moveDeliveryStatus(doc.record.id, { version: doc.v, status })}
      onDone={onDone}
      onTheirs={onTheirs}
    />
  );
}
