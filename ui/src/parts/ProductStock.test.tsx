import { newFiledId, type StockLine, type StockReply } from '@credo/shared';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { type CountAnswer, ProductStock } from './ProductStock';

const words = DICTIONARIES.en.lists.stock;
const user = userEvent.setup({ delay: null });

const ULID = '01ARYZ6S41TSV4RRFFQ69G5FAV';
const BY = { id: '01CCCCCCCCCCCCCCCCCCCCCCCC', code: 'EMP-0002', name: 'Lan' };
const line = (over: Partial<StockLine>): StockLine => ({
  id: newFiledId('stockMoves', '2026-12-16', ULID),
  cause: { kind: 'count' },
  by: BY,
  at: Date.UTC(2026, 11, 16, 9, 0, 0),
  from: null,
  to: null,
  hand: 0,
  held: 0,
  handNow: 0,
  heldNow: 0,
  ...over,
});
const reply = (over: Partial<StockReply> = {}): StockReply => ({
  id: '01BX5ZZKBKACTAV9WEVGEMMVRY',
  kept: true,
  version: ULID,
  hand: 0,
  held: 0,
  moves: [],
  ...over,
});
const figures = () => screen.getAllByTestId('stock-figure').map((one) => one.textContent);
const drawn = (
  over: Partial<Parameters<typeof ProductStock>[0]> & {
    on?: (n: number, version: string) => Promise<CountAnswer>;
  },
) => {
  const { on, ...rest } = over;
  const onCount = vi.fn(on ?? (() => Promise.resolve<CountAnswer>('counted')));
  draw(<ProductStock reply={reply()} unit="bao" canCount onCount={onCount} {...rest} />);
  return onCount;
};

describe('A product’s stock', () => {
  it('own-stock#15: says nothing yet is 0 and 0 with no change, and offers the count', () => {
    drawn({});

    expect(figures()).toEqual(['0 bao', '0 bao']);
    expect(screen.getByText(words.hand)).toBeTruthy();
    expect(screen.getByText(words.held)).toBeTruthy();
    expect(screen.getByText(words.noChanges)).toBeTruthy();
    expect(screen.getByRole('button', { name: words.count })).toBeTruthy();
  });

  it('own-stock#15: shows the two figures in the unit and a line a change: when, what moved it, who, the difference and the figure left', () => {
    const order = newFiledId('orders', '2026-12-16', ULID);
    drawn({
      reply: reply({
        hand: 10_000,
        held: 2_500,
        moves: [
          line({
            cause: { kind: 'order', id: order, number: 'DH-00012' },
            held: 2_500,
            heldNow: 2_500,
            handNow: 10_000,
          }),
          line({ hand: 10_000, handNow: 10_000 }),
        ],
      }),
    });

    expect(figures()).toEqual(['10 bao', '2.5 bao']);
    const lines = screen.getAllByTestId('stock-line').map((one) => one.textContent ?? '');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('Order DH-00012');
    expect(lines[0]).toContain('Lan');
    expect(lines[0]).toContain('held +2.5, now 2.5');
    expect(lines[0]).not.toContain('warehouse');
    expect(lines[1]).toContain('Counted');
    expect(lines[1]).toContain('warehouse +10, now 10');
  });

  it('own-stock#1: the open box over a held figure says how many are held and that they belong in the number; with nothing held it reads as before', async () => {
    drawn({ reply: reply({ hand: 10_000, held: 2_500 }) });
    await user.click(screen.getByRole('button', { name: words.count }));

    expect(
      screen.getByText(words.heldLine.replace('{{held}}', '2.5').replace('{{unit}}', 'bao')),
    ).toBeTruthy();
    expect(screen.queryByText(words.countedLine.replace('{{unit}}', 'bao'))).toBeNull();
  });

  it('own-stock#1: the open box over nothing held reads as today', async () => {
    drawn({ reply: reply({ hand: 10_000 }) });
    await user.click(screen.getByRole('button', { name: words.count }));

    expect(screen.getByText(words.countedLine.replace('{{unit}}', 'bao'))).toBeTruthy();
    expect(screen.queryByText(/held for orders belong/)).toBeNull();
  });

  it('own-stock#2: a line whose order is not named says an order moved the figures, with no number', () => {
    drawn({
      reply: reply({
        hand: 10_000,
        held: 3_000,
        moves: [line({ cause: { kind: 'order' }, held: 3_000, heldNow: 3_000, handNow: 10_000 })],
      }),
    });

    const text = screen.getByTestId('stock-line').textContent ?? '';
    expect(text).toContain(words.byOrderHidden);
    expect(text).not.toContain('DH-');
  });

  it('own-stock#15: shows a figure below zero as it is, and a count that changed nothing as a line of no difference', () => {
    drawn({
      reply: reply({
        hand: -2_000,
        held: 5_000,
        moves: [line({ hand: 0, handNow: -2_000 })],
      }),
    });

    expect(figures()).toEqual(['-2 bao', '5 bao']);
    expect(screen.getByTestId('stock-line').textContent).toContain('warehouse 0, now -2');
  });

  it('own-stock#15: draws no button for one who may not count', () => {
    drawn({ canCount: false });

    expect(screen.queryByRole('button', { name: words.count })).toBeNull();
    expect(figures()).toHaveLength(2);
  });

  it('own-stock#15: says it is reading while there is no answer, and says a failed read', () => {
    draw(<ProductStock reply={null} unit="bao" canCount onCount={vi.fn()} />);
    expect(screen.getByText(words.reading)).toBeTruthy();
  });

  it('own-stock#15: says a read that failed', () => {
    draw(<ProductStock reply="failed" unit="bao" canCount onCount={vi.fn()} />);
    expect(screen.getByText(words.readFailed)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.count })).toBeNull();
  });

  it('own-stock#15: counts what was typed in thousandths, and closes the box once it is kept', async () => {
    const onCount = drawn({ reply: reply({ hand: 10_000 }) });

    await user.click(screen.getByRole('button', { name: words.count }));
    await user.type(screen.getByRole('textbox', { name: words.counted }), '12.5');
    await user.click(screen.getByRole('button', { name: words.save }));

    await waitFor(() => expect(onCount).toHaveBeenCalledWith(12_500, ULID));
    await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
    expect(screen.getByRole('button', { name: words.count })).toBeTruthy();
  });

  it('own-stock#15: refuses text that is no count before asking, and cancel closes the box with nothing asked', async () => {
    const onCount = drawn({});

    await user.click(screen.getByRole('button', { name: words.count }));
    await user.click(screen.getByRole('button', { name: words.save }));
    expect(screen.getByText(words.bad)).toBeTruthy();
    await user.type(screen.getByRole('textbox', { name: words.counted }), '-3');
    await user.click(screen.getByRole('button', { name: words.save }));
    expect(onCount).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: words.cancel }));
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(onCount).not.toHaveBeenCalled();
  });

  it('own-stock#15: a count that met a figure that moved says the new one and keeps what was typed, and pressed again it is kept', async () => {
    let answer: CountAnswer = 'moved';
    const onCount = drawn({ reply: reply({ hand: 7_500 }), on: () => Promise.resolve(answer) });

    await user.click(screen.getByRole('button', { name: words.count }));
    await user.type(screen.getByRole('textbox', { name: words.counted }), '12');
    await user.click(screen.getByRole('button', { name: words.save }));

    expect(
      await screen.findByText(words.moved.replace('{{value}}', '7.5').replace('{{unit}}', 'bao')),
    ).toBeTruthy();
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: words.counted }).value).toBe('12');
    answer = 'counted';
    await user.click(screen.getByRole('button', { name: words.save }));
    await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
    expect(onCount).toHaveBeenCalledTimes(2);
    expect(onCount).toHaveBeenLastCalledWith(12_000, ULID);
  });

  it('own-stock#15: a count that failed says so, keeps what was typed and the box open', async () => {
    drawn({ on: () => Promise.resolve('failed') });

    await user.click(screen.getByRole('button', { name: words.count }));
    await user.type(screen.getByRole('textbox', { name: words.counted }), '4');
    await user.click(screen.getByRole('button', { name: words.save }));

    expect(await screen.findByText(words.countFailed)).toBeTruthy();
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: words.counted }).value).toBe('4');
  });
});
