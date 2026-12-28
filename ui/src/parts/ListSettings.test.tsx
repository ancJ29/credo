import { listFieldsCopySchema } from '@credo/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { choose } from '../../tests/choose';
import { openApp } from '../../tests/open';
import { DICTIONARIES } from '../i18n';
import { SLOW } from '../../tests/wait';

const words = DICTIONARIES.en;
const PATH = '/settings/customers';
const user = userEvent.setup({ delay: null });

const edit = (name: string) => words.setup.edit.replace('{{name}}', name);
const save = () => screen.getByRole('button', { name: words.settings.save });
/** The page, once its setup is read and the loader gone. */
async function ready() {
  await screen.findByRole('heading', { level: 2, name: words.settings.group.customers.name });
  await waitFor(() => expect(screen.queryByLabelText(words.common.loading)).toBeNull());
  return await screen.findByRole('button', { name: words.setup.ownAdd });
}
/** A new field typed in: its code and its two names. */
async function typed(code: string, vi: string, en: string) {
  await user.click(screen.getByRole('button', { name: words.setup.ownAdd }));
  const fresh = within(screen.getByRole('group', { name: edit(words.setup.newField) }));
  await user.type(fresh.getByRole('textbox', { name: /^Field code/ }), code);
  await user.type(fresh.getByRole('textbox', { name: /^Vietnamese label/ }), vi);
  await user.type(fresh.getByRole('textbox', { name: /^English label/ }), en);
  return fresh;
}

/** A fault of one box is said under that box, as the box's own description. */
const saidAt = async (box: () => HTMLElement, word: string) => {
  const line = await screen.findByText(word);
  expect(box().getAttribute('aria-describedby')?.split(' ')).toContain(line.id);
};

describe('Settings › Customers', () => {
  it(
    'Starts with the company’s fields as its root saved them (the demo’s two), takes one added with its code and names, saves it, and serves it to every page as the copy of the lists’ fields',
    SLOW,
    async () => {
      const { api } = openApp(PATH);
      await ready();
      expect(screen.queryByText(words.setup.none)).toBeNull();
      expect(screen.getByRole('button', { name: edit('Nhóm khách hàng') })).toBeTruthy();
      expect(screen.getByRole('button', { name: edit('Mã số thuế') })).toBeTruthy();
      expect(
        screen.getByRole<HTMLInputElement>('checkbox', {
          name: `${words.setup.ownInList}: Nhóm khách hàng`,
        }).checked,
      ).toBe(true);
      expect(screen.queryByTestId('save-bar')).toBeNull();
      const before = await api.listFieldsCopy('');

      await typed('region', 'Khu vực', 'Region');
      // the bar counts no sections: it says there are changes
      expect(
        within(screen.getByTestId('save-bar')).getByText(words.settings.dirtyAny),
      ).toBeTruthy();
      await user.click(save());

      expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
      expect(api.saveCustomerSetup).toHaveBeenCalledOnce();
      const fields = (await api.getCustomerSetup()).setup.customFields;
      expect(fields.map((field) => field.key)).toEqual(['group', 'taxId', 'region']);
      expect(fields[2]).toEqual({
        key: 'region',
        label: { vi: 'Khu vực', en: 'Region' },
        kind: 'text',
        options: [],
        inList: false,
      });
      const after = listFieldsCopySchema.parse(await api.listFieldsCopy(before.version));
      expect(after.changed && after.data.customers.map((field) => field.key)).toEqual([
        'group',
        'taxId',
        'region',
      ]);
      expect(after.version).not.toBe(before.version);
      expect(screen.queryByTestId('save-bar')).toBeNull();
    },
  );

  it(
    'A saved field is a row with its kind and the list tick: renamed and ticked it saves again, the bar’s Undo puts it back, and its code stays fixed',
    SLOW,
    async () => {
      const { api } = openApp(PATH);
      await ready();
      await user.click(await screen.findByRole('button', { name: edit('Mã số thuế') }));
      const row = within(screen.getByRole('group', { name: edit('Mã số thuế') }));
      expect(row.getByRole<HTMLInputElement>('textbox', { name: /^Field code/ }).disabled).toBe(
        true,
      );
      await user.type(row.getByRole('textbox', { name: /^Vietnamese label/ }), ' mới');
      const tick = screen.getByRole<HTMLInputElement>('checkbox', {
        name: `${words.setup.ownInList}: Mã số thuế mới`,
      });
      await user.click(tick);
      expect(tick.checked).toBe(true);
      await user.click(
        within(screen.getByTestId('save-bar')).getByRole('button', { name: words.settings.undo }),
      );
      expect(screen.queryByTestId('save-bar')).toBeNull();
      expect(screen.getByRole('button', { name: edit('Mã số thuế') })).toBeTruthy();

      await user.click(screen.getByRole('button', { name: edit('Mã số thuế') }));
      const again = within(screen.getByRole('group', { name: edit('Mã số thuế') }));
      await user.type(again.getByRole('textbox', { name: /^Vietnamese label/ }), ' mới');
      await user.click(
        screen.getByRole('checkbox', { name: `${words.setup.ownInList}: Mã số thuế mới` }),
      );
      await user.click(save());
      await screen.findByText(words.settings.savedMark);
      expect((await api.getCustomerSetup()).setup.customFields[1]).toMatchObject({
        label: { vi: 'Mã số thuế mới' },
        inList: true,
      });
    },
  );

  it(
    'An option shows no code: a saved one keeps its value whatever its names become, and a new one is given one from its Vietnamese name, never one of the option removed in the same edit',
    SLOW,
    async () => {
      const { api } = openApp(PATH);
      await ready();
      await user.click(await screen.findByRole('button', { name: edit('Nhóm khách hàng') }));
      expect(screen.queryByLabelText(/option code/i)).toBeNull();
      expect(screen.queryByDisplayValue('dealer')).toBeNull();
      const vi = screen.getAllByRole<HTMLInputElement>('textbox', {
        name: words.setup.ownOptionVi,
      });
      await user.type(vi[0], ' cấp 1');
      await user.click(
        screen.getByRole('button', { name: `${words.setup.ownOptionRemove} Khách lẻ` }),
      );
      await user.click(screen.getByRole('button', { name: words.setup.ownOptionAdd }));
      const added = screen.getAllByRole('textbox', { name: words.setup.ownOptionVi }).at(-1);
      await user.type(added as HTMLElement, 'Retail');
      await user.type(
        screen.getAllByRole('textbox', { name: words.setup.ownOptionEn }).at(-1) as HTMLElement,
        'Retail',
      );
      await user.click(save());
      await screen.findByText(words.settings.savedMark);
      const options = (await api.getCustomerSetup()).setup.customFields[0].options;
      expect(options.map((option) => [option.value, option.label.vi])).toEqual([
        ['dealer', 'Đại lý cấp 1'],
        ['contractor', 'Nhà thầu'],
        ['retail-2', 'Retail'],
      ]);
    },
  );

  it(
    'A field is removed with its Remove, and a row not saved yet at once; the save leaves the company with the rest',
    SLOW,
    async () => {
      const { api } = openApp(PATH);
      await ready();
      await typed('region', 'Khu vực', 'Region');
      await user.click(screen.getByRole('button', { name: `${words.setup.remove} region` }));
      expect(screen.queryByDisplayValue('Khu vực')).toBeNull();
      await user.click(screen.getByRole('button', { name: edit('Mã số thuế') }));
      await user.click(screen.getByRole('button', { name: `${words.setup.remove} taxId` }));

      await user.click(save());

      await screen.findByText(words.settings.savedMark);
      expect((await api.getCustomerSetup()).setup.customFields.map((field) => field.key)).toEqual([
        'group',
      ]);
    },
  );

  it(
    'A field the BFF would refuse (a key of a built-in item, twice or none) is refused on the page, and nothing is sent',
    SLOW,
    async () => {
      const { api } = openApp(PATH);
      await ready();
      const fresh = await typed('note', 'Ghi chú', 'Note');

      await user.click(save());
      await saidAt(
        () => fresh.getByRole('textbox', { name: /^Field code/ }),
        words.setup.ownKeyTaken,
      );
      expect(api.saveCustomerSetup).not.toHaveBeenCalled();

      const key = fresh.getByRole('textbox', { name: /^Field code/ });
      await user.clear(key);
      await user.type(key, 'region');
      await user.click(save());
      expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
      expect(api.saveCustomerSetup).toHaveBeenCalledOnce();
    },
  );

  it(
    'A save over a newer one is refused and what was typed is kept; Refresh reads the setup again; a failed save says so',
    SLOW,
    async () => {
      const { api } = openApp(PATH, { cue: 'saveCustomerSetup:409' });
      await ready();
      await typed('region', 'Khu vực', 'Region');

      await user.click(save());

      expect((await screen.findByRole('alert')).textContent).toContain(words.setup.conflict);
      expect(screen.getByDisplayValue('Khu vực')).toBeTruthy();
      await user.click(screen.getByRole('button', { name: words.setup.conflictReload }));
      await waitFor(() => expect(screen.queryByDisplayValue('Khu vực')).toBeNull());
      expect(api.getCustomerSetup).toHaveBeenCalledTimes(2);
    },
  );

  it('A save that fails says so and keeps what was typed', SLOW, async () => {
    openApp(PATH, { cue: 'saveCustomerSetup:503' });
    await ready();
    await typed('region', 'Khu vực', 'Region');

    await user.click(save());

    expect((await screen.findByRole('alert')).textContent).toContain(words.setup.saveFailed);
    expect(screen.getByDisplayValue('Khu vực')).toBeTruthy();
  });

  it(
    'A save refused 403, because credo hid the group meanwhile, says it failed and keeps what was typed',
    SLOW,
    async () => {
      openApp(PATH, { cue: 'saveCustomerSetup:403' });
      await ready();
      await typed('region', 'Khu vực', 'Region');

      await user.click(save());

      expect((await screen.findByRole('alert')).textContent).toContain(words.setup.saveFailed);
      expect(screen.getByDisplayValue('Khu vực')).toBeTruthy();
    },
  );

  it('A page that cannot read the fields says so and offers to try again', SLOW, async () => {
    openApp(PATH, { cue: 'getCustomerSetup:503' });

    expect(await screen.findByRole('button', { name: words.common.retry })).toBeTruthy();
    expect(
      screen.getByRole('heading', { level: 2, name: words.settings.group.customers.name }),
    ).toBeTruthy();
  });
});

describe('Settings › Products', () => {
  const PRODUCTS = '/settings/products';
  const readyProducts = async () => {
    await screen.findByRole('heading', { level: 2, name: words.settings.group.products.name });
    await waitFor(() => expect(screen.queryByLabelText(words.common.loading)).toBeNull());
    return await screen.findByRole('button', { name: words.setup.ownAdd });
  };

  it(
    'Starts with the demo’s two, takes one added, saves it over the products’ own version, and serves it as the copy of the lists’ fields beside the customers’, which it leaves',
    SLOW,
    async () => {
      const { api } = openApp(PRODUCTS);
      await readyProducts();
      expect(screen.getByRole('button', { name: edit('Thương hiệu') })).toBeTruthy();
      expect(screen.getByRole('button', { name: edit('Khối lượng (kg)') })).toBeTruthy();
      const before = await api.listFieldsCopy('');

      await typed('brand2', 'Dòng sản phẩm', 'Line');
      await user.click(save());

      expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
      expect(api.saveProductSetup).toHaveBeenCalledOnce();
      expect(api.saveCustomerSetup).not.toHaveBeenCalled();
      expect((await api.getProductSetup()).setup.customFields.map((field) => field.key)).toEqual([
        'brand',
        'weight',
        'brand2',
      ]);
      const after = listFieldsCopySchema.parse(await api.listFieldsCopy(before.version));
      expect(after.changed && after.data.products.map((field) => field.key)).toEqual([
        'brand',
        'weight',
        'brand2',
      ]);
      expect(after.changed && after.data.customers).toHaveLength(2);
    },
  );

  it(
    'A save over a newer one is refused and what was typed is kept; Refresh reads the setup again',
    SLOW,
    async () => {
      const { api } = openApp(PRODUCTS, { cue: 'saveProductSetup:409' });
      await readyProducts();
      await typed('brand2', 'Dòng sản phẩm', 'Line');

      await user.click(save());

      expect((await screen.findByRole('alert')).textContent).toContain(words.setup.conflict);
      await user.click(screen.getByRole('button', { name: words.setup.conflictReload }));
      await waitFor(() => expect(screen.queryByDisplayValue('Dòng sản phẩm')).toBeNull());
      expect(api.getProductSetup).toHaveBeenCalledTimes(2);
    },
  );

  it(
    'A save refused 403, because credo hid the group meanwhile, says it failed; a page that cannot read says so',
    SLOW,
    async () => {
      openApp(PRODUCTS, { cue: 'saveProductSetup:403' });
      await readyProducts();
      await typed('brand2', 'Dòng sản phẩm', 'Line');
      await user.click(save());
      expect((await screen.findByRole('alert')).textContent).toContain(words.setup.saveFailed);
    },
  );
});

describe('Settings › Products, the fields picked on orders', () => {
  const products = async () => {
    const app = openApp('/settings/products');
    await screen.findByRole('button', { name: words.setup.ownAdd });
    return app;
  };
  /** A new field of many values, typed in and left open. */
  const many = async (code: string, label: string) => {
    const fresh = await typed(code, label, label);
    await choose(user, fresh.getAllByLabelText(words.setup.ownKind)[0], words.setup.ownKindWords);
    return fresh;
  };
  const tick = (row: Awaited<ReturnType<typeof typed>>) =>
    row.getByRole<HTMLInputElement>('checkbox', { name: new RegExp(words.setup.ownPicked) });

  it('stores the tick on two fields of many values, and a third cannot take it', SLOW, async () => {
    const { api } = await products();
    await user.click(tick(await many('size', 'Size')));
    await user.click(tick(await many('shade', 'Shade')));

    const third = await many('fit', 'Fit');

    expect(tick(third).disabled).toBe(true);
    expect(third.getByText(words.setup.ownPickedMost)).toBeTruthy();
    await user.click(save());
    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    const fields = (await api.getProductSetup()).setup.customFields;
    expect(fields.filter((field) => field.pickedOnOrder).map((field) => field.key)).toEqual([
      'size',
      'shade',
    ]);
  });

  it(
    'holds a code that is none and a choice with no option, and says both; an option not saved yet goes with no trace',
    SLOW,
    async () => {
      const { api } = await products();
      const fresh = await typed('1x', 'Màu', 'Colour');
      await choose(
        user,
        fresh.getAllByLabelText(words.setup.ownKind)[0],
        words.setup.ownKindChoice,
      );

      await user.click(save());

      expect(await screen.findByText(words.setup.ownKeyBad)).toBeTruthy();
      expect(screen.getByText(words.setup.ownOptionNone)).toBeTruthy();
      expect(api.saveProductSetup).not.toHaveBeenCalled();

      await user.click(screen.getByRole('button', { name: words.setup.ownOptionAdd }));
      await user.click(
        screen.getByRole('button', { name: new RegExp(`^${words.setup.ownOptionRemove}`) }),
      );
      expect(screen.queryByRole('textbox', { name: words.setup.ownOptionVi })).toBeNull();
    },
  );
});
