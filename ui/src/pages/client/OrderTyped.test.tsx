import {
  addDays,
  amountOf,
  customerIdOf,
  dayCopy,
  HELD_COPIES_MAX,
  MADE_DAYS,
  madeOn,
  ORDER_LIST_DAYS,
  type OrderDoc,
} from '@credo/shared';
import {
  DEMO_CUSTOMERS,
  DEMO_DELIVERIES,
  DEMO_ORDERS,
  DEMO_PRODUCTS,
  DEMO_TODAY,
} from '@credo/shared/demo';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { focusManager } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHECK_EVERY_MS } from '../../copies';
import { choose, named } from '../../../tests/choose';
import { daysRead } from '../../../tests/deliveries';
import { pickRow, pressBox, sheetOf } from '../../../tests/pickSheet';
import { openApp, person, type Spied } from '../../../tests/open';
import { changeOrders, orderDocsOn } from '../../../tests/orders';
import { atWidth } from '../../../tests/width';
import { type Api, ApiError } from '../../api';
import { numberOf } from '../../number';
import { DICTIONARIES } from '../../i18n';
import { SLOW } from '../../../tests/wait';

const words = DICTIONARIES.vi;

/** The give window is titled by the act and the order it is for, so its name is read by its start. */
const giveTitle = new RegExp(`^${words.orders.confirm}`);

/** The give window's own press: the page's press under it has the same name, so it is read inside the window. */
const giveSubmit = () =>
  within(screen.getByRole('dialog', { name: giveTitle })).getByRole<HTMLButtonElement>('button', {
    name: words.orders.confirmSubmit,
  });
const starting = (word: string) => new RegExp(`^${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const FIRST = DEMO_CUSTOMERS[0].name;
const SECOND = DEMO_CUSTOMERS[1].name;
const PRODUCT = DEMO_PRODUCTS[0].name;
const draftToday = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
const DRIVER = 'Võ Thanh Tùng';
/** What a company that sets nothing sees on a draft: its one press is the default flow's confirm, "Chốt đơn". */
const NEW = 'Chốt đơn';

const customerBox = () =>
  screen.findByRole<HTMLInputElement>('combobox', { name: starting(words.orders.customer) });
const productBox = () =>
  screen.findByRole<HTMLInputElement>('combobox', { name: words.orders.product });
/** Opens a combobox's list: a click can be lost where the form has just re-rendered (the box found was the one the form drew before the switch), so while no list is open the box is found again and clicked again. */
const openList = (
  user: ReturnType<typeof userEvent.setup>,
  find: () => Promise<HTMLInputElement>,
) =>
  waitFor(
    async () => {
      if (screen.queryByRole('listbox') === null) {
        const box = await find();
        await waitFor(() => expect(box.isConnected).toBe(true));
        await user.click(box);
      }
      return screen.getByRole('listbox');
    },
    { ...SLOW, interval: 1000 },
  );
/** Chooses the product, then waits for the focus the form moves on to the quantity, so that it does not land in the middle of what is typed next. */
const chooseProduct = async (user: ReturnType<typeof userEvent.setup>) => {
  // the products arrive after the list opens, and a whole run's load keeps them past the default second
  // found by its words, not by role and name: under a whole run's load the role query over the opened list outlasts any limit
  const list = await openList(user, productBox);
  await user.click(await within(list).findByText(PRODUCT, {}, SLOW));
  await waitFor(() =>
    expect(document.activeElement).toBe(screen.getByLabelText(words.orders.quantity)),
  );
};
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
/** A draft of a company that runs credo's own press: "Giao đơn này" opens the dialog that asks the driver and the day; the driver's box is in it. */
const driverBox = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole('button', { name: words.orders.confirm }));
  return screen.findByRole<HTMLInputElement>('combobox', { name: words.orders.driver });
};

describe('a name typed over the one chosen lets the choice go and keeps what was typed', () => {
  it('customer: emptied and retyped letter by letter, the box reads each letter and the save waits for somebody chosen', async () => {
    const user = userEvent.setup({ delay: null });
    atWidth('wide');
    openApp('/orders/new', { as: 'EMP-0001', language: 'vi' });
    const box = await customerBox();
    await choose(user, box, named(FIRST));
    await chooseProduct(user);
    expect(button(words.orders.saveDraft).disabled).toBe(false);

    await user.clear(box);
    expect(button(words.orders.saveDraft).disabled).toBe(true);
    let read = '';
    for (const letter of 'Minh Khang') {
      await user.type(box, letter);
      read += letter;
      expect(box.value).toBe(read);
    }
    expect(button(words.orders.saveDraft).disabled).toBe(true);

    // a name chosen again opens the save
    await user.clear(box);
    await choose(user, box, named(SECOND));
    expect(box.value).toBe(SECOND);
    expect(button(words.orders.saveDraft).disabled).toBe(false);
  });

  it('customer: one letter added to the chosen name lets it go too, and the letter taken back does not choose it again', async () => {
    const user = userEvent.setup({ delay: null });
    atWidth('wide');
    openApp('/orders/new', { as: 'EMP-0001', language: 'vi' });
    const box = await customerBox();
    await choose(user, box, named(FIRST));
    await chooseProduct(user);

    await user.type(box, 'x');
    expect(box.value).toBe(`${FIRST}x`);
    expect(button(words.orders.saveDraft).disabled).toBe(true);
    await user.type(box, '{Backspace}');
    expect(box.value).toBe(FIRST);
    expect(button(words.orders.saveDraft).disabled).toBe(true);
    // the list, narrowed to that name, gives it back in one press
    await user.click(await screen.findByRole('option', { name: named(FIRST) }));
    expect(button(words.orders.saveDraft).disabled).toBe(false);
  });

  it('customer: after the box is left, the name typed back chooses nobody', async () => {
    const user = userEvent.setup({ delay: null });
    atWidth('wide');
    openApp('/orders/new', { as: 'EMP-0001', language: 'vi' });
    const box = await customerBox();
    await choose(user, box, named(FIRST));
    await chooseProduct(user);
    await user.click(box);
    await user.type(box, 'x');
    await user.click(screen.getByLabelText(words.orders.quantity));
    expect(button(words.orders.saveDraft).disabled).toBe(true);

    await user.type(box, FIRST);
    expect(button(words.orders.saveDraft).disabled).toBe(true);
  });

  it('customer: a draft whose customer the list no longer holds lets that one go at the first letter typed, and the box left alone lets nothing go', async () => {
    const user = userEvent.setup({ delay: null });
    atWidth('wide');
    openApp(`/orders/${draftToday.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      override: (spied, original) =>
        spied.customersCopy.mockImplementation(async (version) => {
          const read = await original.customersCopy(version);
          return read.changed
            ? {
                ...read,
                data: {
                  ...read.data,
                  records: read.data.records.filter(
                    ({ record }) => record.id !== customerIdOf(draftToday.customer),
                  ),
                },
              }
            : read;
        }),
    });
    const box = await customerBox();
    await user.click(box);
    await user.click(screen.getByLabelText(words.orders.quantity));
    expect(button(words.orders.saveDraft).disabled).toBe(true);
    await user.type(await productBox(), PRODUCT);
    await user.click(await screen.findByRole('option', { name: named(PRODUCT) }));
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText(words.orders.quantity)),
    );
    // nothing typed in the customer's box: the gone customer is still the choice, so the save is open
    expect(button(words.orders.saveDraft).disabled).toBe(false);
    expect(screen.queryByText(words.lists.pickFromList)).toBeNull();

    await user.type(box, 'Minh');
    expect(box.value).toBe('Minh');
    expect(button(words.orders.saveDraft).disabled).toBe(true);
  });

  it.each(['wide', 'phone'] as const)(
    'at %s: a chosen name in the box shows the whole list',
    async (width) => {
      const user = userEvent.setup({ delay: null });
      atWidth(width);
      openApp('/orders/new', { as: 'EMP-0001', language: 'vi' });
      if (width === 'wide') {
        const box = await customerBox();
        await choose(user, box, named(FIRST));
        await user.click(box);
        const list = await screen.findByRole('listbox');
        expect(within(list).getAllByRole('option').length).toBeGreaterThan(2);
        return;
      }
      await pickRow(user, words.orders.customer, named(FIRST));
      await user.click(await pressBox(words.orders.customer));
      const sheet = await sheetOf(words.orders.customer);
      expect(sheet.getAllByRole('radio').length).toBeGreaterThan(2);
    },
  );

  it('product: a name typed over the product in hand lets it go, so "Thêm vào đơn" waits, and the cross still empties the box', async () => {
    const user = userEvent.setup({ delay: null });
    atWidth('wide');
    openApp('/orders/new', { as: 'EMP-0001', language: 'vi' });
    await choose(user, await customerBox(), named(FIRST));
    const box = await productBox();
    await chooseProduct(user);
    expect(button(words.orders.addLine).disabled).toBe(false);

    await user.clear(box);
    await user.type(box, 'Cát vàng');
    expect(box.value).toBe('Cát vàng');
    expect(button(words.orders.addLine).disabled).toBe(true);

    await user.clear(box);
    await choose(user, box, named(PRODUCT));
    expect(button(words.orders.addLine).disabled).toBe(false);
    // the cross of the box: the library's close button, which carries no name
    await user.click(box.closest('.mantine-InputWrapper-root')!.querySelector('button')!);
    expect(box.value).toBe('');
    expect(button(words.orders.addLine).disabled).toBe(true);
  });

  it.each(['rows', 'wide'] as const)(
    'product: a name typed over a shorter one chooses nothing by itself, and the quantity is kept (%s)',
    async (width) => {
      const user = userEvent.setup({ delay: null });
      atWidth(width);
      openApp('/orders/new', { as: 'EMP-0001', language: 'vi' });
      await choose(user, await customerBox(), named(FIRST));
      const box = await productBox();
      await choose(user, box, named(PRODUCT));
      const quantity = await waitFor(() => {
        const found = screen.getByLabelText<HTMLInputElement>(words.orders.quantity);
        expect(document.activeElement).toBe(found);
        return found;
      });
      await user.type(quantity, '5');
      const longer = `${PRODUCT} 21`;

      for (const empty of ['hand', 'cross'] as const) {
        if (empty === 'hand') {
          await user.click(box);
          await user.keyboard('{Backspace}'.repeat(PRODUCT.length));
        } else {
          await user.clear(box);
          await choose(user, box, named(PRODUCT));
          await waitFor(() => expect(document.activeElement).toBe(quantity));
          await user.click(box.closest('.mantine-InputWrapper-root')!.querySelector('button')!);
        }
        expect(box.value).toBe('');
        await user.type(box, longer);
        expect(box.value).toBe(longer);
        expect(button(words.orders.addLine).disabled).toBe(true);
        expect(quantity.value).toBe('5');
      }
      // backspace held down over the box leaves the quantity as it was
      await user.keyboard('{Backspace}'.repeat(3));
      expect(quantity.value).toBe('5');
    },
  );

  it('product: the focus goes on to the quantity after a product is chosen', async () => {
    const user = userEvent.setup({ delay: null });
    atWidth('wide');
    openApp('/orders/new', { as: 'EMP-0001', language: 'vi' });
    await choose(user, await customerBox(), named(FIRST));
    await choose(user, await productBox(), named(PRODUCT));

    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText(words.orders.quantity)),
    );
  });

  it('driver: a name typed over the driver chosen lets it go, so "Giao" waits', async () => {
    const user = userEvent.setup({ delay: null });
    atWidth('wide');
    openApp(`/orders/${draftToday.id}`, { as: 'EMP-0001', language: 'vi', confirmed: true });
    const box = await driverBox(user);
    await choose(user, box, named(DRIVER));
    expect(giveSubmit().disabled).toBe(false);

    await user.type(box, 'a');
    expect(box.value).toBe(`${DRIVER}a`);
    expect(giveSubmit().disabled).toBe(true);
  });
});

describe('a product typed and never chosen is not dropped at the save', () => {
  it.each(['rows', 'wide'] as const)(
    'a new order with a line: a second name typed and not chosen closes "Lưu nháp", says so once the box is left, and an empty box leaves the save open (%s)',
    async (width) => {
      const user = userEvent.setup({ delay: null });
      atWidth(width);
      openApp('/orders/new', { as: 'EMP-0001', language: 'vi' });
      await choose(user, await customerBox(), named(FIRST));
      await chooseProduct(user);
      await user.click(button(words.orders.addLine));
      expect(button(words.orders.saveDraft).disabled).toBe(false);

      const box = await productBox();
      await user.type(box, 'Cát vàng');
      expect(button(words.orders.saveDraft).disabled).toBe(true);
      await user.tab();
      expect(screen.getByText(words.lists.pickFromList)).toBeTruthy();
      expect(button(words.orders.saveDraft).disabled).toBe(true);

      await user.clear(box);
      expect(screen.queryByText(words.lists.pickFromList)).toBeNull();
      expect(button(words.orders.saveDraft).disabled).toBe(false);
    },
  );

  it('an order changed: the same name closes "Lưu nháp" and the confirm', async () => {
    const user = userEvent.setup({ delay: null });
    atWidth('wide');
    openApp(`/orders/${draftToday.id}`, { as: 'EMP-0001', language: 'vi' });
    expect((await screen.findByRole<HTMLButtonElement>('button', { name: NEW })).disabled).toBe(
      false,
    );

    await user.type(await productBox(), 'Cát vàng');

    expect(button(NEW).disabled).toBe(true);
    expect(button(words.orders.saveDraft).disabled).toBe(true);
  });
});

describe('every box of an order says to choose from the list when it is left with a name typed', () => {
  it('customer: the words come as the box is left, go when the box is emptied or a row is chosen, and a customer the list no longer holds shows none', async () => {
    const user = userEvent.setup({ delay: null });
    atWidth('wide');
    openApp('/orders/new', { as: 'EMP-0001', language: 'vi' });
    const box = await customerBox();
    await user.type(box, 'Hưng');
    expect(screen.queryByText(words.lists.pickFromList)).toBeNull();
    await user.tab();
    expect(screen.getByText(words.lists.pickFromList)).toBeTruthy();
    expect(box.value).toBe('Hưng');

    await user.clear(box);
    expect(screen.queryByText(words.lists.pickFromList)).toBeNull();
    await user.type(box, 'Hưng');
    await user.tab();
    expect(screen.getByText(words.lists.pickFromList)).toBeTruthy();
    await choose(user, box, named(FIRST));
    expect(screen.queryByText(words.lists.pickFromList)).toBeNull();
    await user.tab();
    expect(screen.queryByText(words.lists.pickFromList)).toBeNull();
  });

  it('driver: a name typed and left says it too, and "Giao" waits', async () => {
    const user = userEvent.setup({ delay: null });
    atWidth('wide');
    openApp(`/orders/${draftToday.id}`, { as: 'EMP-0001', language: 'vi', confirmed: true });
    const box = await driverBox(user);
    await user.type(box, 'Võ');
    await user.tab();
    expect(screen.getByText(words.lists.pickFromList)).toBeTruthy();
    expect(giveSubmit().disabled).toBe(true);
  });
});

describe('a window closed before its answer chooses nothing', () => {
  const gate = () => {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    return { held, release };
  };

  afterEach(() => vi.useRealTimers());

  it('customer: the added one is in the list, the chosen one stays and the focus is not moved', async () => {
    const user = userEvent.setup({ delay: null });
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 1 });
    atWidth('wide');
    const slow = gate();
    openApp('/orders/new', {
      as: 'EMP-0001',
      language: 'vi',
      override: (spied, original) =>
        spied.addCustomer.mockImplementation(async (request) => {
          await slow.held;
          return original.addCustomer(request);
        }),
    });
    const box = await customerBox();
    await user.type(box, 'Minh Khang');
    await user.click(
      await within(await screen.findByRole('listbox')).findByRole('option', {
        name: words.lists.addTyped.replace('{{name}}', 'Minh Khang'),
      }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: words.lists.customers.create }));
    await user.click(dialog.getByRole('button', { name: words.parts.cancel }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.clear(box);
    await choose(user, box, named(FIRST));
    const quantity = screen.getByLabelText<HTMLInputElement>(words.orders.quantity);
    await user.click(quantity);

    act(() => slow.release());
    await act(() => vi.advanceTimersByTimeAsync(150));

    expect(box.value).toBe(FIRST);
    expect(document.activeElement).toBe(quantity);
    await choose(user, box, named('Minh Khang'));
    expect(box.value).toBe('Minh Khang');
  });

  it('product: the added one is in the list, the product in hand stays', async () => {
    const user = userEvent.setup({ delay: null });
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 1 });
    atWidth('wide');
    const slow = gate();
    openApp('/orders/new', {
      as: 'EMP-0001',
      language: 'vi',
      override: (spied, original) =>
        spied.addProduct.mockImplementation(async (request) => {
          await slow.held;
          return original.addProduct(request);
        }),
    });
    await choose(user, await customerBox(), named(FIRST));
    const box = await productBox();
    await user.type(box, 'Cát vàng');
    await user.click(
      await within(await screen.findByRole('listbox')).findByRole('option', {
        name: words.lists.addTyped.replace('{{name}}', 'Cát vàng'),
      }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(
      dialog.getByRole('textbox', { name: starting(words.lists.columns.price) }),
      '1000',
    );
    await user.click(dialog.getByRole('button', { name: words.lists.products.create }));
    await user.click(dialog.getByRole('button', { name: words.parts.cancel }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.clear(box);
    await choose(user, box, named(PRODUCT));

    act(() => slow.release());
    await act(() => vi.advanceTimersByTimeAsync(150));

    expect(box.value).toBe(PRODUCT);
    await choose(user, box, named('Cát vàng'));
    expect(box.value).toBe('Cát vàng');
  });
});

describe('"Giao" beside a draft', () => {
  it('waits (its confirm) while a product is in hand and not yet in the list, or a quantity is typed, and says to save first', async () => {
    const user = userEvent.setup({ delay: null });
    atWidth('wide');
    const drawn = openApp(`/orders/${draftToday.id}`, {
      as: 'EMP-0001',
      language: 'vi',
    });
    expect((await screen.findByRole<HTMLButtonElement>('button', { name: NEW })).disabled).toBe(
      false,
    );

    // the status row waits for whatever the add row holds, a quantity alone included (the page's `typed` counts the add row)
    await user.type(await screen.findByLabelText(words.orders.quantity), '7');
    expect(button(NEW).disabled).toBe(true);
    expect(screen.getByText(words.orders.saveFirst)).toBeTruthy();

    await choose(user, await productBox(), named(PRODUCT));
    expect(button(NEW).disabled).toBe(true);
    expect(screen.getByText(words.orders.saveFirst)).toBeTruthy();

    await user.click(button(words.orders.addLine));
    await user.click(button(words.orders.saveDraft));
    await waitFor(() => expect(drawn.api.saveOrder).toHaveBeenCalled());
    // the page is drawn again over the new version, which is its own save: the confirm is open again
    await waitFor(() => expect(button(NEW).disabled).toBe(false));
  });
});

describe('the quantity box', () => {
  const open = async (language: 'vi' | 'en' = 'vi', width: 'phone' | 'wide' = 'wide') => {
    const user = userEvent.setup({ delay: null });
    atWidth(width);
    const drawn = openApp('/orders/new', { as: 'EMP-0001', language });
    const text = DICTIONARIES[language];
    await screen.findByLabelText(text.orders.quantity);
    const quantity = () => screen.getByLabelText<HTMLInputElement>(text.orders.quantity);
    const add = () => screen.getByRole<HTMLButtonElement>('button', { name: text.orders.addLine });
    return { user, drawn, text, quantity, add };
  };

  it.each(['/orders/new', `/orders/${draftToday.id}`])(
    'the lines of the products to choose from are made once for the list, not at a key typed (%s)',
    async (path) => {
      let made = 0;
      const user = userEvent.setup({ delay: null });
      atWidth('wide');
      // a product no line of the draft names: its price is read only to make its line in the box's list
      const other = DEMO_PRODUCTS.find(
        ({ id }) => !draftToday.lines.some((line) => line.productId === id),
      )!;
      openApp(path, {
        as: 'EMP-0001',
        language: 'vi',
        override: (spied, original) => {
          spied.productsCopy.mockImplementation(async (...sent) => {
            const reply = await original.productsCopy(...sent);
            const found =
              reply.changed && reply.data.records.find((one) => one.record.id === other.id);
            if (found) {
              const price = () => {
                made += 1;
                return other.price;
              };
              Object.defineProperty(found.record, 'price', { enumerable: true, get: price });
            }
            return reply;
          });
        },
      });
      const quantity = await screen.findByLabelText<HTMLInputElement>(words.orders.quantity);
      expect(made).toBeGreaterThan(0);
      made = 0;

      await user.type(quantity, '2500');

      expect(quantity.value).toBe('2500');
      expect(made).toBe(0);
    },
  );

  it('keeps "05" as typed while the box has the focus and writes 5 as it is left', async () => {
    const { user, quantity } = await open();

    await user.type(quantity(), '05');
    expect(quantity().value).toBe('05');
    await user.tab();

    expect(quantity().value).toBe('5');
  });

  it('a part typed with the keyboard is a line of that part: 2,5 times the price, the amount rounded to whole đồng', async () => {
    const { user, drawn, quantity, add } = await open();
    await choose(user, await customerBox(), named(FIRST));
    await chooseProduct(user);

    await user.keyboard('2,5');
    expect(quantity().value).toBe('2,5');
    expect(add().disabled).toBe(false);
    await user.click(add());

    const product = DEMO_PRODUCTS[0];
    expect(quantity().value).toBe('');
    expect(
      screen.getAllByText(new RegExp(numberOf(amountOf(product.price!, 2.5), 'vi'))).length,
    ).toBeGreaterThan(0);
    await user.click(button(words.orders.saveDraft));
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    expect(drawn.api.createOrder).toHaveBeenCalledWith(
      expect.objectContaining({ lines: [{ productId: product.id, quantity: 2.5 }] }),
    );
  });

  it('the point of a phone’s number keys is a decimal mark; as the box is left "2.5" is written "2,5" and "1250" is "1.250"', async () => {
    const { user, quantity } = await open();

    await user.type(quantity(), '2.5');
    expect(quantity().value).toBe('2.5');
    await user.tab();
    expect(quantity().value).toBe('2,5');

    await user.clear(quantity());
    await user.type(quantity(), '1250');
    await user.tab();
    expect(quantity().value).toBe('1250');
  });

  it.each([
    ['vi' as const, '2,5', '1250,5'],
    ['en' as const, '2.5', '1250.5'],
  ])(
    'holds no thousands mark once left, so a key back or a zero more keeps its figures (%s)',
    async (language, part, long) => {
      const { user, quantity } = await open(language);
      const retype = async (typed: string, then: string) => {
        await user.clear(quantity());
        await user.type(quantity(), typed);
        await user.tab();
        await user.click(quantity());
        await user.keyboard(then);
        return quantity().value;
      };

      expect(await retype('1000', '{Backspace}')).toBe('100');
      expect(await retype('1000', '0')).toBe('10000');
      expect(await retype('1500', '{Backspace}')).toBe('150');
      await user.clear(quantity());
      await user.type(quantity(), language === 'vi' ? '1.250' : '1,250');
      await user.tab();
      expect(quantity().value).toBe('1250');
      await user.clear(quantity());
      await user.type(quantity(), part);
      await user.tab();
      expect(quantity().value).toBe(part);
      await user.clear(quantity());
      await user.type(quantity(), long);
      await user.tab();
      expect(quantity().value).toBe(long);
    },
  );

  it('two parts of one product are one line, added in thousandths: 0,1 and 0,2 are 0,3', async () => {
    const { user, drawn, add } = await open();
    await choose(user, await customerBox(), named(FIRST));
    for (const typed of ['0,1', '0,2']) {
      await chooseProduct(user);
      await user.keyboard(typed);
      await user.click(add());
    }
    await user.click(button(words.orders.saveDraft));
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    expect(drawn.api.createOrder).toHaveBeenCalledWith(
      expect.objectContaining({ lines: [{ productId: DEMO_PRODUCTS[0].id, quantity: 0.3 }] }),
    );
  });

  it('"2," counts as 2 with no error while she types on to "2,5"', async () => {
    const { user, quantity, add } = await open();
    await chooseProduct(user);

    await user.keyboard('2,');

    expect(add().disabled).toBe(false);
    expect(screen.queryByText(words.orders.quantityBad)).toBeNull();
    await user.keyboard('5');
    expect(quantity().value).toBe('2,5');
  });

  it('text that is no quantity closes "Thêm vào đơn", "Lưu nháp" and the steps, and says so once the box is left, not while it is typed', async () => {
    const { user, quantity, add } = await open('vi', 'wide');
    await choose(user, await customerBox(), named(FIRST));
    await chooseProduct(user);

    await user.keyboard('1,2345');
    expect(add().disabled).toBe(true);
    expect(button(words.orders.saveDraft).disabled).toBe(true);
    expect(screen.queryByText(words.orders.quantityBad)).toBeNull();

    await user.tab();
    expect(screen.getByText(words.orders.quantityBad)).toBeTruthy();
    expect(quantity().value).toBe('1,2345');
    await user.click(quantity());
    expect(screen.queryByText(words.orders.quantityBad)).toBeNull();
    await user.clear(quantity());
    await user.type(quantity(), '0');
    await user.tab();
    expect(screen.getByText(words.orders.quantityBad)).toBeTruthy();
    await user.clear(quantity());
    await user.type(quantity(), '-2');
    expect(add().disabled).toBe(true);
    await user.clear(quantity());
    await user.type(quantity(), '3');
    expect(add().disabled).toBe(false);
  });

  it('beside a draft, text that is no quantity closes the confirm even with no product in hand', async () => {
    const user = userEvent.setup({ delay: null });
    atWidth('wide');
    openApp(`/orders/${draftToday.id}`, { as: 'EMP-0001', language: 'vi' });
    expect((await screen.findByRole<HTMLButtonElement>('button', { name: NEW })).disabled).toBe(
      false,
    );

    await user.type(await screen.findByLabelText(words.orders.quantity), 'abc');

    expect(button(NEW).disabled).toBe(true);
  });

  it('is read in English by its own point: "2.5" is 2.5, "1,250" is 1250, "2,5" is 2.5 as well; its error is in English', async () => {
    const { user, text, quantity } = await open('en');

    await user.type(quantity(), '1,250');
    await user.tab();
    expect(quantity().value).toBe('1250');
    await user.clear(quantity());
    await user.type(quantity(), '2,5');
    await user.tab();
    expect(quantity().value).toBe('2.5');
    await user.clear(quantity());
    await user.type(quantity(), '2.5.5');
    await user.tab();
    expect(screen.getByText(text.orders.quantityBad)).toBeTruthy();
  });
});

const sentToday = DEMO_ORDERS.find((one) => one.request?.day === DEMO_TODAY)!;
const walkInBuyer = (doc: OrderDoc): OrderDoc => ({
  ...doc,
  record: {
    ...doc.record,
    customer: {
      walkIn: true,
      name: 'Anh Bảy',
      extra: { phone: '0909123456', address: '12 Lê Lợi', mapUrl: 'https://maps.app.goo.gl/abc' },
    },
  },
});
const nameBox = () =>
  screen.getByRole<HTMLInputElement>('textbox', { name: starting(words.orders.walkInName) });
/** The switch on: the form moves the focus to the buyer's name a moment later (60 ms), and that blur closes a list opened meanwhile, so the next step waits for it. */
const walkInOn = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole('switch', { name: words.orders.walkIn }));
  await waitFor(() => expect(document.activeElement).toBe(nameBox()));
};

describe('the lines of the form', () => {
  afterEach(() => vi.useRealTimers());

  const dropProduct = (id: string) => (spied: Spied, original: Api) =>
    spied.productsCopy.mockImplementation(async (version) => {
      const read = await original.productsCopy(version);
      return read.changed
        ? {
            ...read,
            data: {
              ...read.data,
              records: read.data.records.filter(({ record }) => record.id !== id),
            },
          }
        : read;
    });

  it('add a product twice as one line, its quantity grown, beside another line that stays as it was', async () => {
    const user = userEvent.setup({ delay: null });
    atWidth('wide');
    const drawn = openApp('/orders/new', { as: 'EMP-0001', language: 'vi' });
    await choose(user, await customerBox(), named(FIRST));
    const other = DEMO_PRODUCTS[1];
    for (const [name, typed] of [
      [PRODUCT, '2'],
      [other.name, '3'],
      [PRODUCT, '4'],
    ] as const) {
      await choose(user, await productBox(), named(name));
      await waitFor(() =>
        expect(document.activeElement).toBe(screen.getByLabelText(words.orders.quantity)),
      );
      await user.keyboard(typed);
      await user.click(button(words.orders.addLine));
    }

    await user.click(button(words.orders.saveDraft));

    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    expect(drawn.api.createOrder.mock.calls[0]?.[0].lines).toEqual([
      { productId: DEMO_PRODUCTS[0].id, quantity: 6 },
      { productId: other.id, quantity: 3 },
    ]);
  });

  it('draw a line whose product the list no longer holds from the line as it was saved, noted, taken off by its removal and in no total', async () => {
    const user = userEvent.setup({ delay: null });
    atWidth('wide');
    const gone = draftToday.lines[0];
    openApp(`/orders/${draftToday.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      override: dropProduct(gone.productId),
    });

    expect(
      await screen.findByText(words.orders.productGone.replace('{{code}}', gone.code)),
    ).toBeTruthy();
    await user.click(
      screen.getByRole('button', { name: words.orders.removeLine.replace('{{name}}', gone.name) }),
    );

    expect(screen.queryByText(words.orders.productGone.replace('{{code}}', gone.code))).toBeNull();
    expect(button(words.orders.saveDraft).disabled).toBe(true);
  });

  it('says the page could not be read where a list fails, and reads both again at "Thử lại"', async () => {
    atWidth('wide');
    openApp('/orders/new', {
      as: 'EMP-0001',
      language: 'vi',
      override: (spied) => spied.customersCopy.mockRejectedValueOnce(new ApiError(503)),
    });

    await userEvent.click(await screen.findByRole('button', { name: words.common.retry }));

    expect(await customerBox()).toBeTruthy();
  });

  it('follow a newer order that is what was typed itself, the save closed with nothing left to save', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    atWidth('wide');
    const drawn = openApp(`/orders/${draftToday.id}`, { as: 'EMP-0001', language: 'vi' });
    const box = await customerBox();
    const [other] = DEMO_CUSTOMERS.filter((one) => one.id !== customerIdOf(draftToday.customer));
    await choose(userEvent.setup({ delay: null }), box, named(other.name));
    expect(button(words.orders.saveDraft).disabled).toBe(false);
    // someone else saves the same change from another device: the copy moves, and holds what was typed
    const [saved] = await orderDocsOn(drawn.api, DEMO_TODAY).then((docs) =>
      docs.filter(({ record }) => record.id === draftToday.id),
    );
    await drawn.api.saveOrder(draftToday.id, {
      version: saved.v,
      customerId: other.id,
      lines: saved.record.lines.map(({ productId, quantity }) => ({ productId, quantity })),
      extra: saved.record.extra,
    });

    vi.setSystemTime(Date.now() + CHECK_EVERY_MS + 1000);
    act(() => focusManager.setFocused(false));
    act(() => focusManager.setFocused(true));

    await waitFor(() => expect(button(words.orders.saveDraft).disabled).toBe(true));
    expect((await customerBox()).value).toBe(other.name);
    vi.useRealTimers();
  });
});

describe('a walk-in buyer takes the customer’s place', () => {
  it('swaps the customer box for the buyer’s boxes, keeps what was typed through the switch, and waits for a name, a phone and a map link that are right', async () => {
    const user = userEvent.setup({ delay: null });
    atWidth('wide');
    const drawn = openApp('/orders/new', { as: 'EMP-0001', language: 'vi' });
    await walkInOn(user);
    await chooseProduct(user);
    expect(screen.queryByRole('combobox', { name: starting(words.orders.customer) })).toBeNull();
    // no name yet
    expect(button(words.orders.saveDraft).disabled).toBe(true);

    await user.type(nameBox(), 'Anh Bảy');
    expect(button(words.orders.saveDraft).disabled).toBe(false);
    const phone = screen.getByRole('textbox', { name: starting(words.lists.columns.phone) });
    await user.type(phone, '123');
    expect(button(words.orders.saveDraft).disabled).toBe(true);
    await user.clear(phone);
    await user.type(phone, '0909123456');
    await user.type(
      screen.getByRole('textbox', { name: starting(words.lists.columns.address) }),
      '12 Lê Lợi',
    );
    await user.click(screen.getByRole('button', { name: words.places.addLink }));
    const link = screen.getByRole('textbox', { name: starting(words.places.link) });
    await user.type(link, 'https://example.com/x');
    expect(button(words.orders.saveDraft).disabled).toBe(true);
    expect(screen.getByText(words.places.invalid)).toBeTruthy();
    await user.clear(link);
    await user.type(link, 'https://maps.app.goo.gl/abc');
    expect(button(words.orders.saveDraft).disabled).toBe(false);

    // the switch off gives the customer box back and waits for somebody; on again, the buyer is as typed
    await user.click(screen.getByRole('switch', { name: words.orders.walkIn }));
    expect(await customerBox()).toBeTruthy();
    expect(button(words.orders.saveDraft).disabled).toBe(true);
    await user.click(screen.getByRole('switch', { name: words.orders.walkIn }));
    expect(nameBox().value).toBe('Anh Bảy');

    await user.click(button(words.orders.saveDraft));
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    expect(drawn.api.createOrder.mock.calls[0]?.[0]).toMatchObject({
      walkIn: {
        name: 'Anh Bảy',
        phone: '0909123456',
        address: '12 Lê Lợi',
        mapUrl: 'https://maps.app.goo.gl/abc',
      },
    });
  }, 30_000);

  it('holds the save for a map link with no address beside it, and sends the name alone where nothing else is typed', async () => {
    const user = userEvent.setup({ delay: null });
    atWidth('wide');
    const drawn = openApp('/orders/new', { as: 'EMP-0001', language: 'vi' });
    await walkInOn(user);
    await chooseProduct(user);
    await user.type(nameBox(), 'Chị Tám');
    await user.click(screen.getByRole('button', { name: words.places.addLink }));
    await user.type(
      screen.getByRole('textbox', { name: starting(words.places.link) }),
      'https://maps.app.goo.gl/abc',
    );

    await user.click(button(words.orders.saveDraft));

    expect(await screen.findByText(words.places.needsAddress)).toBeTruthy();
    expect(drawn.api.createOrder).not.toHaveBeenCalled();
    await user.clear(screen.getByRole('textbox', { name: starting(words.places.link) }));
    await user.click(button(words.orders.saveDraft));

    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    expect(drawn.api.createOrder.mock.calls[0]?.[0].walkIn).toEqual({ name: 'Chị Tám' });
  }, 30_000);

  it('is read back from a draft whose buyer is one: the boxes hold them, the save waits for a change, and a change is sent whole', async () => {
    const user = userEvent.setup({ delay: null });
    atWidth('wide');
    const drawn = openApp(`/orders/${draftToday.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      override: (spied, original) => changeOrders(spied, original, walkInBuyer),
    });
    await screen.findByRole('switch', { name: words.orders.walkIn });
    expect(nameBox().value).toBe('Anh Bảy');
    expect(button(words.orders.saveDraft).disabled).toBe(true);

    for (const label of [words.orders.walkInName, words.lists.columns.address]) {
      const box = screen.getByRole<HTMLInputElement>('textbox', { name: starting(label) });
      await user.type(box, 'x');
      expect(button(words.orders.saveDraft).disabled, label).toBe(false);
      await user.type(box, '{Backspace}');
      expect(button(words.orders.saveDraft).disabled, label).toBe(true);
    }
    // a phone typed over is read as typed: another number is a change, one that is no number waits
    const phone = screen.getByRole<HTMLInputElement>('textbox', {
      name: starting(words.lists.columns.phone),
    });
    await user.clear(phone);
    await user.type(phone, '123');
    expect(button(words.orders.saveDraft).disabled).toBe(true);
    await user.clear(phone);
    await user.type(phone, '0909123456');
    expect(button(words.orders.saveDraft).disabled).toBe(true);
    await user.type(nameBox(), ' hai');
    await user.click(button(words.orders.saveDraft));

    await waitFor(() => expect(drawn.api.saveOrder).toHaveBeenCalledOnce());
    expect(drawn.api.saveOrder.mock.calls[0]?.[1]).toMatchObject({
      walkIn: {
        name: 'Anh Bảy hai',
        phone: '0909123456',
        address: '12 Lê Lợi',
        mapUrl: 'https://maps.app.goo.gl/abc',
      },
    });
  });
});

describe('a copy of an order', () => {
  it('starts with the original’s customer and lines alone, says where it came from and sends it with the save', async () => {
    const user = userEvent.setup({ delay: null });
    atWidth('wide');
    const drawn = openApp(`/orders/new?copy=${encodeURIComponent(sentToday.id)}`, {
      as: 'EMP-0001',
      language: 'vi',
    });

    expect(
      await screen.findByText(words.orders.copiedFrom.replace('{{number}}', sentToday.number)),
    ).toBeTruthy();
    expect((await customerBox()).value).toBe(sentToday.customer.name);
    expect(screen.getAllByText(sentToday.lines[0].name, { exact: false }).length).toBeGreaterThan(
      0,
    );
    expect(
      screen.queryByText(words.orders.copyLeftOut.split('{{')[0], { exact: false }),
    ).toBeNull();
    // a copy is a change to save, though nothing was typed
    expect(button(words.orders.saveDraft).disabled).toBe(false);

    await user.click(button(words.orders.saveDraft));

    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    const sent = drawn.api.createOrder.mock.calls[0]?.[0];
    expect(sent).toMatchObject({
      copiedFrom: sentToday.id,
      customerId: customerIdOf(sentToday.customer),
      lines: sentToday.lines.map(({ productId, quantity }) => ({ productId, quantity })),
    });
    expect(sent).not.toHaveProperty('note');
  });

  it('leaves out the lines whose product is gone and the customer who is gone, and says how many', async () => {
    const user = userEvent.setup({ delay: null });
    atWidth('wide');
    const gone = sentToday.lines[0].productId;
    openApp(`/orders/new?copy=${encodeURIComponent(sentToday.id)}`, {
      as: 'EMP-0001',
      language: 'vi',
      override: (spied, original) => {
        spied.productsCopy.mockImplementation(async (version) => {
          const read = await original.productsCopy(version);
          return read.changed
            ? {
                ...read,
                data: {
                  ...read.data,
                  records: read.data.records.filter(({ record }) => record.id !== gone),
                },
              }
            : read;
        });
        spied.customersCopy.mockImplementation(async (version) => {
          const read = await original.customersCopy(version);
          return read.changed
            ? {
                ...read,
                data: {
                  ...read.data,
                  records: read.data.records.filter(
                    ({ record }) => record.id !== customerIdOf(sentToday.customer),
                  ),
                },
              }
            : read;
        });
      },
    });

    expect(
      await screen.findByText(words.orders.copyLeftOut.replace('{{count}}', '1')),
    ).toBeTruthy();
    // nobody is chosen: the save waits for a customer
    expect((await customerBox()).value).toBe('');
    expect(button(words.orders.saveDraft).disabled).toBe(true);
    await choose(user, await customerBox(), named(FIRST));
    await chooseProduct(user);
    expect(button(words.orders.saveDraft).disabled).toBe(false);
  });

  it('from 768, takes the copied note off with another customer and puts it back', async () => {
    const user = userEvent.setup({ delay: null });
    atWidth('wide');
    openApp(`/orders/new?copy=${encodeURIComponent(sentToday.id)}`, {
      as: 'EMP-0001',
      language: 'vi',
      override: (spied, original) =>
        changeOrders(spied, original, (order) => ({
          ...order,
          record: { ...order.record, note: 'Gói kỹ' },
        })),
    });
    const note = () =>
      screen.getByRole<HTMLTextAreaElement>('textbox', { name: words.orders.note });
    const other = [FIRST, SECOND].find((name) => name !== sentToday.customer.name)!;

    await screen.findByText(words.orders.copiedFrom.replace('{{number}}', sentToday.number));
    expect(note().value).toBe('Gói kỹ');
    await choose(user, await customerBox(), named(other));
    expect(note().value).toBe('');
    await choose(user, await customerBox(), named(sentToday.customer.name));
    expect(note().value).toBe('Gói kỹ');
  });

  it('starts with the walk-in buyer of a walk-in order, boxes filled, the switch on', async () => {
    atWidth('wide');
    openApp(`/orders/new?copy=${encodeURIComponent(sentToday.id)}`, {
      as: 'EMP-0001',
      language: 'vi',
      override: (spied, original) => changeOrders(spied, original, walkInBuyer),
    });

    await screen.findByText(words.orders.copiedFrom.replace('{{number}}', sentToday.number));
    expect(nameBox().value).toBe('Anh Bảy');
    expect(
      screen.getByRole<HTMLInputElement>('switch', { name: words.orders.walkIn }).checked,
    ).toBe(true);
  });
});

describe('"Cần bạn giao"', () => {
  const driver = person('EMP-0005');
  const first = driver.permissions;
  beforeEach(() => {
    driver.permissions = { 'orders.canView': true, 'deliveries.canView': true };
  });
  afterEach(() => {
    driver.permissions = first;
  });

  /** He leaves the app and comes back a minute and more later. */
  const back = () => {
    vi.setSystemTime(Date.now() + CHECK_EVERY_MS + 1000);
    act(() => focusManager.setFocused(false));
    act(() => focusManager.setFocused(true));
  };
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  const list = () =>
    screen.findByRole('region', { name: new RegExp(`^${words.myDeliveries.toDo}`) });

  it('is asked about when he comes back to the app a minute or more later, in one call: the lists, the last days and the older made-days that still hold a waiting delivery, never more than a call may name', async () => {
    atWidth('phone');
    const drawn = openApp('/orders', { as: 'EMP-0005', language: 'vi' });
    await list();
    // his waiting requests come from all 90 days, five at a time
    await waitFor(() => expect(new Set(daysRead(drawn.api)).size).toBe(MADE_DAYS));
    const read = daysRead(drawn.api);
    expect(read).toHaveLength(MADE_DAYS);

    back();

    await waitFor(() => expect(drawn.api.checkCopies).toHaveBeenCalledOnce());
    const names = Object.keys(drawn.api.checkCopies.mock.calls[0][0]);
    expect(names.length).toBeLessThanOrEqual(HELD_COPIES_MAX);
    const days = names.filter((name) => name.startsWith('deliveries/'));
    const week = addDays(DEMO_TODAY, 1 - ORDER_LIST_DAYS);
    // the made-days of the last week, and the older ones that hold a request still waiting
    const waitingOlder = DEMO_DELIVERIES.filter((one) => one.state === 'waiting')
      .map((one) => madeOn(one.id)!)
      .filter((made) => made < week && read.includes(made));
    expect(days.sort()).toEqual(
      [...read.filter((made) => made >= week), ...waitingOlder]
        .map((made) => dayCopy('deliveries', made))
        .sort(),
    );
    expect(new Set(days).size).toBe(days.length);
    expect(daysRead(drawn.api)).toEqual(read);
  });

  it('keeps the deliveries drawn when the ask on coming back fails, with the line above them; "Thử lại" reads again and the line goes', async () => {
    atWidth('phone');
    openApp('/orders', {
      as: 'EMP-0005',
      language: 'vi',
      override: (spied) => spied.checkCopies.mockRejectedValueOnce(new ApiError(503)),
    });
    await list();

    back();

    expect(await screen.findByText(words.common.loadFailed)).toBeTruthy();
    await list();
    await userEvent.click(screen.getByRole('button', { name: words.common.retry }));
    await waitFor(() => expect(screen.queryByText(words.common.loadFailed)).toBeNull());
    await list();
  });

  it('says in one line that it could not be read, with "Thử lại", which reads again', async () => {
    atWidth('phone');
    let down = true;
    openApp('/orders', {
      as: 'EMP-0005',
      language: 'vi',
      override: (spied, original) =>
        spied.deliveriesCopy.mockImplementation((...asked) =>
          down ? Promise.reject(new ApiError(503)) : original.deliveriesCopy(...asked),
        ),
    });

    expect(await screen.findByText(words.common.loadFailed)).toBeTruthy();
    down = false;
    await userEvent.click(screen.getByRole('button', { name: words.common.retry }));
    await waitFor(() => expect(screen.queryByText(words.common.loadFailed)).toBeNull());
    await list();
  });
});
