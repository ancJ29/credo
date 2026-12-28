import {
  DEMO_CUSTOMERS,
  DEMO_NEXT_ORDER_NUMBER,
  DEMO_PRODUCTS,
  DEMO_TODAY,
} from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router';
import { describe, expect, it } from 'vitest';
import { choose } from '../../../tests/choose';
import { openApp, type Spied } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { type Api, ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const starting = (word: string) => new RegExp(`^${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);

/** The first answer of the call is lost after the call landed: what a bad network does. */
const lost =
  (name: 'addCustomer' | 'addProduct' | 'addEmployee' | 'createOrder') =>
  (spied: Spied, original: Api) => {
    const calls = original as unknown as Record<string, (request: never) => Promise<unknown>>;
    (
      spied[name] as unknown as { mockImplementationOnce: (run: (request: never) => never) => void }
    ).mockImplementationOnce((async (request: never) => {
      await calls[name](request);
      throw new ApiError(null);
    }) as never);
  };

/** What the app's address state holds, for the state a page opens with. */
function State() {
  return <output aria-label="state">{JSON.stringify(useLocation().state)}</output>;
}
const stateText = () => screen.getByLabelText('state').textContent;

const sentIds = (calls: readonly (readonly unknown[])[]) =>
  calls.map((call) => (call[0] as { id: string }).id);

describe('a customer pressed twice', () => {
  const create = () => screen.getByRole('button', { name: words.lists.customers.create });
  const nameBox = () =>
    screen.getByRole<HTMLInputElement>('textbox', { name: starting(words.lists.columns.name) });

  it('is one customer: the answer was lost, “Tạo” is pressed again, and the page opens the one saved', async () => {
    atWidth('wide');
    const drawn = openApp('/customers/new', { language: 'vi', override: lost('addCustomer') });
    await screen.findByRole('dialog');
    await user.type(nameBox(), 'Cô Ba');
    await user.click(create());
    expect(await screen.findByText(words.lists.customers.createFailed)).toBeTruthy();

    await user.click(create());

    expect(await screen.findByRole('heading', { level: 2, name: 'Cô Ba' })).toBeTruthy();
    const [first, second] = sentIds(drawn.api.addCustomer.mock.calls);
    expect(first).toBeTruthy();
    expect(second).toBe(first);
    const { data } = (await drawn.api.customersCopy('')) as {
      data: { records: { record: { name: string } }[] };
    };
    expect(data.records.filter(({ record }) => record.name === 'Cô Ba')).toHaveLength(1);
    expect(screen.queryByText(words.parts.savedBefore)).toBeNull();
  });

  it('opens what was saved with the message when the second press changed something, and the message goes once it is saved there', async () => {
    atWidth('wide');
    const drawn = openApp('/customers/new', { language: 'vi', override: lost('addCustomer') });
    await screen.findByRole('dialog');
    await user.type(nameBox(), 'Cô Ba');
    await user.click(create());
    await screen.findByText(words.lists.customers.createFailed);
    await user.clear(nameBox());
    await user.type(nameBox(), 'Cô Bảy');

    await user.click(create());

    expect(await screen.findByRole('heading', { level: 2, name: 'Cô Ba' })).toBeTruthy();
    expect(screen.getByText(words.parts.savedBefore)).toBeTruthy();
    expect(drawn.api.addCustomer).toHaveBeenCalledTimes(2);
    await user.click(screen.getByRole('button', { name: words.person.edit }));
    await user.type(screen.getByRole('textbox', { name: words.lists.customers.note }), 'Gọi trước');
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    expect(await screen.findByText(words.lists.customers.saved)).toBeTruthy();
    expect(screen.queryByText(words.parts.savedBefore)).toBeNull();
  });
});

describe('a product pressed twice', () => {
  const fill = async (name: string) => {
    await screen.findByRole('dialog', { name: new RegExp(words.lists.products.newTitle) });
    const nameBox = await screen.findByRole('textbox', {
      name: starting(words.lists.columns.name),
    });
    await user.clear(nameBox);
    await user.type(nameBox, name);
  };
  const create = () => screen.getByRole('button', { name: words.lists.products.create });

  it('is one product, and the page opens it with the message when the second press changed something', async () => {
    const drawn = openApp('/products/new', { language: 'vi', override: lost('addProduct') });
    await fill('Gạch');
    const unitBox = screen.getByRole('textbox', { name: starting(words.lists.columns.unit) });
    await user.clear(unitBox);
    await user.type(unitBox, 'viên');
    await user.type(
      screen.getByRole('textbox', { name: starting(words.lists.columns.price) }),
      '1200',
    );
    await user.click(create());
    expect(await screen.findByText(words.lists.products.createFailed)).toBeTruthy();
    await fill('Gạch men');

    await user.click(create());

    expect(await screen.findByRole('heading', { level: 2, name: 'Gạch' })).toBeTruthy();
    expect(screen.getByText(words.parts.savedBefore)).toBeTruthy();
    const [first, second] = sentIds(drawn.api.addProduct.mock.calls);
    expect(second).toBe(first);
  });
});

describe('a person pressed twice', () => {
  const type = async (label: string, text: string) =>
    await user.type(await screen.findByLabelText(starting(label)), text);
  const press = () => user.click(screen.getByRole('button', { name: words.addPerson.submit }));

  it('is one person; the root’s repeat shows no password and opens their page with the message and a button to set one', async () => {
    const drawn = openApp('/staff/new', { language: 'vi', override: lost('addEmployee') });
    await type(words.addPerson.name, 'Mai Linh');
    await type(words.addPerson.code, 'emp-0100');
    await press();
    expect(await screen.findByText(words.addPerson.failed)).toBeTruthy();

    await press();

    expect(await screen.findByRole('heading', { level: 2, name: 'Mai Linh' })).toBeTruthy();
    expect(screen.getByText(words.person.savedBefore)).toBeTruthy();
    const [first, second] = sentIds(drawn.api.addEmployee.mock.calls);
    expect(second).toBe(first);
    // the message's own button opens the page's password window
    const message = screen
      .getByText(words.person.savedBefore)
      .closest<HTMLElement>('[role="alert"]');
    await user.click(within(message!).getByRole('button', { name: words.person.openPassword }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });

  it('keeps the message that a first password was given when the root switches the person off on their page, and the button to set one goes', async () => {
    openApp('/staff/new', { language: 'vi', override: lost('addEmployee') });
    await type(words.addPerson.name, 'Mai Linh');
    await type(words.addPerson.code, 'emp-0100');
    await press();
    await screen.findByText(words.addPerson.failed);
    await press();
    await screen.findByRole('heading', { level: 2, name: 'Mai Linh' });
    const message = () =>
      screen.getByText(words.person.savedBefore).closest<HTMLElement>('[role="alert"]')!;
    expect(within(message()).getByRole('button', { name: words.person.openPassword })).toBeTruthy();

    // a danger act of a person stands in "⋯"
    await user.click(await screen.findByRole('button', { name: words.person.moreActs }));
    await user.click(await screen.findByRole('menuitem', { name: words.person.switchOff }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: words.person.switchOffConfirm,
      }),
    );

    await screen.findAllByText(words.staff.chipInactive);
    expect(within(message()).queryByRole('button', { name: words.person.openPassword })).toBeNull();
  });

  it('opens their page with the message when the second press changed something: the root’s says too that the password is gone, another person’s only that it was saved', async () => {
    for (const as of ['root', 'clerk'] as const) {
      const drawn = openApp('/staff/new', {
        language: 'vi',
        override: (spied, original) => {
          lost('addEmployee')(spied, original);
          if (as === 'clerk') {
            spied.me.mockResolvedValue({
              user: {
                name: 'Thư',
                root: false,
                permissions: { 'staff.canView': true, 'staff.canCreate': true },
              },
            });
          }
        },
      });
      await type(words.addPerson.name, 'Mai Linh');
      await type(words.addPerson.code, 'emp-0100');
      await press();
      await screen.findByText(words.addPerson.failed);
      await type(words.addPerson.name, ' Hai');

      await press();

      expect(await screen.findByRole('heading', { level: 2, name: 'Mai Linh' })).toBeTruthy();
      // the other content is said for everybody; the root's also that the password cannot be shown again
      expect(screen.getByText(words.parts.savedBefore)).toBeTruthy();
      expect(screen.queryByText(words.person.savedBefore) !== null).toBe(as === 'root');
      expect(drawn.api.addEmployee).toHaveBeenCalledTimes(2);
      drawn.unmount();
    }
  });

  it('“Thêm người khác” and a form opened again each send another id', async () => {
    const drawn = openApp('/staff/new', { language: 'vi' });
    await type(words.addPerson.name, 'Mai Linh');
    await type(words.addPerson.code, 'emp-0100');
    await press();
    await user.click(await screen.findByRole('button', { name: words.addPerson.another }));
    await type(words.addPerson.name, 'Tuấn');
    await type(words.addPerson.code, 'emp-0101');
    await press();

    await screen.findByRole('heading', { level: 2, name: words.addPerson.madeTitle });
    const [first, second] = sentIds(drawn.api.addEmployee.mock.calls);
    expect(second).not.toBe(first);
  });
});

describe('an order pressed twice', () => {
  const field = (label: string) =>
    screen.getByLabelText(starting(label), { selector: 'input, select, textarea' });
  const named = (name: string) => starting(name);
  const chooseProduct = async (code: string, quantity: number) => {
    const product = DEMO_PRODUCTS.find((one) => one.code === code)!;
    await choose(user, field(words.orders.product), named(product.name));
    await waitFor(() => expect(document.activeElement).toBe(field(words.orders.quantity)));
    await user.type(field(words.orders.quantity), String(quantity));
    await user.click(screen.getByRole('button', { name: words.orders.addLine }));
  };
  const save = () => user.click(screen.getByRole('button', { name: words.orders.saveDraft }));
  const orderTitle = (number: string) => words.orders.orderTitle.replace('{{number}}', number);
  const number = DEMO_NEXT_ORDER_NUMBER;

  it('is one order: the answer was lost, “Lưu nháp” is pressed again, and the order opens, saying nothing', async () => {
    const drawn = openApp('/orders/new', { language: 'vi', override: lost('createOrder') });
    await screen.findByRole('button', { name: words.orders.saveDraft });
    await choose(user, field(words.orders.customer), named(DEMO_CUSTOMERS[0].name));
    await chooseProduct('VT-001', 2);
    await save();
    expect(await screen.findByText(words.orders.saveFailed)).toBeTruthy();

    await save();

    expect(await screen.findByRole('heading', { level: 2, name: orderTitle(number) })).toBeTruthy();
    const [first, second] = sentIds(drawn.api.createOrder.mock.calls);
    expect(second).toBe(first);
    const saved = await drawn.api.ordersCopy(DEMO_TODAY, '');
    expect(
      saved.changed && saved.data.records.filter((one) => one.record.number === number),
    ).toHaveLength(1);
    expect(screen.queryByText(words.parts.savedBefore)).toBeNull();
  });

  it('opens the order as saved, on its own day, with the message, when the second press changed something', async () => {
    const drawn = openApp('/orders/new', {
      language: 'vi',
      beside: <State />,
      override: lost('createOrder'),
    });
    await screen.findByRole('button', { name: words.orders.saveDraft });
    await choose(user, field(words.orders.customer), named(DEMO_CUSTOMERS[0].name));
    await chooseProduct('VT-001', 2);
    await save();
    await screen.findByText(words.orders.saveFailed);
    await chooseProduct('VT-002', 3);

    await save();

    expect(await screen.findByRole('heading', { level: 2, name: orderTitle(number) })).toBeTruthy();
    expect(screen.getByText(words.parts.savedBefore)).toBeTruthy();
    expect(stateText()).toContain('saved');
    expect(drawn.api.createOrder).toHaveBeenCalledTimes(2);
    // what is saved is the first press: one line
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(3);
  });
});

describe('a customer or a product added from an order', () => {
  const field = (label: string) =>
    screen.getByLabelText(starting(label), { selector: 'input, select, textarea' });

  it('sends one id for both presses, and the order says what was saved before when the second press changed something', async () => {
    const drawn = openApp('/orders/new', { language: 'vi', override: lost('addCustomer') });
    await screen.findByRole('button', { name: words.orders.saveDraft });
    await user.click(field(words.orders.customer));
    await user.click(
      await within(await screen.findByRole('listbox')).findByRole('option', {
        name: words.lists.customers.newButton,
      }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    const nameBox = () =>
      dialog.getByRole<HTMLInputElement>('textbox', { name: starting(words.lists.columns.name) });
    await user.type(nameBox(), 'Cô Ba');
    await user.click(dialog.getByRole('button', { name: words.lists.customers.create }));
    await dialog.findByText(words.lists.customers.createFailed);
    await user.clear(nameBox());
    await user.type(nameBox(), 'Cô Bảy');

    await user.click(dialog.getByRole('button', { name: words.lists.customers.create }));

    await waitFor(() =>
      expect((field(words.orders.customer) as HTMLInputElement).value).toBe('Cô Ba'),
    );
    expect(screen.getByText(words.orders.savedBefore.replace('{{name}}', 'Cô Ba'))).toBeTruthy();
    const [first, second] = sentIds(drawn.api.addCustomer.mock.calls);
    expect(second).toBe(first);
  });

  it('a product saved with other content is chosen in the order, which says what was saved before', async () => {
    const drawn = openApp('/orders/new', { language: 'vi', override: lost('addProduct') });
    await screen.findByRole('button', { name: words.orders.saveDraft });
    await user.click(field(words.orders.product));
    await user.click(
      await within(await screen.findByRole('listbox')).findByRole('option', {
        name: starting(words.lists.products.newButton),
      }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    const price = () => dialog.getByRole('textbox', { name: starting(words.lists.columns.price) });
    await user.type(
      dialog.getByRole('textbox', { name: starting(words.lists.columns.name) }),
      'Gạch',
    );
    await user.type(price(), '1200');
    await user.click(dialog.getByRole('button', { name: words.lists.products.create }));
    await dialog.findByText(words.lists.products.createFailed);
    await user.clear(price());
    await user.type(price(), '1500');

    await user.click(dialog.getByRole('button', { name: words.lists.products.create }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText(words.orders.savedBefore.replace('{{name}}', 'Gạch'))).toBeTruthy();
    expect(drawn.api.addProduct).toHaveBeenCalledTimes(2);
  });

  it('a product added from an order is one product the same way', async () => {
    const drawn = openApp('/orders/new', { language: 'vi', override: lost('addProduct') });
    await screen.findByRole('button', { name: words.orders.saveDraft });
    await user.click(field(words.orders.product));
    await user.click(
      await within(await screen.findByRole('listbox')).findByRole('option', {
        name: starting(words.lists.products.newButton),
      }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(
      dialog.getByRole('textbox', { name: starting(words.lists.columns.name) }),
      'Gạch',
    );
    await user.type(
      dialog.getByRole('textbox', { name: starting(words.lists.columns.price) }),
      '1200',
    );
    await user.click(dialog.getByRole('button', { name: words.lists.products.create }));
    await dialog.findByText(words.lists.products.createFailed);

    await user.click(dialog.getByRole('button', { name: words.lists.products.create }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const [first, second] = sentIds(drawn.api.addProduct.mock.calls);
    expect(second).toBe(first);
    expect(screen.queryByText(words.orders.savedBefore.replace('{{name}}', 'Gạch'))).toBeNull();
  });
});

describe('the code typed after a press that was refused', () => {
  it('keeps the box it is typed in, letter by letter, though a letter alone is no code', async () => {
    atWidth('wide');
    openApp('/customers/new', { language: 'vi' });
    await screen.findByRole('dialog');
    await user.click(screen.getByRole('button', { name: words.lists.customers.create }));
    await user.click(screen.getByRole('button', { name: words.lists.more }));
    const box = await screen.findByRole<HTMLInputElement>('textbox', {
      name: words.lists.columns.code,
    });
    await user.click(box);
    for (const letter of 'ab') {
      await user.keyboard(letter);
      expect(screen.getByRole('textbox', { name: words.lists.columns.code })).toBe(box);
      expect(document.activeElement).toBe(box);
    }
    expect(box.value).toBe('ab');
  });
});
