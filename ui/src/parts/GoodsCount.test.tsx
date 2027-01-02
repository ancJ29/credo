import { flowOfLine, type Line, type OrderDoc } from '@credo/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { GivenUp } from './GivenUp';
import { GoodsCount } from './GoodsCount';
import { ShortSheet } from './ShortAnswer';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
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
