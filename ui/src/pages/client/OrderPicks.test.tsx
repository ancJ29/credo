import { DEMO_CUSTOMERS, DEMO_EMPLOYEES, DEMO_ORDERS, DEMO_PRODUCTS } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { choose, named } from '../../../tests/choose';
import { openApp, type Spied } from '../../../tests/open';
import { pressMenuAct } from '../../../tests/orderMenu';
import { atWidth } from '../../../tests/width';
import type { Api } from '../../api';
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
