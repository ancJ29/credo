import { DEMO_CUSTOMERS, DEMO_PRODUCTS } from '@credo/shared/demo';
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { changePeople, openApp, person, type Spied } from '../../../tests/open';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const LAN = 'EMP-0001';

type Original = Parameters<NonNullable<Parameters<typeof openApp>[1]>['override'] & object>[1];

/** The reader is not the root and holds exactly these of the rights named. */
const rights = (given: Record<string, boolean>) => (spied: Spied, original: Original) => {
  spied.me.mockImplementation(async () => {
    const read = await original.me();
    const permissions = { ...read.user.permissions };
    for (const [right, held] of Object.entries(given)) Reflect.set(permissions, right, held);
    return { user: { ...read.user, root: false, permissions } };
  });
};
const card = () => within(document.querySelector<HTMLElement>('[data-part="record-facts"]')!);
const press = (name: string) => screen.queryByRole('button', { name });
const tab = (name: string) => screen.queryByRole('tab', { name });
const row = () => press(words.person.edit)?.closest('[data-act]')?.parentElement;
const open = async (path: string, name: string, given?: Record<string, boolean>) => {
  openApp(path, { as: LAN, language: 'vi', ...(given ? { override: rights(given) } : {}) });
  await screen.findByRole('heading', { level: 2, name });
};

describe('a customer’s page read from 768', () => {
  const customer = DEMO_CUSTOMERS.find((one) => one.extra['address'])!;
  const path = `/customers/${customer.id}`;

  it('holds "Sửa" and the delete in the row, the delete at its end', async () => {
    await open(path, customer.name, { 'customers.canEdit': true, 'customers.canDelete': true });

    expect(row()).toBeTruthy();
    expect(press(words.lists.customers.delete)!.closest('[data-act="take"]')).toBeTruthy();
    expect(card().getByText(words.lists.columns.address)).toBeTruthy();
  });

  it('draws no delete to one who edits but may not delete', async () => {
    await open(path, customer.name, { 'customers.canEdit': true, 'customers.canDelete': false });

    expect(press(words.person.edit)).toBeTruthy();
    expect(press(words.lists.customers.delete)).toBeNull();
  });

  it('draws no act to one who only reads, and the facts still', async () => {
    await open(path, customer.name, { 'customers.canEdit': false, 'customers.canDelete': false });

    expect(press(words.person.edit)).toBeNull();
    expect(press(words.lists.customers.delete)).toBeNull();
    expect(document.querySelector('[data-act]')).toBeNull();
    expect(card().getByText(words.lists.columns.address)).toBeTruthy();
  });
});

describe('a product’s page read from 768', () => {
  const product = DEMO_PRODUCTS.find((one) => one.stocked && one.price !== undefined)!;
  const path = `/products/${product.id}`;

  it('holds the price, "Sửa", the delete and the stock’s acts for who may', async () => {
    await open(path, product.name, {
      'products.canEdit': true,
      'products.canDelete': true,
      'prices.canView': true,
    });

    expect(card().getByText(words.lists.products.price)).toBeTruthy();
    expect(await screen.findByRole('button', { name: words.lists.stock.count })).toBeTruthy();
    expect(press(words.person.edit)).toBeTruthy();
    expect(press(words.lists.products.delete)).toBeTruthy();
  });

  it('draws no price, act or stock act to one who only reads and sees no prices', async () => {
    await open(path, product.name, {
      'products.canEdit': false,
      'products.canDelete': false,
      'prices.canView': false,
      'orders.canEdit': false,
      'payments.canEdit': false,
    });
    await screen.findAllByTestId('stock-figure');

    expect(card().queryByText(words.lists.products.price)).toBeNull();
    expect(press(words.lists.stock.count)).toBeNull();
    expect(press(words.lists.stock.receive)).toBeNull();
    expect(press(words.person.edit)).toBeNull();
    expect(press(words.lists.products.delete)).toBeNull();
    expect(document.querySelector('[data-act]')).toBeNull();
  });
});

describe('a person’s page read from 768', () => {
  const nam = person('EMP-0006');
  const ID_CARD = '079090001234';
  const held = (spied: Spied, original: Original) =>
    changePeople(spied, original, (employee) =>
      employee.id === nam.id ? { ...employee, personal: { idCard: ID_CARD } } : employee,
    );
  /** As the root, who is signed in where `as` is left out, or as a colleague holding exactly `given`. */
  const openNam = async (given?: Record<string, boolean>) => {
    openApp(`/staff/${nam.id}`, {
      language: 'vi',
      ...(given ? { as: LAN } : {}),
      override: (spied, original) => {
        held(spied, original);
        if (given) rights(given)(spied, original);
      },
    });
    await screen.findByRole('heading', { level: 2, name: nam.name });
  };
  const none = {
    'staff.canEdit': false,
    'staff.canDelete': false,
    'staff.canSeePersonal': false,
  };

  it('stands two dangerous acts in "⋯", none at the row’s end, and the personal items in the card', async () => {
    await openNam();

    expect(press(words.person.edit)).toBeTruthy();
    expect(press(words.person.moreActs)).toBeTruthy();
    expect(document.querySelector('[data-act="take"]')).toBeNull();
    expect(press(words.person.delete)).toBeNull();
    expect(card().getByText(words.fields.idCard)).toBeTruthy();
    expect(tab(words.person.tab.profile)).toBeNull();
    expect(tab(words.person.tab.signIn)!.getAttribute('aria-selected')).toBe('true');
  });

  it('stands a lone dangerous act at the row’s end', async () => {
    // the lock is the right's, the delete the root's alone
    await openNam({ ...none, 'staff.canDelete': true });

    expect(press(words.person.switchOff)!.closest('[data-act="take"]')).toBeTruthy();
    expect(press(words.person.edit)).toBeNull();
  });

  it('draws no act and no personal item to one who only reads', async () => {
    await openNam(none);

    expect(document.querySelector('[data-act]')).toBeNull();
    expect(card().queryByText(words.fields.idCard)).toBeNull();
    expect(screen.queryByText(/079/)).toBeNull();
    expect(tab(words.person.tab.profile)).toBeNull();
  });
});
