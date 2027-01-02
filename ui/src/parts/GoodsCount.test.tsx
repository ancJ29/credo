import { flowOfLine, type Line, type OrderDoc } from '@credo/shared';
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { unhurried } from '../../tests/taps';
import { DICTIONARIES } from '../i18n';
import { GivenUp } from './GivenUp';
import { GoodsCount } from './GoodsCount';
import { ShortSheet } from './ShortAnswer';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
afterEach(() => void vi.restoreAllMocks());
const size = (of: string, quantity: number) => ({ of: { size: of }, quantity });
const fields = [{ key: 'size', label: { vi: 'Cỡ', en: 'Size' } }];

const docOf = (quantity: number, more: object = {}) =>
  ({
    v: '1',
    record: {
      id: `O20261230${quantity}`,
      number: 'DH-261230-001',
      state: 'confirmed',
      request: null,
      customer: { walkIn: true, name: 'p1', extra: {} },
      lines: [
        {
          productId: 'a',
          code: 'AT-02',
          name: 'Áo thun',
          unit: 'cái',
          quantity,
          price: 1000,
          amount: quantity * 1000,
          picks: { fields, cells: [size('M', quantity - 10), size('L', 10)] },
        },
      ],
      total: quantity * 1000,
      ...more,
    },
  }) as unknown as OrderDoc;

const window = (doc: OrderDoc, onCount = vi.fn()) => (
  <GoodsCount
    doc={doc}
    busy={false}
    outcome={null}
    onCount={onCount}
    onTheirs={() => {}}
    onClose={() => {}}
  />
);

describe('the count’s window of a product with sizes', () => {
  it('ticks and unticks, lowers a size, and counts anew once the goods change', async () => {
    const onCount = vi.fn();
    const drawn = draw(window(docOf(15), onCount), 'vi');
    const dialog = within(await screen.findByRole('dialog'));
    const tick = () => dialog.getByRole<HTMLInputElement>('checkbox');
    await user.click(tick());
    expect(tick().checked).toBe(true);
    await user.click(tick());
    expect(tick().checked).toBe(false);
    const [, large] = dialog.getAllByRole<HTMLInputElement>('textbox');
    await user.clear(large);
    await user.type(large, '2');
    await user.click(
      dialog.getByRole('button', { name: words.orders.countDoneShort.replace('{{sum}}', '8 cái') }),
    );
    expect(onCount).toHaveBeenCalledExactlyOnceWith([
      { productId: 'a', quantity: 8, cells: [size('L', 8)] },
    ]);
    // other goods than were typed over
    drawn.rerender(window(docOf(16), onCount));
    expect(tick().checked).toBe(false);
    expect(dialog.getAllByRole<HTMLInputElement>('textbox')[1].value).toBe('10');
  });

  it('opens an order counted before with its ticks and figures', async () => {
    const count = {
      at: 0,
      by: { id: null, name: 'p2' },
      short: [{ productId: 'a', quantity: 8, cells: [size('L', 8)] }],
    };
    draw(window(docOf(17, { count })), 'vi');
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByRole<HTMLInputElement>('checkbox').checked).toBe(true);
    expect(dialog.getAllByRole<HTMLInputElement>('textbox')[1].value).toBe('2');
  });
});

describe('the count’s window of several products', () => {
  it('draws a divider between two products and none after the last', async () => {
    const line = (productId: string, code: string) => ({
      productId,
      code,
      name: 'Áo bra',
      unit: 'đôi',
      quantity: 2,
      price: 1000,
      amount: 2000,
    });
    draw(window(docOf(20, { lines: [line('a', 'AB-01'), line('b', 'AB-02')] })), 'vi');
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getAllByRole('checkbox')).toHaveLength(2);
    expect(dialog.getAllByRole('separator')).toHaveLength(1);
  });
});

describe('the press that counts every product', () => {
  const line = (productId: string, code: string, quantity: number) => ({
    productId,
    code,
    name: 'Áo bra',
    unit: 'đôi',
    quantity,
    price: 1000,
    amount: quantity * 1000,
  });
  const three = (id: number) =>
    docOf(id, { lines: [line('a', 'AB-01', 2), line('b', 'AB-02', 3), line('c', 'AB-03', 4)] });
  const open = async (doc: OrderDoc) => {
    const onCount = vi.fn();
    const drawn = draw(window(doc, onCount), 'vi');
    const dialog = within(await screen.findByRole('dialog'));
    const ticks = () => dialog.getAllByRole<HTMLInputElement>('checkbox').map((one) => one.checked);
    const press = (name: string) => user.click(dialog.getByRole('button', { name }));
    const quick = () =>
      [words.orders.countEvery, words.orders.countRest, words.orders.undoDrop].filter((name) =>
        dialog.queryByRole('button', { name }),
      );
    return { drawn, dialog, ticks, press, quick, onCount };
  };
  const allThere = words.orders.countDone.replace('{{sum}}', '9 đôi');

  it('sends nothing, nor does a second quick tap where it was', async () => {
    const { dialog, ticks, onCount } = await open(three(21));
    const tap = (name: string) =>
      fireEvent.click(dialog.getByRole('button', { name }), { detail: 1 });
    // an earlier test's press may still be holding: a tap far from it ends that
    fireEvent.click(document.body, { detail: 1, clientX: 500 });
    tap(words.orders.countEvery);
    expect(ticks()).toEqual([true, true, true]);
    // at once and in the same place: the press now under the finger takes nothing
    tap(allThere);
    tap(words.orders.undoDrop);
    expect(onCount).not.toHaveBeenCalled();
    expect(ticks()).toEqual([true, true, true]);
  });

  it('keeps a shortage typed before it, which alone is sent at the confirm', async () => {
    unhurried();
    const { dialog, press, quick, onCount } = await open(three(22));
    const box = dialog.getAllByRole('textbox')[1];
    await user.clear(box);
    await user.type(box, '1');
    expect(quick()).toEqual([words.orders.countRest]);
    await press(words.orders.countRest);
    expect(onCount).not.toHaveBeenCalled();
    await press(words.orders.countDoneShort.replace('{{sum}}', '2 đôi'));
    expect(onCount).toHaveBeenCalledExactlyOnceWith([{ productId: 'b', quantity: 2 }]);
  });

  it('is taken back by "Hoàn tác" to the ticks as they stood, until the next tick or figure', async () => {
    unhurried();
    const { dialog, ticks, press, quick } = await open(three(23));
    const tick = (at: number) => user.click(dialog.getAllByRole('checkbox')[at]);
    await tick(2);
    await press(words.orders.countRest);
    expect(quick()).toEqual([words.orders.undoDrop]);
    await press(words.orders.undoDrop);
    expect(ticks()).toEqual([false, false, true]);
    await press(words.orders.countRest);
    await tick(0);
    // one left has its own tick
    expect(quick()).toEqual([]);
    await tick(1);
    await press(words.orders.countRest);
    const box = dialog.getAllByRole('textbox')[0];
    await user.clear(box);
    expect(quick()).toEqual([]);
  });

  it('cannot be taken back once the window was closed, the ticks kept', async () => {
    unhurried();
    const first = await open(three(24));
    await first.press(words.orders.countEvery);
    first.drawn.unmount();
    const again = await open(three(24));
    expect(again.ticks()).toEqual([true, true, true]);
    expect(again.quick()).toEqual([]);
  });

  it('is not drawn for an order of one product', async () => {
    const { quick } = await open(docOf(25));
    expect(quick()).toEqual([]);
  });
});

describe('the sheet of a shortage’s answers', () => {
  const look = (word: string) => ({ word: { vi: word, en: word } });
  const LINE: Line = {
    steps: [
      { key: 'found', ...look('f') },
      { key: 'short', aside: true, ...look('s') },
      { key: 'counted', ...look('c') },
    ],
    count: 'found',
  };
  const count = {
    at: 0,
    by: { id: null, name: 'p2' },
    short: [{ productId: 'a', quantity: 8, cells: [size('L', 8)] }],
  };

  it('says the new total of going without only where prices are seen and that answer is offered', async () => {
    const sheet = (answers: ('part' | 'drop')[], prices: boolean) => (
      <ShortSheet
        flow={flowOfLine(LINE)}
        waitStep={undefined}
        doc={docOf(18, { count })}
        answers={answers}
        prices={prices}
        busy={false}
        outcome={null}
        onAnswer={() => {}}
        onTheirs={() => {}}
        onClose={() => {}}
      />
    );
    const left = words.orders.answerDropLine.replace('{{sum}}', '10 cái');
    const drawn = draw(sheet(['part', 'drop'], true), 'vi');
    expect(await screen.findByText(new RegExp(`^${left} · 10\\.000`, 'u'))).toBeTruthy();
    drawn.rerender(sheet(['part', 'drop'], false));
    expect(screen.getByText(left)).toBeTruthy();
    drawn.rerender(sheet(['part'], true));
    expect(screen.queryByText(new RegExp(words.orders.answerDrop, 'u'))).toBeNull();
  });
});

describe('what was given up under the goods', () => {
  it('names each product, by its sizes where it has them', () => {
    const givenUp = [
      {
        productId: 'a',
        code: 'AT-02',
        name: 'Áo thun',
        unit: 'cái',
        quantity: 8,
        picks: { fields, cells: [size('L', 8)] },
      },
      { productId: 'b', code: 'AB-01', name: 'Áo bra', unit: 'đôi', quantity: 2 },
    ];
    draw(<GivenUp order={docOf(19, { givenUp }).record} />, 'vi');
    expect(screen.getByText(/^Khách không lấy: AT-02, .*L.8; AB-01, 2 đôi$/u)).toBeTruthy();
    document.body.innerHTML = '';
    draw(<GivenUp order={docOf(19).record} />, 'vi');
    expect(screen.queryByText(/Khách không lấy/u)).toBeNull();
  });
});
