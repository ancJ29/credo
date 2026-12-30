import type { CustomField, FlowColour, FlowIcon, Language, Order } from '@credo/shared';
import { MessagePhotos } from './MessagePhotos';
import { can, isWalkIn, orderDayOf, orderOpen, owedDayOf } from '@credo/shared';
import { IconPencil } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { StatusBadge } from '../components/atoms/StatusBadge';
import { Sheet } from '../components/organisms/Sheet';
import { ICON_SIZES } from '../design-system/tokens';
import { shownDay } from '../day';
import { heldDays } from '../deliveryMarks';
import { orderIsLate } from '../orderFilter';
import { customerCodeNow, type CodesNow } from '../codeNow';
import { NoteMark } from '../components/atoms/NoteMark';
import { useMoney } from '../number';
import { NAME_MARK, NamedIn, PersonName } from '../components/atoms/PersonName';
import type { PageProps } from '../page';
import { deliveryPathFor, productPathFor, staffPathFor } from './personPaths';
import { Tag } from '../components/atoms/Tag';
import { customerFields } from './customerFields';
import { dayAwaited } from './dayAwaited';
import { hasParts, LinesTable, NoRequest, useDeliveredNotes } from './OrderParts';
import { lineParts } from '../lineParts';
import classes from './OrderSheet.module.css';
import { PaymentTag } from './OrderPayments';
import { ownSection } from './ownFields';
import { ownHeld } from './RecordOwn';
import { OrderMessage } from './OrderMessage';
import { LiveNote } from './DeliveredOrder';

/** What an order's quick view asks of its list: the order's page, or the page opened for editing. */
export type OrderAct = 'open' | 'edit';

/** An order's quick view over the orders' list, drawn from the order the list already holds, with no call of its own but a lost note's (`NoRequest`) and, for whoever may see deliveries, the live note's: its number, its state's badge with "Gấp", "Giữ N ngày" for goods long set aside and the payment state, the customer, the day and the total (for whoever sees prices), "Sửa đơn" for a draft that whoever opens it may edit (every other state has no act), the phone and the address the goods go to with the way to the map under it (the live delivery's, else as the order kept them) and the customer's code as it is today, the goods as rows with the total last (up to 50 lines, scrolling over the foot), its request as words, after it the order's note, and at its foot the full page. Its history, and the phone or address the page fills from the customer's record, stay on the page. */
export function OrderSheet({
  order,
  word,
  colour,
  icon,
  mayEdit,
  customerTo,
  user,
  page,
  codes,
  prices = true,
  fields = [],
  owedToday,
  onClose,
  onAct,
}: {
  order: Order;
  /** The company's own word for where the order stands, where it has one. */
  word?: string | undefined;
  colour?: FlowColour | undefined;
  icon?: FlowIcon | undefined;
  mayEdit: boolean;
  /** The customer's page, for whoever may open customers: the name in the line is its link. */
  customerTo?: string | undefined;
  /** Who reads: the goods, the delivery note and its driver are links for whoever may open them; left out, words. */
  user?: PageProps['user'] | undefined;
  /** Where given, a lost delivery note's number in its sentence is its link (`NoRequest`). */
  page: PageProps;
  /** The customer's and the goods' codes as they are today (`useCodesNow`). */
  codes: CodesNow;
  /** Draw prices, amounts and the total: off for a person who does not see prices. */
  prices?: boolean;
  /** The company's own fields of orders: those that hold a value are drawn. */
  fields?: readonly CustomField[];
  /** Today, where the company counts what it owes (`owedLate`): the order then says "Quá hạn" as its row does, and its day is the last one said. */
  owedToday?: string | undefined;
  onClose: () => void;
  onAct: (act: OrderAct) => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const money = useMoney();
  const notes = useDeliveredNotes(order);
  const { customer, request } = order;
  const held = heldDays(order, page.today());
  // Where the company counts what it owes, the day said is that of a note since lost, and the order says it is late.
  const lastDay = owedToday === undefined ? order.deliverOn : owedDayOf(order);
  const noteTo = user && request ? deliveryPathFor(user, request.id) : undefined;
  const driverTo = user && request ? staffPathFor(user, request.driver.id) : undefined;
  const linked = noteTo !== undefined || driverTo !== undefined;
  const said = lineParts(
    request
      ? [
          linked ? (
            <PersonName quiet name={request.number} to={noteTo} onClick={onClose} />
          ) : (
            request.number
          ),
          linked ? (
            <NamedIn
              quiet
              sentence={t('orders.byDriver', { name: NAME_MARK })}
              name={request.driver.name}
              to={driverTo}
            />
          ) : (
            t('orders.byDriver', { name: request.driver.name })
          ),
          t('orders.forDay', { day: shownDay(request.day, language) }),
        ]
      : [
          <NoRequest page={page} order={order} onClick={onClose} />,
          lastDay !== undefined &&
            dayAwaited(order) &&
            order.state !== 'cancelled' &&
            `${t('orders.deliverOn')}: ${shownDay(lastDay, language)}`,
        ],
    classes.part,
  );
  const sheet = (goesTo: Order['customer']) => (
    <Sheet
      opened
      onClose={onClose}
      title={t('orders.orderTitle', { number: order.number })}
      whole={order.number}
      tags={
        <>
          <StatusBadge status={order.state} word={word} stepColour={colour} stepIcon={icon} />
          {owedToday !== undefined && orderIsLate(order, owedToday, true) && (
            <NoteMark kind="late" />
          )}
          {order.urgent === true && orderOpen(order) && <NoteMark kind="urgent" />}
          {held ? <Tag meaning="warning">{t('orders.heldDays', { count: held })}</Tag> : null}
          <PaymentTag order={order} />
          {isWalkIn(customer) && <Tag>{t('orders.walkIn')}</Tag>}
        </>
      }
      line={
        <>
          <PersonName name={customer.name} to={customerTo} onClick={onClose} />
          {` · ${shownDay(orderDayOf(order), language)}`}
          {prices && order.total !== undefined && ` · ${money(order.total)}`}
        </>
      }
      acts={
        mayEdit && order.state === 'draft'
          ? [
              {
                label: t('orders.correct'),
                icon: <IconPencil size={ICON_SIZES.button} />,
                onClick: () => onAct('edit'),
              },
            ]
          : []
      }
      sections={[
        // why a cancelled order was cancelled comes first, as its page's box does
        ...(order.state === 'cancelled' && order.cancelReason !== undefined
          ? [
              {
                title: t('orders.whyTitle'),
                body: order.cancelReason,
              },
            ]
          : []),
        {
          title: t('orders.customer'),
          fields: customerFields(t, customerCodeNow(codes, customer), goesTo),
        },
        ...ownSection(
          t('own.title'),
          ownHeld(fields, order.extra, language).map(({ field }) => field),
          order.extra,
          language,
        ),
        {
          title: t('orders.lines'),
          body: (
            <OrderMessage
              ruledAbove
              count={order.lines.length}
              message={order.message}
              photos={
                <MessagePhotos page={page} of={{ order: order.id }} ids={order.message?.photos} />
              }
            >
              <LinesTable
                lines={order.lines}
                total={order.total}
                rows
                notes={notes}
                codes={codes}
                prices={prices}
                productTo={user && ((id) => productPathFor(user, id))}
              />
            </OrderMessage>
          ),
        },
        // a cancelled order that was never sent has no delivery to speak of
        ...(order.state === 'cancelled' &&
        request === null &&
        order.outside === undefined &&
        !hasParts(order)
          ? []
          : [{ title: t('orders.sentTitle'), body: said, words: true }]),
        // the order's note is its own section after the delivery, as on its page
        { title: t('orders.note'), body: order.note },
      ]}
      foot={{ main: { label: t('parts.openPage'), onClick: () => onAct('open') } }}
    />
  );
  return (
    <LiveNote
      page={page}
      order={order}
      sees={user !== undefined && can(user, 'deliveries.canView')}
    >
      {(note) => sheet(note?.customer ?? customer)}
    </LiveNote>
  );
}
