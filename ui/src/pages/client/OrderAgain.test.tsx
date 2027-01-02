import {
  addDays,
  customerIdOf,
  newFiledId,
  type Order,
  restOf,
  type TenantConfig,
} from '@credo/shared';
import { DEMO_CUSTOMERS, DEMO_ORDERS, DEMO_TODAY, demoId } from '@credo/shared/demo';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { choose, named } from '../../../tests/choose';
import { openApp, type Spied } from '../../../tests/open';
import { menuAct } from '../../../tests/orderMenu';
import { holdOrders, orderDaysRead } from '../../../tests/orders';
import { unhurried } from '../../../tests/taps';
import { SLOW } from '../../../tests/wait';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { type Api, ApiError } from '../../api';
import type { KeyValue } from '../../copies';
import { DICTIONARIES } from '../../i18n';
import type { TypedForm } from '../../typedOrders';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const OFFICE = 'EMP-0001';
const NOTE = 'Gói riêng từng màu';

const base = DEMO_ORDERS.find(
  (one) => customerIdOf(one.customer) !== null && one.lines.length > 1 && one.state === 'fulfilled',
)!;
const customer = DEMO_CUSTOMERS.find((one) => one.id === customerIdOf(base.customer))!;
const TWO = base.lines.slice(0, 2);

/** An order of the customer's, written `back` days ago. */
const past = (back: number, over: Partial<Order> = {}, n = back + 1): Order => {
  const day = addDays(DEMO_TODAY, -back);
  return {
    ...base,
    id: newFiledId('orders', day, demoId(7000 + n)),
    number: `DH-${day.slice(2).replaceAll('-', '')}-${String(n).padStart(3, '0')}`,
    day,
    orderedOn: undefined,
    state: 'fulfilled',
    request: null,
    lines: TWO,
    ...over,
  };
};
const sentLines = (order: Order) =>
  order.lines.map(({ productId, quantity }) => ({ productId, quantity }));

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
/** The one order kept on the device: its form's id and what it holds. */
const keptOf = (kv: ReturnType<typeof memory>) => {
  const [entry] = [...kv.held].filter(([key]) => key.startsWith('typed|'));
  return entry && { id: entry[0].split('|').at(-1)!, typed: JSON.parse(entry[1]) as TypedForm };
};

const BOTH = { orderAgain: true, deliverTomorrow: true } satisfies Partial<TenantConfig>;

function open(
  path: string,
  orders: Order[],
  {
    ticks = BOTH,
    kv = memory(),
    more,
  }: {
    ticks?: Partial<TenantConfig>;
    kv?: KeyValue;
    more?: (api: Spied, original: Api) => void;
  } = {},
) {
  return openApp(path, {
    as: OFFICE,
    language: 'vi',
    heldStore: kv,
    override: (api, original) => {
      api.getConfig.mockImplementation(async () => {
        const read = await original.getConfig();
        return { ...read, config: { ...read.config, ...ticks } };
      });
      holdOrders(api, orders);
      more?.(api, original);
    },
  });
}

const lineName = new RegExp(words.orders.lastOrder);
const theLine = () => screen.findByRole('button', { name: lineName }, SLOW);
const noLine = () => expect(screen.queryByRole('button', { name: lineName })).toBeNull();
const from = (order: Order) => words.orders.copiedFrom.replace('{{number}}', order.number);
const noteBox = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: words.orders.note });
const undo = () => screen.queryByRole('button', { name: words.orders.undoDrop });
const press = (name: string) => user.click(screen.getByRole('button', { name }));
const pickCustomer = async () =>
  choose(
    user,
    await screen.findByRole('combobox', { name: new RegExp(`^${words.orders.customer}`) }, SLOW),
    named(customer.name),
  );
const sent = async (api: Spied) => {
  await waitFor(() => expect(api.createOrder).toHaveBeenCalledOnce(), SLOW);
  return api.createOrder.mock.calls[0][0];
};

beforeEach(hideByWidthNow);
afterEach(() => vi.restoreAllMocks());

describe('the last order a new order offers', () => {
  it('is asked a week at a time, as far as the week that holds it', async () => {
    const order = past(12);
    const { api } = open('/orders/new', [order]);
    await pickCustomer();

    expect((await theLine()).textContent).toMatch(/23\/10\/2026|23\/10/);
    expect(orderDaysRead(api)).toEqual(
      Array.from({ length: 15 }, (_, back) => addDays(DEMO_TODAY, 1 - back)),
    );
  });

  it('is never an older one over a day that could not be read', async () => {
    const order = past(12);
    const missing = addDays(DEMO_TODAY, -9);
    const { api } = open('/orders/new', [order], {
      more: (spied) => {
        const read = spied.ordersCopy.getMockImplementation()!;
        spied.ordersCopy.mockImplementation((day, version) =>
          day === missing ? Promise.reject(new ApiError(500)) : read(day, version),
        );
      },
    });
    await pickCustomer();
    await waitFor(() => expect(orderDaysRead(api)).toContain(addDays(DEMO_TODAY, -12)), SLOW);

    await expect(
      screen.findByRole('button', { name: lineName }, { timeout: 1500 }),
    ).rejects.toThrow();
    // nor are the weeks behind it asked
    expect(orderDaysRead(api)).not.toContain(addDays(DEMO_TODAY, -14));
  });

  it('asks nothing for days the app holds', async () => {
    const { api } = open('/orders', [past(1)]);
    await screen.findByText(customer.name, {}, SLOW);
    api.ordersCopy.mockClear();
    await user.click(screen.getByRole('link', { name: words.orders.new }));
    await pickCustomer();

    await theLine();
    expect(api.ordersCopy).not.toHaveBeenCalled();
  });

  it('asks nothing and draws nothing with the setting off', async () => {
    const { api } = open('/orders/new', [past(1)], { ticks: { deliverTomorrow: true } });
    await pickCustomer();
    await screen.findByText(words.orders.deliverOn, {}, SLOW);

    noLine();
    expect(api.ordersCopy).not.toHaveBeenCalled();
  });

  it('is offered only while no product stands in the form', async () => {
    open('/orders/new', [past(1)]);
    await pickCustomer();
    await user.click(await theLine());

    noLine();
    await user.click(undo()!);
    expect(await theLine()).toBeTruthy();
  });
});

describe('the press on the last order', () => {
  /** A company whose orders hold a field of its own. */
  const owned = (api: Spied, original: Api) =>
    api.listFieldsCopy.mockImplementation(async (version) => {
      const read = await original.listFieldsCopy(version);
      if (read.changed)
        read.data.orders = [
          {
            key: 'po',
            label: { vi: 'Số PO', en: 'PO' },
            kind: 'text',
            options: [],
            inList: false,
          },
        ];
      return read;
    });

  it('keeps the day, the urgent mark, the note and the own fields typed, and names the order copied, never its count', async () => {
    const order = past(1, {
      note: 'Màu nào hết thì để đợt sau',
      count: { lines: [] } as never,
      givenUp: [{ ...TWO[0], quantity: 3 }],
    });
    const { api } = open('/orders/new', [order], { more: owned });
    await pickCustomer();
    await user.click(screen.getByRole('switch', { name: words.orders.urgentSwitch }));
    await user.type(noteBox(), NOTE);
    await user.type(screen.getByRole('textbox', { name: 'Số PO' }), 'PO-7');
    await user.click(await theLine());

    expect(screen.getByText(from(order))).toBeTruthy();
    // a note typed already: the old one is not offered
    expect(screen.queryByRole('button', { name: words.orders.oldNoteUse })).toBeNull();
    await press(words.orders.saveDraft);
    const request = await sent(api);
    expect(request).toMatchObject({
      customerId: customer.id,
      copiedFrom: order.id,
      note: NOTE,
      urgent: true,
      extra: { po: 'PO-7' },
      deliverOn: addDays(DEMO_TODAY, 1),
      lines: sentLines(order),
    });
    expect(request).not.toHaveProperty('count');
    expect(request).not.toHaveProperty('givenUp');
  });

  it('copies whole an order delivered in two parts', async () => {
    const order = past(1, {
      state: 'confirmed',
      delivered: [
        {
          id: newFiledId('deliveries', DEMO_TODAY, demoId(1)),
          number: 'PG-1',
          day: DEMO_TODAY,
          lines: [{ ...TWO[0], quantity: 1 }],
        },
      ],
    });
    expect(restOf(order)).not.toEqual(order.lines);
    const { api } = open('/orders/new', [order]);
    await pickCustomer();
    await user.click(await theLine());
    await press(words.orders.saveDraft);

    expect((await sent(api)).lines).toEqual(sentLines(order));
  });

  it('says what was left out', async () => {
    const order = past(1, {
      lines: [...TWO, { ...TWO[0], productId: demoId(1) }],
      message: { photos: ['ph'] },
    });
    open('/orders/new', [order]);
    await pickCustomer();
    await user.click(await theLine());

    expect(
      screen.getByText(words.orders.copyLeftOut.replace('{{count}}', '1'), { exact: false }),
    ).toBeTruthy();
    expect(screen.getByText(words.orders.copyPhotosLeft)).toBeTruthy();
  });

  it('fills the lines where the products’ fields could not be read', async () => {
    const order = past(1);
    const { api } = open('/orders/new', [order], {
      more: (spied) => spied.listFieldsCopy.mockRejectedValue(new ApiError(500)),
    });
    await pickCustomer();
    await user.click(await theLine());
    await press(words.orders.saveDraft);

    expect((await sent(api)).lines).toEqual(sentLines(order));
  });
});

describe('the copied order and the old note, kept on the device', () => {
  const order = past(1, { note: NOTE });
  const filled = async (kv: ReturnType<typeof memory>) => {
    open('/orders/new', [order], { kv });
    await pickCustomer();
    await user.click(await theLine());
    await waitFor(() => expect(keptOf(kv)?.typed.copy?.id).toBe(order.id), SLOW);
  };
  const stillHeld = async () => {
    expect(await screen.findByText(from(order), {}, SLOW)).toBeTruthy();
    expect(noteBox().value).toBe('');
    expect(screen.getByText(words.orders.oldNote.replace('{{note}}', NOTE))).toBeTruthy();
    expect(undo()).toBeNull();
  };

  it('come back after a reload and after “Nhập lại”, and the note comes in at a press', async () => {
    const kv = memory();
    await filled(kv);
    expect(undo()).toBeTruthy();
    cleanup();

    open(`/orders/new?typed=${keptOf(kv).id}`, [order], { kv });
    await stillHeld();
    await user.click(screen.getByRole('button', { name: words.parts.cancel }));
    await user.click(await screen.findByRole('button', { name: words.orders.letGoBack }, SLOW));
    await stillHeld();

    await press(words.orders.oldNoteUse);
    expect(noteBox().value).toBe(NOTE);
    expect(screen.queryByRole('button', { name: words.orders.oldNoteUse })).toBeNull();
    await waitFor(() => expect(keptOf(kv)?.typed.boxes.note).toBe(NOTE));
  });

  it('leave neither on the device once “Hoàn tác” is pressed', async () => {
    const kv = memory();
    await filled(kv);
    await user.click(undo()!);

    expect(screen.queryByText(from(order))).toBeNull();
    expect(screen.queryByRole('button', { name: words.orders.oldNoteUse })).toBeNull();
    expect(noteBox().value).toBe('');
    await waitFor(() => expect(keptOf(kv)?.typed.boxes.lines).toEqual([]));
    expect(keptOf(kv).typed.copy).toBeUndefined();
    expect(keptOf(kv).typed.boxes.note).toBe('');
  });

  it('is no longer undone once a figure is changed', async () => {
    await filled(memory());
    await press(words.orders.removeLine.replace('{{name}}', order.lines[0].name));

    expect(undo()).toBeNull();
    expect(screen.getByText(from(order))).toBeTruthy();
  });
});

describe('a copy made from an order’s page on a phone', () => {
  const order = past(1, { note: NOTE, state: 'confirmed' });
  const copyIt = async (ticks: Partial<TenantConfig>) => {
    atWidth('phone');
    // the presses after the menu's are no second tap of it
    unhurried();
    open(`/orders/${order.id}`, [order], { ticks });
    await user.click((await menuAct(user, words.orders.copy))!);
    return screen.findByText(new RegExp(`^Bước \\d/2`), {}, SLOW);
  };

  it.each<[string, Partial<TenantConfig>, number, string]>([
    ['the setting off', { deliverTomorrow: true }, 1, NOTE],
    ['no day filled', { orderAgain: true }, 1, ''],
    ['both on', BOTH, 2, ''],
  ])('with %s, opens at the step and with the note that says', async (_case, ticks, step, note) => {
    const head = await copyIt(ticks);

    expect(head.textContent).toContain(`Bước ${step}/2`);
    if (step === 1) await press(words.orders.stepNext);
    await screen.findByRole('button', { name: words.orders.saveDraft }, SLOW);
    expect(
      screen.queryByRole<HTMLTextAreaElement>('textbox', { name: words.orders.note })?.value ?? '',
    ).toBe(note);
    // the old note waits for a press only where the company offers the last order
    expect(screen.queryByRole('button', { name: words.orders.oldNoteUse }) !== null).toBe(
      ticks.orderAgain === true,
    );
    // and the order copied is said above the products there, by the form's own line
    expect(screen.queryByText(from(order)) !== null).toBe(ticks.orderAgain === true);
  });
});

describe('a double tap on “Sao chép đơn” on a phone', () => {
  /** A finger's tap at its time: the place is the same for each, as the press under it is. */
  const tap = (target: Element, at: number) => {
    const event = new MouseEvent('click', { bubbles: true, clientX: 180, clientY: 760, detail: 1 });
    Object.defineProperty(event, 'timeStamp', { value: at });
    fireEvent(target, event);
  };
  /** The half second a second tap is held off runs on the taps' own times: the test's machine may be slower. */
  const heldUntilTapped = () => {
    const real = window.setTimeout.bind(window);
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((run: () => void, ms?: number) =>
      ms === 500 ? 0 : real(run, ms)) as typeof setTimeout);
  };

  it.each<[string, Order, () => Promise<Element>]>([
    ['at the foot', past(1), () => screen.findByRole('button', { name: words.orders.copy }, SLOW)],
    [
      'in “⋯”',
      past(1, { state: 'confirmed' }),
      async () => (await menuAct(user, words.orders.copy))!,
    ],
  ])('%s makes no order', async (_where, order, copyPress) => {
    atWidth('phone');
    const { api } = open(`/orders/${order.id}`, [order]);
    const copy = await copyPress();
    heldUntilTapped();
    tap(copy, 1000);
    const save = await screen.findByRole<HTMLButtonElement>(
      'button',
      { name: words.orders.saveDraft },
      SLOW,
    );
    await waitFor(() => expect(save.disabled).toBe(false), SLOW);

    tap(save, 1200);
    // the save reaches the call only after the order is kept on the device: wait for it not to
    await expect(
      waitFor(() => expect(api.createOrder).toHaveBeenCalled(), { timeout: 700 }),
    ).rejects.toThrow();
    // a press meant, later, saves
    tap(save, 5000);
    await sent(api);
  });
});

describe('a phone’s order page', () => {
  it('starts the next order from its “⋯”', async () => {
    atWidth('phone');
    const order = past(1);
    open(`/orders/${order.id}`, [order]);
    await user.click((await menuAct(user, words.orders.newShort))!);

    expect(await screen.findByRole('heading', { name: words.orders.newTitle }, SLOW)).toBeTruthy();
  });
});
