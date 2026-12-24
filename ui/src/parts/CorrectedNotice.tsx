import {
  type DeliveryDoc,
  type Language,
  type OrderDoc,
  type SavedDelivery,
  type SavedOrder,
} from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { FormMessage } from '../components/molecules/FormMessage';
import { minuteOf } from '../day';
import type { PageProps } from '../page';
import { type Outcome, useSave } from '../useSave';
import { StepSays } from './StepSays';

/** When a correction was made, as the line says it. */
export function useCorrectedWords() {
  const { t, i18n } = useTranslation();
  return (at: number) => t('orders.corrected', { time: minuteOf(at, i18n.language as Language) });
}

/** The line, its "Đã hiểu" for whoever acts next (none for one who only reads), and what the press left. */
function CorrectedLine<Doc>({
  at,
  onSeen,
  filled,
  busy,
  save,
  onTheirs,
}: {
  at: number;
  /** The press that reads the mark away; none for a reader who may not. */
  onSeen?: () => void;
  /** "Đã hiểu" is the page's one filled button; else it is drawn as another act. */
  filled: boolean;
  busy: boolean;
  save: { outcome: Outcome<Doc>; clear: () => void };
  onTheirs: (current: Doc) => void;
}) {
  const { t } = useTranslation();
  const said = useCorrectedWords();
  return (
    <>
      <FormMessage
        kind="warning"
        standing
        act={
          onSeen ? (
            <ActionButton meaning={filled ? 'main' : 'other'} busy={busy} onClick={onSeen}>
              {t('orders.seen')}
            </ActionButton>
          ) : undefined
        }
      >
        {said(at)}
      </FormMessage>
      <StepSays
        save={save}
        failed={t('orders.seenFailed')}
        forbidden={t('orders.seenForbidden')}
        onTheirs={onTheirs}
      />
    </>
  );
}

/**
 * The line on an order that was put right while no delivery was live: drawn to everybody who reads the order, with
 * "Đã hiểu" for whoever acts next (`mayRead`: the department whose turn its status is, or anybody where no turn is set).
 * The press clears the mark.
 */
export function OrderCorrected({
  page,
  doc,
  mayRead,
  filled,
  onDone,
  onTheirs,
}: {
  page: PageProps;
  doc: OrderDoc;
  mayRead: boolean;
  /** The page draws no other main act: "Đã hiểu" is then its filled button. */
  filled: boolean;
  onDone: (saved: SavedOrder) => void;
  onTheirs: (current: OrderDoc) => void;
}) {
  const save = useSave<OrderDoc>(page);
  const { corrected } = doc.record;
  if (corrected === undefined) return null;
  return (
    <CorrectedLine
      at={corrected.at}
      filled={filled}
      busy={save.busy}
      save={save}
      onSeen={
        mayRead
          ? () =>
              void save
                .run(() => page.api.seenOrder(doc.record.id, { version: doc.v }))
                .then((done) => done && onDone(done.doc))
          : undefined
      }
      onTheirs={onTheirs}
    />
  );
}

/**
 * The line on a waiting delivery whose order was put right or whose day was moved: its own driver reads it and presses
 * "Đã hiểu", which clears the mark. A delivery no longer waiting says nothing of it.
 */
export function DeliveryCorrected({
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
  const save = useSave<DeliveryDoc>(page);
  const { corrected, state } = doc.record;
  if (corrected === undefined || state !== 'waiting') return null;
  return (
    <CorrectedLine
      at={corrected.at}
      // the driver's page keeps its one filled button for the photo
      filled={false}
      busy={save.busy}
      save={save}
      onSeen={() =>
        void save
          .run(() => page.api.seenDelivery(doc.record.id, { version: doc.v }))
          .then((done) => done && onDone(done.doc))
      }
      onTheirs={onTheirs}
    />
  );
}
