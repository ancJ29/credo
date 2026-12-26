import { type CustomerDoc, isWalkIn, type OrderDoc } from '@credo/shared';
import { DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { choose, named } from '../../../tests/choose';
import { openApp, person, type Spied } from '../../../tests/open';
import { changeOrders } from '../../../tests/orders';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import type { Api } from '../../api';
import { DICTIONARIES } from '../../i18n';
import { newId } from '../../ids';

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
