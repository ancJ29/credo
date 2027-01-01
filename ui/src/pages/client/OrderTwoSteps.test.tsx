import { addDays, newFiledId } from '@credo/shared';
import {
  DEMO_CONFIG,
  DEMO_CUSTOMERS,
  DEMO_ORDERS,
  DEMO_PRODUCTS,
  DEMO_TODAY,
  demoId,
} from '@credo/shared/demo';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { choose, named } from '../../../tests/choose';
import { unhurried } from '../../../tests/taps';
import { byRoot, openApp, type Spied } from '../../../tests/open';
import { typeDay } from '../../../tests/typeDay';
import { SLOW } from '../../../tests/wait';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import type { Api } from '../../api';
import type { KeyValue } from '../../copies';
import type { DeviceStore } from '../../device';
import { DICTIONARIES } from '../../i18n';
import type { TypedBoxes } from '../../typedOrders';

/** What a new order on a phone keeps and sends, in its two steps. */

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const OFFICE = 'EMP-0001';
const CUSTOMER = DEMO_CUSTOMERS[0];
const PRODUCT = DEMO_PRODUCTS[0];
const copied = DEMO_ORDERS.find((one) => one.state === 'draft' && one.lines.length > 0)!;

/** The company with one field of its own on orders, a number. */
const ownNumber = (api: Spied, original: Api) => {
  api.listFieldsCopy.mockImplementation(async (version) => {
    const read = await original.listFieldsCopy(version);
    if (read.changed)
      read.data.orders = [
        {
          key: 'km',
          label: { vi: 'Số km', en: 'Km' },
          kind: 'number',
          options: [],
          inList: false,
        },
      ];
    return read;
  });
};

const ticked = (_spied: Spied, original: Api, device: DeviceStore) =>
  void byRoot(device, () => original.saveConfig({ ...DEMO_CONFIG, orderByMessage: true }, 'v1'));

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

const keptOf = (kv: ReturnType<typeof memory>) => {
  const [entry] = [...kv.held].filter(([key]) => key.startsWith('typed|'));
  return (
    entry && {
      key: entry[0],
      id: entry[0].split('|').at(-1)!,
      typed: JSON.parse(entry[1]) as { boxes: TypedBoxes },
    }
  );
};

const open = (path: string, kv: KeyValue) => {
  atWidth('phone');
  return openApp(path, { as: OFFICE, language: 'vi', heldStore: kv, override: ticked });
};

// step 2's main press goes on to say what the order holds
const saveOrder = new RegExp(`^${words.orders.saveOrder}( · |$)`);
const way = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const box = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: words.orders.message });
const pick = async (label: string, name: string) => {
  await user.click(await screen.findByRole('button', { name: new RegExp(`^${label}`) }, SLOW));
  const sheet = within(await screen.findByRole('dialog', {}, SLOW));
  await user.click(await sheet.findByRole('radio', { name: named(name) }, SLOW));
};

/** A customer chosen and step 2 reached. */
async function atStepTwo(kv: KeyValue) {
  const drawn = open('/orders/new', kv);
  await pick(words.orders.customer, CUSTOMER.name);
  await user.click(way(words.orders.stepNext));
  await screen.findByRole('textbox', { name: words.orders.message }, SLOW);
  return drawn;
}

/** Step 2's "Lưu nháp" pressed. */
const keep = () => user.click(way(words.orders.saveDraft));
/** Where the app's address stands, drawn beside it. */
function Address() {
  return <output data-testid="address">{useLocation().search}</output>;
}
const address = () => screen.getByTestId('address').textContent;

beforeEach(unhurried);
beforeEach(hideByWidthNow);

describe('what is sent says no products exactly where there is a word and none', () => {
  it('keeps a customer alone as nothing of no products, and waits with nothing to send', async () => {
    const kv = memory();
    const drawn = await atStepTwo(kv);
    await waitFor(() => expect(keptOf(kv)?.typed.boxes.customerId).toBe(CUSTOMER.id));
    expect(keptOf(kv).typed.boxes).not.toHaveProperty('noLines');
    expect(way(words.orders.saveDraft).disabled).toBe(true);
    expect(way(saveOrder).disabled).toBe(true);
    expect(drawn.api.createOrder).not.toHaveBeenCalled();
  });

  it('sends the words alone with `noLines`', async () => {
    const drawn = await atStepTwo(memory());
    await user.type(box(), '10 bao');
    await keep();
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    expect(drawn.api.createOrder.mock.calls[0][0]).toMatchObject({
      lines: [],
      noLines: true,
      message: { text: '10 bao' },
    });
  });

  it('sends the product in hand beside the words, and no `noLines`', async () => {
    const drawn = await atStepTwo(memory());
    await user.type(box(), '10 bao');
    await pick(words.orders.product, PRODUCT.name);
    await keep();
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    expect(drawn.api.createOrder.mock.calls[0][0]).toMatchObject({
      lines: [{ productId: PRODUCT.id, quantity: 1 }],
      message: { text: '10 bao' },
    });
    expect(drawn.api.createOrder.mock.calls[0][0]).not.toHaveProperty('noLines');
  });
});

describe('a draft kept by the app with the switch “no products”', () => {
  /** A form kept as this app keeps it, then given the switch as yesterday's app stored it. */
  async function yesterdays(fill: () => Promise<void>) {
    const kv = memory();
    await atStepTwo(kv);
    await fill();
    await waitFor(() => expect(keptOf(kv)).toBeDefined());
    const { key, id } = keptOf(kv);
    cleanup();
    const stored = JSON.parse(kv.held.get(key)!) as { boxes: TypedBoxes };
    stored.boxes.noLines = true;
    kv.held.set(key, JSON.stringify(stored));
    const drawn = open(`/orders/new?typed=${id}&step=2`, kv);
    await screen.findByRole('textbox', { name: words.orders.message }, SLOW);
    return drawn;
  }

  it('with lines typed behind it: the lines are back in view and are sent', async () => {
    const drawn = await yesterdays(async () => {
      await pick(words.orders.product, PRODUCT.name);
      await user.click(way(words.orders.addLine));
    });
    const remove = words.orders.removeLine.replace('{{name}}', PRODUCT.name);
    expect(screen.getByRole('button', { name: remove })).toBeTruthy();
    await keep();
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    expect(drawn.api.createOrder.mock.calls[0][0]).toMatchObject({
      customerId: CUSTOMER.id,
      lines: [{ productId: PRODUCT.id, quantity: 1 }],
    });
    expect(drawn.api.createOrder.mock.calls[0][0]).not.toHaveProperty('noLines');
  });

  it('with words: they are there, and the order is sent with none', async () => {
    const drawn = await yesterdays(() => user.type(box(), 'còn đây'));
    expect(box().value).toBe('còn đây');
    await keep();
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    expect(drawn.api.createOrder.mock.calls[0][0]).toMatchObject({
      noLines: true,
      message: { text: 'còn đây' },
    });
  });

  it('with nothing typed: the customer is there and the way on waits', async () => {
    await yesterdays(async () => {});
    expect(screen.getByText(CUSTOMER.name)).toBeTruthy();
    expect(way(words.orders.saveDraft).disabled).toBe(true);
  });
});

describe('step 2’s save', () => {
  it.each(['saveDraft', 'saveOrder'] as const)(
    'makes one order at two quick presses of “%s”, the press busy',
    async (button) => {
      const drawn = await atStepTwo(memory());
      await user.type(box(), '10 bao');
      drawn.api.createOrder.mockReturnValue(new Promise(() => undefined));
      const press = way(words.orders[button]);
      await user.dblClick(press);
      await waitFor(() => expect(press.disabled).toBe(true));
      await user.click(press);
      expect(drawn.api.createOrder).toHaveBeenCalledOnce();
    },
  );

  it('keeps the lines, the message and the photos where it fails, says so, and saves them at the next press', async () => {
    const drawn = await atStepTwo(memory());
    await user.type(box(), '10 bao');
    await pick(words.orders.product, PRODUCT.name);
    const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'a', { type: 'image/png' });
    await user.upload(document.querySelector<HTMLInputElement>('input[data-choose]')!, file);
    await screen.findByRole('img', { name: 'Ảnh 1' }, SLOW);
    drawn.api.createOrder.mockRejectedValueOnce(new Error('no network'));
    const press = way(saveOrder);
    expect(press.textContent).toBe(words.orders.saveSum.replace('{{sum}}', `1 ${PRODUCT.unit}`));
    await user.click(press);
    const said = await screen.findByRole('alert', {}, SLOW);
    expect(said.textContent).toContain(words.orders.saveFailed);
    expect(box().value).toBe('10 bao');
    expect(screen.getByRole('img', { name: 'Ảnh 1' })).toBeTruthy();
    const remove = words.orders.removeLine.replace('{{name}}', PRODUCT.name);
    expect(screen.getByRole('button', { name: remove })).toBeTruthy();
    await user.click(way(saveOrder));
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledTimes(2));
    const [first, again] = drawn.api.createOrder.mock.calls.map(([sent]) => sent);
    expect(again).toEqual(first);
    expect(again).toMatchObject({
      lines: [{ productId: PRODUCT.id, quantity: 1 }],
      message: { text: '10 bao' },
    });
    expect(again.message?.photos).toHaveLength(1);
  });

  it('sends nothing while a box of the company’s own is refused, which says so', async () => {
    atWidth('phone');
    const drawn = openApp(`/orders/new?copy=${copied.id}&step=2`, {
      as: OFFICE,
      language: 'vi',
      override: ownNumber,
    });
    await user.type(await screen.findByRole('textbox', { name: 'Số km' }, SLOW), 'abc');
    await user.click(way(words.orders.saveDraft));
    expect(drawn.api.createOrder).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: 'Số km' }).getAttribute('aria-invalid')).toBe(
      'true',
    );
  });

  it('is “Lưu nháp” alone for who may not confirm', async () => {
    atWidth('phone');
    openApp(`/orders/new?copy=${copied.id}&step=2`, {
      as: OFFICE,
      language: 'vi',
      ownStatuses: 'warehouse',
      override: (_spied: Spied, original: Api, device: DeviceStore) =>
        void byRoot(device, () =>
          original.savePresses({
            presses: { 'order/confirmed': { departments: [], people: [], without: [] } },
            version: null,
          }),
        ),
    });
    expect(await screen.findByRole('button', { name: words.orders.saveDraft }, SLOW)).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('button', { name: saveOrder })).toBeNull());
  });

  it('a save from 768 that finds a refused box sends nothing', async () => {
    atWidth('wide');
    const drawn = openApp(`/orders/new?copy=${copied.id}`, {
      as: OFFICE,
      language: 'vi',
      override: ownNumber,
    });
    await user.type(await screen.findByRole('textbox', { name: 'Số km' }, SLOW), 'abc');
    await user.click(way(words.orders.saveDraft));
    expect(drawn.api.createOrder).not.toHaveBeenCalled();
  });
});

describe('a second tap on “Tiếp”, which lands on step 2’s save', () => {
  /** The events' own clock, moved by the test alone. */
  let now = 0;
  beforeEach(() => {
    now = 1000;
    vi.spyOn(Event.prototype, 'timeStamp', 'get').mockImplementation(() => now);
  });

  it.each(['saveOrder', 'saveDraft'] as const)(
    'makes no order by “%s” within half a second, and one after it',
    async (button) => {
      atWidth('phone');
      const drawn = openApp(`/orders/new?copy=${copied.id}`, { as: OFFICE, language: 'vi' });
      const next = await screen.findByRole('button', { name: words.orders.stepNext }, SLOW);
      // a thumb's taps, made one right after the other: the guard drops itself by a timer too, which no slow machine
      // may let run between them
      const tap = (target: Element) => fireEvent.click(target, { detail: 1 });
      tap(next);
      const press = way(button === 'saveOrder' ? saveOrder : words.orders.saveDraft);
      now += 499;
      tap(press);
      expect(press.disabled).toBe(false);
      expect(screen.queryByRole('alert')).toBeNull();
      expect(drawn.api.createOrder).not.toHaveBeenCalled();
      now += 1;
      tap(press);
      await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    },
  );

  it('is not waited for where step 2 is opened by its address', async () => {
    atWidth('phone');
    const drawn = openApp(`/orders/new?copy=${copied.id}&step=2`, { as: OFFICE, language: 'vi' });
    await user.click(await screen.findByRole('button', { name: words.orders.saveDraft }, SLOW));
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
  });
});

describe('an address kept from the preview there was', () => {
  it.each([
    ['step 2 where step 1 is done', `?copy=${copied.id}&step=2&preview=1`, 2],
    ['step 1 where nothing is chosen', '?step=2&preview=1', 1],
  ])('opens %s, and is written without it', async (_name, query, step) => {
    atWidth('phone');
    openApp(`/orders/new${query}`, { as: OFFICE, language: 'vi', beside: <Address /> });
    const said = words.orders.stepHead.replace('{{n}}', String(step)).replace('{{count}}', '2');
    expect(await screen.findByText(new RegExp(`^${said}`), {}, SLOW)).toBeTruthy();
    await waitFor(() => expect(address()).not.toContain('preview'));
    expect(address()).toContain(`step=${step}`);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('the note of a new order on a phone', () => {
  const noteBox = () => screen.queryByRole('textbox', { name: words.orders.note });
  const line = () => screen.queryByRole('button', { name: words.orders.addNote });

  it('is a line that opens the box with the cursor in it, which stays open emptied, and is sent', async () => {
    const drawn = await atStepTwo(memory());
    await user.type(box(), '10 bao');
    expect(noteBox()).toBeNull();
    await user.click(line()!);
    expect(noteBox()).toBe(document.activeElement);
    expect(line()).toBeNull();
    await user.keyboard('a');
    await user.clear(noteBox()!);
    expect(noteBox()).toBeTruthy();
    await user.type(noteBox()!, 'gọi trước');
    await keep();
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    expect(drawn.api.createOrder.mock.calls[0][0]).toMatchObject({ note: 'gọi trước' });
  });

  it('stands open where a kept order holds one, and stays through step 1 and back', async () => {
    const kv = memory();
    await atStepTwo(kv);
    await user.click(line()!);
    await user.keyboard('nhớ gọi');
    await waitFor(() => expect(keptOf(kv)?.typed.boxes).toHaveProperty('note', 'nhớ gọi'));
    const { id } = keptOf(kv);
    cleanup();
    open(`/orders/new?typed=${id}&step=2`, kv);
    await screen.findByRole('textbox', { name: words.orders.message }, SLOW);
    expect((noteBox() as HTMLTextAreaElement).value).toBe('nhớ gọi');
    expect(line()).toBeNull();
    await user.click(way(words.person.edit));
    await user.click(way(words.orders.stepNext));
    expect((noteBox() as HTMLTextAreaElement).value).toBe('nhớ gọi');
    // the box does not take the cursor by itself
    expect(noteBox()).not.toBe(document.activeElement);
  });
});

describe('a colleague’s products over a draft by message', () => {
  it('are taken into the form, and the order is no longer sent with none', async () => {
    atWidth('wide');
    const id = newFiledId('orders', DEMO_TODAY, demoId(907));
    const drawn = openApp(`/orders/${id}`, {
      as: OFFICE,
      language: 'vi',
      override: (spied, original, device) => {
        ticked(spied, original, device);
        void byRoot(device, () =>
          original.createOrder({
            id,
            customerId: CUSTOMER.id,
            lines: [],
            noLines: true,
            message: { text: 'áo' },
            extra: {},
          }),
        );
      },
    });
    const note = () => screen.getByRole('textbox', { name: words.orders.note });
    await user.type(await screen.findByRole('textbox', { name: words.orders.note }, SLOW), 'gọi');
    drawn.api.saveOrder.mockImplementationOnce(async (order, request) => {
      drawn.api.saveOrder.mockRestore();
      await drawn.api.saveOrder(order, {
        ...request,
        note: undefined,
        noLines: undefined,
        lines: [{ productId: PRODUCT.id, quantity: 4 }],
      });
      return drawn.api.saveOrder(order, request);
    });
    const save = () => screen.getByRole('button', { name: words.orders.saveDraft });
    await user.click(save());
    const remove = words.orders.removeLine.replace('{{name}}', PRODUCT.name);
    expect(await screen.findByRole('button', { name: remove }, SLOW)).toBeTruthy();
    expect((note() as HTMLTextAreaElement).value).toBe('gọi');
    const sent = vi.spyOn(drawn.api, 'saveOrder');
    await user.click(save());
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    expect(sent.mock.calls[0][1]).toMatchObject({
      lines: [{ productId: PRODUCT.id, quantity: 4 }],
      note: 'gọi',
    });
    expect(sent.mock.calls[0][1]).not.toHaveProperty('noLines');
  });
});

describe('“‹” at step 1', () => {
  it('goes back where the person came from', async () => {
    open('/orders', memory());
    await user.click((await screen.findAllByRole('link', { name: words.orders.new }, SLOW))[0]);
    await user.click(await screen.findByRole('button', { name: words.dock.back }, SLOW));
    expect(await screen.findAllByRole('link', { name: words.orders.new }, SLOW)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.dock.back })).toBeNull();
  });

  it('leads to the list where the form was the first page opened', async () => {
    const kv = memory();
    open('/orders/new', kv);
    await user.click(await screen.findByRole('button', { name: words.dock.back }, SLOW));
    expect(await screen.findAllByRole('link', { name: words.orders.new }, SLOW)).toBeTruthy();
  });
});

describe('what stands under the head at one step alone', () => {
  it('has the unsaved orders and a customer gone at step 1, the lines left out at step 2', async () => {
    const kv = memory();
    await atStepTwo(kv);
    await pick(words.orders.product, PRODUCT.name);
    await user.click(way(words.orders.addLine));
    await waitFor(() => expect(keptOf(kv)?.typed.boxes).toHaveProperty('lines.length', 1));
    const { id } = keptOf(kv);
    cleanup();
    // another order kept, offered as unsaved
    await atStepTwo(kv);
    await waitFor(() => expect(kv.held.size).toBe(2));
    cleanup();
    atWidth('phone');
    openApp(`/orders/new?typed=${id}`, {
      as: OFFICE,
      language: 'vi',
      heldStore: kv,
      override: (spied, original, device) => {
        ticked(spied, original, device);
        spied.customersCopy.mockImplementation(async (version) => {
          const read = await original.customersCopy(version);
          if (!read.changed) return read;
          const records = read.data.records.filter(({ record }) => record.id !== CUSTOMER.id);
          return { ...read, data: { ...read.data, records } };
        });
        spied.productsCopy.mockImplementation(async (version) => {
          const read = await original.productsCopy(version);
          if (!read.changed) return read;
          const records = read.data.records.filter(({ record }) => record.id !== PRODUCT.id);
          return { ...read, data: { ...read.data, records } };
        });
      },
    });
    const left = words.orders.copyLeftOut.replace('{{count}}', '1');
    expect(await screen.findByText(words.orders.customerLost, {}, SLOW)).toBeTruthy();
    expect(screen.getByText(words.orders.unsaved)).toBeTruthy();
    expect(screen.queryByText(left)).toBeNull();

    await pick(words.orders.customer, DEMO_CUSTOMERS[1].name);
    await user.click(way(words.orders.stepNext));
    expect(await screen.findByText(left, {}, SLOW)).toBeTruthy();
    expect(screen.queryByText(words.orders.customerLost)).toBeNull();
    expect(screen.queryByText(words.orders.unsaved)).toBeNull();
  });
});

describe('the title, before the form can be drawn', () => {
  const never = () => new Promise<never>(() => undefined);
  it.each([
    [
      'the device is read',
      '?typed=held',
      { ...memory(), get: never, keys: never },
      () => undefined,
    ],
    [
      'the lists are read',
      '',
      memory(),
      (api: Spied) => api.customersCopy.mockImplementation(never),
    ],
    [
      'the copied order is read',
      `?copy=${copied.id}`,
      memory(),
      (api: Spied) => api.ordersCopy.mockImplementation(never),
    ],
  ])('stands in its place while %s', async (_name, query, kv, hold) => {
    atWidth('phone');
    openApp(`/orders/new${query}`, {
      as: OFFICE,
      language: 'vi',
      heldStore: kv,
      override: (spied) => void hold(spied),
    });
    expect(await screen.findByRole('heading', { name: words.orders.newTitle }, SLOW)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.orders.stepNext })).toBeNull();
  });
});

describe('an order typed for another day than today', () => {
  it('says so in the head of step 2, where it is saved', async () => {
    // typed at a wide window, then the phone turned: the form is kept
    openApp('/orders/new', { as: OFFICE, language: 'vi', heldStore: memory(), override: ticked });
    await choose(
      user,
      await screen.findByRole('combobox', { name: new RegExp(`^${words.orders.customer}`) }),
      named(CUSTOMER.name),
    );
    const ordered = screen.getByRole('textbox', { name: new RegExp(`^${words.orders.day}`) });
    typeDay(ordered, addDays(DEMO_TODAY, -3));
    act(() => atWidth('phone'));
    await user.click(await screen.findByRole('button', { name: words.orders.stepNext }, SLOW));
    await screen.findByRole('textbox', { name: words.orders.message }, SLOW);

    const said = words.orders.orderedDay.replace('{{day}}', '');
    expect(screen.getByText(new RegExp(`^${said}.*01/11`))).toBeTruthy();
  });
});
