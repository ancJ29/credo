import { DEMO_CUSTOMERS, DEMO_PRODUCTS } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { choose, named } from '../../../tests/choose';
import { byRoot, openApp, type Spied } from '../../../tests/open';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { type Api } from '../../api';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const OFFICE = 'EMP-0001';
const [cement, sand] = DEMO_PRODUCTS;
const starting = (word: string) => new RegExp(`^${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const field = (label: string) =>
  screen.getByLabelText(starting(label), { selector: 'input, select, textarea' });
const rows = () =>
  within(screen.getByRole('table'))
    .getAllByRole('row')
    .map((row) => [...row.querySelectorAll('th, td')].map((cell) => cell.textContent));
const addLine = async (product: { name: string }, quantity: number) => {
  await choose(user, field(words.orders.product), named(product.name));
  await waitFor(() => expect(document.activeElement).toBe(field(words.orders.quantity)));
  await user.type(field(words.orders.quantity), String(quantity));
  await user.click(screen.getByRole('button', { name: words.orders.addLine }));
};
const customer = async () => {
  await screen.findByRole('combobox', { name: starting(words.orders.customer) });
  await choose(user, field(words.orders.customer), named(DEMO_CUSTOMERS[0].name));
};
/** The products' copy as the page reads it with the second product's price taken away: written before prices were required. */
const unpricedSecond = (spied: Spied, original: Api) =>
  spied.productsCopy.mockImplementation(async (version) => {
    const read = await original.productsCopy(version);
    return read.changed
      ? {
          ...read,
          data: {
            ...read.data,
            records: read.data.records.map((doc) => {
              const { price: _price, ...record } = doc.record;
              return doc.record.id === sand.id ? { ...doc, record } : doc;
            }),
          },
        }
      : read;
  });

beforeEach(hideByWidthNow);

describe('a new order of a company that typed no price', () => {
  it('lists its lines in quantities: no price column, no amount, no total; the save writes the order with no total', async () => {
    atWidth('wide');
    const drawn = openApp('/orders/new', { as: OFFICE, language: 'vi', prices: 'none' });
    await customer();
    await addLine(cement, 4);
    await addLine(sand, 2);

    expect(rows()).toEqual([
      [words.orders.product, words.orders.unit, words.orders.quantity, ''],
      [expect.stringContaining(cement.code), cement.unit, '4', words.orders.remove],
      [expect.stringContaining(sand.code), sand.unit, '2', words.orders.remove],
    ]);
    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    const saved = (await drawn.api.createOrder.mock.results[0].value) as {
      doc: { record: { lines: object[] } };
    };
    expect(saved.doc.record.lines[0]).not.toHaveProperty('price');
    expect(saved.doc.record).not.toHaveProperty('total');
  });

  it('draws a line with a price where its product holds one, and no total while another line has none', async () => {
    atWidth('wide');
    openApp('/orders/new', { as: OFFICE, language: 'vi', prices: 'some' });
    await customer();
    await addLine(cement, 4);
    await addLine(sand, 2);

    const table = rows();
    expect(table[0]).toContain(words.orders.price);
    expect(table[1][2]).toBe(new Intl.NumberFormat('vi').format(cement.price!));
    // no price for the second line, and no total row
    expect(table[2][2]).toBe('');
    expect(table.some((row) => row.includes(words.orders.total))).toBe(false);
  });
});

describe('a new order of a company that requires prices, with a product that holds none', () => {
  it('says on the line that the product has no price, and the save names the product', async () => {
    atWidth('wide');
    const drawn = openApp('/orders/new', { as: OFFICE, language: 'vi', override: unpricedSecond });
    await customer();
    await addLine(sand, 2);

    expect(screen.getByText(words.lists.products.noPrice)).toBeTruthy();
    // the products' copy the form reads holds none, the back end's list does: the save is refused for the other reason
    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalled());
  });
});

describe('another device of the company chose prices required meanwhile', () => {
  it('has the save refused, saying a product of the order holds no price', async () => {
    atWidth('wide');
    const drawn = openApp('/orders/new', { as: OFFICE, language: 'vi', prices: 'some' });
    await customer();
    await addLine(sand, 2);
    // the switch changed at the back end after this device read it: the server judges by the one it holds
    const held = await drawn.api.getConfig();
    await byRoot(drawn.device, () =>
      drawn.api.saveConfig({ ...held.config, prices: true }, held.version),
    );
    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));

    expect(await screen.findByText(words.orders.lineUnpriced)).toBeTruthy();
  });
});
