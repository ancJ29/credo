import { describe, expect, it } from 'vitest';
import {
  DEMO_OWN_STATUSES,
  DEMO_PREPARED,
  DEMO_STAFF_SETUP,
  DEMO_TURNS,
  DEMO_WAREHOUSE,
  ownFlowOf,
} from './demo';
import {
  checkFlow,
  FLOW_COLOURS,
  type FlowConfig,
  type FlowKinds,
  flowConfigSchema,
  hueOfSlot,
  statusStages,
} from './flow-config';
import { demoKindOf } from './demo-kinds';
import { FLOW_KINDS } from './kinds';
import { BARE_FLOW, DEFAULT_FLOW, outsideSentAt } from './orders-flow';

/** Two toy kinds: a task (todo, done) that closes a ticket (open, shut) by a rule. */
const TOYS: FlowKinds = {
  task: {
    starts: ['todo'],
    ends: ['done'],
    stands: { todo: 'open', done: 'open' },
    buttons: { finish: { from: ['todo'], to: 'done' } },
    link: { kind: 'ticket', idOf: () => null, live: () => true },
  },
  ticket: {
    starts: ['open'],
    ends: ['shut'],
    stands: { open: 'todo', shut: null },
    buttons: { close: { from: ['open'], to: 'shut', rule: ['done'] } },
    link: { kind: 'task', idOf: () => null, live: () => true },
  },
};
const word = (text: string) => ({ vi: text, en: text });
const status = (key: string, stage: string) => ({ key, stage, word: word(key) });
const CLOSES = {
  key: 'closes',
  when: { kind: 'task', status: 'done' },
  then: { link: 'ticket', status: 'shut' },
};
const BASE: FlowConfig = { kinds: {}, rules: [CLOSES] };
const with_ = (changes: Partial<FlowConfig> & { kinds?: FlowConfig['kinds'] }): FlowConfig => ({
  ...BASE,
  ...changes,
});
const problemOf = (kinds: FlowKinds, config: unknown) => {
  const checked = checkFlow(kinds, config);
  return 'flow' in checked ? 'valid' : `${checked.problem} ${checked.at}`;
};

describe('the check of a flow config', () => {
  it('own-stock#S4: passes the two companies that keep goods, and refuses each bad table with its reason', () => {
    expect(problemOf(FLOW_KINDS, DEMO_PREPARED)).toBe('valid');
    const table = (goods: Record<string, string>, kind = 'order'): FlowConfig => ({
      ...DEMO_OWN_STATUSES,
      kinds: {
        ...DEMO_OWN_STATUSES.kinds,
        [kind]: { ...DEMO_OWN_STATUSES.kinds[kind], goods },
      },
    });
    const good = { confirmed: 'held', 'on-the-way': 'out', fulfilled: 'out' };
    expect(problemOf(FLOW_KINDS, table(good))).toBe('valid');
    // goods said of a delivery, which declares none
    expect(problemOf(FLOW_KINDS, table({ waiting: 'held' }, 'request'))).toBe('goods-kind request');
    // a status that is not the kind's, or stands in a stage with no goods
    expect(problemOf(FLOW_KINDS, table({ ...good, nowhere: 'held' }))).toBe(
      'goods-status order/nowhere',
    );
    expect(problemOf(FLOW_KINDS, table({ ...good, draft: 'held' }))).toBe(
      'goods-status order/draft',
    );
    expect(problemOf(FLOW_KINDS, table({ ...good, cancelled: 'free' }))).toBe(
      'goods-status order/cancelled',
    );
    // held or free at "fulfilled", or a word that is none of the three
    expect(problemOf(FLOW_KINDS, table({ ...good, fulfilled: 'held' }))).toBe(
      'goods-word order/fulfilled=held',
    );
    expect(problemOf(FLOW_KINDS, table({ ...good, fulfilled: 'free' }))).toBe(
      'goods-word order/fulfilled=free',
    );
    expect(problemOf(FLOW_KINDS, table({ ...good, confirmed: 'in' }))).toBe(
      'goods-word order/confirmed=in',
    );
    // a status of "confirmed" or "fulfilled" left out: the old app's forgotten label
    expect(problemOf(FLOW_KINDS, table({ confirmed: 'held', fulfilled: 'out' }))).toBe(
      'goods-unsaid order/on-the-way',
    );
    expect(problemOf(FLOW_KINDS, table({ confirmed: 'held', 'on-the-way': 'held' }))).toBe(
      'goods-unsaid order/fulfilled',
    );
    expect(problemOf(FLOW_KINDS, table({}))).toBe('goods-unsaid order/confirmed');
    // a word named like what every object inherits is no word
    expect(problemOf(FLOW_KINDS, table({ ...good, confirmed: 'toString' }))).toBe(
      'goods-word order/confirmed=toString',
    );
    expect(problemOf(FLOW_KINDS, table({ ...good, constructor: 'held' }))).toBe(
      'goods-status order/constructor',
    );
    expect(
      problemOf(FLOW_KINDS, {
        kinds: { order: { statuses: [], moves: [], goods: { confirmed: 9 } } },
        rules: [],
      }),
    ).toBe('shape kinds.order.goods.confirmed');
  });

  it('own-statuses#9: passes the default, the second config and a toy one', () => {
    expect(problemOf(FLOW_KINDS, DEFAULT_FLOW)).toBe('valid');
    expect(problemOf(FLOW_KINDS, DEMO_OWN_STATUSES)).toBe('valid');
    expect(problemOf(TOYS, BASE)).toBe('valid');
    expect(flowConfigSchema.safeParse(DEFAULT_FLOW).success).toBe(true);
  });

  it('confirm-first#1: passes the company that confirms first, and refuses it on a kind with no confirm button or with any value but true', () => {
    expect(problemOf(FLOW_KINDS, DEMO_WAREHOUSE)).toBe('valid');
    const on = (kind: string, value: unknown) => ({
      ...DEMO_WAREHOUSE,
      kinds: {
        ...DEMO_WAREHOUSE.kinds,
        [kind]: { ...DEMO_WAREHOUSE.kinds[kind], confirmFirst: value },
      },
    });
    expect(problemOf(FLOW_KINDS, on('request', true))).toBe('confirm-first request');
    expect(problemOf(FLOW_KINDS, on('order', false))).toBe('shape kinds.order.confirmFirst');
    expect(ownFlowOf('warehouse')).toBe(DEMO_WAREHOUSE);
    expect(ownFlowOf('prepared')).toBe(DEMO_PREPARED);
    expect(ownFlowOf('turns')).toBe(DEMO_TURNS);
    expect(ownFlowOf('')).toBe(DEMO_OWN_STATUSES);
  });

  it('outside#6: passes a carrier’s step of the confirmed stage or none, and refuses one of another stage, an unknown one, and either on a kind with no send; a company that names none answers as before', () => {
    const withCarrier = (kind: string, carrierSent: unknown) => ({
      ...DEMO_WAREHOUSE,
      kinds: {
        ...DEMO_WAREHOUSE.kinds,
        [kind]: { ...DEMO_WAREHOUSE.kinds[kind], carrierSent },
      },
    });
    expect(problemOf(FLOW_KINDS, withCarrier('order', 'prepared'))).toBe('valid');
    expect(problemOf(FLOW_KINDS, withCarrier('order', null))).toBe('valid');
    expect(problemOf(FLOW_KINDS, withCarrier('order', 'fulfilled'))).toBe(
      'carrier-status order/fulfilled',
    );
    expect(problemOf(FLOW_KINDS, withCarrier('order', 'nowhere'))).toBe(
      'carrier-status order/nowhere',
    );
    expect(problemOf(FLOW_KINDS, withCarrier('request', null))).toBe('carrier-status request/null');
    expect(problemOf(FLOW_KINDS, withCarrier('request', 'waiting'))).toBe(
      'carrier-status request/waiting',
    );
    expect(problemOf(FLOW_KINDS, withCarrier('order', 7))).toBe('shape kinds.order.carrierSent');
    // the flows of a company that sets nothing
    const cloth = demoKindOf('cloth')!.flow!.config;
    for (const flow of [DEFAULT_FLOW, BARE_FLOW, cloth]) {
      expect(flow.kinds['order']).not.toHaveProperty('carrierSent');
    }
    expect([DEFAULT_FLOW, BARE_FLOW, cloth].map(outsideSentAt)).toEqual([
      'shipped',
      undefined,
      'on-the-way',
    ]);
  });

  it('given-status#1: passes a given step of the confirmed stage, and refuses one of another stage, an unknown one, and one on a kind with no send', () => {
    const withGiven = (kind: string, given: unknown) => ({
      ...DEMO_WAREHOUSE,
      kinds: {
        ...DEMO_WAREHOUSE.kinds,
        [kind]: { ...DEMO_WAREHOUSE.kinds[kind], given },
      },
    });
    expect(problemOf(FLOW_KINDS, withGiven('order', 'on-the-way'))).toBe('valid');
    expect(problemOf(FLOW_KINDS, withGiven('order', 'fulfilled'))).toBe(
      'given-status order/fulfilled',
    );
    expect(problemOf(FLOW_KINDS, withGiven('order', 'nowhere'))).toBe('given-status order/nowhere');
    expect(problemOf(FLOW_KINDS, withGiven('request', 'picked-up'))).toBe(
      'given-status request/picked-up',
    );
    expect(problemOf(FLOW_KINDS, withGiven('order', 7))).toBe('shape kinds.order.given');
  });

  it('office-delivered#1: passes the office’s report of a delivery on a kind with a send, refuses it on one with none or not as `true`', () => {
    const withIt = (kind: string, on: unknown) => ({
      ...DEMO_WAREHOUSE,
      kinds: {
        ...DEMO_WAREHOUSE.kinds,
        [kind]: { ...DEMO_WAREHOUSE.kinds[kind], officeDelivered: on },
      },
    });
    expect(problemOf(FLOW_KINDS, withIt('order', true))).toBe('valid');
    expect(problemOf(FLOW_KINDS, withIt('request', true))).toBe('office-delivered request');
    expect(problemOf(FLOW_KINDS, withIt('order', false))).toBe('shape kinds.order.officeDelivered');
    expect(problemOf(FLOW_KINDS, DEMO_WAREHOUSE)).toBe('valid');
  });

  it('flow-ux#11: passes 20 statuses of a stage with every way between them and its own (420 ways), and refuses one way more', () => {
    const keys = Array.from({ length: 20 }, (_, at) => `s-${at}`);
    const all = ['todo', ...keys];
    const moves = all.flatMap((from) =>
      all.filter((to) => to !== from).map((to): [string, string] => [from, to]),
    );
    expect(moves).toHaveLength(420);
    const config = (ways: [string, string][]) =>
      with_({ kinds: { task: { statuses: keys.map((key) => status(key, 'todo')), moves: ways } } });
    expect(problemOf(TOYS, config(moves))).toBe('valid');
    expect(problemOf(TOYS, config([...moves, ['s-0', 's-1']]))).toBe('shape kinds.task.moves');
  });

  it('whose-turn#1: a status may name a department’s id as its turn, and nothing else', () => {
    const turned = (turn: unknown): FlowConfig =>
      with_({
        kinds: {
          task: {
            statuses: [
              { ...status('s-0', 'todo'), turn } as FlowConfig['kinds'][string]['statuses'][0],
            ],
            moves: [['todo', 's-0']],
          },
        },
      });
    expect(problemOf(TOYS, turned('01ARZ3NDEKTSV4RRFFQ69G5FAV'))).toBe('valid');
    expect(problemOf(TOYS, turned(undefined))).toBe('valid');
    expect(problemOf(TOYS, turned(7))).toBe('shape kinds.task.statuses.0.turn');
  });

  it('whose-turn#1: the demo company that names turns passes the check, each turn a department of the demo setup', () => {
    expect(problemOf(FLOW_KINDS, DEMO_TURNS)).toBe('valid');
    const ids = DEMO_STAFF_SETUP.departments.map(({ id }) => id);
    const turns = DEMO_TURNS.kinds.order.statuses.flatMap(({ turn }) => (turn ? [turn] : []));
    expect(turns).toHaveLength(3);
    for (const turn of turns) expect(ids).toContain(turn);
  });

  it('status-colors#3: a status may name one of the thirteen colours, and a name outside the list is refused as a shape', () => {
    expect(FLOW_COLOURS).toHaveLength(13);
    const coloured = (colour: unknown): FlowConfig =>
      with_({
        kinds: {
          task: {
            statuses: [
              { ...status('s-0', 'todo'), colour } as FlowConfig['kinds'][string]['statuses'][0],
            ],
            moves: [['todo', 's-0']],
          },
        },
      });
    for (const colour of [...FLOW_COLOURS, undefined]) {
      expect(problemOf(TOYS, coloured(colour))).toBe('valid');
    }
    expect(problemOf(TOYS, coloured('#ff0000'))).toBe('shape kinds.task.statuses.0.colour');
    expect(problemOf(TOYS, coloured('hue-10'))).toBe('shape kinds.task.statuses.0.colour');
  });

  it('status-colors#3: a status may name the act of its button in both languages, each bounded as the name is, and a half or an empty one is refused as a shape', () => {
    const acting = (act: unknown): FlowConfig =>
      with_({
        kinds: {
          task: {
            statuses: [
              { ...status('s-0', 'todo'), act } as FlowConfig['kinds'][string]['statuses'][0],
            ],
            moves: [['todo', 's-0']],
          },
        },
      });
    expect(problemOf(TOYS, acting(undefined))).toBe('valid');
    expect(problemOf(TOYS, acting({ vi: 'Bắt đầu giao', en: 'Start delivery' }))).toBe('valid');
    expect(problemOf(TOYS, acting({ vi: 'x'.repeat(40), en: 'y' }))).toBe('valid');
    for (const bad of [
      { vi: 'x'.repeat(41), en: 'y' },
      { vi: 'x', en: '' },
      { vi: '  ', en: 'y' },
      { vi: 'x' },
      { vi: 'x', en: 'y', extra: 1 },
    ]) {
      expect(problemOf(TOYS, acting(bad))).toMatch(/^shape kinds\.task\.statuses\.0\.act/);
    }
  });

  it('status-colors#3: a status may give its button one of the thirteen colours, and a hex or a name outside the list is refused as a shape', () => {
    const coloured = (actColour: unknown): FlowConfig =>
      with_({
        kinds: {
          task: {
            statuses: [
              {
                ...status('s-0', 'todo'),
                actColour,
              } as FlowConfig['kinds'][string]['statuses'][0],
            ],
            moves: [['todo', 's-0']],
          },
        },
      });
    for (const colour of [...FLOW_COLOURS, undefined]) {
      expect(problemOf(TOYS, coloured(colour))).toBe('valid');
    }
    expect(problemOf(TOYS, coloured('#ff0000'))).toBe('shape kinds.task.statuses.0.actColour');
    expect(problemOf(TOYS, coloured('hue-10'))).toBe('shape kinds.task.statuses.0.actColour');
    expect(problemOf(FLOW_KINDS, DEMO_OWN_STATUSES)).toBe('valid');
    expect(problemOf(FLOW_KINDS, DEMO_TURNS)).toBe('valid');
  });

  it('own-statuses#9: refuses a shape the schema refuses, naming where', () => {
    expect(problemOf(TOYS, { kinds: {}, rules: 'x' })).toBe('shape rules');
    expect(
      problemOf(TOYS, {
        kinds: { task: { statuses: [status('Bad', 'todo')], moves: [] } },
        rules: [],
      }),
    ).toBe('shape kinds.task.statuses.0.key');
  });

  it('own-statuses#9: finds no kind or stage in the words every object inherits', () => {
    const own = (word: string) => ({ kinds: { [word]: { statuses: [], moves: [] } } });
    expect(problemOf(TOYS, with_(own('constructor')))).toBe('unknown-kind constructor');
    expect(
      problemOf(
        TOYS,
        with_({
          kinds: {
            task: {
              statuses: [{ key: 'later', stage: 'constructor', word: { vi: 'a', en: 'a' } }],
              moves: [],
            },
          },
        }),
      ),
    ).toBe('unknown-stage task/later');
    expect(
      problemOf(
        TOYS,
        with_({ rules: [{ ...CLOSES, when: { kind: 'constructor', status: 'x' } }] }),
      ),
    ).toBe('unknown-kind closes');
  });

  it('own-statuses#9: refuses an unknown kind, stage or status', () => {
    expect(problemOf(TOYS, with_({ kinds: { nope: { statuses: [], moves: [] } } }))).toBe(
      'unknown-kind nope',
    );
    expect(
      problemOf(TOYS, with_({ rules: [{ ...CLOSES, when: { kind: 'nope', status: 'done' } }] })),
    ).toBe('unknown-kind closes');
    expect(
      problemOf(TOYS, with_({ kinds: { task: { statuses: [status('x', 'nope')], moves: [] } } })),
    ).toBe('unknown-stage task/x');
    expect(
      problemOf(TOYS, with_({ kinds: { task: { statuses: [], moves: [['todo', 'x']] } } })),
    ).toBe('unknown-status task/todo>x');
    expect(
      problemOf(TOYS, with_({ kinds: { task: { statuses: [], moves: [['x', 'todo']] } } })),
    ).toBe('unknown-status task/x>todo');
    expect(
      problemOf(TOYS, with_({ rules: [{ ...CLOSES, then: { link: 'ticket', status: 'x' } }] })),
    ).toBe('unknown-status closes');
    expect(
      problemOf(TOYS, with_({ rules: [{ ...CLOSES, when: { kind: 'task', status: 'x' } }] })),
    ).toBe('unknown-status closes');
  });

  it('own-statuses#9: refuses a status twice, one of the wrong stage, or one inside a finished stage', () => {
    const two = [status('doing', 'todo'), status('doing', 'todo')];
    expect(problemOf(TOYS, with_({ kinds: { task: { statuses: two, moves: [] } } }))).toBe(
      'duplicate-status task/doing',
    );
    expect(
      problemOf(
        TOYS,
        with_({ kinds: { task: { statuses: [status('done', 'todo')], moves: [] } } }),
      ),
    ).toBe('wrong-stage task/done');
    expect(
      problemOf(
        TOYS,
        with_({ kinds: { task: { statuses: [status('paid', 'done')], moves: [] } } }),
      ),
    ).toBe('finished-status task/paid');
    // a finished stage's own status may be named
    expect(
      problemOf(
        TOYS,
        with_({ kinds: { task: { statuses: [status('done', 'done')], moves: [] } } }),
      ),
    ).toBe('valid');
  });

  it('own-statuses#9: refuses a move across stages or to itself, and a status no move reaches', () => {
    const doing = [status('doing', 'todo')];
    expect(
      problemOf(TOYS, with_({ kinds: { task: { statuses: doing, moves: [['doing', 'done']] } } })),
    ).toBe('bad-move task/doing>done');
    expect(
      problemOf(TOYS, with_({ kinds: { task: { statuses: doing, moves: [['doing', 'doing']] } } })),
    ).toBe('bad-move task/doing>doing');
    expect(
      problemOf(TOYS, with_({ kinds: { task: { statuses: doing, moves: [['doing', 'todo']] } } })),
    ).toBe('unreachable task/doing');
    expect(
      problemOf(TOYS, with_({ kinds: { task: { statuses: doing, moves: [['todo', 'doing']] } } })),
    ).toBe('valid');
  });

  it('own-statuses#9: refuses a rule twice over one status and link, or a key twice', () => {
    expect(problemOf(TOYS, with_({ rules: [CLOSES, { ...CLOSES, key: 'again' }] }))).toBe(
      'duplicate-rule again',
    );
    const other = { ...CLOSES, when: { kind: 'task', status: 'doing' } };
    const doing = {
      task: {
        statuses: [status('doing', 'todo')],
        moves: [['todo', 'doing']] as [string, string][],
      },
    };
    expect(problemOf(TOYS, with_({ kinds: doing, rules: [CLOSES, other] }))).toBe(
      'duplicate-rule closes',
    );
  });

  it("own-statuses#9: refuses a rule on a link its kind lacks (the memo's test 6)", () => {
    expect(
      problemOf(TOYS, with_({ rules: [{ ...CLOSES, then: { link: 'task', status: 'shut' } }] })),
    ).toBe('no-link closes');
  });

  it('own-statuses#9: refuses a rule that can never find its record, or has no move or button to make', () => {
    const fromShut = {
      key: 'back',
      when: { kind: 'ticket', status: 'shut' },
      then: { link: 'task', status: 'done' },
    };
    expect(problemOf(TOYS, with_({ rules: [CLOSES, fromShut] }))).toBe('never-found back');
    const doing = {
      task: {
        statuses: [status('doing', 'todo')],
        moves: [['todo', 'doing']] as [string, string][],
      },
    };
    const busy = {
      ticket: {
        statuses: [status('busy', 'open')],
        moves: [['open', 'busy']] as [string, string][],
      },
    };
    // a rule into the stage the linked record stands in: every other status needs a move to the target
    const toBusy = {
      key: 'busy',
      when: { kind: 'task', status: 'doing' },
      then: { link: 'ticket', status: 'busy' },
    };
    expect(problemOf(TOYS, with_({ kinds: { ...doing, ...busy }, rules: [CLOSES, toBusy] }))).toBe(
      'valid',
    );
    expect(
      problemOf(
        TOYS,
        with_({
          kinds: { ...doing, ticket: { ...busy.ticket, moves: [['open', 'busy']] } },
          rules: [CLOSES, { ...toBusy, then: { link: 'ticket', status: 'open' } }],
        }),
      ),
    ).toBe('no-way busy');
    // a rule into another stage whose button refuses the cause's stage
    const early = {
      key: 'early',
      when: { kind: 'task', status: 'doing' },
      then: { link: 'ticket', status: 'shut' },
    };
    expect(problemOf(TOYS, with_({ kinds: doing, rules: [CLOSES, early] }))).toBe(
      'no-button early',
    );
  });

  it('own-statuses#9: reads a kind the config says nothing of as having no moves', () => {
    const stay = { ...CLOSES, then: { link: 'ticket', status: 'open' } };
    expect(problemOf(TOYS, with_({ rules: [stay] }))).toBe('unentered ticket/shut');
  });

  it('own-statuses#9: refuses a stage nothing enters, so the default needs its delivered rule', () => {
    expect(problemOf(TOYS, with_({ rules: [] }))).toBe('unentered ticket/shut');
    expect(problemOf(FLOW_KINDS, { ...DEFAULT_FLOW, rules: [] })).toBe('unentered order/fulfilled');
  });

  it('own-statuses#9: refuses a loop in the rules', () => {
    const kinds = {
      task: {
        statuses: [status('doing', 'todo')],
        moves: [
          ['todo', 'doing'],
          ['doing', 'todo'],
        ] as [string, string][],
      },
      ticket: {
        statuses: [status('busy', 'open')],
        moves: [
          ['open', 'busy'],
          ['busy', 'open'],
        ] as [string, string][],
      },
    };
    const there = {
      key: 'there',
      when: { kind: 'task', status: 'doing' },
      then: { link: 'ticket', status: 'busy' },
    };
    const back = {
      key: 'back',
      when: { kind: 'ticket', status: 'busy' },
      then: { link: 'task', status: 'doing' },
    };
    expect(problemOf(TOYS, with_({ kinds, rules: [CLOSES, there] }))).toBe('valid');
    expect(problemOf(TOYS, with_({ kinds, rules: [CLOSES, there, back] }))).toBe('loop task/doing');
  });
});

describe('the stages of a kind', () => {
  it('lists a known kind’s statuses and none for a kind this version does not know, even one the config names', () => {
    expect(statusStages(FLOW_KINDS, DEFAULT_FLOW, 'order').get('confirmed')).toBe('confirmed');
    const named = {
      kinds: { ghost: { statuses: [{ key: 'x', stage: 'new' }], moves: [] } },
      rules: [],
    } as unknown as FlowConfig;
    expect(statusStages(FLOW_KINDS, named, 'ghost').size).toBe(0);
    expect(statusStages(FLOW_KINDS, named, 'toString').size).toBe(0);
  });
});

describe('a department’s hue', () => {
  it('is `hue-` and its colour slot, and every slot from 1 to 9 is one of the flow colours', () => {
    expect(hueOfSlot(1)).toBe('hue-1');
    expect(hueOfSlot(9)).toBe('hue-9');
    for (let slot = 1; slot <= 9; slot += 1) expect(FLOW_COLOURS).toContain(hueOfSlot(slot));
  });
});
