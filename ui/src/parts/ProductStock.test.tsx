import { newFiledId, type StockLine, type StockReply } from '@credo/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { stockDays, stockRows } from '../../tests/stockChanges';
import { DICTIONARIES } from '../i18n';
import { type CountAnswer, ProductStock, type ReceiveAnswer } from './ProductStock';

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
  holds: [],
  ...over,
});
const figures = () => screen.getAllByTestId('stock-figure').map((one) => one.textContent);
const drawn = (
  over: Partial<Parameters<typeof ProductStock>[0]> & {
    on?: (n: number, version: string) => Promise<CountAnswer>;
    in?: (n: number, version: string) => Promise<ReceiveAnswer>;
  },
) => {
  const { on, in: receive, ...rest } = over;
  const onCount = vi.fn(on ?? (() => Promise.resolve<CountAnswer>('counted')));
  const onReceive = vi.fn(receive ?? (() => Promise.resolve<ReceiveAnswer>('received')));
  draw(
    <ProductStock
      reply={reply()}
      unit="bao"
      canCount
      onCount={onCount}
      onReceive={onReceive}
      {...rest}
    />,
  );
  return Object.assign(onCount, { received: onReceive });
};

describe('A product’s stock', () => {
  // The days read against today: today is fixed (only the clock's date, the timers run), four days after the lines.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 20, 12) });
  });
  afterEach(() => vi.useRealTimers());

  it('own-stock#15: says nothing yet is 0 and 0 with no change, and offers the count', () => {
    drawn({});

    expect(figures()).toEqual(['0 bao', '0 bao']);
    expect(screen.getByText(words.hand)).toBeTruthy();
    expect(screen.getByText(words.held)).toBeTruthy();
    expect(screen.getByText(words.noChanges)).toBeTruthy();
    // nothing is held, so no list of what holds it
    expect(screen.queryByTestId('stock-holds')).toBeNull();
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
    const lines = stockRows();
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('DH-00012');
    expect(lines[0]).toContain('Lan');
    expect(lines[0]).toContain(
      words.lineHeldMore.replace('{{n}}', '2.5').replace('{{now}}', '2.5'),
    );
    expect(lines[0]).not.toContain(words.lineOut.split('{{now}}')[1]);
    expect(lines[1]).toContain(
      words.lineCounted.replace('{{now}}', '10').replace('{{diff}}', '+10'),
    );
    expect(lines[1]).toContain('Lan');
    // the order's code is a link to its page; both rows are of the one day, under one grey heading
    expect(screen.getByRole('link', { name: 'DH-00012' }).getAttribute('href')).toBe(
      `/orders/${order}`,
    );
    expect(stockDays()).toEqual(['16 Dec 2026']);
  });

  it('held-for#1: names under the figures each order that holds goods, newest first with its part, a link to the order where it is named; an order not named is "An order", and what the orders do not account for is "Held before"', () => {
    const order = newFiledId('orders', '2026-12-16', ULID);
    drawn({
      reply: reply({
        hand: 10_000,
        held: 6_500,
        holds: [{ id: order, number: 'DH-00012', held: 3_000 }, { held: 1_500 }],
      }),
    });

    const list = screen.getByTestId('stock-holds');
    expect(list.textContent).toContain(words.heldFor);
    expect(list.textContent).toBe(
      `${words.heldFor}DH-00012: 3 baoAn order: 1.5 baoHeld before: 2 bao`,
    );
    const link = screen.getByRole('link', { name: 'DH-00012' });
    expect(link.getAttribute('href')).toBe(`/orders/${order}`);
    // no gap before the colon
    expect(link.closest('.mantine-Group-root')!.getAttribute('style')).toContain(
      '--group-gap: 0rem;',
    );
  });

  it('held-for#1: says nothing of "Held before" where the orders account for all that is held', () => {
    drawn({ reply: reply({ hand: 10_000, held: 1_500, holds: [{ held: 1_500 }] }) });

    expect(screen.getByTestId('stock-holds').textContent).toBe(`${words.heldFor}An order: 1.5 bao`);
  });

  it('own-stock#1: the open box over a held figure is described by the line under it: how many are held and that they belong in the number', async () => {
    drawn({ reply: reply({ hand: 10_000, held: 2_500 }) });
    await user.click(screen.getByRole('button', { name: words.count }));

    const box = screen.getByRole('textbox', { name: words.counted.replace('{{unit}}', 'bao') });
    const said = words.heldLine.replace('{{held}}', '2.5').replace('{{unit}}', 'bao');
    const line = screen.getByText(said);
    const described = box.getAttribute('aria-describedby') ?? '';
    expect(document.getElementById(described)).toBe(line);
    // the line stands under the box
    expect(box.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('scr 12: the open count ends with its main act: Cancel, then Save the count', async () => {
    drawn({ reply: reply({ hand: 10_000 }) });
    await user.click(screen.getByRole('button', { name: words.count }));

    const foot = [words.cancel, words.save].map((name) => screen.getByRole('button', { name }));
    expect(
      foot[0].compareDocumentPosition(foot[1]) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('scr 10: the small labels (the two figures and the changes) are capitals from 768 and plain words on a phone', () => {
    const moves = [line({ hand: 10_000, handNow: 10_000 })];
    atWidth('wide');
    const wide = draw(
      <ProductStock
        reply={reply({ moves })}
        unit="bao"
        canCount
        onCount={vi.fn()}
        onReceive={vi.fn()}
      />,
    );
    for (const label of [words.hand, words.held, words.changes]) {
      expect(screen.getByText(label).getAttribute('style')).toContain('uppercase');
    }
    wide.unmount();

    atWidth('phone');
    draw(
      <ProductStock
        reply={reply({ moves })}
        unit="bao"
        canCount
        onCount={vi.fn()}
        onReceive={vi.fn()}
      />,
    );
    for (const label of [words.hand, words.held, words.changes]) {
      expect(screen.getByText(label).getAttribute('style') ?? '').not.toContain('uppercase');
    }
  });

  it('own-stock#1: the open box over nothing held has no description, and names its unit', async () => {
    drawn({ reply: reply({ hand: 10_000 }) });
    await user.click(screen.getByRole('button', { name: words.count }));

    const box = screen.getByRole('textbox', { name: words.counted.replace('{{unit}}', 'bao') });
    expect(box.getAttribute('aria-describedby')).toBeNull();
    expect(screen.queryByText(/held for orders too/)).toBeNull();
  });

  it('own-stock#2: a line whose order is not named says an order moved the figures, with no number', () => {
    drawn({
      reply: reply({
        hand: 10_000,
        held: 3_000,
        moves: [line({ cause: { kind: 'order' }, held: 3_000, heldNow: 3_000, handNow: 10_000 })],
      }),
    });

    const text = stockRows()[0];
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
    expect(stockRows()[0]).toContain(words.lineSame.replace('{{now}}', '-2'));
    expect(stockRows()[0]).not.toContain('(');
    // words-details#17: below zero in the danger tone with its minus; any other figure plain
    const [hand, held] = screen.getAllByTestId('stock-figure');
    expect(hand.getAttribute('style')).toContain('danger');
    expect(held.getAttribute('style') ?? '').not.toContain('danger');
  });

  it('words-details#17: a figure at zero is plain, and one at −3 is in the danger tone with its minus', () => {
    drawn({ reply: reply({ hand: -3_000, held: 0 }) });

    const [hand, held] = screen.getAllByTestId('stock-figure');
    expect(hand.textContent).toBe('-3 bao');
    expect(hand.getAttribute('style')).toContain('danger');
    expect(held.getAttribute('style') ?? '').not.toContain('danger');
  });

  it('words-details#15: each line says what moved: a count with its difference or none, goods out (and held down in the same press), goods back, goods held and let go', () => {
    const order = {
      kind: 'order' as const,
      id: newFiledId('orders', '2026-12-16', ULID),
      number: 'DH-00015',
    };
    drawn({
      reply: reply({
        hand: 10_000,
        held: 0,
        moves: [
          line({ cause: order, held: -2_000, heldNow: 0 }),
          line({ cause: order, hand: 2_000, handNow: 10_000 }),
          line({ cause: order, hand: -2_000, handNow: 8_000, held: -2_000, heldNow: 0 }),
          line({ cause: order, held: 2_000, heldNow: 2_000, handNow: 10_000 }),
          line({ hand: 0, handNow: 10_000 }),
          line({ hand: -3_000, handNow: 7_000 }),
        ],
      }),
    });

    const said = screen.getAllByRole('heading', { level: 5 }).map((one) => one.textContent);
    expect(said).toEqual([
      '2 released, 0 held now',
      '2 back, 10 in the warehouse',
      '2 out, 8 left in the warehouse, 0 held now',
      '2 more held, 2 held now',
      'Counted 10',
      'Counted 7 (-3)',
    ]);
  });

  it('own-stock#15: draws no button for one who may not count', () => {
    drawn({ canCount: false });

    expect(screen.queryByRole('button', { name: words.count })).toBeNull();
    expect(figures()).toHaveLength(2);
  });

  it('own-stock#15: says it is reading while there is no answer, and says a failed read', () => {
    draw(<ProductStock reply={null} unit="bao" canCount onCount={vi.fn()} onReceive={vi.fn()} />);
    expect(screen.getByText(words.reading)).toBeTruthy();
  });

  it('own-stock#15: says a read that failed', () => {
    draw(<ProductStock reply="failed" unit="bao" canCount onCount={vi.fn()} onReceive={vi.fn()} />);
    expect(screen.getByText(words.readFailed)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.count })).toBeNull();
  });

  it('own-stock#15: counts what was typed in thousandths, and closes the box once it is kept', async () => {
    const onCount = drawn({ reply: reply({ hand: 10_000 }) });

    await user.click(screen.getByRole('button', { name: words.count }));
    await user.type(
      screen.getByRole('textbox', { name: words.counted.replace('{{unit}}', 'bao') }),
      '12.5',
    );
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
    await user.type(
      screen.getByRole('textbox', { name: words.counted.replace('{{unit}}', 'bao') }),
      '-3',
    );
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
    await user.type(
      screen.getByRole('textbox', { name: words.counted.replace('{{unit}}', 'bao') }),
      '12',
    );
    await user.click(screen.getByRole('button', { name: words.save }));

    expect(
      await screen.findByText(words.moved.replace('{{value}}', '7.5').replace('{{unit}}', 'bao')),
    ).toBeTruthy();
    expect(
      screen.getByRole<HTMLInputElement>('textbox', {
        name: words.counted.replace('{{unit}}', 'bao'),
      }).value,
    ).toBe('12');
    answer = 'counted';
    await user.click(screen.getByRole('button', { name: words.save }));
    await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
    expect(onCount).toHaveBeenCalledTimes(2);
    expect(onCount).toHaveBeenLastCalledWith(12_000, ULID);
  });

  it('own-stock#15: a count that failed says so, keeps what was typed and the box open', async () => {
    drawn({ on: () => Promise.resolve('failed') });

    await user.click(screen.getByRole('button', { name: words.count }));
    await user.type(
      screen.getByRole('textbox', { name: words.counted.replace('{{unit}}', 'bao') }),
      '4',
    );
    await user.click(screen.getByRole('button', { name: words.save }));

    expect(await screen.findByText(words.countFailed)).toBeTruthy();
    expect(
      screen.getByRole<HTMLInputElement>('textbox', {
        name: words.counted.replace('{{unit}}', 'bao'),
      }).value,
    ).toBe('4');
  });
  it('goods-in: takes goods in by what was typed, in thousandths, and closes the box once it is kept', async () => {
    const onCount = drawn({ reply: reply({ hand: 10_000 }) });

    await user.click(screen.getByRole('button', { name: words.receive }));
    expect(screen.queryByText(/held for orders too/)).toBeNull();
    await user.type(
      screen.getByRole('textbox', { name: words.receiveBox.replace('{{unit}}', 'bao') }),
      '2.5',
    );
    await user.click(screen.getByRole('button', { name: words.receiveSave }));

    await waitFor(() =>
      expect(onCount.received).toHaveBeenCalledWith(2_500, ULID, expect.any(String)),
    );
    await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
    expect(onCount).not.toHaveBeenCalled();
  });

  it('goods-in: refuses nothing, 0 or text before asking, and says what the box wants', async () => {
    const onCount = drawn({});

    await user.click(screen.getByRole('button', { name: words.receive }));
    await user.click(screen.getByRole('button', { name: words.receiveSave }));
    expect(screen.getByText(words.receiveBad)).toBeTruthy();
    await user.type(
      screen.getByRole('textbox', { name: words.receiveBox.replace('{{unit}}', 'bao') }),
      '0',
    );
    await user.click(screen.getByRole('button', { name: words.receiveSave }));
    expect(screen.getByText(words.receiveBad)).toBeTruthy();
    expect(onCount.received).not.toHaveBeenCalled();
  });

  it('goods-in: a figure that moved says the new one and keeps what was typed; a failure says so', async () => {
    let answer: ReceiveAnswer = 'moved';
    const onCount = drawn({ reply: reply({ hand: 7_500 }), in: () => Promise.resolve(answer) });

    await user.click(screen.getByRole('button', { name: words.receive }));
    await user.type(
      screen.getByRole('textbox', { name: words.receiveBox.replace('{{unit}}', 'bao') }),
      '4',
    );
    await user.click(screen.getByRole('button', { name: words.receiveSave }));
    expect(
      await screen.findByText(words.moved.replace('{{value}}', '7.5').replace('{{unit}}', 'bao')),
    ).toBeTruthy();
    answer = 'failed';
    await user.click(screen.getByRole('button', { name: words.receiveSave }));
    expect(await screen.findByText(words.receiveFailed)).toBeTruthy();
    expect(
      screen.getByRole<HTMLInputElement>('textbox', {
        name: words.receiveBox.replace('{{unit}}', 'bao'),
      }).value,
    ).toBe('4');
    expect(onCount.received).toHaveBeenCalledTimes(2);
  });

  it('goods-in: begins with the count’s box open when asked', () => {
    drawn({ opened: true, typed: '3' });
    expect(
      screen.getByRole<HTMLInputElement>('textbox', {
        name: words.counted.replace('{{unit}}', 'bao'),
      }).value,
    ).toBe('3');
  });

  it('goods-in: says in the history how many were received and what stands now, and begins with the box open when asked', () => {
    drawn({
      receiving: true,
      typed: '5',
      reply: reply({
        hand: 15_000,
        moves: [line({ cause: { kind: 'received' }, hand: 5_000, handNow: 15_000 })],
      }),
    });
    expect(
      screen.getByRole<HTMLInputElement>('textbox', {
        name: words.receiveBox.replace('{{unit}}', 'bao'),
      }).value,
    ).toBe('5');
    expect(
      screen.getByText(words.lineReceived.replace('{{n}}', '5').replace('{{now}}', '15')),
    ).toBeTruthy();
  });

  it('customer-return: says in the history how many a customer returned and what stands now, the order named where it may be opened and said as an order where it may not', () => {
    const order = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
    drawn({
      reply: reply({
        hand: 8_500,
        moves: [
          line({
            cause: { kind: 'return', id: `O20261218${order}`, number: 'DH-00042' } as never,
            hand: 1_500,
            handNow: 8_500,
          }),
          line({ cause: { kind: 'return' }, hand: 500, handNow: 7_000 }),
        ],
      }),
    });
    expect(
      screen.getByText(words.lineReturned.replace('{{n}}', '1.5').replace('{{now}}', '8.5')),
    ).toBeTruthy();
    expect(
      screen.getByText(words.lineReturned.replace('{{n}}', '0.5').replace('{{now}}', '7')),
    ).toBeTruthy();
    expect(screen.getByText(words.byOrderHidden)).toBeTruthy();
    expect(screen.getByText('DH-00042')).toBeTruthy();
  });
});

describe('the names on a product’s stock', () => {
  const order = newFiledId('orders', '2026-12-16', ULID);
  const held = reply({
    hand: 10_000,
    held: 3_000,
    holds: [{ id: order, number: 'DH-00012', held: 3_000 }],
    moves: [line({ hand: 1_000, handNow: 10_000 })],
  });
  const reader = (staff: boolean) => ({
    name: 'Xem',
    root: false,
    permissions: { 'staff.canView': staff },
  });

  it('the held order’s number is a link on a phone too, where no row is the press', () => {
    atWidth('phone');
    drawn({ reply: held });

    const holds = screen.getByTestId('stock-holds');
    expect(within(holds).getByRole('link', { name: 'DH-00012' }).getAttribute('href')).toBe(
      `/orders/${order}`,
    );
  });

  it('who made a change is a link to their page for whoever may open staff, and words to anybody else', () => {
    atWidth('wide');
    drawn({ reply: held, user: reader(true) });
    expect(screen.getByRole('link', { name: BY.name }).getAttribute('href')).toBe(
      `/staff/${BY.id}`,
    );
    document.body.innerHTML = '';

    drawn({ reply: held, user: reader(false) });
    expect(screen.queryByRole('link', { name: BY.name })).toBeNull();
    expect(screen.getByText(BY.name)).toBeTruthy();
  });
});
