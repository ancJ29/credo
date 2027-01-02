import { DEMO_CUSTOMERS, DEMO_PRODUCTS } from '@credo/shared/demo';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp, person } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';
import { unhurried } from '../../../tests/taps';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const customer = DEMO_CUSTOMERS[0];
const product = DEMO_PRODUCTS[0];
const staffed = person('EMP-0003');

/** A record's page on a phone, edited: every section is folded until it is pressed. */
async function edited(path: string, name: string) {
  atWidth('phone');
  openApp(path, { language: 'vi' });
  await screen.findByRole('heading', { level: 2, name });
  await user.click(screen.getByRole('button', { name: words.person.edit }));
}
const head = (title: string) => screen.getByRole('button', { name: title });
const isOpen = (title: string) => head(title).getAttribute('aria-expanded') === 'true';
/** Opens a section, clears its box and types `text` in it (nothing, for null), closes the section and presses save: a refused box opens its section again. */
async function refuse(title: string, boxName: string | RegExp, text: string | null) {
  await user.click(head(title));
  const box = await screen.findByRole('textbox', { name: boxName });
  await user.clear(box);
  if (text !== null) await user.type(box, text);
  await user.click(head(title));
  expect(isOpen(title)).toBe(false);
  await user.click(screen.getByRole('button', { name: words.settings.save }));
}

// a test presses faster than a hand: a foot's second tap is held off
beforeEach(unhurried);

describe('a record edited on a phone keeps its sections folded', () => {
  it('a customer: a press opens the one to change, and no other opens', async () => {
    await edited(`/customers/${customer.id}`, customer.name);

    expect(isOpen(words.lists.customers.contacts)).toBe(false);
    await user.click(head(words.lists.customers.contacts));
    expect(isOpen(words.lists.customers.contacts)).toBe(true);
    expect(isOpen(words.lists.customers.address)).toBe(false);
    expect(isOpen(words.lists.customers.basic)).toBe(false);
  });

  it('a customer: the section of a refused box opens, the others stay as they were', async () => {
    await edited(`/customers/${customer.id}`, customer.name);

    await refuse(words.lists.customers.basic, new RegExp(`^${words.lists.columns.name}`), null);

    expect(isOpen(words.lists.customers.basic)).toBe(true);
    expect(isOpen(words.lists.customers.contacts)).toBe(false);
  });

  it('a customer: a refused code opens the basic section and no other', async () => {
    await edited(`/customers/${customer.id}`, customer.name);

    await refuse(words.lists.customers.basic, new RegExp(`^${words.lists.columns.code}`), null);
    expect(isOpen(words.lists.customers.basic)).toBe(true);
    expect(isOpen(words.lists.customers.contacts)).toBe(false);
    expect(isOpen(words.lists.customers.address)).toBe(false);
  });

  it('a customer: a phone that does not fit opens the contacts', async () => {
    await edited(`/customers/${customer.id}`, customer.name);

    await refuse(words.lists.customers.contacts, words.lists.columns.phone, '12');

    expect(isOpen(words.lists.customers.contacts)).toBe(true);
    expect(isOpen(words.lists.customers.address)).toBe(false);
  });

  it('a customer: a link that is no Google Maps link opens the address section', async () => {
    await edited(`/customers/${customer.id}`, customer.name);

    await user.click(head(words.lists.customers.address));
    await user.click(await screen.findByRole('button', { name: words.places.addLink }));
    await user.type(await screen.findByRole('textbox', { name: words.places.link }), 'not a link');
    await user.click(head(words.lists.customers.address));
    expect(isOpen(words.lists.customers.address)).toBe(false);
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect(isOpen(words.lists.customers.address)).toBe(true);
    expect(isOpen(words.lists.customers.contacts)).toBe(false);
  });

  it('a customer: a link that is no Google Maps link in another delivery address opens the address section too', async () => {
    await edited(`/customers/${customer.id}`, customer.name);

    await user.click(head(words.lists.customers.address));
    await user.click(await screen.findByRole('button', { name: words.places.add }));
    await user.click(
      (await screen.findAllByRole('button', { name: words.places.addLink })).at(-1)!,
    );
    await user.type(await screen.findByRole('textbox', { name: words.places.link }), 'not a link');
    await user.click(head(words.lists.customers.address));
    expect(isOpen(words.lists.customers.address)).toBe(false);
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect(isOpen(words.lists.customers.address)).toBe(true);
  });

  it('a product: a name left empty opens the basic section', async () => {
    await edited(`/products/${product.id}`, product.name);

    await refuse(words.lists.products.basic, new RegExp(`^${words.lists.columns.name}`), null);
    expect(isOpen(words.lists.products.basic)).toBe(true);
    expect(isOpen(words.lists.products.unitPrice)).toBe(false);
  });

  it('a product: a unit left empty opens the unit and price section', async () => {
    await edited(`/products/${product.id}`, product.name);

    await refuse(words.lists.products.unitPrice, new RegExp(`^${words.lists.columns.unit}`), null);

    expect(isOpen(words.lists.products.unitPrice)).toBe(true);
    expect(isOpen(words.lists.products.basic)).toBe(false);
  });

  it('a product: a price left empty opens the unit and price section', async () => {
    await edited(`/products/${product.id}`, product.name);

    await refuse(
      words.lists.products.unitPrice,
      new RegExp(`^${words.lists.columns.price.replace(/[()]/g, '\\$&')}`),
      null,
    );

    expect(isOpen(words.lists.products.unitPrice)).toBe(true);
  });
});

describe('a record edited from a tablet', () => {
  it.each([
    ['a customer', `/customers/${customer.id}`, customer.name, words.lists.columns.name],
    ['a product', `/products/${product.id}`, product.name, words.lists.columns.name],
    ['a person', `/staff/${staffed.id}`, staffed.name, words.person.name],
  ])(
    '%s keeps the read head, its stop in the edit’s place, and what was typed over a change of width',
    async (_kind, path, name, label) => {
      openApp(path, { language: 'vi' });
      await screen.findByRole('heading', { level: 2, name });
      const edit = screen.getByRole('button', { name: words.person.edit });
      expect(edit.closest('[data-act="press"]')).toBeTruthy();
      await user.click(edit);

      const stop = screen.getByRole('button', { name: words.person.stopEdit });
      expect(stop.closest('[data-act="press"]')).toBeTruthy();
      expect(screen.getByRole('heading', { level: 2, name })).toBeTruthy();
      const box = () =>
        screen.getByRole<HTMLInputElement>('textbox', { name: new RegExp(`^${label}`) });
      await user.type(box(), ' mới');
      act(() => atWidth('phone'));
      act(() => atWidth('wide'));
      expect(box().value).toBe(`${name} mới`);
    },
  );
});
