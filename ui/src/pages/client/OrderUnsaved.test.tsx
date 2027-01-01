import { addDays, isWalkIn, WRONG_DATE } from '@credo/shared';
import { DEMO_CUSTOMERS, DEMO_ORDERS, DEMO_PRODUCTS, DEMO_TODAY } from '@credo/shared/demo';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useNavigate } from 'react-router';
import { describe, expect, it } from 'vitest';
import { choose, named } from '../../../tests/choose';
import { openApp } from '../../../tests/open';
import { pickRow, pressBox } from '../../../tests/pickSheet';
import { SLOW } from '../../../tests/wait';
import { atWidth } from '../../../tests/width';
import { ApiError } from '../../api';
import type { KeyValue } from '../../copies';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const customer = DEMO_CUSTOMERS[0];
const product = DEMO_PRODUCTS[0];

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
  it('on a phone too the list says it was let go, with the press that brings it back', async () => {
    atWidth('phone');
    const kv = memory();
    openApp('/orders/new', { as: 'EMP-0001', language: 'vi', plain: true, heldStore: kv });
    await pickRow(user, words.orders.customer, named(customer.name));
    await waitFor(() => expect(kv.held.size).toBe(1), SLOW);

    await press(words.parts.cancel);
    await screen.findByText(words.orders.letGoDone, {}, SLOW);
    await press(words.orders.letGoBack);
    expect((await pressBox(words.orders.customer)).textContent).toContain(customer.name);
  });

  it('leaves at "Hủy" with nothing said where nothing was typed', async () => {
    atWidth('phone');
    openApp('/orders/new', { as: 'EMP-0001', language: 'vi', plain: true, heldStore: memory() });
    await pressBox(words.orders.customer);
    await user.click(screen.getByText(words.parts.cancel));
    await screen.findByRole('heading', { level: 2, name: words.nav.orders }, SLOW);
    expect(screen.queryByText(words.orders.letGoDone)).toBeNull();
  });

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
      (await screen.findAllByRole('button', { name: words.orders.letGo }, SLOW))[0];
    const asked = () =>
      screen.findByRole(
        'dialog',
        { name: new RegExp(`^${words.orders.letGoAsk.replace('?', '\\?')}`) },
        SLOW,
      );
    await user.click(await nobody());
    await user.click(within(await asked()).getByRole('button', { name: words.parts.cancel }));
    expect(kv.held.size).toBe(2);
    // Escape keeps it too
    await user.click(await nobody());
    await asked();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), SLOW);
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

describe('a kept order and a copy', () => {
  const source = DEMO_ORDERS.find(
    (one) => one.day === DEMO_TODAY && !isWalkIn(one.customer) && one.lines.length > 1,
  )!;
  const open = (path: string, kv: KeyValue) => {
    atWidth('wide');
    return openApp(path, { as: 'EMP-0001', language: 'vi', heldStore: kv });
  };
  /** A new order typed and left: what the device then holds of it, by its key. */
  const keptOne = async (kv: ReturnType<typeof memory>) => {
    const drawn = open('/orders/new', kv);
    await user.type(await noteBox(), 'giữ lại');
    await waitFor(() => expect(kv.held.size).toBe(1), SLOW);
    drawn.unmount();
    return [...kv.held][0];
  };
  const copied = () =>
    screen.findByText(words.orders.copiedFrom.replace('{{number}}', source.number), {}, SLOW);

  it('is not offered on the copy, before or after the copy is typed in and come back to', async () => {
    const kv = memory();
    const [key] = await keptOne(kv);
    const copy = open(`/orders/new?copy=${source.id}`, kv);
    await copied();
    await user.type(await noteBox(), 'bản sao');
    await waitFor(() => expect(kv.held.size).toBe(2), SLOW);
    expect(screen.queryByText(words.orders.unsaved)).toBeNull();
    copy.unmount();

    const id = [...kv.held.keys()]
      .find((one) => one !== key)!
      .split('|')
      .at(-1)!;
    open(`/orders/new?copy=${source.id}&typed=${id}`, kv);
    await copied();
    await waitFor(async () => expect((await noteBox()).value).toContain('bản sao'), SLOW);
    expect(screen.queryByText(words.orders.unsaved)).toBeNull();
    expect(screen.queryByText(words.orders.unsavedMany.replace('{{count}}', '2'))).toBeNull();
  });

  it('stays as it was through a copy typed in, saved and left, and a new order still offers it', async () => {
    const kv = memory();
    const [key, text] = await keptOne(kv);
    const copy = open(`/orders/new?copy=${source.id}`, kv);
    await copied();
    await user.type(await noteBox(), 'bản sao');
    await waitFor(() => expect(kv.held.size).toBe(2), SLOW);
    await press(words.orders.saveDraft);
    await waitFor(() => expect(copy.api.createOrder).toHaveBeenCalledOnce(), SLOW);
    await waitFor(() => expect(kv.held.size).toBe(1), SLOW);
    expect(kv.held.get(key)).toBe(text);
    copy.unmount();

    open('/orders/new', kv);
    await screen.findByText(words.orders.unsaved, {}, SLOW);
  });
});

/** The orders' list reached again with the address's state still naming an order let go, as after a reload. */
function Again() {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => void navigate('/orders', { state: { dropped: 'gone' } })}>
      again
    </button>
  );
}

describe('the orders’ list after a reload that forgot what was let go', () => {
  it('offers nothing back', async () => {
    openApp('/orders', {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: memory(),
      beside: <Again />,
    });
    await user.click(screen.getByRole('button', { name: 'again' }));
    await screen.findByRole('heading', { level: 2, name: words.nav.orders }, SLOW);
    expect(screen.queryByText(words.orders.letGoDone)).toBeNull();
  });
});

describe('what a new order keeps on the device', () => {
  const open = (kv: KeyValue, options: Parameters<typeof openApp>[1] = {}) =>
    openApp('/orders/new', {
      as: 'EMP-0001',
      language: 'vi',
      plain: true,
      heldStore: kv,
      ...options,
    });
  const fill = async () => {
    await choose(user, await customerBox(), named(customer.name));
    await choose(
      user,
      screen.getByRole('combobox', { name: words.orders.product }),
      named(product.name),
    );
    await user.click(screen.getByRole('button', { name: words.orders.addLine }));
  };

  it('is kept under the new session a QR link of the person’s own gave, before the app has asked who they are', async () => {
    const kv = memory();
    const { device } = openApp(`/?qr=${DEMO_CUSTOMERS[0].id}.${'a'.repeat(32)}`, {
      language: 'vi',
      plain: true,
      heldStore: kv,
      override: (spied, original) => {
        spied.signInQr.mockImplementation(async () => {
          const { user: same } = await original.me();
          return { authId: 'fake.session-again', expiresAt: 1, user: same };
        });
      },
    });
    await waitFor(() => expect(device.authId()).toBe('fake.session-again'), SLOW);
    await user.click((await screen.findAllByRole('link', { name: words.nav.orders }, SLOW))[0]);
    await user.click((await screen.findAllByRole('link', { name: words.orders.new }, SLOW))[0]);
    await user.type(await noteBox(), 'gọi trước');
    await waitFor(() => expect([...kv.held.values()].join()).toContain('gọi trước'), SLOW);
  });

  it('comes back with what the lists no longer hold left out and said, the rest as typed', async () => {
    const kv = memory();
    const first = open(kv);
    await fill();
    await user.type(await noteBox(), 'ghi tạm');
    await user.type(screen.getByLabelText(words.orders.quantity), '7');
    await waitFor(() => expect(kv.held.size).toBe(1), SLOW);
    first.unmount();
    const id = [...kv.held.keys()][0].split('|').at(-1)!;

    openApp(`/orders/new?typed=${id}`, {
      as: 'EMP-0001',
      language: 'vi',
      plain: true,
      heldStore: kv,
      override: (spied, original) => {
        spied.customersCopy.mockImplementation(async (version) => {
          const read = await original.customersCopy(version);
          if (!read.changed) return read;
          const records = read.data.records.filter(({ record }) => record.id !== customer.id);
          return { ...read, data: { ...read.data, records } };
        });
        spied.productsCopy.mockImplementation(async (version) => {
          const read = await original.productsCopy(version);
          if (!read.changed) return read;
          const records = read.data.records.filter(({ record }) => record.id !== product.id);
          return { ...read, data: { ...read.data, records } };
        });
      },
    });
    expect(await screen.findByText(words.orders.customerLost, {}, SLOW)).toBeTruthy();
    expect(screen.getByText(words.orders.copyLeftOut.replace('{{count}}', '1'))).toBeTruthy();
    expect((await customerBox()).value).toBe('');
    expect((await noteBox()).value).toBe('ghi tạm');
    expect(screen.getByLabelText<HTMLInputElement>(words.orders.quantity).value).toBe('7');
  });

  it('keeps an order of which only "Đơn gấp" is left, loaded again', async () => {
    const kv = memory();
    const first = open(kv);
    await user.type(await screen.findByRole('textbox', { name: words.orders.note }, SLOW), 'x');
    await user.click(screen.getByRole('switch', { name: words.orders.urgentSwitch }));
    await waitFor(() => expect(kv.held.size).toBe(1), SLOW);
    const id = [...kv.held.keys()][0].split('|').at(-1)!;
    first.unmount();

    const again = openApp(`/orders/new?typed=${id}`, {
      as: 'EMP-0001',
      language: 'vi',
      plain: true,
      heldStore: kv,
    });
    await user.clear(await screen.findByRole('textbox', { name: words.orders.note }, SLOW));
    expect(
      screen
        .getByRole('switch', { name: words.orders.urgentSwitch })
        .getAttribute('aria-checked') ??
        String(
          screen.getByRole<HTMLInputElement>('switch', { name: words.orders.urgentSwitch }).checked,
        ),
    ).toBe('true');
    expect(kv.held.size).toBe(1);
    again.unmount();
  });

  it('writes nothing again where a save let go by "Hủy" is refused afterwards', async () => {
    const kv = memory();
    let refuse!: () => void;
    const drawn = open(kv, {
      override: (spied) =>
        spied.createOrder.mockImplementation(
          () =>
            new Promise((_done, fail) => {
              refuse = () => fail(new ApiError(400, false, null, null));
            }),
        ),
    });
    await fill();
    await waitFor(() => expect(kv.held.size).toBe(1), SLOW);
    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce(), SLOW);
    await user.click(screen.getByRole('button', { name: words.parts.cancel }));
    await waitFor(() => expect(kv.held.size).toBe(0), SLOW);
    // the refusal and what follows it run out inside the act
    await act(async () => {
      refuse();
      await Promise.resolve();
    });
    expect(kv.held.size).toBe(0);
  });

  it('is offered under a walk-in buyer’s typed name', async () => {
    const kv = memory();
    const first = open(kv);
    await user.click(await screen.findByRole('switch', { name: words.orders.walkIn }, SLOW));
    await user.type(
      screen.getByRole('textbox', { name: new RegExp(`^${words.orders.walkInName}`) }),
      'Anh Ba',
    );
    await waitFor(() => expect(kv.held.size).toBe(1), SLOW);
    first.unmount();
    open(kv);
    expect(await screen.findByText('Anh Ba', {}, SLOW)).toBeTruthy();
  });

  it('is offered with nobody chosen where a walk-in buyer gave a phone alone and the company takes no unnamed one', async () => {
    const kv = memory();
    const first = open(kv);
    await user.click(await screen.findByRole('switch', { name: words.orders.walkIn }, SLOW));
    await user.type(
      screen.getByRole('textbox', { name: new RegExp(`^${words.lists.columns.phone}`) }),
      '0903111001',
    );
    await waitFor(() => expect(kv.held.size).toBe(1), SLOW);
    first.unmount();
    open(kv);
    expect(await screen.findByText(words.orders.unsavedNobody, {}, SLOW)).toBeTruthy();
  });

  it('leaves the device once everything typed is taken out again', async () => {
    const kv = memory();
    open(kv);
    await user.type(await noteBox(), 'ghi');
    await waitFor(() => expect(kv.held.size).toBe(1), SLOW);
    await user.clear(await noteBox());
    await waitFor(() => expect(kv.held.size).toBe(0), SLOW);
  });

  it('presses again with a new id an order whose id, kept from an earlier day, is refused for its date', async () => {
    let today = DEMO_TODAY;
    const drawn = open(memory(), {
      today: () => today,
      override: (spied) =>
        spied.createOrder
          .mockRejectedValueOnce(new ApiError(500))
          .mockRejectedValueOnce(new ApiError(400, false, null, WRONG_DATE)),
    });
    await fill();
    await press(words.orders.saveDraft);
    await screen.findByText(words.orders.saveFailed, {}, SLOW);
    today = addDays(DEMO_TODAY, 1);
    await press(words.orders.saveDraft);
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledTimes(3), SLOW);
    const [first, second, third] = drawn.api.createOrder.mock.calls.map(([sent]) => sent.id);
    expect(second).toBe(first);
    expect(third).not.toBe(first);
  });
});
