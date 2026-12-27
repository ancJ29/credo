import { type CustomerDoc, isWalkIn } from '@credo/shared';
import { DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import type { Api } from '../../api';
import { DICTIONARIES } from '../../i18n';
import { newId } from '../../ids';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
if (isWalkIn(draft.customer)) throw new Error('a walk-in buyer');
const customerId = draft.customer.id;
const OWN = String(draft.customer.extra['address']);
const DEPOT = 'Nhà xe Kim Long, Bến xe An Sương';
const DEPOT_ID = newId();

beforeEach(() => hideByWidthNow());

/** The draft's customer holding one other address, named as their usual one. */
const holding = (spied: Spied, original: Api) =>
  spied.customersCopy.mockImplementation(async (version) => {
    const read = await original.customersCopy(version);
    if (!read.changed) return read;
    const records = read.data.records.map((doc: CustomerDoc) =>
      doc.record.id === customerId
        ? {
            ...doc,
            record: {
              ...doc.record,
              extra: {
                ...doc.record.extra,
                addresses: [{ id: DEPOT_ID, address: DEPOT }],
                usualPlace: DEPOT_ID,
              },
            },
          }
        : doc,
    );
    return { ...read, data: { ...read.data, records } };
  });

const give = async (override: (spied: Spied, original: Api) => void) => {
  atWidth('wide');
  openApp(`/orders/${draft.id}`, { as: LAN, language: 'vi', confirmed: true, override });
  await user.click(await screen.findByRole('button', { name: words.orders.confirm }));
  return within(await screen.findByRole('dialog'));
};

const card = (dialog: ReturnType<typeof within>, text: string) =>
  dialog.findByRole('radio', { name: (name: string) => name.startsWith(text) });

describe('a usual delivery address where the company has not turned it on', () => {
  it('opens the give as it always did, the order’s own address first and chosen, though an id is stored', async () => {
    const dialog = await give(holding);
    const own = await card(dialog, OWN);
    await card(dialog, DEPOT);
    const radios = dialog.getAllByRole('radio');
    expect(radios[0]).toBe(own);
    expect(own.getAttribute('aria-checked')).toBe('true');
  });

  it('draws no grey line and no tick on the customer’s page, and a save keeps the stored id', async () => {
    atWidth('wide');
    const { api } = openApp(`/customers/${customerId}`, { language: 'vi', override: holding });
    await screen.findByText(DEPOT);
    expect(screen.queryByText(words.places.usual)).toBeNull();
    await user.click(screen.getByRole('button', { name: words.person.edit }));
    await waitFor(() => expect(screen.getByDisplayValue(DEPOT)).toBeTruthy());
    expect(screen.queryByRole('checkbox', { name: words.places.usual })).toBeNull();
    await user.type(screen.getByRole('textbox', { name: words.lists.customers.note }), 'x');
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    await waitFor(() => expect(api.saveCustomer).toHaveBeenCalled());
    expect(api.saveCustomer.mock.calls[0][1].extra).toMatchObject({ usualPlace: DEPOT_ID });
  });
});
