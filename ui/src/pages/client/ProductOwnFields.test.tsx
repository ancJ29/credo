import { DEMO_PRODUCTS } from '@credo/shared/demo';
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { type Api, ApiError } from '../../api';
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
  (spied: Spied, original: Api) => {
    void original
      .getProductSetup()
      .then(({ version }) => original.saveProductSetup({ customFields: fields as never }, version));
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
const save = () => screen.getByRole('button', { name: words.lists.products.save });

describe('a product’s own fields, on its page', () => {
  it('draws no section where the company has set no field', async () => {
    atWidth('wide');
    openApp(`/products/${product.id}`, { language: 'vi', override: withProductFields([]) });

    await heading();

    expect(screen.queryByRole('heading', { level: 3, name: ownTitle })).toBeNull();
  });

  it('draws each as a box after the note at the side, the page as it stands: boxes at once, a value as saved', async () => {
    atWidth('wide');
    openApp(`/products/${product.id}`, {
      language: 'vi',
      override: withProductFields([BRAND, WEIGHT], { brand: 'Hà Tiên' }),
    });

    await heading();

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
      override: withProductFields([BRAND, WEIGHT], { brand: 'Hà Tiên', hidden: 'kept' }),
    });
    await heading();
    const weight = await screen.findByRole<HTMLInputElement>('textbox', { name: WEIGHT.label.vi });
    await user.type(weight, '50');
    await user.click(screen.getByRole('button', { name: words.parts.cancel }));
    expect(weight.value).toBe('');

    await user.type(weight, '50');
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
      override: withProductFields([BRAND, WEIGHT], { brand: 'Hà Tiên' }),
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
      override: withProductFields([WEIGHT]),
    });
    await heading();

    await user.click(await screen.findByRole('button', { name: new RegExp(`^${ownTitle}`) }));

    expect(screen.queryByText(WEIGHT.label.vi)).toBeNull();
    expect(screen.getAllByText(words.person.nothingYet).length).toBeGreaterThan(0);
  });

  it('refuses a value that does not fit its kind, under its box, and sends nothing', async () => {
    atWidth('wide');
    const drawn = openApp(`/products/${product.id}`, {
      language: 'vi',
      override: withProductFields([WEIGHT]),
    });
    await heading();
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
    await screen.findByRole('textbox', { name: BRAND.label.vi });
    fireEvent.change(screen.getByRole('textbox', { name: words.lists.products.note }), {
      target: { value: 'x'.repeat(9000) },
    });

    await user.click(save());

    expect(await screen.findByText(words.lists.tooLong)).toBeTruthy();
    expect(screen.queryByText(words.lists.products.noteTooLong)).toBeNull();
    expect(drawn.api.saveProduct).not.toHaveBeenCalled();
  });

  it('opens without the fields where their copy cannot be read, and a save keeps the values it did not show', async () => {
    atWidth('wide');
    const drawn = openApp(`/products/${product.id}`, {
      language: 'vi',
      override: (spied, original) => {
        withProductFields([], { brand: 'Hà Tiên' })(spied, original);
        spied.listFieldsCopy.mockRejectedValue(new ApiError(503));
      },
    });
    await heading();
    expect(screen.queryByRole('heading', { level: 3, name: ownTitle })).toBeNull();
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

describe('a product’s own fields, on its add page', () => {
  it('waits for the fields, draws them after the note and adds them with the product', async () => {
    atWidth('wide');
    const drawn = openApp('/products/new', {
      language: 'vi',
      override: withProductFields([BRAND, WEIGHT]),
    });
    await screen.findByRole('heading', { level: 2, name: words.lists.products.newTitle });
    const brand = await screen.findByRole('textbox', { name: BRAND.label.vi });
    await user.type(screen.getByRole('textbox', { name: words.lists.columns.name }), 'Sơn lót');
    await user.type(screen.getByRole('textbox', { name: words.lists.columns.unit }), 'thùng');
    await user.type(
      screen.getByRole('textbox', { name: starting(words.lists.columns.price) }),
      '1000',
    );
    await user.type(brand, 'Dulux');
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
    await user.type(await screen.findByRole('textbox', { name: WEIGHT.label.vi }), 'abc');
    await user.type(screen.getByRole('textbox', { name: words.lists.columns.name }), 'Sơn lót');
    await user.type(screen.getByRole('textbox', { name: words.lists.columns.unit }), 'thùng');
    await user.type(
      screen.getByRole('textbox', { name: starting(words.lists.columns.price) }),
      '1000',
    );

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
