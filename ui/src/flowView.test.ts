import { BARE_FLOW, DEFAULT_FLOW, FLOW_KINDS, type FlowKinds } from '@credo/shared';
import { DEMO_OWN_STATUSES, DEMO_PREPARED } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { flowPath, flowRows, stageOf } from './flowView';

const shape = (rows: ReturnType<typeof flowRows>) =>
  rows.map(({ key, stage, first, inStage, named, end, moves, buttons }) => [
    key,
    stage,
    first,
    inStage,
    named,
    end,
    moves,
    buttons.map(({ button, lands }) => `${button}>${lands}`),
  ]);

describe('flowRows', () => {
  it('own-statuses#flow-screen: reads a company that set nothing as the stages themselves, with the buttons that leave each stage and no move, a rule-only button and a button that stays in its stage left out', () => {
    expect(shape(flowRows(FLOW_KINDS, BARE_FLOW, 'order'))).toEqual([
      ['draft', 'draft', true, 1, false, false, [], ['confirm>confirmed', 'cancel>cancelled']],
      ['confirmed', 'confirmed', true, 1, false, false, [], ['cancel>cancelled', 'reopen>draft']],
      ['fulfilled', 'fulfilled', true, 1, false, true, [], []],
      ['cancelled', 'cancelled', true, 1, false, true, [], []],
    ]);
    expect(shape(flowRows(FLOW_KINDS, BARE_FLOW, 'request'))).toEqual([
      ['waiting', 'waiting', true, 1, false, false, [], ['deliver>delivered', 'cancel>cancelled']],
      ['delivered', 'delivered', true, 1, false, true, [], []],
      ['cancelled', 'cancelled', true, 1, false, true, [], []],
    ]);
  });

  it('own-statuses#flow-screen: reads the second config: the company’s statuses after their stage’s own, each with the moves the map allows and named where the company gave a word', () => {
    expect(shape(flowRows(FLOW_KINDS, DEMO_OWN_STATUSES, 'order'))).toEqual([
      ['draft', 'draft', true, 1, false, false, [], ['confirm>confirmed', 'cancel>cancelled']],
      [
        'confirmed',
        'confirmed',
        true,
        2,
        true,
        false,
        ['on-the-way'],
        ['cancel>cancelled', 'reopen>draft'],
      ],
      [
        'on-the-way',
        'confirmed',
        false,
        2,
        true,
        false,
        ['confirmed'],
        ['cancel>cancelled', 'reopen>draft'],
      ],
      ['fulfilled', 'fulfilled', true, 1, true, true, [], []],
      ['cancelled', 'cancelled', true, 1, false, true, [], []],
    ]);
    expect(flowRows(FLOW_KINDS, DEMO_OWN_STATUSES, 'request').map(({ key }) => key)).toEqual([
      'waiting',
      'picked-up',
      'delivered',
      'cancelled',
    ]);
  });

  it('own-statuses#flow-screen: walks the kinds it is given, so a kind the company has no entry for and a kind of another name read the same way', () => {
    const toy: FlowKinds = {
      parcel: {
        starts: ['packed'],
        ends: ['sent'],
        stands: { packed: null, sent: null },
        buttons: {
          post: { from: ['packed'], to: 'sent' },
          hold: { from: ['packed'], to: 'packed' },
          auto: { from: ['packed'], to: 'sent', rule: ['x'] },
        },
        link: { kind: 'parcel', idOf: () => null, live: () => false },
        enter: { sent: () => [] },
      },
    };
    expect(shape(flowRows(toy, { kinds: {}, rules: [] }, 'parcel'))).toEqual([
      ['packed', 'packed', true, 1, false, false, [], ['post>sent']],
      ['sent', 'sent', true, 1, false, true, [], []],
    ]);
  });
});

describe('flowRows and the goods', () => {
  const goodsOf = (config: Parameters<typeof flowRows>[1], kind = 'order') =>
    flowRows(FLOW_KINDS, config, kind).map(({ key, goods }) => `${key}:${goods}`);

  it('own-stock#S17: says for companies A and B at which status goods are set aside and gone, as the engine places them', () => {
    expect(goodsOf(DEMO_OWN_STATUSES)).toEqual([
      'draft:free',
      'confirmed:held',
      'on-the-way:held',
      'fulfilled:out',
      'cancelled:free',
    ]);
    expect(goodsOf(DEMO_PREPARED)).toEqual([
      'draft:free',
      'confirmed:free',
      'prepared:held',
      'on-the-way:out',
      'fulfilled:out',
      'cancelled:free',
    ]);
  });

  it('own-stock#S17: reads a company with no table as not touching, the delivery as saying nothing, and a word this version does not know as written', () => {
    expect(goodsOf(BARE_FLOW)).toEqual([
      'draft:free',
      'confirmed:free',
      'fulfilled:free',
      'cancelled:free',
    ]);
    expect(goodsOf(DEMO_OWN_STATUSES, 'request').every((one) => one.endsWith(':null'))).toBe(true);
    const odd = {
      ...DEMO_OWN_STATUSES,
      kinds: {
        ...DEMO_OWN_STATUSES.kinds,
        order: { ...DEMO_OWN_STATUSES.kinds.order, goods: { confirmed: 'in', fulfilled: 'out' } },
      },
    };
    expect(goodsOf(odd)).toContain('confirmed:in');
    expect(goodsOf(odd)).toContain('on-the-way:free');
  });
});

describe('the default a company that set nothing runs', () => {
  it('own-statuses#flow-screen: reads credo’s default as the legacy statuses, each named, four steps of one stage going forward only, a back to draft from each, and a cancelled delivery taking nothing back', () => {
    expect(shape(flowRows(FLOW_KINDS, DEFAULT_FLOW, 'order'))).toEqual([
      ['draft', 'draft', true, 1, true, false, [], ['confirm>confirmed', 'cancel>cancelled']],
      [
        'confirmed',
        'confirmed',
        true,
        4,
        true,
        false,
        ['accepted'],
        ['cancel>cancelled', 'reopen>draft'],
      ],
      [
        'accepted',
        'confirmed',
        false,
        4,
        true,
        false,
        ['ready'],
        ['cancel>cancelled', 'reopen>draft'],
      ],
      [
        'ready',
        'confirmed',
        false,
        4,
        true,
        false,
        ['shipped'],
        ['cancel>cancelled', 'reopen>draft'],
      ],
      ['shipped', 'confirmed', false, 4, true, false, [], ['cancel>cancelled', 'reopen>draft']],
      ['fulfilled', 'fulfilled', true, 1, true, true, [], []],
      ['cancelled', 'cancelled', true, 1, true, true, [], []],
    ]);
    expect(shape(flowRows(FLOW_KINDS, DEFAULT_FLOW, 'request'))).toEqual([
      ['waiting', 'waiting', true, 1, true, false, [], ['deliver>delivered', 'cancel>cancelled']],
      ['delivered', 'delivered', true, 1, true, true, [], []],
      ['cancelled', 'cancelled', true, 1, true, true, [], []],
    ]);
    expect(stageOf(FLOW_KINDS, DEFAULT_FLOW, 'order', 'shipped')).toBe('confirmed');
  });
});

describe('stageOf', () => {
  it('own-statuses#flow-screen: gives the stage a status stands in, the status itself where the config does not name it', () => {
    expect(stageOf(FLOW_KINDS, DEMO_OWN_STATUSES, 'order', 'on-the-way')).toBe('confirmed');
    expect(stageOf(FLOW_KINDS, BARE_FLOW, 'order', 'draft')).toBe('draft');
    expect(stageOf(FLOW_KINDS, BARE_FLOW, 'order', 'gone')).toBe('gone');
  });
});

describe('flowPath', () => {
  /** A step as a line: its number, key, how it is reached, what it does, the goods word. */
  const line = (step: ReturnType<typeof flowPath>['steps'][number]) =>
    [
      step.number,
      step.key,
      step.how.buttons.map(({ button, anywhere }) => `${button}${anywhere ? '*' : ''}`),
      step.how.rules.map(({ kind, status }) => `${kind}/${status}`),
      step.then.map(({ kind, status }) => `${kind}/${status}`),
      step.always,
      step.goods,
      step.goes,
    ] as const;

  it('flow-ux#2: reads a company that set nothing as numbered steps ending with the first end, the other end an exit, how each is reached and what the code always does', () => {
    const order = flowPath(FLOW_KINDS, BARE_FLOW, 'order');
    expect(order.steps.map(line)).toEqual([
      [1, 'draft', ['reopen'], [], [], 'draft', null, null],
      [2, 'confirmed', ['confirm'], ['request/cancelled'], [], null, null, null],
      [3, 'fulfilled', [], ['request/delivered'], [], null, null, null],
    ]);
    expect(order.exits.map(line)).toEqual([
      [null, 'cancelled', ['cancel*'], [], [], 'cancelled', null, null],
    ]);
    expect(order.free).toEqual([]);
    const request = flowPath(FLOW_KINDS, BARE_FLOW, 'request');
    expect(request.steps.map(line)).toEqual([
      [1, 'waiting', [], [], [], null, null, null],
      [2, 'delivered', ['deliver'], [], ['order/fulfilled'], 'delivered', null, null],
    ]);
    expect(request.exits.map(line)).toEqual([
      [null, 'cancelled', ['cancel'], [], ['order/confirmed'], 'cancelled', null, null],
    ]);
  });

  it('flow-ux#2: reads credo’s default as six numbered steps, the four of one stage each leading to the next, a cancelled delivery named nowhere', () => {
    const order = flowPath(FLOW_KINDS, DEFAULT_FLOW, 'order');
    expect(order.steps.map(line)).toEqual([
      [1, 'draft', ['reopen'], [], [], 'draft', null, null],
      [2, 'confirmed', ['confirm'], [], [], null, null, ['accepted']],
      [3, 'accepted', [], [], [], null, null, ['ready']],
      [4, 'ready', [], [], [], null, null, ['shipped']],
      [5, 'shipped', [], [], [], null, null, []],
      [6, 'fulfilled', [], ['request/delivered'], [], null, null, null],
    ]);
    expect(order.exits.map(line)).toEqual([
      [null, 'cancelled', ['cancel*'], [], [], 'cancelled', null, null],
    ]);
    expect(order.free).toEqual([]);
    const request = flowPath(FLOW_KINDS, DEFAULT_FLOW, 'request');
    expect(request.exits.map(line)).toEqual([
      [null, 'cancelled', ['cancel'], [], [], 'cancelled', null, null],
    ]);
  });

  it('flow-ux#3/#4/#5/#6: reads the second config: the free stage said once with its numbers, each rule at the step that starts it, the goods only where held or out', () => {
    const order = flowPath(FLOW_KINDS, DEMO_OWN_STATUSES, 'order');
    expect(order.steps.map(line)).toEqual([
      [1, 'draft', ['reopen'], [], [], 'draft', null, null],
      [
        2,
        'confirmed',
        ['confirm'],
        ['request/cancelled', 'request/waiting'],
        [],
        null,
        'held',
        null,
      ],
      [3, 'on-the-way', [], ['request/picked-up'], [], null, 'held', null],
      [4, 'fulfilled', [], ['request/delivered'], [], null, 'out', null],
    ]);
    expect(order.free).toEqual([[2, 3]]);
    const request = flowPath(FLOW_KINDS, DEMO_OWN_STATUSES, 'request');
    expect(request.steps.map(line)).toEqual([
      [1, 'waiting', [], [], ['order/confirmed'], null, null, null],
      [2, 'picked-up', [], [], ['order/on-the-way'], null, null, null],
      [3, 'delivered', ['deliver'], [], ['order/fulfilled'], 'delivered', null, null],
    ]);
    expect(request.exits.map(line)).toEqual([
      [null, 'cancelled', ['cancel'], [], ['order/confirmed'], 'cancelled', null, null],
    ]);
    expect(request.free).toEqual([[1, 2]]);
    expect(
      flowPath(FLOW_KINDS, DEMO_PREPARED, 'order').steps.map(({ key, goods }) => `${key}:${goods}`),
    ).toEqual(['draft:null', 'confirmed:null', 'prepared:held', 'on-the-way:out', 'fulfilled:out']);
  });

  it('flow-ux#6: says where each status may be pressed to in a stage with a way missing, and no free line for it', () => {
    const limited = {
      ...DEMO_PREPARED,
      kinds: {
        ...DEMO_PREPARED.kinds,
        order: {
          ...DEMO_PREPARED.kinds.order,
          moves: DEMO_PREPARED.kinds.order.moves.filter(
            ([from, to]) => !(from === 'prepared' && to === 'confirmed'),
          ),
        },
      },
    };
    const order = flowPath(FLOW_KINDS, limited, 'order');
    expect(order.free).toEqual([]);
    const goes = Object.fromEntries(order.steps.map(({ key, goes: to }) => [key, to]));
    expect(goes.draft).toBeNull();
    expect(goes.fulfilled).toBeNull();
    expect(goes.prepared).not.toContain('confirmed');
    expect(goes.confirmed).toEqual(expect.arrayContaining(['prepared']));
    // none to press to: said as an empty list
    const none = {
      ...limited,
      kinds: { ...limited.kinds, order: { ...limited.kinds.order, moves: [] } },
    };
    expect(
      flowPath(FLOW_KINDS, none, 'order').steps.find(({ key }) => key === 'prepared')?.goes,
    ).toEqual([]);
  });

  it('flow-ux#2/#3: reads two toy kinds from data alone: two exits, a button pressed at every stage before the end, a rule-only button, and no rule leading from a kind it does not know', () => {
    const toy: FlowKinds = {
      parcel: {
        starts: ['packed'],
        ends: ['sent', 'lost', 'returned'],
        stands: { packed: null, checked: null, sent: null, lost: null, returned: null },
        buttons: {
          check: { from: ['packed'], to: 'checked' },
          post: { from: ['checked'], to: 'sent' },
          hold: { from: ['packed'], to: 'packed' },
          drop: { from: ['packed', 'checked'], to: 'lost' },
          back: { from: ['checked'], to: 'returned' },
          auto: { from: ['packed'], to: 'sent', rule: ['x'] },
        },
        link: { kind: 'parcel', idOf: () => null, live: () => false },
        enter: { lost: () => [] },
      },
    };
    const path = flowPath(toy, { kinds: {}, rules: [] }, 'parcel');
    expect(path.steps.map(line)).toEqual([
      [1, 'packed', [], [], [], null, null, null],
      [2, 'checked', ['check'], [], [], null, null, null],
      [3, 'sent', ['post'], [], [], null, null, null],
    ]);
    expect(path.exits.map(line)).toEqual([
      [null, 'lost', ['drop*'], [], [], 'lost', null, null],
      [null, 'returned', ['back'], [], [], null, null, null],
    ]);
    const ruled = flowPath(
      toy,
      {
        kinds: {},
        rules: [
          {
            key: 'a',
            when: { kind: 'parcel', status: 'sent' },
            then: { link: 'parcel', status: 'checked' },
          },
          {
            key: 'b',
            when: { kind: 'ghost', status: 'x' },
            then: { link: 'parcel', status: 'checked' },
          },
        ],
      },
      'parcel',
    );
    expect(ruled.steps[1].how.rules).toEqual([{ kind: 'parcel', status: 'sent' }]);
    expect(ruled.steps[2].then).toEqual([{ kind: 'parcel', status: 'checked' }]);
    // a kind that declares no end has no exit and every stage in its path
    const open = flowPath(
      { loop: { ...toy.parcel, ends: [], enter: undefined } },
      { kinds: {}, rules: [] },
      'loop',
    );
    expect(open.exits).toEqual([]);
    expect(open.steps).toHaveLength(5);
  });
});

describe('a step’s button name', () => {
  it('status-colors#S13: reads each row’s act and whether a way of the company leads to it, and the path hands them to its step', () => {
    const rows = flowRows(FLOW_KINDS, DEMO_OWN_STATUSES, 'order').map(({ key, act, led }) => [
      key,
      act?.vi ?? null,
      led,
    ]);
    expect(rows).toEqual([
      ['draft', null, false],
      ['confirmed', null, true],
      ['on-the-way', 'Bắt đầu giao', true],
      ['fulfilled', null, false],
      ['cancelled', null, false],
    ]);
    const steps = flowPath(FLOW_KINDS, DEMO_OWN_STATUSES, 'order').steps;
    expect(steps.map(({ key, act, led }) => [key, act?.en ?? null, led])).toEqual([
      ['draft', null, false],
      ['confirmed', null, true],
      ['on-the-way', 'Start delivery', true],
      ['fulfilled', null, false],
    ]);
  });
});
