import { confirmThenSend } from '../../../tests/give';
import { newFiledId, type UserView } from '@credo/shared';
import {
  DEMO_CODE,
  DEMO_CUSTOMERS,
  DEMO_EMPLOYEES,
  DEMO_PRODUCTS,
  DEMO_TODAY,
} from '@credo/shared/demo';
import { useQueryClient } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useMemo } from 'react';
import { beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import { firstMade } from '../../../tests/made';
import { draw } from '../../../tests/render';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import type { Api } from '../../api';
import { createDeviceStore } from '../../device';
import { newId } from '../../ids';
import { withStaleMarks } from '../../queries';
import { DICTIONARIES } from '../../i18n';
import type { ListKind } from '../../listSheet';
import { sceneParts } from '../../scene';
import { ListPage } from './ListPage';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const root: UserView = { name: 'root', root: true, permissions: {}, person: 'p-root' };
const GROUP = 'Nhóm khách hàng';
const TAX = 'Mã số thuế';
const BRAND = 'Thương hiệu';
const WEIGHT = 'Khối lượng (kg)';

/** The key the device keeps a person's choice of a list's table under. */
const keyOf = (person: string, kind: ListKind) =>
  `credo.shown-columns.${DEMO_CODE}.${person}.${kind}`;

const memory = (initial: Record<string, string> = {}) => {
  const kept = new Map(Object.entries({ 'credo.client': DEMO_CODE, ...initial }));
  return {
    kept,
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
};

/** A list drawn for `who` on a device, as the app binds the choice to the signed-in person. */
function drawn(
  kind: ListKind,
  who: UserView = root,
  store = memory(),
  empty = false,
  keeps = true,
) {
  const device = createDeviceStore(store);
  const { api, shrink } = sceneParts({ language: 'vi', empty });
  return {
    store,
    ...draw(
      <ListPage
        kind={kind}
        api={api}
        user={who}
        onSignedOut={() => {}}
        onForbidden={() => {}}
        today={() => ''}
        shrink={shrink}
        columnWidths={device.columnWidths}
        shownColumns={keeps ? (table) => device.shownColumns(table, who.person!) : undefined}
      />,
      'vi',
      `/${kind}`,
    ),
  };
}

/** The headings of the table, by their words (what follows a heading in its menus is left out). */
const headings = async () => {
  await screen.findAllByRole('columnheader');
  return screen
    .getAllByRole('columnheader')
    .map((head) => head.textContent?.replace(/\s+/g, ' ').trim() ?? '');
};
const has = async (word: string) => (await headings()).some((head) => head.startsWith(word));
const choose = () => screen.getByRole('button', { name: words.column.pickName });
const tick = async (name: string) => {
  await user.click(await screen.findByRole('checkbox', { name }));
};
const head = (word: string) =>
  screen.getAllByRole('columnheader').find((one) => one.textContent?.startsWith(word))!;

describe('the customers’ and the products’ columns are each person’s to choose', () => {
  beforeEach(hideByWidthNow);

  it('with no choice kept each table is today’s: the kind’s own facts and the fields the company ticked, at their widths', async () => {
    drawn('customers');
    const customers = await headings();
    expect(customers.map((one) => one.split(' ')[0])).toEqual(['Tên', 'Số', 'Địa', 'Nhóm', 'Thao']);
    expect(await has(words.lists.columns.note)).toBe(false);
    expect(await has(TAX)).toBe(false);
    expect(head(words.lists.columns.phone).style.width).toBe('115px');
    expect(head(GROUP).style.width).toBe('200px');
    expect(head(GROUP).style.minWidth).toBe('80px');
  });

  it('the root ticks the note and a field of the company’s that is not on, unticks the phone, and the table follows at once, the choice found again after a reload and gone with “Về mặc định”', async () => {
    const first = drawn('customers');
    await headings();
    await user.click(choose());
    await tick(words.lists.columns.note);
    await tick(TAX);
    await tick(words.lists.columns.phone);

    await waitFor(async () => expect(await has(TAX)).toBe(true));
    expect(await has(words.lists.columns.phone)).toBe(false);
    expect(await has(words.lists.columns.note)).toBe(true);
    // the note's words, then an empty one “—”
    const hung = (await screen.findByText('Lấy hàng sáng thứ Hai.')).closest('tr')!;
    expect(within(hung).getByText('0301234567')).toBeTruthy();
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
    // none goes under what it needs, and the table scrolls
    expect(head(TAX).style.minWidth).toBe('140px');
    expect(JSON.parse(first.store.kept.get(keyOf('p-root', 'customers'))!)).toEqual({
      note: true,
      'own:taxId': true,
      phone: false,
    });
    first.unmount();

    const second = drawn('customers', root, first.store);
    expect(await has(TAX)).toBe(true);
    expect(await has(words.lists.columns.phone)).toBe(false);
    await user.click(choose());
    await user.click(await screen.findByRole('button', { name: words.column.pickReset }));
    expect(await has(words.lists.columns.phone)).toBe(true);
    expect(await has(TAX)).toBe(false);
    expect(await has(GROUP)).toBe(true);
    expect(second.store.kept.has(keyOf('p-root', 'customers'))).toBe(false);
    expect(screen.queryByRole('button', { name: words.column.pickReset })).toBeNull();
  });

  it('the products’ table ticks the note, a field and unticks the stock, the price staying at the right', async () => {
    const first = drawn('products');
    await headings();
    expect(head(words.lists.columns.price).getAttribute('style')).toContain('text-align: right');
    await user.click(choose());
    await tick(words.lists.columns.note);
    await tick(WEIGHT);
    await tick(words.lists.columns.stocked);

    await waitFor(async () => expect(await has(WEIGHT)).toBe(true));
    expect(await has(words.lists.columns.stocked)).toBe(false);
    expect(await has(BRAND)).toBe(true);
    const cement = (await screen.findByText('Bao 50 kg.')).closest('tr')!;
    expect(within(cement).getByText('Hà Tiên')).toBeTruthy();
    expect(within(cement).getByText('50')).toBeTruthy();
    expect(JSON.parse(first.store.kept.get(keyOf('p-root', 'products'))!)).toEqual({
      note: true,
      'own:weight': true,
      stocked: false,
    });
    // a price whole, a unit whole
    expect(head(words.lists.columns.price).style.minWidth).toBe('130px');
    expect(head(words.lists.columns.unit).style.minWidth).toBe('115px');
  });

  it('“Về mặc định” is offered only while the choice differs from the default', async () => {
    drawn('customers');
    await headings();
    await user.click(choose());
    await screen.findByRole('dialog');
    expect(screen.queryByRole('button', { name: words.column.pickReset })).toBeNull();
    await tick(words.lists.columns.note);
    expect(screen.getByRole('button', { name: words.column.pickReset })).toBeTruthy();
    await tick(words.lists.columns.note);
    expect(screen.queryByRole('button', { name: words.column.pickReset })).toBeNull();
  });

  it('a second person on the same computer has the default, each keeps their own, and a choice on one list does nothing on the other', async () => {
    const mine = drawn('customers');
    await headings();
    await user.click(choose());
    await tick(words.lists.columns.note);
    expect(await has(words.lists.columns.note)).toBe(true);
    mine.unmount();

    const theirs = drawn('customers', { ...root, person: 'p-other' }, mine.store);
    expect(await has(words.lists.columns.phone)).toBe(true);
    expect(await has(words.lists.columns.note)).toBe(false);
    theirs.unmount();

    const products = drawn('products', root, mine.store);
    expect(await has(words.lists.columns.unit)).toBe(true);
    expect(await has(words.lists.columns.note)).toBe(false);
    products.unmount();

    drawn('customers', root, mine.store);
    expect(await has(words.lists.columns.note)).toBe(true);
  });

  it('the search finds a note only while its column is drawn, and an own field the same', async () => {
    drawn('customers');
    await headings();
    const search = screen.getByRole('textbox', { name: words.staff.search });

    await user.type(search, 'thứ Hai{Enter}');
    await waitFor(() => expect(screen.queryByText('Hưng Thịnh', { exact: false })).toBeNull());

    await user.click(choose());
    await tick(words.lists.columns.note);
    expect(await screen.findByText('Lấy hàng sáng thứ Hai.')).toBeTruthy();

    await user.clear(search);
    await user.type(search, '0301234567{Enter}');
    await waitFor(() => expect(screen.queryByText('Lấy hàng sáng thứ Hai.')).toBeNull());
    await user.click(choose());
    await tick(TAX);
    expect(await screen.findByText('Lấy hàng sáng thứ Hai.')).toBeTruthy();
  });

  it('an own field the company has removed takes its column away and breaks nothing', async () => {
    drawn('customers', root, memory({ [keyOf('p-root', 'customers')]: '{"own:gone":true}' }));

    expect(await has(GROUP)).toBe(true);
    expect(await has('gone')).toBe(false);
    await user.click(choose());
    await screen.findByRole('dialog');
    // the word kept does nothing, and offers no reset
    expect(screen.queryByRole('button', { name: words.column.pickReset })).toBeNull();
  });

  it('a tablet and a phone draw no button and the rows of today, and the choice kept does nothing there', async () => {
    const store = memory({
      [keyOf('p-root', 'customers')]: '{"phone":false,"note":true}',
    });
    atWidth('rows');
    const tablet = drawn('customers', root, store);
    expect((await screen.findAllByTestId('record')).length).toBeGreaterThan(3);
    expect(screen.queryByRole('button', { name: words.column.pickName })).toBeNull();
    expect(screen.queryByRole('columnheader')).toBeNull();
    tablet.unmount();

    atWidth('phone');
    drawn('customers', root, store);
    expect(await screen.findByText('Cô Hạnh, sửa nhà')).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.column.pickName })).toBeNull();
    expect(screen.queryByRole('columnheader')).toBeNull();
  });

  it('a device that keeps nothing still lets the choice last the visit', async () => {
    const bare = drawn('customers', root, memory(), false, false);
    await headings();
    await user.click(choose());
    await tick(words.lists.columns.note);
    expect(await has(words.lists.columns.note)).toBe(true);
    expect([...bare.store.kept.keys()]).toEqual(['credo.client']);
  });

  it('with a column beyond the default ticked the name stays in sight while the table scrolls sideways, on both lists', async () => {
    for (const kind of ['customers', 'products'] as const) {
      const shown = drawn(kind, root, memory({ [keyOf('p-root', kind)]: '{"note":true}' }));
      await headings();
      const sticky = [...document.querySelectorAll('th, td')].filter((cell) =>
        cell.className.includes('first'),
      );
      expect(sticky[0].tagName, kind).toBe('TH');
      expect(sticky.length, kind).toBeGreaterThan(1);
      shown.unmount();
    }
  });

  it('an empty list draws no button', async () => {
    drawn('customers', root, memory(), true);

    expect(await screen.findByText(words.lists.customers.empty)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.column.pickName })).toBeNull();
  });
});

describe('the products’ list offers the stock as two columns', () => {
  beforeEach(hideByWidthNow);

  const HAND = words.lists.stock.hand;
  const HELD = words.lists.stock.held;
  const keyed = (choice: string) => memory({ [keyOf('p-root', 'products')]: choice });

  /** The products' list of a company that keeps goods (two products counted, ten of each), its api's stock copy watched, and its writes marking the copies stale as the app's do. */
  function stocked(
    who: UserView = root,
    store = memory(),
    reading?: (spy: Mock<Api['stockCopy']>, real: Api['stockCopy']) => void,
  ) {
    const device = createDeviceStore(store);
    const { api, shrink } = sceneParts({ language: 'vi', ownStatuses: true });
    const real = api.stockCopy.bind(api);
    const stockCopy = vi.spyOn(api, 'stockCopy');
    reading?.(stockCopy, real);
    const Marked = () => {
      const client = useQueryClient();
      const marked = useMemo(() => withStaleMarks(api, client), [client]);
      return (
        <ListPage
          kind="products"
          api={marked}
          user={who}
          onSignedOut={() => {}}
          onForbidden={() => {}}
          today={() => ''}
          shrink={shrink}
          columnWidths={device.columnWidths}
          shownColumns={(table) => device.shownColumns(table, who.person!)}
        />
      );
    };
    return { api, stockCopy, store, shown: draw(<Marked />, 'vi', '/products'), Marked };
  }
  /** A cell of a product's row, by the heading of its column. */
  const cellOf = async (product: string, column: string) => {
    const heads = await headings();
    const at = heads.findIndex((one) => one.startsWith(column));
    const cells = [...(await screen.findByText(product)).closest('tr')!.querySelectorAll('th, td')];
    return cells[at]?.textContent;
  };

  it('with no tick no call for the figures is made, and the headings are today’s', async () => {
    const { stockCopy } = stocked();
    expect(await has(words.lists.columns.stocked)).toBe(true);
    expect(await has(HAND)).toBe(false);
    expect(await has(HELD)).toBe(false);
    await user.click(choose());
    // both are offered, and neither is on
    expect(await screen.findByRole('checkbox', { name: HAND })).toHaveProperty('checked', false);
    expect(screen.getByRole('checkbox', { name: HELD })).toHaveProperty('checked', false);
    expect(stockCopy).not.toHaveBeenCalled();
  });

  it('the root ticks both and reads, a product a row: the figure where its stock is kept and counted, 0 where kept with none yet, “—” where not kept; kept for the next visit', async () => {
    const first = stocked();
    await headings();
    await user.click(choose());
    await tick(HAND);
    await tick(HELD);

    await waitFor(async () => expect(await cellOf('Xi măng PCB40', HAND)).toBe('10'));
    expect(await cellOf('Xi măng PCB40', HELD)).toBe('0');
    expect(await cellOf('Cát xây tô', HAND)).toBe('10');
    // kept, no record yet
    expect([await cellOf('Đá 1x2', HAND), await cellOf('Đá 1x2', HELD)]).toEqual(['0', '0']);
    // not kept, whatever the copy holds
    const fee = DEMO_PRODUCTS.find((one) => !one.stocked)!;
    expect([await cellOf(fee.name, HAND), await cellOf(fee.name, HELD)]).toEqual(['—', '—']);
    expect(head(HAND).getAttribute('style')).toContain('text-align: right');
    expect(head(HELD).style.minWidth).toBe('150px');
    expect(first.stockCopy).toHaveBeenCalledTimes(1);
    expect(JSON.parse(first.store.kept.get(keyOf('p-root', 'products'))!)).toEqual({
      hand: true,
      held: true,
    });
    first.shown.unmount();

    const second = stocked(root, first.store);
    expect(await has(HAND)).toBe(true);
    await waitFor(async () => expect(await cellOf('Xi măng PCB40', HAND)).toBe('10'));
    second.shown.unmount();
  });

  it('writes a figure as the product’s page does: a fraction with the language’s comma', async () => {
    const { api, shown, Marked } = stocked(root, keyed('{"hand":true,"held":true}'));
    const cement = DEMO_PRODUCTS[1];
    await waitFor(async () => expect(await cellOf(cement.name, HAND)).toBe('10'));
    const marked = withStaleMarks(api, shown.client);
    const read = await marked.getStock(cement.id);
    await marked.countStock(cement.id, { counted: 2_500, version: read.version });
    shown.rerender(<span />);
    shown.rerender(<Marked />);

    await waitFor(async () => expect(await cellOf(cement.name, HAND)).toBe('2,5'));
  });

  it('words-details#30: a figure below zero is in the danger tone with its minus, in either column; zero and a positive figure are plain', async () => {
    const cement = DEMO_PRODUCTS[1];
    stocked(root, keyed('{"hand":true,"held":true}'), (spy, real) => {
      spy.mockImplementation(async (version) => {
        const read = await real(version);
        return read.changed
          ? {
              ...read,
              data: {
                ...read.data,
                records: read.data.records.map((doc) =>
                  doc.record.id === cement.id
                    ? { ...doc, record: { ...doc.record, hand: -3_000, held: 0 } }
                    : doc,
                ),
              },
            }
          : read;
      });
    });
    await waitFor(async () => expect(await cellOf(cement.name, HAND)).toBe('-3'));
    const cells = [...(await screen.findByText(cement.name)).closest('tr')!.querySelectorAll('td')];
    const red = (text: string) =>
      cells.some((cell) => cell.textContent === text && cell.querySelector('[style*="danger"]'));
    expect(red('-3')).toBe(true);
    expect(red('0')).toBe(false);
  });

  it('the figures are not known yet: nothing in the cells of a product that keeps stock, never a 0', async () => {
    const { stockCopy } = stocked(root, keyed('{"hand":true}'), (spy) =>
      spy.mockImplementation(() => new Promise(() => undefined)),
    );
    await headings();
    await waitFor(() => expect(stockCopy).toHaveBeenCalled());
    expect(await cellOf('Xi măng PCB40', HAND)).toBe('');
    expect(await cellOf('Đá 1x2', HAND)).toBe('');
    const fee = DEMO_PRODUCTS.find((one) => !one.stocked)!;
    expect(await cellOf(fee.name, HAND)).toBe('—');
  });

  it('the figures cannot be read and the device holds none: nothing in the cells and one quiet line above the table', async () => {
    stocked(root, keyed('{"held":true}'), (spy) => spy.mockRejectedValue(new Error('down')));
    expect(await screen.findByText(words.lists.stock.readFailed)).toBeTruthy();
    expect(await cellOf('Xi măng PCB40', HELD)).toBe('');
    expect(screen.queryByText('0', { selector: 'td' })).toBeNull();
  });

  it('a count or an order confirmed marks the figures stale, so the list read again at its next visit shows them moved', async () => {
    const { api, shown, Marked, stockCopy } = stocked(root, keyed('{"hand":true,"held":true}'));
    const cement = DEMO_PRODUCTS[1];
    await waitFor(async () => expect(await cellOf(cement.name, HELD)).toBe('0'));
    expect(stockCopy).toHaveBeenCalledTimes(1);

    // an order confirmed by another screen holds three of the cement
    const marked = withStaleMarks(api, shown.client);
    const made = await firstMade(
      marked.createOrder({
        id: newFiledId('orders', DEMO_TODAY, newId()),
        customerId: DEMO_CUSTOMERS[0].id,
        lines: [{ productId: cement.id, quantity: 3 }],
        extra: {},
      }),
    );
    await confirmThenSend(marked, made.record.id, {
      id: newFiledId('deliveries', DEMO_TODAY, newId()),
      version: made.v,
      driverId: DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0005')!.id,
      day: DEMO_TODAY,
    });
    shown.rerender(<span />);
    shown.rerender(<Marked />);

    await waitFor(async () => expect(await cellOf(cement.name, HELD)).toBe('3'));
    expect(stockCopy.mock.calls.length).toBeGreaterThan(1);
    expect(await cellOf(cement.name, HAND)).toBe('10');
  });

  it('the list’s “check now” checks the figures with the list while a column is drawn', async () => {
    const { stockCopy, api } = stocked(root, keyed('{"hand":true}'));
    const productsCopy = vi.spyOn(api, 'productsCopy');
    await waitFor(async () => expect(await cellOf('Xi măng PCB40', HAND)).toBe('10'));
    const before = [stockCopy.mock.calls.length, productsCopy.mock.calls.length];
    await user.click(await screen.findByRole('button', { name: words.common.copyRefresh }));
    await waitFor(() => expect(stockCopy.mock.calls.length).toBe(before[0] + 1));
    expect(productsCopy.mock.calls.length).toBe(before[1] + 1);
  });

  it('a tablet and a phone draw none and ask for none, whatever the choice kept', async () => {
    for (const width of ['rows', 'phone'] as const) {
      atWidth(width);
      const { stockCopy, shown } = stocked(root, keyed('{"hand":true,"held":true}'));
      expect(await screen.findByText('Xi măng PCB40'), width).toBeTruthy();
      expect(screen.queryByRole('columnheader'), width).toBeNull();
      expect(stockCopy, width).not.toHaveBeenCalled();
      shown.unmount();
    }
  });

  it('the customers’ list has no figure to offer and asks for none', async () => {
    const { api } = sceneParts({ language: 'vi', ownStatuses: true });
    const stockCopy = vi.spyOn(api, 'stockCopy');
    drawn('customers', root, keyedCustomers());
    await headings();
    expect(await has(HAND)).toBe(false);
    expect(stockCopy).not.toHaveBeenCalled();
  });

  it('a person who may not see the products is offered none: their choice names a column that is not there', async () => {
    const reader: UserView = { name: 'reader', root: false, permissions: {}, person: 'p-reader' };
    const device = memory({ [keyOf('p-reader', 'products')]: '{"hand":true}' });
    const { stockCopy } = stocked(reader, device);
    expect(await has(words.lists.columns.unit)).toBe(true);
    expect(await has(HAND)).toBe(false);
    expect(stockCopy).not.toHaveBeenCalled();
  });
});

const keyedCustomers = () => memory({ [keyOf('p-root', 'customers')]: '{"hand":true}' });
