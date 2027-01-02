import { type CustomerDoc, isWalkIn, type OrderDoc } from '@credo/shared';
import { DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { focusManager } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { choose, named } from '../../../tests/choose';
import { byRoot, openApp, person, type Spied } from '../../../tests/open';
import { changeOrders } from '../../../tests/orders';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import type { Api } from '../../api';
import { CHECK_EVERY_MS } from '../../copies';
import { DICTIONARIES } from '../../i18n';
import { newId } from '../../ids';

// the map's own window is another test's matter: a press answers it
vi.mock('../../parts/PinWindow', () => ({
  PinWindow: ({ onDone }: { onDone: (point: { lat: number; lng: number }) => void }) => (
    <button type="button" onClick={() => onDone({ lat: 10.5, lng: 106.5 })}>
      pin-done
    </button>
  ),
}));

const words = DICTIONARIES.vi;

/** The give window is titled by the act and the order it is for, so its name is read by its start. */
const giveTitle = new RegExp(`^${words.orders.confirm}`);
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
if (isWalkIn(draft.customer)) throw new Error('a walk-in buyer');
const customerId = draft.customer.id;
const OWN = '12 Nguyễn Trãi, Quận 5';
const SECOND = '5 Lê Lợi, Quận 1';
const THIRD = '9 Hai Bà Trưng, Quận 3';
const MAP = 'https://maps.app.goo.gl/abc';

const office = person(LAN);
const rights = office.permissions;
// the office may see the customers' page too
beforeEach(() => {
  hideByWidthNow();
  office.permissions = { ...rights, 'customers.canView': true };
});
afterEach(() => {
  office.permissions = rights;
});

/** The draft's customer as the order holds it and as the customers' list holds it now, each with these addresses. */
const knowing =
  (
    own: string,
    book: { id: string; address: string; mapUrl?: string }[],
    ownMap = '',
    state?: 'confirmed',
  ) =>
  (spied: Spied, original: Api) => {
    changeOrders(spied, original, (doc: OrderDoc) => {
      if (isWalkIn(doc.record.customer)) return doc;
      const { address: _gone, mapUrl: _link, ...rest } = doc.record.customer.extra;
      return {
        ...doc,
        record: {
          ...doc.record,
          ...(state && doc.record.id === draft.id ? { state } : {}),
          customer: {
            ...doc.record.customer,
            extra: {
              ...rest,
              ...(own === '' ? {} : { address: own }),
              ...(ownMap === '' ? {} : { mapUrl: ownMap }),
            },
          },
        },
      };
    });
    spied.customersCopy.mockImplementation(async (version) => {
      const read = await original.customersCopy(version);
      if (!read.changed) return read;
      const records = read.data.records.map((doc: CustomerDoc) => {
        if (doc.record.id !== customerId) return doc;
        const { address: _gone, mapUrl: _link, ...rest } = doc.record.extra;
        return {
          ...doc,
          record: {
            ...doc.record,
            extra: {
              ...rest,
              ...(own === '' ? {} : { address: own }),
              ...(ownMap === '' ? {} : { mapUrl: ownMap }),
              ...(book.length === 0 ? {} : { addresses: book }),
            },
          },
        };
      });
      return { ...read, data: { ...read.data, records } };
    });
  };

/** The give window of the draft, opened. */
const opened = async (override: ReturnType<typeof knowing>) => {
  atWidth('wide');
  const drawn = openApp(`/orders/${draft.id}`, {
    as: LAN,
    language: 'vi',
    confirmed: true,
    override,
  });
  await user.click(await screen.findByRole('button', { name: words.orders.confirm }));
  const dialog = within(await screen.findByRole('dialog', { name: giveTitle }));
  await choose(
    user,
    await dialog.findByRole('combobox', { name: words.orders.driver }),
    named('Đặng Hoài Nam'),
  );
  return { drawn, dialog };
};
/** One address's card of the list: a radio named by its text first (the card that types a new address has a hint after it). */
const card = (text: string) =>
  within(screen.getByRole('dialog', { name: giveTitle })).findByRole('radio', {
    name: (name: string) => name.startsWith(text),
  });
const give = () =>
  within(screen.getByRole('dialog', { name: giveTitle })).getByRole('button', {
    name: words.orders.confirmSubmit,
  });

/** As `knowing`, in a company with a shop's place, whose deliveries are put in order by their points. */
const withShop = (override: ReturnType<typeof knowing>) => (spied: Spied, original: Api) => {
  override(spied, original);
  spied.getConfig.mockImplementation(async () => {
    const read = await original.getConfig();
    return {
      ...read,
      config: { ...read.config, shopPlace: { address: 'Shop', lat: 10, lng: 106 } },
    };
  });
};
const placeOf = (drawn: Awaited<ReturnType<typeof opened>>['drawn']) =>
  (drawn.api.sendOrder.mock.calls[0]?.[1] as { place?: unknown } | undefined)?.place;

/** A company that keeps a customer's usual address. */
const usualCompany = (override: ReturnType<typeof knowing>) => (spied: Spied, original: Api) => {
  override(spied, original);
  spied.getConfig.mockImplementation(async () => {
    const read = await original.getConfig();
    return { ...read, config: { ...read.config, usualPlaces: true } };
  });
};

describe('the give window’s address on the map', () => {
  it('takes the point the customer’s record holds now for the order’s unpinned address', async () => {
    const { drawn } = await opened(
      withShop(knowing(OWN, [{ id: newId(), address: OWN, ...{ lat: 10.5, lng: 106.5 } }])),
    );
    await user.click(give());
    await waitFor(() => expect(drawn.api.sendOrder).toHaveBeenCalledOnce());
    expect(placeOf(drawn)).toEqual({ address: OWN, lat: 10.5, lng: 106.5 });
  });

  it('sends the pin put on a typed address', async () => {
    const { drawn, dialog } = await opened(withShop(knowing('', [])));
    await user.type(await dialog.findByRole('textbox', { name: words.orders.placeText }), THIRD);
    await user.click(await dialog.findByRole('button', { name: words.pin.press }));
    await user.click(await screen.findByRole('button', { name: 'pin-done' }));
    await user.click(give());
    await waitFor(() => expect(drawn.api.sendOrder).toHaveBeenCalledOnce());
    expect(placeOf(drawn)).toEqual({ address: THIRD, lat: 10.5, lng: 106.5 });
  });
});

describe('a place pinned beside the give’s typed address', () => {
  it('goes with the give over other words, and holds it while the words are emptied', async () => {
    const { drawn, dialog } = await opened(withShop(knowing('', [])));
    const box = await dialog.findByRole('textbox', { name: words.orders.placeText });
    await user.type(box, THIRD);
    await user.click(await dialog.findByRole('button', { name: words.pin.press }));
    await user.click(await screen.findByRole('button', { name: 'pin-done' }));
    await user.clear(box);
    expect(dialog.getByText(words.pin.needsAddress)).toBeTruthy();
    expect(give()).toHaveProperty('disabled', true);
    await user.type(box, SECOND);
    await user.click(give());
    await waitFor(() => expect(drawn.api.sendOrder).toHaveBeenCalledOnce());
    expect(placeOf(drawn)).toEqual({ address: SECOND, lat: 10.5, lng: 106.5 });
  });
});

describe('the give window’s address', () => {
  it('offers the addresses the customer has saved to whoever may give, without the right to see customers', async () => {
    office.permissions = { ...rights, 'customers.canView': false };
    atWidth('wide');
    // a confirmed order's page draws no form, so nothing but the window reads the customers
    openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      plain: true,
      override: knowing(OWN, [{ id: newId(), address: SECOND }], '', 'confirmed'),
    });
    await user.click(await screen.findByRole('button', { name: words.orders.sendAgain }));
    const dialog = within(await screen.findByRole('dialog'));

    expect(
      await dialog.findByRole('radio', { name: (name) => name.startsWith(SECOND) }),
    ).toBeTruthy();
  });

  it('with none known, the boxes are there at once, and what is typed goes with the give', async () => {
    const { drawn, dialog } = await opened(knowing('', []));

    await user.type(await dialog.findByRole('textbox', { name: words.orders.placeText }), THIRD);
    // the map link's box is drawn at once, never behind a press
    expect(dialog.queryByRole('button', { name: words.places.addLink })).toBeNull();
    await user.type(await dialog.findByRole('textbox', { name: words.orders.placeLink }), MAP);
    await user.click(give());

    await waitFor(() => expect(drawn.api.sendOrder).toHaveBeenCalledOnce());
    expect(
      (drawn.api.sendOrder.mock.calls[0]?.[1] as { place?: unknown } | undefined)?.place,
    ).toEqual({ address: THIRD, mapUrl: MAP });
  });

  it('with one known, shows it and takes the typed one only after a press, and a press goes back to it', async () => {
    const { drawn, dialog } = await opened(knowing(OWN, [], MAP));

    expect(await dialog.findByText(OWN)).toBeTruthy();
    expect(await dialog.findByRole('link', { name: new RegExp(words.places.view) })).toBeTruthy();
    expect(dialog.queryByRole('textbox', { name: words.orders.placeText })).toBeNull();
    await user.click(dialog.getByRole('button', { name: words.orders.placeOther }));
    await user.type(await dialog.findByRole('textbox', { name: words.orders.placeText }), THIRD);
    await user.click(dialog.getByRole('button', { name: words.orders.placeBack }));
    expect(await dialog.findByText(OWN)).toBeTruthy();
    await user.click(give());

    await waitFor(() => expect(drawn.api.sendOrder).toHaveBeenCalledOnce());
    // the order's own address is the one the order holds: no place is sent for it
    expect(
      (drawn.api.sendOrder.mock.calls[0]?.[1] as { place?: unknown } | undefined)?.place,
    ).toBeUndefined();
  });

  it('with several, a list of cards whose last choice types a new one; one from the book goes with its map link', async () => {
    const { drawn, dialog } = await opened(
      knowing(OWN, [
        { id: newId(), address: SECOND, mapUrl: MAP },
        { id: newId(), address: THIRD },
      ]),
    );

    expect((await card(OWN)).getAttribute('aria-checked')).toBe('true');
    await user.click(await card(SECOND));
    expect(await dialog.findByRole('link', { name: new RegExp(words.places.view) })).toBeTruthy();
    await user.click(await card(THIRD));
    expect(dialog.queryByRole('link', { name: new RegExp(words.places.view) })).toBeNull();
    await user.click(await card(words.orders.placeNew));
    expect(await dialog.findByPlaceholderText(words.orders.placeTyped)).toBeTruthy();
    await user.click(await card(OWN));
    expect(dialog.queryByPlaceholderText(words.orders.placeTyped)).toBeNull();
    await user.click(await card(SECOND));
    await user.click(give());

    await waitFor(() => expect(drawn.api.sendOrder).toHaveBeenCalledOnce());
    expect(
      (drawn.api.sendOrder.mock.calls[0]?.[1] as { place?: unknown } | undefined)?.place,
    ).toEqual({
      address: SECOND,
      mapUrl: MAP,
    });
  });

  it('with several and a new address typed, waits while the box is empty and sends the typed one', async () => {
    const { drawn, dialog } = await opened(knowing(OWN, [{ id: newId(), address: SECOND }]));

    await user.click(await card(words.orders.placeNew));
    expect(give().hasAttribute('disabled')).toBe(true);
    await user.type(await dialog.findByPlaceholderText(words.orders.placeTyped), THIRD);
    await user.click(give());

    await waitFor(() => expect(drawn.api.sendOrder).toHaveBeenCalledOnce());
    expect(
      (drawn.api.sendOrder.mock.calls[0]?.[1] as { place?: unknown } | undefined)?.place,
    ).toEqual({ address: THIRD });
  });

  it('with none of its own and several in the customer’s book, takes the first of them until another is chosen', async () => {
    const { drawn } = await opened(
      knowing('', [
        { id: newId(), address: SECOND },
        { id: newId(), address: THIRD, mapUrl: MAP },
      ]),
    );

    expect((await card(SECOND)).getAttribute('aria-checked')).toBe('true');
    await user.click(give());

    await waitFor(() => expect(drawn.api.sendOrder).toHaveBeenCalledOnce());
    expect(
      (drawn.api.sendOrder.mock.calls[0]?.[1] as { place?: unknown } | undefined)?.place,
    ).toEqual({ address: SECOND });
  });
  it('sends the memo typed for the driver with the give, trimmed', async () => {
    const { drawn, dialog } = await opened(knowing(OWN, []));

    await user.type(
      await dialog.findByRole('textbox', { name: words.orders.driverNote }),
      ' Đi cổng sau ',
    );
    await user.click(give());

    await waitFor(() => expect(drawn.api.sendOrder).toHaveBeenCalledOnce());
    expect(drawn.api.sendOrder.mock.calls[0]?.[1].driverNote).toBe('Đi cổng sau');
  });
});

describe('the give as it is sent', () => {
  const PACKS = {
    key: 'packs',
    label: { vi: 'Số kiện', en: 'Packs' },
    kind: 'number' as const,
    options: [],
    inList: false,
  };
  /** The give window of the draft in a company whose delivery notes have a field of their own. */
  const window = async () => {
    atWidth('wide');
    const drawn = openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      confirmed: true,
      override: (spied, original, device) => {
        knowing('', [])(spied, original);
        void byRoot(device, async () => {
          await original.saveDocumentFields('deliveries', { customFields: [PACKS] }, '');
        });
      },
    });
    await user.click(await screen.findByRole('button', { name: words.orders.confirm }));
    const dialog = within(await screen.findByRole('dialog', { name: giveTitle }));
    await choose(
      user,
      await dialog.findByRole('combobox', { name: words.orders.driver }),
      named('Đặng Hoài Nam'),
    );
    return { drawn, dialog };
  };
  const sent = async (drawn: Awaited<ReturnType<typeof window>>['drawn']) => {
    await user.click(give());
    await waitFor(() => expect(drawn.api.sendOrder).toHaveBeenCalledOnce());
    return drawn.api.sendOrder.mock.calls[0][1];
  };
  const asked = {
    id: expect.any(String) as string,
    version: expect.any(String) as string,
    driverId: person('EMP-0006').id,
    day: DEMO_TODAY,
  };

  it('holds the id, the version, the driver and the day alone where nothing else is chosen or typed', async () => {
    const { drawn } = await window();

    expect(await sent(drawn)).toStrictEqual(asked);
  });

  it('holds the part, the address, the memo and the note’s own values, each under its name', async () => {
    const { drawn, dialog } = await window();
    const [first, ...others] = draft.lines;
    const part = await dialog.findByRole('textbox', {
      name: `${words.orders.giveQuantity} · ${first.name}`,
    });
    await user.clear(part);
    await user.type(part, '1');
    await user.type(await dialog.findByRole('textbox', { name: words.orders.placeText }), THIRD);
    await user.type(await dialog.findByRole('textbox', { name: words.orders.placeLink }), MAP);
    await user.type(
      await dialog.findByRole('textbox', { name: words.orders.driverNote }),
      'Đi cổng sau',
    );
    await user.type(await dialog.findByRole('textbox', { name: PACKS.label.vi }), '3');

    expect(await sent(drawn)).toStrictEqual({
      ...asked,
      lines: [
        { productId: first.productId, quantity: 1 },
        ...others.map(({ productId, quantity }) => ({ productId, quantity })),
      ],
      place: { address: THIRD, mapUrl: MAP },
      driverNote: 'Đi cổng sau',
      extra: { packs: 3 },
    });
  });
});

/** As `knowing`, the customer's record changed further by `change`, read once `before` is over. */
const andRecord =
  (
    override: ReturnType<typeof knowing>,
    change: (extra: Record<string, unknown>) => Record<string, unknown>,
    before?: Promise<void>,
  ) =>
  (spied: Spied, original: Api) => {
    override(spied, original);
    const read = spied.customersCopy.getMockImplementation()!;
    spied.customersCopy.mockImplementation(async (version) => {
      await before;
      const copy = await read(version);
      if (!copy.changed) return copy;
      const records = copy.data.records.map((doc: CustomerDoc) =>
        doc.record.id === customerId
          ? { ...doc, record: { ...doc.record, extra: change(doc.record.extra) } }
          : doc,
      );
      return { ...copy, data: { ...copy.data, records } };
    });
  };

describe('the give window’s usual address', () => {
  it('leads the list and is chosen, the give waiting for the customer’s record that says which it is', async () => {
    const third = newId();
    let answer!: () => void;
    const answered = new Promise<void>((done) => (answer = done));
    // with a shop's place too: nothing is taken from a record not read yet
    const { drawn } = await opened(
      usualCompany(
        withShop(
          andRecord(
            knowing(OWN, [
              { id: newId(), address: SECOND },
              { id: third, address: THIRD },
            ]),
            (extra) => ({ ...extra, usualPlace: third }),
            answered,
          ),
        ),
      ),
    );
    expect(give()).toHaveProperty('disabled', true);
    answer();
    expect((await card(THIRD)).getAttribute('aria-checked')).toBe('true');
    await user.click(give());
    await waitFor(() => expect(drawn.api.sendOrder).toHaveBeenCalledOnce());
    expect(placeOf(drawn)).toEqual({ address: THIRD });
  });
});

describe('the give window’s address the record holds apart from the order’s', () => {
  it('offers the customer’s main address where the order went to another, and sends it when chosen', async () => {
    const { drawn } = await opened(
      andRecord(knowing(OWN, []), (extra) => ({ ...extra, address: SECOND })),
    );
    await user.click(await card(SECOND));
    await user.click(give());
    await waitFor(() => expect(drawn.api.sendOrder).toHaveBeenCalledOnce());
    expect(placeOf(drawn)).toEqual({ address: SECOND });
  });

  it('sends the order’s own map link with the point the record holds now', async () => {
    const { drawn } = await opened(
      withShop(knowing(OWN, [{ id: newId(), address: OWN, ...{ lat: 10.5, lng: 106.5 } }], MAP)),
    );
    await user.click(give());
    await waitFor(() => expect(drawn.api.sendOrder).toHaveBeenCalledOnce());
    expect(placeOf(drawn)).toEqual({ address: OWN, mapUrl: MAP, lat: 10.5, lng: 106.5 });
  });

  it('sends a walk-in buyer’s unpinned address as the order’s own, there being no record to pin it by', async () => {
    const walkIn = (spied: Spied, original: Api) =>
      changeOrders(spied, original, (doc: OrderDoc) =>
        doc.record.id === draft.id
          ? {
              ...doc,
              record: {
                ...doc.record,
                customer: { walkIn: true, name: 'Anh Ba', extra: { address: OWN } },
              },
            }
          : doc,
      );
    const { drawn } = await opened(withShop(walkIn));
    await user.click(give());
    await waitFor(() => expect(drawn.api.sendOrder).toHaveBeenCalledOnce());
    expect(placeOf(drawn)).toBeUndefined();
  });

  it('pins a typed address by the point its map link holds', async () => {
    const { drawn, dialog } = await opened(withShop(knowing('', [])));
    await user.type(await dialog.findByRole('textbox', { name: words.orders.placeText }), THIRD);
    await user.type(dialog.getByRole('textbox', { name: words.orders.placeLink }), '10.5, 106.5');
    await user.tab();
    await user.click(give());
    await waitFor(() => expect(drawn.api.sendOrder).toHaveBeenCalledOnce());
    expect(placeOf(drawn)).toMatchObject({ address: THIRD, lat: 10.5, lng: 106.5 });
  });
});

describe('a chosen address while the customer’s addresses change', () => {
  afterEach(() => {
    vi.useRealTimers();
    focusManager.setFocused(undefined);
  });

  /** The customer's book as the colleague leaves it, brought in by the check of a minute later. */
  const moving = async (own = OWN) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const book = [
      { id: newId(), address: SECOND },
      { id: newId(), address: THIRD },
    ];
    const at = [...book];
    const shown = await opened((spied, original) => {
      knowing(own, at)(spied, original);
      spied.checkCopies.mockImplementation(async (held) => {
        const reply = await original.checkCopies(
          'customers' in held ? { ...held, customers: '' } : held,
        );
        const moved = reply.moved?.['customers'] as { data: { records: CustomerDoc[] } };
        for (const { record } of moved?.data.records ?? [])
          if (record.id === customerId) {
            const { address: _gone, mapUrl: _link, addresses: _book, ...rest } = record.extra;
            record.extra = { ...rest, ...(own === '' ? {} : { address: own }), addresses: [...at] };
          }
        return reply;
      });
    });
    const becomes = async (next: typeof book, gone: string) => {
      at.splice(0, at.length, ...next);
      vi.setSystemTime(Date.now() + CHECK_EVERY_MS + 1000);
      act(() => focusManager.setFocused(false));
      act(() => focusManager.setFocused(true));
      await waitFor(() =>
        expect(screen.getByRole('dialog', { name: giveTitle }).textContent).not.toContain(gone),
      );
    };
    return { ...shown, book, becomes };
  };
  const sent = (spied: Spied) =>
    (spied.sendOrder.mock.calls[0]?.[1] as { place?: unknown } | undefined)?.place;

  it('stays chosen as another leaves the list', async () => {
    const { drawn, book, becomes } = await moving();
    await user.click(await card(THIRD));
    await becomes([book[1]], SECOND);

    expect((await card(THIRD)).getAttribute('aria-checked')).toBe('true');
    await user.click(give());
    await waitFor(() => expect(drawn.api.sendOrder).toHaveBeenCalledOnce());
    expect(sent(drawn.api)).toEqual({ address: THIRD });
  });

  it('gone, leaves none chosen: the give waits for a choice among those left', async () => {
    const { drawn, book, becomes } = await moving();
    await user.click(await card(THIRD));
    await becomes([book[0]], THIRD);

    expect((await card(OWN)).getAttribute('aria-checked')).toBe('false');
    expect((await card(SECOND)).getAttribute('aria-checked')).toBe('false');
    expect(give().hasAttribute('disabled')).toBe(true);
    await user.click(await card(SECOND));
    await user.click(give());
    await waitFor(() => expect(drawn.api.sendOrder).toHaveBeenCalledOnce());
    expect(sent(drawn.api)).toEqual({ address: SECOND });
  });

  it('gone with one left, shows that one unchosen', async () => {
    const { book, becomes } = await moving('');
    await user.click(await card(THIRD));
    await becomes([book[0]], THIRD);

    expect((await card(SECOND)).getAttribute('aria-checked')).toBe('false');
    expect(give().hasAttribute('disabled')).toBe(true);
  });

  it('gone with none left, waits for one typed', async () => {
    const { dialog, becomes } = await moving('');
    await user.click(await card(THIRD));
    await becomes([], THIRD);

    expect(give().hasAttribute('disabled')).toBe(true);
    await user.type(await dialog.findByRole('textbox', { name: words.orders.placeText }), OWN);
    expect(give().hasAttribute('disabled')).toBe(false);
  });

  it('leads with the customer’s usual address for a person who only sees orders and is named to give them', async () => {
    // the department gives the right to change orders too, so it is taken off the person
    office.permissions = { ...rights, 'customers.canView': false, 'orders.canEdit': false };
    atWidth('wide');
    const second = newId();
    const known = usualCompany(
      andRecord(knowing(OWN, [{ id: second, address: SECOND }], '', 'confirmed'), (extra) => ({
        ...extra,
        usualPlace: second,
      })),
    );
    openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      plain: true,
      override: (spied, original, device) => {
        known(spied, original);
        void byRoot(device, () =>
          original.savePresses({
            presses: { 'request/waiting': { departments: [], people: [office.id], without: [] } },
            version: null,
          }),
        );
      },
    });
    await user.click(await screen.findByRole('button', { name: words.orders.sendAgain }));
    const dialog = within(await screen.findByRole('dialog'));

    expect(
      await dialog.findByRole('radio', { name: (name) => name.startsWith(SECOND) }),
    ).toBeTruthy();
    expect(
      dialog
        .getByRole('radio', { name: (name) => name.startsWith(SECOND) })
        .getAttribute('aria-checked'),
    ).toBe('true');
  });
});
