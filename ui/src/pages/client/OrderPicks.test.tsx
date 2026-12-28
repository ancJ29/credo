import { DEFAULT_LINE, type OrderDoc, type OrderLine, PICKS_REFUSED } from '@credo/shared';
import { DEMO_CUSTOMERS, DEMO_EMPLOYEES, DEMO_ORDERS, DEMO_PRODUCTS } from '@credo/shared/demo';
import { focusManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { choose, named } from '../../../tests/choose';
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
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
const chooseProduct = async (at: number) =>
  choose(
    user,
    await screen.findByRole('combobox', { name: words.orders.product }),
    named(DEMO_PRODUCTS[at].name),
  );
const nothing = 'Chưa chọn size, màu';

describe('a size and a colour picked on an order’s line', () => {
  it('new order: picked in the grid and saved; “Hủy” leaves “Chọn” beside what is not picked', async () => {
    const drawn = open('/orders/new');
    await choose(
      user,
      await screen.findByRole('combobox', { name: /^Khách hàng/ }),
      named(DEMO_CUSTOMERS[0].name),
    );
    await chooseProduct(0);
    await user.type(await figure('Đen, M'), '2');
    await user.type(await figure('Trắng, L'), '5');
    await press(/^Thêm vào đơn/);
    await closed();
    expect(screen.getByText('Đen: M\u00a02', { normalizer: (text) => text })).toBeTruthy();

    await chooseProduct(1);
    await press(words.parts.cancel);
    await closed();
    await user.click(screen.getByRole('button', { name: words.orders.addLine }));
    const said = screen.getByText(nothing);
    expect(
      within(said.parentElement!).getByRole('button', { name: /^Chọn size, màu: / }),
    ).toBeTruthy();
    // both lines open their grid again: the one that lacks a pick, and the one picked
    for (const name of [/^Chọn size, màu: /, /^Sửa size, màu: /]) {
      await user.click(screen.getByRole('button', { name }));
      await press(words.parts.cancel);
      await closed();
    }
    // in hand again with nothing picked, it is offered under the product's box
    await chooseProduct(2);
    await press(words.parts.cancel);
    await closed();
    await user.click(
      screen.getByRole('button', { name: `Chọn size, màu: ${DEMO_PRODUCTS[2].name}` }),
    );
    await press(words.parts.cancel);
    await closed();

    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    expect(drawn.api.createOrder.mock.calls[0][0].lines).toEqual([
      {
        productId: DEMO_PRODUCTS[0].id,
        quantity: 7,
        cells: [
          { of: { size: 'M', colour: 'Đen' }, quantity: 2 },
          { of: { size: 'L', colour: 'Trắng' }, quantity: 5 },
        ],
      },
      { productId: DEMO_PRODUCTS[1].id, quantity: 1 },
      // the one still in hand goes with the save
      { productId: DEMO_PRODUCTS[2].id, quantity: 1 },
    ]);
  });

  it('a grid half filled comes back with its unsaved order', async () => {
    const kv = memory();
    const id = '01AAAAAAAAAAAAAAAAAAAAAAAA';
    const first = open(`/orders/new?typed=${id}`, kv);
    await chooseProduct(0);
    await user.type(await figure('Đen, M'), '4');
    await waitFor(() => expect([...kv.held.values()].join()).toContain('"grid"'));
    const kept = [...kv.held.keys()][0].split('|').at(-1)!;
    first.unmount();

    open(`/orders/new?typed=${kept}`, kv);
    expect((await figure('Đen, M')).value).toBe('4');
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
    ['draft', words.orders.saveDraft],
    ['draft', words.orders.addLine],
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
    await user.type(await figure('Đen, M'), '2');
    await press(/^Thêm vào đơn/);
    await closed();
    const save = () => screen.getByRole('button', { name: words.orders.saveDraft });
    await user.click(save());
    expect(await screen.findByText(words.orders.picksRefused)).toBeTruthy();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /^Sửa size, màu: / })).toBeNull(),
    );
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
