import { type Language, type OrderDoc, orderDayOf, type Product } from '@credo/shared';
import { Anchor, Stack, Text } from '@mantine/core';
import { IconListDetails, IconPackage, IconTruck } from '@tabler/icons-react';
import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { shownDay } from '../day';
import { useMoney } from '../number';
import {
  LinesTable,
  linesLine,
  hasParts,
  noRequestOf,
  useDeliveredNotes,
  NoteLine,
  movedOf,
  useLineHeadings,
  useLineRow,
} from './OrderParts';
import { OrderHistory } from './OrderHistory';
import { NAME_MARK, NamedIn } from '../components/atoms/PersonName';
import { staffPathFor } from './personPaths';
import { DeliveredBody, DeliveredParts, OrderCustomer } from './DeliveredOrder';
import { useCopy } from '../copies';
import { RecordLines } from '../components/organisms/RecordLines';
import type { PageProps } from '../page';
import { RecordSections, SectionCard } from '../components/organisms/SectionCard';
import { DetailField } from '../components/molecules/DetailField';
import { MenuRow } from '../components/atoms/MenuRow';
import { usePhone } from '../usePhone';
import { seesPrices } from '../sees';
import { ICON_SIZES } from '../design-system/tokens';
import { type CodesNow, useCodesNow } from '../codeNow';

/** The phone's goods row of an order read, open where a price moved so a confirm is never made blind. */
function GoodsRow({
  doc,
  products,
  codes,
  keptOpen,
  prices,
}: {
  doc: OrderDoc;
  products: readonly Product[] | null;
  prices: boolean;
  /** Each product's code as it is today. */
  codes: CodesNow;
  keptOpen: readonly string[];
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const headings = useLineHeadings();
  const lineRow = useLineRow(prices);
  const { record: order } = doc;
  const moved = prices ? movedOf(doc, products) : new Map<string, number>();
  const notes = useDeliveredNotes(order);
  return (
    <RecordSections
      // drawn again, open, once the products' copy shows a price moved
      key={moved.size > 0 ? 'moved' : 'plain'}
      editing={false}
      keptOpen={moved.size > 0 ? [...keptOpen, 'lines'] : keptOpen}
      nothing={t('person.nothingYet')}
    >
      <SectionCard
        fold="lines"
        icon={<IconPackage size={ICON_SIZES.inline} />}
        title={t('orders.lines')}
        line={linesLine(t, order.lines.length, prices ? money(order.total) : null)}
      >
        <RecordLines
          headings={headings}
          lines={order.lines.map((line) =>
            lineRow(line, {
              moved: moved.get(line.productId),
              note: notes.get(line.productId),
              code: codes('products', { id: line.productId, code: line.code }),
            }),
          )}
          prices={prices}
          total={{ label: t('orders.total'), amount: money(order.total) }}
        />
      </SectionCard>
    </RecordSections>
  );
}

/** A draft's goods row, read with the products' copy (checked at every open) beside it. */
function DraftGoodsRow({
  page,
  doc,
  codes,
  keptOpen,
  prices,
}: {
  page: PageProps;
  doc: OrderDoc;
  codes: CodesNow;
  keptOpen: readonly string[];
  prices: boolean;
}) {
  const products = useCopy('products', page, { every: true });
  return (
    <GoodsRow
      doc={doc}
      codes={codes}
      keptOpen={keptOpen}
      prices={prices}
      products={products.data ? products.data.records.map(({ record }) => record) : null}
    />
  );
}

/** An order read: from 768 one column at every width, its customer, lines and total, then its request, On a phone it is the register: three folded rows (the day and the customer, the goods, the request). The status row and the acts are the page's. */
export function OrderView({
  doc,
  page,
  viewer,
  keptOpen,
  mayOpenRequest,
}: {
  doc: OrderDoc;
  /** The request is a link only for whoever may open delivery requests; others read its number as words. */
  mayOpenRequest: boolean;
  /** Given for a draft read by whoever may edit it: its goods row then says a price that moved. */
  page?: PageProps;
  /** The page's own props: what the customer's block and a delivered order's row read. */
  viewer: PageProps;
  /** The rows (by their ids) a save changed, drawn open on a phone. */
  keptOpen: readonly string[];
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const phone = usePhone();
  const { record: order } = doc;
  const { request } = order;
  const codes = useCodesNow(viewer, ['products']);
  const prices = seesPrices(viewer.user);
  const notes = useDeliveredNotes(order);
  const none = noRequestOf(t, order);
  // The planned day shows while no delivery is live and nothing was delivered; once sent, the delivery's own day does.
  const planned =
    order.deliverOn !== undefined &&
    request === null &&
    !hasParts(order) &&
    order.state !== 'fulfilled'
      ? shownDay(order.deliverOn, language)
      : null;
  const history = <OrderHistory page={viewer} id={order.id} version={doc.v} />;
  const customer = <OrderCustomer page={viewer} order={order} seesDeliveries={mayOpenRequest} />;
  // A delivered order says so in its request row, open on a phone, for whoever may see deliveries.
  const delivered = order.state === 'fulfilled' && request !== null && mayOpenRequest;
  const driver = (rest: string[]) =>
    request && (
      <NamedIn
        sentence={[t('orders.byDriver', { name: NAME_MARK }), ...rest].join(' · ')}
        name={request.driver.name}
        to={staffPathFor(viewer.user, request.driver.id)}
      />
    );
  const sentOnPhone = request ? (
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
    <Text c="dimmed">{none}</Text>
  );
  const sentWide = request ? (
    <Text>
      {mayOpenRequest ? (
        <Anchor component={Link} to={`/deliveries/${request.id}`}>
          {request.number}
        </Anchor>
      ) : (
        request.number
      )}
      {' · '}
      {driver([t('orders.forDay', { day: shownDay(request.day, language) })])}
    </Text>
  ) : (
    <Text c="dimmed">{none}</Text>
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
  if (phone) {
    return (
      <>
        <RecordSections
          editing={false}
          keptOpen={delivered || parted ? [...keptOpen, 'request'] : keptOpen}
          nothing={t('person.nothingYet')}
        >
          <Stack gap={0}>
            <SectionCard
              fold="details"
              icon={<IconListDetails size={ICON_SIZES.inline} />}
              title={t('orders.details')}
              line={shownDay(orderDayOf(order), language)}
            >
              <DetailField label={t('orders.day')} value={shownDay(orderDayOf(order), language)} />
              {planned && <DetailField label={t('orders.deliverOn')} value={planned} />}
              {customer}
              <NoteLine note={order.note} />
            </SectionCard>
            {page ? (
              <DraftGoodsRow
                page={page}
                doc={doc}
                codes={codes}
                keptOpen={keptOpen}
                prices={prices}
              />
            ) : (
              <GoodsRow
                doc={doc}
                products={null}
                codes={codes}
                keptOpen={keptOpen}
                prices={prices}
              />
            )}
            <SectionCard
              fold="request"
              icon={<IconTruck size={ICON_SIZES.inline} />}
              title={t('orders.sentTitle')}
              line={request ? t('orders.byDriver', { name: request.driver.name }) : none}
            >
              {sentOf(
                sentOnPhone,
                <DeliveredBody page={viewer} order={order} fallback={sentOnPhone} />,
              )}
            </SectionCard>
            {history}
          </Stack>
        </RecordSections>
      </>
    );
  }
  // One column at every width from 768: the details, the goods, the request, then the steps.
  return (
    <Stack gap="lg">
      <SectionCard icon={<IconListDetails size={ICON_SIZES.inline} />} title={t('orders.details')}>
        <Text>{t('orders.onDay', { day: shownDay(orderDayOf(order), language) })}</Text>
        {planned && <Text>{`${t('orders.deliverOn')}: ${planned}`}</Text>}
        {customer}
        <NoteLine note={order.note} />
      </SectionCard>
      <SectionCard icon={<IconPackage size={ICON_SIZES.inline} />} title={t('orders.lines')}>
        <LinesTable
          lines={order.lines}
          total={order.total}
          codes={codes}
          notes={notes}
          prices={prices}
        />
      </SectionCard>
      <SectionCard icon={<IconTruck size={ICON_SIZES.inline} />} title={t('orders.sentTitle')}>
        {sentOf(sentWide, <DeliveredBody page={viewer} order={order} fallback={sentWide} />)}
      </SectionCard>
      {history}
    </Stack>
  );
}
