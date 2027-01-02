import {
  type AskedLine,
  can,
  type CustomField,
  type Language,
  type OrderDoc,
  type Product,
} from '@credo/shared';
import { Box, Stack, Text, UnstyledButton } from '@mantine/core';
import { IconChevronRight } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Caption } from '../components/atoms/Caption';
import { MenuRow } from '../components/atoms/MenuRow';
import { NAME_MARK, NamedIn } from '../components/atoms/PersonName';
import { DetailField } from '../components/molecules/DetailField';
import { Dialog } from '../components/organisms/Dialog';
import { type PageTab, PageTabs } from '../components/organisms/PageTabs';
import { RecordLines } from '../components/organisms/RecordLines';
import { RecordSections, SectionCard } from '../components/organisms/SectionCard';
import { type CodesNow, useCodesNow } from '../codeNow';
import { useCopy } from '../copies';
import { TYPE } from '../design-system/tokens';
import { useIconSizes } from '../iconSizes';
import { useListFields } from '../listFields';
import { piecesOf, piecesThere } from '../orderGoods';
import { useFlow } from '../flow';
import { shortByProduct, unitsShort } from '../goodsCount';
import { GivenUp } from './GivenUp';
import type { PageProps } from '../page';
import { seesPrices } from '../sees';
import { useFirstRows } from '../useFirstRows';
import { ReturnedLines } from './CustomerReturn';
import { DeliveredBody, DeliveredParts, LiveNote, OrderCustomer } from './DeliveredOrder';
import { OrderCancelledBox } from './DeliveryNote';
import { MessagePhotos } from './MessagePhotos';
import { OrderHistory } from './OrderHistory';
import { MessageText, OrderMessage } from './OrderMessage';
import {
  hasParts,
  linesLine,
  movedOf,
  NoRequest,
  useDeliveredNotes,
  useLineHeadings,
  useLineRow,
} from './OrderParts';
import { type PaymentsShown, PaymentsSection } from './OrderPayments';
import { carrierFacts, deliveryDayFact, returnedLines } from './OrderSays';
import { productPathFor, staffPathFor } from './personPaths';
import { RecordOwn } from './RecordOwn';
import classes from './OrderView.module.css';

/** The lines the order's note shows before "Xem hết". */
const NOTE_LINES = 3;

/** The order's history. A memo moves no version of the order, so it is read again where the memos differ. */
export function OrderHistoryOf({ page, doc }: { page: PageProps; doc: OrderDoc }) {
  return (
    <OrderHistory
      page={page}
      id={doc.record.id}
      version={[doc.v, ...(doc.memos ?? []).map((memo) => memo.id)].join(' ')}
    />
  );
}

/** The history over an order's page on a phone, the whole screen, read as it opens. */
export function OrderHistoryOver({
  page,
  doc,
  onClose,
}: {
  page: PageProps;
  doc: OrderDoc;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { number, customer } = doc.record;
  return (
    <Dialog
      opened
      onClose={onClose}
      title={t('history.title')}
      subject={t('orders.sendSubject', { number, name: customer.name })}
    >
      <OrderHistoryOf page={page} doc={doc} />
    </Dialog>
  );
}

/** The goods of an order read, as the register draws them: a ruled list, each line marked where its price moved. The total is the head's. */
function GoodsRow({
  doc,
  products,
  codes,
  prices,
  productTo,
  fields,
  short,
}: {
  /** What was counted missing, by product. */
  short: ReadonlyMap<string, AskedLine>;
  /** The products' own fields, whose options order a picked line's columns. */
  fields: readonly CustomField[];
  doc: OrderDoc;
  products: readonly Product[] | null;
  prices: boolean;
  /** Each product's code as it is today. */
  codes: CodesNow;
  productTo: (productId: string) => string | undefined;
}) {
  const headings = useLineHeadings();
  const lineRow = useLineRow(prices, fields);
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
          short: short.get(line.productId),
          code: codes('products', { id: line.productId, code: line.code }),
          to: productTo(line.productId),
        }),
      )}
      prices={prices && order.lines.some((line) => line.price !== undefined)}
      totalShown={false}
      total={{ label: '', amount: '' }}
    />
  );
}

/** A draft's goods, read with the products' copy (checked at every open) beside it. */
function DraftGoodsRow({ page, ...goods }: { page: PageProps } & GoodsProps) {
  const products = useCopy('products', page, { every: true });
  return (
    <GoodsRow
      {...goods}
      products={products.data ? products.data.records.map(({ record }) => record) : null}
    />
  );
}

type GoodsProps = Omit<Parameters<typeof GoodsRow>[0], 'products'>;

/**
 * An order read on a phone, one page: the customer, the delivery day with the delivery note beside it, the order's note,
 * the goods, then a closed fold each for the message (under the goods), the delivery, the returned goods, the payments and
 * the own fields. Where the company keeps memos, "Nội bộ" is the one tab beside it. The history is not here: it is an act
 * of "⋯" (`OrderHistoryOver`).
 */
export function OrderOnPhone({
  doc,
  viewer,
  mayOpenRequest,
  sayMoved,
  tab,
  onTab,
  memos,
  payments,
  planned,
  dayAsked,
  onMoveDay,
  own,
  onMend,
  onTypeProducts,
}: {
  doc: OrderDoc;
  viewer: PageProps;
  mayOpenRequest: boolean;
  sayMoved: boolean;
  tab: string;
  onTab: (tab: string) => void;
  /** The "Nội bộ" tab, where the company keeps memos or the order holds some. */
  memos: PageTab | undefined;
  payments: PaymentsShown | null;
  /** The planned day's words. */
  planned: string;
  /** The order is still to be sent on a day, or was: its day is said. */
  dayAsked: boolean;
  onMoveDay?: (() => void) | undefined;
  own?: { words: string; onPress: () => void } | undefined;
  onMend?: ((field: 'carrier' | 'code') => void) | undefined;
  onTypeProducts?: (() => void) | undefined;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const { record: order } = doc;
  const { request, outside } = order;
  const codes = useCodesNow(viewer, ['products']);
  const icons = useIconSizes();
  const ownFields = useListFields('orders', viewer).fields;
  const goodsFields = useListFields('products', viewer).fields;
  const prices = seesPrices(viewer.user);
  const returned = returnedLines(order);
  const short = shortByProduct(useFlow(viewer), order);
  const parted = hasParts(order);
  const done = order.state === 'fulfilled';
  const driver = () =>
    request && (
      <NamedIn
        sentence={t('orders.byDriver', { name: NAME_MARK })}
        name={request.driver.name}
        to={staffPathFor(viewer.user, request.driver.id)}
      />
    );
  // Beside its day a live note's number stands on the day's own line and in its size, its driver under it.
  const noteCell = request && (
    <Stack gap="sm" align="flex-start">
      {mayOpenRequest ? (
        <UnstyledButton component={Link} to={`/deliveries/${request.id}`} className={classes.note}>
          <Text {...TYPE.fieldValuePhone} span>
            {request.number}
          </Text>
          <IconChevronRight size={icons.field} className={classes.go} aria-hidden />
        </UnstyledButton>
      ) : (
        <Text {...TYPE.fieldValuePhone}>{request.number}</Text>
      )}
      <Text>{driver()}</Text>
    </Stack>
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
  ) : undefined;
  // A lost delivery note is said beside the day; that none was made is said by the status and the foot.
  const lost =
    order.state === 'confirmed' &&
    !request &&
    outside === undefined &&
    // between its parts only a cancel with its reason is said; a note cancelled before any part, with or without one
    (parted ? order.dropped?.reason : order.dropped) !== undefined;
  // A delivered order's delivery, and an order's parts, stand in a fold under the goods; a live note beside its day.
  const live = !done && outside === undefined && noteCell !== null;
  const folded = outside !== undefined || parted || (done && request !== null);
  const rest =
    request || lost ? null : (
      <Caption>
        <NoRequest page={viewer} order={order} />
      </Caption>
    );
  const delivery = outside ? (
    <Stack gap="xs">
      {outside.how === 'counter' ? (
        <Text>{t('orders.outsideCounter')}</Text>
      ) : (
        carrierFacts(t, outside, onMend).map(({ key, ...fact }) => (
          <DetailField key={key} {...fact} />
        ))
      )}
    </Stack>
  ) : parted ? (
    <DeliveredParts
      parts={order.delivered!}
      lines={order.lines}
      mayOpen={mayOpenRequest}
      rest={done && request ? null : rest}
    />
  ) : mayOpenRequest && request ? (
    <DeliveredBody page={viewer} order={order} fallback={sentRow} />
  ) : (
    sentRow
  );
  // The grey line of the closed fold: who carried it, or delivered it.
  const deliveryLine = outside
    ? outside.how === 'counter'
      ? t('orders.outsideCounter')
      : outside.carrier
    : done && request
      ? t('orders.byDriver', { name: request.driver.name })
      : undefined;
  const products = new Set(order.lines.map((line) => line.productId)).size;
  const goods = {
    doc,
    codes,
    prices,
    fields: goodsFields,
    short,
    productTo: (id: string) => productPathFor(viewer.user, id),
  };
  const page = (
    <RecordSections editing={false}>
      <Stack gap={0}>
        <Box mb="md">
          <OrderCustomer page={viewer} order={order} seesDeliveries={mayOpenRequest} />
        </Box>
        {(dayAsked || live || lost) && (
          <div className={classes.days}>
            {/* The day it was placed is the head's. */}
            {dayAsked && (
              <LiveNote page={viewer} order={order} sees={mayOpenRequest}>
                {(note) => (
                  <DetailField {...deliveryDayFact(t, language, order, note, planned, onMoveDay)} />
                )}
              </LiveNote>
            )}
            {live && <DetailField label={t('orders.sentTitle')}>{noteCell}</DetailField>}
            {lost && (
              <div className={classes.across}>
                <DetailField
                  label={t('orders.sentTitle')}
                  value={<NoRequest page={viewer} order={order} />}
                />
              </div>
            )}
          </div>
        )}
        {order.note !== undefined && (
          <SectionCard record title={t('orders.note')}>
            <Stack gap="xs" align="flex-start">
              <MessageText text={order.note} lines={NOTE_LINES} />
            </Stack>
          </SectionCard>
        )}
        <SectionCard
          record
          title={t('orders.lines')}
          figure={
            short.size > 0
              ? piecesThere(order.lines, unitsShort(order.lines, short), language)
              : products > 1
                ? piecesOf(order.lines, language)
                : undefined
          }
          // the message's fold under the goods draws the line itself
          unlined={order.lines.length > 0 && order.message !== undefined}
        >
          <OrderMessage
            firstWords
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
            {sayMoved ? (
              <DraftGoodsRow page={viewer} {...goods} />
            ) : (
              <GoodsRow products={null} {...goods} />
            )}
            <GivenUp order={order} />
          </OrderMessage>
        </SectionCard>
        {folded && (
          <SectionCard
            fold
            plain
            title={t(outside ? 'orders.outside' : 'orders.sentTitle')}
            line={deliveryLine}
          >
            {delivery}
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
      </Stack>
    </RecordSections>
  );
  const body = memos ? (
    <PageTabs
      value={tab === 'memos' ? 'memos' : 'info'}
      onChange={onTab}
      tabs={[{ value: 'info', label: t('orders.tabInfo'), panel: page }, memos]}
    />
  ) : (
    page
  );
  return order.state === 'cancelled' ? (
    <Stack gap="lg">
      <OrderCancelledBox page={viewer} doc={doc} />
      {body}
    </Stack>
  ) : (
    body
  );
}
