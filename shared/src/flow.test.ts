import { describe, expect, it } from 'vitest';
import { DEMO_OWN_STATUSES } from './demo';
import { type FlowPress, type FlowResult, flowKey, run, statusOf } from './flow';
import { checkFlow, type FlowConfig, type FlowKinds, type FlowRecord } from './flow-config';
import { FLOW_KINDS } from './kinds';
import { DEFAULT_FLOW } from './orders-flow';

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

const order = (state: string, request: string | null = 'D1', status?: string): FlowRecord => ({
  id: 'O1',
  state,
  ...(status ? { status } : {}),
  request: request ? { id: request, day: '2026-12-01' } : null,
});
const delivery = (state: string, status?: string): FlowRecord => ({
  id: 'D1',
  state,
  ...(status ? { status } : {}),
  order: { id: 'O1' },
  day: '2026-12-02',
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
    expect(recordOf(next, 'order', 'O1')).toEqual({ id: 'O1', state: 'confirmed', request: null });
    expect(recordOf(next, 'request', 'D1').state).toBe('cancelled');
    expect(result).toMatchObject({ moved: [], passed: [] });
  });

  it('own-statuses#6: an order cancelled cancels its waiting delivery, and a status moves once a press, so the rule that would free the order is passed', () => {
    const world = pair('confirmed', 'waiting');
    const result = run(FLOW_KINDS, DEFAULT_FLOW, world, [cancelOrder(world)]);
    const next = after(world, result);
    expect(recordOf(next, 'order', 'O1')).toEqual({ id: 'O1', state: 'cancelled', request: null });
    expect(recordOf(next, 'request', 'D1').state).toBe('cancelled');
    expect(result).toMatchObject({
      moved: [{ kind: 'request', id: 'D1', from: 'waiting', to: 'cancelled', rule: null }],
      passed: ['cancelled-frees'],
    });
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
    expect(recordOf(back, 'order', 'O1')).toEqual({ id: 'O1', state: 'confirmed', request: null });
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
