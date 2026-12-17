import {
  addDays,
  amountOf,
  dayCopy,
  HELD_COPIES_MAX,
  MADE_DAYS,
  madeOn,
  ORDER_LIST_DAYS,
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
import { openApp, person } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { ApiError } from '../../api';
import { numberOf } from '../../number';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const starting = (word: string) => new RegExp(`^${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const FIRST = DEMO_CUSTOMERS[0].name;
const SECOND = DEMO_CUSTOMERS[1].name;
const PRODUCT = DEMO_PRODUCTS[0].name;
const draftToday = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
const DRIVER = 'Võ Thanh Tùng';

const customerBox = () =>
  screen.findByRole<HTMLInputElement>('combobox', { name: starting(words.orders.customer) });
const productBox = () =>
  screen.findByRole<HTMLInputElement>('combobox', { name: words.orders.product });
/** Chooses the product, then waits for the focus the form moves on to the quantity, so that it does not land in the middle of what is typed next. */
const chooseProduct = async (user: ReturnType<typeof userEvent.setup>) => {
  await choose(user, await productBox(), named(PRODUCT));
  await waitFor(() =>
    expect(document.activeElement).toBe(screen.getByLabelText(words.orders.quantity)),
  );
};
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });

describe('a name typed over the one chosen lets the choice go and keeps what was typed', () => {
  it('customer: emptied and retyped letter by letter, the box reads each letter and the save waits for somebody chosen', async () => {
    const user = userEvent.setup({ delay: null });
    atWidth('phone');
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
    atWidth('phone');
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
    atWidth('phone');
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
                    ({ record }) => record.id !== draftToday.customer.id,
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

  it('a chosen name in the box shows the whole list', async () => {
    const user = userEvent.setup({ delay: null });
    atWidth('phone');
    openApp('/orders/new', { as: 'EMP-0001', language: 'vi' });
    const box = await customerBox();
    await choose(user, box, named(FIRST));
    await user.click(box);

    const list = await screen.findByRole('listbox');
    expect(within(list).getAllByRole('option').length).toBeGreaterThan(2);
  });

  it('product: a name typed over the product in hand lets it go, so "Thêm vào đơn" waits, and the cross still empties the box', async () => {
    const user = userEvent.setup({ delay: null });
    atWidth('phone');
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

  it.each(['phone', 'wide'] as const)(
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
    atWidth('phone');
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
    openApp(`/orders/${draftToday.id}`, { as: 'EMP-0001', language: 'vi' });
    const box = await screen.findByRole<HTMLInputElement>('combobox', {
      name: words.orders.driver,
    });
    await choose(user, box, named(DRIVER));
    expect(button(words.orders.confirmSubmit).disabled).toBe(false);

    await user.type(box, 'a');
    expect(box.value).toBe(`${DRIVER}a`);
    expect(button(words.orders.confirmSubmit).disabled).toBe(true);
  });
});

describe('a product typed and never chosen is not dropped at the save', () => {
  it.each(['phone', 'wide'] as const)(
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

  it('an order changed: the same name closes "Lưu nháp" and "Giao"', async () => {
    const user = userEvent.setup({ delay: null });
    atWidth('wide');
    openApp(`/orders/${draftToday.id}`, { as: 'EMP-0001', language: 'vi' });
    const driver = await screen.findByRole<HTMLInputElement>('combobox', {
      name: words.orders.driver,
    });
    await choose(user, driver, named(DRIVER));
    expect(button(words.orders.confirmSubmit).disabled).toBe(false);

    await user.type(await productBox(), 'Cát vàng');

    expect(button(words.orders.confirmSubmit).disabled).toBe(true);
    expect(button(words.orders.saveDraft).disabled).toBe(true);
  });
});

describe('every box of an order says to choose from the list when it is left with a name typed', () => {
  it('customer: the words come as the box is left, go when the box is emptied or a row is chosen, and a customer the list no longer holds shows none', async () => {
    const user = userEvent.setup({ delay: null });
    atWidth('phone');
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
    openApp(`/orders/${draftToday.id}`, { as: 'EMP-0001', language: 'vi' });
    const box = await screen.findByRole<HTMLInputElement>('combobox', {
      name: words.orders.driver,
    });
    await user.type(box, 'Võ');
    await user.tab();
    expect(screen.getByText(words.lists.pickFromList)).toBeTruthy();
    expect(button(words.orders.confirmSubmit).disabled).toBe(true);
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
    atWidth('phone');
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
    atWidth('phone');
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
  it('waits while a product is in hand and not yet in the list, and says to save first; a quantity alone holds nothing back', async () => {
    const user = userEvent.setup({ delay: null });
    atWidth('wide');
    const drawn = openApp(`/orders/${draftToday.id}`, {
      as: 'EMP-0001',
      language: 'vi',
    });
    const driver = await screen.findByRole<HTMLInputElement>('combobox', {
      name: words.orders.driver,
    });
    await choose(user, driver, named(DRIVER));
    expect(button(words.orders.confirmSubmit).disabled).toBe(false);

    await user.type(screen.getByLabelText(words.orders.quantity), '7');
    expect(button(words.orders.confirmSubmit).disabled).toBe(false);

    await choose(user, await productBox(), named(PRODUCT));
    expect(button(words.orders.confirmSubmit).disabled).toBe(true);
    expect(screen.getByText(words.orders.saveFirst)).toBeTruthy();

    await user.click(button(words.orders.addLine));
    await user.click(button(words.orders.saveDraft));
    await waitFor(() => expect(drawn.api.saveOrder).toHaveBeenCalled());
    // the page is drawn again over the new version, which is its own save: the driver stays chosen
    await waitFor(() =>
      expect(
        screen.getByRole<HTMLInputElement>('combobox', { name: words.orders.driver }).value,
      ).toBe(DRIVER),
    );
    expect(button(words.orders.confirmSubmit).disabled).toBe(false);
  });
});

describe('the quantity box', () => {
  const open = async (language: 'vi' | 'en' = 'vi', width: 'phone' | 'wide' = 'phone') => {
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
      screen.getAllByText(new RegExp(numberOf(amountOf(product.price, 2.5), 'vi'))).length,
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

  it('beside a draft, text that is no quantity closes "Giao" even with no product in hand', async () => {
    const user = userEvent.setup({ delay: null });
    atWidth('wide');
    openApp(`/orders/${draftToday.id}`, { as: 'EMP-0001', language: 'vi' });
    const driver = await screen.findByRole<HTMLInputElement>('combobox', {
      name: words.orders.driver,
    });
    await choose(user, driver, named(DRIVER));
    expect(button(words.orders.confirmSubmit).disabled).toBe(false);

    await user.type(screen.getByLabelText(words.orders.quantity), 'abc');

    expect(button(words.orders.confirmSubmit).disabled).toBe(true);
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
