import { addDays, customerIdOf, newFiledId, type Order, type TenantConfig } from '@credo/shared';
import { DEMO_CUSTOMERS, DEMO_ORDERS, DEMO_TODAY, demoId } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openApp, type Spied } from '../../tests/open';
import { holdOrders, orderDaysRead } from '../../tests/orders';
import { unhurried } from '../../tests/taps';
import { SLOW } from '../../tests/wait';
import { atWidth, hideByWidthNow } from '../../tests/width';
import { type Api, ApiError } from '../api';
import { DICTIONARIES } from '../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });

const base = DEMO_ORDERS.find(
  (one) => customerIdOf(one.customer) !== null && one.lines.length > 1 && one.state === 'fulfilled',
)!;
const customer = DEMO_CUSTOMERS.find((one) => one.id === customerIdOf(base.customer))!;

/** An order of the customer's, written `back` days ago. */
const past = (back: number, over: Partial<Order> = {}, n = back + 1): Order => {
  const day = addDays(DEMO_TODAY, -back);
  return {
    ...base,
    id: newFiledId('orders', day, demoId(7000 + n)),
    number: `DH-${day.slice(2).replaceAll('-', '')}-${String(n).padStart(3, '0')}`,
    day,
    orderedOn: undefined,
    state: 'fulfilled',
    request: null,
    ...over,
  };
};

const BOTH = { orderAgain: true, deliverTomorrow: true } satisfies Partial<TenantConfig>;

function open(
  orders: Order[],
  {
    ticks = BOTH,
    more,
  }: { ticks?: Partial<TenantConfig>; more?: (api: Spied, original: Api) => void } = {},
) {
  atWidth('phone');
  return openApp('/home', {
    as: 'EMP-0001',
    language: 'vi',
    override: (api, original) => {
      api.getConfig.mockImplementation(async () => {
        const read = await original.getConfig();
        return { ...read, config: { ...read.config, ...ticks } };
      });
      holdOrders(api, orders);
      more?.(api, original);
    },
  });
}

const copyPress = () => screen.findByRole('button', { name: words.orders.copy }, SLOW);
const sheet = async () => within(await screen.findByRole('dialog', {}, SLOW));
const choose = async () => {
  await user.click(await copyPress());
  await user.click(await (await sheet()).findByText(customer.name, {}, SLOW));
};
const rows = async () =>
  (await sheet())
    .queryAllByRole('button')
    .filter((button) => /\d{2}\/\d{2}\/\d{4}/.test(button.textContent));
const says = async (text: string) => (await sheet()).findByText(text, {}, SLOW);
const none = words.home.copyNone.replace('{{days}}', '35');

beforeEach(() => {
  hideByWidthNow();
  unhurried();
});
afterEach(() => vi.restoreAllMocks());

describe('"Sao chép đơn" on a phone’s home', () => {
  it('stands beside "Tạo đơn" only where the company offers an order again', async () => {
    const { api } = open([past(1)], { ticks: {} });
    await screen.findByRole('link', { name: words.orders.new }, SLOW);

    expect(screen.queryByRole('button', { name: words.orders.copy })).toBeNull();
    expect(screen.queryByRole('link', { name: words.orders.newShort })).toBeNull();
    expect(api.customersCopy).not.toHaveBeenCalled();
  });

  it.each<[string, Partial<TenantConfig>, number]>([
    ['the day filled', BOTH, 2],
    ['no day filled', { orderAgain: true }, 1],
  ])('opens a copy of the order pressed, with %s, and makes none', async (_case, ticks, step) => {
    const { api } = open([past(1)], { ticks });
    await choose();
    await waitFor(async () => expect(await rows()).toHaveLength(1), SLOW);

    await user.click((await rows())[0]);

    expect(await screen.findByText(new RegExp(`^Bước ${step}/2`), {}, SLOW)).toBeTruthy();
    expect(api.createOrder).not.toHaveBeenCalled();
  });

  it('draws five, newest first, and five more at a press, reading no day it holds', async () => {
    const { api } = open(Array.from({ length: 7 }, (_, n) => past(1, {}, n + 1)));
    await screen.findByRole('link', { name: words.orders.newShort }, SLOW);
    await waitFor(() => expect(orderDaysRead(api)).toContain(addDays(DEMO_TODAY, -1)), SLOW);
    api.ordersCopy.mockClear();

    await choose();
    await waitFor(async () => expect(await rows()).toHaveLength(5), SLOW);
    expect(api.ordersCopy).not.toHaveBeenCalled();

    await user.click((await sheet()).getByRole('button', { name: words.history.more }));

    await waitFor(async () => expect(await rows()).toHaveLength(7), SLOW);
    // seven are all there are, once every day is read
    await waitFor(
      async () =>
        expect((await sheet()).queryByRole('button', { name: words.history.more })).toBeNull(),
      SLOW,
    );
  });

  it('offers no more where five are all there are', async () => {
    // the fifth stands in the oldest week, so that every day is read
    open([1, 2, 3, 4, 33].map((back) => past(back)));
    await choose();

    await waitFor(async () => expect(await rows()).toHaveLength(5), SLOW);
    await waitFor(
      async () =>
        expect((await sheet()).queryByRole('button', { name: words.history.more })).toBeNull(),
      SLOW,
    );
  });

  it('closes to the home as it was', async () => {
    const { api } = open([past(1)]);
    await user.click(await copyPress());

    await user.click((await sheet()).getByRole('button', { name: words.parts.close }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), SLOW);
    expect(api.createOrder).not.toHaveBeenCalled();
  });

  it('says there is none once every day is read, and goes back to the customers', async () => {
    open([past(1, { state: 'draft' })]);
    await choose();

    expect(await says(none)).toBeTruthy();

    await user.click((await sheet()).getByRole('button', { name: words.home.copyOther }));

    expect(await says(customer.name)).toBeTruthy();
    expect((await sheet()).queryByText(none)).toBeNull();
  });

  it('lists no order older than a day that could not be read, says so, and reads it again', async () => {
    const missing = addDays(DEMO_TODAY, -9);
    let fails = true;
    open([past(1), past(12)], {
      more: (spied) => {
        const read = spied.ordersCopy.getMockImplementation()!;
        spied.ordersCopy.mockImplementation((day, version) =>
          day === missing && fails ? Promise.reject(new ApiError(500)) : read(day, version),
        );
      },
    });
    await choose();

    expect(await says(words.home.copyUnread)).toBeTruthy();
    expect(await rows()).toHaveLength(1);

    fails = false;
    await user.click((await sheet()).getByRole('button', { name: words.common.retry }));

    await waitFor(async () => expect(await rows()).toHaveLength(2), SLOW);
    expect((await sheet()).queryByText(words.home.copyUnread)).toBeNull();
  });

  it('draws an order by message alone with the customer’s words', async () => {
    const order = past(1, { lines: [], message: { text: 'như lần trước' } });
    open([order], { ticks: { ...BOTH, orderByMessage: true } });
    await choose();

    expect(await says('như lần trước')).toBeTruthy();
  });

  it('says a list that could not be read and reads it again', async () => {
    let fails = true;
    open([past(1)], {
      more: (spied, original) =>
        spied.customersCopy.mockImplementation((version) =>
          fails ? Promise.reject(new ApiError(500)) : original.customersCopy(version),
        ),
    });
    await user.click(await copyPress());

    expect(await says(words.common.loadFailed)).toBeTruthy();

    fails = false;
    await user.click((await sheet()).getByRole('button', { name: words.common.retry }));

    expect(await says(customer.name)).toBeTruthy();
  });

  it('holds off a second quick tap', async () => {
    open([past(1)]);
    const press = await copyPress();
    vi.spyOn(Event.prototype, 'timeStamp', 'get').mockReturnValue(5000);
    await user.click(press);
    const row = await (await sheet()).findByText(customer.name, {}, SLOW);

    await user.click(row);

    expect((await sheet()).queryByRole('button', { name: words.home.copyOther })).toBeNull();
  });
});
