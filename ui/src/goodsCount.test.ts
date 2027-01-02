import { flowOfLine, type Line, type Order, type OrderLine } from '@credo/shared';
import i18next from 'i18next';
import { describe, expect, it } from 'vitest';
import {
  allCounted,
  countLines,
  countOf,
  type Counting,
  dropCount,
  keepCount,
  keptCount,
  shortByProduct,
  shortSaid,
  typed,
  unitsShort,
} from './goodsCount';
import { DICTIONARIES } from './i18n';

const size = (of: string, quantity: number) => ({ of: { size: of }, quantity });
const fields = [{ key: 'size', label: { vi: 'Cỡ', en: 'Size' } }];
const shirt: OrderLine = {
  productId: 'a',
  code: 'AT-02',
  name: 'Áo thun',
  unit: 'cái',
  quantity: 15,
  picks: { fields, cells: [size('M', 5), size('L', 10)] },
};
const bra: OrderLine = { productId: 'b', code: 'AB-01', name: 'Áo bra', unit: 'đôi', quantity: 12 };
const lines = [shirt, bra];
const fresh: Counting = { ticks: {}, texts: {} };

describe('the count of an order’s lines', () => {
  const drawn = countLines(lines, [], 'vi', 'Có');

  it('opens each box at what is ordered, or less by what was counted missing', () => {
    expect(Object.values(drawn[0].opening)).toEqual(['5', '10']);
    expect(Object.values(drawn[1].opening)).toEqual(['12']);
    const again = countLines(
      lines,
      [
        { productId: 'a', quantity: 8, cells: [size('L', 8)] },
        { productId: 'b', quantity: 2 },
      ],
      'vi',
      'Có',
    );
    expect(Object.values(again[0].opening)).toEqual(['5', '2']);
    expect(Object.values(again[1].opening)).toEqual(['10']);
  });

  it('takes a box no size and colour stands for as holding nothing', () => {
    const of = (s: string, colour: string) => ({ of: { size: s, colour }, quantity: 2 });
    const two: OrderLine = {
      ...shirt,
      quantity: 4,
      picks: {
        fields: [...fields, { key: 'colour', label: { vi: 'Màu', en: 'Colour' } }],
        cells: [of('M', 'Đen'), of('L', 'Hồng')],
      },
    };
    const [held] = countLines([two], [], 'vi', 'Có');
    const ids = held.grid.blocks.flatMap((block) => block.boxes.map((box) => box.id));
    const empty = ids.find((id) => held.most[id] === undefined)!;
    const read = countOf([held], typed(fresh, held, { ...held.opening }, 'vi'), 'vi');
    expect([read.short, read.bad]).toEqual([[], false]);
    const typedThere = typed(fresh, held, { ...held.opening, [empty]: '1' }, 'vi');
    expect(countOf([held], typedThere, 'vi').bad).toBe(true);
  });

  it('counts a product by itself as a figure is lowered, and says what is missing by its sizes', () => {
    const [m, l] = Object.keys(drawn[0].opening);
    const lowered = typed(fresh, drawn[0], { [m]: '5', [l]: '2' }, 'vi');
    expect(lowered.ticks).toEqual({ a: true });
    const read = countOf(drawn, lowered, 'vi');
    expect(read.short).toEqual([{ productId: 'a', quantity: 8, cells: [size('L', 8)] }]);
    expect(read.missing).toEqual([{ unit: 'cái', quantity: 8 }]);
    expect(read.left.map(({ line }) => line.productId)).toEqual(['b']);
    expect(read.bad).toBe(false);
    const back = typed(lowered, drawn[0], { [m]: '5', [l]: '10' }, 'vi');
    expect(back.ticks).toEqual({ a: true });
    expect(countOf(drawn, back, 'vi').short).toEqual([]);
    // a line with no sizes, emptied, is all missing
    const none = typed(fresh, drawn[1], { '[]': '' }, 'vi');
    expect(countOf(drawn, none, 'vi').short).toEqual([{ productId: 'b', quantity: 12 }]);
    expect(typed(fresh, drawn[1], { '[]': '12' }, 'vi').ticks).toEqual({});
  });

  it('counts every product at once, no figure, shortage or tick there changed', () => {
    const lowered = typed(fresh, drawn[1], { '[]': '10' }, 'vi');
    const all = allCounted(drawn, lowered);
    expect(all.ticks).toEqual({ a: true, b: true });
    expect(all.texts).toBe(lowered.texts);
    expect(countOf(drawn, all, 'vi').short).toEqual([{ productId: 'b', quantity: 2 }]);
    expect(lowered.ticks).toEqual({ b: true });
  });

  it('is wrong with more than is ordered, or no quantity', () => {
    expect(countOf(drawn, typed(fresh, drawn[1], { '[]': '13' }, 'vi'), 'vi').bad).toBe(true);
    expect(countOf(drawn, typed(fresh, drawn[1], { '[]': 'x' }, 'vi'), 'vi').bad).toBe(true);
  });

  it('keeps what was typed of an order until its goods change or it is let go', () => {
    const counted = { ticks: { a: true }, texts: {} };
    keepCount('o', 'goods', counted);
    expect(keptCount('o', 'goods', fresh)).toBe(counted);
    expect(keptCount('o', 'other', fresh)).toBe(fresh);
    dropCount('o');
    expect(keptCount('o', 'goods', fresh)).toBe(fresh);
  });
});

describe('what a shortage says', () => {
  const look = (word: string) => ({ word: { vi: word, en: word } });
  const line: Line = {
    steps: [
      { key: 'found', ...look('f') },
      { key: 'short', aside: true, ...look('s') },
      { key: 'counted', ...look('c') },
    ],
    count: 'found',
  };
  const flow = flowOfLine(line);
  const order = (more: Partial<Order>): Order =>
    ({
      state: 'confirmed',
      lines,
      count: { at: 0, by: { id: null, name: 'p' }, short: [{ productId: 'b', quantity: 2 }] },
      ...more,
    }) as Order;

  it('is marked on a confirmed order alone, and asks the customer until answered', async () => {
    await i18next.init({
      lng: 'vi',
      resources: { vi: { translation: DICTIONARIES.vi } },
    });
    const t = i18next.t;
    expect(unitsShort(lines, shortByProduct(flow, order({})))).toEqual([
      { unit: 'đôi', quantity: 2 },
    ]);
    expect(shortSaid(t, flow, order({}), 'vi')).toBe('Thiếu 2 đôi, cần hỏi khách');
    const answered = order({});
    answered.count!.answer = 'wait';
    expect(shortSaid(t, flow, answered, 'vi')).toBe('Thiếu 2 đôi');
    expect(shortSaid(t, flow, order({ state: 'cancelled' }), 'vi')).toBeUndefined();
    expect(shortSaid(t, flow, order({ count: undefined }), 'vi')).toBeUndefined();
  });
});
