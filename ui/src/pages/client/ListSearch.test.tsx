import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DEMO_CUSTOMERS, DEMO_PRODUCTS, demoId } from '@credo/shared/demo';
import { Link, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeState, readable } from '../../../tests/address';
import { choose } from '../../../tests/choose';
import { pagerWords } from '../../../tests/pager';
import { draw } from '../../../tests/render';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';
import { createListKeep } from '../../listKeep';
import type { ListKeep } from '../../listKeep';
import { sceneParts } from '../../scene';
import { ListPage } from './ListPage';

const words = DICTIONARIES.en;

/** The pager's range of `from` to `to` over `to` rows, as a search that leaves one page says it. */
const rangeOf = (from: number, to: number) =>
  words.pager.range
    .replace('{{from}}', String(from))
    .replace('{{to}}', String(to))
    .replace('{{total}}', String(to));
const root = { name: 'root', root: true, permissions: {} };
const user = userEvent.setup({ delay: null });
const scope = { client: 'minh-phat', person: 'root' };

const memory = () => {
  const kept = new Map<string, string>();
  return {
    kept,
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
};

function Probe() {
  return <output aria-label="address">{useLocation().search}</output>;
}
const address = () => screen.getByLabelText('address').textContent;

type Fixture = { customers?: number; products?: number; none?: boolean; lists?: ListKeep };

/** The two lists drawn as the app routes them (one component, two routes) at `path`, over the data set's records and `customers` and `products` more besides, each cloned from the first with a code and a name of its own; `none` leaves no record at all. */
function drawn(path: string, { customers = 0, products = 0, none, lists }: Fixture = {}) {
  const { api, shrink } = sceneParts({ language: 'en' });
  const customersCopy = api.customersCopy.bind(api);
  vi.spyOn(api, 'customersCopy').mockImplementation(async (version) => {
    const read = await customersCopy(version);
    if (!read.changed) return read;
    const [first] = read.data.records;
    const more = Array.from({ length: customers }, (_, at) => {
      const n = String(at + 1).padStart(2, '0');
      return {
        ...first,
        record: {
          ...first.record,
          id: demoId(900 + at),
          code: `KH-9${n}`,
          name: `Khách thử ${n}`,
          extra: { phone: `0911 000 0${n}`, address: `Số ${n} đường Thử` },
        },
      };
    });
    return { ...read, data: { records: none ? [] : [...read.data.records, ...more] } };
  });
  const productsCopy = api.productsCopy.bind(api);
  vi.spyOn(api, 'productsCopy').mockImplementation(async (version) => {
    const read = await productsCopy(version);
    if (!read.changed) return read;
    const [first] = read.data.records;
    const more = Array.from({ length: products }, (_, at) => {
      const n = String(at + 1).padStart(2, '0');
      return {
        ...first,
        record: {
          ...first.record,
          id: demoId(800 + at),
          code: `SP-9${n}`,
          name: `Hàng thử ${n}`,
        },
      };
    });
    return { ...read, data: { records: none ? [] : [...read.data.records, ...more] } };
  });
  const props = {
    api,
    user: root,
    onSignedOut: () => {},
    onForbidden: () => {},
    today: () => '',
    shrink,
    lists,
  };
  return draw(
    <>
      <nav>
        <Link to="/customers">menu customers</Link>
        <Link to="/products">menu products</Link>
      </nav>
      <Routes>
        <Route path="/customers" element={<ListPage kind="customers" {...props} />} />
        <Route path="/products" element={<ListPage kind="products" {...props} />} />
      </Routes>
      <Probe />
    </>,
    'en',
    path,
  );
}

/** The codes of the rows: a table's first cell (a product's is its code, a customer's holds its name with its code under it) or, from 768 to 1199, a customer's framed row. */
const codes = () => {
  const table = screen.queryAllByRole('row').slice(1);
  const cells =
    table.length > 0
      ? table.map((row) => row.querySelector('td'))
      : screen.getAllByTestId('record');
  return cells.map((cell) => /[A-Z]{2}-\d+/.exec(cell?.textContent ?? '')?.[0]);
};
const phoneRows = () =>
  screen
    .getAllByRole('button')
    .filter((button) => button.getAttribute('aria-labelledby')?.endsWith('-name'));
const box = () => screen.getByRole<HTMLInputElement>('textbox', { name: words.staff.search });
/** Types a search in the box and sends it. */
const search = async (text: string) => {
  await user.clear(box());
  await user.type(box(), `${text}{Enter}`);
};

describe('the customers’ and the products’ search and pages', () => {
  beforeEach(hideByWidthNow);

  it('on a phone the customers’ title row holds the title and the “+” and the search box stands under it, always shown, with no icon and no “Cancel”; typing narrows the rows and writes the search in the address’s f, and the box’s own x empties it', async () => {
    atWidth('phone');
    drawn('/customers');
    await screen.findByText('Cửa hàng Vật liệu Hưng Thịnh');
    expect(screen.getByRole('heading', { level: 2, name: words.nav.customers })).toBeTruthy();
    expect(screen.getByRole('link', { name: words.lists.customers.newButton })).toBeTruthy();
    expect(phoneRows()).toHaveLength(DEMO_CUSTOMERS.length);

    expect(box().placeholder).toBe(words.lists.customers.searchPlaceholder);
    expect(document.activeElement).not.toBe(box());
    expect(screen.queryByRole('button', { name: words.parts.cancel })).toBeNull();
    await user.type(box(), 'hung');
    expect(phoneRows().map((row) => row.textContent)).toHaveLength(1);
    expect(readable(address())).toBe('?{"q":"hung"}');

    await user.click(screen.getByRole('button', { name: words.staff.searchClear }));
    expect(box().value).toBe('');
    expect(screen.getByRole('heading', { level: 2, name: words.nav.customers })).toBeTruthy();
    expect(phoneRows()).toHaveLength(DEMO_CUSTOMERS.length);
    expect(address()).toBe('');
  });

  it('a search finds a customer by its code, its name typed without accents, its address, or its phone in any typed form; a product by its code, its name or its unit', async () => {
    drawn('/customers');
    await screen.findByText('Cửa hàng Vật liệu Hưng Thịnh');

    await search('kh-003');
    expect(codes()).toEqual(['KH-003']);
    await search('anh tuan thau');
    expect(codes()).toEqual(['KH-003']);
    await search('binh tan');
    expect(codes()).toEqual(['KH-003', 'KH-005']);
    await search('0908-220 004');
    expect(codes()).toEqual(['KH-004']);
    await search('+84908220005');
    expect(codes()).toEqual(['KH-005']);
    // what the list shows but does not search is not found: a note
    await search('sáng thứ Hai');
    expect(screen.queryByRole('table')).toBeNull();

    await user.click(screen.getByRole('link', { name: 'menu products' }));
    await screen.findByText('VT-006');
    expect(box().value).toBe('');
    await search('vt-001');
    expect(codes()).toEqual(['VT-001']);
    await search('xi mang');
    expect(codes()).toEqual(['VT-001']);
    await search('chuyen');
    expect(codes()).toEqual(['DV-001']);
    // the price and the stock are not searched
    await search('95000');
    expect(screen.queryByRole('table')).toBeNull();
    await search(words.lists.yes);
    expect(screen.queryByRole('table')).toBeNull();
    await search('95');
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('from 768 the search box sits above the table and narrows it, and while it holds words the filter-off icon clears it', async () => {
    atWidth('rows');
    drawn('/products');
    await screen.findByText(/VT-006/);
    // from 768 each product is a framed row
    const table = screen.getAllByTestId('record')[0];
    expect(box().compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(box().placeholder).toBe(words.lists.products.searchPlaceholder);
    expect(screen.queryByRole('button', { name: words.staff.filtersClear })).toBeNull();

    expect(screen.queryByText(/ \/ /)).toBeNull();

    await search('xi mang');
    expect(codes()).toEqual(['VT-001']);
    // a search that leaves one page still says how many it found
    expect(screen.getByText(rangeOf(1, 1))).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.staff.filtersClear }));
    expect(box().value).toBe('');
    expect(codes()).toHaveLength(DEMO_PRODUCTS.length);
    expect(address()).toBe('');
    expect(screen.queryByRole('button', { name: words.staff.filtersClear })).toBeNull();
    expect(screen.queryByText(/ \/ /)).toBeNull();
  });

  it('a search that finds nothing says so, and from 768 the filter-off icon is its one “Clear filters”: it empties the search and gives every row back', async () => {
    drawn('/customers');
    await screen.findByText('Cửa hàng Vật liệu Hưng Thịnh');
    await search('zzzz');
    // the words alone left nothing, so they are said
    expect(screen.getByText(words.staff.noMatchSearch.replace('{{q}}', 'zzzz'))).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    await user.click(screen.getByRole('button', { name: words.staff.filtersClear }));
    expect(codes()).toHaveLength(DEMO_CUSTOMERS.length);
    expect(box().value).toBe('');
    expect(address()).toBe('');
  });

  it('on a phone the press under a search that finds nothing takes the search off: it empties the box and gives every row back, the title and the box staying', async () => {
    atWidth('phone');
    drawn('/products');
    await screen.findByText('Xi măng PCB40');
    await user.type(box(), 'zzzz');
    expect(screen.getByText(words.staff.noMatchSearch.replace('{{q}}', 'zzzz'))).toBeTruthy();

    await user.click(screen.getByRole('button', { name: words.staff.searchOff }));
    expect(box().value).toBe('');
    expect(screen.getByRole('heading', { level: 2, name: words.nav.products })).toBeTruthy();
    expect(phoneRows()).toHaveLength(DEMO_PRODUCTS.length);
  });

  it('from 768, 21 customers give a page of 20 and the pager; a press of page 2 writes it in the address and shows the 21st; a search goes back to page 1', async () => {
    atWidth('rows');
    drawn('/customers', { customers: 15 });
    await screen.findByText(pagerWords.range(1, 20, 21));
    expect(codes()).toHaveLength(20);
    expect(address()).toBe('');

    await user.click(screen.getByRole('button', { name: pagerWords.goTo(2) }));
    expect(readable(address())).toBe('?{"g":2}');
    expect(screen.getByText(pagerWords.range(21, 21, 21))).toBeTruthy();
    expect(codes()).toEqual(['KH-915']);

    await search('khach');
    await waitFor(() => expect(readable(address())).toBe('?{"q":"khach"}'));
    expect(codes()).toHaveLength(15);
    expect(screen.queryByRole('button', { name: pagerWords.goTo(2) })).toBeNull();
  });

  it('a size chosen under the pager is written in the address and shows every customer on one page', async () => {
    atWidth('rows');
    drawn('/customers', { customers: 15 });
    await screen.findByText(pagerWords.range(1, 20, 21));

    await choose(user, screen.getByRole('combobox', { name: words.pager.size }), '50');
    await waitFor(() => expect(readable(address())).toBe('?{"z":50}'));
    expect(codes()).toHaveLength(21);
    expect(screen.queryByRole('button', { name: pagerWords.goTo(2) })).toBeNull();
  });

  it('reads a page from the address, a page past the last as the last', async () => {
    atWidth('rows');
    drawn(`/customers?f=${encodeState({ g: 9 })}`, { customers: 15 });
    await screen.findByText(pagerWords.range(21, 21, 21));
    expect(codes()).toEqual(['KH-915']);
  });

  it('reads a size from the address: 50 rows a page show all 21 customers, whatever page the address names', async () => {
    atWidth('rows');
    drawn(`/customers?f=${encodeState({ g: 2, z: 50 })}`, { customers: 15 });
    await screen.findByText(pagerWords.range(1, 21, 21));
    expect(codes()).toHaveLength(21);
    expect(screen.queryByRole('button', { name: pagerWords.goTo(2) })).toBeNull();
  });

  it('on a phone, 21 products show 20 rows and “Show 1 more”; a press shows the 21st and the button goes', async () => {
    atWidth('phone');
    drawn('/products', { products: 14 });
    await screen.findByText('Xi măng PCB40');
    expect(phoneRows()).toHaveLength(20);
    expect(screen.queryByRole('combobox', { name: words.pager.size })).toBeNull();

    await user.click(screen.getByRole('button', { name: pagerWords.more(1) }));
    expect(phoneRows()).toHaveLength(21);
    expect(screen.queryByRole('button', { name: pagerWords.anyMore })).toBeNull();
    expect(address()).toBe('');
  });

  it('a bare address opens a list as it was left on this device and a link’s search wins; from the customers searched, the menu’s Products opens the products with their own state and an empty box', async () => {
    const store = memory();
    const lists = createListKeep(store, () => 1000, scope);
    lists.write('customers', { q: 'tuan' });
    lists.write('products', { z: 50 });
    atWidth('phone');
    drawn('/customers', { lists });
    await screen.findByText('Anh Tuấn, thầu xây nhà');
    await waitFor(() => expect(readable(address())).toBe('?{"q":"tuan"}'));
    expect(phoneRows()).toHaveLength(1);
    expect(box().value).toBe('tuan');

    await user.click(screen.getByRole('link', { name: 'menu products' }));
    await screen.findByText('Xi măng PCB40');
    await waitFor(() => expect(readable(address())).toBe('?{"z":50}'));
    expect(box().value).toBe('');
    expect(screen.getByRole('heading', { level: 2, name: words.nav.products })).toBeTruthy();
    expect(phoneRows()).toHaveLength(DEMO_PRODUCTS.length);

    await user.click(screen.getByRole('link', { name: 'menu customers' }));
    await waitFor(() => expect(readable(address())).toBe('?{"q":"tuan"}'));
    expect(box().value).toBe('tuan');
  });

  it('from a list holding a search, the menu’s other list opens with its own empty box and title row', async () => {
    atWidth('phone');
    drawn('/customers');
    await screen.findByText('Cửa hàng Vật liệu Hưng Thịnh');
    await user.type(box(), 'hung');
    expect(box().value).toBe('hung');

    await user.click(screen.getByRole('link', { name: 'menu products' }));
    await screen.findByText('Xi măng PCB40');
    expect(box().value).toBe('');
    expect(box().placeholder).toBe(words.lists.products.searchPlaceholder);
    expect(screen.getByRole('heading', { level: 2, name: words.nav.products })).toBeTruthy();
  });

  it('on a phone a search put back from the device fills the box, and emptied letter by letter every row comes back', async () => {
    const lists = createListKeep(memory(), () => 1000, scope);
    lists.write('customers', { q: 'tuan' });
    atWidth('phone');
    drawn('/customers', { lists });
    await screen.findByText('Anh Tuấn, thầu xây nhà');
    await waitFor(() => expect(box().value).toBe('tuan'));
    await user.type(box(), '{Backspace}{Backspace}{Backspace}{Backspace}');
    expect(box().value).toBe('');
    expect(phoneRows()).toHaveLength(DEMO_CUSTOMERS.length);
    expect(screen.getByRole('heading', { level: 2, name: words.nav.customers })).toBeTruthy();
  });

  it('a link’s search wins over the one kept and becomes the kept one', async () => {
    const store = memory();
    const lists = createListKeep(store, () => 1000, scope);
    lists.write('customers', { q: 'tuan' });
    drawn(`/customers?f=${encodeState({ q: 'long' })}`, { lists });
    await screen.findByText('Nhà thầu Bảo Long');
    expect(codes()).toEqual(['KH-006']);
    expect(JSON.parse(store.kept.get('credo.list.minh-phat.root.customers') ?? '{}')).toEqual({
      at: 1000,
      state: { q: 'long' },
    });
  });

  it('a list with no record draws neither the search nor the pager', async () => {
    drawn('/customers', { none: true });
    await screen.findByText(words.lists.customers.empty);
    expect(screen.queryByRole('textbox')).toBeNull();
    await act(async () => {});
  });

  it('a phone’s list with no record keeps its title row, with no search box', async () => {
    atWidth('phone');
    drawn('/products', { none: true });
    await screen.findByText(words.lists.products.empty);
    // the title row keeps its add, and the empty state carries its own
    const adds = screen.getAllByRole('link', { name: words.lists.products.newButton });
    expect(adds).toHaveLength(2);
    expect(adds.filter((add) => add.closest('[data-title-row]'))).toHaveLength(1);
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});
