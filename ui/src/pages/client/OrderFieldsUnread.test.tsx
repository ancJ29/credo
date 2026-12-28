import { DEMO_CUSTOMERS, DEMO_ORDERS, DEMO_PRODUCTS, DEMO_TODAY } from '@credo/shared/demo';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { choose, named } from '../../../tests/choose';
import { openApp, type Spied } from '../../../tests/open';
import { SLOW } from '../../../tests/wait';
import { atWidth } from '../../../tests/width';
import { online } from '../../../tests/network';
import { useNavigate } from 'react-router';
import { type Api, ApiError } from '../../api';
import type { KeyValue } from '../../copies';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;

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

const field = (key: string, label: string) => ({
  key,
  label: { vi: label, en: label },
  kind: 'words' as 'words' | 'text',
  options: [],
  inList: false,
});

/** Orders have a field of the company's own, and every product two sizes picked on an order. */
const sized = (api: Spied, original: Api) => {
  api.listFieldsCopy.mockImplementation(async (version) => {
    const read = await original.listFieldsCopy(version);
    if (read.changed) {
      read.data.orders = [{ ...field('po', 'Số PO'), kind: 'text' }];
      read.data.products = [{ ...field('size', 'Size'), pickedOnOrder: true }];
    }
    return read;
  });
  api.productsCopy.mockImplementation(async (version) => {
    const read = await original.productsCopy(version);
    if (read.changed)
      for (const { record } of read.data.records) record.extra = { size: ['M', 'L'] };
    return read;
  });
};

/** The same company, the read of its fields failing until `back`. */
const unread = () => {
  const fields = { failing: true };
  return {
    fields,
    override: (api: Spied, original: Api) => {
      sized(api, original);
      const read = api.listFieldsCopy.getMockImplementation()!;
      api.listFieldsCopy.mockImplementation(async (version) => {
        if (fields.failing) throw new ApiError(500);
        return read(version);
      });
    },
  };
};

/** The way to another page of the same session, what was read kept. */
function Go({ to }: { to: string }) {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => void navigate(to)}>
      go {to}
    </button>
  );
}

const open = (
  path: string,
  kv: KeyValue,
  override: (api: Spied, original: Api) => void,
  ways: string[] = [],
) => {
  atWidth('wide');
  return openApp(path, {
    as: 'EMP-0001',
    language: 'vi',
    plain: true,
    heldStore: kv,
    override,
    beside: ways.map((to) => <Go key={to} to={to} />),
  });
};
const go = (to: string) => user.click(screen.getByText(`go ${to}`));
const retry = () => screen.findByText(words.common.retry, {}, { timeout: 4000 });
const customerBox = () =>
  screen.queryByRole<HTMLInputElement>('combobox', {
    name: new RegExp(`^${words.orders.customer}`),
  });
const noteBox = () =>
  screen.queryByRole<HTMLTextAreaElement>('textbox', { name: words.orders.note });
const po = () => screen.findByRole<HTMLInputElement>('textbox', { name: 'Số PO' }, SLOW);

describe('the company’s fields could not be read', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => {
    vi.useRealTimers();
    online(true);
  });

  it('draws no form over an unsaved order until they are, which then comes back whole', async () => {
    const kv = memory();
    const first = open('/orders/new', kv, sized);
    await choose(
      user,
      await screen.findByRole('combobox', { name: /^Khách hàng/ }, SLOW),
      named(DEMO_CUSTOMERS[0].name),
    );
    await choose(
      user,
      await screen.findByRole('combobox', { name: words.orders.product }),
      named(DEMO_PRODUCTS[0].name),
    );
    const grid = within(await screen.findByRole('dialog'));
    await user.type(grid.getByLabelText('M'), '2');
    await user.click(grid.getByRole('button', { name: /^Thêm vào đơn/ }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), SLOW);
    await user.type(await po(), 'A7');
    await waitFor(() => expect([...kv.held.values()].join()).toContain('A7'));
    const before = [...kv.held.values()].join();
    const form = [...kv.held.keys()][0].split('|').at(-1)!;
    first.unmount();

    const { fields, override } = unread();
    open(`/orders/new?typed=${form}`, kv, override);
    const again = await retry();
    expect(customerBox()).toBeNull();
    expect([...kv.held.values()].join()).toBe(before);

    fields.failing = false;
    await user.click(again);
    expect((await po()).value).toBe('A7');
    expect(document.body.textContent).toContain('Size: M\u00a02');
  });

  it('draws no form over it with no line either, the lists read before the line went', async () => {
    const kv = memory();
    const first = open('/orders/new', kv, sized);
    await choose(
      user,
      await screen.findByRole('combobox', { name: /^Khách hàng/ }, SLOW),
      named(DEMO_CUSTOMERS[0].name),
    );
    await choose(
      user,
      await screen.findByRole('combobox', { name: words.orders.product }),
      named(DEMO_PRODUCTS[0].name),
    );
    const grid = within(await screen.findByRole('dialog'));
    await user.type(grid.getByLabelText('M'), '2');
    await user.click(grid.getByRole('button', { name: /^Thêm vào đơn/ }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), SLOW);
    await waitFor(() => expect([...kv.held.values()].join()).toContain('cells'));
    const before = [...kv.held.values()].join();
    const way = `/orders/new?typed=${[...kv.held.keys()][0].split('|').at(-1)!}`;
    first.unmount();

    const second = open('/customers', kv, unread().override, ['/products', way]);
    await waitFor(() => expect(second.api.customersCopy).toHaveBeenCalled(), SLOW);
    await screen.findByText(DEMO_CUSTOMERS[0].name, {}, SLOW);
    await go('/products');
    await screen.findByText(DEMO_PRODUCTS[0].name, {}, SLOW);
    online(false);
    await go(way);
    expect(await retry()).toBeTruthy();
    expect(customerBox()).toBeNull();
    expect([...kv.held.values()].join()).toBe(before);
  });

  it('draws no copy of an order either', async () => {
    const drawn = open(`/orders/new?copy=${draft.id}`, memory(), unread().override);
    expect(await retry()).toBeTruthy();
    expect(drawn.api.listFieldsCopy).toHaveBeenCalledOnce();
    expect(customerBox()).toBeNull();
  });

  it('draws no draft whose edit came back from the device', async () => {
    const kv = memory();
    const first = open(`/orders/${draft.id}`, kv, sized);
    await user.type(
      await screen.findByRole('textbox', { name: words.orders.note }, SLOW),
      'của tôi',
    );
    await waitFor(() => expect(kv.held.size).toBe(1), SLOW);
    first.unmount();

    open(`/orders/${draft.id}`, kv, unread().override);
    expect(await retry()).toBeTruthy();
    expect(noteBox()).toBeNull();
  });

  /** The clock moved on, far enough for a read that asks itself again to have done so many times. */
  const settled = () => act(() => vi.advanceTimersByTimeAsync(1000));

  it.each(['wide', 'phone'] as const)(
    'asks for them once and draws a new, empty order without them, %s; opened again it asks again',
    async (width) => {
      atWidth(width);
      const drawn = openApp('/orders/new', {
        as: 'EMP-0001',
        language: 'vi',
        override: unread().override,
        beside: ['/customers', '/orders/new'].map((to) => <Go key={to} to={to} />),
      });
      const reads = () => drawn.api.listFieldsCopy.mock.calls.length;
      await screen.findByRole('switch', { name: words.orders.walkIn }, SLOW);
      await settled();
      expect(reads()).toBe(1);
      expect(screen.queryByText('Số PO')).toBeNull();

      await go('/customers');
      await screen.findByText(DEMO_CUSTOMERS[0].name, {}, SLOW);
      await settled();
      expect(reads()).toBe(2);
      await go('/orders/new');
      await screen.findByRole('switch', { name: words.orders.walkIn }, SLOW);
      await settled();
      expect(reads()).toBe(3);
    },
  );

  it('asks for them once over a draft, whose form comes too', async () => {
    const drawn = open(`/orders/${draft.id}`, memory(), unread().override);
    await screen.findByRole('textbox', { name: words.orders.note }, SLOW);
    await settled();
    expect(drawn.api.listFieldsCopy).toHaveBeenCalledOnce();
  });
});
