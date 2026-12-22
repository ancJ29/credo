import { DEMO_PRODUCTS } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
/** A product that keeps stock, and the card that says so. */
const product = DEMO_PRODUCTS.find(({ stocked }) => stocked)!;
const stockWord = words.lists.products.stock;
const hand = words.lists.stock.hand;
const headings = async () => {
  await screen.findAllByRole('columnheader');
  return screen.getAllByRole('columnheader').map((one) => one.textContent ?? '');
};

beforeEach(hideByWidthNow);

describe('A company that keeps no inventory sees no stock on its products', () => {
  it('stock-switch#4: a product’s page draws the stock card, and none once the switch is off', async () => {
    atWidth('wide');
    const kept = openApp(`/products/${product.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: product.name });
    expect((await screen.findAllByText(stockWord)).length).toBeGreaterThan(0);
    kept.unmount();

    openApp(`/products/${product.id}`, { language: 'vi', stock: 'off' });
    await screen.findByRole('heading', { level: 2, name: product.name });
    expect(screen.queryAllByText(stockWord)).toEqual([]);
    expect(screen.queryByRole('button', { name: words.lists.stock.count })).toBeNull();
  });

  it('stock-switch#4: the products’ list offers the tick and the two figures, and none of them once the switch is off, the stock’s copy never asked', async () => {
    atWidth('wide');
    const kept = openApp('/products', { language: 'vi' });
    expect((await headings()).some((head) => head.startsWith(words.lists.columns.stocked))).toBe(
      true,
    );
    await user.click(screen.getByRole('button', { name: words.column.pickName }));
    expect(await screen.findByRole('checkbox', { name: hand })).toBeTruthy();
    kept.unmount();

    const off = openApp('/products', { language: 'vi', stock: 'off' });
    expect((await headings()).some((head) => head.startsWith(words.lists.columns.stocked))).toBe(
      false,
    );
    await user.click(screen.getByRole('button', { name: words.column.pickName }));
    await screen.findByRole('checkbox', { name: words.lists.columns.unit });
    expect(screen.queryByRole('checkbox', { name: hand })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: words.lists.columns.stocked })).toBeNull();
    expect(off.api.stockCopy).not.toHaveBeenCalled();
  });

  it('stock-switch#4: the quick view names the stock, and does not once the switch is off', async () => {
    atWidth('wide');
    const kept = openApp('/products', { language: 'vi' });
    await user.click(await screen.findByRole('link', { name: product.name }));
    const sheet = within(await screen.findByRole('dialog', { name: product.name }));
    expect(await sheet.findByRole('heading', { level: 3, name: stockWord })).toBeTruthy();
    kept.unmount();

    openApp('/products', { language: 'vi', stock: 'off' });
    await user.click(await screen.findByRole('link', { name: product.name }));
    const unseen = within(await screen.findByRole('dialog', { name: product.name }));
    await unseen.findByRole('heading', { level: 3, name: words.person.ownFields });
    expect(unseen.queryByRole('heading', { level: 3, name: stockWord })).toBeNull();
  });

  it('stock-switch#4: the add window offers the tick under “Thêm thông tin”, and none once the switch is off, the product added keeping the tick on unseen', async () => {
    atWidth('wide');
    const kept = openApp('/products/new', { language: 'vi' });
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: words.lists.more }));
    expect(await dialog.findByRole('switch', { name: words.lists.columns.stocked })).toBeTruthy();
    kept.unmount();

    const off = openApp('/products/new', { language: 'vi', stock: 'off' });
    const hidden = within(await screen.findByRole('dialog'));
    await user.click(hidden.getByRole('button', { name: words.lists.more }));
    await hidden.findByRole('textbox', { name: words.lists.columns.code });
    expect(hidden.queryByRole('switch', { name: words.lists.columns.stocked })).toBeNull();
    await user.type(hidden.getByRole('textbox', { name: /^Tên/ }), 'Xi măng mới');
    await user.type(hidden.getByRole('textbox', { name: /^Đơn giá/ }), '1000');
    await user.click(hidden.getByRole('button', { name: words.lists.products.create }));
    await waitFor(() => expect(off.api.addProduct).toHaveBeenCalledOnce());
    expect(off.api.addProduct.mock.calls[0][0]).toMatchObject({ stocked: true });
  });
});

describe('The root turns inventory off and on again in Cài đặt › Tồn kho', () => {
  it.each([
    ['1280', 'wide'],
    ['390', 'phone'],
  ] as const)(
    'stock-switch#5: at %s a count stands, off shows no stock on the product and the list, and on again the figure counted is there',
    async (_name, width) => {
      atWidth(width);
      openApp(`/products/${product.id}`, {
        language: 'vi',
        beside: (
          <>
            <Link to="/settings/stock">settings</Link>
            <Link to={`/products/${product.id}`}>product</Link>
            <Link to="/products">list</Link>
          </>
        ),
      });
      await screen.findByRole('heading', { level: 2, name: product.name });
      if (width === 'phone') {
        await user.click(screen.getByRole('button', { name: new RegExp(`^${stockWord}`) }));
      }
      await user.click(await screen.findByRole('button', { name: words.lists.stock.count }));
      await user.type(
        screen.getByRole('textbox', {
          name: words.lists.stock.counted.replace('{{unit}}', product.unit),
        }),
        '12',
      );
      await user.click(screen.getByRole('button', { name: words.lists.stock.save }));
      await waitFor(() =>
        expect(screen.getAllByTestId('stock-figure')[0].textContent).toBe(`12 ${product.unit}`),
      );

      // off, saved by the settings' one switch
      await user.click(screen.getByRole('link', { name: 'settings' }));
      await user.click(await screen.findByRole('switch', { name: words.settings.stock.switch }));
      await user.click(screen.getByRole('button', { name: words.settings.save }));
      await screen.findByRole('status');

      await user.click(screen.getByRole('link', { name: 'product' }));
      await screen.findByRole('heading', { level: 2, name: product.name });
      expect(screen.queryAllByText(stockWord)).toEqual([]);
      if (width === 'wide') {
        await user.click(screen.getByRole('link', { name: 'list' }));
        expect(
          (await headings()).some((head) => head.startsWith(words.lists.columns.stocked)),
        ).toBe(false);
      }

      // on again: the figure as it was left
      await user.click(screen.getByRole('link', { name: 'settings' }));
      await user.click(await screen.findByRole('switch', { name: words.settings.stock.switch }));
      await user.click(screen.getByRole('button', { name: words.settings.save }));
      await screen.findByRole('status');
      await user.click(screen.getByRole('link', { name: 'product' }));
      await screen.findByRole('heading', { level: 2, name: product.name });
      if (width === 'phone') {
        await user.click(screen.getByRole('button', { name: new RegExp(`^${stockWord}`) }));
      }
      await waitFor(() =>
        expect(screen.getAllByTestId('stock-figure')[0].textContent).toBe(`12 ${product.unit}`),
      );
    },
    30_000,
  );
});
