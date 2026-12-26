import { type Language, type OrderDoc, type Product, orderDayOf } from '@credo/shared';
import { Box, Stack, Text } from '@mantine/core';
import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { shownDay } from '../day';
import { useMoney } from '../number';
import {
  CustomerFrame,
  LinesTable,
  hasParts,
  noRequestOf,
  useDeliveredNotes,
  movedOf,
  useLineHeadings,
  useLineRow,
} from './OrderParts';
import { OrderHistory } from './OrderHistory';
import { OrderPayments } from './OrderPayments';
import { NAME_MARK, NamedIn } from '../components/atoms/PersonName';
import { productPathFor, staffPathFor } from './personPaths';
import { DeliveredBody, DeliveredParts, OrderCustomer } from './DeliveredOrder';
import { useCopy } from '../copies';
import { RecordLines } from '../components/organisms/RecordLines';
import type { PageProps } from '../page';
import { PageTabs } from '../components/organisms/PageTabs';
import { Caption } from '../components/atoms/Caption';
import { RecordSections, SectionCard } from '../components/organisms/SectionCard';
import { DetailField } from '../components/molecules/DetailField';
import { MenuRow } from '../components/atoms/MenuRow';
import { usePhone } from '../usePhone';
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
  return (
    <RecordLines
      headings={headings}
      lines={order.lines.map((line) =>
        lineRow(line, {
          moved: moved.get(line.productId),
          note: notes.get(line.productId),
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

/** An order read, under the page's head and buttons, in tabs (the person page's part): the information first and open (the day, the customer's details, the delivery request, the note), then the products, then the history. The selected tab is the page's. */
export function OrderView({
  doc,
  page,
  viewer,
  tab,
  onTab,
  mayOpenRequest,
  onMoveDay,
}: {
  doc: OrderDoc;
  /** The request is a link only for whoever may open delivery requests; others read its number as words. */
  mayOpenRequest: boolean;
  /** Given for a draft read by whoever may edit it: its goods row then says a price that moved. */
  page?: PageProps;
  /** The page's own props: what the customer's block and a delivered order's row read. */
  viewer: PageProps;
  /** The open tab (`lines`, `info` or `history`) and what a press on another does. */
  tab: string;
  onTab: (tab: string) => void;
  /** The change of the delivery's day, a pencil beside it: given to whom may change it, while a delivery is live. */
  onMoveDay?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const phone = usePhone();
  const { record: order } = doc;
  const { request, outside } = order;
  const codes = useCodesNow(viewer, ['products']);
  const prices = seesPrices(viewer.user);
  const productTo = (id: string) => productPathFor(viewer.user, id);
  const notes = useDeliveredNotes(order);
  const none = noRequestOf(t, order);
  // The planned day shows while no delivery is live and nothing was delivered; once sent, the delivery's own day does; with none, its "not chosen" word.
  const planned =
    order.outside === undefined &&
    order.deliverOn !== undefined &&
    request === null &&
    !hasParts(order) &&
    order.state !== 'fulfilled'
      ? shownDay(order.deliverOn, language)
      : request
        ? shownDay(request.day, language)
        : t('orders.deliverOnNone');
  // Its row is for an order sent for a day, or one that may still be: not an outside delivery, nor one delivered in parts or whole with no live delivery.
  const dayAsked =
    outside === undefined &&
    (request !== null || (!hasParts(order) && order.state !== 'fulfilled'));
  const history = <OrderHistory page={viewer} id={order.id} version={doc.v} />;
  // On a phone the customer's block is a closed fold, drawn only where the block holds something.
  const customer = (
    <CustomerFrame.Provider
      value={
        phone
          ? (block, line) => (
              <SectionCard fold plain title={t('orders.customer')} line={line}>
                {block}
              </SectionCard>
            )
          : null
      }
    >
      <OrderCustomer page={viewer} order={order} seesDeliveries={mayOpenRequest} labelled headed />
    </CustomerFrame.Provider>
  );
  // A draft, and a cancelled order, that never had a delivery note has no delivery block: it could say only that there is none. A cancelled order keeps its block where it has a reason to say.
  const noteBlock =
    (order.state !== 'draft' && order.state !== 'cancelled') ||
    request !== null ||
    outside !== undefined ||
    hasParts(order) ||
    order.dropped !== undefined ||
    order.cancelReason !== undefined;
  // A delivered order says so in its request row, for whoever may see deliveries.
  const delivered = order.state === 'fulfilled' && request !== null && mayOpenRequest;
  const driver = (rest: string[]) =>
    request && (
      <NamedIn
        sentence={[t('orders.byDriver', { name: NAME_MARK }), ...rest].join(' · ')}
        name={request.driver.name}
        to={staffPathFor(viewer.user, request.driver.id)}
      />
    );
  const sentRow = request ? (
    mayOpenRequest ? (
      <Stack gap="xs">
        <MenuRow
          inset
          to={`/deliveries/${request.id}`}
          line={t('orders.forDay', { day: shownDay(request.day, language) })}
        >
          {request.number}
        </MenuRow>
        <Text>{driver([])}</Text>
      </Stack>
    ) : (
      <Text>
        {request.number}
        {' · '}
        {driver([t('orders.forDay', { day: shownDay(request.day, language) })])}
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
        mayOpen={mayOpenRequest}
        rest={order.state === 'fulfilled' && request ? null : rest}
      />
    ) : delivered ? (
      whole
    ) : (
      rest
    );
  const goods = phone ? (
    page ? (
      <DraftGoodsRow page={page} doc={doc} codes={codes} prices={prices} productTo={productTo} />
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
    />
  );
  // The folds' grey lines (on a phone): the days, and who delivers and for which day.
  const daysLine = [
    shownDay(orderDayOf(order), language),
    ...(dayAsked ? [`${t('orders.deliverOn')}: ${planned}`] : []),
  ].join(' · ');
  const sentLine = outside
    ? outside.how === 'counter'
      ? t('orders.outsideCounter')
      : outside.carrier
    : request
      ? [
          t('orders.byDriver', { name: request.driver.name }),
          t('orders.forDay', { day: shownDay(request.day, language) }),
        ].join(' · ')
      : // a block that holds nothing yet says so while it is folded
        none === t('orders.noRequest') && !parted
        ? none
        : undefined;
  const info = (
    <RecordSections editing={false}>
      <Stack gap={phone ? 0 : 'md'}>
        {/* The block may draw nothing: its room then goes with it (the rule in the stylesheet). */}
        <Box className={classes.customer}>{customer}</Box>
        <SectionCard fold plain title={t('orders.daysTitle')} line={daysLine}>
          <Stack gap="xs">
            <DetailField label={t('orders.day')} value={shownDay(orderDayOf(order), language)} />
            {dayAsked && (
              <DetailField
                label={t('orders.deliverOn')}
                value={planned}
                act={onMoveDay && { words: t('orders.moveDay'), onPress: onMoveDay, pencil: true }}
              />
            )}
          </Stack>
        </SectionCard>
        {noteBlock && (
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
                    <DetailField label={t('orders.outsideCarrierName')} value={outside.carrier} />
                    {outside.code !== undefined && (
                      <DetailField label={t('orders.outsideCode')} value={outside.code} />
                    )}
                  </>
                )}
              </Stack>
            ) : (
              sentOf(sentRow, <DeliveredBody page={viewer} order={order} fallback={sentRow} />)
            )}
          </SectionCard>
        )}
        <OrderPayments page={viewer} doc={doc} />
        {order.note !== undefined && (
          <SectionCard fold plain title={t('orders.note')} line={order.note}>
            <Text>{order.note}</Text>
          </SectionCard>
        )}
      </Stack>
    </RecordSections>
  );
  return (
    <PageTabs
      value={['info', 'lines', 'history'].includes(tab) ? tab : 'info'}
      onChange={onTab}
      tabs={[
        { value: 'info', label: t('orders.tabInfo'), panel: info },
        { value: 'lines', label: t('orders.lines'), panel: goods },
        { value: 'history', label: t('history.title'), panel: history },
      ]}
    />
  );
}
