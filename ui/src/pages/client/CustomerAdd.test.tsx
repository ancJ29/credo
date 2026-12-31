import { DEMO_CUSTOMERS } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { SLOW } from '../../../tests/wait';
import { atWidth } from '../../../tests/width';
import type { Api } from '../../api';
import { DICTIONARIES } from '../../i18n';
import type { Maps } from '../../page';

// no map is drawn here: the pin's window stays waiting for one, unless a test draws it
const drawMap = vi.hoisted(() => vi.fn<Maps['draw']>());
vi.mock('../../mapDraw', () => ({ draw: drawMap }));

beforeEach(() => {
  drawMap.mockImplementation(() => new Promise(() => {}));
});

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
const held = DEMO_CUSTOMERS.find((one) => typeof one.extra['phone'] === 'string')!;
const PHONE = String(held.extra['phone']);
const DEPOT = 'Nhà xe Kim Long, Bến xe An Sương';
const starting = (word: string) => new RegExp(`^${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);

const usual = (spied: Spied, original: Api) =>
  spied.getConfig.mockImplementation(async () => {
    const read = await original.getConfig();
    return { ...read, config: { ...read.config, usualPlaces: true } };
  });

const windowOf = async () =>
  within(await screen.findByRole('dialog', { name: starting(words.lists.customers.newTitle) }));
const fromList = async (override?: (spied: Spied, original: Api) => void) => {
  atWidth('wide');
  const drawn = openApp('/customers', { as: LAN, language: 'vi', ...(override && { override }) });
  await user.click(await screen.findByRole('link', { name: words.lists.customers.newButton }));
  return { ...drawn, window: await windowOf() };
};
type Win = Awaited<ReturnType<typeof windowOf>>;
const box = (dialog: Win, label: string) => dialog.getByRole('textbox', { name: starting(label) });
const create = (dialog: Win) =>
  user.click(dialog.getByRole('button', { name: words.lists.customers.create }));

describe('a second address in the add window', () => {
  it('is not offered where the company has no usual place', async () => {
    const { window } = await fromList();
    expect(window.queryByRole('button', { name: words.places.add })).toBeNull();
  });

  it('is stored as the customer’s book, ticked as the usual one', async () => {
    const { window, api } = await fromList(usual);
    await user.type(box(window, words.lists.columns.name), 'Cô Ba');
    await user.click(await window.findByRole('button', { name: words.places.add }));
    await user.type(box(window, words.places.address), ` ${DEPOT} `);
    expect(
      window.getByRole<HTMLInputElement>('checkbox', { name: words.places.usual }).checked,
    ).toBe(true);
    await create(window);
    await waitFor(() => expect(api.addCustomer).toHaveBeenCalled());
    const { extra } = api.addCustomer.mock.calls[0][0];
    const [place] = extra['addresses'] as { id: string; address: string }[];
    expect(extra['addresses']).toEqual([{ id: place.id, address: DEPOT }]);
    expect(extra['usualPlace']).toBe(place.id);
  });

  it('is kept but not the usual one once unticked, and is gone once removed', async () => {
    const { window, api } = await fromList(usual);
    await user.type(box(window, words.lists.columns.name), 'Cô Ba');
    await user.click(await window.findByRole('button', { name: words.places.add }));
    await user.type(box(window, words.places.address), DEPOT);
    await user.click(window.getByRole('button', { name: words.places.remove }));
    expect(window.queryByRole('textbox', { name: starting(words.places.address) })).toBeNull();
    await user.click(window.getByRole('button', { name: words.places.add }));
    await user.type(box(window, words.places.address), DEPOT);
    await user.click(window.getByRole('checkbox', { name: words.places.usual }));
    await create(window);
    await waitFor(() => expect(api.addCustomer).toHaveBeenCalled());
    const { extra } = api.addCustomer.mock.calls[0][0];
    expect(extra['addresses']).toMatchObject([{ address: DEPOT }]);
    expect(extra).not.toHaveProperty('usualPlace');
  });

  it('is dropped when empty, and a link alone is said at its box', async () => {
    const { window, api } = await fromList(usual);
    await user.type(box(window, words.lists.columns.name), 'Cô Ba');
    await user.click(await window.findByRole('button', { name: words.places.add }));
    const [, second] = window.getAllByRole('button', { name: words.places.addLink });
    await user.click(second);
    await user.type(box(window, words.places.link), 'https://maps.app.goo.gl/abc');
    await create(window);
    expect(await window.findByText(words.places.needsAddress)).toBeTruthy();
    expect(api.addCustomer).not.toHaveBeenCalled();
    await user.clear(box(window, words.places.link));
    await create(window);
    await waitFor(() => expect(api.addCustomer).toHaveBeenCalled());
    expect(api.addCustomer.mock.calls[0][0].extra).toEqual({});
  });
});

describe('a second address of a company that pins', () => {
  const pins = (spied: Spied, original: Api) =>
    spied.getConfig.mockImplementation(async () => {
      const read = await original.getConfig();
      const shopPlace = { address: 'Kho', lat: 10, lng: 106 };
      return { ...read, config: { ...read.config, usualPlaces: true, shopPlace } };
    });
  const LINK = 'https://maps.google.com/?q=10.5,106.5';

  const typed = async () => {
    const drawn = await fromList(pins);
    const { window } = drawn;
    await user.type(box(window, words.lists.columns.name), 'Cô Ba');
    await user.click(await window.findByRole('button', { name: words.places.add }));
    await user.type(box(window, words.places.address), DEPOT);
    const [, second] = window.getAllByRole('button', { name: words.places.addLink });
    await user.click(second);
    await user.click(box(window, words.places.link));
    await user.paste(LINK);
    await window.findByText(words.pin.pinned);
    return drawn;
  };

  it('is stored with the point of the link pasted for it', async () => {
    const { window, api } = await typed();
    await create(window);
    await waitFor(() => expect(api.addCustomer).toHaveBeenCalled());
    expect(api.addCustomer.mock.calls[0][0].extra['addresses']).toMatchObject([
      { address: DEPOT, mapUrl: LINK, lat: 10.5, lng: 106.5 },
    ]);
  });

  it('writes each address from the map, keeps the point over other words and waits while one is emptied', async () => {
    drawMap.mockImplementation((_box, _at, _zoom, moved) => {
      moved({ lat: 10.5, lng: 106.5 }, 16);
      return Promise.resolve({ stop: () => {}, move: () => {} });
    });
    const { window, api } = await fromList(pins);
    const main = () =>
      window.getByRole<HTMLInputElement>('textbox', { name: words.lists.columns.address });
    const second = () =>
      window.getByRole<HTMLInputElement>('textbox', { name: words.places.address });
    const pinLast = async () => {
      await user.click(window.getAllByRole('button', { name: words.pin.press }).at(-1)!);
      const done = await screen.findByRole<HTMLButtonElement>('button', { name: words.pin.done });
      await waitFor(() => expect(done.disabled).toBe(false));
      await user.click(done);
    };
    await user.type(box(window, words.lists.columns.name), 'Cô Ba');
    await pinLast();
    await waitFor(() => expect(main().value).not.toBe(''));
    await user.click(window.getByRole('button', { name: words.places.add }));
    await pinLast();
    await waitFor(() => expect(second().value).not.toBe(''));

    await user.clear(second());
    await create(window);
    expect(await window.findByText(words.pin.needsAddress)).toBeTruthy();
    await user.type(second(), 'Bến mới');
    await user.clear(main());
    await create(window);
    expect(await window.findByText(words.pin.needsAddress)).toBeTruthy();
    expect(api.addCustomer).not.toHaveBeenCalled();
    await user.type(main(), 'Kho mới');
    await create(window);
    await waitFor(() => expect(api.addCustomer).toHaveBeenCalled());
    const { extra } = api.addCustomer.mock.calls[0][0];
    expect(extra).toMatchObject({ address: 'Kho mới', lat: 10.5, lng: 106.5 });
    expect(extra['addresses']).toMatchObject([{ address: 'Bến mới', lat: 10.5, lng: 106.5 }]);
  });

  it('is stored with no point once the pin is taken off', async () => {
    const { window, api } = await typed();
    await user.click(window.getByRole('button', { name: words.pin.change }));
    await user.click(await screen.findByRole('button', { name: words.pin.remove }));
    await create(window);
    await waitFor(() => expect(api.addCustomer).toHaveBeenCalled());
    const [place] = api.addCustomer.mock.calls[0][0].extra['addresses'] as object[];
    expect(place).not.toHaveProperty('lat');
  });
});

describe('a phone another customer holds', () => {
  const said = (dialog: Win) =>
    dialog.queryByRole('link', { name: held.name }) ?? dialog.queryByText(held.name);

  it('is said once whole, the name a link over the list, and never stops the add', async () => {
    const { window, api } = await fromList();
    await user.type(box(window, words.lists.columns.name), 'Cô Ba');
    await user.type(box(window, words.lists.columns.phone), PHONE.slice(0, -1));
    expect(said(window)).toBeNull();
    await user.type(box(window, words.lists.columns.phone), PHONE.slice(-1));
    const link = await window.findByRole('link', { name: held.name });
    expect(link.getAttribute('href')).toBe(`/customers/${held.id}`);
    expect(window.queryByRole('button', { name: words.contact.chooseSame })).toBeNull();
    await create(window);
    await waitFor(() => expect(api.addCustomer).toHaveBeenCalled());
  });

  it('over an order is chosen with one press, the name words, nothing added', async () => {
    atWidth('wide');
    const { api } = openApp('/orders/new', { as: LAN, language: 'vi' });
    const customerBox = () =>
      screen.findByRole<HTMLInputElement>('combobox', { name: starting(words.orders.customer) });
    await user.click(await customerBox());
    await user.click(
      await within(await screen.findByRole('listbox')).findByRole('option', {
        name: words.lists.customers.newButton,
      }),
    );
    const window = await windowOf();
    await user.type(box(window, words.lists.columns.phone), PHONE);
    await user.click(await window.findByRole('button', { name: words.contact.chooseSame }));
    await waitFor(async () => expect((await customerBox()).value).toBe(held.name));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText(words.orders.savedBefore.replace('{{name}}', held.name))).toBeNull();
    expect(api.addCustomer).not.toHaveBeenCalled();
  });

  it('is not said to whoever may not see customers', async () => {
    atWidth('wide');
    openApp('/orders/new', {
      as: LAN,
      language: 'vi',
      override: (spied) => {
        spied.me.mockResolvedValue({
          user: {
            name: 'Xem',
            root: false,
            permissions: {
              'orders.canView': true,
              'orders.canCreate': true,
              'customers.canCreate': true,
            },
          },
        });
      },
    });
    const customerBox = await screen.findByRole(
      'combobox',
      { name: starting(words.orders.customer) },
      SLOW,
    );
    await user.click(customerBox);
    const list = within(await screen.findByRole('listbox'));
    // the order has read the list, the holder of the phone in it
    await list.findByRole('option', { name: starting(held.name) });
    await user.click(list.getByRole('option', { name: words.lists.customers.newButton }));
    const window = await windowOf();
    await user.type(box(window, words.lists.columns.phone), PHONE);
    expect(said(window)).toBeNull();
    expect(window.queryByRole('button', { name: words.contact.chooseSame })).toBeNull();
  });
});
