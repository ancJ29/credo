import {
  addDays,
  isWalkIn,
  type Language,
  orderDayOf,
  type Order,
  paymentStateShown,
  paymentStateOf,
} from '@credo/shared';
import { Group } from '@mantine/core';
import type { TFunction } from 'i18next';
import { Tag } from '../../components/atoms/Tag';
import { RecordCode } from '../../components/atoms/RecordCode';
import type { OrderGroup } from '../../parts/OrderPhoneList';
import { ORDER_ROWS } from '../../design-system/tokens';
import { shownDay } from '../../day';
import type { useMoney } from '../../number';
import { heldDays } from '../../deliveryMarks';
import { StatusMarked } from '../../parts/StatusMarked';
import type { useStatusWords } from '../../flow';
import { orderIsLate, orderIsUrgent } from '../../orderFilter';
import { PaymentTag } from '../../parts/OrderPayments';
import { groupsShown } from '../../paging';
import { outsideTag } from '../../parts/OrderParts';
import { plainPress } from '../../quick';
import { PersonName } from '../../components/atoms/PersonName';
import { customerPathFor, staffPathFor } from '../../parts/personPaths';
import type { PageProps } from '../../page';

/** What the orders' page draws as rows: a phone's and a tablet's groups, the PC's table under its day bands, and the viewer's own turn. */
export function orderRows({
  t,
  language,
  money,
  prices,
  moneyShown,
  words,
  today,
  phone,
  rowsShown,
  urgentFound,
  restFound,
  pageRows,
  yours,
  yoursShown,
  yoursLeft,
  yoursTitle,
  setAllYours,
  quick,
  user,
}: {
  user: PageProps['user'];
  t: TFunction;
  language: Language;
  money: ReturnType<typeof useMoney>;
  prices: boolean;
  moneyShown: boolean;
  words: ReturnType<typeof useStatusWords>;
  today: string;
  phone: boolean;
  rowsShown: number;
  urgentFound: Order[];
  restFound: Order[];
  pageRows: Order[];
  yours: Order[];
  yoursShown: Order[];
  yoursLeft: number;
  yoursTitle: string;
  setAllYours: (all: boolean) => void;
  quick: { open: (id: string) => void };
}) {
  /** An order's customer cell: the name, with "Khách lẻ" beside it for a walk-in buyer. */
  const customerCell = (order: Order) =>
    isWalkIn(order.customer) ? (
      <Group gap="xs" wrap="wrap">
        {order.customer.name}
        <Tag>{t('orders.walkIn')}</Tag>
      </Group>
    ) : (
      <PersonName quiet name={order.customer.name} to={customerPathFor(user, order.customer)} />
    );
  /** An order's status as a chip with its marks, in the company's colour for the step where it names one. */
  const marked = (order: Order) => (
    <StatusMarked
      status={order.state}
      size="sm"
      word={words.of('order', order)}
      stepColour={words.colourOf('order', order)}
      stepIcon={words.iconOf('order', order)}
      late={orderIsLate(order, today)}
      urgent={orderIsUrgent(order)}
      held={heldDays(order, today)}
    />
  );
  /** How many of the found each day holds, the urgent ones aside (their group counts them): every width says the day's count, not the page's. */
  const dayCounts = new Map<string, number>();
  for (const order of restFound) dayCounts.set(order.day, (dayCounts.get(order.day) ?? 0) + 1);
  /** A day's head: "Hôm nay · 19/12/2026 · 11 đơn", yesterday's "Hôm qua", any other the date alone, then the count. */
  const dayHead = (day: string) => {
    const named =
      day === today
        ? `${t('orders.dayToday')} · ${shownDay(day, language)}`
        : day === addDays(today, -1)
          ? `${t('orders.dayYesterday')} · ${shownDay(day, language)}`
          : shownDay(day, language);
    return t('orders.dayHead', { day: named, count: dayCounts.get(day)! });
  };
  /** A phone row's payment words, under its total: only on an order delivered and not fully paid (the one that asks for an act). */
  const paymentWords = (order: Order) =>
    order.state === 'fulfilled' && paymentStateShown(order) && paymentStateOf(order) !== 'paid'
      ? t(`payments.state.${paymentStateOf(order)}`)
      : undefined;
  /** The orders found as one group a day, in the list's order (newest first), cut to the first rows a phone shows; a row says its customer over its number and driver, its total over its status (the day is the group's). */
  const dayGroups = (): OrderGroup[] => {
    // A phone draws the first `rowsShown` rows of everything found; a tablet the rows of the page it is on.
    const urgentRows = phone ? urgentFound : pageRows.filter(orderIsUrgent);
    const restRows = phone ? restFound : pageRows.filter((order) => !orderIsUrgent(order));
    const days = new Map<string, Order[]>();
    for (const order of restRows) days.set(order.day, [...(days.get(order.day) ?? []), order]);
    const groups = [...days].map(([day, orders]) => ({
      key: day,
      title: dayHead(day),
      rows: orders,
    }));
    const rowOf = (order: Order, withDriver: boolean) => ({
      key: order.id,
      to: `/orders/${order.id}`,
      name: order.customer.name,
      line: [
        order.number,
        isWalkIn(order.customer) ? t('orders.walkIn') : undefined,
        withDriver ? (order.request?.driver.name ?? outsideTag(t, order)) : undefined,
        withDriver && orderDayOf(order) !== order.day
          ? t('orders.orderedOnRow', { day: shownDay(orderDayOf(order), language) })
          : undefined,
      ].filter((part): part is string => part !== undefined && part !== ''),
      total: prices && order.total !== undefined ? money(order.total) : undefined,
      payment: paymentWords(order),
      badge: marked(order),
      urgent: orderIsUrgent(order),
    });
    // "Đơn gấp · N" above every other group, counted with the rows shown; "Đang xử lý" follows it.
    const shown = groupsShown(
      [
        ...(urgentRows.length > 0
          ? [
              {
                key: 'urgent',
                title: t('orders.urgentGroup', { count: urgentFound.length }),
                rows: urgentRows,
              },
            ]
          : []),
        ...groups,
      ],
      phone ? rowsShown : pageRows.length,
    ).map(({ key, title, rows: orders }) => ({
      key,
      title,
      rows: orders.map((order) => rowOf(order, true)),
    }));
    const [first] = shown;
    const urgentGroup = first?.key === 'urgent' ? [first] : [];
    return [
      ...urgentGroup,
      ...(yours.length > 0
        ? [
            {
              key: 'your-turn',
              title: yoursTitle,
              rows: yoursShown.map((order) => rowOf(order, false)),
              ...(yoursLeft > 0
                ? {
                    more: {
                      label: t('pager.more', { count: yoursLeft }),
                      onPress: () => setAllYours(true),
                    },
                  }
                : {}),
            },
          ]
        : []),
      ...shown.slice(urgentGroup.length),
    ];
  };
  /** The PC's table rows, a band over each day's first and the urgent ones'. */
  const tableRows = () =>
    pageRows.map((order, at) => {
      const urgent = orderIsUrgent(order);
      const group = urgent ? 'urgent' : order.day;
      const before = pageRows[at - 1];
      const grouped =
        before === undefined || (orderIsUrgent(before) ? 'urgent' : before.day) !== group;
      return {
        key: order.id,
        ...(grouped
          ? {
              band: urgent
                ? t('orders.urgentGroup', { count: urgentFound.length })
                : dayHead(order.day),
            }
          : {}),
        ...(urgent ? { ground: ORDER_ROWS.urgent.bg } : {}),
        cells: [
          <RecordCode
            key="number"
            code={order.number}
            to={`/orders/${order.id}`}
            onClick={plainPress(() => quick.open(order.id))}
          />,
          shownDay(orderDayOf(order), language),
          customerCell(order),
          ...(prices && moneyShown ? [order.total === undefined ? '' : money(order.total)] : []),
          marked(order),
          ...(moneyShown ? [<PaymentTag key="payment" order={order} />] : []),
          order.request ? (
            <PersonName
              key="driver"
              quiet
              name={order.request.driver.name}
              to={staffPathFor(user, order.request.driver.id)}
            />
          ) : (
            (outsideTag(t, order) ?? '')
          ),
        ],
      };
    });
  /** The rows of the viewer's department's turn. */
  const yoursRows = () =>
    yoursShown.map((order) => ({
      key: order.id,
      cells: [
        <RecordCode
          key="number"
          code={order.number}
          to={`/orders/${order.id}`}
          onClick={plainPress(() => quick.open(order.id))}
        />,
        customerCell(order),
        marked(order),
      ],
    }));

  return { dayGroups, tableRows, yoursRows };
}
