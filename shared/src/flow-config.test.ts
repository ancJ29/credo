import { describe, expect, it } from 'vitest';
import { DEMO_OWN_STATUSES } from './demo';
import { checkFlow, type FlowConfig, type FlowKinds, flowConfigSchema } from './flow-config';
import { FLOW_KINDS } from './kinds';
import { DEFAULT_FLOW } from './orders-flow';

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
  it('own-statuses#9: passes the default, the second config and a toy one', () => {
    expect(problemOf(FLOW_KINDS, DEFAULT_FLOW)).toBe('valid');
    expect(problemOf(FLOW_KINDS, DEMO_OWN_STATUSES)).toBe('valid');
    expect(problemOf(TOYS, BASE)).toBe('valid');
    expect(flowConfigSchema.safeParse(DEFAULT_FLOW).success).toBe(true);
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
    expect(problemOf(FLOW_KINDS, { ...DEFAULT_FLOW, rules: [DEFAULT_FLOW.rules[1]] })).toBe(
      'unentered order/fulfilled',
    );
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
