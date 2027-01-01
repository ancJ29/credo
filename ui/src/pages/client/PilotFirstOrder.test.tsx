import { AN_ID, anOrderIdOn } from '../../../tests/made';
import {
  DEMO_CUSTOMERS,
  DEMO_ORDERS,
  DEMO_PRODUCTS,
  DEMO_TODAY,
  DEMO_WALK_PROOF,
} from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { recordsIn } from '../../../tests/lists';
import { choose, named } from '../../../tests/choose';
import { openApp } from '../../../tests/open';
import { addRow, dayPills, pickRow, pressBox } from '../../../tests/pickSheet';
import { answerPrices } from '../../../tests/pricesAsk';
import { orderDocsOn } from '../../../tests/orders';
import { unhurried } from '../../../tests/taps';
import { atWidth } from '../../../tests/width';
import { weekdayDay } from '../../day';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const starting = (word: string) => new RegExp(`^${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);

const customerBox = () =>
  screen.findByRole<HTMLInputElement>('combobox', { name: starting(words.orders.customer) });
const productBox = () =>
  screen.findByRole<HTMLInputElement>('combobox', { name: words.orders.product });
const optionNamed = async (name: string | RegExp) =>
  await within(await screen.findByRole('listbox')).findByRole('option', { name });
/** What a phone's box holds. */
const chosen = async (label: string) => (await pressBox(label)).textContent;
/** The step's way on: at step 2 it opens the preview. */
const next = () =>
  user.click(
    screen.getByRole('button', {
      name: new RegExp(`^(${words.orders.stepNext}|${words.orders.toPreview})$`),
    }),
  );
const dialogOf = async (title: string) =>
  within(await screen.findByRole('dialog', { name: starting(title) }));

describe('the first order of a new company, on a phone', () => {
  it('From the empty orders to a saved order: the customer and the product are added in the order, by name and price alone, no code is asked, and nothing leaves the order', async () => {
    atWidth('phone');
    const drawn = openApp('/orders', { empty: true, language: 'vi' });

    // the empty page leads on, and the one button is the order's
    expect(await screen.findByText(words.orders.emptyDays.replace('{{days}}', '7'))).toBeTruthy();
    // the header's button and the empty page's own both lead to it
    await user.click(screen.getAllByRole('link', { name: words.orders.new })[0]);
    // a new order on a phone is filled in two steps: the customer first
    await screen.findByRole('button', { name: words.orders.stepNext });

    // nobody held yet: the sheet's foot adds, and the name is typed in the window it opens
    await addRow(user, words.orders.customer, words.lists.customers.newButton);
    const customer = await dialogOf(words.lists.customers.newTitle);
    await user.type(
      customer.getByRole('textbox', { name: starting(words.lists.columns.name) }),
      'Hưng Thịnh',
    );
    // the code is no box of the first view
    expect(
      customer.queryByRole('textbox', { name: starting(words.lists.columns.code) }),
    ).toBeNull();
    await user.click(customer.getByRole('button', { name: words.lists.customers.create }));

    // the customer is chosen in the order, which was never left; the next step is what is ordered
    await waitFor(async () => expect(await chosen(words.orders.customer)).toBe('Hưng Thịnh'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await next();

    await addRow(user, words.orders.product, words.lists.products.newButton);
    const product = await dialogOf(words.lists.products.newTitle);
    await user.type(
      product.getByRole('textbox', { name: starting(words.lists.columns.name) }),
      'Xi măng',
    );
    expect(
      product.getByRole<HTMLInputElement>('textbox', { name: words.lists.columns.unit }).value,
    ).toBe(words.lists.products.firstUnit);
    await user.type(
      product.getByRole('textbox', { name: starting(words.lists.columns.price) }),
      '95000',
    );
    await user.click(product.getByRole('button', { name: words.lists.products.create }));

    // the product is in hand, the focus back on its press: no keyboard by itself
    await waitFor(async () => expect(await chosen(words.orders.product)).toBe('Xi măng'));
    const quantity = screen.getByLabelText<HTMLInputElement>(words.orders.quantity);
    await waitFor(async () =>
      expect(document.activeElement).toBe(await pressBox(words.orders.product)),
    );
    // the box stands for 1: pressed, then the keyboard alone
    await user.click(quantity);
    await user.keyboard('40');
    expect(quantity.value).toBe('40');
    // no "no products yet" sentence under a product in hand
    expect(screen.queryByText(words.orders.noLines)).toBeNull();

    // the save, at the last step, takes the row in hand: no press of "Thêm vào đơn"
    await next();
    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));

    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    expect(drawn.api.addCustomer).toHaveBeenCalledExactlyOnceWith({
      id: AN_ID,
      name: 'Hưng Thịnh',
      extra: {},
    });
    expect(drawn.api.addProduct).toHaveBeenCalledExactlyOnceWith({
      id: AN_ID,
      name: 'Xi măng',
      unit: words.lists.products.firstUnit,
      price: 95000,
      stocked: true,
      extra: {},
    });
    const customers = await recordsIn(drawn.api, 'customers');
    const products = await recordsIn(drawn.api, 'products');
    expect(customers.map((one) => [one.code, one.name])).toEqual([['KH-001', 'Hưng Thịnh']]);
    expect(products.map((one) => [one.code, one.name])).toEqual([['SP-001', 'Xi măng']]);
    expect(drawn.api.createOrder).toHaveBeenCalledWith({
      id: anOrderIdOn(DEMO_TODAY),
      customerId: customers[0].id,
      lines: [{ productId: products[0].id, quantity: 40 }],
      extra: {},
    });
    expect(await orderDocsOn(drawn.api, DEMO_TODAY)).toHaveLength(1);
  });
});

describe('the first order of a new owner who goes straight to it', () => {
  it('from the first screen to the delivered order, alone, with no detour: "Bỏ qua và tạo đơn hàng", the order written, given to herself with one press, opened to deliver, the photo sent', async () => {
    unhurried();
    onTestFinished(() => {
      vi.restoreAllMocks();
    });
    atWidth('phone');
    // her company runs credo's own confirm and give press: the dialog that asks the driver is this test's subject
    const drawn = openApp('/orders', { firstSetup: 'open', language: 'vi', confirmed: true });

    // the first screen's second way leads to a new order
    await user.click(await screen.findByRole('button', { name: words.firstSetup.toOrder }));
    await answerPrices(user);
    await screen.findByRole('button', { name: words.orders.stepNext });

    // the customer and the product are added in the order
    await addRow(user, words.orders.customer, words.lists.customers.newButton);
    const customer = await dialogOf(words.lists.customers.newTitle);
    await user.type(
      customer.getByRole('textbox', { name: starting(words.lists.columns.name) }),
      'Hưng Thịnh',
    );
    await user.click(customer.getByRole('button', { name: words.lists.customers.create }));
    await waitFor(async () => expect(await chosen(words.orders.customer)).toBe('Hưng Thịnh'));
    await next();
    await addRow(user, words.orders.product, words.lists.products.newButton);
    const product = await dialogOf(words.lists.products.newTitle);
    await user.type(
      product.getByRole('textbox', { name: starting(words.lists.columns.name) }),
      'Xi măng',
    );
    await user.type(
      product.getByRole('textbox', { name: starting(words.lists.columns.price) }),
      '95000',
    );
    await user.click(product.getByRole('button', { name: words.lists.products.create }));
    await waitFor(async () => expect(await chosen(words.orders.product)).toBe('Xi măng'));
    await user.click(screen.getByLabelText<HTMLInputElement>(words.orders.quantity));
    await user.keyboard('40');
    await next();
    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());

    // given to herself: her name is in the box and "Giao" is ready, nothing focused (a phone's window opens quiet)
    await user.click(await screen.findByRole('button', { name: words.orders.confirmAlone }));
    await user.click(await screen.findByRole('button', { name: words.orders.confirm }));
    const dialog = within(await screen.findByRole('dialog'));
    const give = dialog.getByRole('button', { name: words.orders.confirmSubmit });
    expect(document.activeElement).not.toBe(give);
    expect(await chosen(words.orders.driver)).toBe('Nguyễn Thị Hoa');
    expect(give.hasAttribute('disabled')).toBe(false);
    await user.click(give);
    await waitFor(() => expect(drawn.api.confirmOrder).toHaveBeenCalledOnce());

    // the order itself leads her to the delivery: no detour through the menu
    await user.click(await screen.findByRole('link', { name: words.myDeliveries.open }));
    const bytes = Uint8Array.from(atob(DEMO_WALK_PROOF.split(',')[1]), (c) => c.charCodeAt(0));
    await user.click(await screen.findByRole('button', { name: words.myDeliveries.deliver }));
    await user.upload(
      await screen.findByLabelText<HTMLInputElement>(words.myDeliveries.photoField),
      new File([bytes], 'photo.png', { type: 'image/png' }),
    );
    await user.click(await screen.findByRole('button', { name: words.myDeliveries.send }));
    await waitFor(() => expect(drawn.api.deliver).toHaveBeenCalledOnce());

    const orders = await orderDocsOn(drawn.api, DEMO_TODAY);
    expect(orders.map(({ record }) => record.state)).toEqual(['fulfilled']);
  });
});

describe('what is typed is looked for first', () => {
  it('finds a customer by a part of the name without accents or case, and by the phone in any typed form; a product by its name and its code; and the row that adds stays under what is found', async () => {
    atWidth('wide');
    openApp('/orders/new', { as: 'EMP-0001', language: 'vi' });
    const box = await customerBox();

    await user.type(box, 'dai ly');
    const found = within(await screen.findByRole('listbox')).getAllByRole('option');
    expect(found.length).toBeGreaterThan(1);
    expect(found.at(-1)?.textContent).toBe(words.lists.addTyped.replace('{{name}}', 'dai ly'));
    expect(found[0]?.textContent).toMatch(/Đại lý/i);

    await user.clear(box);
    await user.type(box, '0908 220 004');
    const byPhone = within(await screen.findByRole('listbox')).getAllByRole('option');
    expect(byPhone).toHaveLength(2);
    expect(byPhone[0]?.textContent).toBe('Đại lý Sắt thép Phước Lộc 0908-220-004 · KH-004');

    // a customer chosen, the products are next
    await user.click(byPhone[0]);
    const product = await productBox();
    await user.type(product, 'vt-001');
    expect((await optionNamed(named('Xi măng'))).textContent).toContain('VT-001');
  });
});

describe('the order form’s day', () => {
  afterEach(() => vi.useRealTimers());

  it('is a box with its label, "Ngày đặt", holding the day typed in, and "Ngày giao dự kiến" beside it left empty, from 768', async () => {
    atWidth('wide');
    openApp('/orders/new', { as: 'EMP-0001', language: 'vi' });
    await customerBox();

    const ordered = await screen.findByRole<HTMLInputElement>('textbox', {
      name: starting(words.orders.day),
    });
    expect(ordered.value).toContain(DEMO_TODAY.slice(0, 4));
    const planned = screen.getByRole<HTMLInputElement>('textbox', {
      name: starting(words.orders.deliverOn),
    });
    expect(planned.value).toBe('');
  });

  it('is a press on a phone, holding the day, with the planned day left empty', async () => {
    // the pills count from the device's day: the data set's
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${DEMO_TODAY}T09:00:00`));
    atWidth('phone');
    openApp('/orders/new', { as: 'EMP-0001', language: 'vi' });
    // the days stand on step 1, under the customer
    await pickRow(user, words.orders.customer, named(DEMO_CUSTOMERS[0].name));

    const ordered = await dayPills(words.orders.day);
    expect(ordered.filled()).toBe(words.fields.presetToday);
    expect(ordered.says()).toContain(weekdayDay(DEMO_TODAY, 'vi'));
    expect((await dayPills(words.orders.deliverOn)).filled()).toBeNull();
  });
});

describe('the quantity of an order’s line, typed with the keyboard alone', () => {
  const quantityBox = () => screen.getByLabelText<HTMLInputElement>(words.orders.quantity);
  const product = DEMO_PRODUCTS[0];
  const pick = async () => {
    await choose(user, await productBox(), named(product.name));
    // the focus goes to the quantity a moment later: go on only once it is there
    await waitFor(() => expect(document.activeElement).toBe(quantityBox()));
  };
  const draft = DEMO_ORDERS.find((one) => one.state === 'draft' && one.lines.length > 0)!;

  it('the box starts empty with its grey 1, so a press and then 10 gives 10', async () => {
    openApp('/orders/new', { as: 'EMP-0001', language: 'vi' });
    await customerBox();
    expect(quantityBox().value).toBe('');
    expect(quantityBox().placeholder).toBe('1');
    await pick();
    await user.click(quantityBox());
    await user.keyboard('10');
    expect(quantityBox().value).toBe('10');
    // a typed number stays what was typed, edited as any text
    await user.keyboard('5');
    expect(quantityBox().value).toBe('105');
  });

  it('a product picked from the list sends the focus to the quantity: the number is typed at once, the line added and the order saved with it', async () => {
    const drawn = openApp('/orders/new', { as: 'EMP-0001', language: 'vi' });
    await customerBox();
    await choose(user, await customerBox(), named(DEMO_CUSTOMERS[0].name));
    await pick();
    await user.keyboard('40');
    expect(quantityBox().value).toBe('40');
    await user.click(screen.getByRole('button', { name: words.orders.addLine }));
    expect(screen.getByText(words.orders.total)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    expect(drawn.api.createOrder).toHaveBeenCalledWith(
      expect.objectContaining({ lines: [{ productId: product.id, quantity: 40 }] }),
    );
  });

  it('a draft: a product picked takes the focus, the keyboard gives the number, and the save sends it', async () => {
    const drawn = openApp(`/orders/${draft.id}`, { as: 'EMP-0001', language: 'vi' });
    await screen.findByRole('button', { name: words.orders.saveDraft });
    const other = DEMO_PRODUCTS.find(
      (one) => !draft.lines.some((line) => line.productId === one.id),
    )!;
    await choose(user, await productBox(), named(other.name));
    await waitFor(() => expect(document.activeElement).toBe(quantityBox()));
    await user.keyboard('7');
    expect(quantityBox().value).toBe('7');
    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() => expect(drawn.api.saveOrder).toHaveBeenCalledOnce());
    expect(JSON.stringify(drawn.api.saveOrder.mock.calls[0])).toContain(
      JSON.stringify({ productId: other.id, quantity: 7 }),
    );
  });

  it('nothing typed counts as one: "Thêm vào đơn" adds a line of 1 and the box is empty again; the save takes the row in hand as 1', async () => {
    const drawn = openApp('/orders/new', { as: 'EMP-0001', language: 'vi' });
    await customerBox();
    await choose(user, await customerBox(), named(DEMO_CUSTOMERS[0].name));
    await pick();
    await user.click(screen.getByRole('button', { name: words.orders.addLine }));
    expect(screen.getByText(`${product.code} · ${product.name}`)).toBeTruthy();
    expect(quantityBox().value).toBe('');
    expect(quantityBox().placeholder).toBe('1');
    const second = DEMO_PRODUCTS[1];
    await choose(user, await productBox(), named(second.name));
    await waitFor(() => expect(document.activeElement).toBe(quantityBox()));
    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    expect(drawn.api.createOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        lines: [
          { productId: product.id, quantity: 1 },
          { productId: second.id, quantity: 1 },
        ],
      }),
    );
  });
});
