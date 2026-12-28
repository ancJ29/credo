import { DEMO_PRODUCTS } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { type Api } from '../../api';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const [first, second] = DEMO_PRODUCTS;
const starting = (word: string) => new RegExp(`^${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const boxOf = (label: string) =>
  screen.getByRole<HTMLInputElement>('textbox', { name: starting(label) });
const heads = () => screen.getAllByRole('columnheader').map((cell) => cell.textContent);
const saveBar = () => screen.getByRole('button', { name: words.settings.save });
/** The first product's copy as the page reads it, its price taken away: a product written before prices were required. */
const unpricedFirst = (spied: Spied, original: Api) =>
  spied.productsCopy.mockImplementation(async (version) => {
    const read = await original.productsCopy(version);
    return read.changed
      ? {
          ...read,
          data: {
            ...read.data,
            records: read.data.records.map((doc) => {
              const { price: _price, ...record } = doc.record;
              return doc.record.id === first.id ? { ...doc, record } : doc;
            }),
          },
        }
      : read;
  });
/** Whoever may add products and does not see prices. */
const ADDER = { 'products.canView': true, 'products.canCreate': true };
const asAdder = (spied: Spied) =>
  spied.me.mockResolvedValue({ user: { name: 'Thêm', root: false, permissions: ADDER } });

beforeEach(hideByWidthNow);

describe('the products’ list of a company that typed no price', () => {
  it('draws no price column, no price in a row and none in the quick view', async () => {
    atWidth('wide');
    openApp('/products', { language: 'vi', prices: 'none' });

    await screen.findByText(first.name);
    expect(heads()).not.toContain(words.lists.columns.price);
    await user.click(screen.getByRole('link', { name: first.name }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).queryByText(words.lists.products.price)).toBeNull();
    expect(within(sheet).getAllByText(words.lists.columns.unit).length).toBeGreaterThan(0);
  });

  it('draws the column once some product holds a price, a dash where one holds none, and the price in a row’s grey line only where held', async () => {
    atWidth('wide');
    openApp('/products', { language: 'vi', prices: 'some' });

    await screen.findByText(first.name);
    expect(heads()).toContain(words.lists.columns.price);
    const row = screen.getByRole('link', { name: second.name }).closest('tr')!;
    expect(within(row).getAllByText('—').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('link', { name: first.name }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText(words.lists.products.price)).toBeTruthy();
  });

  it('draws a tablet’s and a phone’s grey line with the price only where one is held', async () => {
    atWidth('rows');
    const tablet = openApp('/products', { language: 'vi', prices: 'some' });
    await screen.findByText(first.name);
    expect(screen.getAllByText(new RegExp(`^${first.code} · `)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(second.code).length).toBeGreaterThan(0);
    tablet.unmount();

    atWidth('phone');
    openApp('/products', { language: 'vi', prices: 'some' });
    await screen.findByText(first.name);
    expect(screen.getAllByText(new RegExp(`^${first.code} · `)).length).toBeGreaterThan(0);
  });

  it('says "Chưa có giá" in the column of a company that requires prices, for a product written with none', async () => {
    atWidth('wide');
    openApp('/products', { language: 'vi', override: unpricedFirst });

    await screen.findByText(first.name);
    const row = screen.getByRole('link', { name: first.name }).closest('tr')!;
    expect(within(row).getByText(words.lists.products.noPrice)).toBeTruthy();
  });

  it('offers "add" to whoever does not see prices only while no price is required', async () => {
    atWidth('wide');
    const off = openApp('/products', { language: 'vi', prices: 'off', override: asAdder });
    await screen.findByText(first.name);
    expect(screen.queryAllByText(words.lists.products.newButton).length).toBeGreaterThan(0);
    off.unmount();

    openApp('/products', { language: 'vi', override: asAdder });
    await screen.findByText(first.name);
    expect(screen.queryByText(words.lists.products.newButton)).toBeNull();
  });
});

describe('adding a product to a company that typed no price', () => {
  const window = () =>
    screen.findByRole('dialog', { name: new RegExp(words.lists.products.newTitle) });

  it('takes a product with no price: the price box is not marked required, and the add sends none', async () => {
    atWidth('wide');
    const drawn = openApp('/products/new', { language: 'vi', prices: 'off' });
    await window();
    const price = boxOf(words.lists.columns.price);
    expect(price.getAttribute('aria-required')).not.toBe('true');
    await user.type(boxOf(words.lists.columns.name), 'Công lắp');
    await user.click(screen.getByRole('button', { name: words.lists.products.create }));

    await screen.findByRole('heading', { level: 2, name: 'Công lắp' });
    expect(drawn.api.addProduct).toHaveBeenCalledOnce();
    expect(drawn.api.addProduct.mock.calls[0][0]).not.toHaveProperty('price');
  });

  it('still takes a price typed, and refuses one that is no price', async () => {
    atWidth('wide');
    const drawn = openApp('/products/new', { language: 'vi', prices: 'off' });
    await window();
    await user.type(boxOf(words.lists.columns.name), 'Công lắp');
    await user.type(boxOf(words.lists.columns.price), '0');
    await user.click(screen.getByRole('button', { name: words.lists.products.create }));
    expect(await screen.findByText(words.lists.products.priceInvalid)).toBeTruthy();
    expect(drawn.api.addProduct).not.toHaveBeenCalled();
    await user.clear(boxOf(words.lists.columns.price));
    await user.type(boxOf(words.lists.columns.price), '7000');
    await user.click(screen.getByRole('button', { name: words.lists.products.create }));

    await screen.findByRole('heading', { level: 2, name: 'Công lắp' });
    expect(drawn.api.addProduct).toHaveBeenCalledWith(expect.objectContaining({ price: 7000 }));
  });

  it('asks the price while prices are required: marked, and no add without it', async () => {
    atWidth('wide');
    const drawn = openApp('/products/new', { language: 'vi' });
    await window();
    expect(boxOf(words.lists.columns.price).getAttribute('aria-required')).toBe('true');
    await user.type(boxOf(words.lists.columns.name), 'Công lắp');
    await user.click(screen.getByRole('button', { name: words.lists.products.create }));

    expect(await screen.findByText(words.lists.products.priceInvalid)).toBeTruthy();
    expect(drawn.api.addProduct).not.toHaveBeenCalled();
  });
});

describe('a product page of a company that typed no price', () => {
  it('reads an empty price as none, edits it with the box not required, and saves a price emptied as none', async () => {
    atWidth('wide');
    const drawn = openApp(`/products/${second.id}`, { language: 'vi', prices: 'some' });
    await screen.findByRole('heading', { level: 2, name: second.name });
    expect(screen.queryByText(words.lists.products.noPrice)).toBeNull();
    await user.click(screen.getByRole('button', { name: words.person.edit }));
    const price = boxOf(words.lists.columns.price);
    expect(price.required).toBe(false);
    await user.type(screen.getByRole('textbox', { name: starting(words.lists.columns.unit) }), 'x');
    await user.click(saveBar());

    await screen.findByRole('status');
    const [, body] = drawn.api.saveProduct.mock.calls[0];
    expect(body.price).toBeUndefined();
    expect(body.unit).toBe(`${second.unit}x`);
  });

  it('empties a price held when a save is made with the box cleared', async () => {
    atWidth('wide');
    const drawn = openApp(`/products/${first.id}`, { language: 'vi', prices: 'some' });
    await screen.findByRole('heading', { level: 2, name: first.name });
    await user.click(screen.getByRole('button', { name: words.person.edit }));
    await user.clear(boxOf(words.lists.columns.price));
    await user.click(saveBar());

    await waitFor(() => expect(drawn.api.saveProduct).toHaveBeenCalledOnce());
    expect(drawn.api.saveProduct.mock.calls[0][1].price).toBeUndefined();
  });

  it('says "Chưa có giá" in a phone’s fold of unit and price, for a product with none while prices are required', async () => {
    atWidth('phone');
    openApp(`/products/${first.id}`, { language: 'vi', override: unpricedFirst });
    await user.click(
      await screen.findByRole('button', { name: starting(words.lists.products.unitPrice) }),
    );
    expect(screen.getByText(words.lists.products.noPrice)).toBeTruthy();
  });

  it('says "Chưa có giá" for a product with none while prices are required, and asks one at its next save', async () => {
    atWidth('wide');
    const drawn = openApp(`/products/${first.id}`, { language: 'vi', override: unpricedFirst });
    await screen.findByRole('heading', { level: 2, name: first.name });
    expect(screen.getByText(words.lists.products.noPrice)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.person.edit }));
    expect(boxOf(words.lists.columns.price).required).toBe(true);
    await user.type(screen.getByRole('textbox', { name: starting(words.lists.columns.unit) }), 'x');
    await user.click(saveBar());

    expect(await screen.findByText(words.lists.products.priceInvalid)).toBeTruthy();
    expect(drawn.api.saveProduct).not.toHaveBeenCalled();
  });
});
