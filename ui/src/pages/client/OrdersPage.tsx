import {
  addDays,
  can,
  codeDayOf,
  isWalkIn,
  type Language,
  ORDER_LIST_DAYS,
  orderDayOf,
  statusColour,
  type Order,
  paymentStateShown,
  paymentStateOf,
  phoneShown,
} from '@credo/shared';
import { Group, Stack } from '@mantine/core';
import { Tag } from '../../components/atoms/Tag';
import { DataTable } from '../../components/molecules/DataTable';
import { IconClipboardList, IconPlus } from '@tabler/icons-react';
import { ICON_SIZES } from '../../design-system/tokens';
import { ActionRow } from '../../components/atoms/ActionRow';
import { RecordCode } from '../../components/atoms/RecordCode';
import { PersonName } from '../../components/atoms/PersonName';
import { Caption } from '../../components/atoms/Caption';
import { PageState } from '../../components/organisms/PageState';
import { useEffect, useState } from 'react';
import { OrderChips, OrderPhoneList, type OrderGroup } from '../../parts/OrderPhoneList';
import { flowTone, ORDER_ROWS } from '../../design-system/tokens';
import { usePhone } from '../../usePhone';
import { useWide } from '../../useWide';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { shownDay } from '../../day';
import { Loaded } from '../../frame/Loaded';
import { useMoney } from '../../number';
import { heldDays } from '../../deliveryMarks';
import { StatusMarked } from '../../parts/StatusMarked';
import { useStateWord, useStatusWords } from '../../flow';
import type { PageProps } from '../../page';
import { customerCodeNow, useCodesNow } from '../../codeNow';
import { seesPrices, useStaff } from '../../sees';
import { keptWeeks, useOrders, weeksReaching } from '../../orders';
import { useCopy } from '../../copies';
import { CopyFailed } from '../../parts/CopyAge';
import { ActionButton } from '../../components/atoms/ActionButton';
import { useListNarrowing } from '../../parts/ListNarrowing';
import { WaitingForMe } from '../../parts/WaitingForMe';
import { ListTitleRow } from '../../components/organisms/ListTitleRow';
import { PageHeader } from '../../components/organisms/PageHeader';
import { SectionCard } from '../../components/organisms/SectionCard';
import { useTurns } from '../../turns';
import { holdsTyped } from '../../listSearch';
import {
  keepsOrder,
  ORDER_CLEARED,
  ORDER_TURN,
  orderIsLate,
  orderIsUrgent,
  orderSetup,
} from '../../orderFilter';
import {
  OrderFilterDrawer,
  orderBarFilters,
  orderFilters,
  orderStatusChoices,
} from '../../parts/orderFilters';
import { PaymentTag } from '../../parts/OrderPayments';
import { textIn } from '../../listSheet';
import { groupsShown, pageOfRows } from '../../paging';
import { useListState } from '../../useListState';
import { OrderSheet } from '../../parts/OrderSheet';
import { outsideTag, outsideWords } from '../../parts/OrderParts';
import { customerPathFor } from '../../parts/personPaths';
import { plainPress, useQuick } from '../../quick';

/** The orders of "Cần bạn xử lý" drawn first; the rest come at the press of "more". */
const YOURS_FIRST = 5;

/** The orders of the last `ORDER_LIST_DAYS`, newest first, each with its number, day, customer, total, state
 * and the driver of the one sent; the `ORDER_LIST_DAYS` before are one click away once the last row is shown. The search
 * reads the number, the customer, the driver and the state's word over the weeks shown, and a page or a phone's "more" pages the found. */
export function OrdersPage(page: PageProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const money = useMoney();
  const prices = seesPrices(page.user);
  const [weeks, setWeeks] = useState(() => keptWeeks(page.lists));
  const navigate = useNavigate();
  const phone = usePhone();
  // From a PC's width (1200) the orders are a table under headings; below it, a phone's and a tablet's alike, one row an order.
  const wide = useWide();
  const today = page.today();
  const state = useListState(orderSetup(page.lists, 'orders', today));
  const { criteria, rowsShown } = state;
  // "Ngày đặt" reads back: the weeks grow to reach the oldest day an order of the range can be filed in, as presses of "Xem 7 ngày trước đó" would, and the device keeps them.
  const reach = criteria.ordered === null ? 1 : weeksReaching(criteria.ordered.day, today);
  const weeksRead = Math.max(weeks, reach);
  // The weeks the range needs are taken into the state while drawing, and the device keeps them.
  if (reach > weeks) setWeeks(reach);
  useEffect(() => {
    if (reach > 1) page.lists?.write('orderWeeks', { weeks: Math.max(weeks, reach) });
  }, [reach, weeks, page.lists]);
  // A typed code names its day, read beside the weeks where it is before them.
  const loaded = useOrders(page, weeksRead, codeDayOf(criteria.q));
  const words = useStatusWords(page);
  const rows: Order[] = loaded.data ?? [];
  // Money is drawn where some order holds a total or the payment state sent in its place: a company that typed no price sees no total, no payment column and no payment filter.
  const moneyShown = rows.some((order) => order.total !== undefined || order.paid !== undefined);
  // How an order left is a filter where some order read left outside; a payment filter where money is shown. Held in the address while none is drawn, either is let go.
  const outsideShown = rows.some((order) => order.outside !== undefined);
  const live = {
    ...criteria,
    ...(moneyShown ? {} : { payment: [] }),
    ...(outsideShown ? {} : { way: '' as const }),
  };
  // The order whose quick view is open, found among all the orders read (every week on screen), so a search or a page changed under it never closes it.
  const quick = useQuick(rows, ({ id }) => id);
  const stateWord = useStateWord();
  const turns = useTurns(page, words.flow);
  /** Whether it is the viewer's department's turn on an order, by its own status or its waiting delivery's. */
  const mine = (order: Order) => turns.isMine(order, loaded.liveOf(order.id));
  const statusWord = (key: string) => words.named('order', key) ?? stateWord(key);
  // The customers' copy names a chosen customer no order read names (where the viewer may see it).
  const customers = useCopy('customers', page, { enabled: can(page.user, 'customers.canView') });
  // The staff's copy is read only for a chosen driver no order read names (where the viewer may see it).
  const driverUnnamed =
    criteria.driver !== '' && !rows.some(({ request }) => request?.driver.id === criteria.driver);
  const staff = useStaff(page, { enabled: driverUnnamed && can(page.user, 'staff.canView') });
  const filters = orderFilters(live, {
    flow: words.flow,
    wordOf: statusWord,
    t,
    turns: turns.mine,
    payments: moneyShown,
    rows,
    today,
    customerName: (id) =>
      customers.data?.records.find(({ record }) => record.id === id)?.record.name,
    driverName: (id) =>
      staff.data?.people.find(({ employee }) => employee.id === id)?.employee.name,
  });
  const filtered = filters.some(({ set }) => set);
  const narrowed = criteria.q.trim() !== '' || filtered;
  // On a phone the status chips give way while the drawer holds a filter other than the status (the chips' own press sets the status, and they must stay to be pressed again); "Bỏ lọc" brings them back. A search alone keeps them.
  const drawerFiltered = filters.some(({ key, set }) => set && key !== 'status');
  const narrowing = useListNarrowing({
    list: state,
    words: {
      search: t('staff.search'),
      hint: t('orders.searchPlaceholder'),
      searchClear: t('staff.searchClear'),
      clear: t('staff.filtersClear'),
      noMatch: t('orders.noMatch'),
    },
    phone,
    narrowed,
    alsoCleared: ORDER_CLEARED,
  });
  // The codes of today (`useCodesNow`): an order keeps the code it was written with, and is found by the customer's code
  // now as well; with no copy of the customers, or no right to see it, the kept code alone is read.
  const codes = useCodesNow(page, ['customers', 'products']);
  // Every typed word among an order's number, its customer's code (the kept one and today's), name and phone, its driver and its state's word, over the weeks shown (a phone also by its digits).
  const typed = rows.filter((order) => {
    const phoneText = phoneShown(textIn(order.customer.extra['phone']));
    return holdsTyped(
      criteria.q,
      [
        order.number,
        isWalkIn(order.customer) ? t('orders.walkIn') : order.customer.code,
        customerCodeNow(codes, order.customer),
        order.customer.name,
        phoneText,
        order.request?.driver.name ?? '',
        ...outsideWords(order),
        t(`orders.state.${order.state}`),
        words.of('order', order) ?? '',
      ],
      phoneText,
    );
  });
  // Then what the filters choose.
  const found = typed.filter((order) => keepsOrder(order, live, words.flow, today, mine));
  /** How many orders the filters would keep with these criteria changed. */
  const countWith = (patch: Partial<typeof criteria>) =>
    typed.filter((order) => keepsOrder(order, { ...live, ...patch }, words.flow, today, mine))
      .length;
  // The urgent ones (marked by a person, not finished) come first, each once, whatever their day; the rest keep their order (newest first).
  const urgentFound = found.filter(orderIsUrgent);
  const restFound = found.filter((order) => !orderIsUrgent(order));
  // From a tablet's width a page of `size` orders; on a phone the first rows, more at each press of "more".
  const { page: at, rows: pageRows } = pageOfRows(
    [...urgentFound, ...restFound],
    criteria.page,
    criteria.size,
  );
  // No order in the weeks loaded: the empty line alone, with no search and no pager.
  const nobody = loaded.data !== null && loaded.settled && rows.length === 0;
  // The week before is offered once the list's last row is on screen.
  const lastShown = phone ? rowsShown >= found.length : at * criteria.size >= found.length;
  const add = can(page.user, 'orders.canCreate')
    ? { label: t('orders.new'), to: '/orders/new' }
    : undefined;
  const pager = found.length > 0 && narrowing.pager(found.length, at);
  const from = addDays(today, 1 - weeksRead * ORDER_LIST_DAYS);

  /** An order's status as a chip with its marks, in the company's colour for the step where it names one. */
  /** An order's customer cell: the name, with "Khách lẻ" beside it for a walk-in buyer. */
  const customerCell = (order: Order) => {
    const name = (
      <PersonName name={order.customer.name} to={customerPathFor(page.user, order.customer)} />
    );
    return isWalkIn(order.customer) ? (
      <Group gap="xs" wrap="wrap">
        {name}
        <Tag>{t('orders.walkIn')}</Tag>
      </Group>
    ) : (
      name
    );
  };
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
  // The orders of the weeks shown that are the viewer's department's turn, drawn first while nothing narrows the list.
  const yours =
    turns.mine && !narrowed ? rows.filter((order) => mine(order) && !orderIsUrgent(order)) : [];
  // How many of them are drawn: the first few, then all at the press of "more".
  const [allYours, setAllYours] = useState(false);
  const yoursShown = allYours ? yours : yours.slice(0, YOURS_FIRST);
  const yoursLeft = yours.length - yoursShown.length;
  const yoursTitle = `${t('orders.yourTurn')} · ${yours.length}`;
  /** A day's head: "Hôm nay · 19/12/2026 · 11 đơn", yesterday's "Hôm qua", any other the date alone, then the count. */
  const dayHead = (day: string, count: number) => {
    const named =
      day === today
        ? `${t('orders.dayToday')} · ${shownDay(day, language)}`
        : day === addDays(today, -1)
          ? `${t('orders.dayYesterday')} · ${shownDay(day, language)}`
          : shownDay(day, language);
    return t('orders.dayHead', { day: named, count });
  };
  /** A phone row's total with the order's payment state after it ("1.500.000 · Đã thu 1 phần"), the state only on an order delivered and not fully paid (the one that asks for an act); the state alone where the person sees no prices; none where nothing is drawn. */
  const totalWords = (order: Order) =>
    [
      prices && order.total !== undefined ? money(order.total) : undefined,
      order.state === 'fulfilled' && paymentStateShown(order) && paymentStateOf(order) !== 'paid'
        ? t(`payments.state.${paymentStateOf(order)}`)
        : undefined,
    ]
      .filter((part) => part !== undefined)
      .join(' · ') || undefined;
  /** The orders found as one group a day, in the list's order (newest first), cut to the first rows a phone shows; a row says its customer over its number and driver, its total over its status (the day is the group's). */
  const dayGroups = (): OrderGroup[] => {
    // A phone draws the first `rowsShown` rows of everything found; a tablet the rows of the page it is on.
    const urgentRows = phone ? urgentFound : pageRows.filter(orderIsUrgent);
    const restRows = phone ? restFound : pageRows.filter((order) => !orderIsUrgent(order));
    const days = new Map<string, Order[]>();
    for (const order of restRows) days.set(order.day, [...(days.get(order.day) ?? []), order]);
    const groups = [...days].map(([day, orders]) => ({
      key: day,
      title: dayHead(day, orders.length),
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
      total: totalWords(order),
      badge: marked(order),
      urgent: orderIsUrgent(order),
    });
    // "Đơn gấp · N" above every other group, counted with the rows shown; "Cần bạn xử lý" follows it.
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
  /** The phone's status chips: "Tất cả" and a chip for each status the filter names (never "Cần bạn xử lý", which has no colour of its own) that keeps an order, or is the one chosen. A press toggles the status in the filter's own list, through the same `narrow`, so the chip and "Lọc" are one state; several may be on. */
  const chips = orderStatusChoices(words.flow, statusWord, t, turns.mine)
    .filter(({ value }) => value !== ORDER_TURN)
    .map(({ value, label }) => ({
      value,
      label,
      count: countWith({ status: [value] }),
      solid:
        flowTone(statusColour(words.flow, 'order', value) ?? 'hue-1')?.solid ?? ORDER_ROWS.muted,
    }))
    .filter(({ value, count }) => count > 0 || criteria.status.includes(value));

  // A check that failed over the orders the device still holds.
  const failed = <CopyFailed failed={loaded.checkFailed} missed={loaded.dayMissed} />;
  // The list under the head: the one `Loaded` block, drawn by both widths.
  const list = (
    <Loaded status={loaded.status} onRetry={loaded.reload}>
      {rows.length === 0 ? (
        <PageState
          state="empty"
          title={t('orders.emptyDays', { days: loaded.read })}
          mark={<IconClipboardList size={ICON_SIZES.mark} />}
          add={
            add && (
              <ActionButton
                meaning="main"
                to={add.to}
                wide={phone}
                icon={phone ? <IconPlus size={ICON_SIZES.button} /> : undefined}
              >
                {add.label}
              </ActionButton>
            )
          }
        />
      ) : found.length === 0 ? (
        loaded.seeking ? (
          <PageState state="loading" />
        ) : (
          narrowing.noMatch
        )
      ) : !wide ? (
        <Stack gap="xs">
          <OrderPhoneList groups={dayGroups()} />
          {phone && pager}
        </Stack>
      ) : (
        <DataTable
          label={t('nav.orders')}
          columns={[
            { heading: t('orders.number'), id: 'number', oneLine: true },
            { heading: t('orders.day'), id: 'day', oneLine: true },
            { heading: t('orders.customer'), id: 'customer' },
            ...(prices && moneyShown
              ? [{ heading: t('orders.total'), id: 'total', number: true, oneLine: true }]
              : []),
            { heading: t('orders.stateHeading'), id: 'state', oneLine: true },
            ...(moneyShown ? [{ heading: t('payments.title'), id: 'payment', oneLine: true }] : []),
            { heading: t('orders.driver'), id: 'driver' },
          ]}
          rows={pageRows.map((order, at) => {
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
                      : dayHead(
                          order.day,
                          pageRows.filter((one) => !orderIsUrgent(one) && one.day === order.day)
                            .length,
                        ),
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
                ...(prices && moneyShown
                  ? [order.total === undefined ? '' : money(order.total)]
                  : []),
                marked(order),
                ...(moneyShown ? [<PaymentTag key="payment" order={order} />] : []),
                order.request?.driver.name ?? outsideTag(t, order) ?? '',
              ],
            };
          })}
        />
      )}
    </Loaded>
  );

  return (
    <Stack gap="lg">
      {phone ? (
        // The title row, then the search row with the list in a stack of no gap: the row's room (8 px above, 10 below) is its own, as on the staff list, and its sticky run is the whole list. With no order the title row keeps the page's own gap to the empty line.
        <Stack gap={nobody ? 'lg' : 'xs'}>
          <ListTitleRow title={t('nav.orders')} add={nobody ? undefined : add} />
          {failed}
          <Stack gap={0}>
            {!nobody && (
              <OrderFilterDrawer
                filters={filters}
                today={today}
                lead={narrowing.searchBox}
                countOf={(choosing) => countWith(choosing)}
                narrow={state.narrow}
              />
            )}
            {!nobody && !drawerFiltered && (
              <OrderChips
                all={{ label: t('orders.chipAll'), count: countWith({ status: [] }) }}
                chips={chips}
                chosen={criteria.status}
                onChoose={(value) =>
                  state.narrow({
                    status:
                      value === ''
                        ? []
                        : criteria.status.includes(value)
                          ? criteria.status.filter((one) => one !== value)
                          : [...criteria.status, value],
                  })
                }
                label={t('orders.chipsLabel')}
              />
            )}
            <WaitingForMe page={page} searching={criteria.q !== '' || filtered} />
            {list}
          </Stack>
        </Stack>
      ) : (
        <PageHeader
          title={t('nav.orders')}
          actions={
            !nobody &&
            can(page.user, 'orders.canCreate') && (
              <ActionButton meaning="main" to="/orders/new">
                {t('orders.new')}
              </ActionButton>
            )
          }
        />
      )}
      {!phone && failed}
      {!phone && !nobody && (
        <Caption>{t('orders.since', { day: shownDay(from, language) })}</Caption>
      )}
      {!phone &&
        !nobody &&
        narrowing.bar(orderBarFilters(filters, state.narrow, today), undefined, true)}
      {wide && yours.length > 0 && (
        <SectionCard title={yoursTitle}>
          <Stack gap="sm" align="flex-start">
            <DataTable
              label={yoursTitle}
              columns={[
                { heading: t('orders.number'), oneLine: true },
                { heading: t('orders.customer') },
                { heading: t('orders.stateHeading'), oneLine: true },
              ]}
              rows={yoursShown.map((order) => ({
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
              }))}
            />
            {yoursLeft > 0 && (
              <ActionButton meaning="other" onClick={() => setAllYours(true)}>
                {t('pager.more', { count: yoursLeft })}
              </ActionButton>
            )}
          </Stack>
        </SectionCard>
      )}
      {!phone && list}
      {!phone && found.length > 0 && pager}
      {lastShown && (
        <ActionRow>
          <ActionButton
            meaning="other"
            onClick={() => {
              setWeeks(weeksRead + 1);
              page.lists?.write('orderWeeks', { weeks: weeksRead + 1 });
            }}
          >
            {t('orders.earlier')}
          </ActionButton>
        </ActionRow>
      )}
      {quick.shown && (
        <OrderSheet
          codes={codes}
          prices={prices}
          order={quick.shown}
          word={words.of('order', quick.shown)}
          colour={words.colourOf('order', quick.shown)}
          icon={words.iconOf('order', quick.shown)}
          mayEdit={can(page.user, 'orders.canEdit')}
          customerTo={customerPathFor(page.user, quick.shown.customer)}
          onClose={quick.close}
          onAct={(act) => {
            const { id } = quick.shown!;
            quick.close();
            void navigate(`/orders/${id}`, act === 'edit' ? { state: { edit: true } } : undefined);
          }}
        />
      )}
    </Stack>
  );
}
