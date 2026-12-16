import type { UserView } from '@credo/shared';
import { DEMO_CODE } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { createDeviceStore } from '../../device';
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
