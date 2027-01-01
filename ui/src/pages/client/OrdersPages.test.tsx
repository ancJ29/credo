import { anOrderIdOn } from '../../../tests/made';
import {
  DEMO_CUSTOMERS,
  DEMO_DELIVERIES,
  DEMO_NEXT_ORDER_NUMBER,
  DEMO_NEXT_REQUEST_NUMBER,
  DEMO_ORDERS,
  DEMO_PRODUCTS,
  DEMO_TODAY,
  demoId,
} from '@credo/shared/demo';
import {
  addDays,
  GONE_CUSTOMER,
  goneProduct,
  newestOrdersFirst,
  ORDER_LIST_DAYS,
  paymentShown,
  paymentStateOf,
  withheldFrom,
  type OrderDoc,
  phoneShown,
  madeOn,
  newFiledId,
} from '@credo/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { daysRead, changeRequests, deliveryAt } from '../../../tests/deliveries';
import { choose, named, optionsOf } from '../../../tests/choose';
import { openApp, type Spied } from '../../../tests/open';
import { changeOrders, holdOrders, orderDaysRead } from '../../../tests/orders';
import { openRecordPage } from '../../../tests/record';
import { boxDay, typeDay } from '../../../tests/typeDay';
import { atWidth } from '../../../tests/width';
import { turns } from '../../../tests/turn';
import { type Api, ApiError } from '../../api';
import { shownDay } from '../../day';
import { orderIsUrgent } from '../../orderFilter';

import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;
/** The seven days that end `back` days before today, newest first. */
const daysBack = (back: number) =>
  Array.from({ length: ORDER_LIST_DAYS }, (_, n) => addDays(DEMO_TODAY, -back - n));
/** The first week's days: tomorrow's too, which a device a day ahead files orders under. */
const TOMORROW = addDays(DEMO_TODAY, 1);
/** The words a customer's and a product's option carries in its drop-down. */
const customerName = (customer: { name: string }) => named(customer.name);
const productName = (product: { name: string }) => named(product.name);

/** A word at the start of a label, the star of a required field allowed after it. */
const starting = (word: string) => new RegExp(`^${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const wordsVi = DICTIONARIES.vi;
// The since line's words before its day, whatever day the page counts from.
const sinceWords = words.orders.since.split('{{day}}')[0];
const LAN = 'EMP-0001';
const money = (amount: number) =>
  words.orders.money.replace('{{amount}}', new Intl.NumberFormat('en').format(amount));
const day = (value: string) =>
  new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(Date.parse(`${value}T00:00:00Z`));

/** What the facts' card says under a label. */
const cellOf = (label: string) => screen.getByText(label).parentElement!.textContent;

/** The text of each row of the first table, cell by cell. */
const rows = () =>
  within(screen.getByRole('table'))
    .getAllByRole('row')
    .filter((row) => !row.hasAttribute('data-band'))
    .map((row) => [...row.querySelectorAll('th, td')].map((cell) => cell.textContent));

/** A phone's row of an order: the whole row is the link to it, its line naming the number. */
const phoneRow = (number: string) =>
  screen.findByRole('link', { name: (_, element) => element.textContent.includes(number) });

/** A day's group head's day: "Today · 19 Dec 2026", "Yesterday · …", or the day alone. */
const dayNamed = (value: string) =>
  value === DEMO_TODAY
    ? `${words.orders.dayToday} · ${shownDay(value, 'en')}`
    : value === addDays(DEMO_TODAY, -1)
      ? `${words.orders.dayYesterday} · ${shownDay(value, 'en')}`
      : shownDay(value, 'en');

const draftToday = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
const draftOlder = DEMO_ORDERS.find((one) => one.day !== DEMO_TODAY && one.state === 'draft')!;
const sentToday = DEMO_ORDERS.find((one) => one.request?.day === DEMO_TODAY)!;
const unsent = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request === null)!;
const cancelledOrder = DEMO_ORDERS.find((one) => one.state === 'cancelled')!;
const at = (order: { id: string }) => `/orders/${order.id}`;

const orderTitle = (number: string) => words.orders.orderTitle.replace('{{number}}', number);

const heading = (name: string | RegExp, level = 2) => screen.findByRole('heading', { level, name });

/** The draft's form is drawn once the two lists are in. */
const formReady = () => screen.findByRole('button', { name: words.orders.saveDraft });

/** A form field by its label, the star of a required one allowed. */
const customerBox = () => screen.findByRole('combobox', { name: starting(words.orders.customer) });

const field = (label: string) =>
  screen.getByLabelText(starting(label), { selector: 'input, select, textarea' });

describe('the orders list', () => {
  afterEach(() => vi.useRealTimers());

  it('Someone who may see orders opens them from the menu: the last 7 days’, newest first, each with its number, day, customer, total, state, and the driver of one sent; the 7 days before are one click away', async () => {
    const drawn = openApp('/orders', { as: LAN });

    expect(await heading(words.nav.orders)).toBeTruthy();
    await screen.findAllByRole('row');
    expect(rows().length).toBe(DEMO_ORDERS.length + 1);
    expect(rows()[0]).toEqual([
      words.orders.number,
      words.orders.day,
      words.orders.customer,
      words.orders.total,
      words.orders.stateHeading,
      words.payments.title,
      words.orders.driver,
    ]);
    // a band across the table for the urgent orders, then one for each day, in sentence case (the phone's heads, as words)
    const bands = [...document.querySelectorAll('tr[data-band]')].map((band) => band.textContent);
    expect(bands[0]).toBe(
      words.orders.urgentGroup.replace(
        '{{count}}',
        String(DEMO_ORDERS.filter(orderIsUrgent).length),
      ),
    );
    expect(bands.length).toBeGreaterThan(1);
    for (const band of bands) expect(band).not.toBe(band.toUpperCase());
    // the urgent orders come first, whatever their day; the rest newest first
    const newest = [
      ...DEMO_ORDERS.filter(orderIsUrgent).sort(newestOrdersFirst),
      ...DEMO_ORDERS.filter((one) => !orderIsUrgent(one)).sort(newestOrdersFirst),
    ];
    expect(rows().slice(1)).toEqual(
      newest.map((one) => [
        one.number,
        day(one.day),
        one.customer.name,
        money(one.total!),
        {
          draft: words.orders.state.draft,
          // a company that sets nothing runs the legacy statuses: a confirmed order is "New"
          confirmed: 'New',
          fulfilled: words.orders.state.fulfilled,
          cancelled: words.orders.state.cancelled,
        }[one.state] +
          // an order a person marked urgent, still open, carries "Gấp"
          (orderIsUrgent(one) ? words.orders.urgent : ''),
        // an open or finished order reads its payment state (the data set holds some payments)
        one.state === 'confirmed' || one.state === 'fulfilled'
          ? words.payments.state[paymentStateOf({ ...one, total: one.total! })]
          : '',
        one.request?.driver.name ?? '',
      ]),
    );
    // 222 case 11: each state is a StatusBadge, its status on the chip
    expect(
      screen
        .getAllByRole('row')
        .filter((row) => !row.hasAttribute('data-band'))
        .slice(1)
        .map((row) => row.querySelector('[data-status]')?.getAttribute('data-status')),
    ).toEqual(newest.map((one) => one.state));
    // a copy of each of the seven days that end today
    expect(orderDaysRead(drawn.api)).toEqual([TOMORROW, ...daysBack(0)]);
    expect(
      screen.getByText(words.orders.since.replace('{{day}}', day(addDays(DEMO_TODAY, -6)))),
    ).toBeTruthy();
    expect(
      within(screen.getAllByRole('navigation', { name: words.nav.menu })[0])
        .getAllByRole('link')
        .map((link) => link.textContent)
        .slice(0, 3),
    ).toEqual([words.nav.home, words.nav.orders, words.nav.deliveries]);

    await userEvent.click(screen.getByRole('button', { name: words.orders.earlier }));

    await waitFor(() =>
      expect(orderDaysRead(drawn.api)).toEqual([TOMORROW, ...daysBack(0), ...daysBack(7)]),
    );
    expect(
      await screen.findByText(words.orders.since.replace('{{day}}', day(addDays(DEMO_TODAY, -13)))),
    ).toBeTruthy();
    expect(rows().length).toBe(DEMO_ORDERS.length + 1);
  });

  it('keeps an order’s number, day, total and state on one line, so a tablet’s table leaves the customer to wrap', async () => {
    openApp('/orders', { as: LAN });
    await heading(words.nav.orders);
    const first = (await screen.findAllByRole('row')).find(
      (row) => !row.hasAttribute('data-band') && row.querySelector('td'),
    )!;
    const [number, orderDay, customer, total, state, paid, driver] = [
      ...first.querySelectorAll('td'),
    ];
    for (const cell of [number, orderDay, total, state, paid]) {
      expect(cell.style.whiteSpace).toBe('nowrap');
    }
    for (const cell of [customer, driver]) expect(cell.style.whiteSpace).toBe('');
    const headings = screen.getAllByRole('columnheader');
    expect(headings.map((one) => one.style.whiteSpace)).toEqual([
      'nowrap',
      'nowrap',
      '',
      'nowrap',
      'nowrap',
      'nowrap',
      '',
    ]);
  });

  /** The first order row's customer cell. */
  const customerCellOfFirst = async () => {
    await heading(words.nav.orders);
    const first = (await screen.findAllByRole('row')).find(
      (row) => !row.hasAttribute('data-band') && row.querySelector('td'),
    )!;
    return first.querySelectorAll('td')[2];
  };

  it('draws the customer’s name as the link to their page for whoever may open customers', async () => {
    openApp('/orders', { as: LAN });
    const customer = await customerCellOfFirst();

    const link = within(customer).getByRole('link');
    expect(link.getAttribute('href')).toMatch(/^\/customers\/./);
    expect(link.textContent).toBe(customer.textContent);
  });

  it('draws the customer’s name as words to whoever may not open customers', async () => {
    openApp('/orders', {
      override: (spied) => {
        spied.me.mockResolvedValue({
          user: { name: 'Xem', root: false, permissions: { 'orders.canView': true } },
        });
      },
    });
    const customer = await customerCellOfFirst();

    expect(customer.textContent).not.toBe('');
    expect(within(customer).queryByRole('link')).toBeNull();
  });

  it('opens an order from its number, and offers New order to whoever may make one', async () => {
    openApp('/orders', { as: LAN });

    const link = await screen.findByRole('link', { name: draftToday.number });
    expect(link.getAttribute('href')).toBe(at(draftToday));
    expect(screen.getByRole('link', { name: words.orders.new }).getAttribute('href')).toBe(
      '/orders/new',
    );
  });

  it('says there are no orders, in Vietnamese too, and offers no New order to someone who may only see', async () => {
    openApp('/orders', {
      language: 'vi',
      override: (spied) => {
        holdOrders(spied, []);
        spied.me.mockResolvedValue({
          user: { name: 'Xem', root: false, permissions: { 'orders.canView': true } },
        });
      },
    });

    expect(
      await screen.findByText(
        wordsVi.orders.emptyDays.replace('{{days}}', String(ORDER_LIST_DAYS)),
      ),
    ).toBeTruthy();
    // an empty list says nothing of the days it covers
    expect(
      screen.queryByText(wordsVi.orders.since.split('{{day}}')[0], { exact: false }),
    ).toBeNull();
    expect(screen.queryByRole('link', { name: wordsVi.orders.new })).toBeNull();
  });

  it('also draws an order a device a day ahead filed under tomorrow, in the first week, and asks for tomorrow’s list once', async () => {
    const ahead = {
      ...draftToday,
      day: addDays(DEMO_TODAY, 1),
      id: anOrderIdOn(addDays(DEMO_TODAY, 1)),
      number: 'DH-99001',
    };
    const drawn = openApp('/orders', {
      as: LAN,
      override: (spied) => holdOrders(spied, [draftToday, ahead]),
    });

    expect(await screen.findByText('DH-99001')).toBeTruthy();
    expect(screen.getByText(draftToday.number)).toBeTruthy();
    expect(orderDaysRead(drawn.api).filter((one) => one === ahead.day)).toHaveLength(1);
  });

  it('draws the days it holds where one could not be read, and says so', async () => {
    openApp('/orders', {
      as: LAN,
      override: (spied, original) =>
        spied.ordersCopy.mockImplementation((day, version) =>
          day === draftOlder.day
            ? Promise.reject(new ApiError(503))
            : original.ordersCopy(day, version),
        ),
    });

    expect(await screen.findByText(draftToday.number)).toBeTruthy();
    // a day never read and not readable now has no saved copy: it says so, and not "showing the saved copy"
    expect((await screen.findByTestId('day-missed')).textContent).toBe(words.common.dayMissed);
    expect(screen.queryByTestId('copy-failed')).toBeNull();
    expect(screen.queryByText(draftOlder.number)).toBeNull();
    expect(screen.queryByText(words.common.loadFailed)).toBeNull();
  });

  it('an empty page speaks only for the days it has read: the week before is pressed, and 7 days stay said until its days have answered', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 1 });
    let release = () => {};
    const slow = new Promise<void>((done) => {
      release = done;
    });
    openApp('/orders', {
      as: LAN,
      override: (spied) => {
        holdOrders(spied, []);
        const held = spied.ordersCopy.getMockImplementation()!;
        spied.ordersCopy.mockImplementation(async (day, version) => {
          if (![TOMORROW, ...daysBack(0)].includes(day)) await slow;
          return held(day, version);
        });
      },
    });
    const said = (days: number) =>
      screen.queryByText(words.orders.emptyDays.replace('{{days}}', String(days)));
    await screen.findByText(words.orders.emptyDays.replace('{{days}}', String(ORDER_LIST_DAYS)));
    expect(said(ORDER_LIST_DAYS)).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: words.orders.earlier }));
    await act(() => vi.advanceTimersByTimeAsync(50));
    expect(said(2 * ORDER_LIST_DAYS)).toBeNull();
    expect(said(ORDER_LIST_DAYS)).toBeTruthy();

    release();
    await waitFor(() => expect(said(2 * ORDER_LIST_DAYS)).toBeTruthy());
  });

  it('says it could not load where no day could be read, and tries again', async () => {
    const drawn = openApp('/orders', {
      as: LAN,
      override: (spied) => {
        // (the seven days, and tomorrow)
        for (let day = 0; day <= ORDER_LIST_DAYS; day += 1) {
          spied.ordersCopy.mockRejectedValueOnce(new ApiError(503));
        }
      },
    });

    expect((await screen.findByRole('alert')).textContent).toContain(words.common.loadFailed);
    // the page failed whole: it says nothing of a missing day above it
    expect(screen.queryByTestId('day-missed')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: words.common.retry }));
    expect(await screen.findByText(draftToday.number)).toBeTruthy();
    expect(orderDaysRead(drawn.api)).toHaveLength(2 * ORDER_LIST_DAYS + 2);
  });

  it('a refusal reads who the person is again', async () => {
    const drawn = openApp('/orders', {
      as: LAN,
      override: (spied) => spied.ordersCopy.mockRejectedValue(new ApiError(403)),
    });

    await screen.findByRole('alert');
    await waitFor(() => expect(drawn.api.me.mock.calls.length).toBeGreaterThan(1));
  });
});

describe('the orders list on a phone', () => {
  const sorted = [...DEMO_ORDERS].sort(newestOrdersFirst);

  it('the orders are grouped by day, newest first, each group headed by its day and its count', async () => {
    atWidth('phone');
    openApp('/orders', { as: LAN });

    await phoneRow(draftToday.number);
    expect(screen.queryByRole('table')).toBeNull();
    // the urgent orders are one group above the days, each once; the days count the rest
    const urgent = DEMO_ORDERS.filter(orderIsUrgent);
    const rest = sorted.filter((order) => !orderIsUrgent(order));
    expect(screen.getAllByRole('heading', { level: 3 }).map((one) => one.textContent)).toEqual([
      ...(urgent.length > 0
        ? [words.orders.urgentGroup.replace('{{count}}', String(urgent.length))]
        : []),
      ...[...new Set(rest.map((one) => one.day))].map((one) =>
        words.orders.dayHead
          .replace('{{day}}', dayNamed(one))
          .replace('{{count}}', String(rest.filter((order) => order.day === one).length)),
      ),
    ]);
  });

  it.each(['wide', 'rows'] as const)(
    'at %s: a day’s head counts the whole day’s orders, not the page’s',
    async (width) => {
      atWidth(width);
      const many = Array.from({ length: 60 }, (_, n) => ({
        ...draftToday,
        id: newFiledId('orders', DEMO_TODAY, demoId(7000 + n)),
        number: `X-${n}`,
        urgent: undefined,
      }));
      openApp('/orders', { as: LAN, override: (spied) => holdOrders(spied, many) });

      const head = words.orders.dayHead
        .replace('{{day}}', `${words.orders.dayToday} · ${shownDay(DEMO_TODAY, 'en')}`)
        .replace('{{count}}', '60');
      expect(await screen.findByText(head)).toBeTruthy();
    },
  );

  it('shows who sees no price the payment state of each order, in the payment column, its filter and a phone row, with no total and no sum', async () => {
    const noPrices = (spied: Spied, original: Api) => {
      spied.me.mockResolvedValue({
        user: { name: 'Kho', root: false, permissions: { 'orders.canView': true } },
      });
      spied.ordersCopy.mockImplementation(async (...asked) =>
        withheldFrom(await original.ordersCopy(...asked), 'none'),
      );
    };
    const stateWord = (one: (typeof DEMO_ORDERS)[number]) =>
      paymentShown(one) ? words.payments.state[paymentStateOf(one)] : '';
    atWidth('wide');
    const wide = openApp('/orders', { as: LAN, override: noPrices });
    await heading(words.nav.orders);
    await screen.findAllByRole('row');
    expect(rows()[0]).toEqual([
      words.orders.number,
      words.orders.day,
      words.orders.customer,
      words.orders.stateHeading,
      words.payments.title,
      words.orders.driver,
    ]);
    const column = rows()
      .slice(1)
      .map((row) => [row[0], row[4]]);
    expect(column.sort()).toEqual(DEMO_ORDERS.map((one) => [one.number, stateWord(one)]).sort());
    expect(column.some(([, word]) => word === words.payments.state.partial)).toBe(true);
    expect(screen.getByRole('table').textContent).not.toMatch(/\d\.\d{3}/);
    wide.unmount();

    atWidth('phone');
    openApp('/orders', { as: LAN, override: noPrices });
    // the state's words only on an order delivered and not fully paid: the one that asks for an act
    const asks = (one: (typeof DEMO_ORDERS)[number]) =>
      one.state === 'fulfilled' && paymentShown(one) && paymentStateOf(one) !== 'paid';
    const owing = DEMO_ORDERS.find(asks)!;
    const row = await phoneRow(owing.number);
    expect(row.textContent).toContain(words.payments.state[paymentStateOf(owing)]);
    expect(row.textContent).not.toContain(money(owing.total!));
    const quiet = DEMO_ORDERS.find(
      (one) => one.state === 'confirmed' && paymentShown(one) && paymentStateOf(one) !== 'paid',
    )!;
    const quietRow = await phoneRow(quiet.number);
    for (const word of Object.values(words.payments.state))
      expect(quietRow.textContent).not.toContain(word);
  });

  it('an order’s row says its total and, once sent, its driver; never its day', async () => {
    atWidth('phone');
    openApp('/orders', { as: LAN });

    const sent = await phoneRow(sentToday.number);
    expect(sent.textContent).toContain(`${sentToday.number} · ${sentToday.request!.driver.name}`);
    expect(sent.textContent).toContain(money(sentToday.total!));
    const open = await phoneRow(unsent.number);
    expect(open.textContent).toContain(unsent.number);
    expect(open.textContent).toContain(money(unsent.total!));
    expect(within(sent).queryByText(new RegExp(day(sentToday.day)))).toBeNull();
  });

  it('the title row’s "+" makes an order for whoever may edit orders, and is not drawn for whoever may not', async () => {
    atWidth('phone');
    openApp('/orders', { as: LAN });

    expect((await screen.findByRole('link', { name: words.orders.new })).getAttribute('href')).toBe(
      '/orders/new',
    );
    cleanupPage();

    openApp('/orders', {
      override: (spied) => {
        spied.me.mockResolvedValue({
          user: { name: 'Xem', root: false, permissions: { 'orders.canView': true } },
        });
      },
    });
    await heading(words.nav.orders);
    expect(screen.queryByRole('link', { name: words.orders.new })).toBeNull();
  });

  it('no "since" line is drawn, and the earlier week’s days join as their own groups', async () => {
    atWidth('phone');
    const drawn = openApp('/orders', {
      as: LAN,
      override: (spied, original) => {
        const before = addDays(DEMO_TODAY, -ORDER_LIST_DAYS);
        spied.ordersCopy.mockImplementation(async (day, version) => {
          if (day !== before) return original.ordersCopy(day, version);
          const record = { ...draftToday, id: demoId(7001), day };
          const version1 = demoId(7002);
          return {
            changed: true,
            version: version1,
            data: { records: [{ v: version1, record }] },
          };
        });
      },
    });

    await phoneRow(draftToday.number);
    expect(screen.queryByText((text) => text.startsWith(sinceWords))).toBeNull();
    const before = screen.getAllByRole('heading', { level: 3 }).length;

    await userEvent.click(screen.getByRole('button', { name: words.orders.earlier }));

    await waitFor(() => expect(orderDaysRead(drawn.api)).toHaveLength(2 * ORDER_LIST_DAYS + 1));
    await waitFor(() =>
      expect(screen.getAllByRole('heading', { level: 3 }).length).toBe(before + 1),
    );
    expect(screen.queryByText((text) => text.startsWith(sinceWords))).toBeNull();
  });
});

describe('a new order', () => {
  const chooseProduct = async (code: string, quantity: number) => {
    const product = DEMO_PRODUCTS.find((one) => one.code === code)!;
    await choose(userEvent, field(words.orders.product), productName(product));
    // the focus goes on to the quantity once a product is picked
    await waitFor(() => expect(document.activeElement).toBe(field(words.orders.quantity)));
    await userEvent.setup({ delay: null }).type(field(words.orders.quantity), String(quantity));
    await userEvent.click(screen.getByRole('button', { name: words.orders.addLine }));
  };

  it('A new order: the office picks a customer from the list and products from the list, each with a quantity in whole units; a product added twice is one line; each line shows its unit, price and amount, the order its total in đồng', async () => {
    openApp('/orders/new', { as: LAN });
    await heading(words.orders.newTitle);
    await customerBox();

    await choose(userEvent, field(words.orders.customer), customerName(DEMO_CUSTOMERS[0]));
    await chooseProduct('VT-001', 40);
    await chooseProduct('VT-002', 3);
    await chooseProduct('VT-001', 10);

    // the customer and the products come from the two lists, each with its grey line, the customers A to Z,
    // and the row that adds last
    expect(await optionsOf(userEvent, field(words.orders.customer))).toEqual([
      ...DEMO_CUSTOMERS.toSorted((a, b) => a.name.localeCompare(b.name, 'vi')).map(
        (one) =>
          `${one.name} ${[phoneShown(String(one.extra['phone'])), one.code].filter(Boolean).join(' · ')}`,
      ),
      words.lists.customers.newButton,
    ]);
    expect(rows()).toEqual([
      [
        words.orders.product,
        words.orders.unit,
        words.orders.price,
        words.orders.quantity,
        words.orders.amount,
        '',
      ],
      ['VT-001 · Xi măng PCB40', 'bao', '95,000', '50', '4,750,000', words.orders.remove],
      ['VT-002 · Cát xây tô', 'm³', '320,000', '3', '960,000', words.orders.remove],
      ['', '', '', words.orders.total, money(5_710_000), ''],
    ]);
    // no price is typed anywhere
    expect(screen.queryByLabelText(starting(words.orders.price))).toBeNull();

    await userEvent.click(
      screen.getByRole('button', {
        name: words.orders.removeLine.replace('{{name}}', 'Cát xây tô'),
      }),
    );
    expect(rows().at(-1)).toEqual(['', '', '', words.orders.total, money(4_750_000), '']);
  });

  it('A line’s price is the product’s, set by the app, never typed; the total is the sum of the lines, with no VAT, discount or fee beyond a product’s own line (S1’s transport fee is one); a confirmed order keeps its prices and its customer’s name, phone and address as they were', async () => {
    const changed = { ...sentToday, lines: sentToday.lines.map((line) => ({ ...line, price: 1 })) };
    openApp('/orders/new', { as: LAN });
    await heading(words.orders.newTitle);
    await customerBox();
    await choose(userEvent, field(words.orders.customer), customerName(DEMO_CUSTOMERS[0]));
    await chooseProduct('VT-001', 1);
    await chooseProduct('DV-001', 1);

    // the product's price, and the fee as a line of its own, and nothing else added
    expect(rows().at(-1)).toEqual(['', '', '', words.orders.total, money(95_000 + 150_000), '']);
    expect(
      rows()
        .slice(1, 3)
        .map((row) => row[2]),
    ).toEqual(['95,000', '150,000']);
    cleanupPage();

    // a confirmed order shows the prices and the customer it was saved with, not the lists' now
    // the lines are the page's second tab
    openApp(`${at(sentToday)}?tab=lines`, {
      as: LAN,
      override: (spied, original) => {
        holdOrders(spied, [{ ...changed, customer: { ...changed.customer, name: 'Tên cũ' } }]);
        // the card draws the live delivery's copy of the customer
        changeRequests(spied, original, (one) => ({
          ...one,
          customer: { ...one.customer, name: 'Tên cũ' },
        }));
      },
    });
    await heading(orderTitle(sentToday.number));
    expect(screen.getByText('Tên cũ')).toBeTruthy();
    expect(rows()[1]?.[2]).toBe('1');
    expect(rows().at(-1)).toEqual(['', '', '', words.orders.total, money(sentToday.total!)]);
  });

  it('An order is saved as a draft and changed again, or confirmed; once confirmed it is not changed', async () => {
    const drawn = openApp('/orders/new', { as: LAN, plain: true });
    await heading(words.orders.newTitle);
    await customerBox();
    expect(
      screen.getByRole('button', { name: words.orders.saveDraft }).hasAttribute('disabled'),
    ).toBe(true);
    await choose(userEvent, field(words.orders.customer), customerName(DEMO_CUSTOMERS[0]));
    await chooseProduct('VT-001', 2);

    await userEvent.click(screen.getByRole('button', { name: words.orders.saveDraft }));

    // saved: no price and no total in the request, and the order's own page opens with its number
    expect(drawn.api.createOrder).toHaveBeenCalledExactlyOnceWith({
      id: anOrderIdOn(DEMO_TODAY),
      customerId: DEMO_CUSTOMERS[0].id,
      lines: [{ productId: DEMO_PRODUCTS.find((one) => one.code === 'VT-001')!.id, quantity: 2 }],
      extra: {},
    });
    const number = DEMO_NEXT_ORDER_NUMBER;
    expect(await heading(orderTitle(number))).toBeTruthy();
    expect(
      screen.getAllByText(words.orders.state.draft).some((one) => one.closest('[data-status]')),
    ).toBe(true);

    // changed again: the save names the version it was read at, and is not offered while nothing changed
    const save = await screen.findByRole('button', { name: words.orders.saveDraft });
    expect(save.hasAttribute('disabled')).toBe(true);
    await chooseProduct('VT-002', 1);
    expect(save.hasAttribute('disabled')).toBe(false);
    await userEvent.click(save);
    expect(await screen.findByText(words.orders.done.saved)).toBeTruthy();
    expect(drawn.api.saveOrder).toHaveBeenCalledOnce();
    expect(drawn.api.saveOrder.mock.calls[0]?.[1].version).toEqual(expect.any(String));

    // confirmed: the page reads, and offers no change
    await userEvent.click(await screen.findByRole('button', { name: words.orders.confirmAlone }));
    await userEvent.click(await screen.findByRole('button', { name: words.orders.confirm }));
    await choose(
      userEvent,
      await screen.findByRole('combobox', { name: words.orders.driver }),
      named('Võ Thanh Tùng'),
    );
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: words.orders.confirmSubmit }),
    );
    await waitFor(() =>
      expect(
        screen
          .getAllByText(words.orders.state.confirmed)
          .some((one) => one.closest('[data-status]')),
      ).toBe(true),
    );
    expect(screen.queryByRole('button', { name: words.orders.saveDraft })).toBeNull();
    expect(screen.queryByRole('button', { name: words.orders.addLine })).toBeNull();
    expect(screen.queryByLabelText(words.orders.quantity)).toBeNull();
  });

  it('refuses a save over a customer or lines that are not there yet, and keeps New order for those who may make one', async () => {
    openApp('/orders/new', {
      override: (spied) =>
        spied.me.mockResolvedValue({
          user: { name: 'Xem', root: false, permissions: { 'orders.canView': true } },
        }),
    });

    expect((await heading(words.forbidden.title)).textContent).toBe(words.forbidden.title);
  });

  it('picks from the customers’ and the products’ copies, each asked once, and reads neither list whole', async () => {
    const drawn = openApp('/orders/new', { as: LAN });
    await heading(words.orders.newTitle);
    await customerBox();

    expect(drawn.api.customersCopy).toHaveBeenCalledExactlyOnceWith('');
    expect(drawn.api.productsCopy).toHaveBeenCalledExactlyOnceWith('');
  });

  it('says the lists could not be loaded, and that nothing is chosen yet', async () => {
    openApp('/orders/new', {
      as: LAN,
      override: (spied) => spied.productsCopy.mockRejectedValueOnce(new ApiError(503)),
    });

    expect((await screen.findByRole('alert')).textContent).toContain(words.common.loadFailed);
    await userEvent.click(screen.getByRole('button', { name: words.common.retry }));
    const customer = await customerBox();
    await waitFor(async () =>
      expect((await optionsOf(userEvent, customer)).join()).toContain('KH-001'),
    );
  });

  it('a quantity cleared before the line is added counts as one, and a line whose product the list no longer holds is drawn marked deleted', async () => {
    openApp('/orders/new', { as: LAN });
    await heading(words.orders.newTitle);
    await customerBox();
    await choose(userEvent, field(words.orders.product), productName(DEMO_PRODUCTS[1]));
    await userEvent.clear(field(words.orders.quantity));
    await userEvent.click(screen.getByRole('button', { name: words.orders.addLine }));
    expect(rows()[1]?.[3]).toBe('1');
    document.body.innerHTML = '';

    openApp(at(draftToday), {
      as: LAN,
      override: (spied, original) =>
        spied.productsCopy.mockImplementation(async (version) => {
          const read = await original.productsCopy(version);
          return read.changed
            ? {
                ...read,
                data: {
                  records: read.data.records.filter(
                    ({ record }) => record.id !== draftToday.lines[0].productId,
                  ),
                },
              }
            : read;
        }),
    });
    await heading(orderTitle(draftToday.number));
    await formReady();
    expect(
      await screen.findByText(
        words.orders.productGone.replace('{{code}}', draftToday.lines[0].code),
      ),
    ).toBeTruthy();
    expect(screen.queryByText(words.orders.noLines)).toBeNull();
  });

  it('says there are no lines before one is added', async () => {
    openApp('/orders/new', { as: LAN });

    expect(await screen.findByText(words.orders.noLines)).toBeTruthy();
  });

  it('a save that fails says so and keeps what was typed', async () => {
    openApp('/orders/new', {
      as: LAN,
      override: (spied) => spied.createOrder.mockRejectedValue(new ApiError(503)),
    });
    await heading(words.orders.newTitle);
    await customerBox();
    await choose(userEvent, field(words.orders.customer), customerName(DEMO_CUSTOMERS[1]));
    await chooseProduct('VT-003', 4);

    await userEvent.click(screen.getByRole('button', { name: words.orders.saveDraft }));

    expect((await screen.findByRole('alert')).textContent).toContain(words.orders.saveFailed);
    expect((field(words.orders.customer) as HTMLInputElement).value).toBe(DEMO_CUSTOMERS[1].name);
    expect(rows()[1]?.[3]).toBe('4');
  });

  it('keeps a quantity within the most a line takes, and a line added again grows to it and no further', async () => {
    openApp('/orders/new', { as: LAN });
    await heading(words.orders.newTitle);
    await customerBox();

    await chooseProduct('VT-001', 99_999);
    await chooseProduct('VT-001', 5);

    expect(rows()[1]?.[3]).toBe('100,000');
  });
});

/** The draft's day as the fake answers it the first time, and as `then` makes it at every later one. */
const readAgain = (
  spied: Spied,
  original: Api,
  then: (read: () => ReturnType<Api['ordersCopy']>) => ReturnType<Api['ordersCopy']>,
) => {
  let reads = 0;
  spied.ordersCopy.mockImplementation((day) => {
    const read = () => original.ordersCopy(day, '');
    return day === draftToday.day && reads++ > 0 ? then(read) : read();
  });
};

describe('an order opened a second time', () => {
  /** The order as a colleague changed it: one line, of another product. */
  const newer = (read: OrderDoc): OrderDoc => ({
    v: demoId(7009),
    record: {
      ...read.record,
      lines: [{ ...read.record.lines[0], productId: DEMO_PRODUCTS[2].id }],
    },
  });
  /** The day with the draft as the colleague changed it, once `gate` opens. */
  const theirsAfter =
    (gate: Promise<void>) => async (read: () => ReturnType<Api['ordersCopy']>) => {
      const day = await read();
      await gate;
      if (!day.changed) return day;
      const records = day.data.records.map((doc) =>
        doc.record.id === draftToday.id ? newer(doc) : doc,
      );
      return { ...day, version: demoId(7010), data: { ...day.data, records } };
    };
  const draftReads = (spied: Spied) =>
    orderDaysRead(spied).filter((day) => day === draftToday.day).length;
  const visitAgain = async () => {
    await userEvent.click(screen.getAllByRole('link', { name: words.nav.orders })[0]);
    await openRecordPage(
      draftToday.number,
      words.parts.openPage,
      userEvent,
      words.orders.orderTitle.replace('{{number}}', draftToday.number),
    );
  };
  const addProduct = async (id: string) => {
    await choose(
      userEvent,
      field(words.orders.product),
      productName(DEMO_PRODUCTS.find((one) => one.id === id)!),
    );
    await userEvent.click(screen.getByRole('button', { name: words.orders.addLine }));
  };

  it('draws the server’s order when the remembered one is older, and saves over that order’s version', async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const drawn = openApp(at(draftToday), {
      as: LAN,
      override: (spied, original) => readAgain(spied, original, theirsAfter(gate)),
    });
    await heading(orderTitle(draftToday.number));
    await formReady();
    expect(rows()[1]?.[0]).toContain(draftToday.lines[0].name);

    // the remembered order is drawn first, then the server's newer one
    await visitAgain();
    await formReady();
    expect(rows()[1]?.[0]).toContain(draftToday.lines[0].name);
    release();
    await waitFor(() => expect(rows()[1]?.[0]).toContain(DEMO_PRODUCTS[2].name));

    await addProduct(DEMO_PRODUCTS[3].id);
    await userEvent.click(screen.getByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() => expect(drawn.api.saveOrder).toHaveBeenCalledOnce());
    expect(drawn.api.saveOrder.mock.calls[0]?.[1].version).toBe(demoId(7009));
    expect(drawn.api.saveOrder.mock.calls[0]?.[1].lines).toHaveLength(2);
  });

  it('keeps what was typed when a newer order lands under the open form, says what changed, and saves over the version shown', async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const drawn = openApp(at(draftToday), {
      as: LAN,
      override: (spied, original) => readAgain(spied, original, theirsAfter(gate)),
    });
    await heading(orderTitle(draftToday.number));
    await formReady();
    await visitAgain();
    await formReady();
    await addProduct(DEMO_PRODUCTS[3].id);
    release();
    await waitFor(() => expect(draftReads(drawn.api)).toBe(2));
    await turns(5);

    // theirs where nothing was typed, and the line typed in stays; the line they took off goes
    const goods = () =>
      rows()
        .slice(1, -1)
        .map((row) => row[0])
        .join(' ');
    await waitFor(() => expect(goods()).toContain(DEMO_PRODUCTS[2].name));
    expect(goods()).toContain(DEMO_PRODUCTS[3].name);
    expect(goods()).not.toContain(draftToday.lines[0].name);
    expect(rows()).toHaveLength(4);
    expect(screen.getByText(words.orders.moved)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() => expect(drawn.api.saveOrder).toHaveBeenCalledOnce());
    expect(drawn.api.saveOrder.mock.calls[0]?.[1].version).toBe(demoId(7009));
    expect(
      drawn.api.saveOrder.mock.calls[0]?.[1].lines.map((line) => line.productId).sort(),
    ).toEqual([DEMO_PRODUCTS[2].id, DEMO_PRODUCTS[3].id].sort());
  });

  it('draws the saved order on a visit after a save', async () => {
    const drawn = openApp(at(draftToday), {
      as: LAN,
      override: (spied, original) => readAgain(spied, original, () => new Promise(() => {})),
    });
    await heading(orderTitle(draftToday.number));
    await formReady();
    const before = rows().length;
    await addProduct(DEMO_PRODUCTS[2].id);
    await userEvent.click(screen.getByRole('button', { name: words.orders.saveDraft }));
    expect(await screen.findByText(words.orders.done.saved)).toBeTruthy();
    expect(drawn.api.saveOrder).toHaveBeenCalledOnce();

    await visitAgain();
    await formReady();
    expect(rows()).toHaveLength(before + 1);
  });
});

/** The words of the acts a company that sets nothing sees on the status row: the legacy statuses' own buttons. */
const DEFAULT_ACTS = {
  draft: 'Place order',
  next: 'Confirm',
  reopen: 'Back to draft',
  cancel: 'Cancel',
};
const block = (name: string) => screen.getByRole('heading', { level: 3, name });
/** Blocks read top to bottom: each follows the one before it in the page. */
const inOrder = (...blocks: HTMLElement[]) =>
  blocks.every(
    (one, at) =>
      at === 0 ||
      Boolean(blocks[at - 1].compareDocumentPosition(one) & Node.DOCUMENT_POSITION_FOLLOWING),
  );

describe('the order’s page on the cards', () => {
  it('A draft reads in one order at every width: the status row of its act under the head, then the day, customer and lines, then the save; the cancel ends the head’s row of acts', async () => {
    openApp(at(draftToday), { as: LAN });
    await formReady();

    expect(
      inOrder(
        screen.getByRole('button', { name: DEFAULT_ACTS.draft }),
        screen.getByRole('button', { name: DEFAULT_ACTS.cancel }),
        block(words.orders.details),
        block(words.orders.lines),
        screen.getByRole('button', { name: words.orders.saveDraft }),
      ),
    ).toBe(true);
  });

  it('A new order offers no step, and reads in one order', async () => {
    openApp('/orders/new', { as: LAN });
    await formReady();

    expect(inOrder(block(words.orders.details), block(words.orders.lines))).toBe(true);
  });

  it.each([
    ['a confirmed order sent', sentToday, [DEFAULT_ACTS.next]],
    [
      'a confirmed order whose request is gone',
      unsent,
      [DEFAULT_ACTS.next, words.orders.sendAgain],
    ],
    ['a cancelled order', cancelledOrder, []],
  ])(
    '%s reads in one order: its acts under the head with the cancel at their end, then the facts’ card with the delivery, then the tabs',
    async (_, order, steps) => {
      openApp(at(order), { as: LAN });
      await heading(orderTitle(order.number));

      // the steps' buttons come first, in the row's order, the tabs after them
      const acts = steps.map((step) => screen.getByRole('button', { name: step }));
      const tabs = [words.orders.lines, words.history.title].map((name) =>
        screen.getByRole('tab', { name }),
      );
      // the cancel ends the row of acts (a cancelled order has none); "Back to draft" is in the "⋯" menu, not a button
      const cancel = screen.queryByRole('button', { name: DEFAULT_ACTS.cancel });
      expect(cancel === null).toBe(order === cancelledOrder);
      expect(screen.queryByRole('button', { name: DEFAULT_ACTS.reopen })).toBeNull();
      // a cancelled order that never had a note has no delivery block
      const sent = screen.queryByText(words.orders.sentTitle);
      expect(sent === null).toBe(order === cancelledOrder);
      expect(inOrder(...acts, ...(cancel ? [cancel] : []), ...(sent ? [sent] : []), ...tabs)).toBe(
        true,
      );
    },
  );

  it('A draft read by someone who may only see has its details in the card over the tabs, and no delivery block', async () => {
    openApp(at(draftToday), {
      override: (spied) =>
        spied.me.mockResolvedValue({
          user: { name: 'Xem', root: false, permissions: { 'orders.canView': true } },
        }),
    });
    await heading(orderTitle(draftToday.number));

    expect(
      inOrder(
        screen.getByText(words.orders.day),
        screen.getByRole('tab', { name: words.orders.lines }),
      ),
    ).toBe(true);
    expect(screen.queryByText(words.orders.sentTitle)).toBeNull();
  });
});

function cleanupPage() {
  // the next page is drawn on a fresh app
  document.body.innerHTML = '';
}

describe('an order read', () => {
  it('A draft is shown in a form to change, with its confirm and its cancel; a confirmed order with its request, number, driver and day', async () => {
    openApp(at(draftToday), { as: LAN });
    expect(await heading(orderTitle(draftToday.number))).toBeTruthy();
    await formReady();
    expect((field(words.orders.customer) as HTMLInputElement).value).toBe(draftToday.customer.name);
    expect(rows()[1]?.[0]).toContain(draftToday.lines[0].name);
    expect(await screen.findByRole('button', { name: DEFAULT_ACTS.draft })).toBeTruthy();
    expect(screen.getByRole('button', { name: DEFAULT_ACTS.cancel })).toBeTruthy();
    cleanupPage();

    openApp(at(sentToday), { as: LAN });
    expect(await heading(orderTitle(sentToday.number))).toBeTruthy();
    expect(
      // the legacy statuses call a confirmed order "New"
      screen.getAllByText('New').some((one) => one.closest('[data-status]')),
    ).toBe(true);
    // the card names them, once
    expect(screen.getAllByText(sentToday.customer.name)).toHaveLength(1);
    // the head's customer line holds the phone with the address
    expect(document.body.textContent).toContain(
      phoneShown(sentToday.customer.extra['phone'] as string),
    );
    const link = screen.getByRole('link', { name: new RegExp(sentToday.request!.number) });
    expect(link.getAttribute('href')).toBe(`/deliveries/${sentToday.request!.id}`);
    expect(cellOf(words.orders.driver)).toContain(sentToday.request!.driver.name);
    // it has a live request, so no second one is offered
    expect(screen.queryByRole('button', { name: words.orders.sendAgain })).toBeNull();
  });

  it('from 768 the way back to the orders stands above the title, and a step is a button of the status row that opens its ask', async () => {
    openApp(at(unsent), { as: LAN });
    const title = await heading(orderTitle(unsent.number));

    // the way back, not the menu's link of the same word
    const back = within(screen.getByRole('main')).getByRole('link', { name: words.orders.back });
    expect(back.getAttribute('href')).toBe('/orders');
    expect(back.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.click(await screen.findByRole('button', { name: words.orders.sendAgain }));
    const ask = await screen.findByRole('dialog');
    expect(within(ask).getByRole('button', { name: words.orders.sendAgainSubmit })).toBeTruthy();
  });

  it('shows a cancelled order and a draft to someone who may only see as read, without a step to take', async () => {
    openApp(at(cancelledOrder), { as: LAN });
    expect(await heading(orderTitle(cancelledOrder.number))).toBeTruthy();
    expect(screen.getByText(words.orders.state.cancelled)).toBeTruthy();
    expect(screen.queryByText(words.orders.noRequest)).toBeNull();
    expect(screen.queryByRole('button', { name: starting(words.orders.cancelOrder) })).toBeNull();
    cleanupPage();

    openApp(at(draftToday), {
      language: 'vi',
      override: (spied) =>
        spied.me.mockResolvedValue({
          user: { name: 'Xem', root: false, permissions: { 'orders.canView': true } },
        }),
    });
    expect(
      await heading(wordsVi.orders.orderTitle.replace('{{number}}', draftToday.number)),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: wordsVi.orders.saveDraft })).toBeNull();
    expect(screen.queryByRole('heading', { level: 3, name: wordsVi.orders.confirm })).toBeNull();
  });

  it('says that an address names no order, with the way back', async () => {
    openApp(`/orders/${newFiledId('orders', DEMO_TODAY, demoId(999))}`, { as: LAN });

    expect(await screen.findByText(words.orders.orderNotThere)).toBeTruthy();
    expect(
      within(screen.getByRole('main')).getByRole('link', { name: words.orders.back }),
    ).toBeTruthy();
  });

  it('says the same of an id that is no order’s (a delivery’s, or any text), asking for nothing, and takes an old address with the day in it to the person’s first page', async () => {
    openApp(`/orders/${DEMO_DELIVERIES[0].id}`, { as: LAN });

    expect(await screen.findByText(words.orders.orderNotThere)).toBeTruthy();
    cleanupPage();

    // the two-part address of before names no route: the app lands where a person lands after signing in
    openApp(`/orders/${DEMO_TODAY}/${sentToday.id}`, { as: LAN });
    expect(await heading(words.nav.home)).toBeTruthy();
    expect(screen.queryByText(words.orders.orderNotThere)).toBeNull();
  });
});

describe('confirming an order', () => {
  /** A company that sets no flow of confirm-first presses "Deliver this order" to open the dialog of the driver and the day. */
  const openGive = async () =>
    userEvent.click(await screen.findByRole('button', { name: words.orders.confirm }));
  const driverField = () => screen.findByRole('combobox', { name: words.orders.driver });
  // the window's own press: the page's press under it has the same name
  const confirmButton = () =>
    within(screen.getByRole('dialog')).getByRole('button', { name: words.orders.confirmSubmit });

  it('Confirm asks for the driver, among the people allowed to deliver who have not left, and the day, today unless another is picked, never before the order’s; the order is confirmed and its request made, and the order shows the request’s number, driver and day', async () => {
    const drawn = openApp(at(draftToday), { as: LAN, confirmed: true });
    await heading(orderTitle(draftToday.number));
    await openGive();

    // the drivers: those allowed to deliver, not the office, the warehouse or the one who left
    expect(await optionsOf(userEvent, await driverField())).toEqual([
      'Võ Thanh Tùng EMP-0005',
      'Đặng Hoài Nam EMP-0006',
    ]);
    // today is chosen, and nothing is sent before a driver is
    const dayField = await screen.findByLabelText<HTMLInputElement>(words.orders.sendDay);
    expect(dayField.value).toBe(boxDay(DEMO_TODAY));
    expect(confirmButton().hasAttribute('disabled')).toBe(true);

    await choose(userEvent, await driverField(), named('Đặng Hoài Nam'));
    expect(confirmButton().hasAttribute('disabled')).toBe(false);
    // a day before the order's is not kept: the box goes back to the day it had
    typeDay(dayField, addDays(draftToday.day, -1));
    expect(dayField.value).toBe(boxDay(DEMO_TODAY));
    typeDay(dayField, addDays(DEMO_TODAY, 1));
    await userEvent.click(confirmButton());

    const driver = DEMO_DELIVERIES.find((one) => one.driver.code === 'EMP-0006')!.driver;
    expect(drawn.api.sendOrder).toHaveBeenCalledExactlyOnceWith(draftToday.id, {
      // the delivery's id, made by the page at the press on its own date
      id: expect.stringMatching(`^D${DEMO_TODAY.replaceAll('-', '')}`) as string,
      version: expect.any(String) as string,
      driverId: driver.id,
      day: addDays(DEMO_TODAY, 1),
    });
    const number = DEMO_NEXT_REQUEST_NUMBER;
    expect((await screen.findByRole('status')).textContent).toBe(
      words.orders.done.given.replace('{{number}}', number),
    );
    expect(
      screen.getAllByText(words.orders.state.confirmed).some((one) => one.closest('[data-status]')),
    ).toBe(true);
    // the success line names the note as a link too, the request row is the other one
    expect(screen.getAllByRole('link', { name: new RegExp(number) })).toHaveLength(2);
    // the card names the driver (a link to the person) and the day it is for
    expect(cellOf(words.orders.driver)).toContain(driver.name);
    expect(cellOf(words.orders.deliverOn)).toContain(day(addDays(DEMO_TODAY, 1)));
  });

  it('keeps the order’s own day as the least when it is later than today, and a day that is cleared sends nothing', async () => {
    openApp(at(draftOlder), { as: LAN, confirmed: true });
    await heading(orderTitle(draftOlder.number));
    await openGive();
    const dayField = await screen.findByLabelText<HTMLInputElement>(words.orders.sendDay);
    expect(dayField.value).toBe(boxDay(DEMO_TODAY));
    typeDay(dayField, addDays(draftOlder.day, -1));
    expect(dayField.value).toBe(boxDay(DEMO_TODAY));
    await choose(userEvent, await driverField(), named('Võ Thanh Tùng'));

    typeDay(dayField, '');

    expect(confirmButton().hasAttribute('disabled')).toBe(true);
  });

  it('takes no day after 60 days from the day it is made, nor before 29 days back: a day typed outside is refused in words, and the box keeps the day it had', async () => {
    const drawn = openApp(at(draftToday), { as: LAN, confirmed: true });
    await heading(orderTitle(draftToday.number));
    await openGive();
    await choose(userEvent, await driverField(), named('Đặng Hoài Nam'));
    const dayField = await screen.findByLabelText<HTMLInputElement>(words.orders.sendDay);

    // 60 days on is the last day: one more is refused with words, and nothing is sent
    typeDay(dayField, addDays(DEMO_TODAY, 61));
    expect(
      await screen.findByText(
        words.fields.afterDay
          .replaceAll('{{typed}}', boxDay(addDays(DEMO_TODAY, 61)))
          .replaceAll('{{day}}', boxDay(addDays(DEMO_TODAY, 60))),
      ),
    ).toBeTruthy();
    expect(dayField.value).toBe(boxDay(DEMO_TODAY));
    typeDay(dayField, addDays(DEMO_TODAY, 60));
    expect(dayField.value).toBe(boxDay(addDays(DEMO_TODAY, 60)));
    expect(confirmButton().hasAttribute('disabled')).toBe(false);
    expect(drawn.api.sendOrder).not.toHaveBeenCalled();
    cleanupPage();

    // an order made long ago: a delivery is never for a day more than 29 days before the one it is made on
    const later = addDays(DEMO_TODAY, 40);
    openApp(at(draftToday), { as: LAN, confirmed: true, today: later });
    await heading(orderTitle(draftToday.number));
    await openGive();
    const box = await screen.findByLabelText<HTMLInputElement>(words.orders.sendDay);
    typeDay(box, addDays(later, -30));
    expect(
      await screen.findByText(
        words.fields.beforeDay
          .replaceAll('{{typed}}', boxDay(addDays(later, -30)))
          .replaceAll('{{day}}', boxDay(addDays(later, -29))),
      ),
    ).toBeTruthy();
  });

  it('offers the order’s own day when it is later than today, and sends nothing when the form is submitted before a driver is chosen', async () => {
    const later = addDays(DEMO_TODAY, 2);
    // an order of a later day: its id says that day, which is where it is filed
    const ordered = {
      ...draftToday,
      id: newFiledId('orders', later, draftToday.id.slice(9)),
      day: later,
      state: 'confirmed' as const,
      confirmedOn: later,
      request: null,
    };
    const drawn = openApp(at(ordered), {
      as: LAN,
      plain: true,
      override: (spied) => holdOrders(spied, [ordered]),
    });
    await heading(orderTitle(draftToday.number));
    await openGive();

    const dayField = await screen.findByLabelText<HTMLInputElement>(words.orders.sendDay);
    expect(dayField.value).toBe(boxDay(later));
    fireEvent.submit(dayField.closest('form')!);

    expect(drawn.api.sendOrder).not.toHaveBeenCalled();
  });

  it('With no one allowed to deliver, Confirm says to ask the admin', async () => {
    const drawn = openApp(at(draftToday), { as: LAN, confirmed: true, noDrivers: true });
    await heading(orderTitle(draftToday.number));
    await openGive();

    expect(await screen.findByText(words.orders.noDrivers)).toBeTruthy();
    expect(
      within(screen.getByRole('dialog')).queryByRole('button', {
        name: words.orders.confirmSubmit,
      }),
    ).toBeNull();
    // whoever may see the staff is taken to them
    expect(
      (await screen.findByRole('link', { name: words.orders.openStaff })).getAttribute('href'),
    ).toBe('/staff');
    expect(drawn.api.sendOrder).not.toHaveBeenCalled();
  });

  it('The one signed in can be chosen to deliver, and a part of the name finds the person', async () => {
    openApp(at(draftToday), {
      as: LAN,
      confirmed: true,
      override: (spied, original) =>
        spied.staffCopy.mockImplementation(async (version) => {
          const copy = await original.staffCopy(version);
          const lan = copy.changed && copy.data.people.find((one) => one.employee.code === LAN);
          if (lan) {
            lan.employee.name = 'Lan';
            lan.employee.permissions = { 'deliveries.canDeliver': true };
          }
          return copy;
        }),
    });
    await heading(orderTitle(draftToday.number));
    await openGive();
    const user = userEvent.setup({ delay: null });
    const field = await driverField();
    await user.click(field);
    await user.type(field, 'hoai');
    const list = await screen.findByRole('listbox');
    expect(
      within(list)
        .getAllByRole('option')
        .map((one) => one.textContent),
    ).toEqual(['Đặng Hoài Nam EMP-0006']);
    await user.clear(field);
    await choose(user, field, named('Lan'));
    expect((field as HTMLInputElement).value).toBe('Lan');
    expect(confirmButton().hasAttribute('disabled')).toBe(false);
  });

  it('A save refused because the draft’s customer was deleted says to choose another, and one that names no code says a product of the order is gone', async () => {
    const refused = [
      new ApiError(400, false, null, GONE_CUSTOMER),
      new ApiError(400, false, null, goneProduct(DEMO_PRODUCTS[0].id)),
    ];
    openApp(at(draftToday), {
      as: LAN,
      override: (spied) => {
        spied.saveOrder.mockRejectedValueOnce(refused[0]).mockRejectedValueOnce(refused[1]);
      },
    });
    await heading(orderTitle(draftToday.number));
    await userEvent.click(
      await screen.findByRole('button', {
        name: words.orders.removeLine.replace('{{name}}', draftToday.lines[0].name),
      }),
    );
    await choose(userEvent, field(words.orders.product), productName(DEMO_PRODUCTS[2]));
    await userEvent.click(screen.getByRole('button', { name: words.orders.addLine }));

    await userEvent.click(screen.getByRole('button', { name: words.orders.saveDraft }));
    expect((await screen.findByRole('alert')).textContent).toContain(words.orders.customerGone);

    await userEvent.click(screen.getByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain(words.orders.lineGone),
    );
  });

  it('A give that fails says so and keeps what was typed', async () => {
    openApp(at(draftToday), { as: LAN, confirmed: true, cue: 'sendOrder:503' });
    await heading(orderTitle(draftToday.number));
    await openGive();
    await choose(userEvent, await driverField(), named('Võ Thanh Tùng'));

    await userEvent.click(confirmButton());

    expect((await screen.findByRole('alert')).textContent).toContain(words.orders.stepFailed);
    expect(((await driverField()) as HTMLInputElement).value).toBe('Võ Thanh Tùng');
    expect(
      screen.getAllByText(words.orders.state.confirmed).some((one) => one.closest('[data-status]')),
    ).toBe(true);
  });

  it('A give the server refuses says the send is not allowed', async () => {
    openApp(at(draftToday), { as: LAN, confirmed: true, cue: 'sendOrder:403' });
    await heading(orderTitle(draftToday.number));
    await openGive();
    await choose(userEvent, await driverField(), named('Võ Thanh Tùng'));

    await userEvent.click(confirmButton());

    expect((await screen.findByRole('alert')).textContent).toContain(words.orders.sendForbidden);
    expect(
      screen.getAllByText(words.orders.state.confirmed).some((one) => one.closest('[data-status]')),
    ).toBe(true);
  });

  it('A save over someone else’s newer order is refused, what was typed kept, what changed said, and one more press saves', async () => {
    const drawn = openApp(at(draftToday), {
      as: LAN,
      override: (spied, original) => {
        // somebody else saves every quantity one higher between the form's read and its save
        spied.saveOrder.mockImplementationOnce(async (id, request) => {
          await original.saveOrder(id, {
            ...request,
            lines: draftToday.lines.map(({ productId, quantity }) => ({
              productId,
              quantity: quantity + 1,
            })),
          });
          return original.saveOrder(id, request);
        });
      },
    });
    await heading(orderTitle(draftToday.number));
    await userEvent.click(
      await screen.findByRole('button', {
        name: words.orders.removeLine.replace('{{name}}', draftToday.lines[0].name),
      }),
    );
    await choose(userEvent, field(words.orders.product), productName(DEMO_PRODUCTS[2]));
    await userEvent.click(screen.getByRole('button', { name: words.orders.addLine }));

    await userEvent.click(screen.getByRole('button', { name: words.orders.saveDraft }));

    expect(await screen.findByText(words.orders.moved)).toBeTruthy();
    // what was typed is still in the form
    expect(rows()[1]?.[0]).toContain(DEMO_PRODUCTS[2].name);
    expect(screen.queryByText(words.orders.done.saved)).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: words.orders.saveDraft }));

    expect(await screen.findByText(words.orders.done.saved)).toBeTruthy();
    expect(drawn.api.saveOrder).toHaveBeenCalledTimes(2);
    expect(drawn.api.saveOrder.mock.calls[1]?.[1].lines.map((line) => line.productId)).toContain(
      DEMO_PRODUCTS[2].id,
    );
  });

  it('A give over someone else’s newer one is refused too, and theirs is offered', async () => {
    openApp(at(draftToday), { as: LAN, confirmed: true, cue: 'sendOrder:409' });
    await heading(orderTitle(draftToday.number));
    await openGive();
    await choose(userEvent, await driverField(), named('Võ Thanh Tùng'));

    await userEvent.click(confirmButton());

    expect((await screen.findByRole('alert')).textContent).toContain(words.orders.conflict);
    await userEvent.click(screen.getByRole('button', { name: words.orders.showTheirs }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(
      screen.getAllByText(words.orders.state.confirmed).some((one) => one.closest('[data-status]')),
    ).toBe(true);
  });

  it('draws the order the refusal carried at once, and checks its day and its request’s', async () => {
    const theirs = { v: demoId(7011), record: { ...sentToday, id: draftToday.id } };
    const drawn = openApp(at(draftToday), {
      as: LAN,
      confirmed: true,
      override: (spied, original) => {
        spied.sendOrder.mockResolvedValue({ kind: 'conflict', current: theirs });
        readAgain(spied, original, () => new Promise(() => {}));
      },
    });
    await heading(orderTitle(draftToday.number));
    await openGive();
    await choose(userEvent, await driverField(), named('Võ Thanh Tùng'));
    await userEvent.click(confirmButton());
    const reads = orderDaysRead(drawn.api).length;

    await userEvent.click(await screen.findByRole('button', { name: words.orders.showTheirs }));

    expect(await heading(orderTitle(sentToday.number))).toBeTruthy();
    expect(orderDaysRead(drawn.api)).toHaveLength(reads + 1);
    await waitFor(() => expect(daysRead(drawn.api)).toContain(madeOn(sentToday.request!.id)));
  });

  it('A save that fails keeps what was typed', async () => {
    openApp(at(draftToday), { as: LAN, cue: 'saveOrder:503' });
    await heading(orderTitle(draftToday.number));
    await userEvent.click(
      await screen.findByRole('button', {
        name: words.orders.removeLine.replace('{{name}}', draftToday.lines[0].name),
      }),
    );
    await choose(userEvent, field(words.orders.product), productName(DEMO_PRODUCTS[2]));
    await userEvent.click(screen.getByRole('button', { name: words.orders.addLine }));

    await userEvent.click(screen.getByRole('button', { name: words.orders.saveDraft }));

    expect((await screen.findByRole('alert')).textContent).toContain(words.orders.saveFailed);
    expect(rows()[1]?.[0]).toContain(DEMO_PRODUCTS[2].name);
  });
});

/** The open sheet of a cancel, which says the order it asks about. */
const yes = (number: string) => {
  const sheet = screen.getByRole('dialog');
  expect(sheet.textContent).toContain(number);
  return within(sheet);
};

describe('cancelling and sending again', () => {
  it('The office cancels a draft, or a confirmed order whose request still waits, after a check; its request is cancelled with it, and the order stays in the list as cancelled, under its number', async () => {
    const drawn = openApp(at(sentToday), { as: LAN, plain: true });
    await heading(orderTitle(sentToday.number));

    // a check first: nothing is cancelled by the first press
    await userEvent.click(screen.getByRole('button', { name: words.orders.cancelOrder }));
    expect(drawn.api.cancelOrder).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: words.orders.keep }));
    await userEvent.click(screen.getByRole('button', { name: words.orders.cancelOrder }));
    await userEvent.click(
      await screen.findByRole('radio', { name: words.orders.reasonChangedMind }),
    );
    await userEvent.click(
      yes(sentToday.number).getByRole('button', {
        name: words.orders.cancelOrder,
      }),
    );

    expect(drawn.api.cancelOrder).toHaveBeenCalledExactlyOnceWith(sentToday.id, {
      version: expect.any(String) as string,
      reason: words.orders.reasonChangedMind,
    });
    // said by the badge and the box under the head, no line of its own
    expect(
      await screen.findByText(
        words.orders.cancelledWhy.replace('{{reason}}', words.orders.reasonChangedMind),
      ),
    ).toBeTruthy();
    expect(screen.getByText(words.orders.state.cancelled)).toBeTruthy();
    // its request was cancelled with it
    const { day, id } = sentToday.request!;
    expect((await deliveryAt(drawn.api, day, id)).record.state).toBe('cancelled');
    // and the order is still in the list under its number
    drawn.unmount();
    openApp('/orders', { as: LAN, plain: true });
    expect(await screen.findByText(sentToday.number)).toBeTruthy();
  });

  it('A cancel asks why first: its main waits for a reason, "another reason" opens a box whose words are the reason, and the cancelled order reads it', async () => {
    const drawn = openApp(at(sentToday), { as: LAN, plain: true });
    await heading(orderTitle(sentToday.number));
    const confirm = words.orders.cancelOrder;

    await userEvent.click(screen.getByRole('button', { name: words.orders.cancelOrder }));
    const main = yes(sentToday.number).getByRole('button', { name: confirm });
    expect(main.hasAttribute('disabled')).toBe(true);
    await userEvent.click(screen.getByRole('radio', { name: words.orders.reasonOther }));
    expect(
      yes(sentToday.number).getByRole('button', { name: confirm }).hasAttribute('disabled'),
    ).toBe(true);
    await userEvent
      .setup({ delay: null })
      .type(screen.getByRole('textbox', { name: words.orders.reasonTyped }), '  Đổi kế hoạch ');
    await userEvent.click(yes(sentToday.number).getByRole('button', { name: confirm }));

    expect(drawn.api.cancelOrder).toHaveBeenCalledExactlyOnceWith(sentToday.id, {
      version: expect.any(String) as string,
      reason: 'Đổi kế hoạch',
    });
    expect(
      await screen.findByText(words.orders.cancelledWhy.replace('{{reason}}', 'Đổi kế hoạch')),
    ).toBeTruthy();
  });

  it('back on the list after a cancel that went through, the order is drawn cancelled from the copies held: no day is asked for again', async () => {
    const { api } = openApp('/orders', { as: LAN, plain: true });
    await userEvent.click(await screen.findByRole('link', { name: sentToday.number }));
    await userEvent.click(await screen.findByRole('button', { name: words.parts.openPage }));
    await userEvent.click(await screen.findByRole('button', { name: words.orders.cancelOrder }));
    const read = () => [...orderDaysRead(api), ...daysRead(api)];
    const before = read();
    expect(before.length).toBeGreaterThanOrEqual(ORDER_LIST_DAYS);
    await userEvent.click(
      await screen.findByRole('radio', { name: words.orders.reasonChangedMind }),
    );
    await userEvent.click(
      yes(sentToday.number).getByRole('button', {
        name: words.orders.cancelOrder,
      }),
    );
    await screen.findByText(
      words.orders.cancelledWhy.replace('{{reason}}', words.orders.reasonChangedMind),
    );

    const menu = screen.getAllByRole('navigation', { name: words.nav.menu })[0];
    await userEvent.click(within(menu).getByRole('link', { name: words.nav.orders }));

    await screen.findByRole('link', { name: sentToday.number });
    const row = rows().find((cells) => cells.includes(sentToday.number));
    expect(row).toContain(words.orders.state.cancelled);
    expect(read()).toEqual(before);
  });

  it('on a phone the cancel sits in the head’s status row: its press opens a sheet that asks once, Keep closes it, the main cancels and the page says so', async () => {
    atWidth('phone');
    const drawn = openApp(at(sentToday), { as: LAN, plain: true });
    await heading(orderTitle(sentToday.number));

    await userEvent.click(await screen.findByRole('button', { name: words.orders.cancelOrder }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText(words.orders.cancelOrderSentText)).toBeTruthy();
    expect(drawn.api.cancelOrder).not.toHaveBeenCalled();
    await userEvent.click(within(sheet).getByRole('button', { name: words.orders.keep }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(drawn.api.cancelOrder).not.toHaveBeenCalled();

    await userEvent.click(await screen.findByRole('button', { name: words.orders.cancelOrder }));
    await userEvent.click(
      await screen.findByRole('radio', { name: words.orders.reasonChangedMind }),
    );
    await userEvent.click(
      yes(sentToday.number).getByRole('button', {
        name: words.orders.cancelOrder,
      }),
    );

    expect(drawn.api.cancelOrder).toHaveBeenCalledExactlyOnceWith(sentToday.id, {
      version: expect.any(String) as string,
      reason: words.orders.reasonChangedMind,
    });
    // said by the badge and the box under the head, no line of its own
    expect(
      await screen.findByText(
        words.orders.cancelledWhy.replace('{{reason}}', words.orders.reasonChangedMind),
      ),
    ).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('A cancel the server refuses says the cancel is not allowed', async () => {
    openApp(at(draftToday), { as: LAN, plain: true, cue: 'cancelOrder:403' });
    await heading(orderTitle(draftToday.number));
    await formReady();
    await userEvent.click(await screen.findByRole('button', { name: words.orders.cancelOrder }));

    await userEvent.click(
      await screen.findByRole('radio', { name: words.orders.reasonChangedMind }),
    );
    await userEvent.click(
      yes(draftToday.number).getByRole('button', {
        name: words.orders.cancelOrder,
      }),
    );

    const text = (await screen.findByRole('alert')).textContent;
    expect(text).toContain(words.orders.cancelOrderForbidden);
    expect(text).not.toContain(words.orders.sendForbidden);
  });

  it('cancels a draft the same way, and says when the cancel did not go through', async () => {
    openApp(at(draftToday), { as: LAN, plain: true, cue: 'cancelOrder:503' });
    await heading(orderTitle(draftToday.number));
    await formReady();
    await userEvent.click(screen.getByRole('button', { name: words.orders.cancelOrder }));

    await userEvent.click(
      await screen.findByRole('radio', { name: words.orders.reasonChangedMind }),
    );
    await userEvent.click(
      yes(draftToday.number).getByRole('button', {
        name: words.orders.cancelOrder,
      }),
    );

    expect((await screen.findByRole('alert')).textContent).toContain(words.orders.stepFailed);
    expect(
      screen.getAllByText(words.orders.state.draft).some((one) => one.closest('[data-status]')),
    ).toBe(true);
  });

  it('The office cancels a waiting request after a check; the order stays confirmed and offers to send it again, to a driver and a day, as a new request with a new number', async () => {
    const drawn = openApp(at(unsent), { as: LAN, plain: true });
    await heading(orderTitle(unsent.number));

    expect(
      screen.getAllByText(words.orders.state.confirmed).some((one) => one.closest('[data-status]')),
    ).toBe(true);
    expect(screen.getByText(words.orders.noRequest)).toBeTruthy();
    expect(screen.queryByText(words.orders.notSent)).toBeNull();
    await userEvent.click(await screen.findByRole('button', { name: words.orders.sendAgain }));
    await choose(
      userEvent,
      await screen.findByRole('combobox', { name: words.orders.driver }),
      named('Đặng Hoài Nam'),
    );
    // the window's own press: the page's press under it reads the same
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: words.orders.sendAgainSubmit,
      }),
    );

    const number = DEMO_NEXT_REQUEST_NUMBER;
    expect(drawn.api.sendOrder).toHaveBeenCalledOnce();
    // the data set's order holds no dropped note and no part: this is its first, so nothing says "again"
    expect((await screen.findByRole('status')).textContent).toBe(
      words.orders.done.given.replace('{{number}}', number),
    );
    // the success line names the note as a link too, the request row is the other one
    expect(screen.getAllByRole('link', { name: new RegExp(number) })).toHaveLength(2);
    // the old request keeps its own number
    expect(unsent.request).toBeNull();
    expect(
      DEMO_DELIVERIES.some((one) => one.order.id === unsent.id && one.state === 'cancelled'),
    ).toBe(true);
    expect(screen.queryByRole('button', { name: words.orders.sendAgain })).toBeNull();
  });
});

describe('a draft read at the prices it was saved at', () => {
  const draftYesterday = DEMO_ORDERS.find(
    (one) => one.day === addDays(DEMO_TODAY, -1) && one.state === 'draft',
  )!;
  const MOVED = words.orders.priceMoved.replace('{{price}}', '95,000');

  it('A saved draft’s lines are drawn at the prices they were saved at, never at the list’s prices today, and its total is theirs', async () => {
    openApp(at(draftYesterday), { as: LAN });
    await heading(orderTitle(draftYesterday.number));
    await formReady();

    // the cement was saved at 90,000 and the list now says 95,000
    expect(rows()[1]?.slice(0, 5)).toEqual([
      'VT-001 · Xi măng PCB40',
      'bao',
      `90,000${MOVED}`,
      '20',
      '1,800,000',
    ]);
    expect(rows().at(-1)).toEqual([
      '',
      '',
      '',
      words.orders.total,
      money(draftYesterday.total!),
      '',
    ]);
    expect(draftYesterday.total).toBe(1_800_000 + 5 * 410_000);
  });

  it('A line whose product’s price has moved since is marked with what a save would make it; a line whose price has not moved is not marked, and a draft with none moved has no mark', async () => {
    openApp(at(draftYesterday), { as: LAN });
    await formReady();

    expect(screen.getAllByText(MOVED)).toHaveLength(1);
    expect(rows()[1]?.[2]).toContain(MOVED);
    expect(rows()[2]?.[2]).toBe('410,000');
    // a moved price is a change a save makes, though nothing was typed
    expect(
      screen.getByRole('button', { name: words.orders.saveDraft }).hasAttribute('disabled'),
    ).toBe(false);
    cleanupPage();

    openApp(at(draftToday), { as: LAN });
    await formReady();
    expect(screen.queryByText(MOVED)).toBeNull();
    expect(
      screen.getByRole('button', { name: words.orders.saveDraft }).hasAttribute('disabled'),
    ).toBe(true);
  });

  it('A save keeps the extra keys the form never shows', async () => {
    const kept = { note: 'Gọi trước', nested: { a: [1, 2] } };
    const drawn = openApp(at(draftToday), {
      as: LAN,
      override: (spied, original) =>
        changeOrders(spied, original, ({ v, record }) => ({
          v,
          record: { ...record, extra: kept },
        })),
    });
    await heading(orderTitle(draftToday.number));
    await formReady();
    await choose(userEvent, field(words.orders.customer), customerName(DEMO_CUSTOMERS[1]));

    await userEvent.click(screen.getByRole('button', { name: words.orders.saveDraft }));

    expect(await screen.findByText(words.orders.done.saved)).toBeTruthy();
    expect(drawn.api.saveOrder.mock.calls[0]?.[1].extra).toEqual(kept);
  });

  it('A confirmed, a fulfilled and a cancelled order draw no form, no Save and no marker', async () => {
    const fulfilled = DEMO_ORDERS.find((one) => one.state === 'fulfilled')!;
    for (const order of [sentToday, fulfilled, cancelledOrder]) {
      openApp(at(order), { as: LAN });
      await heading(orderTitle(order.number));
      expect(
        screen.queryByRole('button', { name: words.orders.saveDraft }),
        order.state,
      ).toBeNull();
      expect(screen.queryByRole('button', { name: words.orders.addLine }), order.state).toBeNull();
      expect(screen.queryByText(MOVED), order.state).toBeNull();
      cleanupPage();
    }
  });
});
