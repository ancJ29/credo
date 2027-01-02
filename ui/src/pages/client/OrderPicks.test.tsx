import { DEFAULT_LINE, type OrderDoc, type OrderLine, PICKS_REFUSED } from '@credo/shared';
import {
  DEMO_CONFIG,
  DEMO_CUSTOMERS,
  DEMO_EMPLOYEES,
  DEMO_ORDERS,
  DEMO_PRODUCTS,
} from '@credo/shared/demo';
import { focusManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { choose, named } from '../../../tests/choose';
import { unhurried } from '../../../tests/taps';
import { byRoot, openApp, type Spied } from '../../../tests/open';
import { pressMenuAct } from '../../../tests/orderMenu';
import { atWidth } from '../../../tests/width';
import { type Api, ApiError } from '../../api';
import { CHECK_EVERY_MS } from '../../copies';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });

const field = (key: string, label: string) => ({
  key,
  label: { vi: label, en: label },
  kind: 'words' as const,
  options: [],
  inList: false,
  pickedOnOrder: true as const,
});

/** The company ticks two fields, every product has two values of each, a change of goods takes a packed order back,
 * and every confirmed order is one step on. */
const ticked = (api: Spied, original: Api) => {
  api.listFieldsCopy.mockImplementation(async (version) => {
    const read = await original.listFieldsCopy(version);
    if (read.changed) read.data.products = [field('size', 'Size'), field('colour', 'Màu')];
    return read;
  });
  api.productsCopy.mockImplementation(async (version) => {
    const read = await original.productsCopy(version);
    if (read.changed)
      for (const { record } of read.data.records)
        record.extra = { size: ['M', 'L'], colour: ['Đen', 'Trắng'] };
    return read;
  });
  api.getConfig.mockImplementation(async () => {
    const doc = await original.getConfig();
    return { ...doc, config: { ...doc.config, repackOnCorrect: true } };
  });
  api.ordersCopy.mockImplementation(async (day, version) => {
    const read = await original.ordersCopy(day, version);
    if (read.changed)
      for (const { record } of read.data.records)
        if (record.state === 'confirmed') record.status = 'accepted';
    return read;
  });
};

function memory() {
  const held = new Map<string, string>();
  return {
    held,
    get: (key: string) => Promise.resolve(held.get(key)),
    set: (key: string, value: string) => Promise.resolve(held.set(key, value)),
    del: (key: string) => Promise.resolve(held.delete(key)),
    keys: () => Promise.resolve([...held.keys()]),
  };
}

const open = (path: string, kv = memory()) => {
  atWidth('wide');
  return openApp(path, { as: 'EMP-0001', language: 'vi', override: ticked, heldStore: kv });
};
const window_ = () => screen.findByRole('dialog');
const figure = async (label: string) =>
  within(await window_()).getByLabelText<HTMLInputElement>(label);
const press = async (name: string | RegExp) =>
  user.click(within(await window_()).getByRole('button', { name }));
const box = (label: string) => screen.findByRole<HTMLInputElement>('textbox', { name: label });
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
const chooseProduct = async (at: number) =>
  choose(
    user,
    await screen.findByRole('combobox', { name: words.orders.product }),
    named(DEMO_PRODUCTS[at].name),
  );
const nothing = 'Chưa chọn size, màu';

beforeEach(unhurried);

describe('a size and a colour picked on an order’s line', () => {
  it('new order: typed on the order itself; the others fold, one comes off and back, a colour is added', async () => {
    const drawn = open('/orders/new');
    await choose(
      user,
      await screen.findByRole('combobox', { name: /^Khách hàng/ }),
      named(DEMO_CUSTOMERS[0].name),
    );
    await chooseProduct(0);
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.type(await box('Đen, M'), '2');
    await user.type(await box('Trắng, L'), '5');
    expect(screen.getByText(`7 ${DEMO_PRODUCTS[0].unit}`)).toBeTruthy();

    await chooseProduct(1);
    // the first folds to its figures
    expect(screen.getByText('Đen: M\u00a02', { normalizer: (text) => text })).toBeTruthy();
    expect(screen.getByText(nothing)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.orders.dropProduct }));
    expect(screen.queryByText(nothing)).toBeNull();
    // the press gone, the hand is on the one that puts it back, and then on the card back
    const undo = screen.getByRole('button', { name: words.orders.undoDrop });
    expect(document.activeElement).toBe(undo);
    await user.click(undo);
    expect(screen.getByText(nothing)).toBeTruthy();
    expect(document.activeElement?.getAttribute('data-card')).toBe(DEMO_PRODUCTS[1].code);

    await user.click(
      screen.getByRole('button', { name: `Sửa size, màu: ${DEMO_PRODUCTS[0].name}` }),
    );
    const addColour = () =>
      screen.getByRole('button', {
        name: words.orders.addPick.replace('{{name}}', 'màu'),
        expanded: false,
      });
    const another = () =>
      screen.getByRole('textbox', { name: words.orders.otherPick.replace('{{name}}', 'Màu') });
    await user.click(addColour());
    await user.type(another(), 'Xám{Enter}');
    await waitFor(async () => expect(document.activeElement).toBe(await box('Xám, M')));
    await user.keyboard('3');
    // one already there is not added twice: its box takes the hand
    await user.click(addColour());
    await user.type(another(), 'đen{Enter}');
    await waitFor(async () => expect(document.activeElement).toBe(await box('Đen, M')));
    expect(screen.getAllByRole('textbox', { name: 'Đen, M' })).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    // a card with no figure is not sent; the added colour is in its cell, and no product is written
    expect(drawn.api.createOrder.mock.calls[0][0].lines).toEqual([
      {
        productId: DEMO_PRODUCTS[0].id,
        quantity: 10,
        cells: [
          { of: { size: 'M', colour: 'Đen' }, quantity: 2 },
          { of: { size: 'L', colour: 'Trắng' }, quantity: 5 },
          { of: { size: 'M', colour: 'Xám' }, quantity: 3 },
        ],
      },
    ]);
    expect(drawn.api.saveProduct).not.toHaveBeenCalled();
  });

  it('a quantity typed before a product that has something to choose is kept on its line', async () => {
    open('/orders/new');
    await user.type(
      await screen.findByRole('textbox', { name: new RegExp(`^${words.orders.quantity}`) }),
      '5',
    );
    await chooseProduct(0);

    expect(await screen.findByText(`5 ${DEMO_PRODUCTS[0].unit}`)).toBeTruthy();
    expect(screen.getByText(nothing)).toBeTruthy();
  });

  it('a figure of 100 typed and the foot pressed at once saves 100, the sum said on the way', async () => {
    const id = '01AAAAAAAAAAAAAAAAAAAAAAAB';
    atWidth('phone');
    const drawn = openApp(`/orders/new?typed=${id}&step=2`, {
      as: 'EMP-0001',
      language: 'vi',
      override: ticked,
      heldStore: memory(),
    });
    await user.click(
      await screen.findByRole('button', { name: new RegExp(`^${words.orders.customer}`) }),
    );
    await user.click(
      await within(await window_()).findByRole('radio', { name: named(DEMO_CUSTOMERS[0].name) }),
    );
    // the step asked for is not taken by itself once its boxes are filled
    await closed();
    expect(screen.queryByRole('button', { name: /^Lưu/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: words.orders.stepNext }));
    await user.click(
      await screen.findByRole('button', { name: new RegExp(`^${words.orders.product}`) }),
    );
    await user.click(
      await within(await window_()).findByRole('radio', { name: named(DEMO_PRODUCTS[0].name) }),
    );
    await closed();
    const foot = () => screen.getByRole('button', { name: /^Lưu( · |$)/ });
    expect(foot().textContent).toBe(words.orders.saveOrder);
    expect(foot().hasAttribute('disabled')).toBe(true);
    await user.type(await box('Đen, M'), '100');
    const sum = `100 ${DEMO_PRODUCTS[0].unit}`;
    expect(foot().textContent).toBe(words.orders.saveSum.replace('{{sum}}', sum));
    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    expect(drawn.api.createOrder.mock.calls[0][0].lines).toMatchObject([{ quantity: 100 }]);
  });

  it('a table half filled comes back with its unsaved order, a wrong figure under an added colour too', async () => {
    const kv = memory();
    const id = '01AAAAAAAAAAAAAAAAAAAAAAAA';
    const first = open(`/orders/new?typed=${id}`, kv);
    await chooseProduct(0);
    await user.type(await box('Đen, M'), '4');
    await user.click(
      screen.getByRole('button', { name: words.orders.addPick.replace('{{name}}', 'màu') }),
    );
    await user.type(
      screen.getByRole('textbox', { name: words.orders.otherPick.replace('{{name}}', 'Màu') }),
      'Xám{Enter}',
    );
    await waitFor(async () => expect(document.activeElement).toBe(await box('Xám, M')));
    await user.keyboard('x');
    await waitFor(() => expect([...kv.held.values()].join()).toContain('"x"'));
    const kept = [...kv.held.keys()][0].split('|').at(-1)!;
    first.unmount();

    open(`/orders/new?typed=${kept}`, kv);
    expect((await box('Đen, M')).value).toBe('4');
    expect((await box('Xám, M')).value).toBe('x');
    expect(screen.getByText(words.orders.quantityBad)).toBeTruthy();
  });

  it('a form kept by the window before opens with its figures on the order; a product taken off stays off', async () => {
    const kv = memory();
    const first = open('/orders/new?typed=01AAAAAAAAAAAAAAAAAAAAAAAC', kv);
    await chooseProduct(0);
    await user.type(await box('Đen, M'), '1');
    await waitFor(() => expect([...kv.held.values()].join()).toContain('"grid"'));
    const [key, text] = [...kv.held][0];
    first.unmount();
    // as the version before kept it: the product in the add row, no line yet, its window's texts
    const old = JSON.parse(text) as {
      boxes: { lines: unknown[] };
      addRow: unknown;
      grid: unknown;
    };
    old.boxes.lines = [];
    old.addRow = { productId: DEMO_PRODUCTS[0].id, productText: '', quantityText: '' };
    old.grid = { productId: DEMO_PRODUCTS[0].id, texts: { '["M","Đen"]': '6' } };
    kv.held.set(key, JSON.stringify(old));

    const path = `/orders/new?typed=${key.split('|').at(-1)}`;
    const second = open(path, kv);
    expect((await box('Đen, M')).value).toBe('6');
    expect(
      screen.getByRole<HTMLInputElement>('combobox', { name: words.orders.product }).value,
    ).toBe('');
    await user.click(screen.getByRole('button', { name: words.orders.dropProduct }));
    await waitFor(() => expect(kv.held.get(key) ?? '').not.toContain('"grid"'));
    second.unmount();
    open(path, kv);
    await screen.findByRole('combobox', { name: words.orders.product });
    expect(screen.queryByRole('textbox', { name: 'Đen, M' })).toBeNull();
  });

  it('correction: the cells are sent, and the sentence says where the packed order goes back to', async () => {
    const order = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request === null)!;
    const drawn = open(`/orders/${order.id}`);
    await screen.findByRole('heading', { level: 2, name: new RegExp(order.number) });
    await pressMenuAct(user, words.orders.correct);
    const sentence = new RegExp(words.orders.correctReturns.split('{{status}}')[0]);
    expect(screen.queryByText(sentence)).toBeNull();
    await user.click((await screen.findAllByRole('button', { name: /^Chọn size, màu: / }))[0]);
    await user.type(await figure('Đen, M'), '3');
    expect(screen.queryByText(sentence)).toBeNull();
    await press(/^Xong/);
    await closed();
    expect(screen.getByText(sentence)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.orders.correctSave }));
    await waitFor(() => expect(drawn.api.correctOrder).toHaveBeenCalledOnce());
    expect(drawn.api.correctOrder.mock.calls[0][1].lines[0].cells).toEqual([
      { of: { size: 'M', colour: 'Đen' }, quantity: 3 },
    ]);
  });

  it('correction where the company gave the first state no word names the state the packed order goes back to', async () => {
    const order = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request === null)!;
    atWidth('wide');
    openApp(`/orders/${order.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      override: (api, original, device) => {
        ticked(api, original);
        // a company with one step of its own, and no word for the state the order goes back to
        void byRoot(device, () =>
          original.saveFlowSetup({ line: { steps: [DEFAULT_LINE.steps[0]] }, version: null }),
        );
      },
    });
    await screen.findByRole('heading', { level: 2, name: new RegExp(order.number) });
    await pressMenuAct(user, words.orders.correct);
    await user.click((await screen.findAllByRole('button', { name: /^Chọn size, màu: / }))[0]);
    await user.type(await figure('Đen, M'), '3');
    await press(/^Xong/);
    await closed();
    expect(
      screen.getByText(
        words.orders.correctReturns.replace('{{status}}', words.orders.state.confirmed),
      ),
    ).toBeTruthy();
  });

  it('a give takes a part by its cells, never more than is left', async () => {
    const order = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request === null)!;
    const cells = [{ of: { size: 'M', colour: 'Đen' }, quantity: 3 }];
    /** The order's first line picked, as a correction would leave it. */
    const picked = (api: Spied, original: Api) => {
      ticked(api, original);
      api.ordersCopy.mockImplementation(async (day, version) => {
        const read = await original.ordersCopy(day, version);
        if (read.changed)
          for (const { record } of read.data.records)
            if (record.id === order.id)
              record.lines = [
                {
                  ...record.lines[0],
                  quantity: 3,
                  amount: record.lines[0].price! * 3,
                  picks: {
                    fields: [field('size', 'Size'), field('colour', 'Màu')].map(
                      ({ key, label }) => ({ key, label }),
                    ),
                    cells,
                  },
                },
              ];
        return read;
      });
    };
    atWidth('wide');
    const drawn = openApp(`/orders/${order.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      override: picked,
      heldStore: memory(),
    });
    await screen.findByRole('heading', { level: 2, name: new RegExp(order.number) });
    await user.click(await screen.findByRole('button', { name: words.orders.sendAgain }));
    await user.click(await screen.findByRole('button', { name: /^Sửa size, màu: / }));
    // “Hủy” shuts the grid and leaves the give as it was
    await user.click(
      within(screen.getAllByRole('dialog').at(-1)!).getByRole('button', {
        name: words.parts.cancel,
      }),
    );
    await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(1));
    await user.click(screen.getByRole('button', { name: /^Sửa size, màu: / }));
    // the grid stands over the give's window
    const grid = () => screen.getAllByRole('dialog').at(-1)!;
    const box = () => within(grid()).getByLabelText<HTMLInputElement>('Đen, M');
    await waitFor(() => expect(box().value).toBe('3'));
    await user.clear(box());
    await user.type(box(), '4');
    expect(within(grid()).getByText('Chỉ còn 3')).toBeTruthy();
    const done = () => within(grid()).getByRole('button', { name: /^Xong/ });
    expect(done().hasAttribute('disabled')).toBe(true);
    await user.clear(box());
    await user.type(box(), '2');
    await user.click(done());
    await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(1));
    const driver = DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0005')!;
    await choose(
      user,
      within(await window_()).getByRole('combobox', { name: new RegExp(words.orders.driver) }),
      named(driver.name),
    );
    await user.click(
      within(await window_()).getByRole('button', { name: words.orders.sendAgainSubmit }),
    );
    await waitFor(() => expect(drawn.api.sendOrder).toHaveBeenCalledOnce());
    expect(drawn.api.sendOrder.mock.calls[0][1].lines).toEqual([
      { productId: order.lines[0].productId, quantity: 2, cells: [{ ...cells[0], quantity: 2 }] },
    ]);
  });
});

/** The copies read again, as when the window comes back into view a minute on. */
const checkAgain = () => {
  vi.setSystemTime(Date.now() + CHECK_EVERY_MS + 1000);
  act(() => focusManager.setFocused(false));
  act(() => focusManager.setFocused(true));
};

const fields = [field('size', 'Size'), field('colour', 'Màu')].map(({ key, label }) => ({
  key,
  label,
}));
const cell = (size: string, quantity: number) => ({ of: { size, colour: 'Đen' }, quantity });
const pickedLine = (from: OrderLine, cells: ReturnType<typeof cell>[]): OrderLine => {
  const quantity = cells.reduce((sum, one) => sum + one.quantity, 0);
  return {
    ...from,
    quantity,
    ...(from.price === undefined ? {} : { amount: from.price * quantity }),
    picks: { fields, cells },
  };
};

/** One order's lines as another device leaves them: `lines` is read at each read and check of the day's copy. */
const linesOf =
  (order: { id: string; day: string }, lines: (held: OrderLine[]) => OrderLine[]) =>
  (api: Spied, original: Api) => {
    ticked(api, original);
    const changed = (data: unknown) => {
      for (const doc of (data as { records: OrderDoc[] }).records) {
        if (doc.record.id !== order.id) continue;
        const held = doc.record.lines;
        doc.record.lines = lines(held);
        // a changed order is another version, as an open form follows it
        if (JSON.stringify(doc.record.lines) !== JSON.stringify(held))
          doc.v = `theirs-${JSON.stringify(doc.record.lines).length}`;
      }
    };
    api.ordersCopy.mockImplementation(async (day) => {
      const read = await original.ordersCopy(day, '');
      if (read.changed) changed(read.data);
      return read;
    });
    api.checkCopies.mockImplementation(async (held) => {
      const name = `orders/${order.day}` as const;
      const reply = await original.checkCopies(name in held ? { ...held, [name]: '' } : held);
      const moved = reply.moved?.[name];
      if (moved) changed(moved.data);
      return reply;
    });
  };

describe('a give by size and colour when the order moves under it', () => {
  afterEach(() => {
    vi.useRealTimers();
  });
  const order = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request === null)!;
  const driver = DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0005')!;
  // the give window's own press: the head's press under it reads the same
  const send = () =>
    within(screen.getAllByRole('dialog')[0]).getByRole('button', {
      name: words.orders.sendAgainSubmit,
    });
  const grid = () => screen.getAllByRole('dialog').at(-1)!;
  const inGrid = (label: string) => within(grid()).getByLabelText<HTMLInputElement>(label);

  async function opened(
    left: () => ReturnType<typeof cell>[],
    override = (_: Spied, __: Api) => {},
  ) {
    vi.useFakeTimers({ toFake: ['Date'] });
    atWidth('wide');
    const drawn = openApp(`/orders/${order.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: memory(),
      override: (api, original) => {
        linesOf(order, (held) => [pickedLine(held[0], left())])(api, original);
        override(api, original);
      },
    });
    await screen.findByRole('heading', { level: 2, name: new RegExp(order.number) });
    await user.click(await screen.findByRole('button', { name: words.orders.sendAgain }));
    await choose(
      user,
      within(await window_()).getByRole('combobox', { name: new RegExp(words.orders.driver) }),
      named(driver.name),
    );
    await user.click(await screen.findByRole('button', { name: /^Sửa size, màu: / }));
    await waitFor(() => expect(inGrid('Đen, M').value).not.toBe(''));
    return drawn;
  }
  const pick = async (m: string, l: string) => {
    for (const [label, text] of [
      ['Đen, M', m],
      ['Đen, L', l],
    ]) {
      await user.clear(inGrid(label));
      if (text) await user.type(inGrid(label), text);
    }
  };

  it('a figure typed before the line got sizes holds the give until the sizes are picked', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    atWidth('wide');
    let sized = false;
    openApp(`/orders/${order.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: memory(),
      override: linesOf(order, (held) => [
        sized
          ? pickedLine(held[0], [cell('M', 10), cell('L', 20)])
          : { ...held[0], quantity: 30, picks: undefined },
      ]),
    });
    await screen.findByRole('heading', { level: 2, name: new RegExp(order.number) });
    await user.click(await screen.findByRole('button', { name: words.orders.sendAgain }));
    await choose(
      user,
      within(await window_()).getByRole('combobox', { name: new RegExp(words.orders.driver) }),
      named(driver.name),
    );
    const box = within(await window_()).getByLabelText(
      new RegExp(`^${words.orders.giveQuantity} · `),
    );
    await user.clear(box);
    await user.type(box, '4');
    sized = true;
    checkAgain();
    expect(await screen.findByText(nothing)).toBeTruthy();
    expect(send().hasAttribute('disabled')).toBe(true);
  });

  it('keeps what was picked and waits, after a refusal and on the refresh alike, until “Sửa”', async () => {
    let m = 10;
    const drawn = await opened(
      () => [cell('M', m), cell('L', 20)],
      (api) => {
        api.sendOrder.mockImplementationOnce(() => {
          m = 3;
          return Promise.reject(new ApiError(503, false, null, null));
        });
      },
    );
    await pick('4', '');
    await user.click(within(grid()).getByRole('button', { name: /^Xong/ }));
    await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(1));
    await user.click(send());
    await waitFor(() => expect(drawn.api.sendOrder).toHaveBeenCalledOnce());
    checkAgain();

    expect(await screen.findByText('Đen, M: chỉ còn 3')).toBeTruthy();
    expect(send().hasAttribute('disabled')).toBe(true);
    await user.click(screen.getByRole('button', { name: /^Sửa size, màu: / }));
    await waitFor(() => expect(inGrid('Đen, M').value).toBe('4'));
    expect(inGrid('Đen, L').value).toBe('');
  });

  it('a size that leaves the order under the open grid keeps its box and says so', async () => {
    let l = 20;
    await opened(() => [cell('M', 10), ...(l > 0 ? [cell('L', l)] : [])]);
    await pick('', '5');
    l = 0;
    checkAgain();
    expect(await within(grid()).findByText('Chỉ còn 0')).toBeTruthy();
    expect(inGrid('Đen, L').value).toBe('5');
    expect(within(grid()).getByRole('button', { name: /^Xong/ }).hasAttribute('disabled')).toBe(
      true,
    );
  });
});

describe('a give’s grid over a line that leaves the order', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('closes with the line, the give’s window staying', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const order = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request === null)!;
    let gone = false;
    atWidth('wide');
    openApp(`/orders/${order.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: memory(),
      override: linesOf(order, (held) => (gone ? [] : [pickedLine(held[0], [cell('M', 10)])])),
    });
    await screen.findByRole('heading', { level: 2, name: new RegExp(order.number) });
    await user.click(await screen.findByRole('button', { name: words.orders.sendAgain }));
    await user.click(await screen.findByRole('button', { name: /^Sửa size, màu: / }));
    await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(2));
    gone = true;
    checkAgain();
    await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(1));
  });
});

describe('a give’s picked cell that names no colour', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('is named by its size alone where less of it is left than was picked', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const order = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request === null)!;
    let left = 10;
    // picked before the colours were: the cell says its size only
    const sizeOnly = () => ({ of: { size: 'M' }, quantity: left }) as ReturnType<typeof cell>;
    atWidth('wide');
    openApp(`/orders/${order.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: memory(),
      override: linesOf(order, (held) => [pickedLine(held[0], [sizeOnly()])]),
    });
    await screen.findByRole('heading', { level: 2, name: new RegExp(order.number) });
    await user.click(await screen.findByRole('button', { name: words.orders.sendAgain }));
    await user.click(await screen.findByRole('button', { name: /^Sửa size, màu: / }));
    await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(2));
    await user.click(
      within(screen.getAllByRole('dialog')[1]).getByRole('button', { name: /^Xong/ }),
    );
    await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(1));
    left = 3;
    checkAgain();
    expect(await screen.findByText('M: chỉ còn 3')).toBeTruthy();
  });
});

describe('a product picked meanwhile, chosen in the box that adds', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ['confirmed', words.orders.addLine],
    ['confirmed', words.orders.correctSave],
  ])('on a %s order, “%s” opens its grid and drops no figure', async (state, press_) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const order = DEMO_ORDERS.find(
      (one) =>
        one.state === state &&
        (state === 'draft' || one.request === null) &&
        !one.lines.some((line) => line.productId === DEMO_PRODUCTS[1].id),
    )!;
    let added = false;
    atWidth('wide');
    const drawn = openApp(`/orders/${order.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: memory(),
      override: linesOf(order, (held) =>
        added
          ? [...held, pickedLine({ ...held[0], productId: DEMO_PRODUCTS[1].id }, [cell('M', 6)])]
          : held,
      ),
    });
    if (state === 'confirmed') {
      await screen.findByRole('heading', { level: 2, name: new RegExp(order.number) });
      await pressMenuAct(user, words.orders.correct);
    }
    await chooseProduct(1);
    await press(words.parts.cancel);
    await closed();
    added = true;
    checkAgain();
    await screen.findAllByRole('button', { name: /^Sửa size, màu: / });

    // the correction's save is open only with a change of its own
    if (press_ === words.orders.correctSave)
      await user.type(screen.getByLabelText(words.orders.note), 'x');
    await user.click(screen.getByRole('button', { name: press_ }));
    expect((await figure('Đen, M')).value).toBe('6');
    expect(drawn.api.correctOrder).not.toHaveBeenCalled();
    expect(drawn.api.saveOrder).not.toHaveBeenCalled();
  });

  it('on a draft, a card with nothing chosen gives way to the line picked meanwhile', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const order = DEMO_ORDERS.find(
      (one) =>
        one.state === 'draft' &&
        one.lines.length > 0 &&
        !one.lines.some((line) => line.productId === DEMO_PRODUCTS[1].id),
    )!;
    let added = false;
    atWidth('wide');
    const drawn = openApp(`/orders/${order.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: memory(),
      override: linesOf(order, (held) =>
        added
          ? [...held, pickedLine({ ...held[0], productId: DEMO_PRODUCTS[1].id }, [cell('M', 6)])]
          : held,
      ),
    });
    await chooseProduct(1);
    await box('Đen, M');
    added = true;
    checkAgain();
    await waitFor(async () => expect((await box('Đen, M')).value).toBe('6'));
    await user.type(screen.getByLabelText(words.orders.note), 'x');
    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() => expect(drawn.api.saveOrder).toHaveBeenCalledOnce());
    expect(drawn.api.saveOrder.mock.calls[0][1].lines.at(-1)).toMatchObject({
      productId: DEMO_PRODUCTS[1].id,
      quantity: 6,
    });
  });
});

describe('a field unticked while a form holds its sizes', () => {
  it('the refused save says so and drops the cells, so that the next goes through', async () => {
    let unticked = false;
    atWidth('wide');
    const drawn = openApp('/orders/new', {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: memory(),
      override: (api, original) => {
        ticked(api, original);
        api.listFieldsCopy.mockImplementation(async (version) => {
          const read = await original.listFieldsCopy(unticked ? '' : version);
          if (read.changed)
            read.data.products = unticked ? [] : [field('size', 'Size'), field('colour', 'Màu')];
          return read;
        });
        api.createOrder.mockImplementationOnce(() => {
          unticked = true;
          return Promise.reject(new ApiError(400, false, null, PICKS_REFUSED));
        });
      },
    });
    await choose(
      user,
      await screen.findByRole('combobox', { name: /^Khách hàng/ }),
      named(DEMO_CUSTOMERS[0].name),
    );
    await chooseProduct(0);
    await user.type(await box('Đen, M'), '2');
    const save = () => screen.getByRole('button', { name: words.orders.saveDraft });
    await user.click(save());
    expect(await screen.findByText(words.orders.picksRefused)).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Đen, M' })).toBeNull());
    await user.click(save());
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledTimes(2));
    expect(drawn.api.createOrder.mock.calls[1][0].lines).toEqual([
      { productId: DEMO_PRODUCTS[0].id, quantity: 2 },
    ]);
  });
});

describe('a confirmed order’s correction with sizes', () => {
  const order = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request === null)!;
  const start = async () => {
    await screen.findByRole('heading', { level: 2, name: new RegExp(order.number) });
    await pressMenuAct(user, words.orders.correct);
    await user.click((await screen.findAllByRole('button', { name: /^Chọn size, màu: / }))[0]);
    await user.type(await figure('Đen, M'), '77');
    await press(/^Xong/);
    await closed();
  };
  const save = () => screen.getByRole('button', { name: words.orders.correctSave });

  it('offers “Chọn” under a product added with nothing picked, which opens its grid again', async () => {
    atWidth('wide');
    openApp(`/orders/${order.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: memory(),
      override: ticked,
    });
    await start();
    const free = DEMO_PRODUCTS.find(
      (one) => !order.lines.some((line) => line.productId === one.id),
    )!;
    await choose(
      user,
      screen.getByRole('combobox', { name: words.orders.product }),
      named(free.name),
    );
    await press(words.parts.cancel);
    await closed();
    await user.click(
      screen.getByRole('button', { name: new RegExp(`^Chọn size, màu: ${free.code} · `) }),
    );
    expect(await figure('Đen, M')).toBeTruthy();
  });

  it('a field unticked under it: said at the refused save, and the next goes through with the figure', async () => {
    let unticked = false;
    atWidth('wide');
    const drawn = openApp(`/orders/${order.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: memory(),
      override: (api, original) => {
        ticked(api, original);
        api.listFieldsCopy.mockImplementation(async (version) => {
          const read = await original.listFieldsCopy(unticked ? '' : version);
          if (read.changed)
            read.data.products = unticked ? [] : [field('size', 'Size'), field('colour', 'Màu')];
          return read;
        });
        api.correctOrder.mockImplementationOnce(() => {
          unticked = true;
          return Promise.reject(new ApiError(400, false, null, PICKS_REFUSED));
        });
      },
    });
    await start();
    const free = DEMO_PRODUCTS.find(
      (one) => !order.lines.some((line) => line.productId === one.id),
    )!;
    await choose(
      user,
      screen.getByRole('combobox', { name: words.orders.product }),
      named(free.name),
    );
    await press(words.parts.cancel);
    await closed();
    await user.click(screen.getByRole('button', { name: words.orders.addLine }));
    await user.click(save());
    expect(await screen.findByText(words.orders.picksRefused)).toBeTruthy();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /^Sửa size, màu: / })).toBeNull(),
    );
    await user.click(save());
    await waitFor(() => expect(drawn.api.correctOrder).toHaveBeenCalledTimes(2));
    const [sent, plain] = drawn.api.correctOrder.mock.calls[1][1].lines;
    expect([sent.quantity, sent.cells]).toEqual([77, undefined]);
    expect(plain).toEqual({ productId: free.id, quantity: 1 });
  });

  const freeProduct = () =>
    DEMO_PRODUCTS.find((one) => !order.lines.some((line) => line.productId === one.id))!;
  const addBox = () =>
    screen.getByRole<HTMLInputElement>('combobox', { name: words.orders.product });
  const route = (kv: ReturnType<typeof memory>, override = ticked) => {
    atWidth('wide');
    return openApp(`/orders/${order.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: kv,
      override,
    });
  };

  it('a product added through its grid is a line, and the box that adds is empty again', async () => {
    route(memory());
    await start();
    const free = freeProduct();
    await choose(user, addBox(), named(free.name));
    await user.type(await figure('Đen, M'), '4');
    await press(/^Thêm vào đơn/);
    await closed();
    expect(addBox().value).toBe('');
    expect(screen.getByRole('group', { name: new RegExp(`^${free.code} · `) })).toBeTruthy();
    // and another chosen, then typed over, is no line in hand
    const other = DEMO_PRODUCTS.filter(
      (one) => !order.lines.some((line) => line.productId === one.id),
    )[1];
    await choose(user, addBox(), named(other.name));
    await press(words.parts.cancel);
    await closed();
    await user.type(addBox(), 'x');
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: words.orders.addLine }).disabled,
    ).toBe(true);
    // the line's figures are put right through its grid again
    await user.click(screen.getAllByRole('button', { name: /^Sửa size, màu: / })[0]);
    expect((await figure('Đen, M')).value).toBe('77');
  });

  it('a grid left half typed comes back open with its figures', async () => {
    const kv = memory();
    const first = route(kv);
    await screen.findByRole('heading', { level: 2, name: new RegExp(order.number) });
    await pressMenuAct(user, words.orders.correct);
    await user.click((await screen.findAllByRole('button', { name: /^Chọn size, màu: / }))[0]);
    await user.type(await figure('Đen, M'), '6');
    await waitFor(() => expect([...kv.held.values()].join()).toContain('"grid"'));
    first.unmount();

    route(kv);
    await user.click(await screen.findByRole('button', { name: words.orders.editGoOn }));
    expect((await figure('Đen, M')).value).toBe('6');
  });

  it('a kept one keeps its sizes where the products’ fields could not be read', async () => {
    const kv = memory();
    const first = route(kv);
    await start();
    await waitFor(() => expect([...kv.held.values()].join()).toContain('"cells"'));
    first.unmount();

    const drawn = route(kv, (api, original) => {
      ticked(api, original);
      api.listFieldsCopy.mockImplementation(() =>
        Promise.reject(new ApiError(503, false, null, null)),
      );
    });
    await user.click(await screen.findByRole('button', { name: words.orders.editGoOn }));
    await screen.findByRole('heading', { name: words.orders.correct });
    await user.click(save());
    await waitFor(() => expect(drawn.api.correctOrder).toHaveBeenCalledOnce());
    expect(drawn.api.correctOrder.mock.calls[0][1].lines[0].cells).toEqual([
      { of: { size: 'M', colour: 'Đen' }, quantity: 77 },
    ]);
  });

  it('a line typed in comes back though its product has since been deleted, said as none', async () => {
    const kv = memory();
    const first = route(kv);
    await screen.findByRole('heading', { level: 2, name: new RegExp(order.number) });
    await pressMenuAct(user, words.orders.correct);
    const free = freeProduct();
    await choose(
      user,
      await screen.findByRole('combobox', { name: words.orders.product }),
      named(free.name),
    );
    await press(words.parts.cancel);
    await closed();
    await user.click(screen.getByRole('button', { name: words.orders.addLine }));
    await waitFor(() => expect([...kv.held.values()].join()).toContain(free.id));
    first.unmount();

    route(kv, (api, original) => {
      ticked(api, original);
      const answer = api.productsCopy.getMockImplementation()!;
      api.productsCopy.mockImplementation(async (version) => {
        const read = await answer(version);
        if (read.changed)
          read.data.records = read.data.records.filter(({ record }) => record.id !== free.id);
        return read;
      });
    });
    await user.click(await screen.findByRole('button', { name: words.orders.editGoOn }));
    expect(await screen.findByRole('group', { name: words.orders.movedNone })).toBeTruthy();
  });

  it('a kept one opens though the products could not be read', async () => {
    const kv = memory();
    atWidth('wide');
    const first = openApp(`/orders/${order.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: kv,
      override: ticked,
    });
    await start();
    await waitFor(() => expect([...kv.held.values()].join()).toContain('"cells"'));
    first.unmount();

    openApp(`/orders/${order.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: kv,
      override: (api, original) => {
        ticked(api, original);
        api.productsCopy.mockImplementation(() =>
          Promise.reject(new ApiError(503, false, null, null)),
        );
      },
    });
    await user.click(await screen.findByRole('button', { name: words.orders.editGoOn }));
    expect(await screen.findByRole('heading', { name: words.orders.correct })).toBeTruthy();
  });
});

describe('a choice’s options on an order’s table', () => {
  const size = {
    ...field('size', 'Size'),
    kind: 'choices' as const,
    options: ['M', 'L', 'XL'].map((value) => ({ value, label: { vi: value, en: value } })),
  };

  it('offers the options the product lacks and a box for another, and says what is waited for', async () => {
    atWidth('wide');
    const drawn = openApp('/orders/new', {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: memory(),
      override: (api, original, device) => {
        ticked(api, original);
        api.listFieldsCopy.mockImplementation(async (version) => {
          const read = await original.listFieldsCopy(version);
          if (read.changed) read.data.products = [size, field('colour', 'Màu')];
          return read;
        });
        void byRoot(device, () =>
          original.saveConfig({ ...DEMO_CONFIG, orderByMessage: true }, 'v1'),
        );
      },
    });
    await choose(
      user,
      await screen.findByRole('combobox', { name: /^Khách hàng/ }),
      named(DEMO_CUSTOMERS[0].name),
    );
    await chooseProduct(0);
    await box('Đen, M');
    // the table is the product chosen, though it holds no figure yet
    expect(screen.queryByText(words.orders.needsGoods)).toBeNull();
    const addSize = () =>
      screen.getByRole('button', { name: words.orders.addPick.replace('{{name}}', 'size') });
    await user.click(addSize());
    // shut again by the same press
    await user.click(addSize());
    expect(screen.queryByRole('button', { name: 'XL' })).toBeNull();
    await user.click(addSize());
    await user.click(screen.getByRole('button', { name: 'XL' }));
    await waitFor(async () => expect(document.activeElement).toBe(await box('Đen, XL')));
    await user.keyboard('2');
    await user.click(addSize());
    expect(screen.queryByRole('button', { name: 'XL' })).toBeNull();
    const another = screen.getByRole('textbox', {
      name: words.orders.otherPick.replace('{{name}}', 'Size'),
    });
    // nothing typed adds nothing
    await user.type(another, '{Enter}');
    await user.type(another, '3XL');
    await user.click(
      screen.getByRole('button', { name: words.orders.addPick.replace('{{name}}', '3XL') }),
    );
    await waitFor(async () => expect(document.activeElement).toBe(await box('Đen, 3XL')));
    await user.keyboard('1');
    expect(screen.queryByText(words.orders.needsGoods)).toBeNull();
    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    expect(drawn.api.createOrder.mock.calls[0][0].lines[0]?.cells).toEqual([
      { of: { size: 'XL', colour: 'Đen' }, quantity: 2 },
      { of: { size: '3XL', colour: 'Đen' }, quantity: 1 },
    ]);
  });
});

describe('what a company that takes words for products asks of a new order', () => {
  it('asks for the words or a product only while no product is chosen', async () => {
    atWidth('wide');
    openApp('/orders/new', {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: memory(),
      override: (api, original, device) => {
        ticked(api, original);
        void byRoot(device, () =>
          original.saveConfig({ ...DEMO_CONFIG, orderByMessage: true }, 'v1'),
        );
      },
    });
    await choose(
      user,
      await screen.findByRole('combobox', { name: /^Khách hàng/ }),
      named(DEMO_CUSTOMERS[0].name),
    );
    expect(await screen.findByText(words.orders.needsGoods)).toBeTruthy();
    await chooseProduct(0);
    await box('Đen, M');
    expect(screen.queryByText(words.orders.needsGoods)).toBeNull();
    await user.click(screen.getByRole('button', { name: words.orders.dropProduct }));
    expect(screen.getByText(words.orders.needsGoods)).toBeTruthy();
    const save = screen.getByRole('button', { name: words.orders.saveDraft });
    expect(save.hasAttribute('disabled')).toBe(true);
  });
});

describe('a product deleted while a new order is typed', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps its line in view with the words the form held, and “Xóa” lets the order be saved', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const [gone, stays] = DEMO_PRODUCTS;
    let remove = () => Promise.resolve();
    atWidth('wide');
    const drawn = openApp('/orders/new', {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: memory(),
      override: (api, original, device) => {
        ticked(api, original);
        // the root's press, as from another device: each call reads who is signed in as it starts
        remove = async () => {
          const read = await byRoot(device, () => original.productsCopy(''));
          if (!read.changed) return;
          const held = read.data.records.find(({ record }) => record.id === gone.id)!;
          await byRoot(device, () => original.deleteProduct(gone.id, held.v));
        };
      },
    });
    await choose(
      user,
      await screen.findByRole('combobox', { name: /^Khách hàng/ }),
      named(DEMO_CUSTOMERS[0].name),
    );
    await chooseProduct(0);
    await user.type(await box('Đen, M'), '2');
    await chooseProduct(1);
    await user.type(await box('Đen, M'), '3');

    await act(remove);
    checkAgain();
    const note = words.orders.productGone.replace('{{code}}', gone.code);
    expect(await screen.findByText(note)).toBeTruthy();
    expect(screen.getByText(`${gone.code} · ${gone.name}`)).toBeTruthy();
    await user.click(
      screen.getByRole('button', { name: words.orders.removeLine.replace('{{name}}', gone.name) }),
    );
    expect(screen.queryByText(note)).toBeNull();
    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    expect(drawn.api.createOrder.mock.calls[0][0].lines.map((line) => line.productId)).toEqual([
      stays.id,
    ]);
  });
});

describe('a draft’s line whose figures are all erased', () => {
  // the save drops it: the card says nothing is chosen before that
  it.each([
    ['two sizes and two colours', { size: ['M', 'L'], colour: ['Đen', 'Trắng'] }],
    ['one of each left, its table still there', { size: ['M'], colour: ['Đen'] }],
  ])('says so on its card, %s', async (_name, extra) => {
    const order = DEMO_ORDERS.find((one) => one.state === 'draft' && one.lines.length > 0)!;
    atWidth('wide');
    openApp(`/orders/${order.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: memory(),
      override: (api, original) => {
        linesOf(order, (held) => [pickedLine(held[0], [cell('M', 6)])])(api, original);
        api.productsCopy.mockImplementation(async (version) => {
          const read = await original.productsCopy(version);
          if (read.changed) for (const { record } of read.data.records) record.extra = extra;
          return read;
        });
      },
    });
    const figure = await box('Đen, M');
    expect(figure.value).toBe('6');
    expect(screen.queryByText(nothing)).toBeNull();
    await user.clear(figure);
    expect(screen.getByText(nothing)).toBeTruthy();
    expect((await box('Đen, M')).value).toBe('');
  });
});

describe('a draft’s figures erased, the form left and opened again', () => {
  it('shows none chosen as before, and “Lưu” leaves the product out', async () => {
    const order = DEMO_ORDERS.find((one) => one.state === 'draft' && one.lines.length > 1)!;
    const [first, ...rest] = order.lines;
    const name = DEMO_PRODUCTS.find((one) => one.id === first.productId)!.name;
    const said = words.orders.leftOut.replace('{{name}}', name);
    const kv = memory();
    const visit = () => {
      atWidth('wide');
      return openApp(`/orders/${order.id}`, {
        as: 'EMP-0001',
        language: 'vi',
        heldStore: kv,
        override: (api, original) => {
          linesOf(order, (held) => [
            pickedLine(held[0], [cell('M', 20), cell('L', 10)]),
            ...held.slice(1),
          ])(api, original);
          // the first product alone has something to choose: one card, which stands open
          api.productsCopy.mockImplementation(async (version) => {
            const read = await original.productsCopy(version);
            if (read.changed)
              for (const { record } of read.data.records)
                record.extra =
                  record.id === first.productId ? { size: ['M', 'L'], colour: ['Đen'] } : {};
            return read;
          });
        },
      });
    };
    const drawn = visit();
    await user.clear(await box('Đen, M'));
    await user.clear(await box('Đen, L'));
    await waitFor(() => expect([...kv.held.values()].join()).toContain('"quantity":0'));
    expect(screen.getByText(said)).toBeTruthy();
    drawn.unmount();

    const again = visit();
    expect(await screen.findByText(said)).toBeTruthy();
    expect(screen.getByText(nothing)).toBeTruthy();
    expect((await box('Đen, M')).value).toBe('');
    expect((await box('Đen, L')).value).toBe('');
    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() => expect(again.api.saveOrder).toHaveBeenCalledOnce());
    expect(again.api.saveOrder.mock.calls[0][1].lines.map((line) => line.productId)).toEqual(
      rest.map((line) => line.productId),
    );
  });
});

describe('what a card says of its price', () => {
  it.each([
    ['says a product has no price where prices are required', true],
    ['says nothing of prices to whoever may not see them', false],
  ])('%s', async (_name, sees) => {
    atWidth('wide');
    openApp('/orders/new', {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: memory(),
      override: (api, original) => {
        ticked(api, original);
        const sized = api.productsCopy.getMockImplementation()!;
        api.productsCopy.mockImplementation(async (version) => {
          const read = await sized(version);
          if (read.changed) for (const { record } of read.data.records) delete record.price;
          return read;
        });
        if (!sees) {
          api.me.mockImplementation(async () => {
            const read = await original.me();
            const permissions = { ...read.user.permissions };
            Reflect.set(permissions, 'prices.canView', false);
            return { user: { ...read.user, root: false, permissions } };
          });
        }
      },
    });
    await chooseProduct(0);
    await user.type(await box('Đen, M'), '2');
    expect(screen.queryByText(words.lists.products.noPrice) !== null).toBe(sees);
  });
});

describe('one field alone on an order’s table', () => {
  it('is one row: a product taken off and chosen again is back with nothing to undo, a value joins the row', async () => {
    atWidth('wide');
    openApp('/orders/new', {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: memory(),
      override: (api, original) => {
        ticked(api, original);
        api.listFieldsCopy.mockImplementation(async (version) => {
          const read = await original.listFieldsCopy(version);
          if (read.changed) read.data.products = [field('size', 'Size')];
          return read;
        });
      },
    });
    await chooseProduct(0);
    await user.type(await box('Size, M'), '2');
    await user.click(screen.getByRole('button', { name: words.orders.dropProduct }));
    await chooseProduct(0);
    expect(screen.queryByRole('button', { name: words.orders.undoDrop })).toBeNull();
    await user.click(
      screen.getByRole('button', { name: words.orders.addPick.replace('{{name}}', 'size') }),
    );
    await user.type(
      screen.getByRole('textbox', { name: words.orders.otherPick.replace('{{name}}', 'Size') }),
      'XS{Enter}',
    );
    await waitFor(async () => expect(document.activeElement).toBe(await box('Size, XS')));
  });
});

describe('a table open as its product gains a field', () => {
  it('keeps the figures typed: they stand under no value, and the next one joins them', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    atWidth('wide');
    // sizes alone at first, both fields ticked; a colleague then fills the colours in
    let colours: string[] = [];
    const sized = (records: readonly { record: { extra: Record<string, unknown> } }[]) => {
      for (const { record } of records) record.extra = { size: ['M', 'L'], colour: colours };
    };
    openApp('/orders/new', {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: memory(),
      override: (api, original) => {
        ticked(api, original);
        api.productsCopy.mockImplementation(async (version) => {
          const read = await original.productsCopy(version);
          if (read.changed) sized(read.data.records);
          return read;
        });
        // the minute's ask answers the products anew
        api.checkCopies.mockImplementation(async (held) => {
          const asked = colours.length > 0 && 'products' in held ? { products: '' } : {};
          const reply = await original.checkCopies({ ...held, ...asked });
          const moved = reply.moved?.products;
          if (moved) sized((moved.data as { records: Parameters<typeof sized>[0] }).records);
          return reply;
        });
      },
    });
    await chooseProduct(0);
    await user.type(await box('Size, M'), '20');
    await user.type(await box('Size, L'), '30');

    colours = ['Đen', 'Trắng'];
    checkAgain();
    await box('Đen, M');
    const figures = () =>
      screen
        .getAllByRole<HTMLInputElement>('textbox', { name: /^(–|Đen|Trắng), (M|L)$/ })
        .map((one) => one.value)
        .filter((value) => value !== '');
    expect(figures()).toEqual(['20', '30']);
    await user.type(await box('Đen, M'), '5');
    expect(screen.getByText(`55 ${DEMO_PRODUCTS[0].unit}`)).toBeTruthy();
    vi.useRealTimers();
  });

  it('says by its name over the save a product chosen and given no figure', async () => {
    atWidth('wide');
    openApp('/orders/new', { as: 'EMP-0001', language: 'vi', override: ticked });
    const said = words.orders.leftOut.replace('{{name}}', DEMO_PRODUCTS[0].name);
    await chooseProduct(0);
    expect(screen.getByText(said)).toBeTruthy();
    await user.type(await box('Đen, M'), '2');
    expect(screen.queryByText(said)).toBeNull();
  });

  it('takes an option’s name typed as another for that option, and asks the hand for its box once', async () => {
    const size = {
      ...field('size', 'Size'),
      kind: 'choices' as const,
      options: [
        { value: 'small', label: { vi: 'Nhỏ', en: 'Small' } },
        { value: 'large', label: { vi: 'Lớn', en: 'Large' } },
        { value: 'huge', label: { vi: 'Đại', en: 'Huge' } },
      ],
    };
    const kv = memory();
    atWidth('wide');
    openApp('/orders/new', {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: kv,
      override: (api, original) => {
        ticked(api, original);
        api.listFieldsCopy.mockImplementation(async (version) => {
          const read = await original.listFieldsCopy(version);
          if (read.changed) read.data.products = [size];
          return read;
        });
        api.productsCopy.mockImplementation(async (version) => {
          const read = await original.productsCopy(version);
          if (read.changed)
            for (const { record } of read.data.records) record.extra = { size: ['large', 'huge'] };
          return read;
        });
      },
    });
    await chooseProduct(0);
    await user.click(
      screen.getByRole('button', { name: words.orders.addPick.replace('{{name}}', 'size') }),
    );
    await user.type(
      screen.getByRole('textbox', { name: words.orders.otherPick.replace('{{name}}', 'Size') }),
      'nhỏ{Enter}',
    );
    await waitFor(async () => expect(document.activeElement).toBe(await box('Size, Nhỏ')));
    await user.keyboard('4');
    await waitFor(() => expect([...kv.held.values()].join()).toContain('"size":"small"'));

    await chooseProduct(1);
    await user.click(screen.getByRole('button', { name: `Sửa size: ${DEMO_PRODUCTS[0].name}` }));
    expect((await box('Size, Nhỏ')).value).toBe('4');
    expect(document.activeElement).not.toBe(await box('Size, Nhỏ'));
  });
});
