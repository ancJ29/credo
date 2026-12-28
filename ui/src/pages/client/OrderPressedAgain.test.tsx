import { madeOn } from '@credo/shared';
import { DEMO_CUSTOMERS, DEMO_PRODUCTS } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { choose, named } from '../../../tests/choose';
import { openApp } from '../../../tests/open';
import { SLOW } from '../../../tests/wait';
import { atWidth } from '../../../tests/width';
import type { Api } from '../../api';
import type { KeyValue } from '../../copies';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;

function memory(): KeyValue & { held: Map<string, string> } {
  const held = new Map<string, string>();
  return {
    held,
    get: (key) => Promise.resolve(held.get(key)),
    set: (key, value) => Promise.resolve(held.set(key, value)),
    del: (key) => Promise.resolve(held.delete(key)),
    keys: () => Promise.resolve([...held.keys()]),
  };
}

const customerBox = () =>
  screen.findByRole<HTMLInputElement>(
    'combobox',
    { name: new RegExp(`^${words.orders.customer}`) },
    SLOW,
  );
const save = () => screen.getByRole<HTMLButtonElement>('button', { name: words.orders.saveDraft });

describe('a new order pressed, its answer lost, the page loaded again and pressed again', () => {
  it('is one order, under one id, and leaves nothing on the device', async () => {
    const user = userEvent.setup({ delay: null });
    const kv = memory();
    atWidth('wide');
    let held: Api['createOrder'] | undefined;
    const first = openApp('/orders/new', {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: kv,
      // The order is saved, and its answer never arrives.
      override: (api, original) => {
        held = (request) => original.createOrder(request);
        api.createOrder.mockImplementation(async (request) => {
          await held!(request);
          throw new Error('lost');
        });
      },
    });
    await choose(user, await customerBox(), named(DEMO_CUSTOMERS[0].name));
    await user.click(screen.getByRole('combobox', { name: words.orders.product }));
    const list = await screen.findByRole('listbox');
    await user.click(await within(list).findByText(DEMO_PRODUCTS[0].name, {}, SLOW));
    await user.click(save());
    await screen.findByText(words.orders.saveFailed, {}, SLOW);
    const [key] = [...kv.held.keys()];
    const form = key.split('|').at(-1)!;
    const id = first.api.createOrder.mock.calls[0][0].id;
    expect(id.endsWith(form)).toBe(true);
    first.unmount();

    const again = openApp(`/orders/new?typed=${form}`, {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: kv,
      // the same back end as before
      override: (api) => api.createOrder.mockImplementation(held!),
    });
    expect((await customerBox()).value).toBe(DEMO_CUSTOMERS[0].name);
    await user.click(save());
    await waitFor(() => expect(kv.held.size).toBe(0), SLOW);
    expect(again.api.createOrder.mock.calls.map(([request]) => request.id)).toEqual([id]);
    const read = await first.api.ordersCopy(madeOn(id)!, '');
    expect(read.changed && read.data.records.filter(({ record }) => record.id === id)).toHaveLength(
      1,
    );
  });

  it('says it was saved before where the second press holds something else', async () => {
    const user = userEvent.setup({ delay: null });
    const kv = memory();
    atWidth('wide');
    let held: Api['createOrder'] | undefined;
    const first = openApp('/orders/new', {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: kv,
      // The order is saved, and its answer never arrives.
      override: (api, original) => {
        held = (request) => original.createOrder(request);
        api.createOrder.mockImplementation(async (request) => {
          await held!(request);
          throw new Error('lost');
        });
      },
    });
    await choose(user, await customerBox(), named(DEMO_CUSTOMERS[0].name));
    await user.click(screen.getByRole('combobox', { name: words.orders.product }));
    const list = await screen.findByRole('listbox');
    await user.click(await within(list).findByText(DEMO_PRODUCTS[0].name, {}, SLOW));
    await user.click(save());
    await screen.findByText(words.orders.saveFailed, {}, SLOW);
    const [key] = [...kv.held.keys()];
    const form = key.split('|').at(-1)!;
    const id = first.api.createOrder.mock.calls[0][0].id;
    expect(id.endsWith(form)).toBe(true);
    first.unmount();

    const again = openApp(`/orders/new?typed=${form}`, {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: kv,
      // the same back end as before
      override: (api) => {
        api.createOrder.mockImplementation(held!);
        api.ordersCopy.mockImplementation((day, version) => first.api.ordersCopy(day, version));
      },
    });
    expect((await customerBox()).value).toBe(DEMO_CUSTOMERS[0].name);
    await user.type(screen.getByRole('textbox', { name: words.orders.note }), 'Gọi trước');
    await user.click(save());
    expect(await screen.findByText(words.parts.savedBefore, {}, SLOW)).toBeTruthy();
    expect(again.api.createOrder).toHaveBeenCalledOnce();
  });
});
