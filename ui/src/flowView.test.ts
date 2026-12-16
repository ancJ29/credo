import { DEFAULT_FLOW, FLOW_KINDS, type FlowKinds } from '@credo/shared';
import { DEMO_OWN_STATUSES, DEMO_PREPARED } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { flowRows, flowRules, stageOf } from './flowView';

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
    expect(shape(flowRows(FLOW_KINDS, DEFAULT_FLOW, 'order'))).toEqual([
      ['draft', 'draft', true, 1, false, false, [], ['confirm>confirmed', 'cancel>cancelled']],
      ['confirmed', 'confirmed', true, 1, false, false, [], ['cancel>cancelled']],
      ['fulfilled', 'fulfilled', true, 1, false, true, [], []],
      ['cancelled', 'cancelled', true, 1, false, true, [], []],
    ]);
    expect(shape(flowRows(FLOW_KINDS, DEFAULT_FLOW, 'request'))).toEqual([
      ['waiting', 'waiting', true, 1, false, false, [], ['deliver>delivered', 'cancel>cancelled']],
      ['delivered', 'delivered', true, 1, false, true, [], []],
      ['cancelled', 'cancelled', true, 1, false, true, [], []],
    ]);
  });

  it('own-statuses#flow-screen: reads the second config: the company’s statuses after their stage’s own, each with the moves the map allows and named where the company gave a word', () => {
    expect(shape(flowRows(FLOW_KINDS, DEMO_OWN_STATUSES, 'order'))).toEqual([
      ['draft', 'draft', true, 1, false, false, [], ['confirm>confirmed', 'cancel>cancelled']],
      ['confirmed', 'confirmed', true, 2, true, false, ['on-the-way'], ['cancel>cancelled']],
      ['on-the-way', 'confirmed', false, 2, true, false, ['confirmed'], ['cancel>cancelled']],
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
    expect(flowRules(toy, { kinds: {}, rules: [] })).toEqual({
      rules: [],
      fixed: [{ kind: 'parcel', stage: 'sent' }],
    });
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
    expect(goodsOf(DEFAULT_FLOW)).toEqual([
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

describe('flowRules', () => {
  it('own-statuses#flow-screen: names no fixed line for a kind whose code does nothing on entering a stage', () => {
    const { enter: _enter, ...bare } = FLOW_KINDS.order;
    expect(flowRules({ order: bare }, DEFAULT_FLOW).fixed).toEqual([]);
  });

  it('own-statuses#flow-screen: lists the company’s rules in its order as a kind’s status and the linked kind’s, then what the code always does', () => {
    const { rules, fixed } = flowRules(FLOW_KINDS, DEMO_OWN_STATUSES);
    expect(rules.map(({ key, when, then }) => [key, when, then])).toEqual(
      DEMO_OWN_STATUSES.rules.map(({ key, when, then }) => [
        key,
        when,
        { kind: then.link, status: then.status },
      ]),
    );
    expect(fixed).toEqual([
      { kind: 'order', stage: 'cancelled' },
      { kind: 'request', stage: 'cancelled' },
    ]);
  });
});

describe('stageOf', () => {
  it('own-statuses#flow-screen: gives the stage a status stands in, the status itself where the config does not name it', () => {
    expect(stageOf(FLOW_KINDS, DEMO_OWN_STATUSES, 'order', 'on-the-way')).toBe('confirmed');
    expect(stageOf(FLOW_KINDS, DEFAULT_FLOW, 'order', 'draft')).toBe('draft');
    expect(stageOf(FLOW_KINDS, DEFAULT_FLOW, 'order', 'gone')).toBe('gone');
  });
});
