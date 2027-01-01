import { DEMO_CUSTOMERS } from '@credo/shared/demo';
import { ADDRESS_MAX, ADDRESSES_MAX, type CustomerDoc } from '@credo/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { docIn } from '../../../tests/lists';
import { openApp, type Spied } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import type { Api } from '../../api';
import { DICTIONARIES } from '../../i18n';
import type { Maps } from '../../page';
import { unhurried } from '../../../tests/taps';

// no map is drawn here: the pin's window stays waiting for one, unless a test draws it
const drawMap = vi.hoisted(() => vi.fn<Maps['draw']>());
vi.mock('../../mapDraw', () => ({ draw: drawMap }));

beforeEach(() => {
  drawMap.mockImplementation(() => new Promise(() => {}));
});

const words = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });
const one = DEMO_CUSTOMERS[0];
const MAIN = 'https://maps.app.goo.gl/main';
const SIDE = 'https://maps.app.goo.gl/side';
const SIDE_ID = '01JABCDEFGHJKMNPQRSTVWXYZ0';

/** The customer's copy as the page first reads it, its extra changed. */
const withExtra =
  (change: (extra: Record<string, unknown>) => Record<string, unknown>) =>
  (spied: Spied, original: Api) =>
    spied.customersCopy.mockImplementationOnce(async (version) => {
      const read = await original.customersCopy(version);
      return read.changed
        ? {
            ...read,
            data: {
              records: read.data.records.map((doc): CustomerDoc =>
                doc.record.id === one.id
                  ? { ...doc, record: { ...doc.record, extra: change(doc.record.extra) } }
                  : doc,
              ),
            },
          }
        : read;
    });

const open = (change: (extra: Record<string, unknown>) => Record<string, unknown>) => {
  const drawn = openApp(`/customers/${one.id}`, {
    override: (spied, original) => withExtra(change)(spied, original),
  });
  return drawn;
};
const edit = () => user.click(screen.getByRole('button', { name: words.person.edit }));
const saveBar = () => screen.getByRole('button', { name: words.settings.save });
/** The one card of a customer read from 768. */
const card = () => within(document.querySelector<HTMLElement>('[data-part="record-facts"]')!);
const heading = () => screen.findByRole('heading', { level: 2, name: one.name });

// a test presses faster than a hand: a foot's second tap is held off
beforeEach(unhurried);

describe('a customer’s addresses: the main one with its map link, and the others', () => {
  it('reads the main address and each other address with its map link, a link opening a new tab', async () => {
    open((extra) => ({
      ...extra,
      address: '1 Main St',
      mapUrl: MAIN,
      addresses: [
        { id: SIDE_ID, address: '2 Side St', mapUrl: SIDE },
        { id: '01JABCDEFGHJKMNPQRSTVWXYZ1', address: '3 Plain St' },
      ],
    }));
    await heading();

    expect(card().getByText('1 Main St')).toBeTruthy();
    expect(card().getByText('2 Side St')).toBeTruthy();
    expect(card().getByText('3 Plain St')).toBeTruthy();
    const links = card().getAllByRole('link', { name: words.myDeliveries.mapButton });
    // the saved link, else a search for the address
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      MAIN,
      SIDE,
      'https://www.google.com/maps/search/?api=1&query=3%20Plain%20St',
    ]);
    expect(links[0].getAttribute('target')).toBe('_blank');
    expect(links[0].getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('draws no address cell for a customer with no address, with no link', async () => {
    open(({ address: _a, mapUrl: _m, addresses: _l, ...rest }) => rest);
    await heading();

    expect(card().queryByText(words.lists.columns.address)).toBeNull();
    expect(card().queryByText(words.places.others)).toBeNull();
    expect(screen.queryByRole('link', { name: words.myDeliveries.mapButton })).toBeNull();
  });

  it('reads another address alone where the main one is empty', async () => {
    open(({ address: _a, mapUrl: _m, ...rest }) => ({
      ...rest,
      addresses: [{ id: SIDE_ID, address: '2 Side St' }],
    }));
    await heading();

    expect(card().getByText('2 Side St')).toBeTruthy();
    expect(card().queryByText('—')).toBeNull();
  });

  it('adds an address with its link, keeps the main link, and sends the book with an id for each', async () => {
    const drawn = open((extra) => ({ ...extra, address: '1 Main St', mapUrl: MAIN }));
    await heading();
    const { v } = await docIn(drawn.api, 'customers', one.id);
    await edit();

    expect(screen.getByRole<HTMLInputElement>('textbox', { name: words.places.link }).value).toBe(
      MAIN,
    );
    await user.click(screen.getByRole('button', { name: words.places.add }));
    await user.type(screen.getByRole('textbox', { name: words.places.address }), '2 Side St');
    await user.click(screen.getByRole('button', { name: words.places.addLink }));
    const [, side] = screen.getAllByRole('textbox', { name: words.places.link });
    await user.type(side, SIDE);
    await user.click(saveBar());

    await screen.findByRole('status');
    const [, sent] = drawn.api.saveCustomer.mock.calls[0];
    expect(sent).toMatchObject({
      version: v,
      extra: {
        address: '1 Main St',
        mapUrl: MAIN,
        addresses: [{ address: '2 Side St', mapUrl: SIDE }],
      },
    });
    const book = sent.extra['addresses'] as { id: string }[];
    expect(book[0].id).toMatch(/^[0-9A-Z]{26}$/);
  });

  it('changes one of two other addresses and sends the other as it was, a link-less one with no link', async () => {
    const drawn = open((extra) => ({
      ...extra,
      addresses: [
        { id: SIDE_ID, address: '2 Side St', mapUrl: SIDE },
        { id: '01JABCDEFGHJKMNPQRSTVWXYZ1', address: '3 Plain St' },
      ],
    }));
    await heading();
    await edit();

    const plain = screen.getAllByRole('textbox', { name: words.places.address })[1];
    await user.type(plain, ' B');
    await user.click(saveBar());

    await screen.findByRole('status');
    const [, sent] = drawn.api.saveCustomer.mock.calls[0];
    expect(sent.extra['addresses']).toEqual([
      { id: SIDE_ID, address: '2 Side St', mapUrl: SIDE },
      { id: '01JABCDEFGHJKMNPQRSTVWXYZ1', address: '3 Plain St B' },
    ]);
  });

  it('refuses a link that is not Google Maps’, once a save was tried, and sends nothing', async () => {
    const drawn = open((extra) => ({ ...extra, address: '1 Main St' }));
    await heading();
    await edit();

    await user.click(screen.getByRole('button', { name: words.places.addLink }));
    await user.type(
      screen.getByRole('textbox', { name: words.places.link }),
      'https://example.com',
    );
    expect(screen.queryByText(words.places.invalid)).toBeNull();
    await user.click(saveBar());

    expect(await screen.findByText(words.places.invalid)).toBeTruthy();
    expect(drawn.api.saveCustomer).not.toHaveBeenCalled();
  });

  it('refuses a bad link in another address as well', async () => {
    const drawn = open((extra) => ({
      ...extra,
      addresses: [{ id: SIDE_ID, address: '2 Side St', mapUrl: SIDE }],
    }));
    await heading();
    await edit();

    const [side] = screen.getAllByRole('textbox', { name: words.places.link });
    await user.type(side, '{Home}x');
    await user.click(saveBar());

    expect(await screen.findByText(words.places.invalid)).toBeTruthy();
    expect(drawn.api.saveCustomer).not.toHaveBeenCalled();
  });

  it('drops a link beside no address, drops an address left empty, and removes an address on “Remove”', async () => {
    const drawn = open((extra) => ({
      ...extra,
      address: '1 Main St',
      mapUrl: MAIN,
      addresses: [
        { id: SIDE_ID, address: '2 Side St', mapUrl: SIDE },
        { id: '01JABCDEFGHJKMNPQRSTVWXYZ1', address: '3 Plain St' },
      ],
    }));
    await heading();
    await edit();

    await user.clear(screen.getByRole('textbox', { name: words.lists.columns.address }));
    // Remove the first address; the one left is emptied.
    await user.click(screen.getAllByRole('button', { name: words.places.remove })[0]);
    await user.clear(screen.getByRole('textbox', { name: words.places.address }));
    await user.click(saveBar());

    await screen.findByRole('status');
    const [, sent] = drawn.api.saveCustomer.mock.calls[0];
    expect(sent.extra).not.toHaveProperty('address');
    expect(sent.extra).not.toHaveProperty('mapUrl');
    expect(sent.extra).not.toHaveProperty('addresses');
  });

  it('offers no more addresses once the book is full, and a long text stops at its bound', async () => {
    open((extra) => ({
      ...extra,
      addresses: Array.from({ length: ADDRESSES_MAX }, (_, at) => ({
        id: `01JABCDEFGHJKMNPQRSTVWXY${String(at).padStart(2, '0')}`,
        address: `Street ${at}`,
      })),
    }));
    await heading();
    await edit();

    expect(screen.queryByRole('button', { name: words.places.add })).toBeNull();
    const [box] = screen.getAllByRole('textbox', { name: words.places.address });
    expect(box.getAttribute('maxlength')).toBe(String(ADDRESS_MAX));
  });
});

describe('the usual delivery address', () => {
  const usual = (spied: Spied, original: Api) => {
    withExtra((extra) => ({
      ...extra,
      address: '1 Main St',
      addresses: [{ id: SIDE_ID, address: '2 Side St', mapUrl: SIDE }],
      usualPlace: SIDE_ID,
    }))(spied, original);
    spied.getConfig.mockImplementation(async () => {
      const read = await original.getConfig();
      return { ...read, config: { ...read.config, usualPlaces: true } };
    });
  };
  const drawn = () => openApp(`/customers/${one.id}`, { override: usual });

  it('is said beside the address on the card, and on a phone’s page', async () => {
    drawn();
    await heading();
    expect((await card().findByText(words.places.usual)).previousElementSibling).toBeTruthy();
    atWidth('phone');
    expect(await screen.findByText(words.places.usual)).toBeTruthy();
  });

  it('is stored as ticked: none once unticked, another once that one is ticked', async () => {
    const { api } = drawn();
    await heading();
    await edit();
    await user.click(await screen.findByRole('checkbox', { name: words.places.usual }));
    await user.click(saveBar());
    await screen.findByRole('status');
    expect(api.saveCustomer.mock.calls[0][1].extra).not.toHaveProperty('usualPlace');
    await edit();
    await user.click(screen.getByRole('checkbox', { name: words.places.usual }));
    await user.click(saveBar());
    await vi.waitFor(() => expect(api.saveCustomer).toHaveBeenCalledTimes(2));
    expect(api.saveCustomer.mock.calls[1][1].extra['usualPlace']).toBe(SIDE_ID);
  });
});

describe('another address of a company that pins', () => {
  const shop = (spied: Spied, original: Api) =>
    spied.getConfig.mockImplementation(async () => {
      const read = await original.getConfig();
      const shopPlace = { address: 'Shop', lat: 10, lng: 106 };
      return { ...read, config: { ...read.config, shopPlace } };
    });
  const LINK = 'https://maps.google.com/?q=10.5,106.5';

  it('is kept with the point of the link pasted for it, and the pin can be taken off', async () => {
    const drawn = openApp(`/customers/${one.id}`, { override: shop });
    await heading();
    await edit();
    await user.click(screen.getByRole('button', { name: words.places.add }));
    await user.type(screen.getByRole('textbox', { name: words.places.address }), '2 Side St');
    const [, side] = screen.getAllByRole('button', { name: words.places.addLink });
    await user.click(side);
    await user.click(screen.getByRole('textbox', { name: words.places.link }));
    await user.paste(LINK);
    await screen.findByText(words.pin.pinned);
    await user.click(saveBar());
    await screen.findByRole('status');
    expect(drawn.api.saveCustomer.mock.calls[0][1].extra['addresses']).toMatchObject([
      { address: '2 Side St', mapUrl: LINK, lat: 10.5, lng: 106.5 },
    ]);

    await edit();
    await user.click(screen.getByRole('button', { name: words.pin.change }));
    await user.click(await screen.findByRole('button', { name: words.pin.remove }));
    await user.click(saveBar());
    await vi.waitFor(() => expect(drawn.api.saveCustomer).toHaveBeenCalledTimes(2));
    const [kept] = drawn.api.saveCustomer.mock.calls[1][1].extra['addresses'] as object[];
    expect(kept).not.toHaveProperty('lat');
  });
});

describe('a saved customer whose address changes beside its pin', () => {
  const POINT = { lat: 10.5, lng: 106.5 };
  const pinned = (spied: Spied, original: Api, pins = true) => {
    withExtra((extra) => ({
      ...extra,
      address: '1 Main St',
      ...POINT,
      addresses: [{ id: SIDE_ID, address: '2 Side St', ...POINT }],
    }))(spied, original);
    spied.getConfig.mockImplementation(async () => {
      const read = await original.getConfig();
      const shopPlace = { address: 'Shop', lat: 10, lng: 106 };
      return { ...read, config: { ...read.config, ...(pins ? { shopPlace } : {}) } };
    });
  };
  const main = () => screen.getByRole('textbox', { name: words.lists.columns.address });
  const side = () => screen.getByRole('textbox', { name: words.places.address });
  const openedToEdit = async (pins = true) => {
    const drawn = openApp(`/customers/${one.id}`, {
      override: (spied, original) => pinned(spied, original, pins),
    });
    await heading();
    await edit();
    return drawn;
  };

  it('says the pin stays and saves both points over the new words', async () => {
    const { api } = await openedToEdit();
    await screen.findAllByRole('button', { name: words.pin.change });
    expect(screen.queryByText(words.pin.moved)).toBeNull();
    await user.type(main(), ' B');
    await user.type(side(), ' B');
    expect(screen.getAllByText(words.pin.moved)).toHaveLength(2);
    await user.click(saveBar());
    await vi.waitFor(() => expect(api.saveCustomer).toHaveBeenCalledOnce());
    expect(api.saveCustomer.mock.calls[0][1].extra).toMatchObject({
      address: '1 Main St B',
      ...POINT,
      addresses: [{ id: SIDE_ID, address: '2 Side St B', ...POINT }],
    });
  });

  it('holds the save while either address is emptied beside its pin', async () => {
    const { api } = await openedToEdit();
    await screen.findAllByRole('button', { name: words.pin.change });
    await user.clear(main());
    await user.click(saveBar());
    expect(await screen.findByText(words.pin.needsAddress)).toBeTruthy();
    await user.type(main(), 'x');
    await user.clear(side());
    await user.click(saveBar());
    expect(await screen.findByText(words.pin.needsAddress)).toBeTruthy();
    expect(api.saveCustomer).not.toHaveBeenCalled();
    // the address removed whole takes its pin with it
    await user.click(screen.getByRole('button', { name: words.places.remove }));
    await user.click(saveBar());
    await vi.waitFor(() => expect(api.saveCustomer).toHaveBeenCalledOnce());
    expect(api.saveCustomer.mock.calls[0][1].extra).not.toHaveProperty('addresses');
  });

  it('reads each pinned address on a phone with the way to its point', async () => {
    atWidth('phone');
    openApp(`/customers/${one.id}`, { override: (spied, original) => pinned(spied, original) });
    await heading();
    await user.click(screen.getByRole('button', { name: words.lists.columns.address }));
    const links = await screen.findAllByRole('link', { name: words.places.view });
    expect(links.map((link) => link.getAttribute('href')).join()).toContain('10.5');
    atWidth('wide');
  });

  it('writes a new other address from the map', async () => {
    drawMap.mockImplementation((_box, _at, _zoom, moved) => {
      moved({ lat: 10.6, lng: 106.6 }, 16);
      return Promise.resolve({ stop: () => {}, move: () => {} });
    });
    const { api } = await openedToEdit();
    await user.click(screen.getByRole('button', { name: words.places.add }));
    await user.click(screen.getByRole('button', { name: words.pin.press }));
    const done = await screen.findByRole<HTMLButtonElement>('button', { name: words.pin.done });
    await vi.waitFor(() => expect(done.disabled).toBe(false));
    await user.click(done);
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const added = () =>
      screen.getAllByRole<HTMLInputElement>('textbox', { name: words.places.address }).at(-1)!;
    await vi.waitFor(() => expect(added().value).not.toBe(''));
    const written = added().value;
    await user.click(saveBar());
    await vi.waitFor(() => expect(api.saveCustomer).toHaveBeenCalledOnce());
    expect((api.saveCustomer.mock.calls[0][1].extra['addresses'] as object[])[1]).toMatchObject({
      address: written,
      lat: 10.6,
      lng: 106.6,
    });
  });

  it('where the company pins nothing, a changed address drops its point as it did', async () => {
    const { api } = await openedToEdit(false);
    await user.type(main(), ' B');
    await user.type(side(), ' B');
    expect(screen.queryByText(words.pin.moved)).toBeNull();
    await user.click(saveBar());
    await vi.waitFor(() => expect(api.saveCustomer).toHaveBeenCalledOnce());
    const { extra } = api.saveCustomer.mock.calls[0][1];
    expect(extra).not.toHaveProperty('lat');
    expect((extra['addresses'] as object[])[0]).not.toHaveProperty('lat');
  });
});

describe('the sections after a save', () => {
  it('on a phone, a second address added keeps the address section open', async () => {
    atWidth('phone');
    openApp(`/customers/${one.id}`);
    await heading();
    await edit();
    const address = () => screen.getByRole('button', { name: words.lists.columns.address });
    await user.click(address());
    await user.click(await screen.findByRole('button', { name: words.places.add }));
    await user.type(
      screen.getAllByRole('textbox', { name: words.places.address }).at(-1)!,
      '9 Side St',
    );
    await user.click(saveBar());
    await screen.findByText(words.lists.customers.saved);

    expect(address().getAttribute('aria-expanded')).toBe('true');
    atWidth('wide');
  });
});

describe('an address whose point a delivery photo gave', () => {
  const POINT = { lat: 10.5, lng: 106.5 };
  const fromAPhoto = (spied: Spied, original: Api) => {
    withExtra((extra) => ({
      ...extra,
      address: '1 Main St',
      ...POINT,
      addresses: [{ id: SIDE_ID, address: '2 Side St', ...POINT }],
      photoPins: [POINT],
    }))(spied, original);
    spied.getConfig.mockImplementation(async () => {
      const read = await original.getConfig();
      const shopPlace = { address: 'Shop', lat: 10, lng: 106 };
      return { ...read, config: { ...read.config, shopPlace } };
    });
  };
  const lines = () => screen.queryAllByText(words.places.fromPhoto);

  it('says so under each such address on the card', async () => {
    openApp(`/customers/${one.id}`, { override: fromAPhoto });
    await heading();
    expect(lines()).toHaveLength(2);
  });

  it('says nothing of a point somebody pinned', async () => {
    open((extra) => ({
      ...extra,
      address: '1 Main St',
      ...POINT,
      photoPins: [{ lat: 1, lng: 2 }],
    }));
    await heading();
    expect(lines()).toHaveLength(0);
  });

  it('says so on a phone while read', async () => {
    atWidth('phone');
    openApp(`/customers/${one.id}`, { override: fromAPhoto });
    await heading();
    await user.click(screen.getByRole('button', { name: words.lists.columns.address }));
    expect(lines()).toHaveLength(2);
    atWidth('wide');
  });

  it('says so in the boxes until the pencil moves the pin', async () => {
    drawMap.mockImplementation((_box, _at, _zoom, moved) => {
      moved({ lat: 10.6, lng: 106.6 }, 16);
      return Promise.resolve({ stop: () => {}, move: () => {} });
    });
    openApp(`/customers/${one.id}`, { override: fromAPhoto });
    await heading();
    await edit();
    expect(lines()).toHaveLength(2);
    await user.click((await screen.findAllByRole('button', { name: words.pin.change }))[0]);
    const done = await screen.findByRole<HTMLButtonElement>('button', { name: words.pin.done });
    await vi.waitFor(() => expect(done.disabled).toBe(false));
    await user.click(done);
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await vi.waitFor(() => expect(lines()).toHaveLength(1));
  });

  const main = () => screen.getByRole('textbox', { name: words.lists.columns.address });
  const side = () => screen.getByRole('textbox', { name: words.places.address });
  const unpinned = () => screen.queryAllByRole('button', { name: words.pin.press });
  const editing = async () => {
    const drawn = openApp(`/customers/${one.id}`, { override: fromAPhoto });
    await heading();
    await edit();
    await screen.findAllByRole('button', { name: words.pin.change });
    return drawn;
  };
  const sentExtra = async (api: Awaited<ReturnType<typeof editing>>['api']) => {
    await user.click(saveBar());
    await vi.waitFor(() => expect(api.saveCustomer).toHaveBeenCalledOnce());
    return api.saveCustomer.mock.calls[0][1].extra;
  };

  it.each([
    ['the main address', main, 'main'],
    ['another address', side, 'side'],
  ] as const)(
    'drops the point once the words of %s change, and sends none',
    async (_n, box, at) => {
      const { api } = await editing();
      await user.type(box(), ' B');

      expect(unpinned()).toHaveLength(1);
      expect(lines()).toHaveLength(1);
      expect(screen.queryByText(words.pin.moved)).toBeNull();
      const extra = await sentExtra(api);
      const [other] = extra['addresses'] as object[];
      const [gone, kept] = at === 'main' ? [extra, other] : [other, extra];
      expect(gone).not.toHaveProperty('lat');
      expect(gone).not.toHaveProperty('lng');
      expect(kept).toMatchObject(POINT);
    },
  );

  it('brings the point back once the old words are typed back', async () => {
    const { api } = await editing();
    await user.type(main(), ' B');
    await user.type(side(), ' B');
    expect(unpinned()).toHaveLength(2);
    await user.type(main(), '{Backspace}{Backspace}');
    await user.type(side(), '{Backspace}{Backspace}');

    expect(unpinned()).toHaveLength(0);
    expect(lines()).toHaveLength(2);
    await user.type(screen.getByRole('textbox', { name: words.lists.columns.name }), ' B');
    const extra = await sentExtra(api);
    expect(extra).toMatchObject({ ...POINT, addresses: [{ ...POINT }] });
  });

  it('lets an emptied address beside it be saved, where a chosen place holds the save', async () => {
    const { api } = await editing();
    await user.clear(main());

    expect(screen.queryByText(words.pin.needsAddress)).toBeNull();
    const extra = await sentExtra(api);
    expect(extra).not.toHaveProperty('lat');
  });

  it('keeps a point the pencil moved over changed words', async () => {
    drawMap.mockImplementation((_box, _at, _zoom, moved) => {
      moved({ lat: 10.6, lng: 106.6 }, 16);
      return Promise.resolve({ stop: () => {}, move: () => {} });
    });
    const { api } = await editing();
    await user.click(screen.getAllByRole('button', { name: words.pin.change })[0]);
    const done = await screen.findByRole<HTMLButtonElement>('button', { name: words.pin.done });
    await vi.waitFor(() => expect(done.disabled).toBe(false));
    await user.click(done);
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.type(main(), ' B');

    expect(unpinned()).toHaveLength(0);
    expect(await sentExtra(api)).toMatchObject({ address: '1 Main St B', lat: 10.6, lng: 106.6 });
  });
});
