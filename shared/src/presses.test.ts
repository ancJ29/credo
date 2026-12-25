import { describe, expect, it } from 'vitest';
import { DEMO_OWN_STATUSES, DEMO_WAREHOUSE, demoId } from './demo';
import { type FlowConfig } from './flow-config';
import { run } from './flow';
import { mayMove, movesFrom } from './flow-read';
import { FLOW_KINDS } from './kinds';
import { DEFAULT_FLOW } from './orders-flow';
import {
  clientPressesDocSchema,
  countedPresses,
  limitsPresses,
  mayPress,
  namedBy,
  PRESS_LIMITS,
  type Press,
  type PressList,
  pressesSchema,
  pressesSentTo,
  pressRight,
  saveClientPressesRequestSchema,
  settledPresses,
  stepsAsked,
  stepsOf,
  stepsPassed,
  type PressWho,
  unaskedStep,
  withKeptPeople,
} from './presses';

const [KHO, VAN] = [demoId(1), demoId(2)];
const [TU, LAN, AN] = [demoId(11), demoId(12), demoId(13)];
const list = (named: Partial<PressList> = {}): PressList => ({
  departments: [],
  people: [],
  without: [],
  ...named,
});
const who = (held: Partial<PressWho> = {}): PressWho => ({
  root: false,
  permissions: {},
  employeeId: TU,
  department: KHO,
  ...held,
});
const sees = { 'orders.canView': true, 'deliveries.canView': true };
const rights = {
  'orders.canEdit': true,
  'orders.canDelete': true,
  'deliveries.canEdit': true,
  'deliveries.canDelete': true,
};

/** A company whose carrier's send lands the order on a step that is not the give's. */
const sentFlow: FlowConfig = {
  kinds: {
    order: {
      statuses: [
        { key: 'on-the-way', stage: 'confirmed', word: { vi: 'Đang giao', en: 'On the way' } },
        { key: 'shipped', stage: 'confirmed', word: { vi: 'Đã gửi', en: 'Shipped' } },
      ],
      moves: [],
      given: 'on-the-way',
    },
  },
  rules: [],
};

const TABLE: [string, Press, FlowConfig, string[]][] = [
  [
    'a confirm with no driver',
    { press: 'confirm', given: false },
    DEFAULT_FLOW,
    ['order/confirmed'],
  ],
  [
    'a confirm that gives',
    { press: 'confirm', given: true },
    DEFAULT_FLOW,
    ['order/confirmed', 'request/waiting'],
  ],
  ['the give', { press: 'send' }, DEMO_WAREHOUSE, ['request/waiting']],
  ['a move', { press: 'move', kind: 'order', to: 'prepared' }, DEMO_WAREHOUSE, ['order/prepared']],
  [
    'a note’s move',
    { press: 'move', kind: 'request', to: 'picked-up' },
    DEMO_OWN_STATUSES,
    ['request/picked-up'],
  ],
  [
    'a move to the given step',
    { press: 'move', kind: 'order', to: 'on-the-way' },
    sentFlow,
    ['request/waiting'],
  ],
  [
    'a note’s move to a key the order gives by',
    { press: 'move', kind: 'request', to: 'on-the-way' },
    sentFlow,
    ['request/on-the-way'],
  ],
  ['back to draft', { press: 'reopen' }, DEFAULT_FLOW, ['order/draft']],
  ['the cancel', { press: 'cancel' }, DEFAULT_FLOW, ['order/cancelled']],
  [
    'a carrier that lands on a step of its own',
    { press: 'outside', how: 'carrier' },
    sentFlow,
    ['order/shipped'],
  ],
  [
    'a carrier where the order keeps its step',
    { press: 'outside', how: 'carrier' },
    { kinds: {}, rules: [] },
    ['request/waiting'],
  ],
  [
    'a carrier that lands where the give does',
    { press: 'outside', how: 'carrier' },
    { kinds: { order: { ...sentFlow.kinds.order, carrierSent: 'on-the-way' } }, rules: [] },
    ['request/waiting'],
  ],
  ['the counter', { press: 'outside', how: 'counter' }, sentFlow, ['order/fulfilled']],
  ['a carrier’s delivery', { press: 'outsideDone' }, DEFAULT_FLOW, ['order/fulfilled']],
  ['the office’s delivery', { press: 'delivered' }, DEFAULT_FLOW, ['request/delivered']],
  ['a note cancelled', { press: 'cancelNote' }, DEFAULT_FLOW, ['request/cancelled']],
];

describe('who may press each step', () => {
  it('refuses the office’s report of a delivery to everybody where no list names who may, the owner too', () => {
    const owner = who({ root: true, permissions: {} });
    expect(mayPress(undefined, DEFAULT_FLOW, owner, { press: 'delivered' })).toBe(false);
    expect(mayPress({}, DEFAULT_FLOW, owner, { press: 'delivered' })).toBe(false);
    const nobody = { 'request/delivered': list({}) };
    expect(mayPress(nobody, DEFAULT_FLOW, owner, { press: 'delivered' })).toBe(true);
  });

  it('asks the give’s list of no note put back to waiting, which keeps the right it asked', () => {
    const back = { press: 'move', kind: 'request', to: 'waiting' } as const;
    const gives = { 'request/waiting': list({ people: [TU] }) };
    const holder = who({ permissions: { 'deliveries.canEdit': true, 'deliveries.canView': true } });
    const named = who({ permissions: { 'deliveries.canView': true } });
    expect(mayPress(gives, DEMO_OWN_STATUSES, holder, back)).toBe(true);
    expect(mayPress(gives, DEMO_OWN_STATUSES, named, back)).toBe(false);
    const note = { id: 'n', state: 'waiting', status: 'picked-up', driver: { id: 'other' } };
    expect(mayMove('request', note, holder, gives, 'waiting')).toBe(true);
    expect(mayMove('request', note, named, gives, 'waiting')).toBe(false);
  });

  it.each(TABLE)('asks for %s the lists of its steps', (_name, press, flow, steps) => {
    expect(stepsAsked(flow, press)).toEqual(steps);
  });

  it.each(TABLE)(
    'on %s: today’s right with no list; with one, the owner and the named who see',
    (_name, press, flow, steps) => {
      const at = (one: PressList) => Object.fromEntries(steps.map((step) => [step, one]));
      const holder = who({ permissions: { ...rights, ...sees } });
      const seer = who({ permissions: sees });
      // the office's report of a delivery has no right of its own
      expect(mayPress(undefined, flow, holder, press)).toBe(press.press !== 'delivered');
      expect(mayPress({}, flow, seer, press)).toBe(false);
      // the right, and not named
      expect(mayPress(at(list({ people: [LAN] })), flow, holder, press)).toBe(false);
      // named without the right; by department; left out of it; left out though named by themselves too
      expect(mayPress(at(list({ people: [TU] })), flow, seer, press)).toBe(true);
      expect(mayPress(at(list({ departments: [KHO] })), flow, seer, press)).toBe(true);
      expect(mayPress(at(list({ departments: [KHO], without: [TU] })), flow, seer, press)).toBe(
        false,
      );
      expect(
        mayPress(at(list({ departments: [KHO], without: [TU], people: [TU] })), flow, seer, press),
      ).toBe(false);
      // named without the right to see it
      expect(mayPress(at(list({ people: [TU] })), flow, who({ permissions: rights }), press)).toBe(
        false,
      );
      // nobody left: the owner alone
      expect(mayPress(at(list()), flow, holder, press)).toBe(false);
      expect(mayPress(at(list()), flow, who({ root: true }), press)).toBe(true);
    },
  );

  it('leaves out whoever a list both names and leaves out, as it is judged and as it is stored', () => {
    const both = list({ departments: [KHO], people: [TU, AN], without: [TU] });

    expect(namedBy(both, who())).toBe(false);
    expect(namedBy(both, who({ department: null }))).toBe(false);
    expect(namedBy(both, who({ employeeId: AN, department: null }))).toBe(true);
    expect(settledPresses({ 'order/draft': both })).toEqual({
      'order/draft': { departments: [KHO], people: [AN], without: [TU] },
    });
  });

  it('gives the operator counts for people, takes departments alone, and keeps the people stored', () => {
    const stored = {
      'order/draft': list({ departments: [KHO], people: [AN], without: [TU, LAN] }),
      'order/cancelled': list({ people: [AN] }),
    };

    const counted = countedPresses(stored);
    expect(counted['order/draft']).toEqual({ departments: [KHO], people: 1, without: 2 });
    expect(clientPressesDocSchema.parse({ presses: counted, version: null }).presses).toEqual(
      counted,
    );
    expect(() => clientPressesDocSchema.parse({ presses: stored, version: null })).toThrow();
    expect(() =>
      saveClientPressesRequestSchema.parse({ presses: stored, version: null }),
    ).toThrow();
    expect(
      withKeptPeople(
        { 'order/draft': { departments: [VAN] }, 'order/fulfilled': { departments: [KHO] } },
        stored,
      ),
    ).toEqual({
      'order/draft': list({ departments: [VAN], people: [AN], without: [TU, LAN] }),
      'order/fulfilled': list({ departments: [KHO] }),
    });
  });

  it('asks no list of its own for the step a give lands on, but for "confirmed"', () => {
    const given = (key: string): FlowConfig => ({
      kinds: { order: { statuses: [], moves: [], given: key } },
      rules: [],
    });

    expect(unaskedStep(sentFlow)).toBe('order/on-the-way');
    expect(unaskedStep(DEFAULT_FLOW)).toBeUndefined();
    expect(unaskedStep(given('confirmed'))).toBeUndefined();
  });

  it('asks both lists of a confirm that gives, each step with no list asking the right', () => {
    const press: Press = { press: 'confirm', given: true };
    const named = { 'order/confirmed': list({ people: [TU] }) };
    expect(mayPress(named, DEFAULT_FLOW, who({ permissions: sees }), press)).toBe(false);
    expect(mayPress(named, DEFAULT_FLOW, who({ permissions: { ...sees, ...rights } }), press)).toBe(
      true,
    );
  });

  it('names nobody by an id nobody holds, a person with no department, or the root with no person', () => {
    const named = list({ departments: [VAN], people: [AN], without: [TU] });
    expect(namedBy(named, who({ employeeId: null, department: null }))).toBe(false);
    expect(namedBy(named, who({ employeeId: null, department: VAN }))).toBe(true);
    expect(namedBy(named, who({ employeeId: undefined, department: undefined }))).toBe(false);
  });

  it('gives each press the right it asks today and the right to see its record', () => {
    expect(pressRight({ press: 'cancel' })).toEqual({
      right: 'orders.canDelete',
      sees: 'orders.canView',
    });
    expect(pressRight({ press: 'cancelNote' })).toEqual({
      right: 'deliveries.canDelete',
      sees: 'deliveries.canView',
    });
    expect(pressRight({ press: 'move', kind: 'request', to: 'x' })).toEqual({
      right: 'deliveries.canEdit',
      sees: 'deliveries.canView',
    });
    expect(pressRight({ press: 'move', kind: 'order', to: 'x' })).toEqual({
      right: 'orders.canEdit',
      sees: 'orders.canView',
    });
  });

  it('offers a person the moves their lists let them make, and a driver every move of their own note', () => {
    const order = { id: demoId(3), state: 'confirmed' };
    const note = { id: demoId(4), state: 'waiting', driver: { id: TU } };
    const keys = (kind: string, record: typeof order, by: PressWho, presses = {}) =>
      movesFrom(DEMO_WAREHOUSE, kind, record, by, 'vi', presses).map(({ key }) => key);
    const seer = who({ permissions: sees });
    expect(keys('order', order, seer)).toEqual([]);
    expect(keys('order', order, seer, { 'order/prepared': list({ departments: [KHO] }) })).toEqual([
      'prepared',
    ]);
    // the way over the kept step goes with it
    expect(
      keys('order', order, who({ permissions: rights }), { 'order/prepared': list() }),
    ).toEqual([]);
    const moved = movesFrom(DEMO_OWN_STATUSES, 'request', note, who(), 'vi', {
      'request/picked-up': list(),
    });
    expect(moved.map(({ key }) => key)).toEqual(['picked-up']);
  });

  it('reads lists of steps within their limits and refuses any other key or size', () => {
    const ok = { 'order/prepared': list({ departments: [KHO] }) };
    expect(pressesSchema.safeParse(ok).success).toBe(true);
    for (const key of ['order', 'order/', 'bill/draft', 'order/Draft', 'order/a/b']) {
      expect(pressesSchema.safeParse({ [key]: list() }).success, key).toBe(false);
    }
    const many = Object.fromEntries(
      Array.from({ length: PRESS_LIMITS.steps + 1 }, (_, at) => [`order/s${at}`, list()]),
    );
    expect(pressesSchema.safeParse(many).success).toBe(false);
    const people = Array.from({ length: PRESS_LIMITS.people + 1 }, (_, at) => demoId(at + 1));
    expect(pressesSchema.safeParse({ 'order/draft': list({ people }) }).success).toBe(false);
  });

  it('lists every step of a company’s statuses, and says whether it limits any', () => {
    const steps = stepsOf(DEMO_WAREHOUSE);
    expect(steps.has('order/prepared')).toBe(true);
    expect(steps.has('request/waiting')).toBe(true);
    expect(steps.has('order/shipped')).toBe(false);
    expect(limitsPresses(undefined)).toBe(false);
    expect(limitsPresses({})).toBe(false);
    expect(limitsPresses({ 'order/draft': list() })).toBe(true);
  });

  it('sends a device, of those left out, its own person alone, and the owner’s all of them', () => {
    const presses = { 'order/draft': list({ departments: [KHO], without: [TU, LAN] }) };
    const sent = (employeeId: string | null | undefined, root = false) =>
      pressesSentTo(presses, { root, employeeId })['order/draft'].without;
    expect(sent(TU)).toEqual([TU]);
    expect(sent(AN)).toEqual([]);
    expect(sent(null)).toEqual([]);
    expect(sent(undefined)).toEqual([]);
    expect(sent(AN, true)).toEqual([TU, LAN]);
    expect(pressesSentTo(presses, undefined)['order/draft'].departments).toEqual([KHO]);
    expect(pressesSentTo(presses, null)['order/draft'].without).toEqual([]);
  });

  const at = (status: string, state = 'confirmed') => ({ id: demoId(3), state, status });
  /** The warehouse's demo, whose give lands on a step of its own. */
  const givenFlow: FlowConfig = {
    ...DEMO_WAREHOUSE,
    kinds: {
      ...DEMO_WAREHOUSE.kinds,
      order: { ...DEMO_WAREHOUSE.kinds.order, given: 'on-the-way' },
    },
  };
  const move = (to: string): Press => ({ press: 'move', kind: 'order', to });
  const counter: Press = { press: 'outside', how: 'counter' };
  const carrier: Press = { press: 'outside', how: 'carrier' };

  it.each([
    ['a move over a step', DEMO_WAREHOUSE, move('on-the-way'), at('confirmed'), ['order/prepared']],
    ['a move to the next step', DEMO_WAREHOUSE, move('prepared'), at('confirmed'), []],
    ['a move back', DEMO_WAREHOUSE, move('confirmed'), at('on-the-way'), []],
    ['a move nowhere known', DEMO_WAREHOUSE, move('gone'), at('confirmed'), []],
    [
      'a note’s move',
      DEMO_WAREHOUSE,
      { press: 'move', kind: 'request', to: 'picked-up' },
      at('confirmed'),
      [],
    ],
    ['the counter', DEMO_WAREHOUSE, counter, at('confirmed'), ['order/prepared']],
    ['a carrier', DEMO_WAREHOUSE, carrier, at('confirmed'), ['order/prepared']],
    ['the counter once prepared', DEMO_WAREHOUSE, counter, at('prepared'), []],
    [
      'the counter on an order off the path',
      DEMO_WAREHOUSE,
      counter,
      at('cancelled', 'cancelled'),
      [],
    ],
    [
      'a carrier before the step it lands on',
      DEFAULT_FLOW,
      carrier,
      at('confirmed'),
      ['order/accepted', 'order/ready'],
    ],
    [
      'the counter with no step of a delivery',
      { kinds: {}, rules: [] },
      counter,
      at('confirmed'),
      [],
    ],
    [
      'a give that leaves the order where it is',
      DEMO_WAREHOUSE,
      { press: 'send' },
      at('confirmed'),
      [],
    ],
    [
      'a give that lands on a step',
      givenFlow,
      { press: 'send' },
      at('confirmed'),
      ['order/prepared', 'request/waiting'],
    ],
    [
      'a confirm with a driver',
      givenFlow,
      { press: 'confirm', given: true },
      at('draft', 'draft'),
      ['order/confirmed', 'order/prepared', 'request/waiting'],
    ],
    [
      'a confirm with a driver that lands nowhere',
      DEMO_WAREHOUSE,
      { press: 'confirm', given: true },
      at('draft', 'draft'),
      [],
    ],
    ['a confirm alone', givenFlow, { press: 'confirm', given: false }, at('draft', 'draft'), []],
    ['back to draft', givenFlow, { press: 'reopen' }, at('on-the-way'), []],
    ['a cancel', givenFlow, { press: 'cancel' }, at('confirmed'), []],
    ['the office’s delivery', givenFlow, { press: 'delivered' }, at('confirmed'), []],
    ['a carrier’s delivery', givenFlow, { press: 'outsideDone' }, at('confirmed'), []],
  ] satisfies [string, FlowConfig, Press, ReturnType<typeof at>, string[]][])(
    'passes with %s the steps it takes the order over',
    (_name, flow, press, order, passed) => {
      expect(stepsPassed(flow, press, order)).toEqual(passed);
    },
  );

  it('asks of the passed steps those with a list, of the owner none', () => {
    const seer = who({ permissions: { ...sees, ...rights } });
    const kept = { 'order/prepared': list({ people: [LAN] }) };
    const order = at('confirmed');
    expect(mayPress(kept, DEMO_WAREHOUSE, seer, counter, order)).toBe(false);
    expect(mayPress(kept, DEMO_WAREHOUSE, who({ root: true }), counter, order)).toBe(true);
    expect(
      mayPress(
        kept,
        DEMO_WAREHOUSE,
        who({ permissions: { ...sees, ...rights }, employeeId: LAN }),
        counter,
        order,
      ),
    ).toBe(true);
    expect(mayPress({}, DEMO_WAREHOUSE, seer, counter, order)).toBe(true);
    expect(mayPress(undefined, DEMO_WAREHOUSE, seer, counter, order)).toBe(true);
    // with no record nothing is passed
    expect(mayPress(kept, DEMO_WAREHOUSE, seer, counter)).toBe(true);
    const moves = movesFrom(DEMO_WAREHOUSE, 'order', order, seer, 'vi', kept);
    expect(moves.map(({ key }) => key)).toEqual([]);
  });

  const note = (status: string) => ({ id: demoId(4), state: 'waiting', status });
  const pick: Press = { press: 'move', kind: 'request', to: 'picked-up' };
  const back: Press = { press: 'move', kind: 'request', to: 'waiting' };

  it.each([
    [
      'forward, the landing step’s own list',
      DEMO_WAREHOUSE,
      pick,
      'confirmed',
      'waiting',
      ['order/prepared', 'order/on-the-way'],
    ],
    [
      'forward, landing on the give’s step',
      givenFlow,
      pick,
      'confirmed',
      'waiting',
      ['order/prepared'],
    ],
    ['forward, the order already there', DEMO_WAREHOUSE, pick, 'on-the-way', 'waiting', []],
    ['back', DEMO_WAREHOUSE, back, 'confirmed', 'picked-up', []],
    ['with no rule', { ...DEMO_WAREHOUSE, rules: [] }, pick, 'confirmed', 'waiting', []],
  ] satisfies [string, FlowConfig, Press, string, string, string[]][])(
    'passes with a note’s move %s',
    (_name, flow, press, from, noteAt, passed) => {
      expect(stepsPassed(flow, press, at(from), note(noteAt))).toEqual(passed);
    },
  );

  it('asks a note’s move the order’s passed steps of who may see the orders', () => {
    const kept = { 'order/prepared': list({ people: [TU] }) };
    const mayMoveNote = (permissions: PressWho['permissions']) =>
      mayPress(kept, DEMO_WAREHOUSE, who({ permissions }), pick, at('confirmed'), note('waiting'));
    expect(mayMoveNote({ ...rights, ...sees })).toBe(true);
    expect(mayMoveNote({ ...rights, 'deliveries.canView': true })).toBe(false);
    // with the note not told, nothing is passed
    expect(stepsPassed(DEMO_WAREHOUSE, pick, at('confirmed'))).toEqual([]);
  });

  it('leaves the order at its step on a give where no step is named for it, so passes none', () => {
    const order = { id: demoId(3), state: 'confirmed', request: null, lines: [] };
    const note = { id: demoId(4), state: 'waiting', order: { id: order.id } };
    const out = run(
      FLOW_KINDS,
      DEMO_WAREHOUSE,
      new Map([[`order/${order.id}`, { kind: 'order', record: order }]]),
      [
        {
          kind: 'order',
          id: order.id,
          button: 'send',
          next: { ...order, request: { id: note.id } },
          made: [{ kind: 'request', record: note }],
        },
      ],
    );
    // the rule of a note back to waiting is not set off by the note a give makes
    expect('writes' in out && out.writes.find(({ kind }) => kind === 'order')!.record.status).toBe(
      undefined,
    );
  });
});
