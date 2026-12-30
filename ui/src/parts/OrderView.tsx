import {
  can,
  type Language,
  type OrderDoc,
  type Product,
  orderDayOf,
  owedDayOf,
} from '@credo/shared';
import { MessagePhotos } from './MessagePhotos';
import { useFirstRows } from '../useFirstRows';
import { Box, Stack, Text } from '@mantine/core';
import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { dayOf, shownDay } from '../day';
import { useMoney } from '../number';
import {
  LinesTable,
  hasParts,
  NoRequest,
  useDeliveredNotes,
  movedOf,
  useLineHeadings,
  useLineRow,
  linesLine,
} from './OrderParts';
import { ReturnedLines } from './CustomerReturn';
import { OrderHistory } from './OrderHistory';
import { OrderPayments, PaymentsSection, type PaymentsShown } from './OrderPayments';
import { NAME_MARK, NamedIn } from '../components/atoms/PersonName';
import { productPathFor, staffPathFor } from './personPaths';
import { OrderCancelledBox } from './DeliveryNote';
import { OrderMessage } from './OrderMessage';
import {
  DeliveredBody,
  DeliveredParts,
  LiveNote,
  OrderCustomer,
  OrderGoesTo,
} from './DeliveredOrder';
import { OrderFacts } from './OrderFacts';
import { useCopy } from '../copies';
import { useListFields } from '../listFields';
import { RecordOwn } from './RecordOwn';
import { RecordLines } from '../components/organisms/RecordLines';
import type { PageProps } from '../page';
import { PageTabs } from '../components/organisms/PageTabs';
import { Caption } from '../components/atoms/Caption';
import { RecordSections, SectionCard } from '../components/organisms/SectionCard';
import { DetailField } from '../components/molecules/DetailField';
import { MenuRow } from '../components/atoms/MenuRow';
import { usePhone } from '../usePhone';
import { WIDE_QUERY } from '../design-system/tokens';
import { useMatches } from '../useMatches';
import { seesPrices } from '../sees';
import { type CodesNow, useCodesNow } from '../codeNow';
import classes from './OrderView.module.css';

/** The phone's goods of an order read, as the register drew them: a ruled list, each line marked where its price moved. */
function GoodsRow({
  doc,
  products,
  codes,
  prices,
  productTo,
}: {
  doc: OrderDoc;
  products: readonly Product[] | null;
  prices: boolean;
  /** Each product's code as it is today. */
  codes: CodesNow;
  productTo: (productId: string) => string | undefined;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const headings = useLineHeadings();
  const lineRow = useLineRow(prices);
  const { record: order } = doc;
  const moved = prices ? movedOf(doc, products) : new Map<string, number>();
  const notes = useDeliveredNotes(order);
  const first = useFirstRows(order.lines.length);
  return (
    <RecordLines
      underLine
      strong
      more={first.more}
      headings={headings}
      lines={order.lines.slice(0, first.shown).map((line) =>
        lineRow(line, {
          moved: moved.get(line.productId),
          after: notes.get(line.productId),
          code: codes('products', { id: line.productId, code: line.code }),
          to: productTo(line.productId),
        }),
      )}
      prices={prices && order.lines.some((line) => line.price !== undefined)}
      totalShown={order.total !== undefined}
      total={{
        label: t('orders.total'),
        amount: order.total === undefined ? '' : money(order.total),
      }}
    />
  );
}

/** A draft's goods, read with the products' copy (checked at every open) beside it. */
function DraftGoodsRow({
  page,
  doc,
  codes,
  prices,
  productTo,
}: {
  page: PageProps;
  doc: OrderDoc;
  codes: CodesNow;
  prices: boolean;
  productTo: (productId: string) => string | undefined;
}) {
  const products = useCopy('products', page, { every: true });
  return (
    <GoodsRow
      doc={doc}
      codes={codes}
      prices={prices}
      productTo={productTo}
      products={products.data ? products.data.records.map(({ record }) => record) : null}
    />
  );
}

/** An order read, under the page's head and buttons. On a phone it is in tabs (the person page's part): the information first and open (the customer's card, the days, the delivery request, the payments, the note), then the products, then the history. From 768 the facts stand in one card (`OrderFacts`) over the tabs. The selected tab is the page's. */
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
  underBox,
  onTypeProducts,
}: {
  /** Opens the correction of an order with no products, to type them: given to whom may, while it may be corrected. */
  onTypeProducts?: (() => void) | undefined;
  /** Drawn under a cancelled order's box on a phone: the one act its menu would hold. */
  underBox?: ReactNode;
  doc: OrderDoc;
  /** The request is a link only for whoever may open delivery requests; others read its number as words. */
  mayOpenRequest: boolean;
  /** A draft read by whoever may edit it: its goods row then says a price that moved. */
  sayMoved: boolean;
  /** The page's own props: what the customer's block and a delivered order's row read. */
  viewer: PageProps;
  /** The open tab (`lines`, `info` or `history`) and what a press on another does. */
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
  const prices = seesPrices(viewer.user);
  const productTo = (id: string) => productPathFor(viewer.user, id);
  const notes = useDeliveredNotes(order);
  const none = <NoRequest page={viewer} order={order} />;
  // The planned day shows while no delivery is live and nothing was delivered; once sent, the delivery's own day does; with none, its "not chosen" word.
  // Where the company counts what it owes, the day of a note since lost is the last one said, and it is the one shown.
  const said = viewer.owedLate ? owedDayOf(order) : order.deliverOn;
  const planned =
    order.outside === undefined &&
    said !== undefined &&
    request === null &&
    !hasParts(order) &&
    order.state !== 'fulfilled'
      ? shownDay(said, language)
      : request
        ? shownDay(request.day, language)
        : t('orders.deliverOnNone');
  // Its row is for an order sent for a day, or one that may still be: not an outside delivery, nor one delivered in parts or whole with no live delivery.
  const cancelled = order.state === 'cancelled';
  const dayAsked =
    !cancelled &&
    outside === undefined &&
    (request !== null || (!hasParts(order) && order.state !== 'fulfilled'));
  const returned = (order.returns ?? []).reduce((sum, { lines }) => sum + lines.length, 0);
  const history = <OrderHistory page={viewer} id={order.id} version={doc.v} />;
  // A draft, and a cancelled order, that never had a delivery note has no delivery block: it could say only that there is none. Why an order was cancelled stands in its box under the head.
  const noteBlock =
    request !== null ||
    outside !== undefined ||
    hasParts(order) ||
    (!cancelled && (order.state !== 'draft' || order.dropped !== undefined));
  // A delivered order says so in its request row, for whoever may see deliveries.
  const delivered = order.state === 'fulfilled' && request !== null && mayOpenRequest;
  const driver = () =>
    request && (
      <NamedIn
        sentence={t('orders.byDriver', { name: NAME_MARK })}
        name={request.driver.name}
        to={staffPathFor(viewer.user, request.driver.id)}
      />
    );
  const sentRow = request ? (
    mayOpenRequest ? (
      <Stack gap="xs">
        <MenuRow inset to={`/deliveries/${request.id}`}>
          {request.number}
        </MenuRow>
        <Text>{driver()}</Text>
      </Stack>
    ) : (
      <Text>
        {request.number}
        {' · '}
        {driver()}
      </Text>
    )
  ) : (
    <Caption>{none}</Caption>
  );
  // An order delivered in parts lists each part's delivery, then what is true of the rest: its live delivery, or the words.
  const parted = hasParts(order);
  const sentOf = (rest: ReactNode, whole: ReactNode) =>
    parted ? (
      <DeliveredParts
        parts={order.delivered!}
        lines={order.lines}
        mayOpen={mayOpenRequest}
        rest={cancelled || (order.state === 'fulfilled' && request) ? null : rest}
      />
    ) : delivered ? (
      whole
    ) : (
      rest
    );
  const goods = (
    <OrderMessage
      ruledAbove={!phone && prices && order.total !== undefined}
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
      {phone ? (
        sayMoved ? (
          <DraftGoodsRow
            page={viewer}
            doc={doc}
            codes={codes}
            prices={prices}
            productTo={productTo}
          />
        ) : (
          <GoodsRow doc={doc} products={null} codes={codes} prices={prices} productTo={productTo} />
        )
      ) : (
        <LinesTable
          lines={order.lines}
          total={order.total}
          codes={codes}
          notes={notes}
          prices={prices}
          productTo={productTo}
          unitUnder={!wide}
        />
      )}
    </OrderMessage>
  );
  // The delivery's grey line, folded on a phone: who delivers and for which day.
  const sentLine = outside
    ? outside.how === 'counter'
      ? t('orders.outsideCounter')
      : outside.carrier
    : request
      ? t('orders.byDriver', { name: request.driver.name })
      : undefined;
  // A block that would hold its one sentence alone is that sentence under its name, no fold.
  const sentAlone = noteBlock && outside === undefined && request === null && !parted;
  // drawn inside the payments' render, so that its windows are held whatever the width draws
  const phoneInfo = (payments: PaymentsShown | null) => (
    <RecordSections editing={false}>
      <Stack gap={0}>
        <Box mb="md">
          <OrderCustomer page={viewer} order={order} seesDeliveries={mayOpenRequest} />
        </Box>
        {/* The day it was placed is the head's; it is said again only beside the day it is to be delivered. */}
        {dayAsked && (
          <div className={classes.days}>
            <DetailField label={t('orders.day')} value={shownDay(orderDayOf(order), language)} />
            {/* once delivered it is the day it was, under the delivery note's word */}
            <LiveNote page={viewer} order={order} sees={mayOpenRequest}>
              {(note) => {
                const done = order.state === 'fulfilled';
                const at = done ? note?.deliveredAt : undefined;
                return (
                  <DetailField
                    label={t(done ? 'orders.noteDay' : 'orders.deliverOn')}
                    value={at === undefined ? planned : dayOf(at, language)}
                    act={
                      onMoveDay && { words: t('orders.moveDay'), onPress: onMoveDay, pencil: true }
                    }
                  />
                );
              }}
            </LiveNote>
          </div>
        )}
        {sentAlone && (
          <div className={classes.days}>
            <DetailField label={t('orders.sentTitle')} value={none} />
          </div>
        )}
        {noteBlock && !sentAlone && (
          <SectionCard
            fold
            plain
            title={t(outside ? 'orders.outside' : 'orders.sentTitle')}
            line={sentLine}
          >
            {outside ? (
              <Stack gap="xs">
                {outside.how === 'counter' ? (
                  <Text>{t('orders.outsideCounter')}</Text>
                ) : (
                  <>
                    <DetailField
                      label={t('orders.outsideCarrierName')}
                      value={outside.carrier}
                      act={
                        onMend && {
                          words: t('orders.changeCarrier'),
                          onPress: () => onMend('carrier'),
                          pencil: true,
                        }
                      }
                    />
                    {/* a code not there yet is said to whoever may add it, and to nobody else */}
                    {(outside.code !== undefined || onMend) && (
                      <DetailField
                        label={t('orders.outsideCode')}
                        value={outside.code ?? t('orders.noCode')}
                        act={
                          onMend && {
                            words: t('orders.changeCode'),
                            onPress: () => onMend('code'),
                            pencil: true,
                          }
                        }
                      />
                    )}
                  </>
                )}
              </Stack>
            ) : (
              sentOf(sentRow, <DeliveredBody page={viewer} order={order} fallback={sentRow} />)
            )}
          </SectionCard>
        )}
        {returned > 0 && (
          <SectionCard
            fold
            plain
            title={t('orders.customerReturn')}
            line={linesLine(t, returned, null)}
          >
            <ReturnedLines page={viewer} order={order} />
          </SectionCard>
        )}
        {payments && <PaymentsSection {...payments} />}
        <RecordOwn sources={[{ fields: ownFields, extra: order.extra }]} folded act={own} />
        {order.note !== undefined && (
          <SectionCard fold plain title={t('orders.note')} line={order.note}>
            <Text>{order.note}</Text>
          </SectionCard>
        )}
      </Stack>
    </RecordSections>
  );
  const onPhone = (payments: PaymentsShown | null) => {
    const tabs = (
      <PageTabs
        value={['info', 'lines', 'history'].includes(tab) ? tab : 'info'}
        onChange={onTab}
        tabs={[
          { value: 'info', label: t('orders.tabInfo'), panel: phoneInfo(payments) },
          { value: 'lines', label: t('orders.lines'), panel: goods },
          { value: 'history', label: t('history.title'), panel: history },
        ]}
      />
    );
    return cancelled ? (
      <Stack gap="lg">
        <OrderCancelledBox page={viewer} doc={doc} />
        {underBox}
        {tabs}
      </Stack>
    ) : (
      tabs
    );
  };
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
          history={history}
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
