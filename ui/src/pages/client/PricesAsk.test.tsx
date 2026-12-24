import { ALL_SHOWN } from '@credo/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { answerPrices } from '../../../tests/pricesAsk';
import { openApp } from '../../../tests/open';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';
import { writeWorkbook } from '../../importFile';
import { headingOf, LISTS } from '../../listSheet';

const words = DICTIONARIES.vi;
const ask = words.settings.prices;
const user = userEvent.setup({ delay: null });
const question = () => screen.findByRole('dialog', { name: ask.askTitle });
const gone = () => expect(screen.queryByRole('dialog', { name: ask.askTitle })).toBeNull();
const fresh = { language: 'vi', firstSetup: 'off' } as const;
const orderForm = () => screen.findByRole('button', { name: words.orders.saveDraft });

beforeEach(() => {
  hideByWidthNow();
  atWidth('wide');
});

describe('the question about prices, asked at the first order', () => {
  it('stands over the new order of a company that has not chosen: two choices and a foot, "Tiếp tục" waiting for one', async () => {
    openApp('/orders/new', fresh);

    const dialog = within(await question());
    expect(dialog.getAllByRole('radio').map((radio) => radio.textContent)).toEqual([
      ask.askYes,
      ask.askNo,
    ]);
    expect(dialog.getByRole('button', { name: ask.askContinue }).hasAttribute('disabled')).toBe(
      true,
    );
    expect(screen.queryByRole('button', { name: words.orders.saveDraft })).toBeNull();
    await user.click(dialog.getByRole('radio', { name: ask.askYes }));
    expect(dialog.getByRole('button', { name: ask.askContinue }).hasAttribute('disabled')).toBe(
      false,
    );
  });

  it('is a bottom sheet on a phone, and a centred window from 768', async () => {
    atWidth('phone');
    const view = openApp('/orders/new', fresh);
    expect((await question()).closest('.mantine-Drawer-content')).not.toBeNull();
    view.unmount();

    atWidth('wide');
    openApp('/orders/new', fresh);
    expect((await question()).closest('.mantine-Drawer-content')).toBeNull();
  });

  it('is not asked where credo does not open Selling prices to the company: the order’s form comes, prices stay required', async () => {
    openApp('/orders/new', {
      ...fresh,
      override: (api, original) =>
        api.getConfig.mockImplementation(async () => ({
          ...(await original.getConfig()),
          shown: { ...ALL_SHOWN, prices: false },
        })),
    });

    expect(await orderForm()).toBeTruthy();
    gone();
  });

  it('a submit of the window with nothing chosen saves nothing', async () => {
    const { api } = openApp('/orders/new', fresh);
    const dialog = await question();

    fireEvent.submit(dialog.querySelector('form')!);

    expect(api.saveConfig).not.toHaveBeenCalled();
    expect(await question()).toBeTruthy();
  });

  it('"Không" is saved by the config’s own save as prices off, taken in at once, and the order’s form follows; it is not asked again', async () => {
    const { api } = openApp('/orders/new', fresh);
    await question();

    await answerPrices(user, false);

    expect(await orderForm()).toBeTruthy();
    expect(api.saveConfig).toHaveBeenCalledOnce();
    expect(vi.mocked(api.saveConfig).mock.calls[0][0].prices).toBe(false);
    expect(screen.queryByRole('dialog', { name: ask.askTitle })).toBeNull();
  });

  it('"Có" is saved as prices on', async () => {
    const { api } = openApp('/orders/new', fresh);

    await answerPrices(user, true);

    expect(await orderForm()).toBeTruthy();
    expect(vi.mocked(api.saveConfig).mock.calls[0][0].prices).toBe(true);
  });

  it('"Hủy" goes back to the orders, saves nothing, and the next new order asks again', async () => {
    const { api } = openApp('/orders/new', fresh);

    await user.click(within(await question()).getByRole('button', { name: words.parts.cancel }));

    expect(await screen.findAllByRole('heading', { name: words.nav.orders })).not.toHaveLength(0);
    expect(api.saveConfig).not.toHaveBeenCalled();
    gone();
    await user.click(await screen.findByRole('link', { name: words.orders.new }));
    expect(await question()).toBeTruthy();
  });

  it('a save that fails says so in the window and keeps the choice; pressed again it is saved', async () => {
    const { api } = openApp('/orders/new', {
      ...fresh,
      override: (spied) => spied.saveConfig.mockRejectedValueOnce(new Error('down')),
    });
    const dialog = within(await question());
    await user.click(dialog.getByRole('radio', { name: ask.askNo }));
    await user.click(dialog.getByRole('button', { name: ask.askContinue }));

    expect(await dialog.findByText(ask.askFailed)).toBeTruthy();
    expect(dialog.getByRole('radio', { name: ask.askNo }).getAttribute('aria-checked')).toBe(
      'true',
    );
    await user.click(dialog.getByRole('button', { name: ask.askContinue }));
    expect(await orderForm()).toBeTruthy();
    expect(api.saveConfig).toHaveBeenCalledTimes(2);
  });

  it('a save the settings’ version has moved past is not kept: the window says so', async () => {
    openApp('/orders/new', { ...fresh, cue: 'saveConfig:409' });
    const dialog = within(await question());
    await user.click(dialog.getByRole('radio', { name: ask.askYes }));
    await user.click(dialog.getByRole('button', { name: ask.askContinue }));

    expect(await dialog.findByText(ask.askFailed)).toBeTruthy();
  });

  it('a save refused as forbidden reads who she is again, and a sign-out ends the session', async () => {
    const forbidden = openApp('/orders/new', { ...fresh, cue: 'saveConfig:403' });
    const first = within(await question());
    await user.click(first.getByRole('radio', { name: ask.askYes }));
    await user.click(first.getByRole('button', { name: ask.askContinue }));
    expect(await first.findByText(ask.askFailed)).toBeTruthy();
    await waitFor(() => expect(forbidden.api.me.mock.calls.length).toBeGreaterThan(1));
    forbidden.unmount();

    const out = openApp('/orders/new', { ...fresh, cue: 'saveConfig:401' });
    const second = within(await question());
    await user.click(second.getByRole('radio', { name: ask.askYes }));
    await user.click(second.getByRole('button', { name: ask.askContinue }));
    await waitFor(() => gone());
    expect(screen.queryByRole('button', { name: words.orders.saveDraft })).toBeNull();
    out.unmount();
  });

  it('is not asked of a company that chose, either way, nor of the demo company', async () => {
    const off = openApp('/orders/new', { language: 'vi', prices: 'off' });
    expect(await orderForm()).toBeTruthy();
    gone();
    off.unmount();

    openApp('/orders/new', { language: 'vi' });
    expect(await orderForm()).toBeTruthy();
    gone();
  });

  it('is not asked of a person who may not change the settings', async () => {
    openApp('/orders/new', {
      ...fresh,
      override: (spied) => {
        spied.me.mockResolvedValue({
          user: {
            name: 'Hạnh',
            root: false,
            permissions: {
              'orders.canView': true,
              'orders.canCreate': true,
              'orders.canEdit': true,
              'customers.canView': true,
              'products.canView': true,
            },
          },
        });
      },
    });

    expect(await screen.findByRole('button', { name: words.orders.saveDraft })).toBeTruthy();
    gone();
  });
});

describe('the same question before the products’ add and import', () => {
  it('stands before the new product window, which opens once it is answered', async () => {
    openApp('/products/new', fresh);
    expect(screen.queryByRole('dialog', { name: words.lists.products.newTitle })).toBeNull();

    await answerPrices(user);

    expect(await screen.findByRole('dialog', { name: words.lists.products.newTitle })).toBeTruthy();
  });

  it('"Hủy" leaves it for the products’ list', async () => {
    openApp('/products/new', fresh);

    await user.click(within(await question()).getByRole('button', { name: words.parts.cancel }));

    expect(await screen.findAllByRole('heading', { name: words.nav.products })).not.toHaveLength(0);
    gone();
  });

  it('stands before the products’ import and leaves for the list on "Hủy"; the customers’ import is not asked', async () => {
    const products = openApp('/products/import', fresh);
    await user.click(within(await question()).getByRole('button', { name: words.parts.cancel }));
    expect(await screen.findAllByRole('heading', { name: words.nav.products })).not.toHaveLength(0);
    products.unmount();

    openApp('/customers/import', fresh);
    expect(await screen.findAllByText(words.lists.customers.importTitle)).not.toHaveLength(0);
    gone();
  });

  it('with "Không" the products’ file needs no price: a row with none is added with none, a typed price is kept, a price that is not a number is still refused, and the template does not call the column required', async () => {
    const drawn = openApp('/products/import', fresh);
    await answerPrices(user, false);
    const columns = LISTS.products.columns;
    const rows = [
      ['SP-1', 'Không giá', 'bao', '', 'Có', ''],
      ['SP-2', 'Có giá', 'bao', '5.000', 'Có', ''],
      ['SP-3', 'Giá sai', 'bao', 'thương lượng', 'Có', ''],
    ];
    const blob = await writeWorkbook([
      { name: 'List', rows: [columns.map((key) => headingOf(key, 'vi')), ...rows] },
    ]);
    await userEvent.upload(
      await waitFor(() => {
        const input = document.querySelector<HTMLInputElement>('input[type="file"]');
        if (!input) throw new Error('no file field');
        return input;
      }),
      new File([blob], 'products.xlsx'),
    );
    await userEvent.click(screen.getByRole('button', { name: words.import.read }));
    expect(
      await screen.findByRole('heading', { level: 2, name: words.import.previewTitle }),
    ).toBeTruthy();
    expect(screen.getByRole('table').textContent).toContain(
      words.lists.refusedPrice.replace('{{typed}}', 'thương lượng'),
    );
    await userEvent.click(
      screen.getByRole('button', { name: words.lists.products.add.replace('{{count}}', '2') }),
    );

    await waitFor(() => expect(drawn.api.importProducts).toHaveBeenCalledOnce());
    const sent = vi.mocked(drawn.api.importProducts).mock.calls[0][0];
    expect(sent.map((row) => row.price)).toEqual([undefined, 5000]);
    expect(sent[0]).not.toHaveProperty('price');
  });
});
