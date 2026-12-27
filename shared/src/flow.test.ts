import { describe, expect, it } from 'vitest';
import {
  DEMO_GIVEN_CONFIG,
  DEMO_OWN_STATUSES,
  DEMO_PREPARED,
  DEMO_WAREHOUSE,
  OWN_STOCK_QUANTITY,
  OWN_STOCK_START,
  OWN_STOCK_STORIES,
} from './demo';
import { type FlowPress, type FlowResult, flowKey, run, statusOf } from './flow';
import { checkFlow, type FlowConfig, type FlowKinds, type FlowRecord } from './flow-config';
import type { GoodsChange } from './flow-goods';
import { DEFAULT_LINE, flowOfLine } from './line';
import { FLOW_KINDS } from './kinds';
import { BARE_FLOW, DEFAULT_FLOW, givenAt, outsideSentAt } from './orders-flow';

type World = Map<string, { kind: string; record: FlowRecord }>;

const worldOf = (...records: [string, FlowRecord][]): World =>
  new Map(records.map(([kind, record]) => [flowKey(kind, record.id), { kind, record }]));
/** The world after a run's writes. */
const after = (world: World, result: FlowResult): World => {
  if ('refused' in result) throw new Error(`refused: ${result.refused.reason}`);
  const next = new Map(world);
  for (const { kind, record } of result.writes)
    next.set(flowKey(kind, record.id), { kind, record });
  return next;
};
const recordOf = (world: World, kind: string, id: string) => world.get(flowKey(kind, id))!.record;

const LINES = [{ productId: 'P1', quantity: 3 }];
const order = (state: string, request: string | null = 'D1', status?: string): FlowRecord => ({
  id: 'O1',
  state,
  ...(status ? { status } : {}),
  request: request ? { id: request, day: '2026-12-01' } : null,
  lines: LINES,
});
const delivery = (state: string, status?: string): FlowRecord => ({
  id: 'D1',
  number: 'GH-00001',
  state,
  ...(status ? { status } : {}),
  order: { id: 'O1' },
  day: '2026-12-02',
  lines: LINES,
});
const pair = (o: string, d: string, oStatus?: string, dStatus?: string) =>
  worldOf(['order', order(o, 'D1', oStatus)], ['request', delivery(d, dStatus)]);

const deliver = (world: World): FlowPress => ({
  kind: 'request',
  id: 'D1',
  button: 'deliver',
  next: { ...recordOf(world, 'request', 'D1'), state: 'delivered' },
});
const cancelDelivery = (world: World): FlowPress => ({
  kind: 'request',
  id: 'D1',
  button: 'cancel',
  next: { ...recordOf(world, 'request', 'D1'), state: 'cancelled' },
});
const cancelOrder = (world: World): FlowPress => ({
  kind: 'order',
  id: 'O1',
  button: 'cancel',
  next: { ...recordOf(world, 'order', 'O1'), request: null },
});

const reopenOrder = (world: World): FlowPress => ({
  kind: 'order',
  id: 'O1',
  button: 'reopen',
  next: { ...recordOf(world, 'order', 'O1'), state: 'draft', request: null },
});

describe('the flow engine on the default config', () => {
  it("own-statuses#6: runs today's three: delivered fulfils its order and writes the link's day for the last time", () => {
    const world = pair('confirmed', 'waiting');
    const result = run(FLOW_KINDS, DEFAULT_FLOW, world, [deliver(world)]);
    const next = after(world, result);
    expect(recordOf(next, 'request', 'D1')).toEqual({ ...delivery('delivered') });
    expect(recordOf(next, 'order', 'O1')).toEqual({
      id: 'O1',
      state: 'fulfilled',
      request: { id: 'D1', day: '2026-12-02' },
      lines: LINES,
    });
    expect(result).toMatchObject({
      moved: [
        { kind: 'order', id: 'O1', from: 'confirmed', to: 'fulfilled', rule: 'delivered-fulfils' },
      ],
      passed: [],
    });
  });

  it('own-statuses#6: a delivery cancelled leaves its order confirmed and no longer naming it, nothing moved', () => {
    const world = pair('confirmed', 'waiting');
    const result = run(FLOW_KINDS, DEFAULT_FLOW, world, [cancelDelivery(world)]);
    const next = after(world, result);
    expect(recordOf(next, 'order', 'O1')).toEqual({
      id: 'O1',
      state: 'confirmed',
      request: null,
      dropped: { number: 'GH-00001', day: '2026-12-02' },
      lines: LINES,
    });
    expect(recordOf(next, 'request', 'D1').state).toBe('cancelled');
    expect(result).toMatchObject({ moved: [], passed: [] });
  });

  it('a delivery cancelled with a reason leaves it on its order as dropped, and an order cancelled with one gives it to its waiting delivery', () => {
    const world = pair('confirmed', 'waiting');
    const dropped = after(
      world,
      run(FLOW_KINDS, DEFAULT_FLOW, world, [
        {
          ...cancelDelivery(world),
          next: {
            ...recordOf(world, 'request', 'D1'),
            state: 'cancelled',
            cancelReason: 'Khách vắng',
          },
        },
      ]),
    );
    expect(recordOf(dropped, 'order', 'O1')).toMatchObject({
      request: null,
      dropped: { number: 'GH-00001', reason: 'Khách vắng', day: '2026-12-02' },
    });
    const both = after(
      world,
      run(FLOW_KINDS, DEFAULT_FLOW, world, [
        {
          ...cancelOrder(world),
          next: { ...recordOf(world, 'order', 'O1'), request: null, cancelReason: 'Hết hàng' },
        },
      ]),
    );
    expect(recordOf(both, 'request', 'D1')).toMatchObject({
      state: 'cancelled',
      cancelReason: 'Hết hàng',
    });
    // an order cancelled with no reason gives its delivery none
    const bare = after(world, run(FLOW_KINDS, DEFAULT_FLOW, world, [cancelOrder(world)]));
    expect('cancelReason' in recordOf(bare, 'request', 'D1')).toBe(false);
  });

  it('own-statuses#6: an order cancelled cancels its waiting delivery, and the default carries no rule to free the order', () => {
    const world = pair('confirmed', 'waiting');
    const result = run(FLOW_KINDS, DEFAULT_FLOW, world, [cancelOrder(world)]);
    const next = after(world, result);
    expect(recordOf(next, 'order', 'O1')).toEqual({
      id: 'O1',
      state: 'cancelled',
      request: null,
      lines: LINES,
    });
    expect(recordOf(next, 'request', 'D1').state).toBe('cancelled');
    expect(result).toMatchObject({
      moved: [{ kind: 'request', id: 'D1', from: 'waiting', to: 'cancelled', rule: null }],
      passed: [],
    });
  });

  it('own-statuses#6: the engine’s own rules, with no step of a company, pass the rule that would free the order once a press moved it', () => {
    const world = pair('confirmed', 'waiting');
    const result = run(FLOW_KINDS, BARE_FLOW, world, [cancelOrder(world)]);
    expect(recordOf(after(world, result), 'request', 'D1').state).toBe('cancelled');
    expect(result).toMatchObject({
      moved: [{ kind: 'request', id: 'D1', from: 'waiting', to: 'cancelled', rule: null }],
      passed: ['cancelled-frees'],
    });
  });

  it('back-to-draft: an order taken back to draft cancels its waiting delivery, with no reason, and the default carries no rule to free it', () => {
    const world = pair('confirmed', 'waiting');
    const result = run(FLOW_KINDS, DEFAULT_FLOW, world, [reopenOrder(world)]);
    const next = after(world, result);
    expect(recordOf(next, 'order', 'O1')).toMatchObject({ state: 'draft', request: null });
    expect(recordOf(next, 'request', 'D1').state).toBe('cancelled');
    expect('cancelReason' in recordOf(next, 'request', 'D1')).toBe(false);
    expect(result).toMatchObject({
      moved: [{ kind: 'request', id: 'D1', from: 'waiting', to: 'cancelled', rule: null }],
      passed: [],
    });
  });

  it('back-to-draft: an order with no delivery, one already delivered or a delivery that is gone has none to cancel', () => {
    const bare = worldOf(['order', order('confirmed', null)]);
    expect(run(FLOW_KINDS, DEFAULT_FLOW, bare, [reopenOrder(bare)])).toMatchObject({ moved: [] });
    const done = pair('confirmed', 'delivered');
    const kept = run(FLOW_KINDS, DEFAULT_FLOW, done, [reopenOrder(done)]);
    expect(kept).toMatchObject({ moved: [] });
    expect(recordOf(after(done, kept), 'request', 'D1').state).toBe('delivered');
    const gone = worldOf(['order', order('confirmed', 'D1')]);
    expect(run(FLOW_KINDS, DEFAULT_FLOW, gone, [reopenOrder(gone)])).toMatchObject({ moved: [] });
  });

  it('back-to-draft: only a confirmed order is taken back; a draft or a cancelled one is refused', () => {
    for (const state of ['draft', 'cancelled', 'fulfilled']) {
      const world = worldOf(['order', order(state, null)]);
      expect(run(FLOW_KINDS, DEFAULT_FLOW, world, [reopenOrder(world)])).toHaveProperty('refused');
    }
  });

  it('own-statuses#6: a draft cancelled has no delivery to cancel, and a send makes one without moving', () => {
    const draft = worldOf(['order', order('draft', null)]);
    const cancelled = run(FLOW_KINDS, DEFAULT_FLOW, draft, [
      { kind: 'order', id: 'O1', button: 'cancel', next: recordOf(draft, 'order', 'O1') },
    ]);
    expect(cancelled).toMatchObject({ moved: [], passed: [] });
    const confirmed = worldOf(['order', order('confirmed', null)]);
    const made = { kind: 'request', record: delivery('waiting') };
    const sent = run(FLOW_KINDS, DEFAULT_FLOW, confirmed, [
      {
        kind: 'order',
        id: 'O1',
        button: 'send',
        next: { ...recordOf(confirmed, 'order', 'O1'), request: { id: 'D1', day: '2026-12-02' } },
        made: [made],
      },
    ]);
    expect(sent).toMatchObject({ writes: [made, { kind: 'order' }], moved: [], passed: [] });
  });

  it('own-statuses#6: stores no status where a company sets nothing', () => {
    const world = pair('confirmed', 'waiting');
    const result = run(FLOW_KINDS, DEFAULT_FLOW, world, [deliver(world)]);
    for (const { record } of 'writes' in result ? result.writes : []) {
      expect('status' in record).toBe(false);
    }
  });
});

describe("the flow engine on a company's own statuses", () => {
  const own = (world: World, press: FlowPress) =>
    run(FLOW_KINDS, DEMO_OWN_STATUSES, world, [press]);

  it('own-statuses#8: the driver\'s "Đang giao" moves the order there, Delivered moves it to done, and a cancel brings it back', () => {
    const start = pair('confirmed', 'waiting');
    const picked = own(start, { kind: 'request', id: 'D1', move: 'picked-up' });
    const onTheWay = after(start, picked);
    expect(recordOf(onTheWay, 'request', 'D1')).toMatchObject({
      state: 'waiting',
      status: 'picked-up',
    });
    expect(recordOf(onTheWay, 'order', 'O1')).toMatchObject({
      state: 'confirmed',
      status: 'on-the-way',
    });
    expect(picked).toMatchObject({
      moved: [{ id: 'O1', from: 'confirmed', to: 'on-the-way', rule: 'on-its-way' }],
    });

    const done = own(onTheWay, deliver(onTheWay));
    const fulfilled = after(onTheWay, done);
    expect(recordOf(fulfilled, 'order', 'O1')).toMatchObject({ state: 'fulfilled' });
    expect('status' in recordOf(fulfilled, 'order', 'O1')).toBe(false);
    expect(done).toMatchObject({ moved: [{ id: 'O1', from: 'on-the-way', to: 'fulfilled' }] });

    const back = after(onTheWay, own(onTheWay, cancelDelivery(onTheWay)));
    expect(recordOf(back, 'order', 'O1')).toEqual({
      id: 'O1',
      state: 'confirmed',
      request: null,
      dropped: { number: 'GH-00001', day: '2026-12-02' },
      lines: LINES,
      goods: 'held',
    });
  });

  it('own-statuses#8: a move back to waiting puts the order back to "Chờ giao"', () => {
    const start = pair('confirmed', 'waiting', 'on-the-way', 'picked-up');
    const back = after(start, own(start, { kind: 'request', id: 'D1', move: 'waiting' }));
    expect('status' in recordOf(back, 'order', 'O1')).toBe(false);
    expect('status' in recordOf(back, 'request', 'D1')).toBe(false);
  });

  it('own-statuses#8: an order cancelled stays cancelled and the rule is passed', () => {
    const start = pair('confirmed', 'waiting', 'on-the-way', 'picked-up');
    const result = own(start, cancelOrder(start));
    const next = after(start, result);
    expect(recordOf(next, 'order', 'O1')).toMatchObject({ state: 'cancelled' });
    expect('status' in recordOf(next, 'order', 'O1')).toBe(false);
    expect(recordOf(next, 'request', 'D1')).toMatchObject({ state: 'cancelled' });
    expect(result).toMatchObject({ passed: ['cancelled-frees'] });
  });

  it('given-status#7: a note cancelled takes an order its give landed on the given step back to where it was given from, or to the stage’s own where none; an order no give landed is left as it is', () => {
    const landedOn = (link: object) =>
      worldOf(
        ['order', { ...order('confirmed', null, 'shipped'), request: { id: 'D1', ...link } }],
        ['request', delivery('waiting')],
      );
    const cancelled = (world: World) =>
      recordOf(
        after(world, run(FLOW_KINDS, DEFAULT_FLOW, world, [cancelDelivery(world)])),
        'order',
        'O1',
      );

    const from = cancelled(landedOn({ landed: true, from: 'ready' }));
    expect(from).toMatchObject({ status: 'ready', request: null });
    const bare = cancelled(landedOn({ landed: true }));
    expect(bare).toMatchObject({ state: 'confirmed', request: null });
    expect('status' in bare).toBe(false);
    // no mark: the step stays where it is
    expect(cancelled(landedOn({ from: 'ready' }))).toMatchObject({ status: 'shipped' });
  });

  it("own-statuses#11: a record a press moved already is passed over by a later rule, even by a move of the person's own", () => {
    const start = pair('confirmed', 'waiting');
    const result = run(FLOW_KINDS, DEMO_OWN_STATUSES, start, [
      { kind: 'order', id: 'O1', move: 'on-the-way' },
      { kind: 'request', id: 'D1', move: 'picked-up' },
    ]);
    expect(result).toMatchObject({ passed: ['on-its-way'], moved: [] });
  });

  it('own-statuses#11: an order cancelled after its delivery was moved leaves the delivery as it was moved', () => {
    const start = pair('confirmed', 'waiting');
    const result = run(FLOW_KINDS, DEMO_OWN_STATUSES, start, [
      { kind: 'request', id: 'D1', move: 'picked-up' },
      cancelOrder(start),
    ]);
    const next = after(start, result);
    expect(recordOf(next, 'request', 'D1')).toMatchObject({
      state: 'waiting',
      status: 'picked-up',
    });
    expect(recordOf(next, 'order', 'O1').state).toBe('cancelled');
  });

  it("own-statuses#8: an order moved by its company's word can put its delivery under way, by a rule of the order's", () => {
    const push: FlowConfig = {
      ...DEMO_OWN_STATUSES,
      rules: [
        ...DEMO_OWN_STATUSES.rules.filter(
          ({ when }) => when.status !== 'picked-up' && when.status !== 'waiting',
        ),
        {
          key: 'push',
          when: { kind: 'order', status: 'on-the-way' },
          then: { link: 'request', status: 'picked-up' },
        },
      ],
    };
    expect(checkFlow(FLOW_KINDS, push)).toHaveProperty('flow');
    const start = pair('confirmed', 'waiting');
    const result = run(FLOW_KINDS, push, start, [{ kind: 'order', id: 'O1', move: 'on-the-way' }]);
    expect(recordOf(after(start, result), 'request', 'D1')).toMatchObject({ status: 'picked-up' });
    expect(result).toMatchObject({ moved: [{ kind: 'request', id: 'D1', rule: 'push' }] });
  });

  it("own-statuses#12: a status the company removed reads as its stage's own, to the engine and to a reader", () => {
    expect(statusOf(FLOW_KINDS, DEFAULT_FLOW, 'request', delivery('waiting', 'picked-up'))).toBe(
      'waiting',
    );
    expect(
      statusOf(FLOW_KINDS, DEMO_OWN_STATUSES, 'request', delivery('waiting', 'picked-up')),
    ).toBe('picked-up');
    expect(
      statusOf(FLOW_KINDS, DEMO_OWN_STATUSES, 'request', delivery('delivered', 'picked-up')),
    ).toBe('delivered');
    // a record holding a removed status is moved from its stage's own status
    const start = pair('confirmed', 'waiting', undefined, 'gone');
    const result = run(FLOW_KINDS, DEFAULT_FLOW, start, [deliver(start)]);
    expect(result).toMatchObject({ moved: [{ id: 'O1', rule: 'delivered-fulfils' }] });
    const next = after(start, result);
    expect('status' in recordOf(next, 'request', 'D1')).toBe(false);
  });
});

describe('the flow engine refuses a whole press', () => {
  const refused = (result: FlowResult) => ('refused' in result ? result.refused : result);

  it('own-statuses#10: a press on a record, a button or a stage that is not there', () => {
    const world = pair('confirmed', 'waiting');
    const press = deliver(world);
    expect(refused(run(FLOW_KINDS, DEFAULT_FLOW, new Map(), [press]))).toEqual({
      reason: 'missing',
      at: 'request/D1',
    });
    expect(refused(run(FLOW_KINDS, DEFAULT_FLOW, world, [{ ...press, button: 'jump' }]))).toEqual({
      reason: 'unknown-button',
      at: 'request/D1',
    });
    const done = pair('confirmed', 'delivered');
    expect(refused(run(FLOW_KINDS, DEFAULT_FLOW, done, [press]))).toEqual({
      reason: 'stage',
      at: 'request/D1',
    });
    expect(
      refused(
        run(FLOW_KINDS, DEMO_OWN_STATUSES, world, [{ kind: 'request', id: 'D1', move: 'nope' }]),
      ),
    ).toEqual({ reason: 'no-move', at: 'request/D1' });
  });

  it('own-statuses#10: a rule whose move or button is not there refuses the press and writes nothing', () => {
    const world = pair('confirmed', 'waiting');
    const into: FlowConfig = {
      kinds: {
        order: {
          statuses: [{ key: 'x', stage: 'confirmed', word: { vi: 'x', en: 'x' } }],
          moves: [],
        },
      },
      rules: [
        {
          key: 'r',
          when: { kind: 'request', status: 'delivered' },
          then: { link: 'order', status: 'x' },
        },
      ],
    };
    expect(refused(run(FLOW_KINDS, into, world, [deliver(world)]))).toEqual({
      reason: 'no-move',
      at: 'order/O1',
    });
    const cancelling: FlowConfig = {
      kinds: {},
      rules: [
        {
          key: 'r',
          when: { kind: 'request', status: 'delivered' },
          then: { link: 'order', status: 'cancelled' },
        },
      ],
    };
    expect(refused(run(FLOW_KINDS, cancelling, world, [deliver(world)]))).toEqual({
      reason: 'no-button',
      at: 'order/O1',
    });
  });

  it('own-statuses#10: a delivery whose order is gone, no longer names it or does not stand live moves no order', () => {
    for (const held of [
      worldOf(['request', delivery('waiting')]),
      worldOf(['order', order('confirmed', 'D2')], ['request', delivery('waiting')]),
      worldOf(['order', order('cancelled', 'D1')], ['request', delivery('waiting')]),
    ]) {
      expect(run(FLOW_KINDS, DEFAULT_FLOW, held, [deliver(held)])).toMatchObject({
        moved: [],
        passed: [],
      });
    }
  });

  it('own-statuses#10: a cancelled delivery that its order does not name leaves the order unwritten', () => {
    const held = worldOf(['order', order('confirmed', 'D2')], ['request', delivery('waiting')]);
    const result = run(FLOW_KINDS, DEFAULT_FLOW, held, [cancelDelivery(held)]);
    expect(result).toMatchObject({ writes: [{ kind: 'request' }], moved: [], passed: [] });
    expect('writes' in result && result.writes).toHaveLength(1);
  });

  it('own-statuses#10: a press on a kind it was not told is a fault of the caller, not a refusal', () => {
    const odd = worldOf(['odd', { id: 'x', state: 'a' }]);
    expect(() =>
      run(FLOW_KINDS, DEFAULT_FLOW, odd, [
        { kind: 'odd', id: 'x', button: 'go', next: odd.get('odd/x')!.record },
      ]),
    ).toThrow(TypeError);
  });

  it('own-statuses#10: a cancelled delivery whose order is not in the world is cancelled alone when no rule asks for it', () => {
    const alone = worldOf(['request', delivery('waiting')]);
    const result = run(FLOW_KINDS, { kinds: {}, rules: [] }, alone, [cancelDelivery(alone)]);
    expect(result).toMatchObject({ writes: [{ kind: 'request' }], moved: [], passed: [] });
  });
});

describe('the flow engine on a change that names where it lands (repack)', () => {
  const LINE_FLOW = flowOfLine(DEFAULT_LINE);
  const to = { status: 'confirmed', rule: 'r' };
  const change = (world: World, on: typeof to | undefined = to): FlowPress => ({
    kind: 'order',
    id: 'O1',
    touch: recordOf(world, 'order', 'O1'),
    to: on,
  });
  const by = (world: World, config: FlowConfig, ...presses: FlowPress[]) =>
    after(world, run(FLOW_KINDS, config, world, presses));
  const withNote = (status: string, from: string) =>
    worldOf(
      ['order', { ...order('confirmed', null, status), request: { id: 'D1', from } }],
      ['request', delivery('waiting')],
    );

  it('goes two steps back in one go, told with its rule; a change that names none keeps the step; a step of another stage is refused', () => {
    const world = worldOf(['order', order('confirmed', null, 'ready')]);
    const done = run(FLOW_KINDS, LINE_FLOW, world, [change(world)]);
    expect(done).toMatchObject({
      moved: [{ id: 'O1', from: 'ready', to: 'confirmed', rule: 'r' }],
    });
    expect(recordOf(after(world, done), 'order', 'O1')).not.toHaveProperty('status');
    const kept = run(FLOW_KINDS, LINE_FLOW, world, [
      { kind: 'order', id: 'O1', touch: recordOf(world, 'order', 'O1') },
    ]);
    expect(kept).toMatchObject({ moved: [] });
    expect(recordOf(after(world, kept), 'order', 'O1')).toMatchObject({ status: 'ready' });
    expect(
      run(FLOW_KINDS, LINE_FLOW, world, [change(world, { status: 'cancelled', rule: 'r' })]),
    ).toEqual({ refused: { reason: 'stage', at: 'order/O1' } });
  });

  it('leaves a waiting note where it is, so that cancelled it leaves the order at its first step, and at the packed one if packed again', () => {
    const back = by(withNote('ready', 'ready'), LINE_FLOW, change(withNote('ready', 'ready')));
    expect(recordOf(back, 'order', 'O1').request).toEqual({ id: 'D1' });
    expect(recordOf(back, 'request', 'D1')).toEqual(delivery('waiting'));
    const first = recordOf(by(back, LINE_FLOW, cancelDelivery(back)), 'order', 'O1');
    expect(first).toMatchObject({ state: 'confirmed', request: null });
    expect(first).not.toHaveProperty('status');
    const packed = by(
      back,
      LINE_FLOW,
      { kind: 'order', id: 'O1', move: 'accepted' },
      { kind: 'order', id: 'O1', move: 'ready' },
    );
    expect(recordOf(by(packed, LINE_FLOW, cancelDelivery(packed)), 'order', 'O1')).toMatchObject({
      status: 'ready',
      request: null,
    });
  });

  it('takes back an order whose give has a step of its own', () => {
    const flow = flowOfLine({
      ...DEFAULT_LINE,
      given: { ...DEFAULT_LINE.given, order: { word: { vi: 'Đã giao tài', en: 'Given' } } },
    });
    const start = withNote('given', 'ready');
    const back = by(start, flow, change(start));
    expect(recordOf(back, 'order', 'O1')).not.toHaveProperty('status');
    expect(recordOf(by(back, flow, cancelDelivery(back)), 'order', 'O1')).not.toHaveProperty(
      'status',
    );
  });
});

/** Two toy kinds the engine has never heard of: a `link` in a chain, and a `task` that closes a `ticket`. */
const link = (id: string, state: string, next: string | null) => ({ id, state, next });
const TOYS: FlowKinds = {
  link: {
    starts: ['open'],
    ends: ['done'],
    stands: { open: 'open', done: 'open' },
    buttons: {
      finish: { from: ['open'], to: 'done' },
      finishFor: { from: ['open'], to: 'done', rule: ['done'] },
    },
    link: { kind: 'link', idOf: (r) => (r.next as string | null) ?? null, live: () => true },
  },
  task: {
    starts: ['todo'],
    ends: ['done'],
    stands: { todo: 'open', done: 'open' },
    buttons: { finish: { from: ['todo'], to: 'done' } },
    link: {
      kind: 'ticket',
      idOf: (r) => r.ticket as string,
      live: (_r, other) => other.state === 'open',
    },
  },
  ticket: {
    starts: ['open'],
    ends: ['shut'],
    stands: { open: 'todo', shut: null },
    buttons: {
      close: {
        from: ['open'],
        to: 'shut',
        rule: ['done'],
        apply: (record, cause) => ({ ...record, by: cause.id }),
      },
    },
    link: { kind: 'task', idOf: () => null, live: () => true },
  },
};
const CASCADE: FlowConfig = {
  kinds: {},
  rules: [
    {
      key: 'cascade',
      when: { kind: 'link', status: 'done' },
      then: { link: 'link', status: 'done' },
    },
    {
      key: 'closes',
      when: { kind: 'task', status: 'done' },
      then: { link: 'ticket', status: 'shut' },
    },
  ],
};
const chainOf = (length: number): World =>
  worldOf(
    ...Array.from({ length }, (_, at): [string, FlowRecord] => [
      'link',
      link(`n${at}`, 'open', at + 1 < length ? `n${at + 1}` : null),
    ]),
  );

describe('the flow engine knows no kind', () => {
  it('own-statuses#10: runs two toy kinds through a rule and a button only a rule may press', () => {
    const world = worldOf(
      ['task', { id: 't', state: 'todo', ticket: 'k' }],
      ['ticket', { id: 'k', state: 'open' }],
    );
    const result = run(TOYS, CASCADE, world, [
      { kind: 'task', id: 't', button: 'finish', next: { id: 't', state: 'todo', ticket: 'k' } },
    ]);
    expect(after(world, result).get('ticket/k')?.record).toEqual({
      id: 'k',
      state: 'shut',
      by: 't',
    });
    expect(result).toMatchObject({ moved: [{ kind: 'ticket', id: 'k', rule: 'closes' }] });
  });

  it('own-statuses#10: sets off a chain, one record after another', () => {
    const world = chainOf(4);
    const result = run(TOYS, CASCADE, world, [
      { kind: 'link', id: 'n0', button: 'finish', next: link('n0', 'open', 'n1') },
    ]);
    const next = after(world, result);
    expect([0, 1, 2, 3].map((at) => recordOf(next, 'link', `n${at}`).state)).toEqual(
      Array(4).fill('done'),
    );
    expect('moved' in result && result.moved.map(({ id }) => id)).toEqual(['n1', 'n2', 'n3']);
  });

  it('own-statuses#10: stops a chain at the guard, and writes nothing', () => {
    const world = chainOf(12);
    const result = run(TOYS, CASCADE, world, [
      { kind: 'link', id: 'n0', button: 'finish', next: link('n0', 'open', 'n1') },
    ]);
    expect(result).toEqual({ refused: { reason: 'too-deep', at: 'link/n8' } });
  });

  it('own-statuses#11: a ring of records moves each once and passes the rule that comes round', () => {
    const world = worldOf(['link', link('a', 'open', 'b')], ['link', link('b', 'open', 'a')]);
    const result = run(TOYS, CASCADE, world, [
      { kind: 'link', id: 'a', button: 'finish', next: link('a', 'open', 'b') },
    ]);
    expect(result).toMatchObject({ moved: [{ id: 'b' }], passed: ['cascade'] });
  });
});

const THREE = [{ productId: 'P1', quantity: 3 }];
/** The two figures after changes, from where they stand (in thousandths). */
const figures = (changes: GoodsChange[], from = { hand: 10_000, held: 0 }) =>
  changes
    .flatMap(({ items }) => items)
    .reduce((sum, one) => ({ hand: sum.hand + one.hand, held: sum.held + one.held }), from);
const goodsOf = (result: FlowResult) => ('goods' in result ? result.goods : []);

describe("the flow engine on a company's goods", () => {
  it('own-stock#S2: a company that sets nothing gains no word and no difference', () => {
    const world = pair('confirmed', 'waiting');
    for (const press of [deliver(world), cancelDelivery(world), cancelOrder(world)]) {
      const result = run(FLOW_KINDS, DEFAULT_FLOW, world, [press]);
      expect(goodsOf(result)).toEqual([]);
      for (const { record } of 'writes' in result ? result.writes : [])
        expect('goods' in record).toBe(false);
    }
  });

  it('own-stock#S3: companies A and B move the two figures at the steps they chose, and a cancel gives everything back', () => {
    expect(OWN_STOCK_START).toEqual({ hand: 10, held: 0 });
    for (const [name, { company, steps }] of Object.entries(OWN_STOCK_STORIES)) {
      const config = company === 'own' ? DEMO_OWN_STATUSES : DEMO_PREPARED;
      expect(checkFlow(FLOW_KINDS, config), name).toHaveProperty('flow');
      let world = worldOf(['order', { ...order('draft', null), lines: THREE }]);
      let total = { hand: 10_000, held: 0 };
      for (const step of steps) {
        const [kind, id] = step.press.startsWith('move-order')
          ? ['order', 'O1']
          : ['request', 'D1'];
        const to = step.press.split(':')[1];
        const press: FlowPress =
          step.press === 'confirm'
            ? {
                kind: 'order',
                id: 'O1',
                button: 'confirm',
                next: {
                  ...recordOf(world, 'order', 'O1'),
                  request: { id: 'D1', day: '2026-12-02' },
                },
                made: [{ kind: 'request', record: delivery('waiting') }],
              }
            : step.press === 'deliver'
              ? deliver(world)
              : step.press === 'cancel-order'
                ? cancelOrder(world)
                : step.press === 'cancel-delivery'
                  ? cancelDelivery(world)
                  : { kind, id, move: to };
        const result = run(FLOW_KINDS, config, world, [press]);
        world = after(world, result);
        total = figures(goodsOf(result), total);
        expect(
          [
            statusOf(FLOW_KINDS, config, 'order', recordOf(world, 'order', 'O1')),
            statusOf(FLOW_KINDS, config, 'request', recordOf(world, 'request', 'D1')),
            total.hand / 1000,
            total.held / 1000,
          ],
          `${name}: ${step.press}`,
        ).toEqual([step.order, step.delivery, step.hand, step.held]);
        for (const change of goodsOf(result))
          expect(change).toMatchObject({ kind: 'order', id: 'O1' });
      }
    }
    expect(OWN_STOCK_QUANTITY).toBe(3);
  });

  it("own-stock#S9: a config changed, or its table taken out, while an order holds settles at the order's next press", () => {
    const held = worldOf(
      ['order', { ...order('confirmed', 'D1', 'on-the-way'), lines: THREE, goods: 'held' }],
      ['request', delivery('waiting', 'picked-up')],
    );
    // the table taken out: what is held is given back at the next press
    const noTable: FlowConfig = {
      ...DEMO_OWN_STATUSES,
      kinds: {
        ...DEMO_OWN_STATUSES.kinds,
        order: { ...DEMO_OWN_STATUSES.kinds.order, goods: undefined },
      },
    };
    const back = run(FLOW_KINDS, noTable, held, [{ kind: 'order', id: 'O1', move: 'confirmed' }]);
    expect(figures(goodsOf(back), { hand: 0, held: 3000 })).toEqual({ hand: 0, held: 0 });
    expect('goods' in recordOf(after(held, back), 'order', 'O1')).toBe(false);
    // goods that are out stay out with no table, and a cancel asks them back
    const out = worldOf(
      ['order', { ...order('confirmed', 'D1', 'on-the-way'), lines: THREE, goods: 'out' }],
      ['request', delivery('waiting', 'picked-up')],
    );
    const stays = run(FLOW_KINDS, noTable, out, [{ kind: 'order', id: 'O1', move: 'confirmed' }]);
    expect(goodsOf(stays)).toEqual([]);
    expect(recordOf(after(out, stays), 'order', 'O1')).toMatchObject({ goods: 'out' });
    const gone = run(FLOW_KINDS, noTable, out, [cancelOrder(out)]);
    expect(goodsOf(gone)).toEqual([]);
    const cancelled = after(out, gone);
    expect(recordOf(cancelled, 'order', 'O1')).toMatchObject({ goods: 'out', returning: true });
    // received back: the goods come home
    const home = run(FLOW_KINDS, noTable, cancelled, [
      {
        kind: 'order',
        id: 'O1',
        touch: (({ returning: _gone, ...rest }) => rest)(recordOf(cancelled, 'order', 'O1')),
      },
    ]);
    expect(figures(goodsOf(home), { hand: 7000, held: 0 })).toEqual({ hand: 10_000, held: 0 });
    // the table changed: the order settles from the word it carries
    const other = run(FLOW_KINDS, DEMO_PREPARED, held, [
      { kind: 'order', id: 'O1', move: 'prepared' },
    ]);
    expect(recordOf(after(held, other), 'order', 'O1')).toMatchObject({ goods: 'held' });
    expect(goodsOf(other)).toEqual([]);
    const waiting = worldOf(
      ['order', { ...order('confirmed'), lines: THREE, goods: 'held' }],
      ['request', delivery('waiting')],
    );
    const taken = run(FLOW_KINDS, DEMO_PREPARED, waiting, [
      { kind: 'order', id: 'O1', move: 'on-the-way' },
    ]);
    expect(figures(goodsOf(taken))).toEqual({ hand: 7000, held: -3000 });
  });

  it('own-stock#S10: an order confirmed before the table is deducted at its delivery and never shown as held', () => {
    const early = pair('confirmed', 'waiting');
    const world = worldOf(
      ['order', { ...recordOf(early, 'order', 'O1'), lines: THREE }],
      ['request', recordOf(early, 'request', 'D1')],
    );
    const done = run(FLOW_KINDS, DEMO_OWN_STATUSES, world, [deliver(world)]);
    expect(goodsOf(done)).toEqual([
      {
        kind: 'order',
        id: 'O1',
        from: 'free',
        to: 'out',
        items: [{ item: 'P1', hand: -3000, held: 0 }],
      },
    ]);
    expect(recordOf(after(world, done), 'order', 'O1')).toMatchObject({
      state: 'fulfilled',
      goods: 'out',
    });
  });

  it('own-stock#S4: a record that carries a word this version does not know refuses the press whole', () => {
    const odd = worldOf(
      ['order', { ...order('confirmed'), lines: THREE, goods: 'in' }],
      ['request', delivery('waiting')],
    );
    expect(run(FLOW_KINDS, DEMO_OWN_STATUSES, odd, [deliver(odd)])).toEqual({
      refused: { reason: 'goods-word', at: 'order/O1' },
    });
  });

  it('own-stock#S1: a kind of the engine never heard of carries goods by its own lines and stages', () => {
    const sack: FlowKinds = {
      sack: {
        starts: ['open'],
        ends: ['shut'],
        stands: { open: null, shut: null },
        buttons: { shut: { from: ['open'], to: 'shut' } },
        link: { kind: 'sack', idOf: () => null, live: () => true },
        goods: {
          lines: (record) => record.items as { item: string; quantity: number }[],
          out: () => [],
          rest: () => ({ lines: [], status: 'open' }),
          pinned: () => false,
          at: { open: ['free', 'held'], shut: ['out'] },
        },
      },
    };
    const config: FlowConfig = {
      kinds: { sack: { statuses: [], moves: [], goods: { open: 'held', shut: 'out' } } },
      rules: [],
    };
    const items = [{ item: 'x', quantity: 0.25 }];
    const world = worldOf(['sack', { id: 's', state: 'open', items }]);
    const result = run(sack, config, world, [
      {
        kind: 'sack',
        id: 's',
        button: 'shut',
        next: { id: 's', state: 'open', items },
        // a record the press makes has no stored word: it starts from none
        made: [{ kind: 'sack', record: { id: 'm', state: 'shut', items } }],
      },
    ]);
    expect(goodsOf(result)).toEqual([
      {
        kind: 'sack',
        id: 'm',
        from: 'free',
        to: 'out',
        items: [{ item: 'x', hand: -250, held: 0 }],
      },
      {
        kind: 'sack',
        id: 's',
        from: 'free',
        to: 'out',
        items: [{ item: 'x', hand: -250, held: 0 }],
      },
    ]);
  });
});

describe('the flow engine on a company that confirms first', () => {
  const statusesOf = (world: World) => [
    statusOf(FLOW_KINDS, DEMO_WAREHOUSE, 'order', recordOf(world, 'order', 'O1')),
    ...(world.has(flowKey('request', 'D1'))
      ? [statusOf(FLOW_KINDS, DEMO_WAREHOUSE, 'request', recordOf(world, 'request', 'D1'))]
      : []),
  ];

  it('confirm-first#1: a confirm with no delivery sets the goods aside at "Chờ kho", and a send later keeps the status the order stands at', () => {
    expect(checkFlow(FLOW_KINDS, DEMO_WAREHOUSE)).toHaveProperty('flow');
    let world = worldOf(['order', { ...order('draft', null), lines: THREE }]);
    let total = { hand: 10_000, held: 0 };
    const confirmed = run(FLOW_KINDS, DEMO_WAREHOUSE, world, [
      { kind: 'order', id: 'O1', button: 'confirm', next: recordOf(world, 'order', 'O1') },
    ]);
    world = after(world, confirmed);
    total = figures(goodsOf(confirmed), total);
    expect([statusesOf(world), total]).toEqual([['confirmed'], { hand: 10_000, held: 3000 }]);
    world = after(
      world,
      run(FLOW_KINDS, DEMO_WAREHOUSE, world, [{ kind: 'order', id: 'O1', move: 'prepared' }]),
    );
    expect(statusesOf(world)).toEqual(['prepared']);
    const sent = run(FLOW_KINDS, DEMO_WAREHOUSE, world, [
      {
        kind: 'order',
        id: 'O1',
        button: 'send',
        next: { ...recordOf(world, 'order', 'O1'), request: { id: 'D1', day: '2026-12-02' } },
        made: [{ kind: 'request', record: delivery('waiting') }],
      },
    ]);
    world = after(world, sent);
    total = figures(goodsOf(sent), total);
    expect([statusesOf(world), total]).toEqual([
      ['prepared', 'waiting'],
      { hand: 10_000, held: 3000 },
    ]);
    const taken = run(FLOW_KINDS, DEMO_WAREHOUSE, world, [
      { kind: 'request', id: 'D1', move: 'picked-up' },
    ]);
    world = after(world, taken);
    total = figures(goodsOf(taken), total);
    expect([statusesOf(world), total]).toEqual([
      ['on-the-way', 'picked-up'],
      { hand: 7000, held: 0 },
    ]);
    const done = run(FLOW_KINDS, DEMO_WAREHOUSE, world, [deliver(world)]);
    world = after(world, done);
    expect(statusesOf(world)).toEqual(['fulfilled', 'delivered']);
  });

  it('confirm-first#2: a delivery cancelled brings its order back to "Đã soạn hàng", its goods out until they are received back', () => {
    const world = worldOf(
      ['order', { ...order('confirmed', 'D1', 'on-the-way'), lines: THREE, goods: 'out' }],
      ['request', delivery('waiting', 'picked-up')],
    );
    const cancelled = run(FLOW_KINDS, DEMO_WAREHOUSE, world, [cancelDelivery(world)]);
    const next = after(world, cancelled);
    expect(statusesOf(next)).toEqual(['prepared', 'cancelled']);
    expect(recordOf(next, 'order', 'O1')).toMatchObject({ goods: 'out', returning: true });
    expect(goodsOf(cancelled)).toEqual([]);
  });
});

describe('the flow engine on goods coming back', () => {
  const out = (extra: Record<string, unknown> = {}): World =>
    worldOf(
      [
        'order',
        { ...order('confirmed', 'D1', 'on-the-way'), lines: THREE, goods: 'out', ...extra },
      ],
      ['request', delivery('waiting', 'picked-up')],
    );
  const receive = (world: World): FlowPress => ({
    kind: 'order',
    id: 'O1',
    touch: (({ returning: _gone, ...rest }) => rest)(recordOf(world, 'order', 'O1')),
  });

  it('failed-back#1: a delivery cancelled while its goods are out leaves its order returning; the touch that clears it settles the goods at the status, in place', () => {
    const world = out();
    const cancelled = run(FLOW_KINDS, DEMO_WAREHOUSE, world, [cancelDelivery(world)]);
    const back = after(world, cancelled);
    expect(recordOf(back, 'order', 'O1')).toMatchObject({
      state: 'confirmed',
      status: 'prepared',
      goods: 'out',
      returning: true,
      request: null,
    });
    expect(goodsOf(cancelled)).toEqual([]);
    // received back: no stage, no status moved, no rule; the goods go back to the word of "Đã soạn hàng"
    const received = run(FLOW_KINDS, DEMO_WAREHOUSE, back, [receive(back)]);
    expect(received).toMatchObject({ moved: [], passed: [] });
    const settled = recordOf(after(back, received), 'order', 'O1');
    expect(settled).toMatchObject({ state: 'confirmed', status: 'prepared', goods: 'held' });
    expect(settled).not.toHaveProperty('returning');
    expect(figures(goodsOf(received), { hand: 7000, held: 0 })).toEqual({
      hand: 10_000,
      held: 3000,
    });
  });

  it('failed-back#2: an order cancelled while its goods are out is returning, its goods out until received; received, they come back and the order stays cancelled', () => {
    const world = out();
    const cancelled = run(FLOW_KINDS, DEMO_WAREHOUSE, world, [cancelOrder(world)]);
    const back = after(world, cancelled);
    expect(recordOf(back, 'order', 'O1')).toMatchObject({ goods: 'out', returning: true });
    expect(recordOf(back, 'request', 'D1').state).toBe('cancelled');
    expect(goodsOf(cancelled)).toEqual([]);
    const received = run(FLOW_KINDS, DEMO_WAREHOUSE, back, [receive(back)]);
    const settled = recordOf(after(back, received), 'order', 'O1');
    expect(settled).toMatchObject({ state: 'cancelled' });
    expect(settled).not.toHaveProperty('goods');
    expect(settled).not.toHaveProperty('returning');
    expect(figures(goodsOf(received), { hand: 7000, held: 0 })).toEqual({ hand: 10_000, held: 0 });
  });

  it('failed-back#3: goods that never left are not asked for, and an order with a part held back asks for none', () => {
    const held = worldOf(
      ['order', { ...order('confirmed', 'D1', 'prepared'), lines: THREE, goods: 'held' }],
      ['request', delivery('waiting')],
    );
    const dropped = after(held, run(FLOW_KINDS, DEMO_WAREHOUSE, held, [cancelDelivery(held)]));
    expect(recordOf(dropped, 'order', 'O1')).not.toHaveProperty('returning');
    const cancelled = after(held, run(FLOW_KINDS, DEMO_WAREHOUSE, held, [cancelOrder(held)]));
    expect(recordOf(cancelled, 'order', 'O1')).not.toHaveProperty('returning');
    const part = out({ restGoods: 'held' });
    const partDropped = after(part, run(FLOW_KINDS, DEMO_WAREHOUSE, part, [cancelDelivery(part)]));
    expect(recordOf(partDropped, 'order', 'O1')).not.toHaveProperty('returning');
  });

  it('failed-back#4: the delivery of another order, or one no longer named, leaves the order as it was', () => {
    const world = worldOf(
      ['order', { ...order('confirmed', 'D2', 'on-the-way'), lines: THREE, goods: 'out' }],
      ['request', delivery('waiting', 'picked-up')],
    );
    const next = after(world, run(FLOW_KINDS, DEMO_WAREHOUSE, world, [cancelDelivery(world)]));
    expect(recordOf(next, 'order', 'O1')).not.toHaveProperty('returning');
  });
});

describe('the flow engine on an order delivered in parts', () => {
  /** Ten of a product, priced 10 000, the order's lines as the app saves them. */
  const TEN = [
    {
      productId: 'P1',
      code: 'VT-1',
      name: 'Xi măng',
      unit: 'bao',
      price: 10_000,
      quantity: 10,
      amount: 100_000,
    },
  ];
  const part = (quantity: number, amount: number) => [{ ...TEN[0], quantity, amount }];
  const partWorld = (lines: FlowRecord['lines'], from?: string, status?: string) =>
    worldOf(
      [
        'order',
        {
          ...order('confirmed', 'D1', status),
          lines: TEN,
          request: { id: 'D1', day: '2026-12-01', ...(from ? { from } : {}) },
        },
      ],
      ['request', { ...delivery('waiting'), lines }],
    );

  it('part-give#1: a part delivered leaves its order confirmed, unlinked and where it stood at the give', () => {
    const world = partWorld(part(6, 60_000), 'prepared', 'on-the-way');
    const result = run(FLOW_KINDS, DEMO_WAREHOUSE, world, [deliver(world)]);
    const next = after(world, result);
    expect(recordOf(next, 'request', 'D1')).toMatchObject({ state: 'delivered' });
    expect(recordOf(next, 'order', 'O1')).toMatchObject({
      state: 'confirmed',
      status: 'prepared',
      request: null,
      delivered: [{ id: 'D1', number: 'GH-00001', lines: part(6, 60_000) }],
    });
    expect(result).toMatchObject({ passed: [] });
  });

  it('part-give#2: the last part fulfils the order, which keeps its parts', () => {
    const first = partWorld(part(6, 60_000));
    const world = after(first, run(FLOW_KINDS, DEFAULT_FLOW, first, [deliver(first)]));
    expect(recordOf(world, 'order', 'O1')).toMatchObject({ state: 'confirmed', request: null });
    const second = worldOf(
      ['order', { ...recordOf(world, 'order', 'O1'), request: { id: 'D2', day: '2026-12-03' } }],
      ['request', recordOf(world, 'request', 'D1')],
      ['request', { ...delivery('waiting'), id: 'D2', number: 'GH-00002', lines: part(4, 40_000) }],
    );
    const done = after(
      second,
      run(FLOW_KINDS, DEFAULT_FLOW, second, [
        {
          kind: 'request',
          id: 'D2',
          button: 'deliver',
          next: { ...recordOf(second, 'request', 'D2'), state: 'delivered' },
        },
      ]),
    );
    const fulfilled = recordOf(done, 'order', 'O1');
    expect(fulfilled).toMatchObject({ state: 'fulfilled', request: { id: 'D2' } });
    expect((fulfilled.delivered as unknown[]).length).toBe(2);
  });

  it('part-give#3: a delivery of the whole rest of an order of before leaves it as it always was, no parts kept', () => {
    const world = partWorld(TEN);
    const done = after(world, run(FLOW_KINDS, DEFAULT_FLOW, world, [deliver(world)]));
    const fulfilled = recordOf(done, 'order', 'O1');
    expect(fulfilled).toMatchObject({ state: 'fulfilled' });
    expect(fulfilled).not.toHaveProperty('delivered');
  });

  it('part-give#4: a part delivered is not a rule fired by a company’s own status of the delivery', () => {
    const world = partWorld(part(6, 60_000));
    const result = run(FLOW_KINDS, DEFAULT_FLOW, world, [deliver(world)]);
    expect('writes' in result && result.moved).toEqual([]);
  });

  it('part-give#5: a delivery cancelled after a part leaves its order unlinked with the part kept', () => {
    const first = partWorld(part(6, 60_000));
    const world = after(first, run(FLOW_KINDS, DEFAULT_FLOW, first, [deliver(first)]));
    const kept = recordOf(world, 'order', 'O1').delivered;
    const second = worldOf(
      ['order', { ...recordOf(world, 'order', 'O1'), request: { id: 'D2', day: '2026-12-03' } }],
      ['request', { ...delivery('waiting'), id: 'D2', lines: part(4, 40_000) }],
    );
    const cancelled = after(
      second,
      run(FLOW_KINDS, DEFAULT_FLOW, second, [
        {
          kind: 'request',
          id: 'D2',
          button: 'cancel',
          next: { ...recordOf(second, 'request', 'D2'), state: 'cancelled' },
        },
      ]),
    );
    expect(recordOf(cancelled, 'order', 'O1')).toMatchObject({
      state: 'confirmed',
      request: null,
      delivered: kept,
    });
  });
});

describe('the goods of an order delivered in parts', () => {
  const lineOf = (quantity: number) => ({
    productId: 'P1',
    code: 'VT-1',
    name: 'Xi măng',
    unit: 'bao',
    price: 10_000,
    quantity,
    amount: quantity * 10_000,
  });
  const TEN = [lineOf(10)];
  /** The order of ten, confirmed with its goods set aside, as the warehouse company holds it. */
  const held: FlowRecord = {
    id: 'O1',
    state: 'confirmed',
    goods: 'held',
    request: null,
    lines: TEN,
  };
  const goodsOf = (result: FlowResult) => ('writes' in result ? result.goods : []);
  const itemsOf = (result: FlowResult) => goodsOf(result).flatMap(({ items }) => items);
  /** The give of a part: the order linked to a new delivery that carries it. */
  const give = (world: World, id: string, quantity: number, from?: string): FlowPress => ({
    kind: 'order',
    id: 'O1',
    button: 'send',
    next: {
      ...recordOf(world, 'order', 'O1'),
      request: {
        id,
        day: '2026-12-02',
        ...(from ? { from } : {}),
        ...(quantity === 10 ? {} : { part: [{ productId: 'P1', quantity }] }),
      },
    },
    made: [
      {
        kind: 'request',
        record: {
          id,
          number: `GH-0000${id.slice(1)}`,
          state: 'waiting',
          order: { id: 'O1' },
          day: '2026-12-02',
          lines: [lineOf(quantity)],
        },
      },
    ],
  });
  const deliverOf = (world: World, id: string): FlowPress => ({
    kind: 'request',
    id,
    button: 'deliver',
    next: { ...recordOf(world, 'request', id), state: 'delivered' },
  });
  const move = (to: string): FlowPress => ({ kind: 'order', id: 'O1', move: to });

  it('part-goods#1: a part given is the order’s word, the rest the word of where the order stood; a part out takes only itself', () => {
    const start = worldOf(['order', held]);
    const given = run(FLOW_KINDS, DEMO_WAREHOUSE, start, [give(start, 'D1', 6)]);
    // the whole order stood held and stands held: nothing moves, the rest's word is kept
    expect(itemsOf(given)).toEqual([]);
    const world = after(start, given);
    expect(recordOf(world, 'order', 'O1')).toMatchObject({ goods: 'held', restGoods: 'held' });
    // the order goes on its way: the part is out, the four stay set aside
    const way = run(FLOW_KINDS, DEMO_WAREHOUSE, world, [move('on-the-way')]);
    expect(itemsOf(way)).toEqual([{ item: 'P1', hand: -6000, held: -6000 }]);
    const out = after(world, way);
    expect(recordOf(out, 'order', 'O1')).toMatchObject({ goods: 'out', restGoods: 'held' });
    // the part delivered: it stays out, the order is back where it stood, its four held
    const delivered = run(FLOW_KINDS, DEMO_WAREHOUSE, out, [deliverOf(out, 'D1')]);
    expect(itemsOf(delivered)).toEqual([]);
    const back = recordOf(after(out, delivered), 'order', 'O1');
    expect(back).toMatchObject({
      state: 'confirmed',
      goods: 'held',
      goodsOut: [{ item: 'P1', quantity: 6 }],
      request: null,
    });
    expect(back).not.toHaveProperty('restGoods');
  });

  it('part-goods#2: the last part takes the rest out and the order holds nothing', () => {
    const start = worldOf(['order', held]);
    const first = after(start, run(FLOW_KINDS, DEMO_WAREHOUSE, start, [give(start, 'D1', 6)]));
    const gone = after(first, run(FLOW_KINDS, DEMO_WAREHOUSE, first, [move('on-the-way')]));
    const one = after(gone, run(FLOW_KINDS, DEMO_WAREHOUSE, gone, [deliverOf(gone, 'D1')]));
    const second = after(one, run(FLOW_KINDS, DEMO_WAREHOUSE, one, [give(one, 'D2', 4)]));
    const way = run(FLOW_KINDS, DEMO_WAREHOUSE, second, [move('on-the-way')]);
    expect(itemsOf(way)).toEqual([{ item: 'P1', hand: -4000, held: -4000 }]);
    const last = after(second, way);
    const done = run(FLOW_KINDS, DEMO_WAREHOUSE, last, [deliverOf(last, 'D2')]);
    // the four were out on their way and are out for good: nothing moves
    expect(itemsOf(done)).toEqual([]);
    expect(recordOf(after(last, done), 'order', 'O1')).toMatchObject({
      state: 'fulfilled',
      goods: 'out',
      goodsOut: [{ item: 'P1', quantity: 10 }],
    });
  });

  it('part-goods#6: a company that sets goods aside when prepared holds the rest at that word, and the order goes back to prepared', () => {
    const start = worldOf(['order', { ...held, status: 'prepared' }]);
    const given = after(
      start,
      run(FLOW_KINDS, DEMO_PREPARED, start, [give(start, 'D1', 6, 'prepared')]),
    );
    expect(recordOf(given, 'order', 'O1')).toMatchObject({ goods: 'held', restGoods: 'held' });
    const way = after(given, run(FLOW_KINDS, DEMO_PREPARED, given, [move('on-the-way')]));
    const delivered = run(FLOW_KINDS, DEMO_PREPARED, way, [deliverOf(way, 'D1')]);
    expect(itemsOf(delivered)).toEqual([]);
    expect(recordOf(after(way, delivered), 'order', 'O1')).toMatchObject({
      status: 'prepared',
      goods: 'held',
      goodsOut: [{ item: 'P1', quantity: 6 }],
    });
    // the company puts the rest back as confirmed (free): the four are let go, the six stay out
    const back = run(FLOW_KINDS, DEMO_PREPARED, after(way, delivered), [move('confirmed')]);
    expect(itemsOf(back)).toEqual([{ item: 'P1', hand: 0, held: -4000 }]);
  });

  it('part-goods#3: a part cancelled takes nothing, and the order goes whole as before', () => {
    const start = worldOf(['order', held]);
    const first = after(start, run(FLOW_KINDS, DEMO_WAREHOUSE, start, [give(start, 'D1', 6)]));
    const cancelled = run(FLOW_KINDS, DEMO_WAREHOUSE, first, [
      {
        kind: 'request',
        id: 'D1',
        button: 'cancel',
        next: { ...recordOf(first, 'request', 'D1'), state: 'cancelled' },
      },
    ]);
    // the part was held with the rest: all ten still held, none out
    expect(itemsOf(cancelled)).toEqual([]);
    const order = recordOf(after(first, cancelled), 'order', 'O1');
    expect(order).toMatchObject({ goods: 'held' });
    expect(order).not.toHaveProperty('restGoods');
    expect(order).not.toHaveProperty('goodsOut');
  });

  it('part-goods#4: a company that keeps no stock counts nothing for a part; one that stops keeping stock keeps what was counted out', () => {
    const start = worldOf(['order', { ...held, goods: undefined }]);
    const first = after(start, run(FLOW_KINDS, DEFAULT_FLOW, start, [give(start, 'D1', 6)]));
    const done = run(FLOW_KINDS, DEFAULT_FLOW, first, [deliverOf(first, 'D1')]);
    expect(itemsOf(done)).toEqual([]);
    expect(recordOf(after(first, done), 'order', 'O1')).not.toHaveProperty('goodsOut');
    // the warehouse company delivers a part, then turns its table off: what is out stays out, the rest is let go
    const hold = worldOf(['order', held]);
    const given = after(hold, run(FLOW_KINDS, DEMO_WAREHOUSE, hold, [give(hold, 'D1', 6)]));
    const gone = after(given, run(FLOW_KINDS, DEMO_WAREHOUSE, given, [move('on-the-way')]));
    const delivered = after(gone, run(FLOW_KINDS, DEMO_WAREHOUSE, gone, [deliverOf(gone, 'D1')]));
    const dropped = run(FLOW_KINDS, DEFAULT_FLOW, delivered, [give(delivered, 'D2', 4)]);
    expect(itemsOf(dropped)).toEqual([{ item: 'P1', hand: 0, held: -4000 }]);
    expect(recordOf(after(delivered, dropped), 'order', 'O1')).toMatchObject({
      goodsOut: [{ item: 'P1', quantity: 6 }],
    });
  });

  it('part-goods#7: a part on its way that is cancelled puts back only that part: a rest held at a free word is on the shelf, never read as out, and the order is not returning', () => {
    const cancelPart = (world: World): FlowPress => ({
      kind: 'request',
      id: 'D1',
      button: 'cancel',
      next: { ...recordOf(world, 'request', 'D1'), state: 'cancelled' },
    });
    const cancelWhole = (world: World): FlowPress => ({
      kind: 'order',
      id: 'O1',
      button: 'cancel',
      next: { ...recordOf(world, 'order', 'O1'), request: null },
    });
    const cancels = [
      ['the delivery cancelled', cancelPart],
      ['the order cancelled', cancelWhole],
    ] as const;
    // company B: "Đã xác nhận" is free, "Đang giao" is out; ten on the shelf, three given, the seven rest at a free word
    for (const [, cancel] of cancels) {
      const confirmed = worldOf(['order', { ...held, goods: undefined, status: 'confirmed' }]);
      let total = { hand: 10_000, held: 0 };
      const given = run(FLOW_KINDS, DEMO_PREPARED, confirmed, [give(confirmed, 'D1', 3)]);
      const world = after(confirmed, given);
      total = figures(goodsOf(given), total);
      expect(total).toEqual({ hand: 10_000, held: 0 });
      expect(recordOf(world, 'order', 'O1')).not.toHaveProperty('restGoods');
      const way = run(FLOW_KINDS, DEMO_PREPARED, world, [move('on-the-way')]);
      const out = after(world, way);
      total = figures(goodsOf(way), total);
      // only the three left: seven on the shelf, a count in the window would record seven
      expect(total).toEqual({ hand: 7000, held: 0 });
      expect(recordOf(out, 'order', 'O1')).toMatchObject({ goods: 'out' });
      const cancelled = run(FLOW_KINDS, DEMO_PREPARED, out, [cancel(out)]);
      total = figures(goodsOf(cancelled), total);
      expect(recordOf(after(out, cancelled), 'order', 'O1')).not.toHaveProperty('returning');
      // the three are back at once; nothing more than the three left the shelf, and nothing is held out
      expect(total.hand).toBe(10_000);
    }
  });

  it('part-goods#8: a whole order on its way that is cancelled is still returning, its goods out until received', () => {
    const confirmed = worldOf(['order', { ...held, goods: undefined, status: 'confirmed' }]);
    const given = after(
      confirmed,
      run(FLOW_KINDS, DEMO_PREPARED, confirmed, [give(confirmed, 'D1', 10)]),
    );
    const out = after(given, run(FLOW_KINDS, DEMO_PREPARED, given, [move('on-the-way')]));
    const cancelled = after(
      out,
      run(FLOW_KINDS, DEMO_PREPARED, out, [
        {
          kind: 'request',
          id: 'D1',
          button: 'cancel',
          next: { ...recordOf(out, 'request', 'D1'), state: 'cancelled' },
        },
      ]),
    );
    expect(recordOf(cancelled, 'order', 'O1')).toMatchObject({ goods: 'out', returning: true });
  });

  it('part-goods#9: goods asked back stay out through a give, and the delivery that fulfils the order drops the mark and leaves them out', () => {
    const asked: FlowRecord = { ...held, goods: 'out', returning: true, status: 'prepared' };
    const start = worldOf(['order', asked]);
    const given = run(FLOW_KINDS, DEMO_WAREHOUSE, start, [give(start, 'D2', 10, 'prepared')]);
    // pinned: the figures do not move at the give
    expect(itemsOf(given)).toEqual([]);
    const world = after(start, given);
    expect(recordOf(world, 'order', 'O1')).toMatchObject({ goods: 'out', returning: true });
    const way = after(world, run(FLOW_KINDS, DEMO_WAREHOUSE, world, [move('on-the-way')]));
    const done = run(FLOW_KINDS, DEMO_WAREHOUSE, way, [deliverOf(way, 'D2')]);
    expect(itemsOf(done)).toEqual([]);
    const fulfilled = recordOf(after(way, done), 'order', 'O1');
    expect(fulfilled).toMatchObject({ state: 'fulfilled', goods: 'out' });
    expect(fulfilled).not.toHaveProperty('returning');
  });

  it('part-goods#5: an order with a stored word none of the three, in its rest, is refused', () => {
    const start = worldOf(['order', { ...held, restGoods: 'in' }]);
    expect(run(FLOW_KINDS, DEMO_WAREHOUSE, start, [move('prepared')])).toEqual({
      refused: { reason: 'goods-word', at: 'order/O1' },
    });
  });
});

describe('a press that names the status its stage is left at', () => {
  const sendOut = (world: World, status?: string): FlowPress => ({
    kind: 'order',
    id: 'O1',
    button: 'send',
    next: recordOf(world, 'order', 'O1'),
    ...(status === undefined ? {} : { status }),
  });
  const alone = () => worldOf(['order', order('confirmed', null, 'ready')]);

  it('outside#1: a send with no delivery lands the order on the status named, in its own stage, in place of the one it keeps', () => {
    const world = alone();
    const kept = run(FLOW_KINDS, DEFAULT_FLOW, world, [sendOut(world)]);
    expect(recordOf(after(world, kept), 'order', 'O1')).toMatchObject({
      state: 'confirmed',
      status: 'ready',
    });
    const named = run(FLOW_KINDS, DEFAULT_FLOW, world, [sendOut(world, 'shipped')]);
    expect(recordOf(after(world, named), 'order', 'O1')).toMatchObject({
      state: 'confirmed',
      status: 'shipped',
    });
    expect(named).toMatchObject({ moved: [] });
  });

  it('outside#2: a status that is not of the stage the button lands on, or is none, is refused as the stage', () => {
    const world = alone();
    for (const status of ['fulfilled', 'cancelled', 'nowhere']) {
      expect(run(FLOW_KINDS, DEFAULT_FLOW, world, [sendOut(world, status)]), status).toEqual({
        refused: { reason: 'stage', at: 'order/O1' },
      });
    }
  });

  it('outside#3: the confirmed stage’s "shipped" is the status a carrier’s send lands on where the company holds it there, else none', () => {
    expect(outsideSentAt(DEFAULT_FLOW)).toBe('shipped');
    expect(outsideSentAt(BARE_FLOW)).toBeUndefined();
    expect(outsideSentAt({ kinds: {}, rules: [] })).toBeUndefined();
    const moved = {
      ...DEFAULT_FLOW,
      kinds: {
        ...DEFAULT_FLOW.kinds,
        order: {
          ...DEFAULT_FLOW.kinds['order'],
          statuses: DEFAULT_FLOW.kinds['order'].statuses.map((one) =>
            one.key === 'shipped' ? { ...one, stage: 'fulfilled' } : one,
          ),
        },
      },
    };
    expect(outsideSentAt(moved)).toBeUndefined();
  });

  it('outside#5: the company’s own `carrierSent` wins over "shipped" and the given step, and `null` keeps the order’s step', () => {
    const order = DEFAULT_FLOW.kinds['order'];
    const named = (carrierSent: string | null, given?: string): FlowConfig => ({
      ...DEFAULT_FLOW,
      kinds: {
        ...DEFAULT_FLOW.kinds,
        order: { ...order, ...(given === undefined ? {} : { given }), carrierSent },
      },
    });
    expect(outsideSentAt(named('ready'))).toBe('ready');
    expect(outsideSentAt(named('ready', 'accepted'))).toBe('ready');
    expect(outsideSentAt(named(null, 'accepted'))).toBeUndefined();
  });

  it('outside#4: a fulfil with no delivery finishes the order at once, whatever status it stood at', () => {
    const world = alone();
    const done = run(FLOW_KINDS, DEFAULT_FLOW, world, [
      {
        kind: 'order',
        id: 'O1',
        button: 'fulfil',
        next: recordOf(world, 'order', 'O1'),
      },
    ]);
    const finished = recordOf(after(world, done), 'order', 'O1');
    expect(finished).toMatchObject({ state: 'fulfilled' });
    expect(finished).not.toHaveProperty('status');
  });
});

describe('the flow engine on a company whose give lands on a step', () => {
  const cloth = DEMO_GIVEN_CONFIG;
  const given = (world: World, from?: string): FlowPress => ({
    kind: 'order',
    id: 'O1',
    button: 'send',
    next: {
      ...recordOf(world, 'order', 'O1'),
      request: { id: 'D1', day: '2026-12-02', ...(from ? { from } : {}) },
    },
    made: [{ kind: 'request', record: delivery('waiting', 'waiting') }],
    status: 'on-the-way',
  });
  const ready = () => worldOf(['order', order('confirmed', null, 'prepared')]);

  it('given-status#2: a give lands the order on the given step and its note stands at "Nháp"', () => {
    expect(givenAt(cloth)).toBe('on-the-way');
    const world = ready();
    const next = after(world, run(FLOW_KINDS, cloth, world, [given(world)]));
    expect(statusOf(FLOW_KINDS, cloth, 'order', recordOf(next, 'order', 'O1'))).toBe('on-the-way');
    expect(statusOf(FLOW_KINDS, cloth, 'request', recordOf(next, 'request', 'D1'))).toBe('waiting');
  });

  it('given-status#3: a note cancelled puts the order back at "Có hàng", a note delivered finishes it', () => {
    const world = ready();
    const gave = after(world, run(FLOW_KINDS, cloth, world, [given(world)]));
    const cancelled = after(gave, run(FLOW_KINDS, cloth, gave, [cancelDelivery(gave)]));
    expect(statusOf(FLOW_KINDS, cloth, 'order', recordOf(cancelled, 'order', 'O1'))).toBe(
      'prepared',
    );
    const done = after(gave, run(FLOW_KINDS, cloth, gave, [deliver(gave)]));
    expect(recordOf(done, 'order', 'O1')).toMatchObject({ state: 'fulfilled' });
  });

  it('given-status#4: a company with none gives no status, and an order with no given step keeps the carrier’s own rule', () => {
    expect(givenAt(DEMO_WAREHOUSE)).toBeUndefined();
    expect(outsideSentAt(cloth)).toBe('on-the-way');
  });
});

describe('a status of a company’s own before the confirm, which a line cannot say', () => {
  it('own-statuses#8: moves a draft inside its stage, and the confirm clears the status', () => {
    const config: FlowConfig = {
      kinds: {
        order: {
          statuses: [{ key: 'checked', stage: 'draft', word: { vi: 'Đã kiểm', en: 'Checked' } }],
          moves: [['draft', 'checked']],
        },
      },
      rules: [],
    };
    const world = worldOf(['order', { id: 'O1', state: 'draft', request: null, lines: [] }]);
    const moved = after(
      world,
      run(FLOW_KINDS, config, world, [{ kind: 'order', id: 'O1', move: 'checked' }]),
    );
    const checked = recordOf(moved, 'order', 'O1');
    expect(checked).toMatchObject({ state: 'draft', status: 'checked' });
    const done = after(
      moved,
      run(FLOW_KINDS, config, moved, [
        { kind: 'order', id: 'O1', button: 'confirm', next: checked },
      ]),
    );
    expect(recordOf(done, 'order', 'O1')).toMatchObject({ state: 'confirmed' });
    expect(recordOf(done, 'order', 'O1')).not.toHaveProperty('status');
  });
});
