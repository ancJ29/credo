// What a shop's changes to its line do to orders already open: the two stock choices changed under an order leave
// figures that add up, and a step taken off leaves its orders going on from where a confirmed order stands.
import { describe, expect, it } from 'vitest';
import { DEMO_OWN_LINE, DEMO_PREPARED_LINE, DEMO_WAREHOUSE_LINE } from './demo';
import { flowKey, run, statusOf } from './flow';
import { type FlowRecord } from './flow-config';
import { movesFrom, statusWordOf } from './flow-read';
import { FLOW_KINDS } from './kinds';
import { flowOfLine, type Line } from './line';
import { givenAt } from './orders-flow';

type Press = Parameters<typeof run>[3][number];
type World = Map<string, { kind: string; record: FlowRecord }>;

const LINES = {
  hardware: DEMO_WAREHOUSE_LINE,
  own: DEMO_OWN_LINE,
  prepared: DEMO_PREPARED_LINE,
};

/** The line with each way of holding and taking out the goods it may choose, and with neither. */
const choices = (line: Line): Line[] => {
  const { stock: _stock, ...without } = line;
  const holds = ['confirmed', ...line.steps.map(({ key }) => key), null];
  const outs = line.left ? (['left', 'delivered'] as const) : (['delivered'] as const);
  return [
    without,
    ...holds.flatMap((hold) => outs.map((out) => ({ ...line, stock: { hold, out } }))),
  ];
};

/** An order of three, walked a press at a time, each press under the line as it then is. */
function shop() {
  const world: World = new Map([
    [
      flowKey('order', 'o'),
      {
        kind: 'order',
        record: {
          id: 'o',
          state: 'draft',
          request: null,
          lines: [{ productId: 'p', quantity: 3 }],
        },
      },
    ],
  ]);
  const figures = { hand: 10, held: 0 };
  const order = () => world.get(flowKey('order', 'o'))!.record;
  const note = () => world.get(flowKey('request', 'n'))!.record;
  const press = (line: Line, one: Press) => {
    const result = run(FLOW_KINDS, flowOfLine(line), world, [one]);
    if ('refused' in result) throw new Error(`${result.refused.reason} at ${result.refused.at}`);
    for (const { kind, record } of result.writes) {
      world.set(flowKey(kind, record.id), { kind, record });
    }
    for (const { items } of result.goods) {
      for (const { hand, held } of items) {
        figures.hand += hand / 1000;
        figures.held += held / 1000;
      }
    }
  };
  const button = (line: Line, name: string, next = order()) =>
    press(line, { kind: 'order', id: 'o', button: name, next });
  return {
    figures,
    order,
    note,
    press,
    confirm: (line: Line) => button(line, 'confirm', { ...order(), request: null }),
    move: (line: Line, to: string) => press(line, { kind: 'order', id: 'o', move: to }),
    give: (line: Line, part?: number) => {
      const lines = part === undefined ? undefined : [{ productId: 'p', quantity: part }];
      const config = flowOfLine(line);
      const from = statusOf(FLOW_KINDS, config, 'order', order());
      const given = givenAt(config);
      press(line, {
        kind: 'order',
        id: 'o',
        button: 'send',
        next: {
          ...order(),
          request: {
            id: 'n',
            day: '2026-12-01',
            ...(from === 'confirmed' ? {} : { from }),
            ...(lines === undefined ? {} : { part: lines }),
            ...(given === undefined ? {} : { landed: true }),
          },
        },
        made: [
          {
            kind: 'request',
            record: {
              id: 'n',
              number: 'n',
              state: 'waiting',
              order: { id: 'o' },
              day: '2026-12-01',
              lines: lines ?? order().lines,
              driver: { id: 'd' },
            },
          },
        ],
        ...(given === undefined ? {} : { status: given }),
      });
    },
    leave: (line: Line) => press(line, { kind: 'request', id: 'n', move: 'left' }),
    deliver: (line: Line) =>
      press(line, { kind: 'request', id: 'n', button: 'deliver', next: note() }),
    cancelNote: (line: Line) =>
      press(line, { kind: 'request', id: 'n', button: 'cancel', next: note() }),
    cancel: (line: Line) => button(line, 'cancel', { ...order(), request: null }),
  };
}

describe('the stock choices changed under an order', () => {
  it.each(Object.entries(LINES))(
    'leave the %s shop’s figures adding up: delivered, three are gone once or were never touched; cancelled, none are',
    (_name, line) => {
      const all = choices(line);
      const stories = [
        ['deliver', ['confirm', 'give', 'leave', 'deliver']],
        ['cancel', ['confirm', 'give', 'cancelNote', 'cancel']],
      ] as const;
      for (const [end, presses] of stories) {
        for (const before of all) {
          for (const after of all) {
            for (let at = 1; at < presses.length; at += 1) {
              const walk = shop();
              presses.forEach((name, n) => {
                const under = n < at ? before : after;
                if (name !== 'leave' || under.left) walk[name](under);
              });
              expect(walk.figures.held).toBe(0);
              if (end === 'cancel') expect(walk.figures.hand).toBe(10);
              else expect([7, 10]).toContain(walk.figures.hand);
              // a company that kept stock to the end has sent the goods out
              if (end === 'deliver' && after.stock) expect(walk.figures.hand).toBe(7);
            }
          }
        }
      }
    },
  );
});

describe('a step added, renamed, moved or removed', () => {
  const line = DEMO_WAREHOUSE_LINE;
  const added: Line = {
    ...line,
    steps: [...line.steps, { key: 'step-new', word: { vi: 'Đã gói', en: 'Packed' } }],
  };

  it('moves no figure by itself: the order’s next press alone does, from what it held', () => {
    const walk = shop();
    walk.confirm(added);
    walk.move(added, 'prepared');
    walk.move(added, 'step-new');
    const held = { ...walk.figures };
    for (const next of [
      { ...added, steps: [...added.steps].reverse() },
      { ...added, steps: added.steps.map((step) => ({ ...step, word: { vi: 'x', en: 'x' } })) },
      line,
    ]) {
      // a correction of the order settles its goods under the line as it now is
      walk.press(next, { kind: 'order', id: 'o', touch: walk.order() });
      expect(walk.figures).toEqual(held);
      expect(next.stock).toEqual(line.stock);
    }
  });

  it('removed, leaves its orders reading “Mới”, and they go on', () => {
    const walk = shop();
    walk.confirm(added);
    walk.move(added, 'prepared');
    walk.move(added, 'step-new');

    const config = flowOfLine(line);
    expect(statusWordOf(config, 'order', walk.order(), 'vi')).toBe(line.confirmed!.word.vi);
    const who = { root: true, permissions: {} };
    expect(movesFrom(config, 'order', walk.order(), who, 'vi').map(({ key }) => key)).toEqual([
      'prepared',
    ]);
    walk.move(line, 'prepared');
    walk.give(line);
    walk.leave(line);
    walk.deliver(line);
    expect(walk.figures).toEqual({ hand: 7, held: 0 });
  });

  it('removed under a waiting delivery, is not where the order is put back', () => {
    const walk = shop();
    walk.confirm(added);
    walk.move(added, 'prepared');
    walk.move(added, 'step-new');
    walk.give(added);
    walk.cancelNote(line);

    expect(statusOf(FLOW_KINDS, flowOfLine(line), 'order', walk.order())).toBe('confirmed');
    walk.cancel(line);
    expect(walk.figures).toEqual({ hand: 10, held: 0 });
  });
});

const word = (text: string) => ({ word: { vi: text, en: text } });
const TWO: Line = {
  steps: [
    { key: 'a', ...word('a') },
    { key: 'b', ...word('b') },
  ],
  given: { order: word('given') },
  left: { note: word('left') },
  stock: { hold: 'b', out: 'left' },
};
const reads = (line: Line, order: FlowRecord) =>
  statusOf(FLOW_KINDS, flowOfLine(line), 'order', order);
/** Confirmed, moved to "b" and given. */
const given = (line: Line) => {
  const walk = shop();
  walk.confirm(line);
  walk.move(line, 'a');
  walk.move(line, 'b');
  walk.give(line);
  return walk;
};

describe('a delivery step taken off under an order on the road', () => {
  it('the leaving turned off: the order reads the step it stood at, its goods held, and a note cancelled leaves it there', () => {
    const walk = given(TWO);
    walk.leave(TWO);
    const { left: _left, ...rest } = TWO;
    const off: Line = { ...rest, stock: { hold: 'b', out: 'delivered' } };

    expect(reads(off, walk.order())).toBe('b');
    walk.press(off, { kind: 'order', id: 'o', touch: walk.order() });
    expect(walk.figures).toEqual({ hand: 10, held: 3 });
    walk.cancelNote(off);
    expect(reads(off, walk.order())).toBe('b');
  });

  it('the order’s name taken off the give: the order reads the step it was given from', () => {
    const walk = given(TWO);
    const off: Line = { ...TWO, given: {} };

    expect(reads(off, walk.order())).toBe('b');
    walk.cancelNote(off);
    expect(reads(off, walk.order())).toBe('b');
  });

  it('a step it was given from, removed too: the order reads “Mới”, as does one a carrier took', () => {
    const walk = given(TWO);
    const none: Line = { steps: [] };
    expect(reads(none, walk.order())).toBe('confirmed');
    expect(reads(none, { id: 'c', state: 'confirmed', status: 'left', request: null })).toBe(
      'confirmed',
    );
  });
});

describe('a step a part was given from, removed while that part is on its way', () => {
  it('keeps the rest held, as the order then reads', () => {
    const line: Line = { ...TWO, stock: { hold: 'confirmed', out: 'left' } };
    const walk = shop();
    walk.confirm(line);
    walk.move(line, 'a');
    walk.move(line, 'b');
    walk.give(line, 1);
    const without: Line = { ...line, steps: [line.steps[0]] };

    walk.leave(without);

    expect(walk.figures).toEqual({ hand: 9, held: 2 });
  });
});
