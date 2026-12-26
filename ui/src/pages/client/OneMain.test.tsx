import { DEFAULT_LINE, addDays, type OrderDoc } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openApp, person, type Spied } from '../../../tests/open';
import { changeOrders } from '../../../tests/orders';
import { pressMenuAct } from '../../../tests/orderMenu';
import { typeDay } from '../../../tests/typeDay';
import { atWidth } from '../../../tests/width';
import { type Api } from '../../api';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const TUNG = 'EMP-0005';
const OFFICE = 'EMP-0001';
const WAREHOUSE = 'EMP-0004';
const mine = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.code === TUNG,
)!;
const { order } = mine;
const mark = { at: Date.parse(`${DEMO_TODAY}T09:00:00Z`), by: 'Lan' };
const heading = (number: string) =>
  screen.findByRole('heading', {
    level: 2,
    name: words.orders.orderTitle.replace('{{number}}', number),
  });
/** The names of the filled buttons the page draws now. */
const filled = () =>
  [...document.querySelectorAll('[data-meaning="main"]')].map((one) => one.textContent);

/** The order as a state of the page: its delivery cancelled and its goods asked back, put right, or both. */
const as = (kind: 'back' | 'corrected' | 'both') => (spied: Spied, original: Api) =>
  changeOrders(spied, original, (doc: OrderDoc) =>
    doc.record.id === order.id
      ? {
          ...doc,
          record: {
            ...doc.record,
            request: null,
            ...(kind === 'corrected' ? {} : { goods: 'out' as const, returning: true as const }),
            ...(kind === 'back' ? {} : { corrected: mark }),
          },
        }
      : doc,
  );

/** A person who may see orders and count stock, and edit no order. */
const counter = (spied: Spied) =>
  spied.me.mockResolvedValue({
    user: {
      name: 'Kho',
      root: false,
      permissions: { 'orders.canView': true, 'products.canEdit': true, 'deliveries.canView': true },
    },
  });

afterEach(() => atWidth('wide'));

describe('one filled button a page: the order’s notices and day move', () => {
  it.each([
    ['back', OFFICE],
    ['corrected', OFFICE],
    ['both', OFFICE],
    ['back', WAREHOUSE],
    ['corrected', WAREHOUSE],
    ['both', WAREHOUSE],
  ] as const)('an order %s, read by %s, draws at most one filled button', async (kind, person) => {
    openApp(`/orders/${order.id}`, { as: person, language: 'vi', override: as(kind) });
    await heading(order.number);
    await screen.findByText(
      kind === 'corrected' ? /^Đơn vừa được sửa lúc/ : words.orders.returning,
    );
    expect(filled().length).toBeLessThanOrEqual(1);
  });

  it('the warehouse person who may only count stock gets "Đã nhận lại hàng" filled, and "Đã hiểu" beside it plain', async () => {
    openApp(`/orders/${order.id}`, {
      as: WAREHOUSE,
      language: 'vi',
      override: (spied, original) => {
        as('both')(spied, original);
        counter(spied);
      },
    });
    await heading(order.number);
    await screen.findByText(words.orders.returning);
    expect(filled()).toEqual([words.orders.receivedBack]);
    expect(screen.getByRole('button', { name: words.orders.seen })).toBeTruthy();
  });

  it('an order put right alone has "Đã hiểu" filled for a person who has no other main act', async () => {
    openApp(`/orders/${order.id}`, {
      as: WAREHOUSE,
      language: 'vi',
      override: (spied, original) => {
        as('corrected')(spied, original);
        counter(spied);
      },
    });
    await heading(order.number);
    await screen.findByText(/^Đơn vừa được sửa lúc/);
    expect(filled()).toEqual([words.orders.seen]);
  });

  it('the day’s pencil adds no filled button to the page; its window has its own "Lưu"', async () => {
    openApp(`/orders/${order.id}`, { as: OFFICE, language: 'vi' });
    await heading(order.number);
    const before = filled();
    expect(before.length).toBeLessThanOrEqual(1);
    await user.click(await screen.findByRole('button', { name: words.orders.moveDay }));
    const window_ = await screen.findByRole('dialog', { name: words.orders.moveDay });
    const box = await within(window_).findByLabelText<HTMLInputElement>(
      new RegExp(`^${words.orders.moveDayLabel}`),
    );
    typeDay(box, addDays(mine.day, 2));
    const save = within(window_).getByRole('button', { name: words.parts.save });
    expect(filled()).toEqual([...before, words.parts.save]);
    await user.click(save);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(filled().length).toBeLessThanOrEqual(1);
  });

  it('while "Sửa lại đơn" is open, its "Lưu" is the page’s one filled button and the next move is plain', async () => {
    openApp(`/orders/${order.id}`, { as: OFFICE, language: 'vi', ownStatuses: 'prepared' });
    await heading(order.number);
    // before the form opens the next move is the page's one filled button
    await waitFor(() => expect(filled().length).toBe(1));
    const before = filled();
    await pressMenuAct(user, words.orders.correct);
    await screen.findByRole('button', { name: words.orders.correctSave });
    expect(before).not.toEqual([words.orders.correctSave]);
    expect(filled()).toEqual([words.orders.correctSave]);
    await user.click(screen.getByRole('button', { name: words.person.stopEdit }));
    await waitFor(() => expect(filled()).toEqual(before));
  });

  it('the send of an order with no delivery is plain while the form is open, and filled again once it closes', async () => {
    const unsent = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request === null)!;
    openApp(`/orders/${unsent.id}`, { as: OFFICE, language: 'vi', confirmed: true });
    await heading(unsent.number);
    await waitFor(() => expect(filled()).toContain(words.orders.sendAgain));
    await pressMenuAct(user, words.orders.correct);
    await screen.findByRole('button', { name: words.orders.correctSave });
    expect(filled()).toEqual([words.orders.correctSave]);
    await user.click(screen.getByRole('button', { name: words.person.stopEdit }));
    await waitFor(() => expect(filled()).toContain(words.orders.sendAgain));
  });

  describe('a driver who also edits orders', () => {
    const tung = person(TUNG);
    const was = tung.permissions;
    beforeEach(() => {
      tung.permissions = { ...was, 'orders.canView': true, 'orders.canEdit': true };
    });
    afterEach(() => {
      tung.permissions = was;
    });

    it('has "Mở để giao hàng" filled, and plain while the form is open', async () => {
      openApp(`/orders/${order.id}`, { as: TUNG, language: 'vi' });
      await heading(order.number);
      const open = await screen.findByRole('link', { name: words.myDeliveries.open });
      expect(open.getAttribute('data-meaning')).toBe('main');
      await pressMenuAct(user, words.orders.correct);
      await screen.findByRole('button', { name: words.orders.correctSave });
      expect(filled()).toEqual([words.orders.correctSave]);
      expect(open.getAttribute('data-meaning')).toBe('other');
    });
  });

  it('the driver’s page draws "Đã hiểu" plain above the one filled press, the start', async () => {
    openApp(`/my-deliveries/${mine.id}`, {
      as: TUNG,
      language: 'vi',
      override: (spied, original) =>
        spied.deliveriesCopy.mockImplementation(async (day, version) => {
          const read = await original.deliveriesCopy(day, version);
          if (!read.changed) return read;
          const records = read.data.records.map((doc) =>
            doc.record.id === mine.id
              ? { ...doc, record: { ...doc.record, corrected: mark } }
              : doc,
          );
          return { ...read, data: { ...read.data, records } };
        }),
    });
    await screen.findByText(/^Đơn vừa được sửa lúc/);
    // the driver's page draws its presses in its bottom bar, whose filled ones are told by their tone (not the shared data-meaning)
    expect(
      [...document.querySelectorAll('[data-tone="main"], [data-tone="success"]')].map(
        (one) => one.textContent,
      ),
    ).toEqual([DEFAULT_LINE.left!.note.act!.vi]);
    expect(filled()).toEqual([]);
    expect(screen.getByRole('button', { name: words.orders.seen })).toBeTruthy();
  });
});
