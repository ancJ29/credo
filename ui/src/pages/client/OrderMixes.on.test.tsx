// Every order setting on, with prices and stock, which no kind of shop has, then all turned off again: the net
// under the reshaping of the order's code (plan order-reshape, piece 2; each kind's own settings are
// `OrderMixes.test.tsx`). What a case says a shop sees is typed from what the settings mean, never read off the
// code under test.
//
// The settings that meet, and what each meeting does:
// - message and repack: an order by message holds no line, so its words count as the goods: a changed message
//   takes a moved order back.
// - message and stock: no line, so nothing is set aside and the order holds no goods: its products can still be typed,
//   though the company sets stock aside at the confirm.
// - stock set aside at the confirm and repack: no "Sửa đơn" on an order of products, so nothing to repack.
// - late and a carrier: an order gone with a carrier is never late.
// - who sets off and a carrier: the send by carrier asks the list of "Bắt đầu giao".
// - sizes and repack, sizes and the ready numbers: a line picked in its grid is offered the company's numbers,
//   and a changed pick takes the order back.
// - row goods and any order: the orders' list says each order's products.
import { DEFAULT_LINE, GROUP_FIELDS, type Line, type TenantConfig } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_EMPLOYEES, DEMO_TODAY } from '@credo/shared/demo';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { choose, named } from '../../../tests/choose';
import {
  BUYER,
  CEMENT,
  company,
  customerBox,
  headings,
  LATE,
  PAST,
  PRICE,
  readyNumbers,
  saves,
  type Shop,
  written,
} from '../../../tests/orderMixes';
import { dayPills, pickRow } from '../../../tests/pickSheet';
import { SLOW } from '../../../tests/wait';
import { atWidth, hideByWidthNow, type Width } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const DRIVER = DEMO_DELIVERIES[0].driver;
const MANAGER = DEMO_EMPLOYEES.find(({ code }) => code === 'EMP-0001')!;

beforeEach(hideByWidthNow);

// ---- every order setting on, with prices and stock ------------------------------------------------------

/** Each setting of the group "Đơn hàng", turned on. */
const ALL_ON = {
  cancelReasons: ['Khách đổi ý', 'Đặt trùng đơn'],
  quantityPicks: [3, 6],
  owedLate: true,
  repackOnCorrect: true,
  usualPlaces: true,
  deliverTomorrow: true,
  orderByMessage: true,
  speakMessage: true,
  orderMemos: true,
  rowGoods: true,
  customerTracking: { on: true, phone: '0907500001' },
} satisfies Partial<TenantConfig>;
const WITH = { ...ALL_ON, prices: true, stock: true };

it('every setting of the group “orders” is turned on below', () => {
  expect(
    Object.keys(ALL_ON).sort(),
    'a setting of the group "orders" is new or gone: name it in ALL_ON (turned on) in this file, and add what a shop sees with it',
  ).toEqual([...GROUP_FIELDS.orders].sort());
});

/** A company with every order setting on, whose line holds stock where `stock` says. */
async function allOn(stock: NonNullable<Line['stock']>) {
  const shop = company();
  await shop.api.saveFlowSetup({ line: { ...DEFAULT_LINE, stock }, version: null });
  await saves(shop, WITH);
  return shop;
}
const AT_CONFIRM: NonNullable<Line['stock']> = { hold: 'confirmed', out: 'left' };
const AT_DELIVERY: NonNullable<Line['stock']> = { hold: null, out: 'delivered' };

const held = async ({ api }: Shop) => (await api.getStock(CEMENT.id)).held;

/** The one order the form wrote, as the server holds it now. */
async function theOrder({ api }: Shop, id: string) {
  const read = await api.ordersCopy(DEMO_TODAY, '');
  if (!read.changed) throw new Error('unread');
  return read.data.records.find(({ record }) => record.id === id)!;
}

/** The step's way on: at step 2 it opens the preview. */
const next = () =>
  user.click(
    screen.getByRole('button', {
      name: new RegExp(`^(${words.orders.stepNext}$|${words.orders.toPreview}( · |$))`),
    }),
  );

/** A new order filled and saved by the form's "Lưu", which confirms it at once. */
async function formSaves(shop: Shop, width: Width, byMessage: boolean) {
  const phone = width === 'phone';
  atWidth(width);
  const create = vi.spyOn(shop.api, 'createOrder');
  const drawn = shop.draw('/orders/new');
  if (phone) await pickRow(user, words.orders.customer, named(BUYER.name));
  else await choose(user, await customerBox(), named(BUYER.name));
  // tomorrow is filled in: a box from 768, a chosen pill on a phone
  // (a phone's pills name the days by the device's clock, so the chosen day is read in words)
  if (phone) expect((await dayPills(words.orders.deliverOn)).says()).toContain('05/11');
  else
    expect(
      screen.getByRole<HTMLInputElement>('textbox', { name: words.orders.deliverOn }).value,
    ).toBe('05/11/2026');
  if (phone) await next();
  if (byMessage) {
    await user.type(screen.getByRole('textbox', { name: words.orders.message }), '10 bao');
  } else {
    if (phone) await pickRow(user, words.orders.product, named(CEMENT.name));
    else
      await choose(
        user,
        screen.getByRole('combobox', { name: words.orders.product }),
        named(CEMENT.name),
      );
    // a phone draws the numbers as its box is taken in hand
    if (phone) await user.click(screen.getByRole('textbox', { name: words.orders.quantity }));
    expect(readyNumbers()).toEqual(['3', '6']);
    await user.click(screen.getByRole('button', { name: '3' }));
    await user.click(screen.getByRole('button', { name: words.orders.addLine }));
    expect(screen.queryByText(words.lists.products.noPrice)).toBeNull();
    if (!phone) expect(headings()).toContain(PRICE);
    // three bags at 95.000 đ
    expect(document.body.textContent).toContain('285.000');
  }
  if (phone) await next();
  await user.click(
    await screen.findByRole('button', { name: new RegExp(`^${words.orders.saveOrder}( · |$)`) }),
  );
  await screen.findByRole('button', { name: words.orders.confirm }, SLOW);
  return { id: create.mock.calls[0][0].id, drawn };
}

/** The page has read the order's delivery note, which decides what it may still offer: the press that moves the
 * note's day is drawn from the note. */
const noteRead = () => screen.findByRole('button', { name: words.orders.moveDay }, SLOW);

/** The confirmed order given to a driver by the page's own press. */
async function pageGives(shop: Shop, id: string, width: Width) {
  const usePhoneWidth = width === 'phone';
  await user.click(await screen.findByRole('button', { name: words.orders.confirm }));
  const window_ = within(await screen.findByRole('dialog'));
  if (usePhoneWidth) await pickRow(user, words.orders.driver, named(DRIVER.name));
  else
    await choose(
      user,
      await window_.findByRole('combobox', { name: words.orders.driver }, SLOW),
      named(DRIVER.name),
    );
  await user.click(window_.getByRole('button', { name: words.orders.confirm }));
  await waitFor(async () => expect((await theOrder(shop, id)).record.request).not.toBeNull(), SLOW);
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), SLOW);
  await noteRead();
}

/** "Sửa đơn" where the order offers it: in the "⋯" menu, or alone in the row of presses. None where it does not. */
const correctItem = async () => {
  // the page is drawn once it holds a press of the order's
  await waitFor(
    () =>
      expect(
        screen.queryByRole('button', { name: words.person.moreActs }) ??
          screen.queryByRole('button', { name: words.orders.correct }),
      ).not.toBeNull(),
    SLOW,
  );
  const more = screen.queryByRole('button', { name: words.person.moreActs });
  if (!more) return screen.queryByRole('button', { name: words.orders.correct });
  await user.click(more);
  return (
    screen.queryByRole('menuitem', { name: words.orders.correct }) ??
    screen.queryByRole('button', { name: words.orders.correct })
  );
};
/** The quantity box of the correction's own line, named by the product beside it. */
const rowQuantity = `${words.orders.quantity} ${CEMENT.code} · ${CEMENT.name}`;
const RETURNS = /^Lưu xong, đơn về “.+”\.$/;

describe.each(['phone', 'wide'] as const)('every order setting on, at the width %s', (width) => {
  it('an order of products: saved and confirmed, its goods set aside, given, and not corrected', async () => {
    const shop = await allOn(AT_CONFIRM);
    const before = await held(shop);
    const { id } = await formSaves(shop, width, false);
    expect((await theOrder(shop, id)).record).toMatchObject({
      state: 'confirmed',
      deliverOn: '2026-11-05',
      lines: [{ quantity: 3 }],
    });
    expect(await held(shop)).toBe(before + 3000);
    await pageGives(shop, id, width);
    expect(await correctItem()).toBeNull();
  });

  it('an order by message: saved and confirmed, nothing set aside, given', async () => {
    const shop = await allOn(AT_CONFIRM);
    const before = await held(shop);
    const { id } = await formSaves(shop, width, true);
    expect((await theOrder(shop, id)).record).toMatchObject({
      state: 'confirmed',
      lines: [],
      message: { text: '10 bao' },
    });
    expect(await held(shop)).toBe(before);
    await pageGives(shop, id, width);
  });

  it('an order by message with stock that leaves at delivery: given, moved on, corrected and taken back', async () => {
    const shop = await allOn(AT_DELIVERY);
    const { id, drawn } = await formSaves(shop, width, true);
    await pageGives(shop, id, width);
    drawn.unmount();
    const moved = await shop.api.moveOrderStatus(id, {
      version: (await theOrder(shop, id)).v,
      status: 'accepted',
    });
    expect(moved.kind).toBe('done');
    shop.draw(`/orders/${id}`);
    await noteRead();
    await user.click((await correctItem())!);
    const box = await screen.findByRole('textbox', { name: words.orders.message }, SLOW);
    expect(screen.queryByText(RETURNS)).toBeNull();
    await user.type(box, ' nữa');
    expect(screen.getByText(RETURNS)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.orders.correctSave }));
    await waitFor(
      async () => expect((await theOrder(shop, id)).record.message).toEqual({ text: '10 bao nữa' }),
      SLOW,
    );
    expect((await theOrder(shop, id)).record.status).not.toBe('accepted');
  });

  it('an order of products with stock that leaves at delivery: given, corrected and taken back', async () => {
    const shop = await allOn(AT_DELIVERY);
    const { id, v } = await written(shop, {}, true);
    const moved = await shop.api.moveOrderStatus(id, { version: v, status: 'accepted' });
    expect(moved.kind).toBe('done');
    atWidth(width);
    shop.draw(`/orders/${id}`);
    await pageGives(shop, id, width);
    await user.click((await correctItem())!);
    await user.click(await screen.findByRole('textbox', { name: rowQuantity }, SLOW));
    expect(readyNumbers().slice(0, 2)).toEqual(['3', '6']);
    expect(screen.queryByText(RETURNS)).toBeNull();
    await user.click(screen.getAllByRole('button', { name: '6' })[0]);
    expect(screen.getByText(RETURNS)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.orders.correctSave }));
    await waitFor(
      async () => expect((await theOrder(shop, id)).record.lines[0]?.quantity).toBe(6),
      SLOW,
    );
    expect((await theOrder(shop, id)).record.status).not.toBe('accepted');
  });
});

it('an order by message in a company that sets stock aside at the confirm still offers “Nhập sản phẩm”', async () => {
  const shop = await allOn(AT_CONFIRM);
  const { id } = await written(
    shop,
    { lines: [], noLines: true, message: { text: '10 bao' } },
    true,
  );
  atWidth('wide');
  shop.draw(`/orders/${id}`);
  expect(await screen.findByRole('button', { name: words.orders.typeProducts }, SLOW)).toBeTruthy();
});

it('sizes with the ready numbers and repack: the grid offers the numbers, and a changed pick takes the order back', async () => {
  const shop = await allOn(AT_DELIVERY);
  const { version } = await shop.api.getProductSetup();
  await shop.api.saveProductSetup(
    {
      customFields: [
        {
          key: 'size',
          label: { vi: 'Size', en: 'Size' },
          kind: 'words',
          options: [],
          inList: false,
          pickedOnOrder: true,
        },
      ],
    },
    version,
  );
  const copy = await shop.api.productsCopy('');
  if (!copy.changed) throw new Error('unread');
  const cement = copy.data.records.find(({ record }) => record.id === CEMENT.id)!;
  await shop.api.saveProduct(CEMENT.id, {
    version: cement.v,
    name: cement.record.name,
    unit: cement.record.unit,
    price: cement.record.price,
    stocked: true,
    extra: { ...cement.record.extra, size: ['M', 'L'] },
  });
  const { id, v } = await written(
    shop,
    {
      lines: [{ productId: CEMENT.id, quantity: 2, cells: [{ of: { size: 'M' }, quantity: 2 }] }],
    },
    true,
  );
  const moved = await shop.api.moveOrderStatus(id, { version: v, status: 'accepted' });
  expect(moved.kind).toBe('done');
  atWidth('wide');
  shop.draw(`/orders/${id}`);
  await user.click((await correctItem())!);
  await user.click(await screen.findByRole('button', { name: /^Sửa size: / }, SLOW));
  const grid = within(await screen.findByRole('dialog'));
  await user.click(grid.getByRole('textbox', { name: 'Size, L' }));
  expect(readyNumbers(screen.getByRole('dialog'))).toEqual(['3', '6']);
  await user.click(grid.getByRole('button', { name: '3' }));
  await user.click(grid.getByRole('button', { name: /^Xong/ }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(screen.getByText(RETURNS)).toBeTruthy();
});

it('late with a carrier: an order past its day says so until it is gone with a carrier', async () => {
  const shop = await allOn(AT_DELIVERY);
  const waiting = await written(shop, PAST, true);
  const gone = await written(shop, PAST, true);
  const sent = await shop.api.sendOrderOutside(gone.id, {
    version: gone.v,
    outside: { how: 'carrier', carrier: 'Viettel Post' },
  });
  expect(sent.kind).toBe('done');
  atWidth('wide');
  const drawn = shop.draw(`/orders/${waiting.id}`);
  expect(await screen.findByText(LATE, {}, SLOW)).toBeTruthy();
  drawn.unmount();
  shop.draw(`/orders/${gone.id}`);
  await screen.findByRole('button', { name: words.person.moreActs }, SLOW);
  expect(screen.queryByText(LATE)).toBeNull();
});

it('who sets off, with a carrier: the send by carrier is kept from whoever may not press “Bắt đầu giao”', async () => {
  const shop = await allOn(AT_DELIVERY);
  const { id } = await written(shop, {}, true);
  const staff = await shop.api.staffCopy('');
  if (!staff.changed) throw new Error('unread');
  const drivers = staff.data.setup.departments.find(({ name }) => name === 'Giao hàng')!;
  const limited = await shop.api.savePresses({
    presses: { 'request/left': { departments: [drivers.id], people: [], without: [] } },
    version: null,
  });
  expect(limited.kind).toBe('saved');
  atWidth('wide');
  const carrier = { name: words.orders.outsideCarrier };
  const goOutside = async () => {
    shop.draw(`/orders/${id}`);
    await user.click(await screen.findByRole('button', { name: words.orders.outside }, SLOW));
    return within(await screen.findByRole('dialog'));
  };
  // the owner is asked by no list
  const owner = await goOutside();
  expect(owner.getByRole('radio', carrier)).toBeTruthy();
  cleanup();
  // the office's manager, who drives nothing
  shop.device.setAuthId(`fake.session.${MANAGER.id}`);
  const manager = await goOutside();
  expect(manager.getByRole('radio', { name: words.orders.outsideCounter })).toBeTruthy();
  expect(manager.queryByRole('radio', carrier)).toBeNull();
});

it('a private link: its press stands on the customer’s page until turned off, the order’s form and page alike with and without', async () => {
  const shop = await allOn(AT_DELIVERY);
  const { id } = await written(shop, {}, true);
  atWidth('wide');
  const send = { name: words.track.send };
  /** What the customer's page offers, then what the order's page and a new order's form hold. */
  async function seen() {
    let drawn = shop.draw(`/customers/${BUYER.id}`);
    await screen.findByRole('button', { name: words.person.edit }, SLOW);
    const press = screen.queryByRole('button', send) !== null;
    drawn.unmount();
    drawn = shop.draw(`/orders/${id}`);
    await correctItem();
    await screen.findByRole('button', { name: words.orders.confirm }, SLOW);
    const page = screen.getAllByRole('button').map((button) => button.textContent);
    drawn.unmount();
    drawn = shop.draw('/orders/new');
    await customerBox();
    await screen.findByRole('textbox', { name: words.orders.message }, SLOW);
    const form = screen.getAllByRole('button').map((button) => button.textContent);
    drawn.unmount();
    cleanup();
    return { press, page, form };
  }
  const on = await seen();
  const { customerTracking: _off, ...without } = WITH;
  await saves(shop, without);
  const off = await seen();
  expect([on.press, off.press]).toEqual([true, false]);
  expect([off.page, off.form]).toEqual([on.page, on.form]);
});

it('row goods: a computer’s list of orders has “Sản phẩm” and names the order’s product', async () => {
  const shop = await allOn(AT_DELIVERY);
  await written(shop, {}, true);
  atWidth('wide');
  shop.draw('/orders');
  const table = await screen.findByRole('table', { name: words.nav.orders }, SLOW);
  expect(screen.getByRole('columnheader', { name: words.nav.products })).toBeTruthy();
  await waitFor(() => expect(table.textContent).toContain(CEMENT.name), SLOW);
});

// ---- the settings turned off over the orders written ----------------------------------------------------

it('every order setting turned off again: a draft of each sort opens and saves, a correction too', async () => {
  const shop = await allOn(AT_DELIVERY);
  const lined = await written(shop, { deliverOn: '2026-11-05' });
  const spoken = await written(shop, {
    lines: [],
    noLines: true,
    message: { text: '10 bao' },
  });
  const confirmed = await written(shop, {}, true);
  const moved = await shop.api.moveOrderStatus(confirmed.id, {
    version: confirmed.v,
    status: 'accepted',
  });
  expect(moved.kind).toBe('done');
  await saves(shop, { prices: true, stock: true });
  atWidth('wide');

  for (const { id } of [lined, spoken]) {
    const drawn = shop.draw(`/orders/${id}`);
    const note = await screen.findByRole('textbox', { name: words.orders.note }, SLOW);
    expect(readyNumbers()).toEqual([]);
    await user.type(note, 'gọi trước');
    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));
    await waitFor(
      async () => expect((await theOrder(shop, id)).record.note).toBe('gọi trước'),
      SLOW,
    );
    drawn.unmount();
  }
  expect((await theOrder(shop, lined.id)).record.deliverOn).toBe('2026-11-05');
  expect((await theOrder(shop, spoken.id)).record.message).toEqual({ text: '10 bao' });

  shop.draw(`/orders/${confirmed.id}`);
  await user.click((await correctItem())!);
  const box = await screen.findByRole('textbox', { name: rowQuantity }, SLOW);
  await user.clear(box);
  await user.type(box, '4');
  expect(screen.queryByText(RETURNS)).toBeNull();
  await user.click(screen.getByRole('button', { name: words.orders.correctSave }));
  await waitFor(
    async () => expect((await theOrder(shop, confirmed.id)).record.lines[0]?.quantity).toBe(4),
    SLOW,
  );
  expect((await theOrder(shop, confirmed.id)).record.status).toBe('accepted');
});
