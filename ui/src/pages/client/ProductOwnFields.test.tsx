import type { CustomField } from '@credo/shared';
import { DEMO_PRODUCTS } from '@credo/shared/demo';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { byRoot, openApp, type Spied } from '../../../tests/open';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { type Api, ApiError } from '../../api';
import type { DeviceStore } from '../../device';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const product = DEMO_PRODUCTS[1];
const BRAND = {
  key: 'brand',
  label: { vi: 'Thương hiệu', en: 'Brand' },
  kind: 'text' as const,
  options: [],
  inList: true,
};
const WEIGHT = {
  key: 'weight',
  label: { vi: 'Khối lượng', en: 'Weight' },
  kind: 'number' as const,
  options: [],
  inList: false,
};
const ownTitle = words.person.ownFields;
const starting = (word: string) => new RegExp(`^${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);

beforeEach(hideByWidthNow);

/** The root has saved these fields for the products before the app opens; the first product holds `extra` more, or less where a value is undefined. */
export const withProductFields =
  (fields: object[], extra: Record<string, unknown> = {}) =>
  (spied: Spied, original: Api, device: DeviceStore) => {
    void byRoot(device, () => original.getProductSetup()).then(({ version }) =>
      byRoot(device, () => original.saveProductSetup({ customFields: fields as never }, version)),
    );
    spied.productsCopy.mockImplementationOnce(async (version) => {
      const read = await original.productsCopy(version);
      return read.changed
        ? {
            ...read,
            data: {
              records: read.data.records.map((doc) =>
                doc.record.id === product.id
                  ? {
                      ...doc,
                      record: {
                        ...doc.record,
                        extra: Object.fromEntries(
                          Object.entries({ ...doc.record.extra, ...extra }).filter(
                            ([, value]) => value !== undefined,
                          ),
                        ),
                      },
                    }
                  : doc,
              ),
            },
          }
        : read;
    });
  };

const section = (title: string) =>
  within(screen.getByRole('heading', { level: 3, name: title }).closest('section')!);
const heading = () => screen.findByRole('heading', { level: 2, name: product.name });
/** The one card of a record read from 768. */
const card = () => within(document.querySelector<HTMLElement>('[data-part="record-facts"]')!);
const edit = () => user.click(screen.getByRole('button', { name: words.person.edit }));
const save = () => screen.getByRole('button', { name: words.settings.save });

describe('a product’s own fields, on its page', () => {
  it('the products’ list shows the own columns from a PC’s width only: a tablet’s table stays as it was', async () => {
    atWidth('wide');
    const drawn = openApp('/products', { language: 'vi' });
    await screen.findByText(product.name);
    await waitFor(() =>
      expect(screen.getAllByRole('columnheader').map((cell) => cell.textContent)).toContain(
        BRAND.label.vi,
      ),
    );
    drawn.unmount();

    atWidth('rows');
    openApp('/products', { language: 'vi' });
    await screen.findByText(product.name);

    // a tablet's framed rows say the code and the price per unit: no table, no own column
    expect(screen.queryByRole('columnheader')).toBeNull();
    expect(screen.queryByText(BRAND.label.vi)).toBeNull();
    expect(screen.getAllByTestId('record').length).toBeGreaterThan(1);
  });

  it('draws no section where the company has set no field', async () => {
    atWidth('wide');
    openApp(`/products/${product.id}`, { language: 'vi', override: withProductFields([]) });

    await heading();

    expect(screen.queryByRole('heading', { level: 3, name: ownTitle })).toBeNull();
  });

  it('draws each after the note at the side, read first as text and, after “Sửa”, as a box holding the value as saved', async () => {
    atWidth('wide');
    openApp(`/products/${product.id}`, {
      language: 'vi',
      override: withProductFields([BRAND, WEIGHT], { brand: 'Hà Tiên', weight: undefined }),
    });

    await heading();

    expect(screen.queryByRole('textbox')).toBeNull();
    // read from 768 the value is a cell of the card
    await waitFor(() => expect(card().getByText('Hà Tiên')).toBeTruthy());
    expect(card().getByText(BRAND.label.vi)).toBeTruthy();
    expect(card().queryByText(WEIGHT.label.vi)).toBeNull();
    await edit();
    const own = section(ownTitle);
    expect(
      (await own.findByRole<HTMLInputElement>('textbox', { name: BRAND.label.vi })).value,
    ).toBe('Hà Tiên');
    expect(own.getByRole<HTMLInputElement>('textbox', { name: WEIGHT.label.vi }).value).toBe('');
    const titles = screen.getAllByRole('heading', { level: 3 }).map((one) => one.textContent);
    expect(titles.indexOf(words.lists.products.note)).toBeLessThan(titles.indexOf(ownTitle));
  });

  it('saves a value typed beside what the form does not show, and Hủy puts the boxes back', async () => {
    atWidth('wide');
    const drawn = openApp(`/products/${product.id}`, {
      language: 'vi',
      override: withProductFields([BRAND, WEIGHT], {
        brand: 'Hà Tiên',
        weight: undefined,
        hidden: 'kept',
      }),
    });
    await heading();
    await edit();
    const weightBox = () =>
      screen.findByRole<HTMLInputElement>('textbox', { name: WEIGHT.label.vi });
    await user.type(await weightBox(), '50');
    await user.click(screen.getByRole('button', { name: words.settings.undo }));
    await edit();
    expect((await weightBox()).value).toBe('');

    await user.type(await weightBox(), '50');
    await user.click(save());

    expect(await screen.findByText(words.lists.products.saved)).toBeTruthy();
    expect(drawn.api.saveProduct).toHaveBeenCalledWith(
      product.id,
      expect.objectContaining({
        extra: expect.objectContaining({
          weight: 50,
          brand: 'Hà Tiên',
          hidden: 'kept',
          note: product.extra['note'] as string,
        }) as object,
      }),
    );
  });

  it('on a phone is read as a folded row: a field with no value is left off, and nothing yet is said where none has', async () => {
    atWidth('phone');
    openApp(`/products/${product.id}`, {
      language: 'vi',
      override: withProductFields([BRAND, WEIGHT], { brand: 'Hà Tiên', weight: undefined }),
    });
    await heading();

    await user.click(await screen.findByRole('button', { name: new RegExp(`^${ownTitle}`) }));

    expect(screen.getByText('Hà Tiên')).toBeTruthy();
    expect(screen.queryByText(WEIGHT.label.vi)).toBeNull();
  });

  it('says nothing yet on a phone where no field has a value', async () => {
    atWidth('phone');
    openApp(`/products/${product.id}`, {
      language: 'vi',
      override: withProductFields([WEIGHT], { weight: undefined }),
    });
    await heading();

    const row = screen.getByRole('button', { name: new RegExp(`^${ownTitle}`) });
    expect(document.getElementById(row.getAttribute('aria-describedby')!)?.textContent).toBe(
      words.person.nothingYet,
    );
    expect(screen.queryByText(WEIGHT.label.vi)).toBeNull();
  });

  it('refuses a value that does not fit its kind, under its box, and sends nothing', async () => {
    atWidth('wide');
    const drawn = openApp(`/products/${product.id}`, {
      language: 'vi',
      override: withProductFields([WEIGHT]),
    });
    await heading();
    await edit();
    await user.type(await screen.findByRole('textbox', { name: WEIGHT.label.vi }), 'abc');

    await user.click(save());

    expect(await screen.findByText(words.fields.invalidNumber)).toBeTruthy();
    expect(drawn.api.saveProduct).not.toHaveBeenCalled();
  });

  it('says the details are too long where the whole bag passes its bound, and sends nothing', async () => {
    atWidth('wide');
    const drawn = openApp(`/products/${product.id}`, {
      language: 'vi',
      override: withProductFields([BRAND]),
    });
    await heading();
    await edit();
    await screen.findByRole('textbox', { name: BRAND.label.vi });
    fireEvent.change(screen.getByRole('textbox', { name: words.lists.products.note }), {
      target: { value: 'x'.repeat(9000) },
    });

    await user.click(save());

    expect(await screen.findByText(words.lists.tooLong)).toBeTruthy();
    expect(drawn.api.saveProduct).not.toHaveBeenCalled();
  });

  it('says the same words for a note too long where the company has no field', async () => {
    atWidth('wide');
    const drawn = openApp(`/products/${product.id}`, {
      language: 'vi',
      override: withProductFields([]),
    });
    await heading();
    await edit();
    await user.click(await screen.findByRole('textbox', { name: words.lists.products.note }));
    await user.paste('x'.repeat(9000));

    await user.click(save());

    expect(await screen.findByText(words.lists.tooLong)).toBeTruthy();
    expect(drawn.api.saveProduct).not.toHaveBeenCalled();
  });

  it('reads every field as text for one who may only read, a choice and a date too, with no box', async () => {
    atWidth('wide');
    const TIER = {
      key: 'tier',
      label: { vi: 'Hạng', en: 'Tier' },
      kind: 'choice' as const,
      options: [{ value: 'a', label: { vi: 'Hạng A', en: 'Tier A' } }],
      inList: false,
    };
    const SINCE: CustomField = {
      key: 'since',
      label: { vi: 'Từ ngày', en: 'Since' },
      kind: 'date',
      options: [],
      inList: false,
    };
    openApp(`/products/${product.id}`, {
      language: 'vi',
      override: (spied, original, device) => {
        spied.me.mockResolvedValue({
          user: { name: 'Xem', root: false, permissions: { 'products.canView': true } },
        });
        withProductFields([BRAND, TIER, SINCE], { tier: 'a', since: '2026-10-29' })(
          spied,
          original,
          device,
        );
      },
    });
    await heading();

    await waitFor(() => expect(card().getByText('Hạng A')).toBeTruthy());
    const own = card();
    expect(own.getByText(BRAND.label.vi)).toBeTruthy();
    expect(own.getByText(SINCE.label.vi)).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByRole('button', { name: words.person.edit })).toBeNull();
    expect(screen.queryByRole('button', { name: words.settings.save })).toBeNull();
  });

  it('opens without the fields where their copy cannot be read, and a save keeps the values it did not show', async () => {
    atWidth('wide');
    const drawn = openApp(`/products/${product.id}`, {
      language: 'vi',
      override: (spied, original, device) => {
        withProductFields([], { brand: 'Hà Tiên' })(spied, original, device);
        spied.listFieldsCopy.mockRejectedValue(new ApiError(503));
      },
    });
    await heading();
    expect(screen.queryByRole('heading', { level: 3, name: ownTitle })).toBeNull();
    await edit();
    await user.type(screen.getByRole('textbox', { name: words.lists.products.note }), '!');

    await user.click(save());

    await screen.findByText(words.lists.products.saved);
    expect(drawn.api.saveProduct).toHaveBeenCalledWith(
      product.id,
      expect.objectContaining({
        extra: expect.objectContaining({ brand: 'Hà Tiên' }) as object,
      }),
    );
  });

  it('never meets the built-in value with a field keyed price, unit, name or code: its box and its stored value are its own', async () => {
    atWidth('wide');
    const keyed = ['price', 'unit', 'name', 'code'].map((key) => ({
      key,
      label: { vi: `Riêng ${key}`, en: `Own ${key}` },
      kind: 'text' as const,
      options: [],
      inList: false,
    }));
    const drawn = openApp(`/products/${product.id}`, {
      language: 'vi',
      override: withProductFields(keyed, { price: 'giá riêng', unit: 'đv riêng' }),
    });
    await heading();
    await edit();
    const own = section(ownTitle);
    expect((await own.findByRole<HTMLInputElement>('textbox', { name: 'Riêng price' })).value).toBe(
      'giá riêng',
    );
    expect(own.getByRole<HTMLInputElement>('textbox', { name: 'Riêng unit' }).value).toBe(
      'đv riêng',
    );
    await user.type(own.getByRole('textbox', { name: 'Riêng name' }), 'tên riêng');
    await user.type(own.getByRole('textbox', { name: 'Riêng code' }), 'mã riêng');

    await user.click(save());

    await screen.findByText(words.lists.products.saved);
    expect(drawn.api.saveProduct).toHaveBeenCalledWith(
      product.id,
      expect.objectContaining({
        name: product.name,
        unit: product.unit,
        price: product.price,
        extra: expect.objectContaining({
          price: 'giá riêng',
          unit: 'đv riêng',
          name: 'tên riêng',
          code: 'mã riêng',
        }) as object,
      }),
    );
  });
});

describe('a product’s own fields, in its add window', () => {
  it('waits for the fields, draws them after the note and adds them with the product', async () => {
    atWidth('wide');
    const drawn = openApp('/products/new', {
      language: 'vi',
      override: withProductFields([BRAND, WEIGHT]),
    });
    await screen.findByRole('dialog', { name: new RegExp(words.lists.products.newTitle) });
    await user.type(
      screen.getByRole('textbox', { name: starting(words.lists.columns.name) }),
      'Sơn lót',
    );
    await user.type(
      screen.getByRole('textbox', { name: starting(words.lists.columns.price) }),
      '1000',
    );
    await user.click(screen.getByRole('button', { name: words.lists.more }));
    await user.type(await screen.findByRole('textbox', { name: BRAND.label.vi }), 'Dulux');
    await user.click(screen.getByRole('button', { name: words.lists.products.create }));

    expect(await screen.findByRole('heading', { level: 2, name: 'Sơn lót' })).toBeTruthy();
    expect(drawn.api.addProduct).toHaveBeenCalledWith(
      expect.objectContaining({ extra: { brand: 'Dulux' } }),
    );
  });

  it('sends nothing for a value that does not fit, and says it under its box', async () => {
    atWidth('wide');
    const drawn = openApp('/products/new', {
      language: 'vi',
      override: withProductFields([WEIGHT]),
    });
    await screen.findByRole('dialog', { name: new RegExp(words.lists.products.newTitle) });
    await user.type(
      screen.getByRole('textbox', { name: starting(words.lists.columns.name) }),
      'Sơn lót',
    );
    await user.type(
      screen.getByRole('textbox', { name: starting(words.lists.columns.price) }),
      '1000',
    );
    await user.click(screen.getByRole('button', { name: words.lists.more }));
    await user.type(await screen.findByRole('textbox', { name: WEIGHT.label.vi }), 'abc');

    await user.click(screen.getByRole('button', { name: words.lists.products.create }));

    expect(await screen.findByText(words.fields.invalidNumber)).toBeTruthy();
    expect(drawn.api.addProduct).not.toHaveBeenCalled();
  });
});

describe('a product’s own fields, in the window of an order that adds one', () => {
  const customerBox = () =>
    screen.findByRole<HTMLInputElement>('combobox', { name: new RegExp(words.orders.customer) });
  const productBox = () =>
    screen.findByRole<HTMLInputElement>('combobox', { name: new RegExp(words.orders.product) });

  async function opened(fields: object[]) {
    atWidth('wide');
    const drawn = openApp('/orders/new', {
      as: 'EMP-0001',
      language: 'vi',
      override: withProductFields(fields),
    });
    await customerBox();
    const box = await productBox();
    await user.type(box, 'Cát vàng');
    await user.click(
      await within(await screen.findByRole('listbox')).findByRole('option', {
        name: words.lists.addTyped.replace('{{name}}', 'Cát vàng'),
      }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(
      dialog.getByRole('textbox', { name: starting(words.lists.columns.price) }),
      '1000',
    );
    await user.click(dialog.getByRole('button', { name: words.lists.more }));
    return { drawn, dialog };
  }

  it('shows them under “Thông tin thêm” after the code and adds them with the product', async () => {
    const { drawn, dialog } = await opened([BRAND]);
    await user.type(await dialog.findByRole('textbox', { name: BRAND.label.vi }), 'Dulux');

    await user.click(dialog.getByRole('button', { name: words.lists.products.create }));

    await screen.findByText(/Cát vàng/);
    expect(drawn.api.addProduct).toHaveBeenCalledWith(
      expect.objectContaining({ extra: { brand: 'Dulux' } }),
    );
  });

  it('refuses a value that does not fit and says the details are too long, sending nothing', async () => {
    const { drawn, dialog } = await opened([WEIGHT, BRAND]);
    await user.type(await dialog.findByRole('textbox', { name: WEIGHT.label.vi }), 'abc');
    await user.click(dialog.getByRole('button', { name: words.lists.products.create }));
    expect(await dialog.findByText(words.fields.invalidNumber)).toBeTruthy();

    await user.clear(dialog.getByRole('textbox', { name: WEIGHT.label.vi }));
    fireEvent.change(dialog.getByRole('textbox', { name: words.lists.products.note }), {
      target: { value: 'x'.repeat(9000) },
    });
    await user.click(dialog.getByRole('button', { name: words.lists.products.create }));

    expect(await dialog.findByText(words.lists.tooLong)).toBeTruthy();
    expect(drawn.api.addProduct).not.toHaveBeenCalled();
  });
});

describe('a product’s own fields, in the list and its quick view', () => {
  const heads = () =>
    screen
      .getAllByRole('columnheader')
      .map((cell) => cell.textContent)
      .slice(0, -1);
  // the name's column holds the code under the name; the acts column ends the row
  const fixed = [
    words.lists.columns.name,
    words.lists.columns.unit,
    words.lists.columns.price,
    words.lists.columns.stocked,
  ];

  it('shows a field marked for the list as a column after the fixed ones and a dash where a product has no value; one not marked has none', async () => {
    atWidth('wide');
    openApp('/products', {
      language: 'vi',
      override: withProductFields([BRAND, WEIGHT], { brand: 'Hà Tiên', weight: 50 }),
    });

    await screen.findByText(product.name);

    await waitFor(() => expect(heads()).toEqual([...fixed, BRAND.label.vi]));
    const row = within(screen.getByRole('link', { name: product.name }).closest('tr')!);
    expect(row.getByText('Hà Tiên')).toBeTruthy();
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });

  it('draws a choice as a badge', async () => {
    atWidth('wide');
    const TIER = {
      key: 'tier',
      label: { vi: 'Hạng', en: 'Tier' },
      kind: 'choice' as const,
      options: [{ value: 'a', label: { vi: 'Hạng A', en: 'Tier A' } }],
      inList: true,
    };
    openApp('/products', { language: 'vi', override: withProductFields([TIER], { tier: 'a' }) });

    expect(await screen.findByText('Hạng A')).toBeTruthy();
  });

  it('adds nothing where the company has no field, and nothing on a phone, whose rows stay as they are', async () => {
    atWidth('wide');
    const wide = openApp('/products', { language: 'vi', override: withProductFields([]) });
    await screen.findByText(product.name);
    await waitFor(() => expect(heads()).toEqual(fixed));
    wide.unmount();

    atWidth('phone');
    openApp('/products', {
      language: 'vi',
      override: withProductFields([BRAND], { brand: 'Hà Tiên' }),
    });
    await screen.findByText(product.name);
    expect(screen.queryByText('Hà Tiên')).toBeNull();
  });

  it('never puts a field keyed price, unit, name or code where the product’s own value stands: its value is a column of its own', async () => {
    atWidth('wide');
    const keyed = ['price', 'unit', 'name', 'code'].map((key) => ({
      key,
      label: { vi: `Riêng ${key}`, en: `Own ${key}` },
      kind: 'text' as const,
      options: [],
      inList: true,
    }));
    openApp('/products', {
      language: 'vi',
      override: withProductFields(keyed, {
        price: 'giá riêng',
        unit: 'đv riêng',
        name: 'tên riêng',
        code: 'mã riêng',
      }),
    });

    expect(await screen.findByText('giá riêng')).toBeTruthy();
    expect(screen.getByRole('link', { name: product.name })).toBeTruthy();
    const row = within(screen.getByRole('link', { name: product.name }).closest('tr')!);
    expect(row.getByText(product.code)).toBeTruthy();
    expect(row.getByText(product.unit)).toBeTruthy();
    expect(row.getByText('đv riêng')).toBeTruthy();
    expect(row.getByText('tên riêng')).toBeTruthy();
    expect(row.getByText('mã riêng')).toBeTruthy();
    expect(heads().slice(-4)).toEqual(keyed.map((field) => field.label.vi));
  });

  it('finds a product by the value of a field marked for the list, and by none of an unmarked one', async () => {
    atWidth('wide');
    openApp('/products', {
      language: 'vi',
      override: withProductFields([BRAND, WEIGHT], { brand: 'Hà Tiên', weight: 777 }),
    });
    await screen.findByText(BRAND.label.vi);

    const search = screen.getByRole('textbox', { name: words.staff.search });
    await user.type(search, 'Hà Tiên{Enter}');
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(2));
    expect(screen.getByRole('link', { name: product.name })).toBeTruthy();
    await user.clear(search);
    await user.type(search, '777{Enter}');
    expect(await screen.findByText(words.staff.noMatchSearch.replace('{{q}}', '777'))).toBeTruthy();
  });

  it('has every field in the quick view, the unmarked too, one line each', async () => {
    atWidth('wide');
    openApp('/products', {
      language: 'vi',
      override: withProductFields([BRAND, WEIGHT], { brand: 'Hà Tiên', weight: 50 }),
    });
    await user.click(await screen.findByRole('link', { name: product.name }));

    const sheet = within(await screen.findByRole('dialog', { name: product.name }));
    const own = await sheet.findByRole('heading', { level: 3, name: words.person.ownFields });
    const lines = within(own.closest('section')!);
    expect(lines.getByText(BRAND.label.vi)).toBeTruthy();
    expect(lines.getByText('Hà Tiên')).toBeTruthy();
    expect(lines.getByText(WEIGHT.label.vi)).toBeTruthy();
    expect(lines.getByText('50')).toBeTruthy();
  });
});
