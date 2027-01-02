import { can, type Language, type OrderDoc } from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { useCodesNow } from '../codeNow';
import { OrderMemos } from './OrderMemos';
import { MessagePhotos } from './MessagePhotos';
import { OrderGoesTo } from './DeliveredOrder';
import { dayAwaited, awaitedDay } from './dayAwaited';
import { shownDay } from '../day';
import { LinesTable, hasParts, useDeliveredNotes } from './OrderParts';
import { useFlow } from '../flow';
import { shortByProduct } from '../goodsCount';
import { GivenUp } from './GivenUp';
import { OrderPayments, type PaymentsShown } from './OrderPayments';
import { productPathFor } from './personPaths';
import { OrderMessage } from './OrderMessage';
import { OrderFacts } from './OrderFacts';
import { OrderHistoryOf, OrderOnPhone } from './OrderOnPhone';
import { useListFields } from '../listFields';
import type { PageProps } from '../page';
import { usePhone } from '../usePhone';
import { WIDE_QUERY } from '../design-system/tokens';
import { useMatches } from '../useMatches';
import { seesPrices } from '../sees';

/** An order read, under the page's head and buttons. On a phone it is one page (`OrderOnPhone`). From 768 the facts stand in one card (`OrderFacts`) over the tabs. The selected tab is the page's. */
export function OrderView({
  doc,
  sayMoved,
  viewer,
  tab,
  onTab,
  mayOpenRequest,
  onMoveDay,
  own,
  onMend,
  onTypeProducts,
}: {
  /** Opens the correction of an order with no products, to type them: given to whom may, while it may be corrected. */
  onTypeProducts?: (() => void) | undefined;
  doc: OrderDoc;
  /** The request is a link only for whoever may open delivery requests; others read its number as words. */
  mayOpenRequest: boolean;
  /** A draft read by whoever may edit it: its goods row then says a price that moved. */
  sayMoved: boolean;
  /** The page's own props: what the customer's block and a delivered order's row read. */
  viewer: PageProps;
  /** The open tab (from 768 `lines`, `history` or `memos`; on a phone `info` or `memos`) and what a press on another does. */
  tab: string;
  onTab: (tab: string) => void;
  /** The change of the delivery's day, a pencil beside it: given to whom may change it, while a delivery is live. */
  onMoveDay?: (() => void) | undefined;
  /** The press that changes the order's own values (`useOwnWindow`'s `act`): given to whom may. */
  own?: { words: string; onPress: () => void } | undefined;
  /** The pencils beside the carrier and its tracking code: given to whom may put them right, while the order is sent. */
  onMend?: (field: 'carrier' | 'code') => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const phone = usePhone();
  const wide = useMatches(null, WIDE_QUERY);
  const { record: order } = doc;
  const { request, outside } = order;
  const codes = useCodesNow(viewer, ['products']);
  const ownFields = useListFields('orders', viewer).fields;
  const goodsFields = useListFields('products', viewer).fields;
  const prices = seesPrices(viewer.user);
  const notes = useDeliveredNotes(order);
  const short = shortByProduct(useFlow(viewer), order);
  // The planned day shows while no delivery is live and something is still to deliver; once sent, the delivery's own day does; with none, its "not chosen" word.
  const day = request ? request.day : awaitedDay(order, viewer.owedLate);
  const planned = day === undefined ? t('orders.deliverOnNone') : shownDay(day, language);
  // Its row is for an order sent for a day, or one that may still be: not an outside delivery, nor one done with no live delivery.
  const cancelled = order.state === 'cancelled';
  const dayAsked = !cancelled && outside === undefined && (request !== null || dayAwaited(order));
  // Drawn where the company keeps memos, and where an order holds some already.
  const memos =
    viewer.memos || doc.memos?.length
      ? {
          value: 'memos',
          label: t('memos.tab'),
          count: doc.memos?.length || undefined,
          panel: <OrderMemos key={order.id} page={viewer} doc={doc} />,
        }
      : undefined;
  // A draft, and a cancelled order, that never had a delivery note has no delivery block: it could say only that there is none. Why an order was cancelled stands in its box under the head.
  const noteBlock =
    request !== null ||
    outside !== undefined ||
    hasParts(order) ||
    (!cancelled && (order.state !== 'draft' || order.dropped !== undefined));
  const goods = (
    <OrderMessage
      ruledAbove={prices && order.total !== undefined}
      count={order.lines.length}
      message={order.message}
      onType={onTypeProducts}
      photos={
        <MessagePhotos
          page={viewer}
          of={{ order: order.id }}
          ids={order.message?.photos}
          send={
            order.state === 'draft' &&
            (can(viewer.user, 'orders.canEdit') || can(viewer.user, 'orders.canCreate'))
              ? order.id
              : undefined
          }
        />
      }
    >
      <LinesTable
        short={short}
        fields={goodsFields}
        lines={order.lines}
        total={order.total}
        codes={codes}
        notes={notes}
        prices={prices}
        productTo={(id) => productPathFor(viewer.user, id)}
        unitUnder={!wide}
      />
      <GivenUp order={order} />
    </OrderMessage>
  );
  // drawn inside the payments' render, so that its windows are held whatever the width draws
  const onPhone = (payments: PaymentsShown | null) => (
    <OrderOnPhone
      doc={doc}
      viewer={viewer}
      mayOpenRequest={mayOpenRequest}
      sayMoved={sayMoved}
      tab={tab}
      onTab={onTab}
      memos={memos}
      payments={payments}
      planned={planned}
      dayAsked={dayAsked}
      onMoveDay={onMoveDay}
      own={own}
      onMend={onMend}
      onTypeProducts={onTypeProducts}
    />
  );
  const wider = (payments: PaymentsShown | null) => (
    <OrderGoesTo page={viewer} order={order} sees={mayOpenRequest}>
      {(customer, note) => (
        <OrderFacts
          doc={doc}
          viewer={viewer}
          customer={customer}
          note={note}
          mayOpenRequest={mayOpenRequest}
          own={[{ fields: ownFields, extra: order.extra }]}
          ownAct={own}
          payments={payments}
          planned={planned}
          dayAsked={dayAsked}
          noteBlock={noteBlock}
          onMoveDay={onMoveDay}
          onMend={onMend}
          goods={goods}
          history={<OrderHistoryOf page={viewer} doc={doc} />}
          memos={memos}
          tab={tab}
          onTab={onTab}
        />
      )}
    </OrderGoesTo>
  );
  return (
    <OrderPayments page={viewer} doc={doc}>
      {phone ? onPhone : wider}
    </OrderPayments>
  );
}
