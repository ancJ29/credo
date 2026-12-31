import { newFiledId } from '@credo/shared';
import {
  DEMO_CONFIG,
  DEMO_CUSTOMERS,
  DEMO_ORDERS,
  DEMO_PRODUCTS,
  DEMO_TODAY,
  demoId,
} from '@credo/shared/demo';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { named } from '../../../tests/choose';
import { byRoot, openApp, type Spied } from '../../../tests/open';
import { SLOW } from '../../../tests/wait';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import type { Api } from '../../api';
import type { KeyValue } from '../../copies';
import type { DeviceStore } from '../../device';
import { DICTIONARIES } from '../../i18n';
import type { TypedBoxes } from '../../typedOrders';

/** What a new order on a phone keeps and sends, in its two steps and its preview. */

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const OFFICE = 'EMP-0001';
const CUSTOMER = DEMO_CUSTOMERS[0];
const PRODUCT = DEMO_PRODUCTS[0];
const copied = DEMO_ORDERS.find((one) => one.state === 'draft' && one.lines.length > 0)!;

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

// "Tiếp" to the preview goes on to say what the order holds
const way = (name: string) =>
  screen.getByRole<HTMLButtonElement>('button', {
    name: name === words.orders.toPreview ? new RegExp(`^${name}( · |$)`) : name,
  });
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

/** The preview opened and its "Lưu nháp" pressed. */
async function keep() {
  await user.click(way(words.orders.toPreview));
  const sheet = within(await screen.findByRole('dialog', { name: words.orders.preview }));
  await user.click(sheet.getByRole('button', { name: words.orders.saveDraft }));
}

beforeEach(hideByWidthNow);

describe('what is sent says no products exactly where there is a word and none', () => {
  it('keeps a customer alone as nothing of no products, and waits with nothing to send', async () => {
    const kv = memory();
    const drawn = await atStepTwo(kv);
    await waitFor(() => expect(keptOf(kv)?.typed.boxes.customerId).toBe(CUSTOMER.id));
    expect(keptOf(kv).typed.boxes).not.toHaveProperty('noLines');
    expect(way(words.orders.toPreview).disabled).toBe(true);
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
    expect(way(words.orders.toPreview).disabled).toBe(true);
  });
});

describe('the preview’s save', () => {
  it('cannot be pressed twice while it saves, nor its sheet closed', async () => {
    const drawn = await atStepTwo(memory());
    await user.type(box(), '10 bao');
    drawn.api.createOrder.mockReturnValue(new Promise(() => undefined));
    await keep();
    const sheet = within(screen.getByRole('dialog', { name: words.orders.preview }));
    const press = sheet.getByRole<HTMLButtonElement>('button', { name: words.orders.saveDraft });
    await waitFor(() => expect(press.disabled).toBe(true));
    await user.click(press);
    expect(drawn.api.createOrder).toHaveBeenCalledOnce();
    expect(sheet.queryByRole('button', { name: words.parts.close })).toBeNull();
  });

  it('is opened by its address where all is ready, and its ✕ leaves it there', async () => {
    atWidth('phone');
    openApp(`/orders/new?copy=${copied.id}&step=2&preview=1`, { as: OFFICE, language: 'vi' });
    const sheet = within(await screen.findByRole('dialog', { name: words.orders.preview }, SLOW));
    await user.click(sheet.getByRole('button', { name: words.parts.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(way(words.orders.toPreview).disabled).toBe(false);
  });

  it('does not open while a box of the company’s own is refused, which says so', async () => {
    atWidth('phone');
    openApp(`/orders/new?copy=${copied.id}&step=2`, {
      as: OFFICE,
      language: 'vi',
      override: (api: Spied, original: Api) => {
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
      },
    });
    await user.type(await screen.findByRole('textbox', { name: 'Số km' }, SLOW), 'abc');
    await user.click(way(words.orders.toPreview));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Số km' }).getAttribute('aria-invalid')).toBe(
      'true',
    );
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

describe('the preview', () => {
  it('reads a walk-in buyer with their map, and offers “Lưu” and “Lưu nháp” where the order is confirmed at once', async () => {
    atWidth('phone');
    openApp('/orders/new', { as: OFFICE, language: 'vi', override: ticked });
    await user.click(await screen.findByRole('switch', { name: words.orders.walkIn }, SLOW));
    await user.type(screen.getByLabelText(new RegExp(`^${words.orders.walkInName}`)), 'Mai');
    await user.type(
      screen.getByRole('textbox', { name: words.lists.columns.address }),
      '12 Lê Lợi',
    );
    await user.click(way(words.orders.stepNext));
    await user.type(await screen.findByRole('textbox', { name: words.orders.message }, SLOW), 'áo');
    await user.click(way(words.orders.toPreview));
    const sheet = within(await screen.findByRole('dialog', { name: words.orders.preview }));
    expect(sheet.getByText('Mai')).toBeTruthy();
    expect(sheet.getByRole('link', { name: words.myDeliveries.mapButton })).toBeTruthy();
    expect(sheet.queryByRole('link', { name: words.myDeliveries.call })).toBeNull();
    expect(sheet.getByRole('button', { name: words.orders.saveOrder })).toBeTruthy();
    expect(sheet.getByRole('button', { name: words.orders.saveDraft })).toBeTruthy();
  });

  it('offers “Lưu nháp” alone to who may not confirm', async () => {
    atWidth('phone');
    openApp(`/orders/new?copy=${copied.id}&step=2&preview=1`, {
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
    const sheet = within(await screen.findByRole('dialog', { name: words.orders.preview }, SLOW));
    expect(sheet.getByRole('button', { name: words.orders.saveDraft })).toBeTruthy();
    expect(sheet.queryByRole('button', { name: words.orders.saveOrder })).toBeNull();
  });

  it('a save from 768 that finds a refused box sends nothing', async () => {
    atWidth('wide');
    const drawn = openApp(`/orders/new?copy=${copied.id}`, {
      as: OFFICE,
      language: 'vi',
      override: (api: Spied, original: Api) => {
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
      },
    });
    await user.type(await screen.findByRole('textbox', { name: 'Số km' }, SLOW), 'abc');
    await user.click(way(words.orders.saveDraft));
    expect(drawn.api.createOrder).not.toHaveBeenCalled();
  });
});

describe('the preview of an order for a chosen customer', () => {
  it('gives their name as no link and the map alone, and draws no part with nothing', async () => {
    await atStepTwo(memory());
    await pick(words.orders.product, PRODUCT.name);
    await user.click(way(words.orders.toPreview));
    const sheet = within(await screen.findByRole('dialog', { name: words.orders.preview }));
    expect(sheet.getByText(CUSTOMER.name)).toBeTruthy();
    expect(sheet.queryByRole('link', { name: CUSTOMER.name })).toBeNull();
    expect(sheet.getByRole('link', { name: words.myDeliveries.mapButton })).toBeTruthy();
    expect(sheet.queryByRole('link', { name: words.myDeliveries.call })).toBeNull();
    for (const part of [words.orders.message, words.orders.note, words.orders.deliverOn])
      expect(sheet.queryByText(part)).toBeNull();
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
