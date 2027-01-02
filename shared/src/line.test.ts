import { describe, expect, it } from 'vitest';
import { DEMO_KINDS } from './demo-kinds';
import { flowKey, run } from './flow';
import { checkFlow, type FlowRecord } from './flow-config';
import {
  movesFrom,
  shownStatusOf,
  statusColour,
  statusWordOf,
  unpartedStatusOf,
} from './flow-read';
import { FLOW_KINDS } from './kinds';
import { checkLine, DEFAULT_LINE, flowOfLine, type Line } from './line';
import type { Order } from './orders';
import { givesNow, reportsNow } from './orders-flow';
import { stepsPassed } from './presses';

describe('a line that says nothing of how its steps are gone by', () => {
  // the snapshot was written by the code from before these settings: a company that turned on none of them runs the
  // very config it ran
  it.each([
    ['credo’s default', DEFAULT_LINE],
    ...DEMO_KINDS.filter((kind) => kind.flow && kind.key !== 'sportswear').map(
      (kind) => [kind.key, kind.flow!.line] as const,
    ),
  ] as const)('makes the config it made: %s', (_name, line) => {
    expect(JSON.stringify(flowOfLine(line))).toMatchSnapshot();
  });
});

const SPORTSWEAR = DEMO_KINDS.find((kind) => kind.key === 'sportswear')!.flow!.line;
const look = (word: string) => ({ word: { vi: word, en: word } });
const LINE: Line = {
  steps: [
    { key: 'a', ...look('a') },
    { key: 'side', aside: true, ...look('side') },
    { key: 'b', ...look('b') },
    { key: 'last', aside: true, ...look('last') },
  ],
};
const flow = flowOfLine(SPORTSWEAR);

const order = (more: object = {}): FlowRecord => ({
  id: 'o',
  state: 'confirmed',
  request: null,
  lines: [{ productId: 'p', quantity: 40 }],
  ...more,
});

describe('a driver who takes the goods first', () => {
  const note = (status?: string) => ({ id: 'n', state: 'waiting', ...(status ? { status } : {}) });
  const first: Line = { ...DEFAULT_LINE, left: { ...DEFAULT_LINE.left!, first: true } };

  it('reports a note only once it stands at the step "the goods left"', () => {
    const config = flowOfLine(first);
    expect(config.kinds['request'].reportFrom).toBe('left');
    expect(checkFlow(FLOW_KINDS, config)).toHaveProperty('flow');
    expect(reportsNow(config, note() as never)).toBe(false);
    expect(reportsNow(config, note('left') as never)).toBe(true);
  });

  it('holds no report back where the company did not tick it, or records no leaving', () => {
    const { left: _left, ...without } = DEFAULT_LINE;
    for (const line of [DEFAULT_LINE, without]) {
      const config = flowOfLine(line);
      expect(config.kinds['request']).not.toHaveProperty('reportFrom');
      expect(reportsNow(config, note() as never)).toBe(true);
    }
  });
});

describe('a step beside the path', () => {
  it('is reached from the step before it and left back or on, never from the step after, and the line runs', () => {
    const config = flowOfLine(LINE);
    expect(config.kinds.order.moves).toEqual([
      ['confirmed', 'a'],
      ['a', 'confirmed'],
      ['a', 'b'],
      ['b', 'a'],
      ['a', 'side'],
      ['side', 'a'],
      ['side', 'b'],
      // after the last step of the path: back alone
      ['b', 'last'],
      ['last', 'b'],
    ]);
    expect(checkFlow(FLOW_KINDS, config)).toHaveProperty('flow');
  });

  it('is passed by: a give passes the path’s steps and no side step, from a side step those after the one before it', () => {
    expect(stepsPassed(flow, { press: 'send' }, order())).toEqual([
      'order/found',
      'order/counted',
      'order/prepared',
      // the step a give lands on is asked by the give's list
      'request/waiting',
    ]);
    const carried = stepsPassed(flow, { press: 'outside', how: 'counter' }, order());
    expect(carried).toEqual(['order/found', 'order/counted', 'order/prepared']);
    expect(
      stepsPassed(flow, { press: 'outside', how: 'counter' }, order({ status: 'awaited' })),
    ).toEqual(carried);
  });
});

describe('a second step beside the path', () => {
  const who = { root: true, permissions: {} };
  const movesAt = (status: string) =>
    movesFrom(flow, 'order', order({ status }), who, 'vi').map(({ key }) => key);

  it('is reached from the step before it alone, left on or back, and passes no step', () => {
    expect(movesAt('found')).toEqual(['confirmed', 'short', 'counted']);
    expect(movesAt('short')).toEqual(['found', 'counted']);
    for (const from of ['confirmed', 'awaited', 'counted', 'prepared'])
      expect(movesAt(from)).not.toContain('short');
    const press = { press: 'move', kind: 'order', to: 'short' } as const;
    expect(stepsPassed(flow, press, order({ status: 'found' }))).toEqual([]);
    expect(givesNow(flow, order({ status: 'short' }))).toBe(false);
  });
});

describe('an order whose note waits', () => {
  const link = (more: object) => ({ id: 'n', day: '2026-12-01', ...more });

  it('reads as given at the step it is given from, where a correction and the presses after it bring it back', () => {
    // as the give, the correction and each press leave the link: landed, `from` moved with the order
    const back = order({ status: 'prepared', request: link({ landed: true, from: 'prepared' }) });
    expect(unpartedStatusOf(flow, back)).toBe('given');
  });

  it('reads its own step for a company that names no step to give from', () => {
    const line: Line = { ...LINE, given: { order: look('given') } };
    const waiting = order({ status: 'b', request: link({ from: 'b' }) });
    expect(unpartedStatusOf(flowOfLine(line), waiting)).toBe('b');
  });
});

describe('what a line may not say', () => {
  it.each([
    [{ giveFrom: 'gone' }, 'give'],
    [{ giveFrom: 'side' }, 'give'],
    [{ rest: 'gone' }, 'rest'],
    // goods are counted at a step of the path, with a side step right after it and a step of the path after that
    [{ count: 'gone' }, 'count'],
    [{ count: 'side' }, 'count'],
    [{ count: 'b' }, 'count'],
    [{ count: 'last' }, 'count'],
    [{ countAct: { vi: 'Cân', en: 'Weigh' } }, 'countAct'],
    [{ steps: [{ key: 'parted', ...look('x') }] }, 'key'],
  ])('refuses %o', (more, problem) => {
    expect(checkLine({ ...LINE, ...more })).toMatchObject({ problem });
  });

  it('takes the confirm and any step of the path as the one to give from, and any step for what is left', () => {
    expect(checkLine({ ...LINE, giveFrom: 'confirmed', rest: 'side' })).toHaveProperty('line');
    expect(checkLine({ ...LINE, giveFrom: 'b', rest: 'confirmed' })).toHaveProperty('line');
  });
});

describe('a line that counts no goods', () => {
  it('makes the config it made, and counting adds its three steps and nothing else', () => {
    const plain = flowOfLine(LINE);
    expect(plain.kinds['order']).not.toHaveProperty('count');
    const { count, ...order } = flowOfLine({ ...LINE, count: 'a' }).kinds['order'];
    expect(count).toEqual({ at: 'a', short: 'side', next: 'b' });
    expect(order).toStrictEqual(plain.kinds['order']);
  });
});

describe('the words of the count’s button', () => {
  const words = { vi: 'Cân bánh', en: 'Weigh' };

  it('are kept on a line that counts, change nothing the engine runs, and a line stored without reads as before', () => {
    const line = { ...LINE, count: 'a', countAct: words };
    expect(checkLine(line)).toMatchObject({ line: { countAct: words } });
    expect(flowOfLine(line)).toStrictEqual(flowOfLine({ ...LINE, count: 'a' }));
    expect(checkLine({ ...LINE, count: 'a' })).toStrictEqual({ line: { ...LINE, count: 'a' } });
  });

  it('are at most as long as a step’s name', () => {
    const long = { vi: 'x'.repeat(41), en: 'x' };
    expect(checkLine({ ...LINE, count: 'a', countAct: long })).toMatchObject({ problem: 'shape' });
  });
});

describe('an order given from one step, its rest sent back to another', () => {
  it('is given from that step alone', () => {
    expect(givesNow(flow, order())).toBe(false);
    expect(givesNow(flow, order({ status: 'awaited' }))).toBe(false);
    expect(givesNow(flow, order({ status: 'prepared' }))).toBe(true);
    expect(givesNow(flowOfLine(DEFAULT_LINE), order())).toBe(true);
  });

  const link = { id: 'n', day: '2026-12-01', part: [{ productId: 'p', quantity: 10 }] };
  const delivered = (more: object) => {
    const note = {
      id: 'n',
      state: 'waiting',
      order: { id: 'o' },
      day: '2026-12-01',
      number: 'GH-1',
      lines: [{ productId: 'p', quantity: 10 }],
    };
    const result = run(
      FLOW_KINDS,
      flow,
      new Map([
        [
          flowKey('order', 'o'),
          {
            kind: 'order',
            record: order({ status: 'prepared', request: { ...link, ...more } }),
          },
        ],
        [flowKey('request', 'n'), { kind: 'request', record: note }],
      ]),
      [{ kind: 'request', id: 'n', button: 'deliver', next: note }],
    );
    if ('refused' in result) throw new Error('refused');
    return result.writes.find(({ kind }) => kind === 'order')!.record;
  };

  it('goes, once a part is delivered, where the line said at the give, else where it stood', () => {
    expect(delivered({ from: 'prepared', after: 'awaited' }).status).toBe('awaited');
    expect(delivered({ from: 'prepared', after: 'confirmed' })).not.toHaveProperty('status');
    expect(delivered({ from: 'prepared' }).status).toBe('prepared');
  });

  it('reads "Giao 1 phần" until it is whole, the rest’s step beside it', () => {
    const part = delivered({ from: 'prepared', after: 'awaited' });
    expect(shownStatusOf(flow, part)).toBe('parted');
    expect(unpartedStatusOf(flow, part)).toBe('awaited');
    expect(statusWordOf(flow, 'order', part, 'vi')).toBe('Giao 1 phần');
    expect(statusColour(flow, 'order', 'parted')).toBe('hue-8');
    // a line that names no such reading says the step
    const plain = flowOfLine({ ...SPORTSWEAR, parted: undefined });
    expect(shownStatusOf(plain, part)).toBe('awaited');
  });
});

describe('an order on its way as the line changes, as today’s line stored it', () => {
  // today's line kept the order's step while its note waited: no `landed`, no `after`
  const stored = (more: object = {}) => order({ status: 'prepared', ...more });
  const note = {
    id: 'n',
    state: 'waiting',
    order: { id: 'o' },
    day: '2026-12-01',
    number: 'GH-1',
    lines: [{ productId: 'p', quantity: 40 }],
  };
  const given = stored({ request: { id: 'n', day: '2026-12-01', from: 'prepared' } });
  const press = (button: 'deliver' | 'cancel', record: FlowRecord, lines = note.lines) => {
    const one = { ...note, lines };
    const result = run(
      FLOW_KINDS,
      flow,
      new Map([
        [flowKey('order', 'o'), { kind: 'order', record }],
        [flowKey('request', 'n'), { kind: 'request', record: one }],
      ]),
      [{ kind: 'request', id: 'n', button, next: one }],
    );
    if ('refused' in result) throw new Error('refused');
    return result.writes.find(({ kind }) => kind === 'order')!.record as unknown as Order;
  };

  it('can be given at "prepared"', () => {
    expect(shownStatusOf(flow, stored())).toBe('prepared');
    expect(givesNow(flow, stored())).toBe(true);
  });

  it('reads "Chờ lấy hàng" with a note waiting, and ends whole, cancelled or in part', () => {
    expect(statusWordOf(flow, 'order', given, 'vi')).toBe('Chờ lấy hàng');
    expect(press('deliver', given).state).toBe('fulfilled');
    const cancelled = press('cancel', given) as unknown as FlowRecord;
    expect(shownStatusOf(flow, cancelled)).toBe('prepared');
    const part = press('deliver', given, [{ productId: 'p', quantity: 10 }]);
    expect(part.request).toBeNull();
    expect(shownStatusOf(flow, part as unknown as FlowRecord)).toBe('parted');
    expect(unpartedStatusOf(flow, part as unknown as FlowRecord)).toBe('prepared');
  });

  it('reads its given name where it was given from the confirm itself', () => {
    const early = order({ request: { id: 'n', day: '2026-12-01' } });
    expect(unpartedStatusOf(flow, early)).toBe('given');
  });

  it('counts a side step at the confirm’s place where the company named no look for the confirm', () => {
    const plain = flowOfLine({ ...LINE, giveFrom: 'b' });
    expect(
      stepsPassed(plain, { press: 'outside', how: 'counter' }, order({ status: 'side' })),
    ).toEqual(stepsPassed(plain, { press: 'outside', how: 'counter' }, order({ status: 'a' })));
    const first = flowOfLine({
      steps: [{ key: 'side', aside: true, ...look('s') }, LINE.steps[0]],
    });
    expect(
      stepsPassed(first, { press: 'outside', how: 'counter' }, order({ status: 'side' })),
    ).toEqual(stepsPassed(first, { press: 'outside', how: 'counter' }, order()));
  });

  it('reads "Chờ kiểm hàng" at a step the line no longer has', () => {
    expect(statusWordOf(flow, 'order', order({ status: 'accepted' }), 'vi')).toBe('Chờ kiểm hàng');
  });
});
