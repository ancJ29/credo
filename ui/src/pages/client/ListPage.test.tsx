import { AN_ID } from '../../../tests/made';
import {
  DEMO_CUSTOMER_FIELDS,
  DEMO_CUSTOMERS,
  DEMO_PRODUCT_FIELDS,
  DEMO_PRODUCTS,
  demoId,
} from '@credo/shared/demo';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { docIn, docsIn } from '../../../tests/lists';
import { online } from '../../../tests/network';
import { openApp, type Spied } from '../../../tests/open';
import { openRecordPage } from '../../../tests/record';
import { atWidth } from '../../../tests/width';
import {
  type CustomerDoc,
  LIST_FULL,
  type ProductDoc,
  normalisePhone,
  phoneShown,
  ULID,
} from '@credo/shared';
import { ApiError, type Api } from '../../api';

import { DICTIONARIES } from '../../i18n';

const user = userEvent.setup({ delay: null });

const words = DICTIONARIES.en;
/** A way back to the list: the menu names the same list, so the link of the page is the one outside the navigation. */
const backLink = async (name: string) =>
  (await screen.findAllByRole('link', { name })).find((link) => !link.closest('nav'))!;
const wordsVi = DICTIONARIES.vi;
/** A word at the start of a label, the star of a required field allowed after it. */
const starting = (word: string) => new RegExp(`^${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
/** What an input holds. */
/** A person who may only see the two lists. */
const READER = { 'customers.canView': true, 'products.canView': true };

const valueOf = (input: HTMLElement) => (input as HTMLInputElement).value;

/** A note's text, as the page reads it: empty unless it is a string. */
const textOf = (value: unknown) => (typeof value === 'string' ? value : '');

/** The customers' copy as the page first reads it, its docs changed. */
const customersOnce = (
  spied: Spied,
  original: Api,
  change: (docs: CustomerDoc[]) => CustomerDoc[],
) =>
  spied.customersCopy.mockImplementationOnce(async (version) => {
    const read = await original.customersCopy(version);
    return read.changed ? { ...read, data: { records: change(read.data.records) } } : read;
  });

/** The products' copy as the page first reads it, its docs changed. */
const productsOnce = (spied: Spied, original: Api, change: (docs: ProductDoc[]) => ProductDoc[]) =>
  spied.productsCopy.mockImplementationOnce(async (version) => {
    const read = await original.productsCopy(version);
    return read.changed ? { ...read, data: { records: change(read.data.records) } } : read;
  });

/** A customer's page is read first: "Sửa" turns its details into boxes. */
const edit = () => userEvent.click(screen.getByRole('button', { name: words.person.edit }));
/** The customers' add window: its title, with the subject under it, names the dialog. */
const addWindow = () =>
  screen.findByRole('dialog', { name: new RegExp(words.lists.customers.newTitle) });
/** A box by its label, the star of a required one allowed after it. */
const boxOf = (label: string) =>
  screen.getByRole<HTMLInputElement>('textbox', { name: starting(label) });
/** The code and the note of a customer's window sit under “Thông tin thêm”. */
const openMore = async () => {
  await userEvent.click(screen.getByRole('button', { name: words.lists.more }));
  await screen.findByRole('textbox', { name: new RegExp(`^${words.lists.columns.code}`) });
};
/** The save bar's one save. */
const saveBar = () => screen.getByRole('button', { name: words.settings.save });

/** A product page is read first: "Sửa" turns its details into boxes (the code stays text). */
const productWindow = () =>
  screen.findByRole('dialog', { name: new RegExp(words.lists.products.newTitle) });
/** The text of each row of the table, cell by cell. */
const cells = () =>
  within(screen.getByRole('table'))
    .getAllByRole('row')
    .map((row) => [...row.querySelectorAll('th, td')].map((cell) => cell.textContent));

describe('the customers and the products', () => {
  it('The root opens Customers and Products from the menu; each lists all of the company’s in code order: a customer’s code, name, phone and address; a product’s code, name, unit and price in đồng', async () => {
    const drawn = openApp('/staff');
    const menu = within((await screen.findAllByRole('navigation', { name: words.nav.menu }))[0]);

    await userEvent.click(menu.getByRole('link', { name: words.nav.customers }));

    expect(
      await screen.findByRole('heading', { level: 2, name: words.nav.customers }),
    ).toBeTruthy();
    const customers = await screen.findAllByRole('row');
    expect(customers).toHaveLength(DEMO_CUSTOMERS.length + 1);
    // the name's cell holds its code under it; the last is the acts column, whose "⋯" has no text
    expect(cells()[0]).toEqual([
      words.lists.columns.name,
      words.lists.columns.phone,
      words.lists.columns.address,
      DEMO_CUSTOMER_FIELDS[0].label.en,
      words.staff.colActs,
    ]);
    expect(cells().slice(1)).toEqual(
      DEMO_CUSTOMERS.map((one) => [
        `${one.name}${one.code}`,
        phoneShown(textOf(one.extra['phone'])),
        one.extra['address'],
        DEMO_CUSTOMER_FIELDS[0].options.find((option) => option.value === one.extra['group'])!.label
          .en,
        '',
      ]),
    );
    expect(
      cells()
        .slice(1)
        .map((row) => row[0]),
    ).toEqual(
      [...DEMO_CUSTOMERS]
        .sort((a, b) => (a.code < b.code ? -1 : 1))
        .map((one) => `${one.name}${one.code}`),
    );

    await userEvent.click(menu.getByRole('link', { name: words.nav.products }));

    expect(await screen.findByRole('heading', { level: 2, name: words.nav.products })).toBeTruthy();
    await screen.findByText('VT-006');
    // the name's cell holds its code under it; the last is the acts column, whose "⋯" has no text
    expect(cells()[0]).toEqual([
      words.lists.columns.name,
      words.lists.columns.unit,
      words.lists.columns.price,
      words.lists.columns.stocked,
      DEMO_PRODUCT_FIELDS[0].label.en,
      words.staff.colActs,
    ]);
    expect(cells().slice(1)).toEqual(
      DEMO_PRODUCTS.map((one) => [
        `${one.name}${one.code}`,
        one.unit,
        new Intl.NumberFormat('en').format(one.price!),
        one.stocked ? words.lists.yes : words.lists.no,
        (one.extra['brand'] as string | undefined) ?? '—',
        '',
      ]),
    );
    expect(cells().find((row) => row[0]?.endsWith('VT-001'))?.[2]).toBe('95,000');
    // the prices stand at the right, heading and cells
    const table = within(screen.getByRole('table'));
    expect(
      table
        .getAllByRole('columnheader')
        .find((head) => head.textContent === words.lists.columns.price)?.style.textAlign,
    ).toBe('right');
    expect(table.getAllByRole('cell', { name: '95,000' })[0].style.textAlign).toBe('right');
    // the delivery fee, by the trip, is the one not stocked
    expect(cells().filter((row) => row[3] === words.lists.no)).toEqual([
      ['Phí giao hàng theo chuyếnDV-001', 'chuyến', '150,000', words.lists.no, '—', ''],
    ]);
    drawn.unmount();
  });

  it('shows the list in Vietnamese with the price written as Vietnamese writes it, and a link to the import', async () => {
    openApp('/products', { language: 'vi' });

    expect(
      await screen.findByRole('heading', { level: 2, name: wordsVi.nav.products }),
    ).toBeTruthy();
    await screen.findByText('VT-001');
    expect(cells()[0]).toEqual([
      wordsVi.lists.columns.name,
      wordsVi.lists.columns.unit,
      wordsVi.lists.columns.price,
      wordsVi.lists.columns.stocked,
      DEMO_PRODUCT_FIELDS[0].label.vi,
      wordsVi.staff.colActs,
    ]);
    expect(
      cells()
        .find((row) => row[0]?.endsWith('VT-001'))
        ?.slice(2, 5),
    ).toEqual(['95.000', wordsVi.lists.yes, 'Hà Tiên']);
    expect(cells().find((row) => row[0]?.endsWith('DV-001'))?.[3]).toBe(wordsVi.lists.no);
    expect(screen.getByRole('link', { name: wordsVi.lists.import }).getAttribute('href')).toBe(
      '/products/import',
    );
    // an import is a PC's act: the stylesheet draws its button from 1200 only
    expect(screen.getByRole('link', { name: wordsVi.lists.import }).className).toContain(
      'mantine-visible-from-lg',
    );
  });

  it('A customer’s phone and address are a dash in the list when the record keeps none', async () => {
    openApp('/customers', {
      override: (spied, original) => {
        customersOnce(spied, original, () => [
          {
            v: 'c1',
            record: { id: demoId(1), code: 'KH-9', name: 'Chỉ có tên', extra: { phone: 5 } },
          },
        ]);
      },
    });

    await screen.findByText('Chỉ có tên');
    // every column says a dash where the record holds none, the group column the demo's too
    expect(cells()[1]).toEqual(['Chỉ có tênKH-9', '—', '—', '—', '']);
  });

  it('says there is nothing yet while a list is empty, and offers another try when it cannot be read', async () => {
    const empty = openApp('/customers', {
      override: (spied, original) => {
        customersOnce(spied, original, () => []);
      },
    });
    expect(await screen.findByText(words.lists.customers.empty)).toBeTruthy();
    empty.unmount();

    openApp('/products', {
      override: (spied) => {
        spied.productsCopy.mockRejectedValueOnce(new ApiError(503));
      },
    });
    expect(screen.getByLabelText(words.common.loading)).toBeTruthy();
    await userEvent.click(await screen.findByRole('button', { name: words.common.retry }));
    expect(await screen.findByText('VT-001')).toBeTruthy();
  });

  it('Whoever may see orders sees the two lists in the menu and opens them; only the root imports, and someone who may not see orders has neither', async () => {
    const office = openApp('/customers', { as: 'EMP-0001' });

    expect(
      await screen.findByRole('heading', { level: 2, name: words.nav.customers }),
    ).toBeTruthy();
    await screen.findByText('KH-001');
    expect(office.api.customersCopy).toHaveBeenCalledOnce();
    const menu = within(screen.getAllByRole('navigation', { name: words.nav.menu })[0]);
    expect(menu.getByText(words.nav.customers)).toBeTruthy();
    expect(menu.getByText(words.nav.products)).toBeTruthy();
    expect(screen.queryByRole('link', { name: words.lists.import })).toBeNull();
    office.unmount();

    const imports = openApp('/products/import', { as: 'EMP-0001' });
    expect(
      await screen.findByRole('heading', { level: 2, name: words.forbidden.title }),
    ).toBeTruthy();
    imports.unmount();

    const warehouse = openApp('/customers', { as: 'EMP-0004' });
    expect(
      await screen.findByRole('heading', { level: 2, name: words.forbidden.title }),
    ).toBeTruthy();
    expect(warehouse.api.customersCopy).not.toHaveBeenCalled();
    expect(
      within(screen.getAllByRole('navigation', { name: words.nav.menu })[0]).queryByText(
        words.nav.customers,
      ),
    ).toBeNull();
  });

  it('The customer’s name in the list opens its quick view, the quick view’s foot opens that customer’s page, and the page’s link goes back to the list', async () => {
    const first = DEMO_CUSTOMERS[0];
    openApp('/customers');

    await openRecordPage(first.name, words.staff.openFull);

    expect(
      await screen.findByRole('heading', { level: 3, name: words.lists.customers.basic }),
    ).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    await userEvent.click(await backLink(words.lists.customers.back));
    expect(
      await screen.findByRole('heading', { level: 2, name: words.nav.customers }),
    ).toBeTruthy();
    // the heading is outside the list's load; the table waits for it
    expect(await screen.findByRole('table')).toBeTruthy();
  });

  it('The customer’s page is read first: the code and name, the phone, the address and the note as text, each in its own card, in English and in Vietnamese; “Sửa” turns them into boxes, the code staying text and the danger zone going', async () => {
    const first = DEMO_CUSTOMERS[0];
    const card = (title: string) =>
      within(screen.getByRole('heading', { level: 3, name: title }).closest('section')!);
    const drawn = openApp(`/customers/${first.id}`);

    expect(await screen.findByRole('heading', { level: 2, name: first.name })).toBeTruthy();
    const titles = () =>
      screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);
    expect(titles()).toEqual([
      words.lists.customers.basic,
      words.lists.customers.contacts,
      words.lists.customers.address,
      words.lists.customers.note,
      words.person.ownFields,
      words.parts.dangerZone,
    ]);
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    const basic = card(words.lists.customers.basic);
    expect(basic.getByText(first.code)).toBeTruthy();
    expect(basic.getByText(first.name)).toBeTruthy();
    expect(
      card(words.lists.customers.contacts).getByText(phoneShown(textOf(first.extra['phone']))),
    ).toBeTruthy();
    expect(
      card(words.lists.customers.address).getByText(String(first.extra['address'])),
    ).toBeTruthy();
    expect(card(words.lists.customers.note).getByText(String(first.extra['note']))).toBeTruthy();
    expect(drawn.api.customersCopy).toHaveBeenCalledOnce();

    await edit();

    expect(titles()).toEqual([
      words.lists.customers.basic,
      words.lists.customers.contacts,
      words.lists.customers.address,
      words.lists.customers.note,
      words.person.ownFields,
    ]);
    expect(valueOf(screen.getByRole('textbox', { name: starting(words.lists.columns.name) }))).toBe(
      first.name,
    );
    // the code is a box beside the name, as the name is
    expect(valueOf(screen.getByRole('textbox', { name: starting(words.lists.columns.code) }))).toBe(
      first.code,
    );
    expect(
      valueOf(
        card(words.lists.customers.contacts).getByRole('textbox', {
          name: words.lists.columns.phone,
        }),
      ),
    ).toBe(normalisePhone(textOf(first.extra['phone'])));
    expect(valueOf(card(words.lists.customers.address).getByRole('textbox'))).toBe(
      first.extra['address'],
    );
    expect(valueOf(card(words.lists.customers.note).getByRole('textbox'))).toBe(
      first.extra['note'],
    );
    drawn.unmount();

    openApp(`/customers/${first.id}`, { language: 'vi' });
    expect(await screen.findByRole('heading', { level: 2, name: first.name })).toBeTruthy();
    expect(titles()).toEqual([
      wordsVi.lists.customers.basic,
      wordsVi.lists.customers.contacts,
      wordsVi.lists.customers.address,
      wordsVi.lists.customers.note,
      wordsVi.person.ownFields,
      wordsVi.parts.dangerZone,
    ]);
  });

  it('A customer with no note keeps its Note card, a dash in it, for the editor and for a reader alike; the editor’s boxes give a place to write one', async () => {
    const quiet = DEMO_CUSTOMERS[1];
    const office = openApp(`/customers/${quiet.id}`);

    expect(await screen.findByRole('heading', { level: 2, name: quiet.name })).toBeTruthy();
    expect(
      screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual([
      words.lists.customers.basic,
      words.lists.customers.contacts,
      words.lists.customers.address,
      words.lists.customers.note,
      words.person.ownFields,
      words.parts.dangerZone,
    ]);
    const note = () =>
      within(
        screen
          .getByRole('heading', { level: 3, name: words.lists.customers.note })
          .closest('section')!,
      );
    expect(note().getByText('—')).toBeTruthy();
    await edit();
    expect(valueOf(screen.getByRole('textbox', { name: words.lists.customers.note }))).toBe('');
    office.unmount();

    openApp(`/customers/${quiet.id}`, {
      override: (spied) => {
        spied.me.mockResolvedValue({
          user: { name: 'Xem', root: false, permissions: READER },
        });
      },
    });
    expect(await screen.findByRole('heading', { level: 2, name: quiet.name })).toBeTruthy();
    expect(
      screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual([
      words.lists.customers.basic,
      words.lists.customers.contacts,
      words.lists.customers.address,
      words.lists.customers.note,
      words.person.ownFields,
    ]);
    expect(note().getByText('—')).toBeTruthy();
  });

  it('A reader of a customer with no address reads the missing-value words, not an empty box', async () => {
    const noted = DEMO_CUSTOMERS[0];
    openApp(`/customers/${noted.id}`, {
      override: (spied, original) => {
        customersOnce(spied, original, (docs) =>
          docs.map((read) =>
            read.record.id === noted.id
              ? {
                  ...read,
                  record: { ...read.record, extra: { ...read.record.extra, address: '' } },
                }
              : read,
          ),
        );
        spied.me.mockResolvedValue({
          user: { name: 'Xem', root: false, permissions: READER },
        });
      },
    });
    expect(await screen.findByRole('heading', { level: 2, name: noted.name })).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: words.lists.columns.address })).toBeNull();
    // from 768 the place is kept and a dash stands in it (a phone says "Chưa có thông tin", read in the customers' page tests)
    expect(
      within(
        (
          await screen.findByRole('heading', { level: 3, name: words.lists.customers.address })
        ).closest('section')!,
      ).getByText('—'),
    ).toBeTruthy();
  });

  it('Whoever may only see orders sees the values as text, with no “Sửa”, no box and no save bar', async () => {
    const noted = DEMO_CUSTOMERS[0];
    openApp(`/customers/${noted.id}`, {
      override: (spied) => {
        spied.me.mockResolvedValue({
          user: { name: 'Xem', root: false, permissions: READER },
        });
      },
    });

    expect(await screen.findByRole('heading', { level: 2, name: noted.name })).toBeTruthy();
    expect(screen.getAllByText(noted.name).length).toBeGreaterThan(1);
    expect(screen.getByText(String(noted.extra['note']))).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.person.edit })).toBeNull();
    expect(screen.queryByRole('button', { name: words.settings.save })).toBeNull();
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    // the phone is read as text, with the call button a phone draws beside it
    const shownPhone = phoneShown(textOf(noted.extra['phone']));
    expect(screen.getByText(shownPhone)).toBeTruthy();
    expect(
      screen
        .getByRole('link', { name: words.phone.call.replace('{{phone}}', shownPhone) })
        .getAttribute('href'),
    ).toBe(`tel:${normalisePhone(textOf(noted.extra['phone']))}`);
  });

  it('A save sends the name, phone, address and note over the version read; an emptied field removes its own key and a key the page does not show survives; the new name shows, with a saved notice', async () => {
    const one = DEMO_CUSTOMERS[0];
    const drawn = openApp(`/customers/${one.id}`, {
      override: (spied, original) => {
        customersOnce(spied, original, (docs) =>
          docs.map((read) => ({
            ...read,
            record: { ...read.record, extra: { ...read.record.extra, tier: 'gold' } },
          })),
        );
      },
    });
    await screen.findByRole('heading', { level: 2, name: one.name });
    const { v } = await docIn(drawn.api, 'customers', one.id);
    await edit();

    await userEvent.clear(screen.getByRole('textbox', { name: words.lists.columns.phone }));
    await user.type(screen.getByRole('textbox', { name: words.lists.columns.address }), ' 12');
    await user.type(
      screen.getByRole('textbox', { name: words.lists.customers.note }),
      ' Gọi trước.',
    );
    await userEvent.clear(
      screen.getByRole('textbox', { name: starting(words.lists.columns.name) }),
    );
    await user.type(
      screen.getByRole('textbox', { name: starting(words.lists.columns.name) }),
      '  Tên mới ',
    );
    await userEvent.click(saveBar());

    expect((await screen.findByRole('status')).textContent).toBe(words.lists.customers.saved);
    const kept = Object.fromEntries(
      Object.entries({ ...one.extra, tier: 'gold' }).filter(([key]) => key !== 'phone'),
    );
    kept['address'] = `${textOf(one.extra['address'])} 12`;
    kept['note'] = `${textOf(one.extra['note'])} Gọi trước.`;
    expect(drawn.api.saveCustomer).toHaveBeenCalledExactlyOnceWith(one.id, {
      version: v,
      code: one.code,
      name: 'Tên mới',
      extra: kept,
    });
    expect(await screen.findByRole('heading', { level: 2, name: 'Tên mới' })).toBeTruthy();
    // saved, the page reads again: no box, no bar, the phone a dash
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    expect(screen.queryByTestId('save-bar')).toBeNull();
  });

  it('A product’s page is read first; “Sửa” opens its boxes, and “Hoàn tác” puts every box back to what is saved and makes no call', async () => {
    const one = DEMO_PRODUCTS.find((p) => p.stocked)!;
    const drawn = openApp(`/products/${one.id}`);
    await screen.findByRole('heading', { level: 2, name: one.name });
    expect(screen.queryByRole('textbox')).toBeNull();
    await edit();
    const name = () =>
      screen.getByRole<HTMLInputElement>('textbox', { name: starting(words.lists.columns.name) });
    const stock = () =>
      screen.getByRole<HTMLInputElement>('switch', { name: words.lists.columns.stocked });
    // the code is a box beside the name
    expect(screen.getByRole('textbox', { name: starting(words.lists.columns.code) })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.settings.save })).toBeNull();

    await user.type(name(), ' x');
    await userEvent.click(stock());
    expect(screen.getByText(words.settings.dirtyMany.replace('{{count}}', '2'))).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: words.settings.undo }));

    expect(screen.queryByRole('textbox')).toBeNull();
    await edit();
    expect(name().value).toBe(one.name);
    expect(stock().checked).toBe(true);
    expect(drawn.api.saveProduct).not.toHaveBeenCalled();
  });

  it('The product’s add is a window over the list, with “Hủy”, which leaves for the list with nothing saved', async () => {
    const drawn = openApp('/products/new');
    await productWindow();
    await screen.findByRole('heading', { level: 2, name: words.nav.products });
    await user.type(boxOf(words.lists.columns.name), wordsVi.lists.columns.name);

    await userEvent.click(screen.getByRole('button', { name: words.parts.cancel }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await screen.findByRole('heading', { level: 2, name: words.nav.products })).toBeTruthy();
    expect(drawn.api.addCustomer).not.toHaveBeenCalled();
    expect(drawn.api.addProduct).not.toHaveBeenCalled();
  });

  it('An emptied address and note remove their own keys, and the phone and the name stay', async () => {
    const one = DEMO_CUSTOMERS[0];
    const drawn = openApp(`/customers/${one.id}`);
    await screen.findByRole('heading', { level: 2, name: one.name });
    const { v } = await docIn(drawn.api, 'customers', one.id);
    await edit();

    await userEvent.clear(screen.getByRole('textbox', { name: words.lists.columns.address }));
    await userEvent.clear(screen.getByRole('textbox', { name: words.lists.customers.note }));
    await userEvent.click(saveBar());

    expect((await screen.findByRole('status')).textContent).toBe(words.lists.customers.saved);
    const { address: _address, note: _note, ...kept } = one.extra;
    expect(drawn.api.saveCustomer).toHaveBeenCalledExactlyOnceWith(one.id, {
      version: v,
      code: one.code,
      name: one.name,
      extra: kept,
    });
  });

  it('An empty name is refused on the page and no call is made', async () => {
    const one = DEMO_CUSTOMERS[0];
    const drawn = openApp(`/customers/${one.id}`);
    await screen.findByRole('heading', { level: 2, name: one.name });

    await edit();
    await userEvent.clear(
      screen.getByRole('textbox', { name: starting(words.lists.columns.name) }),
    );
    await user.type(
      screen.getByRole('textbox', { name: starting(words.lists.columns.name) }),
      '   ',
    );
    await userEvent.click(saveBar());

    expect(await screen.findByText(words.lists.customers.nameNeeded)).toBeTruthy();
    expect(drawn.api.saveCustomer).not.toHaveBeenCalled();
  });

  it('Someone else saving first shows the notice and its reload, and keeps what was typed; the reload shows the customer the refusal carried, with no read', async () => {
    const one = DEMO_CUSTOMERS[0];
    const drawn = openApp(`/customers/${one.id}`);
    await screen.findByRole('heading', { level: 2, name: one.name });
    const { v } = await docIn(drawn.api, 'customers', one.id);
    const theirs = { version: v, name: 'Người khác sửa', extra: { phone: '0901234567' } };
    await drawn.api.saveCustomer(one.id, theirs);
    const asked = drawn.api.customersCopy.mock.calls.length;

    await edit();
    await user.type(screen.getByRole('textbox', { name: words.lists.columns.phone }), '9');
    await userEvent.click(saveBar());

    const notice = await screen.findByRole('alert');
    expect(notice.textContent).toContain(words.lists.customers.conflict);
    expect(valueOf(screen.getByRole('textbox', { name: words.lists.columns.phone }))).toBe(
      `${normalisePhone(textOf(one.extra['phone']))}9`,
    );
    await userEvent.click(
      within(notice).getByRole('button', { name: words.lists.customers.conflictReload }),
    );
    await screen.findByRole('heading', { level: 2, name: theirs.name });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(valueOf(screen.getByRole('textbox', { name: words.lists.columns.phone }))).toBe(
      theirs.extra.phone,
    );
    expect(drawn.api.customersCopy).toHaveBeenCalledTimes(asked);
  });

  it('A save that fails says so and keeps what was typed; one the BFF refuses as no longer allowed says that', async () => {
    const one = DEMO_CUSTOMERS[0];
    for (const [status, expected] of [
      [503, words.lists.customers.saveFailed],
      [403, words.lists.customers.saveForbidden],
    ] as const) {
      const drawn = openApp(`/customers/${one.id}`, {
        override: (spied) => {
          spied.saveCustomer.mockRejectedValueOnce(new ApiError(status));
        },
      });
      await screen.findByRole('heading', { level: 2, name: one.name });
      await edit();
      await user.type(screen.getByRole('textbox', { name: words.lists.columns.phone }), '9');
      await userEvent.click(saveBar());

      expect((await screen.findByRole('alert')).textContent).toContain(expected);
      expect(valueOf(screen.getByRole('textbox', { name: words.lists.columns.phone }))).toBe(
        `${normalisePhone(textOf(one.extra['phone']))}9`,
      );
      drawn.unmount();
    }
  });

  it('An unknown customer address says the customer is not there, with the way back, and shows no customer’s details', async () => {
    openApp(`/customers/${demoId(999)}`);

    expect(await screen.findByText(words.lists.customers.notThere)).toBeTruthy();
    expect(await backLink(words.lists.customers.back)).toBeTruthy();
    expect(screen.queryAllByRole('heading', { level: 3 })).toHaveLength(0);
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('The customer’s page has its way back while the record is still loading', async () => {
    openApp(`/customers/${DEMO_CUSTOMERS[0].id}`, {
      override: (spied) => {
        spied.customersCopy.mockReturnValueOnce(new Promise(() => undefined));
      },
    });

    expect(await backLink(words.lists.customers.back)).toBeTruthy();
    expect(screen.getByLabelText(words.common.loading)).toBeTruthy();
  });

  it('The customer’s page says so, and offers another try, when the list cannot be read', async () => {
    const first = DEMO_CUSTOMERS[0];
    openApp(`/customers/${first.id}`, {
      override: (spied) => {
        spied.customersCopy.mockRejectedValueOnce(new ApiError(503));
      },
    });

    // The way back is there when the record fails to load, not only once it is shown.
    const retry = await screen.findByRole('button', { name: words.common.retry });
    expect(await backLink(words.lists.customers.back)).toBeTruthy();
    await userEvent.click(retry);
    expect(await screen.findByRole('heading', { level: 2, name: first.name })).toBeTruthy();
    expect(await backLink(words.lists.customers.back)).toBeTruthy();
  });

  it('The product’s name in the list is a link whose plain press opens its quick view, the foot opens the page, and the page’s link goes back to the list', async () => {
    const first = DEMO_PRODUCTS[0];
    openApp('/products');

    await openRecordPage(first.name, words.parts.openPage);

    expect(
      await screen.findByRole('heading', { level: 3, name: words.lists.products.basic }),
    ).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    await userEvent.click(await backLink(words.lists.products.back));
    expect(await screen.findByRole('heading', { level: 2, name: words.nav.products })).toBeTruthy();
    // the heading is outside the list's load; the table waits for it
    expect(await screen.findByRole('table')).toBeTruthy();
  });

  it('The product’s page is read first: the code, name, unit, price, stock and note as text, each in its own card, the price as the language writes a number, in English and in Vietnamese; “Sửa” turns them into boxes, the code staying text', async () => {
    const noted = DEMO_PRODUCTS.find((one) => textOf(one.extra['note']) !== '')!;
    const card = (title: string) =>
      within(screen.getByRole('heading', { level: 3, name: title }).closest('section')!);
    const headings = (of: typeof words) => [
      of.lists.products.basic,
      of.lists.products.unitPrice,
      of.lists.products.stock,
      of.lists.products.note,
      of.person.ownFields,
      of.parts.dangerZone,
    ];
    const drawn = openApp(`/products/${noted.id}`);

    expect(await screen.findByRole('heading', { level: 2, name: noted.name })).toBeTruthy();
    expect(
      screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual(headings(words));
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('switch')).toBeNull();
    const basic = card(words.lists.products.basic);
    expect(basic.getByText(noted.name)).toBeTruthy();
    expect(basic.getByText(noted.code)).toBeTruthy();
    const unit = card(words.lists.products.unitPrice);
    expect(unit.getByText(noted.unit)).toBeTruthy();
    expect(
      unit.getByText(new RegExp(new Intl.NumberFormat('en').format(noted.price!))),
    ).toBeTruthy();
    // a product kept in stock draws its figures, which already say so: no “Có” beside them
    if (noted.stocked) {
      expect(card(words.lists.products.stock).queryByText(words.lists.yes)).toBeNull();
      expect(card(words.lists.products.stock).queryByText(words.lists.no)).toBeNull();
    } else {
      expect(card(words.lists.products.stock).getByText(words.lists.no)).toBeTruthy();
    }
    expect(card(words.lists.products.note).getByText(noted.extra['note'] as string)).toBeTruthy();
    expect(drawn.api.productsCopy).toHaveBeenCalledOnce();

    await edit();
    expect(
      valueOf(
        card(words.lists.products.basic).getByRole('textbox', {
          name: starting(words.lists.columns.name),
        }),
      ),
    ).toBe(noted.name);
    expect(
      valueOf(
        card(words.lists.products.basic).getByRole('textbox', {
          name: starting(words.lists.columns.code),
        }),
      ),
    ).toBe(noted.code);
    expect(
      valueOf(
        card(words.lists.products.unitPrice).getByRole('textbox', {
          name: starting(words.lists.columns.price),
        }),
      ),
    ).toBe(new Intl.NumberFormat('en').format(noted.price!));
    expect(
      card(words.lists.products.stock).getByRole<HTMLInputElement>('switch', {
        name: words.lists.columns.stocked,
      }).checked,
    ).toBe(noted.stocked);
    expect(valueOf(card(words.lists.products.note).getByRole('textbox'))).toBe(noted.extra['note']);
    drawn.unmount();

    openApp(`/products/${noted.id}`, { language: 'vi' });
    expect(await screen.findByRole('heading', { level: 2, name: noted.name })).toBeTruthy();
    expect(
      screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual(headings(wordsVi));
    expect(
      within(
        screen
          .getByRole('heading', { level: 3, name: wordsVi.lists.products.unitPrice })
          .closest('section')!,
      ).getByText(new RegExp(new Intl.NumberFormat('vi').format(noted.price!))),
    ).toBeTruthy();
  });

  it('A whole price saves as whole đồng, with the thousands mark read as the language writes it: 120.000 in Vietnamese is 120000; the price’s words describe the box', async () => {
    const one = DEMO_PRODUCTS[0];
    const drawn = openApp(`/products/${one.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: one.name });
    await userEvent.click(screen.getByRole('button', { name: wordsVi.person.edit }));

    const box = screen.getByRole('textbox', { name: starting(wordsVi.lists.columns.price) });
    expect(box.getAttribute('aria-describedby')).toBeTruthy();
    await userEvent.clear(box);
    await user.type(box, '120.000');
    expect(valueOf(box)).toBe('120.000');
    await userEvent.click(screen.getByRole('button', { name: wordsVi.settings.save }));

    expect((await screen.findByRole('status')).textContent).toBe(wordsVi.lists.products.saved);
    expect(drawn.api.saveProduct).toHaveBeenCalledExactlyOnceWith(
      one.id,
      expect.objectContaining({ price: 120000 }),
    );
  });

  it('A price that is empty, zero, negative or not whole is refused on the page with one word and makes no call; what was typed stays in the box, never cut, clamped or rounded', async () => {
    const one = DEMO_PRODUCTS[0];
    const drawn = openApp(`/products/${one.id}`);
    await screen.findByRole('heading', { level: 2, name: one.name });
    await edit();
    const box = () => screen.getByRole('textbox', { name: starting(words.lists.columns.price) });
    const word = words.lists.products.priceInvalid;

    // letters: the box yields nothing, so the price is empty, and empty is refused
    await userEvent.clear(box());
    await user.type(box(), 'abc');
    expect(valueOf(box())).toBe('');
    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));
    expect(await screen.findByText(word)).toBeTruthy();
    // zero, a typed minus, a pasted minus, a pasted decimal and a size past the top each stay
    // as they were written
    for (const [how, text, shown] of [
      ['type', '0', '0'],
      ['type', '-5', '-5'],
      ['paste', '-5', '-5'],
      ['paste', '95000.5', '95,000.5'],
      ['paste', '1000000000001', '1,000,000,000,001'],
    ] as const) {
      await userEvent.clear(box());
      await userEvent.click(box());
      await (how === 'type' ? user.type(box(), text) : userEvent.paste(text));
      expect(valueOf(box())).toBe(shown);
      await userEvent.click(screen.getByRole('button', { name: words.settings.save }));
      expect(screen.getByText(word)).toBeTruthy();
    }
    expect(drawn.api.saveProduct).not.toHaveBeenCalled();
  });

  it('An empty or over-long unit and an empty name are refused on the page and no call is made', async () => {
    const one = DEMO_PRODUCTS[0];
    const drawn = openApp(`/products/${one.id}`);
    await screen.findByRole('heading', { level: 2, name: one.name });
    await edit();

    await userEvent.clear(screen.getByRole('textbox', { name: words.lists.columns.name }));
    await user.type(screen.getByRole('textbox', { name: words.lists.columns.name }), '   ');
    await userEvent.clear(screen.getByRole('textbox', { name: words.lists.columns.unit }));
    await user.type(
      screen.getByRole('textbox', { name: words.lists.columns.unit }),
      'x'.repeat(21),
    );
    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));

    expect(await screen.findByText(words.lists.products.nameNeeded)).toBeTruthy();
    expect(screen.getByText(words.lists.products.unitNeeded)).toBeTruthy();
    expect(drawn.api.saveProduct).not.toHaveBeenCalled();
  });

  it('The stock switch saves true and false; the new values show with a saved notice, and the box shows the saved price', async () => {
    const one = DEMO_PRODUCTS.find((p) => p.stocked)!;
    const drawn = openApp(`/products/${one.id}`);
    const first = await docIn(drawn.api, 'products', one.id);
    await screen.findByRole('heading', { level: 2, name: one.name });
    await edit();
    const stock = () =>
      screen.getByRole<HTMLInputElement>('switch', { name: words.lists.columns.stocked });
    expect(stock().checked).toBe(true);

    await userEvent.click(stock());
    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));
    expect((await screen.findByRole('status')).textContent).toBe(words.lists.products.saved);
    expect(drawn.api.saveProduct).toHaveBeenLastCalledWith(
      one.id,
      expect.objectContaining({ version: first.v, stocked: false, price: one.price }),
    );
    await edit();
    expect(stock().checked).toBe(false);
    const second = await docIn(drawn.api, 'products', one.id);
    expect(second.v).not.toBe(first.v);

    await userEvent.click(stock());
    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));
    await waitFor(() => expect(drawn.api.saveProduct).toHaveBeenCalledTimes(2));
    expect(drawn.api.saveProduct).toHaveBeenLastCalledWith(
      one.id,
      expect.objectContaining({ version: second.v, stocked: true }),
    );
  });

  it('Whoever may only see orders reads every value as text, with no “Sửa”, no box and no save bar', async () => {
    const noted = DEMO_PRODUCTS.find((one) => textOf(one.extra['note']) !== '')!;
    openApp(`/products/${noted.id}`, {
      override: (spied) => {
        spied.me.mockResolvedValue({
          user: { name: 'Xem', root: false, permissions: READER },
        });
      },
    });

    expect(await screen.findByRole('heading', { level: 2, name: noted.name })).toBeTruthy();
    expect(screen.getAllByText(noted.name).length).toBeGreaterThan(0);
    expect(screen.getByText(noted.unit)).toBeTruthy();
    // Without `prices.canView` the page draws no price at all.
    expect(
      screen.queryByText(new RegExp(new Intl.NumberFormat('en').format(noted.price!))),
    ).toBeNull();
    expect(screen.getByRole('heading', { level: 3, name: words.lists.columns.unit })).toBeTruthy();
    expect(screen.getByText(noted.extra['note'] as string)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.person.edit })).toBeNull();
    expect(screen.queryByRole('button', { name: words.settings.save })).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.queryByText(words.lists.write.price)).toBeNull();
    expect(document.querySelector('[data-required], [aria-required="true"]')).toBeNull();
  });

  it('Whoever edits products but does not see prices has no price box, no price in the list and no “add”, and a save keeps the price it was', async () => {
    const one = DEMO_PRODUCTS[0];
    const editor = {
      'products.canView': true,
      'products.canEdit': true,
      'products.canCreate': true,
    };
    const as = (spied: Spied) =>
      spied.me.mockResolvedValue({ user: { name: 'Sửa', root: false, permissions: editor } });
    const list = openApp('/products', { override: as });
    await screen.findByText(one.name);
    expect(screen.queryByRole('columnheader', { name: words.lists.columns.price })).toBeNull();
    expect(screen.queryByText(words.lists.products.newButton)).toBeNull();
    list.unmount();

    const drawn = openApp(`/products/${one.id}`, { override: as });
    await screen.findByRole('heading', { level: 2, name: one.name });
    await edit();
    expect(screen.queryByRole('textbox', { name: starting(words.lists.write.price) })).toBeNull();
    await user.type(screen.getByRole('textbox', { name: starting(words.lists.columns.unit) }), 'x');
    await userEvent.click(saveBar());

    await screen.findByRole('status');
    expect(drawn.api.saveProduct).toHaveBeenCalledExactlyOnceWith(
      one.id,
      expect.objectContaining({ price: one.price, unit: `${one.unit}x` }),
    );
  });

  it('An emptied note removes its key and a key the page does not show survives a save; a note left as it was keeps its key, even one that is not text', async () => {
    const noted = DEMO_PRODUCTS.find((one) => textOf(one.extra['note']) !== '')!;
    const quiet = DEMO_PRODUCTS.find((one) => textOf(one.extra['note']) === '')!;
    const hidden: Record<string, unknown> = { ...noted.extra, tier: 'gold' };
    const first = openApp(`/products/${noted.id}`, {
      override: (spied, original) => {
        productsOnce(spied, original, (docs) =>
          docs.map((read) => ({ ...read, record: { ...read.record, extra: hidden } })),
        );
      },
    });
    await screen.findByRole('heading', { level: 2, name: noted.name });
    await edit();
    await userEvent.clear(screen.getByRole('textbox', { name: words.lists.products.note }));
    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));
    expect((await screen.findByRole('status')).textContent).toBe(words.lists.products.saved);
    const { note: _note, ...kept } = hidden;
    expect(first.api.saveProduct).toHaveBeenCalledExactlyOnceWith(
      noted.id,
      expect.objectContaining({ extra: kept }),
    );
    first.unmount();

    const second = openApp(`/products/${quiet.id}`, {
      override: (spied, original) => {
        productsOnce(spied, original, (docs) =>
          docs.map((read) => ({ ...read, record: { ...read.record, extra: { note: 5 } } })),
        );
      },
    });
    await screen.findByRole('heading', { level: 2, name: quiet.name });
    await edit();
    // a box touched and put back is no change: the note's own key stays whatever it was
    await user.type(screen.getByRole('textbox', { name: words.lists.columns.name }), 'z');
    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));
    expect((await screen.findByRole('status')).textContent).toBe(words.lists.products.saved);
    expect(second.api.saveProduct).toHaveBeenCalledExactlyOnceWith(
      quiet.id,
      expect.objectContaining({ extra: { note: 5 } }),
    );
  });

  it('A note typed into the empty card is saved as the product’s note, trimmed', async () => {
    const quiet = DEMO_PRODUCTS.find((one) => textOf(one.extra['note']) === '')!;
    const drawn = openApp(`/products/${quiet.id}`);
    await screen.findByRole('heading', { level: 2, name: quiet.name });
    await edit();

    await user.type(
      screen.getByRole('textbox', { name: words.lists.products.note }),
      '  Giao trong ngày. ',
    );
    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));

    expect((await screen.findByRole('status')).textContent).toBe(words.lists.products.saved);
    expect(drawn.api.saveProduct).toHaveBeenCalledExactlyOnceWith(
      quiet.id,
      expect.objectContaining({ extra: { ...quiet.extra, note: 'Giao trong ngày.' } }),
    );
  });

  it('A note that would push the details past 8 KB is refused on the page with a word of its own, and no call is made', async () => {
    const quiet = DEMO_PRODUCTS.find((one) => textOf(one.extra['note']) === '')!;
    const drawn = openApp(`/products/${quiet.id}`);
    await screen.findByRole('heading', { level: 2, name: quiet.name });
    await edit();

    await userEvent.click(screen.getByRole('textbox', { name: words.lists.products.note }));
    await userEvent.paste('x'.repeat(9000));
    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));

    // the company has own fields, so the bag's word, which does not blame the note alone
    expect(await screen.findByText(words.lists.tooLong)).toBeTruthy();
    expect(drawn.api.saveProduct).not.toHaveBeenCalled();
  });

  it('Someone else saving first shows the notice and its reload, and keeps what was typed; the reload shows the product the refusal carried, with no read', async () => {
    const one = DEMO_PRODUCTS[0];
    const drawn = openApp(`/products/${one.id}`);
    await screen.findByRole('heading', { level: 2, name: one.name });
    const { v } = await docIn(drawn.api, 'products', one.id);
    const { id: _id, code: _code, ...values } = { ...one, name: 'Hàng khác', unit: 'cuộn' };
    await drawn.api.saveProduct(one.id, { ...values, version: v });
    const asked = drawn.api.productsCopy.mock.calls.length;

    await edit();
    await user.type(screen.getByRole('textbox', { name: words.lists.columns.unit }), 'z');
    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));

    const notice = await screen.findByRole('alert');
    expect(notice.textContent).toContain(words.lists.products.conflict);
    expect(valueOf(screen.getByRole('textbox', { name: words.lists.columns.unit }))).toBe(
      `${one.unit}z`,
    );
    await userEvent.click(
      within(notice).getByRole('button', { name: words.lists.products.conflictReload }),
    );
    await screen.findByRole('heading', { level: 2, name: values.name });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(valueOf(screen.getByRole('textbox', { name: words.lists.columns.unit }))).toBe('cuộn');
    expect(drawn.api.productsCopy).toHaveBeenCalledTimes(asked);
  });

  it('A save that fails says so, one the BFF refuses as no longer allowed says that, and one it refuses as invalid says that; each keeps what was typed', async () => {
    const one = DEMO_PRODUCTS[0];
    for (const [status, expected] of [
      [503, words.lists.products.saveFailed],
      [403, words.lists.products.saveForbidden],
      [400, words.lists.products.saveRefused],
    ] as const) {
      const drawn = openApp(`/products/${one.id}`, {
        override: (spied) => {
          spied.saveProduct.mockRejectedValueOnce(new ApiError(status));
        },
      });
      await screen.findByRole('heading', { level: 2, name: one.name });
      await edit();
      await user.type(screen.getByRole('textbox', { name: words.lists.columns.unit }), 'z');
      await userEvent.click(screen.getByRole('button', { name: words.settings.save }));

      expect((await screen.findByRole('alert')).textContent).toContain(expected);
      expect(valueOf(screen.getByRole('textbox', { name: words.lists.columns.unit }))).toBe(
        `${one.unit}z`,
      );
      drawn.unmount();
    }
  });

  it('An unknown product address says the product is not there, with the way back, and shows no product’s details', async () => {
    openApp(`/products/${demoId(999)}`);

    expect(await screen.findByText(words.lists.products.notThere)).toBeTruthy();
    expect(await backLink(words.lists.products.back)).toBeTruthy();
    expect(screen.queryAllByRole('heading', { level: 3 })).toHaveLength(0);
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('A product with no note has its Note card, a dash in it, for the editor and for a reader alike; the editor’s box gives a place to write one', async () => {
    const quiet = DEMO_PRODUCTS.find((one) => textOf(one.extra['note']) === '')!;
    const headings = [
      words.lists.products.basic,
      words.lists.products.unitPrice,
      words.lists.products.stock,
      words.lists.products.note,
      words.person.ownFields,
    ];
    const office = openApp(`/products/${quiet.id}`);

    expect(await screen.findByRole('heading', { level: 2, name: quiet.name })).toBeTruthy();
    expect(
      screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual([...headings, words.parts.dangerZone]);
    const note = () =>
      within(
        screen
          .getByRole('heading', { level: 3, name: words.lists.products.note })
          .closest('section')!,
      );
    expect(note().getByText('—')).toBeTruthy();
    expect(office.container.querySelectorAll('.mantine-Grid-col')).toHaveLength(2);
    await edit();
    expect(valueOf(note().getByRole('textbox'))).toBe('');
    office.unmount();

    const reader = openApp(`/products/${quiet.id}`, {
      override: (spied) => {
        spied.me.mockResolvedValue({
          user: { name: 'Xem', root: false, permissions: READER },
        });
      },
    });
    expect(await screen.findByRole('heading', { level: 2, name: quiet.name })).toBeTruthy();
    // A reader who does not see prices has the unit card with no price in its title.
    expect(
      screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual(
      headings.map((title) =>
        title === words.lists.products.unitPrice ? words.lists.columns.unit : title,
      ),
    );
    expect(note().getByText('—')).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(reader.container.querySelectorAll('.mantine-Grid-col')).toHaveLength(2);
  });

  it('The product’s page says so, and offers another try, when the product cannot be read', async () => {
    const first = DEMO_PRODUCTS[0];
    openApp(`/products/${first.id}`, {
      override: (spied) => {
        spied.productsCopy.mockRejectedValueOnce(new ApiError(503));
      },
    });

    // The way back is there when the record fails to load, not only once it is shown.
    const retry = await screen.findByRole('button', { name: words.common.retry });
    expect(await backLink(words.lists.products.back)).toBeTruthy();
    await userEvent.click(retry);
    expect(await screen.findByRole('heading', { level: 2, name: first.name })).toBeTruthy();
    expect(await backLink(words.lists.products.back)).toBeTruthy();
  });

  // Adding: the same record the import would put in, from the same two schemas (case-table 7 to 11)
  const codeWord = (kind: 'customers' | 'products') => words.lists[kind].codeInvalid;
  const taken = (kind: 'customers' | 'products') => words.lists[kind].codeTaken;
  const viewer = {
    override: (spied: Spied) => {
      spied.me.mockResolvedValue({
        user: { name: 'Xem', root: false, permissions: READER },
      });
    },
  };

  it('A customer add with a code of the wrong shape, or no name is refused in the window with its own word at its box and makes no call; no code is asked', async () => {
    const drawn = openApp('/customers/new');
    await addWindow();
    const add = () =>
      userEvent.click(screen.getByRole('button', { name: words.lists.customers.create }));

    // nothing typed: a name is asked, a code is not
    await add();
    expect(await screen.findByText(words.lists.customers.nameNeeded)).toBeTruthy();
    expect(screen.queryByText(codeWord('customers'))).toBeNull();
    await openMore();
    // a code of the wrong shape, with a name
    await user.type(boxOf(words.lists.columns.name), wordsVi.lists.columns.name);
    await user.type(boxOf(words.lists.columns.code), 'a b');
    await add();
    expect(screen.getByText(codeWord('customers'))).toBeTruthy();
    expect(screen.queryByText(words.lists.customers.nameNeeded)).toBeNull();
    // a good code and a name of spaces
    await userEvent.clear(boxOf(words.lists.columns.code));
    await user.type(boxOf(words.lists.columns.code), 'KH-90');
    await userEvent.clear(boxOf(words.lists.columns.name));
    await user.type(boxOf(words.lists.columns.name), '   ');
    await add();
    expect(screen.getByText(words.lists.customers.nameNeeded)).toBeTruthy();
    expect(screen.queryByText(codeWord('customers'))).toBeNull();
    // a phone that is no phone
    await user.type(boxOf(words.lists.columns.name), 'Cô Ba');
    await user.type(boxOf(words.lists.columns.phone), '123');
    await add();
    expect(screen.getByText(words.phone.invalid)).toBeTruthy();
    expect(drawn.api.addCustomer).not.toHaveBeenCalled();
  });

  it('The add form offers the import’s columns and asks the import’s code rule: the customer’s code, name, phone, address and note; the product’s code, name, unit, price, stock and note', async () => {
    const customer = openApp('/customers/new');
    const dialog = within(await addWindow());
    // the name alone is required, said to a reader of the screen as well as by the star; the first box has the focus; the code and the note are folded
    expect(
      dialog
        .getAllByRole('textbox')
        .map((box) => [valueOf(box), box.getAttribute('aria-required')]),
    ).toEqual([
      ['', 'true'],
      ['', null],
      ['', null],
    ]);
    await waitFor(() => expect(document.activeElement).toBe(boxOf(words.lists.columns.name)));
    await openMore();
    expect(
      dialog
        .getAllByRole('textbox')
        .map((box) => document.querySelector(`label[for="${box.id}"]`)?.textContent),
    ).toEqual([
      expect.stringMatching(starting(words.lists.columns.name)),
      words.lists.columns.phone,
      words.lists.columns.address,
      words.lists.columns.code,
      // the company's own fields (the demo's two; the group is a choice, no text box), before the note
      DEMO_CUSTOMER_FIELDS[1].label.en,
      words.lists.customers.note,
    ]);
    expect(dialog.getByText(words.lists.codeHint)).toBeTruthy();
    customer.unmount();

    openApp('/products/new');
    const window = within(await productWindow());
    // name, price and unit are required, said to a reader of the screen as well as by the star; the code, the stock and the note are folded
    expect(
      window
        .getAllByRole('textbox')
        .map((box) => [valueOf(box), box.getAttribute('aria-required')]),
    ).toEqual([
      ['', 'true'],
      ['', 'true'],
      [words.lists.products.firstUnit, 'true'],
    ]);
    await waitFor(() => expect(document.activeElement).toBe(boxOf(words.lists.columns.name)));
    await openMore();
    expect(
      window
        .getAllByRole('textbox')
        .map((box) => document.querySelector(`label[for="${box.id}"]`)?.textContent),
    ).toEqual([
      expect.stringMatching(starting(words.lists.columns.name)),
      expect.stringMatching(starting(words.lists.columns.price)),
      expect.stringMatching(starting(words.lists.columns.unit)),
      words.lists.columns.code,
      // the company's own fields (the demo's two, both text boxes), before the note
      DEMO_PRODUCT_FIELDS[0].label.en,
      DEMO_PRODUCT_FIELDS[1].label.en,
      words.lists.products.note,
    ]);
    // the stock is on at first, as an import reads a blank stock cell
    expect(
      window.getByRole<HTMLInputElement>('switch', { name: words.lists.columns.stocked }).checked,
    ).toBe(true);
  });

  it('A product add with no name, no unit, no price, a minus price or a fractional price is refused in the window and makes no call', async () => {
    const drawn = openApp('/products/new');
    await productWindow();
    const add = () =>
      userEvent.click(screen.getByRole('button', { name: words.lists.products.create }));
    const price = () => boxOf(words.lists.columns.price);
    const word = words.lists.products.priceInvalid;
    // no name and no price: their own words, and no code is asked; a code of the wrong shape: the code's word
    await add();
    expect(await screen.findByText(words.lists.products.nameNeeded)).toBeTruthy();
    expect(screen.queryByText(codeWord('products'))).toBeNull();
    await openMore();
    await user.type(boxOf(words.lists.columns.code), 'a b');
    await add();
    expect(await screen.findByText(codeWord('products'))).toBeTruthy();
    await userEvent.clear(boxOf(words.lists.columns.code));
    await user.type(boxOf(words.lists.columns.code), 'VT-90');
    await user.type(boxOf(words.lists.columns.name), 'Xi măng');

    // no unit and no price
    await userEvent.clear(boxOf(words.lists.columns.unit));
    await add();
    expect(await screen.findByText(words.lists.products.unitNeeded)).toBeTruthy();
    expect(screen.getByText(word)).toBeTruthy();
    // a unit, and a minus price, then a fractional one
    await user.type(boxOf(words.lists.columns.unit), 'bao');
    for (const [how, text] of [
      ['type', '-5'],
      ['paste', '95000.5'],
    ] as const) {
      await userEvent.clear(price());
      await userEvent.click(price());
      await (how === 'type' ? user.type(price(), text) : userEvent.paste(text));
      await add();
      expect(screen.getByText(word)).toBeTruthy();
    }
    expect(screen.queryByText(words.lists.products.unitNeeded)).toBeNull();
    expect(drawn.api.addProduct).not.toHaveBeenCalled();
  });

  it('A taken code shows its own notice, in either case it was typed in, and keeps every field as typed; a customer and a product both', async () => {
    const taken1 = DEMO_CUSTOMERS[0];
    const customer = openApp('/customers/new');
    await addWindow();
    await openMore();
    await user.type(boxOf(words.lists.columns.code), taken1.code.toLowerCase());
    await user.type(boxOf(words.lists.columns.name), 'Người mới');
    await user.type(boxOf(words.lists.columns.phone), '0900111222');
    await userEvent.click(screen.getByRole('button', { name: words.lists.customers.create }));

    // said at the code's box, which takes the focus so that a reader of the screen says it
    expect(await screen.findByText(taken('customers'))).toBeTruthy();
    expect(boxOf(words.lists.columns.code).getAttribute('aria-invalid')).toBe('true');
    await waitFor(() => expect(document.activeElement).toBe(boxOf(words.lists.columns.code)));
    expect(valueOf(boxOf(words.lists.columns.code))).toBe(taken1.code.toLowerCase());
    expect(valueOf(boxOf(words.lists.columns.name))).toBe('Người mới');
    expect(valueOf(boxOf(words.lists.columns.phone))).toBe('0900111222');
    expect(screen.queryByRole('heading', { level: 2, name: 'Người mới' })).toBeNull();
    expect((await docsIn(customer.api, 'customers')).length).toBe(DEMO_CUSTOMERS.length);
    customer.unmount();

    const first = DEMO_PRODUCTS[0];
    const product = openApp('/products/new');
    await productWindow();
    await openMore();
    await user.type(boxOf(words.lists.columns.code), first.code);
    await user.type(boxOf(words.lists.columns.name), 'Hàng mới');
    await user.type(boxOf(words.lists.columns.price), '5000');
    await userEvent.click(screen.getByRole('button', { name: words.lists.products.create }));

    // said at the code's box, which takes the focus
    expect(await screen.findByText(taken('products'))).toBeTruthy();
    expect(boxOf(words.lists.columns.code).getAttribute('aria-invalid')).toBe('true');
    await waitFor(() => expect(document.activeElement).toBe(boxOf(words.lists.columns.code)));
    expect(valueOf(boxOf(words.lists.columns.name))).toBe('Hàng mới');
    expect(valueOf(boxOf(words.lists.columns.unit))).toBe(words.lists.products.firstUnit);
    expect(valueOf(boxOf(words.lists.columns.price))).toBe('5,000');
    expect((await docsIn(product.api, 'products')).length).toBe(DEMO_PRODUCTS.length);
  });

  it('A cued refusal shows the same notice, and the next press, with another code, adds the customer and opens its page', async () => {
    const drawn = openApp('/customers/new', { cue: 'addCustomer:409' });
    await addWindow();
    await openMore();
    await user.type(boxOf(words.lists.columns.code), ' kh-90 ');
    await user.type(boxOf(words.lists.columns.name), '  Người mới ');
    await user.type(boxOf(words.lists.columns.address), '12 Lê Lợi');
    await userEvent.click(screen.getByRole('button', { name: words.lists.customers.create }));
    expect(await screen.findByText(taken('customers'))).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: words.lists.customers.create }));

    expect(await screen.findByRole('heading', { level: 2, name: 'Người mới' })).toBeTruthy();
    expect(drawn.api.addCustomer).toHaveBeenCalledTimes(2);
    expect(drawn.api.addCustomer).toHaveBeenLastCalledWith({
      id: AN_ID,
      code: 'kh-90',
      name: 'Người mới',
      extra: { address: '12 Lê Lợi' },
    });
    // the server capitalised it, as it does an imported code; the new customer is read first, the window gone
    expect(screen.getAllByText('KH-90').length).toBeGreaterThan(0);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('A product added with the stock switch untouched is sent with stocked true, as a blank stock cell in an import reads, its price whole, and opens on its own page; the switch off is sent false', async () => {
    const drawn = openApp('/products/new');
    await productWindow();
    await openMore();
    await user.type(boxOf(words.lists.columns.code), 'vt-90');
    await user.type(boxOf(words.lists.columns.name), 'Xi măng PCB40');
    await userEvent.clear(boxOf(words.lists.columns.unit));
    await user.type(boxOf(words.lists.columns.unit), 'bao');
    await user.type(boxOf(words.lists.columns.price), '95000');
    await user.type(boxOf(words.lists.products.note), ' Kho 2 ');
    await userEvent.click(screen.getByRole('button', { name: words.lists.products.create }));

    expect(await screen.findByRole('heading', { level: 2, name: 'Xi măng PCB40' })).toBeTruthy();
    expect(drawn.api.addProduct).toHaveBeenCalledExactlyOnceWith({
      id: AN_ID,
      code: 'vt-90',
      name: 'Xi măng PCB40',
      unit: 'bao',
      price: 95000,
      stocked: true,
      extra: { note: 'Kho 2' },
    });
    // the new product is read first, the window gone
    expect(screen.getAllByText('VT-90').length).toBeGreaterThan(0);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    drawn.unmount();

    const off = openApp('/products/new');
    await productWindow();
    await user.type(boxOf(words.lists.columns.name), 'Hàng ngoài kho');
    await user.type(boxOf(words.lists.columns.price), '1000');
    await openMore();
    await userEvent.click(screen.getByRole('switch', { name: words.lists.columns.stocked }));
    await userEvent.click(screen.getByRole('button', { name: words.lists.products.create }));
    await screen.findByRole('heading', { level: 2, name: 'Hàng ngoài kho' });
    expect(off.api.addProduct).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ stocked: false }),
    );
  });

  it('An add that fails says so, one the BFF refuses as no longer allowed says that, and one to a full list says the list is full; each keeps what was typed', async () => {
    const full = new ApiError(413, false, null, LIST_FULL);
    for (const [kind, error, expected] of [
      ['customers', new ApiError(503), words.lists.customers.createFailed],
      ['customers', new ApiError(403), words.lists.customers.createForbidden],
      ['customers', full, words.lists.full],
      ['products', new ApiError(400), words.lists.products.createFailed],
      ['products', new ApiError(403), words.lists.products.createForbidden],
      ['products', full, words.lists.full],
    ] as const) {
      const drawn = openApp(`/${kind}/new`, {
        override: (spied) => {
          spied.addCustomer.mockRejectedValueOnce(error);
          spied.addProduct.mockRejectedValueOnce(error);
        },
      });
      if (kind === 'customers') await addWindow();
      else await productWindow();
      await user.type(boxOf(words.lists.columns.name), wordsVi.lists.columns.name);
      if (kind === 'products') await user.type(boxOf(words.lists.columns.price), '5000');
      await userEvent.click(screen.getByRole('button', { name: words.lists[kind].create }));

      expect((await screen.findByRole('alert')).textContent).toContain(expected);
      expect(valueOf(boxOf(words.lists.columns.name))).toBe(wordsVi.lists.columns.name);
      drawn.unmount();
    }
  });

  it('Whoever may see orders but not edit them sees no Add on either list and cannot open the add pages; whoever may edit sees one on both, beside the root’s Import', async () => {
    for (const kind of ['customers', 'products'] as const) {
      const reader = openApp(`/${kind}`, viewer);
      await screen.findByRole('table');
      expect(screen.queryByRole('link', { name: words.lists[kind].newButton })).toBeNull();
      reader.unmount();

      const blocked = openApp(`/${kind}/new`, viewer);
      expect(
        await screen.findByRole('heading', { level: 2, name: words.forbidden.title }),
      ).toBeTruthy();
      expect(screen.queryByRole('textbox')).toBeNull();
      blocked.unmount();

      const office = openApp(`/${kind}`, { as: 'EMP-0001' });
      await screen.findByRole('table');
      const add = screen.getByRole('link', {
        name:
          kind === 'customers' ? words.lists.customers.newButton : words.lists.products.newButton,
      });
      expect(add.getAttribute('href')).toBe(`/${kind}/new`);
      expect(screen.queryByRole('link', { name: words.lists.import })).toBeNull();
      office.unmount();

      const root = openApp(`/${kind}`);
      await screen.findByRole('table');
      expect(screen.getByRole('link', { name: words.lists.import })).toBeTruthy();
      await userEvent.click(
        screen.getByRole('link', {
          name:
            kind === 'customers' ? words.lists.customers.newButton : words.lists.products.newButton,
        }),
      );
      expect(await screen.findByRole('dialog')).toBeTruthy();
      expect(
        await screen.findByRole('textbox', { name: starting(words.lists.columns.name) }),
      ).toBeTruthy();
      root.unmount();
    }
  });

  it('Whoever may edit orders but not see them cannot open the add pages by their address, as the list itself is closed to them', async () => {
    // staff.canView gives the person a menu at all, without Customers or Products in it
    const editor = {
      override: (spied: Spied) => {
        spied.me.mockResolvedValue({
          user: {
            name: 'Sửa',
            root: false,
            permissions: { 'orders.canEdit': true, 'staff.canView': true },
          },
        });
      },
    };
    for (const kind of ['customers', 'products'] as const) {
      for (const path of [`/${kind}`, `/${kind}/new`]) {
        const drawn = openApp(path, editor);
        expect(
          await screen.findByRole('heading', { level: 2, name: words.forbidden.title }),
        ).toBeTruthy();
        expect(screen.queryByRole('textbox')).toBeNull();
        drawn.unmount();
      }
    }
  });

  it('The add windows read in Vietnamese and close on Hủy, over their list', async () => {
    const drawn = openApp('/customers/new', { language: 'vi' });
    expect(
      await screen.findByRole('dialog', { name: new RegExp(wordsVi.lists.customers.newTitle) }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: wordsVi.lists.customers.create })).toBeTruthy();
    // the window closes on "Hủy", over the list it opened on
    await userEvent.click(screen.getByRole('button', { name: wordsVi.parts.cancel }));
    expect(
      await screen.findByRole('heading', { level: 2, name: wordsVi.nav.customers }),
    ).toBeTruthy();
    drawn.unmount();

    openApp('/products/new', { language: 'vi' });
    expect(
      await screen.findByRole('dialog', { name: new RegExp(wordsVi.lists.products.newTitle) }),
    ).toBeTruthy();
    expect(await screen.findByRole('button', { name: wordsVi.lists.products.create })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: wordsVi.parts.cancel }));
    expect(
      await screen.findByRole('heading', { level: 2, name: wordsVi.nav.products }),
    ).toBeTruthy();
  });
});

describe('the lists open from a copy the browser keeps', () => {
  const opened = (kind: 'customers' | 'products') => ({
    list: kind === 'customers' ? DEMO_CUSTOMERS : DEMO_PRODUCTS,
    back: words.lists[kind].back,
  });

  it('A list says how old its copy is beside Import and Add, with the icon that checks it now; the check asks the BFF again', async () => {
    const drawn = openApp('/customers');
    await screen.findByText('KH-001');
    const age = screen.getByTestId('copy-age');
    expect(age.textContent).toBe('');
    expect(drawn.api.customersCopy).toHaveBeenCalledExactlyOnceWith('');
    const toolbar = age.parentElement as HTMLElement;
    expect(within(toolbar).getByRole('link', { name: words.lists.import })).toBeTruthy();
    expect(
      within(toolbar).getByRole('link', { name: words.lists.customers.newButton }),
    ).toBeTruthy();

    await userEvent.click(within(age).getByRole('button', { name: words.common.copyRefresh }));

    await waitFor(() => expect(drawn.api.customersCopy).toHaveBeenCalledTimes(2));
    expect(drawn.api.customersCopy).toHaveBeenLastCalledWith(expect.stringMatching(ULID));
  });

  it.each(['customers', 'products'] as const)(
    'A %s record opens and goes back with no spinner and no new check inside the minute, and a save is in the list at once',
    async (kind) => {
      const { list, back } = opened(kind);
      const one = list[0];
      const drawn = openApp(`/${kind}`);
      await screen.findByText(one.code);

      await openRecordPage(
        one.name,
        kind === 'customers' ? words.staff.openFull : words.parts.openPage,
      );
      await screen.findByRole('heading', { level: 2, name: one.name });
      await screen.findByRole('heading', { level: 3, name: words.lists[kind].basic });
      expect(screen.queryByLabelText(words.common.loading)).toBeNull();
      await edit();
      await userEvent.clear(boxOf(words.lists.columns.name));
      await user.type(boxOf(words.lists.columns.name), 'Tên mới');
      await userEvent.click(screen.getByRole('button', { name: words.settings.save }));
      expect((await screen.findByRole('status')).textContent).toBe(words.lists[kind].saved);
      await userEvent.click(await backLink(back));

      expect(await screen.findByText('Tên mới')).toBeTruthy();
      expect(screen.queryByLabelText(words.common.loading)).toBeNull();
      expect(
        drawn.api[kind === 'customers' ? 'customersCopy' : 'productsCopy'],
      ).toHaveBeenCalledTimes(1);
    },
  );

  it.each(['customers', 'products'] as const)(
    'A %s record added is in the list at once, with no new check',
    async (kind) => {
      const { back } = opened(kind);
      const drawn = openApp(`/${kind}`);
      await screen.findByText('KH-001'.replace('KH', kind === 'customers' ? 'KH' : 'VT'));
      await userEvent.click(screen.getByRole('link', { name: words.lists[kind].newButton }));
      if (kind === 'customers') await addWindow();
      else await productWindow();
      await openMore();
      await user.type(boxOf(words.lists.columns.code), 'zz-90');
      await user.type(boxOf(words.lists.columns.name), 'Mới thêm');
      if (kind === 'products') await user.type(boxOf(words.lists.columns.price), '5000');
      await userEvent.click(screen.getByRole('button', { name: words.lists[kind].create }));
      await screen.findByRole('heading', { level: 2, name: 'Mới thêm' });
      await userEvent.click(await backLink(back));

      expect(await screen.findByText('ZZ-90')).toBeTruthy();
      expect(
        drawn.api[kind === 'customers' ? 'customersCopy' : 'productsCopy'],
      ).toHaveBeenCalledTimes(1);
    },
  );
});

describe('the customers and the products on a phone', () => {
  it.each(['customers', 'products'] as const)(
    'The title row’s plus adds a record of %s for whoever may edit orders',
    async (kind) => {
      atWidth('phone');
      openApp(`/${kind}`, { as: 'EMP-0001' });

      const add = await screen.findByRole('link', { name: words.lists[kind].newButton });
      expect(add.getAttribute('href')).toBe(`/${kind}/new`);
    },
  );

  it('On a phone a list which a row of the More page opens for the root (the customers’, the products’) has the More page’s name before its title, and the orders’, a page of the bar, has none', async () => {
    atWidth('phone');
    const main = () => within(document.querySelector('main')!);
    for (const kind of ['customers', 'products'] as const) {
      const opened = openApp(`/${kind}`);
      await screen.findByRole('heading', { level: 2, name: words.nav[kind] });
      expect(main().getByRole('link', { name: words.nav.more }).getAttribute('href')).toBe('/more');
      opened.unmount();
    }

    openApp('/orders');

    await screen.findByRole('heading', { level: 2, name: words.nav.orders });
    expect(main().queryByRole('link', { name: words.nav.more })).toBeNull();
  });

  it.each(['customers', 'products'] as const)(
    'No import and no refresh icon are drawn on a phone for the root, who imports from a computer’s width',
    async (kind) => {
      atWidth('phone');
      openApp(`/${kind}`);

      // The list is drawn, so the page's whole phone form is there to be read.
      await screen.findByRole('button', {
        name: new RegExp(`^${(kind === 'customers' ? DEMO_CUSTOMERS : DEMO_PRODUCTS)[0].name}`),
      });
      expect(screen.queryByRole('link', { name: words.lists.import })).toBeNull();
      expect(screen.queryByRole('button', { name: words.common.copyRefresh })).toBeNull();
    },
  );

  it('The product’s add on a phone is a window over the list, with its create and Hủy', async () => {
    atWidth('phone');
    openApp('/products/new');

    await productWindow();
    expect(screen.getByRole('button', { name: words.lists.products.create })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: words.parts.cancel }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await screen.findByRole('heading', { level: 2, name: words.nav.products })).toBeTruthy();
  });

  it('The copy’s age is drawn on a phone only when it tells something: not while the app checks it each minute, and once the device is offline for two it is', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      atWidth('phone');
      openApp('/customers');

      await screen.findByRole('button', { name: DEMO_CUSTOMERS[0].name });
      expect(screen.queryByTestId('copy-age')).toBeNull();

      // The minute's check answers a moment after it starts: the age is read once its answer is in, not 10 ms after the start.
      await act(() => vi.advanceTimersByTimeAsync(2 * 60_000 + 10));
      await waitFor(() => expect(screen.queryByTestId('copy-age')).toBeNull());

      // The words are read each 15 seconds and the copy is checked each minute: half a minute past the
      // two keeps the age inside its second minute wherever those two fall against each other.
      online(false);
      await act(() => vi.advanceTimersByTimeAsync(2 * 60_000 + 30_000));
      // Under load the minute's check answered after the device went offline can be lost, so the age then counts from the check
      // before it: the page says two minutes or three, never fewer and never "now".
      expect([2, 3].map((n) => words.common.copyMinutes.replace('{{count}}', String(n)))).toContain(
        screen.getByTestId('copy-age').textContent,
      );
    } finally {
      online(true);
      vi.useRealTimers();
    }
  });

  it('The plus is not drawn for whoever may not edit orders', async () => {
    atWidth('phone');
    openApp('/customers', {
      override: (spied) => {
        spied.me.mockResolvedValue({
          user: { name: 'Xem', root: false, permissions: READER },
        });
      },
    });

    await screen.findByRole('button', { name: DEMO_CUSTOMERS[0].name });
    expect(screen.queryByRole('link', { name: words.lists.customers.newButton })).toBeNull();
  });

  it('A pull from the top checks the copy once and draws its mark meanwhile', async () => {
    atWidth('phone');
    const { api } = openApp('/customers');
    await waitFor(() => expect(api.customersCopy).toHaveBeenCalled());
    await screen.findByText(DEMO_CUSTOMERS[0].name);
    const before = api.customersCopy.mock.calls.length;

    fireEvent.touchStart(document, { touches: [{ clientY: 100 }] });
    fireEvent.touchMove(document, { touches: [{ clientY: 300 }] });
    expect(screen.getByRole('status', { name: words.common.copyRefresh })).toBeTruthy();
    fireEvent.touchEnd(document);

    await waitFor(() => expect(api.customersCopy.mock.calls.length).toBe(before + 1));
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
  });

  it('A customer with a phone has Call on a left swipe, its address tel: and the digits; one with none has no act', async () => {
    atWidth('phone');
    const [first, second] = DEMO_CUSTOMERS;
    openApp('/customers', {
      override: (spied, original) =>
        customersOnce(spied, original, (docs) =>
          docs.map((read) =>
            read.record.id === second.id
              ? {
                  ...read,
                  record: { ...read.record, extra: { ...read.record.extra, phone: '' } },
                }
              : read,
          ),
        ),
    });

    await screen.findByRole('button', { name: first.name });
    const calls = screen.getAllByRole('link', { name: words.staff.call });
    expect(calls).toHaveLength(DEMO_CUSTOMERS.length - 1);
    expect(calls[0].getAttribute('href')).toBe(
      `tel:${normalisePhone(textOf(first.extra['phone']))}`,
    );
  });

  it('A product’s row opens its page on a press', async () => {
    atWidth('phone');
    openApp('/products');

    await userEvent.click(await screen.findByRole('button', { name: DEMO_PRODUCTS[0].name }));

    expect(
      await screen.findByRole('heading', { level: 2, name: DEMO_PRODUCTS[0].name }),
    ).toBeTruthy();
  });

  it('A product’s row says its code and its price per unit, in the language’s words', async () => {
    atWidth('phone');
    openApp('/products', { language: 'vi' });

    const product = DEMO_PRODUCTS[0];
    await screen.findByRole('button', { name: product.name });
    const amount = new Intl.NumberFormat('vi').format(product.price!);
    expect(
      screen.getAllByText(
        `${product.code} · ${wordsVi.orders.money.replace('{{amount}}', amount)}/${product.unit}`,
      ).length,
    ).toBeGreaterThan(0);
  });

  describe('a customer’s or a product’s page, read first', () => {
    /** What a folded row says of itself: the grey line that describes its press. */
    const lineOf = (title: string) => {
      const row = screen.getByRole('button', { name: new RegExp(`^${title}`) });
      return document.getElementById(row.getAttribute('aria-describedby')!)?.textContent;
    };
    const rowOf = (title: string) => screen.getByRole('button', { name: new RegExp(`^${title}`) });
    /** Rows held open with no arrow are no press: none of these titles is a button. */
    const noArrow = (titles: string[]) =>
      titles.forEach((title) =>
        expect(screen.queryByRole('button', { name: new RegExp(`^${title}`) })).toBeNull(),
      );
    const reader = (spied: Spied) =>
      spied.me.mockResolvedValue({
        user: { name: 'Xem', root: false, permissions: READER },
      });

    it('a customer reads as the card and folded rows with their lines, the call under it, the code drawn once and no box', async () => {
      atWidth('phone');
      const one = DEMO_CUSTOMERS[0];
      openApp(`/customers/${one.id}`);

      expect(await screen.findByRole('heading', { level: 2, name: one.name })).toBeTruthy();
      expect(screen.queryAllByRole('textbox')).toHaveLength(0);
      expect(screen.getAllByText(one.code)).toHaveLength(1);
      expect(screen.getByRole('button', { name: words.person.edit })).toBeTruthy();
      expect(screen.getByRole('link', { name: words.staff.call }).getAttribute('href')).toBe(
        `tel:${normalisePhone(textOf(one.extra['phone']))}`,
      );
      expect(lineOf(words.lists.customers.contacts)).toBe(phoneShown(textOf(one.extra['phone'])));
      expect(lineOf(words.lists.customers.address)).toBe(textOf(one.extra['address']));
      expect(lineOf(words.lists.customers.note)).toBe(textOf(one.extra['note']).split('\n')[0]);
      expect(rowOf(words.lists.customers.contacts).getAttribute('aria-expanded')).toBe('false');
      expect(screen.queryByRole('button', { name: words.settings.save })).toBeNull();
    });

    it('a customer with no phone has no call and no phone row; with no note, the note row is left out too', async () => {
      atWidth('phone');
      const one = DEMO_CUSTOMERS[0];
      openApp(`/customers/${one.id}`, {
        override: (spied, original) =>
          customersOnce(spied, original, (docs) =>
            docs.map((read) => ({
              ...read,
              record: { ...read.record, extra: { address: 'Số 5' } },
            })),
          ),
      });

      await screen.findByRole('heading', { level: 2, name: one.name });
      expect(screen.queryByRole('link', { name: words.staff.call })).toBeNull();
      noArrow([words.lists.customers.contacts, words.lists.customers.note]);
      expect(lineOf(words.lists.customers.address)).toBe('Số 5');
    });

    it('a reader has no pencil and no call to edit with, and the note row, where the note is empty, is left out', async () => {
      atWidth('phone');
      const one = DEMO_CUSTOMERS[0];
      openApp(`/customers/${one.id}`, {
        override: (spied, original) => {
          reader(spied);
          customersOnce(spied, original, (docs) =>
            docs.map((read) => ({
              ...read,
              record: { ...read.record, extra: { phone: '0903111001' } },
            })),
          );
        },
      });

      await screen.findByRole('heading', { level: 2, name: one.name });
      expect(screen.queryByRole('button', { name: words.person.edit })).toBeNull();
      noArrow([words.lists.customers.note]);
      expect(rowOf(words.lists.customers.contacts)).toBeTruthy();
    });

    it('a note of several lines is shown in its row by its first line and a mark that more follows', async () => {
      atWidth('phone');
      const one = DEMO_CUSTOMERS[0];
      openApp(`/customers/${one.id}`, {
        override: (spied, original) =>
          customersOnce(spied, original, (docs) =>
            docs.map((read) => ({
              ...read,
              record: { ...read.record, extra: { note: 'Gọi trước.\nGiao sau 15 giờ.' } },
            })),
          ),
      });

      await screen.findByRole('heading', { level: 2, name: one.name });
      expect(lineOf(words.lists.customers.note)).toBe('Gọi trước.…');
    });

    it('a product’s note of several lines reads the same', async () => {
      atWidth('phone');
      const one = DEMO_PRODUCTS[0];
      openApp(`/products/${one.id}`, {
        override: (spied, original) =>
          productsOnce(spied, original, (docs) =>
            docs.map((read) => ({
              ...read,
              record: { ...read.record, extra: { note: 'Hàng nặng.\nCần xe nâng.' } },
            })),
          ),
      });

      await screen.findByRole('heading', { level: 2, name: one.name });
      expect(lineOf(words.lists.products.note)).toBe('Hàng nặng.…');
    });

    it.each(['customers', 'products'] as const)(
      'a reader of a record with a note has its note row, and no pencil, as %s',
      async (kind) => {
        atWidth('phone');
        const one = (kind === 'customers' ? DEMO_CUSTOMERS : DEMO_PRODUCTS).find(
          (each) => textOf(each.extra['note']) !== '',
        )!;
        openApp(`/${kind}/${one.id}`, { override: (spied) => reader(spied) });

        await screen.findByRole('heading', { level: 2, name: one.name });
        expect(screen.queryByRole('button', { name: words.person.edit })).toBeNull();
        expect(lineOf(words.lists[kind].note)).toBe(textOf(one.extra['note']).split('\n')[0]);
        // opened, the row holds the one fact its line said: the line is left out and the note is said once
        const note = textOf(one.extra['note']);
        await user.click(rowOf(words.lists[kind].note));
        expect(rowOf(words.lists[kind].note).getAttribute('aria-describedby')).toBeNull();
        expect(screen.getAllByText(note, { normalizer: (text) => text.trim() })).toHaveLength(1);
      },
    );

    it('the pencil opens every box of a customer with its save, and a save opens the row it changed, which says its address once', async () => {
      atWidth('phone');
      const one = DEMO_CUSTOMERS[0];
      const drawn = openApp(`/customers/${one.id}`);
      await screen.findByRole('heading', { level: 2, name: one.name });

      await user.click(screen.getByRole('button', { name: words.person.edit }));
      noArrow([
        words.lists.customers.contacts,
        words.lists.customers.address,
        words.lists.customers.note,
      ]);
      // the code is a box, as the name is
      expect(
        screen.getByRole('textbox', { name: starting(words.lists.columns.code) }),
      ).toBeTruthy();
      expect(screen.getByRole('textbox', { name: words.lists.columns.phone })).toBeTruthy();
      expect(screen.getByRole('textbox', { name: words.lists.customers.note })).toBeTruthy();
      expect(screen.queryByRole('link', { name: words.staff.call })).toBeNull();
      await user.type(screen.getByRole('textbox', { name: words.lists.columns.address }), ' 12');
      await user.click(saveBar());

      expect((await screen.findByRole('status')).textContent).toBe(words.lists.customers.saved);
      expect(drawn.api.saveCustomer).toHaveBeenCalledOnce();
      expect(screen.queryAllByRole('textbox')).toHaveLength(0);
      expect(rowOf(words.lists.customers.address).getAttribute('aria-expanded')).toBe('true');
      expect(rowOf(words.lists.customers.contacts).getAttribute('aria-expanded')).toBe('false');
      // the open row holds the one fact its line said: the line is left out, the address is said once
      expect(rowOf(words.lists.customers.address).getAttribute('aria-describedby')).toBeNull();
      expect(screen.getAllByText(`${textOf(one.extra['address'])} 12`)).toHaveLength(1);
      expect(lineOf(words.lists.customers.contacts)).toBeTruthy();
    });

    it('Cancel drops what was typed and reads the customer again', async () => {
      atWidth('phone');
      const one = DEMO_CUSTOMERS[0];
      const drawn = openApp(`/customers/${one.id}`);
      await screen.findByRole('heading', { level: 2, name: one.name });

      await user.click(screen.getByRole('button', { name: words.person.edit }));
      await user.type(screen.getByRole('textbox', { name: words.lists.columns.address }), ' 12');
      await user.click(screen.getByRole('button', { name: words.person.stopEdit }));

      expect(drawn.api.saveCustomer).not.toHaveBeenCalled();
      expect(lineOf(words.lists.customers.address)).toBe(textOf(one.extra['address']));
    });

    it('a product reads as its unit and price, its stock and its note in rows, and its pencil opens the boxes; a save of the stock opens that row', async () => {
      atWidth('phone');
      const one = DEMO_PRODUCTS[0];
      const drawn = openApp(`/products/${one.id}`);

      expect(await screen.findByRole('heading', { level: 2, name: one.name })).toBeTruthy();
      expect(screen.queryAllByRole('textbox')).toHaveLength(0);
      expect(screen.queryByRole('link', { name: words.staff.call })).toBeNull();
      const unitPriceLine = words.lists.products.priceLine
        .replace(
          '{{price}}',
          words.orders.money.replace('{{amount}}', new Intl.NumberFormat('en').format(one.price!)),
        )
        .replace('{{unit}}', one.unit);
      expect(lineOf(words.lists.products.unitPrice)).toBe(unitPriceLine);
      expect(lineOf(words.lists.products.stock)).toBe(
        one.stocked ? words.lists.yes : words.lists.no,
      );

      // opened, the row holds exactly the two facts its line said: the line is left out and they are said once
      await user.click(rowOf(words.lists.products.unitPrice));
      expect(
        await within(rowOf(words.lists.products.unitPrice).closest('section')!).findByText(
          words.lists.columns.price,
        ),
      ).toBeTruthy();
      expect(rowOf(words.lists.products.unitPrice).getAttribute('aria-describedby')).toBeNull();
      expect(screen.queryByText(unitPriceLine)).toBeNull();
      await user.click(rowOf(words.lists.products.unitPrice));
      expect(rowOf(words.lists.products.unitPrice).getAttribute('aria-describedby')).not.toBeNull();

      await user.click(screen.getByRole('button', { name: words.person.edit }));
      noArrow([
        words.lists.products.unitPrice,
        words.lists.products.stock,
        words.lists.products.note,
      ]);
      expect(screen.getByRole('textbox', { name: words.lists.columns.unit })).toBeTruthy();
      await user.click(screen.getByRole('switch', { name: words.lists.columns.stocked }));
      await user.click(screen.getByRole('button', { name: words.settings.save }));

      expect((await screen.findByRole('status')).textContent).toBe(words.lists.products.saved);
      expect(drawn.api.saveProduct).toHaveBeenCalledOnce();
      expect(rowOf(words.lists.products.stock).getAttribute('aria-expanded')).toBe('true');
      // the open stock row holds the one fact its line said: it is said once, under its label
      expect(rowOf(words.lists.products.stock).getAttribute('aria-describedby')).toBeNull();
      const stock = within(rowOf(words.lists.products.stock).closest('section')!);
      // a product now kept in stock draws its figures, which say so; one no longer kept says “Không”
      if (one.stocked) expect(stock.getAllByText(words.lists.no)).toHaveLength(1);
      else expect(stock.queryByText(words.lists.yes)).toBeNull();
      // the section's title names the fact: the value stands under it with no label of its own
      expect(stock.queryByText(words.lists.columns.stocked)).toBeNull();
      expect(rowOf(words.lists.products.unitPrice).getAttribute('aria-expanded')).toBe('false');
    });

    it('the product’s add window on a phone holds the name, price and unit, and the code, stock and note folded', async () => {
      atWidth('phone');
      openApp('/products/new');

      await productWindow();
      expect(
        screen.getByRole('textbox', { name: starting(words.lists.columns.name) }),
      ).toBeTruthy();
      expect(
        screen.getByRole('textbox', { name: starting(words.lists.columns.price) }),
      ).toBeTruthy();
      expect(screen.queryByRole('textbox', { name: words.lists.columns.code })).toBeNull();
      await openMore();
      expect(screen.getByRole('switch', { name: words.lists.columns.stocked })).toBeTruthy();
      expect(screen.getByRole('button', { name: words.lists.products.create })).toBeTruthy();
    });
  });
});
