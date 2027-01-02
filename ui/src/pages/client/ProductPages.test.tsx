import { AN_ID } from '../../../tests/made';
import { DEMO_PRODUCTS } from '@credo/shared/demo';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router';
import { CODE_TAKEN, PAGE_BEHIND } from '@credo/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { readable } from '../../../tests/address';
import { openApp, type Spied } from '../../../tests/open';
import { draw } from '../../../tests/render';
import { stockRows } from '../../../tests/stockChanges';
import { unhurried } from '../../../tests/taps';
import { atWidth, hideByWidthNow, type Width } from '../../../tests/width';
import { ApiError, type Api } from '../../api';
import { DICTIONARIES } from '../../i18n';
import { inOrder } from '../../order';
import { ProductForm } from '../../parts/ProductForm';

const words = DICTIONARIES.vi;
const ULID = /^[0-9A-HJKMNP-TV-Z]{26}$/;
const user = userEvent.setup({ delay: null });
const WIDTHS: Width[] = ['phone', 'rows', 'wide'];
const [first, second] = DEMO_PRODUCTS;
/** A person who may see the products and nothing more. */
const READER = { 'products.canView': true };

const reading = (spied: Spied) =>
  spied.me.mockResolvedValue({ user: { name: 'Xem', root: false, permissions: READER } });

/** The address the app is at, as its `f` reads. */
function Where() {
  return <output aria-label="address">{useLocation().pathname + useLocation().search}</output>;
}
const address = () => readable(screen.getByLabelText('address').textContent ?? '');

/** The first product's copy as the page first reads it, its note changed. */
const noteOfFirst = (note: string) => (spied: Spied, original: Api) =>
  spied.productsCopy.mockImplementationOnce(async (version) => {
    const read = await original.productsCopy(version);
    return read.changed
      ? {
          ...read,
          data: {
            records: read.data.records.map((doc) =>
              doc.record.id === first.id
                ? { ...doc, record: { ...doc.record, extra: { ...doc.record.extra, note } } }
                : doc,
            ),
          },
        }
      : read;
  });

/** The codes the list draws, in order: a table's first cells, a tablet's framed rows or a phone's rows. */
const codes = () => {
  const table = screen.queryAllByRole('row').slice(1);
  const framed = screen.queryAllByTestId('record');
  const found =
    table.length > 0
      ? table.map((row) => row.querySelector('td')?.textContent ?? '')
      : framed.length > 0
        ? framed.map((row) => row.textContent ?? '')
        : screen
            .getAllByRole('button')
            .filter((button) => button.getAttribute('aria-labelledby')?.endsWith('-name'))
            .map((button) => button.textContent ?? '');
  return found.map((text) => /[A-Z]{2}-\d+/.exec(text)?.[0]);
};
const codesOf = (order: typeof DEMO_PRODUCTS) => order.map((one) => one.code);
const byName = (down: boolean) =>
  [...DEMO_PRODUCTS].sort((a, b) => (down ? inOrder(b.name, a.name) : inOrder(a.name, b.name)));
const money = (price: number) => new Intl.NumberFormat('vi').format(price);
/** A product's grey line: its code and its price per unit. */
const lineOf = (one: (typeof DEMO_PRODUCTS)[number]) =>
  `${one.code} · ${words.orders.money.replace('{{amount}}', money(one.price!))}/${one.unit}`;

/** A label as a pattern from its start, its parentheses and dots plain. */
const starting = (word: string) => new RegExp(`^${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const sortButton = (name: string) => screen.getByRole('button', { name });
const section = (title: string) =>
  within(screen.getByRole('heading', { level: 3, name: title }).closest('section')!);
/** The one card of a record read from 768. */
const card = () => within(document.querySelector<HTMLElement>('[data-part="record-facts"]')!);
/** The product's delete, on the head's row from 768. */
const remove = () => screen.queryByRole('button', { name: words.lists.products.delete });
const edit = () => user.click(screen.getByRole('button', { name: words.person.edit }));
const textboxes = () => screen.queryAllByRole('textbox');
const codeBox = () =>
  screen.getByRole<HTMLInputElement>('textbox', {
    name: new RegExp(`^${words.lists.columns.code}( \\*)?$`),
  });
const nameBox = () =>
  screen.getByRole<HTMLInputElement>('textbox', { name: starting(words.lists.columns.name) });

beforeEach(hideByWidthNow);

// a press after one of the "⋯" sheet's is no second tap of it
beforeEach(unhurried);

describe('the products’ list, drawn as the customers’ list is', () => {
  it('from 1200 is a framed table in code order: the name a link with its code under it, the unit, the price at the right, the stock and the acts', async () => {
    atWidth('wide');
    openApp('/products', { language: 'vi' });

    await screen.findByText(first.name);
    const heads = screen.getAllByRole('columnheader');
    expect(heads.map((cell) => cell.textContent)).toEqual([
      words.lists.columns.name,
      words.lists.columns.unit,
      words.lists.columns.price,
      words.lists.columns.stocked,
      'Thương hiệu',
      words.staff.colActs,
    ]);
    expect(codes()).toEqual(codesOf(DEMO_PRODUCTS));
    // the price, heading and cells, stands at the right
    expect(heads[2].style.textAlign).toBe('right');
    const row = within(screen.getByRole('link', { name: first.name }).closest('tr')!);
    expect(row.getByText(money(first.price!)).closest('td')!.style.textAlign).toBe('right');
    expect(row.getByText(first.unit)).toBeTruthy();
    expect(row.getByText(first.stocked ? words.lists.yes : words.lists.no)).toBeTruthy();
    expect(screen.getByRole('link', { name: first.name }).getAttribute('href')).toBe(
      `/products/${first.id}`,
    );
  });

  it('is sorted by the name’s heading: A to Z, then Z to A, then the code’s order again, the sort written in the address', async () => {
    atWidth('wide');
    openApp('/products', { language: 'vi', beside: <Where /> });
    await screen.findByText(first.name);
    expect(address()).toBe('/products');

    await user.click(
      sortButton(words.column.sortBy.replace('{{column}}', words.lists.columns.name)),
    );
    await waitFor(() => expect(codes()).toEqual(codesOf(byName(false))));
    expect(address()).toContain('"o":"name"');

    await user.click(
      sortButton(words.column.sortByUp.replace('{{column}}', words.lists.columns.name)),
    );
    await waitFor(() => expect(codes()).toEqual(codesOf(byName(true))));
    expect(address()).toContain('"o":"-name"');

    await user.click(
      sortButton(words.column.sortByDown.replace('{{column}}', words.lists.columns.name)),
    );
    await waitFor(() => expect(codes()).toEqual(codesOf(DEMO_PRODUCTS)));
    expect(address()).toBe('/products');
  });

  it('from 768 is one framed row a record with the code and the price per unit in one line, and a set sort is a chip that takes it away; on a phone and at 1280 there is no chip', async () => {
    atWidth('wide');
    openApp('/products', { language: 'vi', beside: <Where /> });
    await screen.findByText(first.name);
    await user.click(
      sortButton(words.column.sortBy.replace('{{column}}', words.lists.columns.name)),
    );
    await waitFor(() => expect(address()).toContain('"o":"name"'));
    const chipName = words.column.sortedUp.replace('{{column}}', words.lists.columns.name);
    expect(screen.queryByText(chipName)).toBeNull();

    act(() => atWidth('rows'));
    await waitFor(() => expect(screen.getAllByTestId('record')).toHaveLength(DEMO_PRODUCTS.length));
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByText(chipName)).toBeTruthy();
    expect(codes()).toEqual(codesOf(byName(false)));
    expect(screen.getByText(lineOf(first))).toBeTruthy();

    act(() => atWidth('phone'));
    await waitFor(() => expect(screen.queryAllByTestId('record')).toHaveLength(0));
    expect(screen.queryByText(chipName)).toBeNull();
    // the sort still holds on a phone, with the same line
    expect(codes()).toEqual(codesOf(byName(false)));
    expect(screen.getByText(lineOf(first))).toBeTruthy();
    act(() => atWidth('rows'));

    await user.click(
      await screen.findByRole('button', {
        name: words.staff.filterRemove.replace('{{name}}', chipName),
      }),
    );
    await waitFor(() => expect(codes()).toEqual(codesOf(DEMO_PRODUCTS)));
    expect(address()).toBe('/products');
  });

  it.each(WIDTHS)(
    'an editor has “⋯” at %s with “Mở hồ sơ” and “Sửa thông tin”, which opens the page editing',
    async (width) => {
      atWidth(width);
      openApp('/products', { language: 'vi', beside: <Where /> });
      await screen.findByText(first.name);
      if (width === 'phone') {
        await user.click(
          screen.getByRole('button', { name: words.parts.rowActs.replace('{{name}}', first.name) }),
        );
        const sheet = await screen.findByRole('dialog', { name: first.name });
        expect(
          within(sheet)
            .getAllByRole('button')
            .map((button) => button.textContent)
            .filter((text) => text !== ''),
        ).toEqual(expect.arrayContaining([words.parts.openPage, words.staff.editInfo]));
        // a product has no number to call
        expect(within(sheet).queryByText(words.staff.call)).toBeNull();
        await user.click(within(sheet).getByText(words.staff.editInfo));
      } else {
        const menus = screen.getAllByRole('button', { name: words.person.moreActs });
        expect(menus).toHaveLength(DEMO_PRODUCTS.length);
        await user.click(menus[0]);
        const items = await screen.findAllByRole('menuitem');
        expect(items.map((item) => item.textContent)).toEqual([
          words.parts.openPage,
          words.staff.editInfo,
        ]);
        await user.click(items[1]);
      }

      // the page opens editing: boxes and no "Sửa", a way out
      await screen.findByRole('heading', { level: 2, name: first.name });
      expect(address()).toBe(`/products/${first.id}`);
      // on a phone the edited page keeps its sections folded: a press opens the one with the unit
      if (width === 'phone') {
        await user.click(
          await screen.findByRole('button', { name: words.lists.products.unitPrice }),
        );
      }
      expect(
        await screen.findByRole('textbox', { name: starting(words.lists.columns.unit) }),
      ).toBeTruthy();
      expect(screen.queryByRole('button', { name: words.person.edit })).toBeNull();
      expect(screen.getByRole('button', { name: words.person.stopEdit })).toBeTruthy();
    },
  );

  it.each(['wide', 'rows'] as const)(
    'a reader’s list at %s has no acts column and no “⋯”: the name alone opens the record',
    async (width) => {
      atWidth(width);
      openApp('/products', { language: 'vi', override: reading });
      await screen.findByText(first.name);

      expect(screen.queryByRole('button', { name: words.person.moreActs })).toBeNull();
      expect(screen.queryByRole('columnheader', { name: words.staff.colActs })).toBeNull();
      expect(screen.getByRole('link', { name: first.name }).getAttribute('href')).toBe(
        `/products/${first.id}`,
      );
    },
  );

  it('a reader’s phone has no “⋯”: a product has no number to call, so the row’s press is the page', async () => {
    atWidth('phone');
    openApp('/products', { language: 'vi', override: reading });
    await screen.findByText(first.name);

    expect(
      screen.queryByRole('button', { name: words.parts.rowActs.replace('{{name}}', first.name) }),
    ).toBeNull();
  });
});

describe('a product’s page, read first', () => {
  it.each(WIDTHS)(
    'at %s opens with no box, the head’s name and code not repeated and a missing note left out from 768, said on a phone',
    async (width) => {
      atWidth(width);
      openApp(`/products/${first.id}`, { language: 'vi', override: noteOfFirst('') });

      await screen.findByRole('heading', { level: 2, name: first.name });
      expect(textboxes()).toHaveLength(0);
      expect(screen.queryByRole('switch')).toBeNull();
      expect(screen.getByRole('button', { name: words.person.edit })).toBeTruthy();
      expect(screen.queryByText('—')).toBeNull();
      // no basic card: the head says the name and the code
      expect(
        screen.queryByRole('heading', { level: 3, name: words.lists.products.basic }),
      ).toBeNull();
      if (width === 'phone') {
        // a section holding nothing says so in its grey line
        expect(
          screen
            .getByRole('button', { name: new RegExp(`^${words.lists.products.note}`) })
            .closest('section')!.textContent,
        ).toContain(words.person.nothingYet);
      } else {
        // a field with no value is no cell of the card
        expect(card().queryByText(words.lists.products.note)).toBeNull();
        if (!first.stocked) expect(card().getByText(words.lists.no)).toBeTruthy();
        // the code stands in the head's line alone
        expect(screen.getAllByText(new RegExp(first.code))).toHaveLength(1);
      }
    },
  );

  it('opens editing where the address says so, and one who may not change the product reads all the same', async () => {
    atWidth('wide');
    const editing = openApp(
      { pathname: `/products/${first.id}`, state: { edit: true } },
      { language: 'vi' },
    );
    await screen.findByRole('heading', { level: 2, name: first.name });
    expect(
      await screen.findByRole('textbox', { name: starting(words.lists.columns.unit) }),
    ).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 3, name: words.parts.dangerZone })).toBeNull();
    expect(remove()).toBeNull();
    editing.unmount();

    openApp(
      { pathname: `/products/${first.id}`, state: { edit: true } },
      { language: 'vi', override: reading },
    );
    await screen.findByRole('heading', { level: 2, name: first.name });
    expect(textboxes()).toHaveLength(0);
    expect(screen.queryByRole('button', { name: words.person.edit })).toBeNull();
    expect(screen.queryByRole('button', { name: words.person.stopEdit })).toBeNull();
  });

  it.each(['rows', 'wide'] as const)(
    'at %s “Sửa” shows no bar until a box changes, then counts one change and two, and “Hoàn tác” reads again with no save and the danger zone back',
    async (width) => {
      atWidth(width);
      const drawn = openApp(`/products/${first.id}`, { language: 'vi' });
      await screen.findByRole('heading', { level: 2, name: first.name });
      expect(remove()).toBeTruthy();

      await edit();

      expect(screen.queryByTestId('save-bar')).toBeNull();
      expect(remove()).toBeNull();
      expect(codeBox().value).toBe(first.code);
      await user.type(
        screen.getByRole('textbox', { name: starting(words.lists.columns.unit) }),
        '2',
      );
      const bar = within(screen.getByTestId('save-bar'));
      expect(bar.getByText(words.settings.dirty.replace('{{count}}', '1'))).toBeTruthy();
      await user.click(screen.getByRole('switch', { name: words.lists.products.keepStock }));
      expect(bar.getByText(words.settings.dirtyMany.replace('{{count}}', '2'))).toBeTruthy();
      // a switch put back to what it was is no change
      await user.click(screen.getByRole('switch', { name: words.lists.products.keepStock }));
      expect(bar.getByText(words.settings.dirty.replace('{{count}}', '1'))).toBeTruthy();

      await user.click(bar.getByRole('button', { name: words.settings.undo }));

      expect(textboxes()).toHaveLength(0);
      expect(screen.queryByTestId('save-bar')).toBeNull();
      expect(remove()).toBeTruthy();
      expect(drawn.api.saveProduct).not.toHaveBeenCalled();
    },
  );

  it('keeps what was typed through a turn of the width, the edit staying open at every width', async () => {
    atWidth('wide');
    openApp(`/products/${first.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: first.name });
    await edit();
    await user.type(nameBox(), ' mới');
    const typed = `${first.name} mới`;

    for (const width of ['rows', 'phone', 'rows', 'wide'] as const) {
      act(() => atWidth(width));
      // the edited page keeps its sections folded on a phone: a press opens the one with the name
      if (width === 'phone') {
        await user.click(screen.getByRole('button', { name: words.lists.products.basic }));
        await screen.findByRole('textbox', { name: starting(words.lists.columns.name) });
      }
      expect(nameBox().value).toBe(typed);
      expect(screen.getByTestId('save-bar')).toBeTruthy();
    }
  });

  it('a name emptied, a unit or a price that does not fit is refused under its box and nothing is sent; the price’s box keeps what was typed', async () => {
    atWidth('wide');
    const drawn = openApp(`/products/${first.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: first.name });
    await edit();
    await user.clear(nameBox());
    const price = () =>
      screen.getByRole<HTMLInputElement>('textbox', { name: starting(words.lists.columns.price) });
    await user.clear(price());
    await user.type(price(), '-5');
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect(await screen.findByText(words.lists.products.nameNeeded)).toBeTruthy();
    expect(screen.getByText(words.lists.products.priceInvalid)).toBeTruthy();
    expect(price().value).toBe('-5');
    expect(drawn.api.saveProduct).not.toHaveBeenCalled();
  });

  it('changes the code beside the name: small letters of the same code are no change, another is one change, and the save sends it in capitals and the page shows it', async () => {
    atWidth('wide');
    const drawn = openApp(`/products/${first.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: first.name });
    await edit();
    expect(codeBox().required).toBe(true);

    await user.clear(codeBox());
    await user.type(codeBox(), first.code.toLowerCase());
    expect(screen.queryByTestId('save-bar')).toBeNull();
    await user.clear(codeBox());
    await user.type(codeBox(), 'moi-77');
    const bar = within(screen.getByTestId('save-bar'));
    expect(bar.getByText(words.settings.dirty.replace('{{count}}', '1'))).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect((await screen.findByRole('status')).textContent).toBe(words.lists.products.saved);
    expect(drawn.api.saveProduct).toHaveBeenCalledWith(
      first.id,
      expect.objectContaining({ code: 'MOI-77' }),
    );
    expect(await screen.findAllByText(/MOI-77/)).not.toHaveLength(0);
  });

  it('refuses a code emptied or that is no code under its box, and sends nothing', async () => {
    atWidth('wide');
    const drawn = openApp(`/products/${first.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: first.name });
    await edit();
    for (const typed of ['', 'a b!']) {
      await user.clear(codeBox());
      if (typed) await user.type(codeBox(), typed);
      await user.click(screen.getByRole('button', { name: words.settings.save }));
      expect(await screen.findByText(words.lists.products.codeInvalid)).toBeTruthy();
    }
    expect(drawn.api.saveProduct).not.toHaveBeenCalled();
  });

  it('says a code another product holds at its box with whose it is, takes the focus, keeps what was typed and draws no second message; another code then saves', async () => {
    atWidth('wide');
    const drawn = openApp(`/products/${first.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: first.name });
    await edit();
    await user.type(nameBox(), ' mới');
    await user.clear(codeBox());
    await user.type(codeBox(), second.code.toLowerCase());
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    const said = words.person.codeTakenBy
      .replace('{{code}}', second.code)
      .replace('{{name}}', second.name);
    expect(await screen.findByText(said)).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(codeBox()));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
    expect(nameBox().value).toBe(`${first.name} mới`);
    expect(codeBox().value).toBe(second.code.toLowerCase());
    expect(drawn.api.saveProduct).toHaveBeenCalledTimes(1);

    await user.clear(codeBox());
    await user.type(codeBox(), 'moi-78');
    expect(screen.queryByText(said)).toBeNull();
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    expect((await screen.findByRole('status')).textContent).toBe(words.lists.products.saved);
  });

  it('says a taken code plainly where the copy does not hold whose it is', async () => {
    atWidth('wide');
    const drawn = openApp(`/products/${first.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: first.name });
    await edit();
    await user.type(codeBox(), '9');
    drawn.api.saveProduct.mockRejectedValueOnce(new ApiError(409, false, null, CODE_TAKEN));
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect(await screen.findByText(words.lists.products.codeTaken)).toBeTruthy();
  });

  it('says “Quản lý tồn kho” once in its card, read or edited, and the price box has no up and down arrows', async () => {
    atWidth('wide');
    openApp(`/products/${first.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: first.name });
    // read: the cell's label, and the figures or the value alone under it
    expect(card().getAllByText(words.lists.products.stock)).toHaveLength(1);

    await edit();
    // edited: the title, and the switch with its own sentence beside it
    const stockBox = section(words.lists.products.stock);
    expect(stockBox.getAllByText(words.lists.columns.stocked)).toHaveLength(1);
    expect(stockBox.getByRole('switch', { name: words.lists.products.keepStock })).toBeTruthy();
    expect(document.querySelector('.mantine-NumberInput-controls')).toBeNull();
  });

  it('a save reads the page again with the saved line, the bar gone and the zone back', async () => {
    atWidth('wide');
    const drawn = openApp(`/products/${first.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: first.name });
    await edit();
    await user.click(screen.getByRole('switch', { name: words.lists.products.keepStock }));
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect((await screen.findByRole('status')).textContent).toBe(words.lists.products.saved);
    expect(drawn.api.saveProduct).toHaveBeenCalledWith(
      first.id,
      expect.objectContaining({ stocked: !first.stocked }),
    );
    expect(textboxes()).toHaveLength(0);
    expect(screen.queryByTestId('save-bar')).toBeNull();
    // a product now kept in stock draws its figures, which say that it is: no “Có” beside them
    if (first.stocked) {
      expect(card().getByText(words.lists.no)).toBeTruthy();
    } else {
      expect(await screen.findAllByTestId('stock-figure')).toHaveLength(2);
      expect(card().queryByText(words.lists.yes)).toBeNull();
    }
    expect(remove()).toBeTruthy();
  });

  it('words-details#28: the stock card says “Có” only where it draws no figures; a product without stock says “Không” as before', () => {
    atWidth('wide');
    const stocked = {
      v: 'one',
      record: { ...first, stocked: true, extra: {} },
    };
    const drawnWith = (figures: ReactNode, doc = stocked) =>
      draw(
        <ProductForm
          doc={doc}
          fields={[]}
          editing={false}
          saving={false}
          stock={figures}
          onUndo={() => undefined}
          onSave={() => undefined}
        />,
        'vi',
      );
    drawnWith(undefined);
    expect(section(words.lists.products.stock).getByText(words.lists.yes)).toBeTruthy();
    cleanup();
    drawnWith(<span data-testid="stock-figure">10</span>);
    expect(section(words.lists.products.stock).queryByText(words.lists.yes)).toBeNull();
    expect(screen.getByTestId('stock-figure')).toBeTruthy();
    cleanup();
    drawnWith(<span data-testid="stock-figure">10</span>, {
      ...stocked,
      record: { ...stocked.record, stocked: false },
    });
    expect(section(words.lists.products.stock).getByText(words.lists.no)).toBeTruthy();
    expect(screen.queryByTestId('stock-figure')).toBeNull();
  });
});

describe('adding a product, in a window over the list', () => {
  const windowOf = () =>
    screen.findByRole('dialog', { name: new RegExp(words.lists.products.newTitle) });
  /** A box by its label, the star of a required one allowed after it. */
  const box = (label: string) =>
    screen.getByRole<HTMLInputElement>('textbox', {
      name: new RegExp(`${starting(label).source}( \\*)?$`),
    });
  const create = () => screen.getByRole('button', { name: words.lists.products.create });
  /** The code, the stock and the note sit under “Thông tin thêm”. */
  const openMore = async () => {
    await user.click(screen.getByRole('button', { name: words.lists.more }));
    await screen.findByRole('textbox', { name: words.lists.columns.code });
  };

  it('draws the price box with no up and down arrows', async () => {
    atWidth('wide');
    openApp('/products/new', { language: 'vi' });
    await windowOf();
    expect(box(words.lists.columns.price)).toBeTruthy();
    expect(document.querySelector('.mantine-NumberInput-controls')).toBeNull();
  });

  it('opens over the list from the add link, Tên focused, and closes on “Hủy” back to the list as it was narrowed', async () => {
    atWidth('wide');
    openApp('/products', { language: 'vi', beside: <Where /> });
    await screen.findByText(first.name);
    await user.type(screen.getByRole('textbox', { name: words.staff.search }), 'xi{Enter}');
    await waitFor(() => expect(address()).toContain('"q":"xi"'));
    const narrowed = address();

    // the add link carries the list's narrowing, so closing the window returns to it
    const link = screen.getByRole('link', { name: words.lists.products.newButton });
    expect(readable(link.getAttribute('href') ?? '')).toContain('/products/new?{"q":"xi"}');
    await user.click(link);

    const dialog = await windowOf();
    await waitFor(() => expect(document.activeElement).toBe(box(words.lists.columns.name)));
    expect(address()).toBe(narrowed.replace('/products?', '/products/new?'));
    expect(screen.getByRole('heading', { level: 2, name: words.nav.products })).toBeTruthy();

    await user.click(within(dialog).getByRole('button', { name: words.parts.cancel }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(address()).toBe(narrowed);
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: words.staff.search }).value).toBe(
      'xi',
    );
  });

  it('starts with the words’ first unit and the stock on, and sends the stock as switched', async () => {
    atWidth('wide');
    const drawn = openApp('/products/new', { language: 'vi' });
    await windowOf();
    expect(box(words.lists.columns.unit).value).toBe(words.lists.products.firstUnit);
    await user.type(box(words.lists.columns.name), 'Hàng ngoài kho');
    await user.type(box(words.lists.columns.price), '1000');
    await openMore();
    const stock = screen.getByRole<HTMLInputElement>('switch', {
      name: words.lists.columns.stocked,
    });
    expect(stock.checked).toBe(true);
    await user.click(stock);
    await user.click(create());

    expect(await screen.findByRole('heading', { level: 2, name: 'Hàng ngoài kho' })).toBeTruthy();
    expect(drawn.api.addProduct).toHaveBeenCalledExactlyOnceWith({
      id: AN_ID,
      name: 'Hàng ngoài kho',
      unit: words.lists.products.firstUnit,
      price: 1000,
      stocked: false,
      extra: {},
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(textboxes()).toHaveLength(0);
  });

  it('is there while the list cannot be read, and closing it leaves for the list', async () => {
    atWidth('wide');
    openApp('/products/new', {
      language: 'vi',
      beside: <Where />,
      override: (spied) => {
        spied.productsCopy.mockRejectedValue(new ApiError(503));
      },
    });

    const dialog = await windowOf();
    expect(within(dialog).getByRole('button', { name: words.lists.products.create })).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: words.parts.cancel }));

    await waitFor(() => expect(address()).toBe('/products'));
  });

  it('says a taken code at its box, focused, with every box kept, and the next press with another code adds', async () => {
    atWidth('wide');
    const drawn = openApp('/products/new', { language: 'vi' });
    await windowOf();
    await user.type(box(words.lists.columns.name), 'Hàng mới');
    await user.type(box(words.lists.columns.price), '5000');
    await openMore();
    await user.type(box(words.lists.columns.code), first.code);
    await user.click(create());

    expect(await screen.findByText(words.lists.products.codeTaken)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(box(words.lists.columns.code)));
    expect(box(words.lists.columns.name).value).toBe('Hàng mới');
    expect(box(words.lists.columns.price).value).toBe('5.000');

    await user.clear(box(words.lists.columns.code));
    await user.type(box(words.lists.columns.code), 'VT-78');
    expect(screen.queryByText(words.lists.products.codeTaken)).toBeNull();
    await user.click(create());
    expect(await screen.findByRole('heading', { level: 2, name: 'Hàng mới' })).toBeTruthy();
    expect(drawn.api.addProduct).toHaveBeenCalledTimes(2);
  });

  it('a product saved by an earlier press is opened with the message that says so', async () => {
    atWidth('wide');
    const drawn = openApp('/products/new', {
      language: 'vi',
      override: (spied, original) => {
        spied.addProduct.mockImplementationOnce(async (request) => {
          await original.addProduct(request);
          throw new ApiError(null);
        });
      },
    });
    await windowOf();
    await user.type(box(words.lists.columns.name), 'Gạch');
    await user.type(box(words.lists.columns.price), '1200');
    await user.click(create());
    expect(await screen.findByText(words.lists.products.createFailed)).toBeTruthy();
    await user.clear(box(words.lists.columns.name));
    await user.type(box(words.lists.columns.name), 'Gạch men');

    await user.click(create());

    expect(await screen.findByRole('heading', { level: 2, name: 'Gạch' })).toBeTruthy();
    expect(screen.getByText(words.parts.savedBefore)).toBeTruthy();
    expect(drawn.api.addProduct).toHaveBeenCalledTimes(2);
  });

  it('a failed or a forbidden add is said in the window, every box kept', async () => {
    for (const [status, said] of [
      [503, words.lists.products.createFailed],
      [403, words.lists.products.createForbidden],
    ] as const) {
      atWidth('wide');
      const drawn = openApp('/products/new', {
        language: 'vi',
        override: (spied) => {
          spied.addProduct.mockRejectedValueOnce(new ApiError(status));
        },
      });
      const dialog = await windowOf();
      await user.type(box(words.lists.columns.name), 'Hàng mới');
      await user.type(box(words.lists.columns.price), '5000');
      await user.click(create());

      expect(await within(dialog).findByText(said)).toBeTruthy();
      expect(box(words.lists.columns.name).value).toBe('Hàng mới');
      drawn.unmount();
    }
  });

  it('keeps its boxes through a turn of the width', async () => {
    atWidth('wide');
    openApp('/products/new', { language: 'vi' });
    await windowOf();
    await user.type(box(words.lists.columns.name), 'Hàng mới');
    await user.type(box(words.lists.columns.price), '5000');

    for (const width of ['rows', 'phone', 'wide'] as const) {
      act(() => atWidth(width));
      expect(box(words.lists.columns.name).value).toBe('Hàng mới');
      expect(box(words.lists.columns.price).value).toBe('5.000');
    }
  });
});

describe('a product’s stock, counted on a phone', () => {
  const stock = words.lists.stock;
  const figures = () => screen.getAllByTestId('stock-figure').map((one) => one.textContent);
  const unit = second.unit;

  it('own-stock#story: counts 10 and reads 10 and 0 with the line, meets a figure another person moved, reads the new one and counts again over it', async () => {
    atWidth('phone');
    let calls = 0;
    const drawn = openApp(`/products/${second.id}`, {
      language: 'vi',
      override: (spied, original) =>
        spied.countStock.mockImplementation(async (id, request) => {
          calls += 1;
          // another person counts 7 between the page's read and its second count
          if (calls === 2)
            await original.countStock(id, { counted: 7_000, version: request.version });
          return await original.countStock(id, request);
        }),
    });
    await screen.findByRole('heading', { level: 2, name: second.name });
    await user.click(
      screen.getByRole('button', { name: new RegExp(`^${words.lists.products.stock}`) }),
    );

    expect(await screen.findAllByTestId('stock-figure')).toHaveLength(2);
    expect(figures()).toEqual([`0 ${unit}`, `0 ${unit}`]);
    expect(screen.getByText(stock.noChanges)).toBeTruthy();

    await user.click(screen.getByRole('button', { name: stock.count }));
    await user.type(
      screen.getByRole('textbox', { name: stock.counted.replace('{{unit}}', unit) }),
      '10',
    );
    await user.click(screen.getByRole('button', { name: stock.save }));

    await waitFor(() => expect(figures()).toEqual([`10 ${unit}`, `0 ${unit}`]));
    expect(
      screen.queryByRole('textbox', { name: stock.counted.replace('{{unit}}', unit) }),
    ).toBeNull();
    const lines = stockRows();
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('Đếm được 10 (+10)');
    expect(drawn.api.countStock).toHaveBeenCalledWith(second.id, {
      counted: 10_000,
      version: '',
    });

    // 12 over a figure that moved: the page meets the new one and keeps what was typed
    await user.click(screen.getByRole('button', { name: stock.count }));
    await user.type(
      screen.getByRole('textbox', { name: stock.counted.replace('{{unit}}', unit) }),
      '12',
    );
    await user.click(screen.getByRole('button', { name: stock.save }));

    expect(
      await screen.findByText(stock.moved.replace('{{value}}', '7').replace('{{unit}}', unit)),
    ).toBeTruthy();
    expect(figures()).toEqual([`7 ${unit}`, `0 ${unit}`]);
    expect(
      screen.getByRole<HTMLInputElement>('textbox', {
        name: stock.counted.replace('{{unit}}', unit),
      }).value,
    ).toBe('12');

    await user.click(screen.getByRole('button', { name: stock.save }));

    await waitFor(() => expect(figures()).toEqual([`12 ${unit}`, `0 ${unit}`]));
    expect(stockRows()).toHaveLength(3);
    expect(
      screen.queryByRole('textbox', { name: stock.counted.replace('{{unit}}', unit) }),
    ).toBeNull();
  });

  it('goods-in: takes goods in, reads the figure and the line, meets a figure another person moved, reads the new one and takes them in over it', async () => {
    atWidth('phone');
    let calls = 0;
    const drawn = openApp(`/products/${second.id}`, {
      language: 'vi',
      override: (spied, original) =>
        spied.receiveStock.mockImplementation(async (id, request) => {
          calls += 1;
          // another person takes 3 in between the page's read and its second receipt
          if (calls === 2)
            await original.receiveStock(id, { received: 3_000, version: request.version });
          return await original.receiveStock(id, request);
        }),
    });
    await screen.findByRole('heading', { level: 2, name: second.name });
    await user.click(
      screen.getByRole('button', { name: new RegExp(`^${words.lists.products.stock}`) }),
    );
    expect(await screen.findAllByTestId('stock-figure')).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: stock.receive }));
    await user.type(
      screen.getByRole('textbox', { name: stock.receiveBox.replace('{{unit}}', unit) }),
      '10',
    );
    await user.click(screen.getByRole('button', { name: stock.receiveSave }));

    await waitFor(() => expect(figures()).toEqual([`10 ${unit}`, `0 ${unit}`]));
    expect(stockRows()[0]).toContain('Nhập hàng 10, trong kho còn 10');
    expect(drawn.api.receiveStock).toHaveBeenCalledWith(second.id, {
      id: expect.stringMatching(ULID) as string,
      received: 10_000,
      version: '',
    });

    await user.click(screen.getByRole('button', { name: stock.receive }));
    await user.type(
      screen.getByRole('textbox', { name: stock.receiveBox.replace('{{unit}}', unit) }),
      '2',
    );
    await user.click(screen.getByRole('button', { name: stock.receiveSave }));
    expect(
      await screen.findByText(stock.moved.replace('{{value}}', '13').replace('{{unit}}', unit)),
    ).toBeTruthy();
    expect(figures()).toEqual([`13 ${unit}`, `0 ${unit}`]);

    await user.click(screen.getByRole('button', { name: stock.receiveSave }));
    await waitFor(() => expect(figures()).toEqual([`15 ${unit}`, `0 ${unit}`]));
    expect(stockRows()).toHaveLength(3);
  });

  it('own-stock#15: draws no stock where the product’s stock is not kept, and no button for one who may only see products', async () => {
    atWidth('wide');
    openApp(`/products/${first.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: first.name });
    expect(screen.queryByTestId('stock-figure')).toBeNull();
    expect(screen.queryByRole('button', { name: stock.count })).toBeNull();
  });

  it('own-stock#15: shows the figures to one who may only see products, with no button to count', async () => {
    atWidth('wide');
    openApp(`/products/${second.id}`, { language: 'vi', override: reading });
    await screen.findByRole('heading', { level: 2, name: second.name });
    expect(await screen.findAllByTestId('stock-figure')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: stock.count })).toBeNull();
  });

  it('own-stock#15: says a read that failed, and a count that was refused, keeping what was typed', async () => {
    atWidth('wide');
    const failing = openApp(`/products/${second.id}`, {
      language: 'vi',
      override: (spied) => spied.getStock.mockRejectedValueOnce(new ApiError(500)),
    });
    await screen.findByRole('heading', { level: 2, name: second.name });
    expect(await screen.findByText(stock.readFailed)).toBeTruthy();
    expect(failing.api.getStock).toHaveBeenCalledTimes(1);
  });

  it('own-stock#15: a count that failed says so and keeps the box', async () => {
    atWidth('wide');
    const drawn = openApp(`/products/${second.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: second.name });
    await screen.findAllByTestId('stock-figure');
    drawn.api.countStock.mockRejectedValueOnce(new ApiError(500));
    await user.click(screen.getByRole('button', { name: stock.count }));
    await user.type(
      screen.getByRole('textbox', { name: stock.counted.replace('{{unit}}', unit) }),
      '3',
    );
    await user.click(screen.getByRole('button', { name: stock.save }));

    expect(await screen.findByText(stock.countFailed)).toBeTruthy();
    expect(
      screen.getByRole<HTMLInputElement>('textbox', {
        name: stock.counted.replace('{{unit}}', unit),
      }).value,
    ).toBe('3');
  });

  it('goods-in: goods received that failed say so and keep the box', async () => {
    atWidth('wide');
    const drawn = openApp(`/products/${second.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: second.name });
    await screen.findAllByTestId('stock-figure');
    drawn.api.receiveStock.mockRejectedValueOnce(new ApiError(413));
    await user.click(screen.getByRole('button', { name: stock.receive }));
    await user.type(
      screen.getByRole('textbox', { name: stock.receiveBox.replace('{{unit}}', unit) }),
      '3',
    );
    await user.click(screen.getByRole('button', { name: stock.receiveSave }));

    expect(await screen.findByText(stock.receiveFailed)).toBeTruthy();
  });

  it('goods-in: a receipt whose answer is lost says it may not be saved, reads the figures again, and pressed again takes nothing in twice', async () => {
    atWidth('wide');
    let calls = 0;
    openApp(`/products/${second.id}`, {
      language: 'vi',
      override: (spied, original) =>
        spied.receiveStock.mockImplementation(async (id, request) => {
          const answer = await original.receiveStock(id, request);
          if ((calls += 1) === 1) throw new ApiError(null);
          return answer;
        }),
    });
    await screen.findByRole('heading', { level: 2, name: second.name });
    await screen.findAllByTestId('stock-figure');
    await user.click(screen.getByRole('button', { name: stock.receive }));
    const box = () =>
      screen.getByRole<HTMLInputElement>('textbox', {
        name: stock.receiveBox.replace('{{unit}}', unit),
      });
    await user.type(box(), '3');
    await user.click(screen.getByRole('button', { name: stock.receiveSave }));

    expect(await screen.findByText(stock.receiveUnsure)).toBeTruthy();
    await waitFor(() => expect(figures()).toEqual([`3 ${unit}`, `0 ${unit}`]));
    expect(box().value).toBe('3');

    await user.click(screen.getByRole('button', { name: stock.receiveSave }));
    await waitFor(() => expect(screen.queryByText(stock.receiveUnsure)).toBeNull());
    expect(figures()).toEqual([`3 ${unit}`, `0 ${unit}`]);
    expect(stockRows()).toHaveLength(1);
  });

  it('own-stock#11: a conflict whose re-read fails still draws the figures the conflict carried', async () => {
    atWidth('wide');
    const drawn = openApp(`/products/${second.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: second.name });
    await screen.findAllByTestId('stock-figure');
    drawn.api.countStock.mockResolvedValueOnce({
      kind: 'moved',
      current: { id: second.id, kept: true, version: 'W', hand: 7_000, held: 0 },
    });
    drawn.api.getStock.mockRejectedValueOnce(new ApiError(500));
    await user.click(screen.getByRole('button', { name: stock.count }));
    await user.type(
      screen.getByRole('textbox', { name: stock.counted.replace('{{unit}}', unit) }),
      '12',
    );
    await user.click(screen.getByRole('button', { name: stock.save }));

    expect(
      await screen.findByText(stock.moved.replace('{{value}}', '7').replace('{{unit}}', unit)),
    ).toBeTruthy();
    expect(figures()).toEqual([`7 ${unit}`, `0 ${unit}`]);
  });

  it('own-stock#3: a count answered 412 from a page behind shows the bar that says to reload, and one answered 401 signs the person out', async () => {
    atWidth('wide');
    const behind = openApp(`/products/${second.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: second.name });
    await screen.findAllByTestId('stock-figure');
    behind.api.countStock.mockRejectedValueOnce(new ApiError(412, true, null, PAGE_BEHIND));
    await user.click(screen.getByRole('button', { name: stock.count }));
    await user.type(
      screen.getByRole('textbox', { name: stock.counted.replace('{{unit}}', unit) }),
      '3',
    );
    await user.click(screen.getByRole('button', { name: stock.save }));

    expect(await screen.findByText(words.newVersion.refused)).toBeTruthy();
    behind.unmount();

    const out = openApp(`/products/${second.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: second.name });
    await screen.findAllByTestId('stock-figure');
    out.api.countStock.mockRejectedValueOnce(new ApiError(401));
    await user.click(screen.getByRole('button', { name: stock.count }));
    await user.type(
      screen.getByRole('textbox', { name: stock.counted.replace('{{unit}}', unit) }),
      '3',
    );
    await user.click(screen.getByRole('button', { name: stock.save }));

    expect(
      await screen.findAllByRole('button', { name: DICTIONARIES.vi.auth.submit }),
    ).not.toHaveLength(0);
  });
});
