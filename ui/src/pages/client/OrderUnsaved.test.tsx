import { DEMO_CUSTOMERS, DEMO_PRODUCTS } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { choose, named } from '../../../tests/choose';
import { openApp } from '../../../tests/open';
import { SLOW } from '../../../tests/wait';
import type { KeyValue } from '../../copies';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const customer = DEMO_CUSTOMERS[0]!;
const product = DEMO_PRODUCTS[0]!;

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

const press = async (name: string) => user.click(await screen.findByRole('button', { name }, SLOW));
const customerBox = () =>
  screen.findByRole<HTMLInputElement>('combobox', { name: words.orders.customer }, SLOW);
const noteBox = () =>
  screen.findByRole<HTMLTextAreaElement>('textbox', { name: words.orders.note }, SLOW);

describe('a new order typed and not saved', () => {
  it('comes back after "Hủy", is offered on the next new order, and goes only once "Bỏ" is confirmed', async () => {
    const kv = memory();
    const open = () =>
      openApp('/orders/new', { as: 'EMP-0001', language: 'vi', plain: true, heldStore: kv });
    const first = open();
    await choose(user, await customerBox(), named(customer.name));
    await choose(
      user,
      screen.getByRole('combobox', { name: words.orders.product }),
      named(product.name),
    );
    await user.click(screen.getByRole('button', { name: words.orders.addLine }));
    await waitFor(() => expect(kv.held.size).toBe(1), SLOW);

    await press(words.parts.cancel);
    await screen.findByText(words.orders.letGoDone, {}, SLOW);
    await waitFor(() => expect(kv.held.size).toBe(0));
    await press(words.orders.letGoBack);
    await waitFor(async () => expect((await customerBox()).value).toBe(customer.name), SLOW);
    expect(kv.held.size).toBe(1);
    first.unmount();

    // a second new order: the first is offered, with its customer and how many lines it holds
    const second = open();
    await screen.findByText(words.orders.unsaved, {}, SLOW);
    expect(screen.getAllByText(customer.name, { exact: false }).length).toBeGreaterThan(0);
    expect(
      screen.getByText(new RegExp(`^${words.orders.linesCountOne.replace('{{count}}', '1')}`)),
    ).toBeTruthy();
    await user.type(await noteBox(), 'ghi tạm');
    await waitFor(() => expect(kv.held.size).toBe(2), SLOW);
    second.unmount();

    // two are one fold; the one with nobody chosen says so
    open();
    await press(words.orders.unsavedMany.replace('{{count}}', '2'));
    expect(screen.getByText(words.orders.unsavedNobody)).toBeTruthy();
    const nobody = async () =>
      (await screen.findAllByRole('button', { name: words.orders.letGo }, SLOW))[0]!;
    const asked = () =>
      screen.findByRole(
        'dialog',
        { name: new RegExp(`^${words.orders.letGoAsk.replace('?', '\\?')}`) },
        SLOW,
      );
    await user.click(await nobody());
    await user.click(within(await asked()).getByRole('button', { name: words.parts.cancel }));
    expect(kv.held.size).toBe(2);
    await user.click(await nobody());
    await user.click(within(await asked()).getByRole('button', { name: words.orders.letGo }));
    await waitFor(() => expect(kv.held.size).toBe(1), SLOW);
    expect(screen.queryByText(words.orders.unsavedNobody)).toBeNull();

    const goOn = await screen.findByRole('link', { name: words.orders.goOn }, SLOW);
    await user.click(goOn);
    await waitFor(async () => expect((await customerBox()).value).toBe(customer.name), SLOW);
    expect(screen.getAllByText(product.name, { exact: false }).length).toBeGreaterThan(0);
  });
});
