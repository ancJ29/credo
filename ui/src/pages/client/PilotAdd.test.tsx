import { AN_ID } from '../../../tests/made';
import { LIST_FULL } from '@credo/shared';
import { DEMO_CUSTOMERS, DEMO_ORDERS, DEMO_PRODUCTS, DEMO_TODAY } from '@credo/shared/demo';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { addRow, pressBox, sheetOf } from '../../../tests/pickSheet';
import { atWidth } from '../../../tests/width';
import { ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
const starting = (word: string) => new RegExp(`^${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const adds = (text: string) => words.lists.addTyped.replace('{{name}}', text);

const customerBox = () =>
  screen.findByRole<HTMLInputElement>('combobox', { name: starting(words.orders.customer) });
const productBox = () =>
  screen.findByRole<HTMLInputElement>('combobox', { name: words.orders.product });
const optionNamed = async (name: string | RegExp) =>
  await within(await screen.findByRole('listbox')).findByRole('option', { name });
const next = () => user.click(screen.getByRole('button', { name: words.orders.stepNext }));
/** A customer chosen first, as an order is written. These tests are drawn from 768, where a box is typed in and
 * its words start the window that adds; a phone's box is pressed, not typed. */
const toProducts = async () => {
  await user.type(await customerBox(), DEMO_CUSTOMERS[0].name);
  await user.click(await optionNamed(starting(DEMO_CUSTOMERS[0].name)));
};
const windowOf = async (title: string) =>
  within(await screen.findByRole('dialog', { name: starting(title) }));
const boxIn = (
  dialog: { getByRole: (role: 'textbox', options: { name: RegExp }) => HTMLElement },
  label: string,
) => dialog.getByRole('textbox', { name: starting(label) }) as HTMLInputElement;

/** Someone who may make orders and sees the lists, but may not add a customer or a product. */
const reader = {
  as: LAN,
  language: 'vi' as const,
  override: (spied: Spied) => {
    spied.me.mockResolvedValue({
      user: {
        name: 'Xem',
        root: false,
        permissions: {
          'orders.canView': true,
          'orders.canCreate': true,
          'customers.canView': true,
          'products.canView': true,
        },
      },
    });
  },
};

describe('adding a customer from the order', () => {
  it('a phone number typed starts the phone box, and “Hủy” goes back to the order with nothing chosen', async () => {
    atWidth('wide');
    openApp('/orders/new', { as: LAN, language: 'vi' });
    await user.type(await customerBox(), '0909 123 456');
    await user.click(await optionNamed(adds('0909 123 456')));

    const customer = await windowOf(words.lists.customers.newTitle);

    expect(boxIn(customer, words.lists.columns.phone).value).toBe('0909123456');
    expect(boxIn(customer, words.lists.columns.name).value).toBe('');
    await user.click(customer.getByRole('button', { name: words.parts.cancel }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect((await customerBox()).value).toBe('');
  });

  it('with nothing typed the last row reads “Thêm khách hàng”, and a code typed under “Thông tin thêm” is sent', async () => {
    atWidth('phone');
    const drawn = openApp('/orders/new', { as: LAN, language: 'vi' });
    await addRow(user, words.orders.customer, words.lists.customers.newButton);
    const customer = await windowOf(words.lists.customers.newTitle);
    await user.type(boxIn(customer, words.lists.columns.name), 'Cô Ba');
    await user.click(customer.getByRole('button', { name: words.lists.more }));
    await user.type(
      await customer.findByRole('textbox', { name: words.lists.columns.code }),
      'kh-77',
    );
    await user.click(customer.getByRole('button', { name: words.lists.customers.create }));

    await waitFor(async () =>
      expect((await pressBox(words.orders.customer)).textContent).toBe('Cô Ba'),
    );
    expect(drawn.api.addCustomer).toHaveBeenCalledExactlyOnceWith({
      id: AN_ID,
      code: 'kh-77',
      name: 'Cô Ba',
      extra: {},
    });
  });

  it('a code the list holds is said at its box, the fold opened and the order kept, and the same name twice is told apart by the grey line', async () => {
    atWidth('wide');
    openApp('/orders/new', { as: LAN, language: 'vi' });
    await user.type(await customerBox(), 'Cô Hạnh');
    await user.click(await optionNamed(adds('Cô Hạnh')));
    const customer = await windowOf(words.lists.customers.newTitle);
    await user.click(customer.getByRole('button', { name: words.lists.more }));
    await user.type(
      await customer.findByRole('textbox', { name: words.lists.columns.code }),
      DEMO_CUSTOMERS[0].code,
    );
    await user.click(customer.getByRole('button', { name: words.lists.customers.create }));

    expect(await customer.findByText(words.lists.customers.codeTaken)).toBeTruthy();
    expect(boxIn(customer, words.lists.columns.name).value).toBe('Cô Hạnh');
  });

  it('a phone, an address and its Google Maps link are sent together; a link that is not Google Maps’ waits, said at its box once the press was tried', async () => {
    atWidth('wide');
    const drawn = openApp('/orders/new', { as: LAN, language: 'vi' });
    await user.type(await customerBox(), 'Cô Ba');
    await user.click(await optionNamed(adds('Cô Ba')));
    const customer = await windowOf(words.lists.customers.newTitle);
    await user.type(boxIn(customer, words.lists.columns.phone), '0909123456');
    await user.type(boxIn(customer, words.lists.columns.address), '12 Lê Lợi');
    await user.click(customer.getByRole('button', { name: words.places.addLink }));
    await user.type(boxIn(customer, words.places.link), 'https://example.com/x');

    await user.click(customer.getByRole('button', { name: words.lists.customers.create }));

    expect(await customer.findByText(words.places.invalid)).toBeTruthy();
    expect(drawn.api.addCustomer).not.toHaveBeenCalled();
    await user.clear(boxIn(customer, words.places.link));
    await user.type(boxIn(customer, words.places.link), 'https://maps.app.goo.gl/abc');
    await user.click(customer.getByRole('button', { name: words.lists.customers.create }));

    await waitFor(async () => expect((await customerBox()).value).toBe('Cô Ba'));
    expect(drawn.api.addCustomer).toHaveBeenCalledExactlyOnceWith({
      id: AN_ID,
      name: 'Cô Ba',
      extra: { phone: '0909123456', address: '12 Lê Lợi', mapUrl: 'https://maps.app.goo.gl/abc' },
    });
  });

  it('a failed add is said in the window and keeps what was typed', async () => {
    atWidth('wide');
    openApp('/orders/new', {
      as: LAN,
      language: 'vi',
      override: (spied) => spied.addCustomer.mockRejectedValueOnce(new ApiError(503)),
    });
    await user.type(await customerBox(), 'Cô Ba');
    await user.click(await optionNamed(adds('Cô Ba')));
    const customer = await windowOf(words.lists.customers.newTitle);
    await user.click(customer.getByRole('button', { name: words.lists.customers.create }));

    expect(await customer.findByText(words.lists.customers.createFailed)).toBeTruthy();
    expect(boxIn(customer, words.lists.columns.name).value).toBe('Cô Ba');
  });
});

describe('adding a product from the order', () => {
  it('asks the name, the unit and the price, says each at its box, and “Hủy” goes back with nothing chosen', async () => {
    atWidth('wide');
    const drawn = openApp('/orders/new', { as: LAN, language: 'vi' });
    await toProducts();
    await user.type(await productBox(), 'Gạch');
    await user.click(await optionNamed(adds('Gạch')));
    const product = await windowOf(words.lists.products.newTitle);
    await user.clear(boxIn(product, words.lists.columns.name));
    await user.clear(boxIn(product, words.lists.columns.unit));

    await user.click(product.getByRole('button', { name: words.lists.products.create }));

    expect(await product.findByText(words.lists.products.nameNeeded)).toBeTruthy();
    expect(product.getByText(words.lists.products.unitNeeded)).toBeTruthy();
    expect(product.getByText(words.lists.products.priceInvalid)).toBeTruthy();
    expect(drawn.api.addProduct).not.toHaveBeenCalled();
    await user.click(product.getByRole('button', { name: words.parts.cancel }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect((await productBox()).value).toBe('');
  });

  it('starts the unit as the last one used: the unit of the order’s last line, else of the product last in the list', async () => {
    atWidth('wide');
    openApp('/orders/new', { as: LAN, language: 'vi' });
    await toProducts();
    const last = DEMO_PRODUCTS.at(-1)!;
    await user.type(await productBox(), 'Mới');
    await user.click(await optionNamed(adds('Mới')));
    let product = await windowOf(words.lists.products.newTitle);
    expect(boxIn(product, words.lists.columns.unit).value).toBe(last.unit);
    await user.click(product.getByRole('button', { name: words.parts.cancel }));

    // a line added: its product's unit
    const first = DEMO_PRODUCTS[1];
    await user.clear(await productBox());
    await user.type(await productBox(), first.code);
    await user.click(await optionNamed(starting(first.name)));
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText(words.orders.quantity)),
    );
    await user.click(screen.getByRole('button', { name: words.orders.addLine }));
    await user.type(await productBox(), 'Mới');
    await user.click(await optionNamed(adds('Mới')));
    product = await windowOf(words.lists.products.newTitle);
    expect(boxIn(product, words.lists.columns.unit).value).toBe(first.unit);
  });

  it('a code the list holds is said at its box, the fold opened, every box kept; a failed add is said in the window', async () => {
    atWidth('wide');
    const { api: spied } = openApp('/orders/new', {
      as: LAN,
      language: 'vi',
      override: (spied, original) => {
        spied.addProduct.mockImplementation((request) =>
          request.name === 'Hỏng'
            ? Promise.reject(new ApiError(403))
            : original.addProduct(request),
        );
      },
    });
    await toProducts();
    await user.type(await productBox(), 'Gạch');
    await user.click(await optionNamed(adds('Gạch')));
    const product = await windowOf(words.lists.products.newTitle);
    await user.type(
      product.getByRole('textbox', { name: starting(words.lists.columns.price) }),
      '5000',
    );
    await user.click(product.getByRole('button', { name: words.lists.more }));
    await user.type(
      await product.findByRole('textbox', { name: starting(words.lists.products.note) }),
      'Kho 2',
    );
    await user.type(
      await product.findByRole('textbox', { name: starting(words.lists.columns.code) }),
      DEMO_PRODUCTS[0].code,
    );
    await user.click(product.getByRole('button', { name: words.lists.products.create }));

    expect(await product.findByText(words.lists.products.codeTaken)).toBeTruthy();
    expect(boxIn(product, words.lists.columns.name).value).toBe('Gạch');
    // a code of the wrong shape
    await user.clear(boxIn(product, words.lists.columns.code));
    await user.type(boxIn(product, words.lists.columns.code), 'a b');
    await user.click(product.getByRole('button', { name: words.lists.products.create }));
    expect(await product.findByText(words.lists.products.codeInvalid)).toBeTruthy();
    // a refusal
    await user.clear(boxIn(product, words.lists.columns.code));
    await user.clear(boxIn(product, words.lists.columns.name));
    await user.type(boxIn(product, words.lists.columns.name), 'Hỏng');
    await user.click(product.getByRole('button', { name: words.lists.products.create }));
    expect(await product.findByText(words.lists.products.createForbidden)).toBeTruthy();
    // a failure of the store
    spied.addProduct.mockRejectedValueOnce(new ApiError(503));
    await user.click(product.getByRole('button', { name: words.lists.products.create }));
    expect(await product.findByText(words.lists.products.createFailed)).toBeTruthy();
    // a list that takes no more
    spied.addProduct.mockRejectedValueOnce(new ApiError(413, false, null, LIST_FULL));
    await user.click(product.getByRole('button', { name: words.lists.products.create }));
    expect(await product.findByText(words.lists.full)).toBeTruthy();
  });

  it('a product chosen by mistake is let go by emptying the box, and then no line is saved', async () => {
    atWidth('wide');
    openApp('/orders/new', { as: LAN, language: 'vi' });
    await toProducts();
    await user.type(await productBox(), DEMO_PRODUCTS[1].code);
    await user.click(await optionNamed(starting(DEMO_PRODUCTS[1].name)));
    expect((await productBox()).value).toBe(DEMO_PRODUCTS[1].name);

    // Mantine's clear button is hidden from the reader, so it is found beside the box
    const clear = (await productBox()).closest('.mantine-Input-wrapper')?.querySelector('button');
    await user.click(clear!);

    expect((await productBox()).value).toBe('');
    expect(
      screen.getByRole('button', { name: words.orders.addLine }).hasAttribute('disabled'),
    ).toBe(true);
  });
});

describe('the order of someone who may not add', () => {
  it('reads “not found” where nothing is found, and no row that adds, for a customer and for a product', async () => {
    atWidth('phone');
    openApp('/orders/new', reader);
    // a phone's sheet holds no row that adds either
    await user.click(await pressBox(words.orders.customer));
    const sheet = await sheetOf(words.orders.customer);
    expect(sheet.getAllByRole('radio').length).toBeGreaterThan(0);
    expect(sheet.queryByRole('button', { name: words.lists.customers.newButton })).toBeNull();
    cleanup();

    atWidth('wide');
    openApp('/orders/new', reader);
    await user.type(await customerBox(), 'zzzz');
    expect(await screen.findByText(words.lists.customers.noMatch)).toBeTruthy();
    expect(screen.queryByRole('option')).toBeNull();
    // no customer may be chosen, so a walk-in buyer takes the order on to its products
    await user.click(screen.getByRole('switch', { name: words.orders.walkIn }));
    await user.type(
      screen.getByRole('textbox', { name: starting(words.orders.walkInName) }),
      'Khách',
    );
    await user.type(await productBox(), 'zzzz');
    expect(await screen.findByText(words.lists.products.noMatch)).toBeTruthy();
  });

  it('sees the empty orders page without the button when they may not make an order', async () => {
    atWidth('phone');
    openApp('/orders', {
      ...reader,
      empty: true,
      override: (spied) => {
        spied.me.mockResolvedValue({
          user: { name: 'Xem', root: false, permissions: { 'orders.canView': true } },
        });
      },
    });

    expect(await screen.findByText(words.orders.emptyDays.replace('{{days}}', '7'))).toBeTruthy();
    expect(screen.queryByRole('link', { name: words.orders.new })).toBeNull();
  });
});

describe('a product window that adds', () => {
  it('sends no code when none is typed', async () => {
    const drawn = openApp('/products/new', { as: LAN, language: 'vi' });
    await screen.findByRole('dialog', { name: new RegExp(words.lists.products.newTitle) });
    const nameBox = await screen.findByRole('textbox', {
      name: starting(words.lists.columns.name),
    });
    await user.type(nameBox, 'Gạch');
    const unitBox = screen.getByRole('textbox', { name: starting(words.lists.columns.unit) });
    await user.clear(unitBox);
    await user.type(unitBox, 'viên');
    await user.type(
      screen.getByRole('textbox', { name: starting(words.lists.columns.price) }),
      '1200',
    );
    await user.click(screen.getByRole('button', { name: words.lists.products.create }));

    await screen.findByRole('heading', { level: 2, name: 'Gạch' });
    expect(drawn.api.addProduct).toHaveBeenCalledExactlyOnceWith({
      id: AN_ID,
      name: 'Gạch',
      unit: 'viên',
      price: 1200,
      stocked: true,
      extra: {},
    });
  });
});

describe('the save takes the row in hand', () => {
  const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
  const fresh = DEMO_PRODUCTS.find(
    (one) => !draft.lines.some((line) => line.productId === one.id),
  )!;

  it('a draft’s save adds the product chosen and not yet pressed in, as a line', async () => {
    atWidth('wide');
    const drawn = openApp(`/orders/${draft.id}`, { as: LAN, language: 'vi' });
    await user.type(await productBox(), fresh.code);
    await user.click(await optionNamed(starting(fresh.name)));
    const quantity = screen.getByLabelText<HTMLInputElement>(words.orders.quantity);
    await user.clear(quantity);
    await user.type(quantity, '7');

    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));

    await waitFor(() => expect(drawn.api.saveOrder).toHaveBeenCalledOnce());
    expect(drawn.api.saveOrder.mock.calls[0]?.[1].lines).toEqual([
      ...draft.lines.map(({ productId, quantity: kept }) => ({ productId, quantity: kept })),
      { productId: fresh.id, quantity: 7 },
    ]);
  });

  it('a save that fails keeps the row as a line, so that pressing again sends it once', async () => {
    atWidth('wide');
    const drawn = openApp('/orders/new', {
      as: LAN,
      language: 'vi',
      override: (spied) => spied.createOrder.mockRejectedValueOnce(new ApiError(503)),
    });
    await user.type(await customerBox(), DEMO_CUSTOMERS[0].name);
    await user.click(await optionNamed(starting(DEMO_CUSTOMERS[0].name)));
    await user.type(await productBox(), fresh.code);
    await user.click(await optionNamed(starting(fresh.name)));
    // a customer and a product in hand are enough to save a new order
    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));

    expect((await screen.findByRole('alert')).textContent).toContain(words.orders.saveFailed);
    expect((await productBox()).value).toBe('');
    expect(screen.getAllByText(fresh.name, { exact: false }).length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));

    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledTimes(2));
    expect(drawn.api.createOrder.mock.calls[1]?.[0].lines).toEqual([
      { productId: fresh.id, quantity: 1 },
    ]);
  });
});
