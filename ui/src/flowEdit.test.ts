import {
  checkFlow,
  BARE_FLOW,
  DEFAULT_FLOW,
  FLOW_KINDS,
  FLOW_LIMITS,
  type FlowConfig,
  type FlowKinds,
} from '@credo/shared';
import { DEMO_OWN_STATUSES, DEMO_PREPARED, DEMO_WAREHOUSE } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import {
  actColourIn,
  actIn,
  addStatus,
  canAdd,
  canMove,
  changed,
  colourIn,
  confirmsFirst,
  givenIn,
  officeDeliversIn,
  setOfficeDelivered,
  givenOptions,
  declaredRule,
  draftOf,
  goodsAllowed,
  goodsOf,
  holds,
  keepGoods,
  keepsGoods,
  missing,
  moveStatus,
  offered,
  over,
  removeStatus,
  renameStatus,
  sent,
  setConfirmFirst,
  setGiven,
  setGoods,
  setMove,
  setRule,
  setAct,
  setActColour,
  setColour,
  setTurn,
  settled,
  startsRule,
  toDefault,
  toll,
  turnIn,
  wayBack,
} from './flowEdit';
import { flowRows } from './flowView';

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
const CLOSES = {
  key: 'closes',
  when: { kind: 'task', status: 'done' },
  then: { link: 'ticket', status: 'shut' },
};
const TOY_CONFIG: FlowConfig = { kinds: {}, rules: [CLOSES] };

const word = (vi: string, en = vi) => ({ vi, en });
const movesOf = (config: FlowConfig, kind: string) =>
  (config.kinds[kind]?.moves ?? []).map(([from, to]) => `${from}>${to}`);
const name = (vi: string, en = '') => ({ vi, en });
const valid = (kinds: FlowKinds, config: FlowConfig) => 'flow' in checkFlow(kinds, config);
const withMoves = (config: FlowConfig, extra: [string, string][]): FlowConfig => ({
  ...config,
  kinds: {
    ...config.kinds,
    order: { ...config.kinds.order, moves: [...config.kinds.order.moves, ...extra] },
  },
});

/** The example's company: the second config, "Đang giao" moving the order. */
const EXAMPLE = DEMO_OWN_STATUSES;
/** The example with "Đã soạn hàng" added to the orders' stage where work goes on. */
const withNew = (config = EXAMPLE, vi = 'Đã soạn hàng') => {
  const added = addStatus(FLOW_KINDS, draftOf(config), 'order', 'confirmed');
  return renameStatus(FLOW_KINDS, added, 'order', 'new-1', name(vi));
};

describe('the draft of a flow config', () => {
  it('flow-editor#1: sends back whole a config opened and not touched, the default, the company’s own and a toy one', () => {
    for (const [kinds, config] of [
      [FLOW_KINDS, DEFAULT_FLOW],
      [FLOW_KINDS, EXAMPLE],
      [TOYS, TOY_CONFIG],
    ] as const) {
      const draft = draftOf(config);
      expect(sent(kinds, draft)).toEqual(config);
      expect(settled(kinds, draft)).toBe(draft.config);
      expect(changed(kinds, config, draft)).toEqual([]);
      expect(missing(kinds, draft)).toEqual([]);
      expect(over(kinds, draft)).toEqual([]);
    }
  });

  it('flow-editor#2: gives a status added to the example three ways and a key from its name at the save', () => {
    const draft = withNew();
    const config = settled(FLOW_KINDS, draft);
    expect(movesOf(config, 'order')).toEqual(
      expect.arrayContaining(['confirmed>new-1', 'new-1>confirmed', 'new-1>on-the-way']),
    );
    expect(changed(FLOW_KINDS, EXAMPLE, draft)).toEqual(['order']);
    const out = sent(FLOW_KINDS, draft);
    expect(out.kinds.order.statuses.at(-1)).toEqual({
      key: 'da-soan-hang',
      stage: 'confirmed',
      word: word('Đã soạn hàng'),
    });
    expect(movesOf(out, 'order')).toEqual(
      expect.arrayContaining([
        'confirmed>da-soan-hang',
        'da-soan-hang>confirmed',
        'da-soan-hang>on-the-way',
      ]),
    );
    expect(valid(FLOW_KINDS, out)).toBe(true);
  });

  it('flow-editor#2: never gives a key held, a stage’s name or one removed in this edit, and still gives one to a name with no letter', () => {
    const keyOf = (config: FlowConfig, vi: string) =>
      sent(FLOW_KINDS, withNew(config, vi)).kinds.order.statuses.at(-1)!.key;
    expect(keyOf(EXAMPLE, 'On the way')).toBe('on-the-way-2');
    expect(keyOf(EXAMPLE, 'Confirmed')).toBe('confirmed-2');
    expect(keyOf(EXAMPLE, '2 giờ')).toBe('status-2-gio');
    expect(keyOf(EXAMPLE, '???')).toBe('status');
    expect(keyOf(EXAMPLE, 'a'.repeat(60))).toMatch(/^a{1,28}$/);
    const removed = removeStatus(FLOW_KINDS, draftOf(EXAMPLE), 'order', 'on-the-way');
    const again = renameStatus(
      FLOW_KINDS,
      addStatus(FLOW_KINDS, removed, 'order', 'confirmed'),
      'order',
      'new-1',
      name('On the way'),
    );
    expect(sent(FLOW_KINDS, again).kinds.order.statuses.map(({ key }) => key)).toContain(
      'on-the-way-2',
    );
    const reset = toDefault(draftOf(EXAMPLE));
    const named = renameStatus(
      FLOW_KINDS,
      addStatus(FLOW_KINDS, reset, 'order', 'confirmed'),
      'order',
      'new-1',
      name('On the way'),
    );
    // the default's own seven stay, and the key held before the reset is still kept out of the new one
    expect(sent(FLOW_KINDS, named).kinds.order.statuses.map(({ key }) => key)).toEqual([
      ...DEFAULT_FLOW.kinds.order.statuses.map(({ key }) => key),
      'on-the-way-2',
    ]);
  });

  it('flow-editor#2: keeps two new statuses apart and a stand-in key off every held one', () => {
    const first = addStatus(FLOW_KINDS, draftOf(BARE_FLOW), 'order', 'confirmed');
    const second = addStatus(FLOW_KINDS, first, 'order', 'confirmed');
    expect(second.fresh).toEqual(['order/new-1', 'order/new-2']);
    const same = renameStatus(
      FLOW_KINDS,
      renameStatus(FLOW_KINDS, second, 'order', 'new-1', name('Soạn')),
      'order',
      'new-2',
      name('Soạn'),
    );
    expect(sent(FLOW_KINDS, same).kinds.order.statuses.map(({ key }) => key)).toEqual([
      'soan',
      'soan-2',
    ]);
    expect(addStatus(FLOW_KINDS, draftOf(BARE_FLOW), 'order', 'fulfilled')).toEqual(
      draftOf(BARE_FLOW),
    );
    expect(addStatus(FLOW_KINDS, draftOf(BARE_FLOW), 'nothing', 'confirmed').fresh).toEqual([]);
  });

  it('flow-editor#3: takes a removed status’s ways and rules with it, counts the rules, and gives a way to one it cut off', () => {
    expect(toll(draftOf(EXAMPLE), 'order', 'on-the-way')).toBe(1);
    const gone = removeStatus(FLOW_KINDS, draftOf(EXAMPLE), 'order', 'on-the-way');
    expect(gone.gone).toEqual(['order/on-the-way']);
    expect(movesOf(gone.config, 'order')).toEqual([]);
    expect(gone.config.rules.map(({ key }) => key)).not.toContain('on-its-way');
    expect(valid(FLOW_KINDS, sent(FLOW_KINDS, gone))).toBe(true);
    // a chain: own > a > b: removing a leaves b with no way, which the page gives from the stage's own
    let chain = draftOf(BARE_FLOW);
    chain = addStatus(FLOW_KINDS, chain, 'order', 'confirmed');
    chain = addStatus(FLOW_KINDS, chain, 'order', 'confirmed');
    chain = setMove(FLOW_KINDS, chain, 'order', 'confirmed', 'new-2', false);
    chain = setMove(FLOW_KINDS, chain, 'order', 'new-1', 'new-2', true);
    expect(movesOf(chain.config, 'order')).not.toContain('confirmed>new-2');
    const cut = removeStatus(FLOW_KINDS, chain, 'order', 'new-1');
    expect(cut.fresh).toEqual(['order/new-2']);
    expect(cut.gone).toEqual([]);
    expect(movesOf(settled(FLOW_KINDS, cut), 'order')).toContain('confirmed>new-2');
  });

  it('flow-editor#3: counts the rules a status is the cause of too, and none for a kind the config does not hold', () => {
    expect(toll(draftOf(EXAMPLE), 'request', 'picked-up')).toBe(1);
    expect(toll(draftOf(EXAMPLE), 'nothing', 'x')).toBe(0);
    expect(renameStatus(FLOW_KINDS, draftOf(EXAMPLE), 'nothing', 'x', name('y')).config).toBe(
      EXAMPLE,
    );
  });

  it('flow-editor#6: keeps a choice already stored that the check would refuse, so that the page does not lose what support wrote', () => {
    const odd = setRule(FLOW_KINDS, draftOf(BARE_FLOW), 'request', 'waiting', 'fulfilled');
    expect(offered(FLOW_KINDS, odd, 'request', 'waiting')?.choices).toEqual([
      { to: null, circle: false },
      { to: 'confirmed', circle: false },
      { to: 'fulfilled', circle: false },
    ]);
  });

  it('flow-editor#3: sends the rule of a finished status to the stage’s own where its target is removed, and drops the rule of one still going', () => {
    const aimed = setRule(FLOW_KINDS, draftOf(EXAMPLE), 'request', 'cancelled', 'on-the-way');
    const sentOn = removeStatus(FLOW_KINDS, aimed, 'order', 'on-the-way');
    expect(sentOn.config.rules.find(({ key }) => key === 'cancelled-frees')?.then.status).toBe(
      'confirmed',
    );
    expect(sentOn.config.rules.map(({ key }) => key)).not.toContain('on-its-way');
    expect(removeStatus(FLOW_KINDS, draftOf(EXAMPLE), 'order', 'confirmed')).toEqual(
      draftOf(EXAMPLE),
    );
    expect(removeStatus(FLOW_KINDS, draftOf(EXAMPLE), 'order', 'nothing')).toEqual(
      draftOf(EXAMPLE),
    );
  });

  it('flow-editor#4: adds the ways a chosen rule needs, takes them with it, and leaves the stored ones', () => {
    let draft = addStatus(FLOW_KINDS, draftOf(BARE_FLOW), 'order', 'confirmed');
    draft = setMove(FLOW_KINDS, draft, 'order', 'new-1', 'confirmed', false);
    // the default's rule (a delivery cancelled leaves its order confirmed) needs the way back
    expect(movesOf(draft.config, 'order')).toEqual(['confirmed>new-1']);
    expect(movesOf(settled(FLOW_KINDS, draft), 'order')).toEqual([
      'confirmed>new-1',
      'new-1>confirmed',
    ]);
    const without = setRule(FLOW_KINDS, draft, 'request', 'cancelled', null);
    expect(movesOf(settled(FLOW_KINDS, without), 'order')).toEqual(['confirmed>new-1']);
    // a rule chosen: a waiting delivery leaves its order at the new status
    const chosen = setRule(FLOW_KINDS, without, 'request', 'waiting', 'new-1');
    expect(chosen.config.rules.at(-1)).toEqual({
      key: 'rule-1',
      when: { kind: 'request', status: 'waiting' },
      then: { link: 'order', status: 'new-1' },
    });
    expect(movesOf(settled(FLOW_KINDS, chosen), 'order')).toEqual(['confirmed>new-1']);
    // a stored way stays when its rule goes
    const stored = draftOf(EXAMPLE);
    const off = setRule(FLOW_KINDS, stored, 'request', 'picked-up', null);
    expect(movesOf(settled(FLOW_KINDS, off), 'order')).toEqual([
      'confirmed>on-the-way',
      'on-the-way>confirmed',
    ]);
    // a rule chosen again at a status keeps its key and its place
    const moved = setRule(FLOW_KINDS, stored, 'request', 'picked-up', 'confirmed');
    expect(moved.config.rules.map(({ key }) => key)).toEqual(EXAMPLE.rules.map(({ key }) => key));
    expect(setRule(FLOW_KINDS, stored, 'request', 'picked-up', 'nothing')).toBe(stored);
    expect(setRule(FLOW_KINDS, stored, 'nothing', 'picked-up', null)).toBe(stored);
  });

  it('flow-editor#5: holds a tick for a rule, for the only path, and for neither', () => {
    const draft = withNew();
    expect(holds(FLOW_KINDS, draft, 'order', 'new-1', 'on-the-way')).toBe('rule');
    expect(holds(FLOW_KINDS, draft, 'order', 'new-1', 'confirmed')).toBe('rule');
    // the new status is reached from every other status of its stage, so no one way is the only one; unticked down to one, it is
    expect(holds(FLOW_KINDS, draft, 'order', 'confirmed', 'new-1')).toBeNull();
    const narrow = setMove(FLOW_KINDS, draft, 'order', 'on-the-way', 'new-1', false);
    expect(holds(FLOW_KINDS, narrow, 'order', 'confirmed', 'new-1')).toBe('only');
    expect(holds(FLOW_KINDS, draft, 'order', 'confirmed', 'on-the-way')).toBe('rule');
    const fresh = setRule(
      FLOW_KINDS,
      setRule(FLOW_KINDS, draft, 'request', 'picked-up', null),
      'request',
      'waiting',
      null,
    );
    const free = setRule(FLOW_KINDS, fresh, 'request', 'cancelled', null);
    expect(holds(FLOW_KINDS, free, 'order', 'new-1', 'on-the-way')).toBeNull();
    // another way to the new status frees the first
    const two = setMove(
      FLOW_KINDS,
      setMove(FLOW_KINDS, free, 'order', 'on-the-way', 'new-1', true),
      'order',
      'confirmed',
      'new-1',
      true,
    );
    expect(holds(FLOW_KINDS, two, 'order', 'confirmed', 'new-1')).toBeNull();
    // a pair of two stages, or one status twice, is no way
    expect(setMove(FLOW_KINDS, free, 'order', 'draft', 'confirmed', true)).toBe(free);
    expect(setMove(FLOW_KINDS, free, 'order', 'confirmed', 'confirmed', true)).toBe(free);
    expect(setMove(FLOW_KINDS, free, 'order', 'confirmed', 'new-1', true)).toBe(free);
  });

  it('flow-editor#6: offers each status only what the check allows: none in a draft or a finished order, one answer where a delivery is delivered, no “stays” at a cancelled one, a circle greyed', () => {
    const draft = draftOf(BARE_FLOW);
    expect(offered(FLOW_KINDS, draft, 'order', 'draft')).toBeNull();
    expect(offered(FLOW_KINDS, draft, 'order', 'fulfilled')).toBeNull();
    expect(offered(FLOW_KINDS, draft, 'order', 'nothing')).toBeNull();
    expect(offered(FLOW_KINDS, draft, 'nothing', 'draft')).toBeNull();
    expect(offered(FLOW_KINDS, draft, 'request', 'delivered')).toEqual({
      now: 'fulfilled',
      choices: [{ to: 'fulfilled', circle: false }],
    });
    expect(offered(FLOW_KINDS, draft, 'request', 'cancelled')).toEqual({
      now: 'confirmed',
      choices: [{ to: 'confirmed', circle: false }],
    });
    expect(offered(FLOW_KINDS, draft, 'request', 'waiting')).toEqual({
      now: null,
      choices: [
        { to: null, circle: false },
        { to: 'confirmed', circle: false },
      ],
    });
    // an order that sends its delivery back to waiting, and the delivery its order to confirmed: a circle
    const back = setRule(FLOW_KINDS, draft, 'order', 'confirmed', 'waiting');
    expect(valid(FLOW_KINDS, sent(FLOW_KINDS, back))).toBe(true);
    expect(offered(FLOW_KINDS, back, 'request', 'waiting')?.choices).toEqual([
      { to: null, circle: false },
      { to: 'confirmed', circle: true },
    ]);
  });

  it('flow-editor#6: offers the same way on two toy kinds', () => {
    const draft = draftOf(TOY_CONFIG);
    expect(offered(TOYS, draft, 'task', 'todo')).toEqual({
      now: null,
      choices: [
        { to: null, circle: false },
        { to: 'open', circle: false },
      ],
    });
    expect(offered(TOYS, draft, 'task', 'done')).toEqual({
      now: 'shut',
      choices: [{ to: 'shut', circle: false }],
    });
    expect(offered(TOYS, draft, 'ticket', 'shut')).toBeNull();
    const cycle = setRule(TOYS, draft, 'ticket', 'open', 'todo');
    expect(offered(TOYS, cycle, 'task', 'todo')?.choices).toContainEqual({
      to: 'open',
      circle: true,
    });
  });

  it('flow-editor#7: lets one language fill the other, says a name missing or used twice, and gives credo’s word back to a stage’s own status with both boxes emptied', () => {
    const one = withNew(EXAMPLE, 'Đã soạn hàng');
    expect(sent(FLOW_KINDS, one).kinds.order.statuses.at(-1)!.word).toEqual(word('Đã soạn hàng'));
    const english = renameStatus(FLOW_KINDS, one, 'order', 'new-1', name('', ' Packed '));
    expect(sent(FLOW_KINDS, english).kinds.order.statuses.at(-1)!.word).toEqual(word('Packed'));
    expect(missing(FLOW_KINDS, english)).toEqual([]);
    const blank = renameStatus(FLOW_KINDS, one, 'order', 'new-1', name('', ''));
    expect(missing(FLOW_KINDS, blank)).toEqual([{ kind: 'order', key: 'new-1', why: 'name' }]);
    const twice = renameStatus(FLOW_KINDS, one, 'order', 'new-1', name('đang giao', 'x'));
    expect(missing(FLOW_KINDS, twice)).toEqual([{ kind: 'order', key: 'new-1', why: 'twice' }]);
    const sameEnglish = renameStatus(FLOW_KINDS, one, 'order', 'new-1', name('Khác', 'on its way'));
    expect(missing(FLOW_KINDS, sameEnglish)).toEqual([
      { kind: 'order', key: 'new-1', why: 'twice' },
    ]);
    expect(
      missing(FLOW_KINDS, {
        ...blank,
        config: { ...blank.config, kinds: { nothing: blank.config.kinds.order } },
      }),
    ).toEqual([]);
    // a stage's own status: a word of the company's listed, emptied it is credo's again
    const own = renameStatus(
      FLOW_KINDS,
      draftOf(BARE_FLOW),
      'order',
      'confirmed',
      name('Chờ giao'),
    );
    expect(own.config.kinds.order.statuses).toEqual([
      { key: 'confirmed', stage: 'confirmed', word: name('Chờ giao') },
    ]);
    const back = renameStatus(FLOW_KINDS, own, 'order', 'confirmed', name('', ''));
    expect(back.config.kinds.order.statuses).toEqual([]);
    expect(renameStatus(FLOW_KINDS, back, 'order', 'confirmed', name('', ''))).toBe(back);
    expect(renameStatus(FLOW_KINDS, back, 'order', 'nothing', name('x'))).toBe(back);
    const half = renameStatus(FLOW_KINDS, own, 'order', 'confirmed', name('', 'x'));
    expect(half.config.kinds.order.statuses).toHaveLength(1);
  });

  it('flow-editor#7: opens a name that only repeats the first language with the second box empty, so that a rename renames both, and sends an untouched config back the same', () => {
    const repeated = sent(FLOW_KINDS, withNew(EXAMPLE, 'Đã soạn hàng'));
    const draft = draftOf(repeated);
    expect(
      draft.config.kinds.order.statuses.find((one) => one.key === 'da-soan-hang')!.word.en,
    ).toBe('');
    expect(changed(FLOW_KINDS, repeated, draft)).toEqual([]);
    expect(sent(FLOW_KINDS, draft)).toEqual(repeated);
    expect(sent(FLOW_KINDS, draftOf(EXAMPLE))).toEqual(EXAMPLE);
    // named in Vietnamese, sent, opened, renamed, sent: both languages are the new name
    const first = sent(FLOW_KINDS, withNew(EXAMPLE, 'Đã soạn hàng'));
    const opened = draftOf(first);
    const key = 'da-soan-hang';
    expect(opened.config.kinds.order.statuses.find((one) => one.key === key)!.word.en).toBe('');
    const renamed = renameStatus(FLOW_KINDS, opened, 'order', key, name('Đã đóng gói'));
    expect(changed(FLOW_KINDS, first, renamed)).toEqual(['order']);
    const second = sent(FLOW_KINDS, renamed);
    expect(second.kinds.order.statuses.find((one) => one.key === key)!.word).toEqual(
      word('Đã đóng gói'),
    );
    // a new status named as the old one was is no longer refused: no status shows that name
    const again = addStatus(FLOW_KINDS, renamed, 'order', 'confirmed');
    expect(
      missing(FLOW_KINDS, renameStatus(FLOW_KINDS, again, 'order', 'new-1', name('Đã soạn hàng'))),
    ).toEqual([]);
    // two languages that differ stay as they were
    const apart = draftOf({
      ...EXAMPLE,
      kinds: {
        ...EXAMPLE.kinds,
        order: {
          ...EXAMPLE.kinds.order,
          statuses: [{ key: 'on-the-way', stage: 'on-the-way', word: word('Đang giao', 'Out') }],
        },
      },
    });
    expect(apart.config.kinds.order.statuses[0].word).toEqual(word('Đang giao', 'Out'));
    expect(changed(FLOW_KINDS, apart.config, apart)).toEqual([]);
  });

  it('flow-editor#6: gives one answer for a stage only where the kinds’ declaration gives one, and skips a kind it does not know when removing', () => {
    expect(declaredRule(FLOW_KINDS, 'request', 'delivered')).toBe('fulfilled');
    expect(declaredRule(FLOW_KINDS, 'request', 'waiting')).toBeNull();
    expect(declaredRule(FLOW_KINDS, 'order', 'confirmed')).toBeNull();
    expect(declaredRule(FLOW_KINDS, 'order', 'draft')).toBeNull();
    const base = withNew(EXAMPLE, 'Extra');
    const odd = {
      ...base,
      config: {
        ...base.config,
        rules: [
          ...base.config.rules,
          {
            key: 'odd',
            when: { kind: 'unknown', status: 'x' },
            then: { link: 'order', status: 'new-1' },
          },
        ],
      },
    };
    const gone = removeStatus(FLOW_KINDS, odd, 'order', 'new-1');
    expect(gone.config.rules.map(({ key }) => key)).toContain('odd');
  });

  it('flow-ux#11: stops adding at the most a kind may hold, with every way between its 20 statuses and the check passing, and says a draft that is over', () => {
    let draft = draftOf(BARE_FLOW);
    for (let at = 0; at < FLOW_LIMITS.statuses; at += 1) {
      draft = addStatus(FLOW_KINDS, draft, 'order', 'confirmed');
    }
    expect(canAdd(FLOW_KINDS, draft, 'order', 'confirmed')).toBe(false);
    expect(addStatus(FLOW_KINDS, draft, 'order', 'confirmed')).toBe(draft);
    // 20 statuses and the stage's own, each with a way to every other: 21 x 20 = 420, the limit itself
    expect(settled(FLOW_KINDS, draft).kinds.order.moves).toHaveLength(420);
    expect(over(FLOW_KINDS, draft)).toEqual([]);
    const named = Object.keys(draft.config.kinds.order.statuses).reduce(
      (one, at) =>
        renameStatus(FLOW_KINDS, one, 'order', `new-${Number(at) + 1}`, name(`Bước ${at}`)),
      draft,
    );
    expect(valid(FLOW_KINDS, sent(FLOW_KINDS, named))).toBe(true);
    const rules = {
      ...BARE_FLOW,
      rules: Array.from({ length: FLOW_LIMITS.rules + 1 }, (_, at) => ({
        ...BARE_FLOW.rules[0],
        key: `r-${at}`,
      })),
    };
    expect(over(FLOW_KINDS, draftOf(rules))).toEqual([
      { what: 'rules', kind: '', max: FLOW_LIMITS.rules, count: 21 },
    ]);
    // a stored config over the limit is still said
    const more = {
      ...draft,
      config: withMoves(draft.config, [['new-1', 'new-1'] as [string, string]]),
    };
    expect(over(FLOW_KINDS, more)).toEqual([
      { what: 'moves', kind: 'order', max: FLOW_LIMITS.moves, count: 421 },
    ]);
  });

  it('flow-editor#4: goes back to the default whole, keeping every key held out of the keys made later, and counts the kinds changed', () => {
    const back = toDefault(draftOf(EXAMPLE));
    expect(back.config).toBe(DEFAULT_FLOW);
    expect(back.gone).toEqual(
      expect.arrayContaining(['order/on-the-way', 'order/confirmed', 'request/picked-up']),
    );
    expect(changed(FLOW_KINDS, EXAMPLE, back)).toEqual(['order', 'request']);
    // a tick taken off and put back is no change
    const off = setMove(FLOW_KINDS, draftOf(EXAMPLE), 'order', 'confirmed', 'on-the-way', false);
    expect(changed(FLOW_KINDS, EXAMPLE, off)).toEqual([]);
    expect(
      changed(
        FLOW_KINDS,
        EXAMPLE,
        setMove(FLOW_KINDS, off, 'order', 'confirmed', 'on-the-way', true),
      ),
    ).toEqual([]);
    const fresh = withNew();
    expect(toDefault(fresh).gone).not.toContain('order/new-1');
    expect(
      changed(
        FLOW_KINDS,
        EXAMPLE,
        setRule(FLOW_KINDS, draftOf(EXAMPLE), 'request', 'picked-up', 'confirmed'),
      ),
    ).toEqual(['request']);
  });

  it('flow-editor#2: settles a config of a kind it does not know, or a rule that names one, as it is', () => {
    const odd = {
      kinds: { ...BARE_FLOW.kinds, other: { statuses: [], moves: [] } },
      rules: [
        ...BARE_FLOW.rules,
        {
          key: 'x',
          when: { kind: 'nothing', status: 'a' },
          then: { link: 'order', status: 'confirmed' },
        },
        {
          key: 'y',
          when: { kind: 'order', status: 'a' },
          then: { link: 'request', status: 'waiting' },
        },
      ],
    };
    expect(settled(FLOW_KINDS, draftOf(odd))).toBe(odd);
    expect(sent(FLOW_KINDS, draftOf(odd))).toEqual(odd);
    expect(missing(FLOW_KINDS, draftOf(odd))).toEqual([]);
  });
});

describe('the goods of a draft', () => {
  const kept = (config: FlowConfig) => config.kinds.order.goods;

  it('flow-editor#14: gives a status added to a company that keeps goods its stage’s own word, drawn at once and sent under its final key, and the status takes no check refusal', () => {
    const draft = withNew();
    expect(kept(draft.config)).toEqual({ ...kept(EXAMPLE), 'new-1': 'held' });
    expect(goodsOf(FLOW_KINDS, draft, 'order', 'new-1')).toBe('held');
    expect(kept(settled(FLOW_KINDS, draft))?.['new-1']).toBe('held');
    expect(valid(FLOW_KINDS, sent(FLOW_KINDS, draft))).toBe(true);
    expect(kept(sent(FLOW_KINDS, draft))?.['da-soan-hang']).toBe('held');
    expect(kept(sent(FLOW_KINDS, draft))).not.toHaveProperty('new-1');
    // the stage's own word, where the company changed it
    const taken = setGoods(FLOW_KINDS, draftOf(EXAMPLE), 'order', 'confirmed', 'free');
    const added = renameStatus(
      FLOW_KINDS,
      addStatus(FLOW_KINDS, taken, 'order', 'confirmed'),
      'order',
      'new-1',
      name('Đã soạn hàng'),
    );
    expect(goodsOf(FLOW_KINDS, added, 'order', 'new-1')).toBe('free');
  });

  it('flow-editor#14: offers the words a stage allows, one alone for a finished stage, and none where the company keeps no table or the kind holds no goods', () => {
    const draft = draftOf(EXAMPLE);
    expect(goodsAllowed(FLOW_KINDS, draft, 'order', 'confirmed')).toEqual(['free', 'held', 'out']);
    expect(goodsAllowed(FLOW_KINDS, draft, 'order', 'fulfilled')).toEqual(['out']);
    expect(goodsAllowed(FLOW_KINDS, draft, 'order', 'draft')).toBeNull();
    expect(goodsAllowed(FLOW_KINDS, draft, 'request', 'waiting')).toBeNull();
    expect(goodsAllowed(FLOW_KINDS, draft, 'order', 'nothing')).toBeNull();
    expect(goodsAllowed(FLOW_KINDS, draftOf(BARE_FLOW), 'order', 'confirmed')).toBeNull();
    expect(goodsOf(FLOW_KINDS, draftOf(BARE_FLOW), 'order', 'confirmed')).toBeNull();
  });

  it('flow-editor#14: places a word at a status only where its stage allows it', () => {
    const draft = draftOf(EXAMPLE);
    const out = setGoods(FLOW_KINDS, draft, 'order', 'on-the-way', 'out');
    expect(kept(out.config)?.['on-the-way']).toBe('out');
    expect(valid(FLOW_KINDS, settled(FLOW_KINDS, out))).toBe(true);
    // a word the stage does not allow, an unknown word, a kind with no goods, no table: nothing changes
    expect(setGoods(FLOW_KINDS, draft, 'order', 'fulfilled', 'held')).toBe(draft);
    expect(setGoods(FLOW_KINDS, draft, 'order', 'confirmed', 'sold')).toBe(draft);
    expect(setGoods(FLOW_KINDS, draft, 'request', 'waiting', 'held')).toBe(draft);
    const none = draftOf(BARE_FLOW);
    expect(setGoods(FLOW_KINDS, none, 'order', 'confirmed', 'held')).toBe(none);
  });

  it('flow-editor#14: takes a removed status out of the table, so that the check does not refuse it', () => {
    const draft = removeStatus(FLOW_KINDS, draftOf(EXAMPLE), 'order', 'on-the-way');
    expect(kept(draft.config)).not.toHaveProperty('on-the-way');
    expect(valid(FLOW_KINDS, sent(FLOW_KINDS, draft))).toBe(true);
  });

  it('confirm-first#3: turns confirming first on and off for orders, sent as the check holds it, and leaves a kind with no confirm button alone', () => {
    const none = draftOf(BARE_FLOW);
    const on = setConfirmFirst(FLOW_KINDS, none, 'order', true);
    expect(confirmsFirst(on, 'order')).toBe(true);
    expect(sent(FLOW_KINDS, on).kinds.order.confirmFirst).toBe(true);
    expect(valid(FLOW_KINDS, sent(FLOW_KINDS, on))).toBe(true);
    expect(changed(FLOW_KINDS, BARE_FLOW, on)).toEqual(['order']);
    const off = setConfirmFirst(FLOW_KINDS, draftOf(DEMO_WAREHOUSE), 'order', false);
    expect(confirmsFirst(off, 'order')).toBe(false);
    expect(off.config.kinds.order).not.toHaveProperty('confirmFirst');
    expect(changed(FLOW_KINDS, DEMO_WAREHOUSE, off)).toEqual(['order']);
    expect(changed(FLOW_KINDS, DEMO_WAREHOUSE, draftOf(DEMO_WAREHOUSE))).toEqual([]);
    expect(setConfirmFirst(FLOW_KINDS, none, 'request', true)).toBe(none);
    expect(setConfirmFirst(FLOW_KINDS, none, 'nothing', true)).toBe(none);
  });

  it('office-delivered#3: turns the office’s report of a delivery on and off for the orders, keeps it when sent and a step is removed, reads it as a change, and leaves a kind with no send alone', () => {
    const base = draftOf(DEMO_OWN_STATUSES);
    expect(officeDeliversIn(base, 'order')).toBe(false);
    const set = setOfficeDelivered(FLOW_KINDS, base, 'order', true);
    expect(officeDeliversIn(set, 'order')).toBe(true);
    expect(sent(FLOW_KINDS, set).kinds.order.officeDelivered).toBe(true);
    expect(valid(FLOW_KINDS, sent(FLOW_KINDS, set))).toBe(true);
    expect(changed(FLOW_KINDS, DEMO_OWN_STATUSES, set)).toEqual(['order']);
    expect(changed(FLOW_KINDS, DEMO_OWN_STATUSES, base)).toEqual([]);
    // a removed step leaves it set, and a new status sent under a new key too
    expect(officeDeliversIn(removeStatus(FLOW_KINDS, withNew(), 'order', 'new-1'), 'order')).toBe(
      false,
    );
    expect(
      officeDeliversIn(
        removeStatus(
          FLOW_KINDS,
          setOfficeDelivered(FLOW_KINDS, withNew(), 'order', true),
          'order',
          'new-1',
        ),
        'order',
      ),
    ).toBe(true);
    // off takes the field out, as a company that never set it is; no change where it was off
    expect(
      setOfficeDelivered(FLOW_KINDS, set, 'order', false).config.kinds.order,
    ).not.toHaveProperty('officeDelivered');
    expect(
      changed(FLOW_KINDS, DEMO_OWN_STATUSES, setOfficeDelivered(FLOW_KINDS, set, 'order', false)),
    ).toEqual([]);
    // a kind with no send changes nothing
    expect(setOfficeDelivered(FLOW_KINDS, base, 'request', true)).toBe(base);
  });

  it('given-status#7: sets the status a give lands on among the confirmed ones, sends it under the key a new status is given, and drops it with its status', () => {
    const base = draftOf(DEMO_OWN_STATUSES);
    expect(givenOptions(FLOW_KINDS, base, 'order')).toEqual(['confirmed', 'on-the-way']);
    expect(givenOptions(FLOW_KINDS, base, 'request')).toEqual([]);
    expect(givenOptions(FLOW_KINDS, draftOf(BARE_FLOW), 'order')).toEqual([]);
    expect(givenIn(base, 'order')).toBeUndefined();
    const set = setGiven(FLOW_KINDS, base, 'order', 'on-the-way');
    expect(givenIn(set, 'order')).toBe('on-the-way');
    expect(valid(FLOW_KINDS, sent(FLOW_KINDS, set))).toBe(true);
    expect(changed(FLOW_KINDS, DEMO_OWN_STATUSES, set)).toEqual(['order']);
    expect(changed(FLOW_KINDS, DEMO_OWN_STATUSES, base)).toEqual([]);
    // a status of another stage, an unknown one and a kind with no send change nothing
    expect(setGiven(FLOW_KINDS, base, 'order', 'fulfilled')).toBe(base);
    expect(setGiven(FLOW_KINDS, base, 'request', 'picked-up')).toBe(base);
    // none, where none was set, changes nothing; where one was, takes it off
    expect(setGiven(FLOW_KINDS, base, 'order', null)).toBe(base);
    expect(setGiven(FLOW_KINDS, set, 'order', null).config.kinds.order).not.toHaveProperty('given');
    // a status made here is sent under its new key
    const made = setGiven(FLOW_KINDS, withNew(), 'order', 'new-1');
    expect(sent(FLOW_KINDS, made).kinds.order.given).toBe('da-soan-hang');
    expect(valid(FLOW_KINDS, sent(FLOW_KINDS, made))).toBe(true);
    // removing the given status drops it, another leaves it
    const removed = removeStatus(FLOW_KINDS, set, 'order', 'on-the-way');
    expect(removed.config.kinds.order).not.toHaveProperty('given');
    expect(valid(FLOW_KINDS, sent(FLOW_KINDS, removed))).toBe(true);
    const other = removeStatus(FLOW_KINDS, withNew(), 'order', 'new-1');
    expect(other.config.kinds.order).not.toHaveProperty('given');
    const stays = removeStatus(
      FLOW_KINDS,
      setGiven(FLOW_KINDS, withNew(), 'order', 'on-the-way'),
      'order',
      'new-1',
    );
    expect(givenIn(stays, 'order')).toBe('on-the-way');
  });

  it('flow-editor#14: turns the keeping on (each status takes the first word of its stage that does something) and off (the table goes), and the default keeps none', () => {
    const none = draftOf(BARE_FLOW);
    const on = keepGoods(FLOW_KINDS, none, 'order', true);
    expect(keepsGoods(on, 'order')).toBe(true);
    expect(kept(on.config)).toMatchObject({ confirmed: 'held', fulfilled: 'out' });
    expect(Object.keys(kept(on.config) ?? {})).not.toContain('draft');
    expect(valid(FLOW_KINDS, sent(FLOW_KINDS, on))).toBe(true);
    expect(changed(FLOW_KINDS, BARE_FLOW, on)).toEqual(['order']);
    // a status made after it takes its stage's word
    const added = renameStatus(
      FLOW_KINDS,
      addStatus(FLOW_KINDS, on, 'order', 'confirmed'),
      'order',
      'new-1',
      name('Chuẩn bị'),
    );
    expect(valid(FLOW_KINDS, sent(FLOW_KINDS, added))).toBe(true);
    const off = keepGoods(FLOW_KINDS, draftOf(EXAMPLE), 'order', false);
    expect(keepsGoods(off, 'order')).toBe(false);
    expect(off.config.kinds.order).not.toHaveProperty('goods');
    expect(changed(FLOW_KINDS, EXAMPLE, off)).toEqual(['order']);
    expect(keepGoods(FLOW_KINDS, off, 'order', false)).toBe(off);
    expect(keepGoods(FLOW_KINDS, on, 'order', true)).toBe(on);
    expect(keepGoods(FLOW_KINDS, none, 'request', true)).toBe(none);
    expect(keepsGoods(toDefault(draftOf(EXAMPLE)), 'order')).toBe(false);
    expect(
      changed(
        FLOW_KINDS,
        EXAMPLE,
        setGoods(FLOW_KINDS, draftOf(EXAMPLE), 'order', 'on-the-way', 'free'),
      ),
    ).toEqual(['order']);
  });

  it('flow-editor#14: keeps the word a new status showed when the stage’s own word is changed later', () => {
    const added = withNew();
    expect(goodsOf(FLOW_KINDS, added, 'order', 'new-1')).toBe('held');
    const later = setGoods(FLOW_KINDS, added, 'order', 'confirmed', 'free');
    expect(goodsOf(FLOW_KINDS, later, 'order', 'confirmed')).toBe('free');
    expect(goodsOf(FLOW_KINDS, later, 'order', 'new-1')).toBe('held');
    expect(kept(sent(FLOW_KINDS, later))?.['da-soan-hang']).toBe('held');
    // a stage whose own word is out of the table takes the first that does something
    const bare: FlowConfig = {
      ...EXAMPLE,
      kinds: { ...EXAMPLE.kinds, order: { ...EXAMPLE.kinds.order, goods: { fulfilled: 'out' } } },
    };
    expect(kept(addStatus(FLOW_KINDS, draftOf(bare), 'order', 'confirmed').config)).toEqual({
      fulfilled: 'out',
      'new-1': 'held',
    });
    // a company that keeps no table gets none
    expect(
      addStatus(FLOW_KINDS, draftOf(BARE_FLOW), 'order', 'confirmed').config.kinds.order,
    ).not.toHaveProperty('goods');
  });

  it('flow-editor#14: gives the company’s own table back when the keeping is turned off and on again, with no change', () => {
    const own = setGoods(FLOW_KINDS, draftOf(EXAMPLE), 'order', 'confirmed', 'free');
    const off = keepGoods(FLOW_KINDS, own, 'order', false);
    const on = keepGoods(FLOW_KINDS, off, 'order', true);
    expect(kept(on.config)).toEqual(kept(own.config));
    expect(changed(FLOW_KINDS, own.config, on)).toEqual([]);
    expect(
      changed(
        FLOW_KINDS,
        EXAMPLE,
        keepGoods(
          FLOW_KINDS,
          keepGoods(FLOW_KINDS, draftOf(EXAMPLE), 'order', false),
          'order',
          true,
        ),
      ),
    ).toEqual([]);
    // a status made while it was off takes the first word of its stage that does something; one removed is not in it
    const meanwhile = removeStatus(
      FLOW_KINDS,
      addStatus(FLOW_KINDS, keepGoods(FLOW_KINDS, own, 'order', false), 'order', 'confirmed'),
      'order',
      'on-the-way',
    );
    expect(kept(meanwhile.config)).toBeUndefined();
    const back = keepGoods(FLOW_KINDS, meanwhile, 'order', true);
    expect(kept(back.config)).toEqual({ confirmed: 'free', fulfilled: 'out', 'new-1': 'held' });
    // a stage’s own status not named by the table put aside also takes it
    expect(back.aside).toEqual({});
    // back to the default and then the keeping on starts anew
    const fresh = keepGoods(FLOW_KINDS, toDefault(off), 'order', true);
    expect(kept(fresh.config)).toMatchObject({ confirmed: 'held', fulfilled: 'out' });
    // a status removed and its stand-in key used again does not bring its word back
    const reused = addStatus(
      FLOW_KINDS,
      removeStatus(
        FLOW_KINDS,
        keepGoods(
          FLOW_KINDS,
          setGoods(FLOW_KINDS, withNew(), 'order', 'new-1', 'free'),
          'order',
          false,
        ),
        'order',
        'new-1',
      ),
      'order',
      'confirmed',
    );
    expect(kept(keepGoods(FLOW_KINDS, reused, 'order', true).config)?.['new-1']).toBe('held');
  });

  it('flow-editor#14: leaves a goods word it does not know as the file wrote it', () => {
    const odd: FlowConfig = {
      ...EXAMPLE,
      kinds: {
        ...EXAMPLE.kinds,
        order: { ...EXAMPLE.kinds.order, goods: { ...kept(EXAMPLE), confirmed: 'in' } },
      },
    };
    expect(sent(FLOW_KINDS, draftOf(odd))).toEqual(odd);
    expect(goodsOf(FLOW_KINDS, draftOf(odd), 'order', 'confirmed')).toBe('in');
  });
  it('flow-editor#14: fills a status left out of a stored table with its stage’s word where that is allowed, else the first that does something, and `free` where a stage allows nothing else', () => {
    const stored: FlowConfig = {
      ...EXAMPLE,
      kinds: {
        ...EXAMPLE.kinds,
        order: { ...EXAMPLE.kinds.order, goods: { confirmed: 'in' } },
      },
    };
    const filled = settled(FLOW_KINDS, draftOf(stored)).kinds.order.goods;
    expect(filled).toEqual({ confirmed: 'in', 'on-the-way': 'held', fulfilled: 'out' });
    const toys: FlowKinds = {
      ...TOYS,
      task: {
        ...TOYS.task,
        goods: {
          lines: () => [],
          out: () => [],
          rest: () => ({ lines: [], status: 'todo' }),
          pinned: () => false,
          at: { todo: ['free'] },
        },
      },
    };
    const on = keepGoods(toys, draftOf(TOY_CONFIG), 'task', true);
    expect(on.config.kinds.task.goods).toEqual({ todo: 'free' });
  });
});

describe('the path of a draft', () => {
  const keysOf = (config: FlowConfig, kind = 'order') =>
    flowRows(FLOW_KINDS, config, kind).map(({ key }) => key);
  const after = (config: FlowConfig, stage: string, at?: string, kind = 'order') => {
    const added = addStatus(FLOW_KINDS, draftOf(config), kind, stage, at);
    return renameStatus(FLOW_KINDS, added, kind, 'new-1', name('Đã soạn hàng'));
  };
  const reload = (draft: ReturnType<typeof after>) => draftOf(sent(FLOW_KINDS, draft));

  it('flow-ux#9: puts a status right after the one above it in its stage (the first, the middle, the last) and keeps it there after the save and a reload', () => {
    // the stage's own is first: a new one after it comes before the company's other
    const first = after(EXAMPLE, 'confirmed', 'confirmed');
    expect(keysOf(settled(FLOW_KINDS, first))).toEqual([
      'draft',
      'confirmed',
      'new-1',
      'on-the-way',
      'fulfilled',
      'cancelled',
    ]);
    expect(keysOf(reload(first).config)).toEqual([
      'draft',
      'confirmed',
      'da-soan-hang',
      'on-the-way',
      'fulfilled',
      'cancelled',
    ]);
    // after the last of the stage and with no place named: at the foot
    for (const last of [after(EXAMPLE, 'confirmed', 'on-the-way'), after(EXAMPLE, 'confirmed')]) {
      expect(keysOf(reload(last).config)).toEqual([
        'draft',
        'confirmed',
        'on-the-way',
        'da-soan-hang',
        'fulfilled',
        'cancelled',
      ]);
    }
    // a company with a long stage: after the middle one
    const long = sent(FLOW_KINDS, after(DEMO_PREPARED, 'confirmed', 'prepared'));
    expect(keysOf(long)).toEqual([
      'draft',
      'confirmed',
      'prepared',
      'da-soan-hang',
      'on-the-way',
      'fulfilled',
      'cancelled',
    ]);
    expect(valid(FLOW_KINDS, long)).toBe(true);
    // after the draft: a step before the confirm, in the draft's stage
    const draftStage = after(BARE_FLOW, 'draft', 'draft');
    expect(canAdd(FLOW_KINDS, draftStage, 'order', 'draft')).toBe(true);
    expect(keysOf(reload(draftStage).config).slice(0, 3)).toEqual([
      'draft',
      'da-soan-hang',
      'confirmed',
    ]);
    expect(valid(FLOW_KINDS, sent(FLOW_KINDS, draftStage))).toBe(true);
    // no step is added in a finished stage
    expect(canAdd(FLOW_KINDS, draftOf(EXAMPLE), 'order', 'fulfilled')).toBe(false);
  });

  it('flow-ux#11: gives a new status a way to and from every other status of its stage, and none to another stage', () => {
    const made = after(EXAMPLE, 'confirmed', 'confirmed');
    const ways = movesOf(settled(FLOW_KINDS, made), 'order');
    for (const other of ['confirmed', 'on-the-way']) {
      expect(ways).toContain(`${other}>new-1`);
      expect(ways).toContain(`new-1>${other}`);
    }
    expect(ways.filter((way) => way.includes('new-1'))).toHaveLength(4);
    expect(movesOf(settled(FLOW_KINDS, after(BARE_FLOW, 'draft', 'draft')), 'order')).toEqual([
      'draft>new-1',
      'new-1>draft',
    ]);
  });

  it('flow-ux#10: moves a status up and down in its stage, Save coming by the move alone, going when it is moved back, and a stage’s own status never moves', () => {
    const base = sent(FLOW_KINDS, after(DEMO_PREPARED, 'confirmed', 'prepared'));
    const draft = draftOf(base);
    const keys = (one: typeof draft) => keysOf(settled(FLOW_KINDS, one));
    const up = moveStatus(FLOW_KINDS, draft, 'order', 'da-soan-hang', 'up');
    expect(keys(up).slice(1, 5)).toEqual(['confirmed', 'da-soan-hang', 'prepared', 'on-the-way']);
    expect(changed(FLOW_KINDS, base, up)).toEqual(['order']);
    expect(
      changed(FLOW_KINDS, base, moveStatus(FLOW_KINDS, up, 'order', 'da-soan-hang', 'down')),
    ).toEqual([]);
    const down = moveStatus(FLOW_KINDS, draft, 'order', 'da-soan-hang', 'down');
    expect(keys(down).slice(1, 5)).toEqual(['confirmed', 'prepared', 'on-the-way', 'da-soan-hang']);
    expect(changed(FLOW_KINDS, base, down)).toEqual(['order']);
    // the saved order is the moved one
    expect(keysOf(sent(FLOW_KINDS, down)).slice(1, 5)).toEqual([
      'confirmed',
      'prepared',
      'on-the-way',
      'da-soan-hang',
    ]);
    // the end of its room: no move, and the button is off
    expect(canMove(FLOW_KINDS, draft, 'order', 'prepared', 'up')).toBe(false);
    expect(canMove(FLOW_KINDS, draft, 'order', 'prepared', 'down')).toBe(true);
    expect(canMove(FLOW_KINDS, draft, 'order', 'on-the-way', 'down')).toBe(false);
    expect(moveStatus(FLOW_KINDS, draft, 'order', 'prepared', 'up')).toBe(draft);
    expect(moveStatus(FLOW_KINDS, draft, 'order', 'on-the-way', 'down')).toBe(draft);
    // a stage's own status stands first and stays, listed or not; a status the config does not hold, a kind it does not know
    expect(canMove(FLOW_KINDS, draft, 'order', 'confirmed', 'down')).toBe(false);
    expect(moveStatus(FLOW_KINDS, draft, 'order', 'confirmed', 'down')).toBe(draft);
    expect(canMove(FLOW_KINDS, draft, 'order', 'draft', 'down')).toBe(false);
    expect(canMove(FLOW_KINDS, draft, 'order', 'nothing', 'down')).toBe(false);
    expect(canMove(FLOW_KINDS, draft, 'nothing', 'x', 'down')).toBe(false);
    // a move touches no way, no word and no goods
    expect(movesOf(up.config, 'order').sort()).toEqual(movesOf(draft.config, 'order').sort());
    expect(up.config.kinds.order.goods).toEqual(draft.config.kinds.order.goods);
  });

  it('flow-ux#10: counts a rename of a stage’s own status as one change, not a reorder, and a reorder of two stages as one kind', () => {
    const renamed = renameStatus(
      FLOW_KINDS,
      draftOf(EXAMPLE),
      'order',
      'confirmed',
      name('Chờ giao hàng'),
    );
    // the rename of a listed own status keeps its place; one of an unlisted own puts it last in the list
    expect(changed(FLOW_KINDS, EXAMPLE, renamed)).toEqual(['order']);
    const unlisted = renameStatus(
      FLOW_KINDS,
      draftOf(DEMO_PREPARED),
      'order',
      'fulfilled',
      name('Xong'),
    );
    expect(changed(FLOW_KINDS, DEMO_PREPARED, unlisted)).toEqual(['order']);
    const bare = renameStatus(FLOW_KINDS, draftOf(BARE_FLOW), 'order', 'confirmed', name('Chờ'));
    const again = renameStatus(FLOW_KINDS, bare, 'order', 'confirmed', name('Chờ giao'));
    expect(changed(FLOW_KINDS, bare.config, again)).toEqual(['order']);
    expect(changed(FLOW_KINDS, bare.config, bare)).toEqual([]);
    // a status of the company's listed before the own one in the file: still no reorder where it is the own one that moved in the list
    const listed: FlowConfig = {
      ...EXAMPLE,
      kinds: {
        ...EXAMPLE.kinds,
        order: {
          ...EXAMPLE.kinds.order,
          statuses: [
            EXAMPLE.kinds.order.statuses[1],
            EXAMPLE.kinds.order.statuses[0],
            EXAMPLE.kinds.order.statuses[2],
          ],
        },
      },
    };
    expect(changed(FLOW_KINDS, EXAMPLE, draftOf(listed))).toEqual([]);
  });

  it('flow-ux#13: compares only the languages the page shows, so that two names the same in a language the company does not use are not refused', () => {
    const base = withNew(EXAMPLE, 'Đang giao ');
    // "Đang giao" twice in Vietnamese: refused in either set of languages that holds Vietnamese
    expect(missing(FLOW_KINDS, base, ['vi'])).toEqual([
      { kind: 'order', key: 'new-1', why: 'twice' },
    ]);
    // the same English name, another Vietnamese one: refused with both languages, not with Vietnamese alone
    const english = renameStatus(FLOW_KINDS, base, 'order', 'new-1', name('Khác', 'on its way'));
    expect(missing(FLOW_KINDS, english)).toEqual([{ kind: 'order', key: 'new-1', why: 'twice' }]);
    expect(missing(FLOW_KINDS, english, ['vi'])).toEqual([]);
    expect(missing(FLOW_KINDS, english, ['en'])).toEqual([
      { kind: 'order', key: 'new-1', why: 'twice' },
    ]);
    // an empty name is empty in every language the company uses
    const blank = renameStatus(FLOW_KINDS, base, 'order', 'new-1', name('', ''));
    expect(missing(FLOW_KINDS, blank, ['vi'])).toEqual([
      { kind: 'order', key: 'new-1', why: 'name' },
    ]);
    expect(missing(FLOW_KINDS, blank, ['en'])).toEqual([
      { kind: 'order', key: 'new-1', why: 'name' },
    ]);
    // one box in Vietnamese: typed there, the English is emptied and the save fills it with the same name; no old English name is left
    const typed = renameStatus(
      FLOW_KINDS,
      draftOf(EXAMPLE),
      'order',
      'on-the-way',
      name('Đang đi'),
    );
    expect(sent(FLOW_KINDS, typed).kinds.order.statuses[1].word).toEqual(word('Đang đi'));
  });

  it('flow-unknown-kind: says no way back past a rule whose linked kind this version does not know', () => {
    const stored = setRule(FLOW_KINDS, draftOf(EXAMPLE), 'request', 'waiting', null);
    const ghost = {
      ...stored,
      config: {
        ...stored.config,
        rules: stored.config.rules.map((rule) =>
          rule.when.kind === 'request' ? { ...rule, then: { ...rule.then, link: 'ghost' } } : rule,
        ),
      },
    };
    expect(wayBack(FLOW_KINDS, ghost, 'request', 'waiting')).toBeNull();
  });

  it('flow-ux#14: says the way back forgotten at an earlier step alone, and its press gives the rule to the other kind’s own status of that stage', () => {
    const stored = setRule(FLOW_KINDS, draftOf(EXAMPLE), 'request', 'waiting', null);
    expect(wayBack(FLOW_KINDS, stored, 'request', 'waiting')).toEqual({
      link: 'order',
      stays: 'on-the-way',
      to: 'confirmed',
    });
    // the later step has its own rule: nothing to say there
    expect(wayBack(FLOW_KINDS, stored, 'request', 'picked-up')).toBeNull();
    // the press: the rule is there, and the line goes
    const mended = setRule(FLOW_KINDS, stored, 'request', 'waiting', 'confirmed');
    expect(wayBack(FLOW_KINDS, mended, 'request', 'waiting')).toBeNull();
    expect(mended.config.rules.find(({ when }) => when.status === 'waiting')?.then.status).toBe(
      'confirmed',
    );
    // the way back is not there: nothing to say
    const noWay = setMove(FLOW_KINDS, stored, 'request', 'picked-up', 'waiting', false);
    expect(holds(FLOW_KINDS, noWay, 'request', 'picked-up', 'waiting')).toBeNull();
    expect(wayBack(FLOW_KINDS, noWay, 'request', 'waiting')).toBeNull();
    // the other kind's status is its stage's own already: nothing stays elsewhere
    const own = setRule(FLOW_KINDS, stored, 'request', 'picked-up', 'confirmed');
    expect(wayBack(FLOW_KINDS, own, 'request', 'waiting')).toBeNull();
    // no rule is offered at a status where no record can be found, or the kind is not known
    expect(wayBack(FLOW_KINDS, stored, 'order', 'on-the-way')).toBeNull();
    expect(wayBack(FLOW_KINDS, stored, 'nothing', 'x')).toBeNull();
    // the rule offered closes a circle: not said
    const circle = setRule(FLOW_KINDS, stored, 'order', 'confirmed', 'waiting');
    expect(
      offered(FLOW_KINDS, circle, 'request', 'waiting')?.choices.some((one) => one.circle),
    ).toBe(true);
    expect(wayBack(FLOW_KINDS, circle, 'request', 'waiting')).toBeNull();
  });

  it('flow-ux#12: knows a kind that starts a rule, in the draft or in credo’s default, so that the choice is drawn at every step of it, and none for a kind that starts none', () => {
    const draft = draftOf(EXAMPLE);
    expect(startsRule(draft, 'request')).toBe(true);
    expect(startsRule(draftOf(BARE_FLOW), 'request')).toBe(true);
    expect(startsRule(draftOf(BARE_FLOW), 'order')).toBe(false);
    expect(
      startsRule(setRule(FLOW_KINDS, draftOf(BARE_FLOW), 'order', 'confirmed', 'waiting'), 'order'),
    ).toBe(true);
    expect(startsRule(draftOf({ kinds: {}, rules: [] }), 'order')).toBe(false);
  });
});

describe('whose turn, in the draft', () => {
  const D = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
  const credo = { vi: 'Chờ giao', en: 'To deliver' };
  const start = () => draftOf(DEMO_OWN_STATUSES);

  it('whose-turn#1: sets and takes off a turn at a status of the company’s own', () => {
    const turned = setTurn(FLOW_KINDS, start(), 'order', 'on-the-way', D, credo);
    expect(turnIn(turned, 'order', 'on-the-way')).toBe(D);
    expect(
      sent(FLOW_KINDS, turned).kinds.order.statuses.find(({ key }) => key === 'on-the-way'),
    ).toMatchObject({ turn: D, word: { vi: 'Đang giao' } });
    const off = setTurn(FLOW_KINDS, turned, 'order', 'on-the-way', null, credo);
    expect(turnIn(off, 'order', 'on-the-way')).toBeUndefined();
    expect(off.config.kinds.order.statuses.some(({ key }) => key === 'on-the-way')).toBe(true);
    expect(changed(FLOW_KINDS, DEMO_OWN_STATUSES, turned)).toEqual(['order']);
    expect(changed(FLOW_KINDS, DEMO_OWN_STATUSES, off)).toEqual([]);
  });

  it('whose-turn#1: lists a stage’s own status with credo’s word when it names a turn, and unlists it again at none', () => {
    const turned = setTurn(FLOW_KINDS, draftOf(BARE_FLOW), 'order', 'confirmed', D, credo);
    expect(turned.config.kinds.order.statuses).toEqual([
      { key: 'confirmed', stage: 'confirmed', word: credo, turn: D },
    ]);
    // a word of its own keeps the listing
    const named = renameStatus(FLOW_KINDS, turned, 'order', 'confirmed', { vi: 'Chờ', en: 'Wait' });
    expect(
      setTurn(FLOW_KINDS, named, 'order', 'confirmed', null, credo).config.kinds.order.statuses,
    ).toEqual([{ key: 'confirmed', stage: 'confirmed', word: { vi: 'Chờ', en: 'Wait' } }]);
    expect(
      setTurn(FLOW_KINDS, turned, 'order', 'confirmed', null, credo).config.kinds.order.statuses,
    ).toEqual([]);
  });

  it('whose-turn#1: changes nothing at a key no status holds, or where there is no turn to take off', () => {
    const base = draftOf(BARE_FLOW);
    expect(setTurn(FLOW_KINDS, base, 'order', 'nowhere', D, credo)).toBe(base);
    expect(setTurn(FLOW_KINDS, base, 'order', 'confirmed', null, credo)).toBe(base);
  });

  it('whose-turn#1: emptying both boxes of a status that names a turn keeps it with credo’s word; without a turn the status is unlisted as before', () => {
    const turned = setTurn(FLOW_KINDS, draftOf(BARE_FLOW), 'order', 'confirmed', D, credo);
    const emptied = renameStatus(
      FLOW_KINDS,
      renameStatus(FLOW_KINDS, turned, 'order', 'confirmed', { vi: 'X', en: 'Y' }),
      'order',
      'confirmed',
      { vi: '', en: '' },
      credo,
    );
    expect(emptied.config.kinds.order.statuses).toEqual([
      { key: 'confirmed', stage: 'confirmed', word: credo, turn: D },
    ]);
    const plain = renameStatus(FLOW_KINDS, draftOf(BARE_FLOW), 'order', 'confirmed', {
      vi: 'X',
      en: 'Y',
    });
    expect(
      renameStatus(FLOW_KINDS, plain, 'order', 'confirmed', { vi: '', en: '' }, credo).config.kinds
        .order.statuses,
    ).toEqual([]);
  });
});

describe('a step’s colour, in the draft', () => {
  const D = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
  const E = '01ARZ3NDEKTSV4RRFFQ69G5FAW';
  const credo = { vi: 'Chờ giao', en: 'To deliver' };
  const hueOf = (id: string) => (id === D ? 'hue-1' : id === E ? 'hue-7' : undefined);
  // the demo's company with no colour given to its “Đang giao”, so that a turn is what colours it
  const plain: FlowConfig = {
    ...DEMO_OWN_STATUSES,
    kinds: {
      ...DEMO_OWN_STATUSES.kinds,
      order: {
        ...DEMO_OWN_STATUSES.kinds.order,
        statuses: DEMO_OWN_STATUSES.kinds.order.statuses.map(({ colour: _hue, ...one }) => one),
      },
    },
  };
  const start = () => draftOf(plain);
  const at = (draft: { config: FlowConfig }, key: string) =>
    draft.config.kinds.order.statuses.find((one) => one.key === key);

  it('status-colors#S5: gives a step a colour and takes it off, and the step is sent with it', () => {
    const coloured = setColour(FLOW_KINDS, start(), 'order', 'on-the-way', 'hue-9', credo);
    expect(colourIn(coloured, 'order', 'on-the-way')).toBe('hue-9');
    expect(at({ config: sent(FLOW_KINDS, coloured) }, 'on-the-way')).toMatchObject({
      colour: 'hue-9',
    });
    expect(changed(FLOW_KINDS, plain, coloured)).toEqual(['order']);
    const off = setColour(FLOW_KINDS, coloured, 'order', 'on-the-way', null, credo);
    expect(colourIn(off, 'order', 'on-the-way')).toBeUndefined();
    expect(at(off, 'on-the-way')).toBeDefined();
  });

  it('status-colors#S5: lists a stage’s own step with credo’s word while it holds a colour, and unlists it when the last thing of the company’s goes', () => {
    const base = draftOf(BARE_FLOW);
    const coloured = setColour(FLOW_KINDS, base, 'order', 'confirmed', 'danger', credo);
    expect(coloured.config.kinds.order.statuses).toEqual([
      { key: 'confirmed', stage: 'confirmed', word: credo, colour: 'danger' },
    ]);
    // a turn keeps it while the colour goes, and a colour keeps it while the turn goes
    const turned = setTurn(FLOW_KINDS, coloured, 'order', 'confirmed', D, credo);
    expect(setColour(FLOW_KINDS, turned, 'order', 'confirmed', null, credo)).not.toEqual(base);
    expect(
      at(setColour(FLOW_KINDS, turned, 'order', 'confirmed', null, credo), 'confirmed'),
    ).toMatchObject({ turn: D });
    expect(
      at(setTurn(FLOW_KINDS, turned, 'order', 'confirmed', null, credo), 'confirmed'),
    ).toMatchObject({ colour: 'danger' });
    // a word of its own keeps the listing; emptying both boxes keeps it while a colour is held
    const named = renameStatus(FLOW_KINDS, coloured, 'order', 'confirmed', {
      vi: 'Chờ',
      en: 'Wait',
    });
    expect(
      setColour(FLOW_KINDS, named, 'order', 'confirmed', null, credo).config.kinds.order.statuses,
    ).toEqual([{ key: 'confirmed', stage: 'confirmed', word: { vi: 'Chờ', en: 'Wait' } }]);
    expect(
      renameStatus(FLOW_KINDS, named, 'order', 'confirmed', { vi: '', en: '' }, credo).config.kinds
        .order.statuses,
    ).toEqual([{ key: 'confirmed', stage: 'confirmed', word: credo, colour: 'danger' }]);
    expect(
      setColour(FLOW_KINDS, coloured, 'order', 'confirmed', null, credo).config.kinds.order
        .statuses,
    ).toEqual([]);
  });

  it('status-colors#S5: changes nothing at a key no status holds, or where there is no colour to take off', () => {
    const base = draftOf(BARE_FLOW);
    expect(setColour(FLOW_KINDS, base, 'order', 'nowhere', 'info', credo)).toBe(base);
    expect(setColour(FLOW_KINDS, base, 'order', 'confirmed', null, credo)).toBe(base);
  });

  it('status-colors#S4: a turn given writes its department’s hue where no colour was picked, and the person may change it after', () => {
    const turned = setTurn(FLOW_KINDS, start(), 'order', 'on-the-way', D, credo, hueOf);
    expect(at(turned, 'on-the-way')).toMatchObject({ turn: D, colour: 'hue-1' });
    const picked = setColour(FLOW_KINDS, turned, 'order', 'on-the-way', 'success', credo);
    expect(at(picked, 'on-the-way')).toMatchObject({ turn: D, colour: 'success' });
  });

  it('status-colors#S4: a turn changed moves the hue only where it was the old department’s; a colour picked by hand survives', () => {
    const turned = setTurn(FLOW_KINDS, start(), 'order', 'on-the-way', D, credo, hueOf);
    expect(
      at(setTurn(FLOW_KINDS, turned, 'order', 'on-the-way', E, credo, hueOf), 'on-the-way'),
    ).toMatchObject({
      turn: E,
      colour: 'hue-7',
    });
    const off = at(
      setTurn(FLOW_KINDS, turned, 'order', 'on-the-way', null, credo, hueOf),
      'on-the-way',
    );
    expect(off).not.toHaveProperty('turn');
    expect(off).not.toHaveProperty('colour');
    // the colour picked by hand stays while the turn goes round
    const picked = setColour(FLOW_KINDS, turned, 'order', 'on-the-way', 'danger', credo);
    expect(
      at(setTurn(FLOW_KINDS, picked, 'order', 'on-the-way', E, credo, hueOf), 'on-the-way'),
    ).toMatchObject({
      turn: E,
      colour: 'danger',
    });
    expect(
      at(setTurn(FLOW_KINDS, picked, 'order', 'on-the-way', null, credo, hueOf), 'on-the-way'),
    ).toMatchObject({
      colour: 'danger',
    });
    // a department that holds no hue gives none
    const none = setTurn(FLOW_KINDS, start(), 'order', 'on-the-way', 'x', credo, hueOf);
    expect(at(none, 'on-the-way')).toMatchObject({ turn: 'x' });
    expect(at(none, 'on-the-way')).not.toHaveProperty('colour');
  });

  it('status-colors#S4: a stage’s own step given a turn is listed with the department’s hue, and unlisted again once the turn goes and nothing else is left', () => {
    const turned = setTurn(FLOW_KINDS, draftOf(BARE_FLOW), 'order', 'confirmed', D, credo, hueOf);
    expect(turned.config.kinds.order.statuses).toEqual([
      { key: 'confirmed', stage: 'confirmed', word: credo, turn: D, colour: 'hue-1' },
    ]);
    expect(
      setTurn(FLOW_KINDS, turned, 'order', 'confirmed', null, credo, hueOf).config.kinds.order
        .statuses,
    ).toEqual([]);
    // a hue-less department lists it with no colour
    expect(
      setTurn(FLOW_KINDS, draftOf(BARE_FLOW), 'order', 'confirmed', 'x', credo, hueOf).config.kinds
        .order.statuses,
    ).toEqual([{ key: 'confirmed', stage: 'confirmed', word: credo, turn: 'x' }]);
  });
});

describe('the colour of a step’s button', () => {
  const credo = { vi: 'Chờ giao', en: 'To deliver' };
  const start = () => draftOf(DEMO_OWN_STATUSES);
  const at = (draft: { config: FlowConfig }, key: string) =>
    draft.config.kinds.order.statuses.find((one) => one.key === key);

  it('status-colors#S5: sets and takes off the colour of a step’s button, reads it back, and never touches the step’s own colour or its turn', () => {
    expect(actColourIn(start(), 'order', 'on-the-way')).toBeUndefined();
    expect(actColourIn(start(), 'request', 'picked-up')).toBe('hue-3');
    const coloured = setActColour(FLOW_KINDS, start(), 'order', 'on-the-way', 'hue-7', credo);
    expect(actColourIn(coloured, 'order', 'on-the-way')).toBe('hue-7');
    expect(at(coloured, 'on-the-way')).toMatchObject({ colour: 'hue-3', actColour: 'hue-7' });
    expect(changed(FLOW_KINDS, DEMO_OWN_STATUSES, coloured)).toEqual(['order']);
    expect(changed(FLOW_KINDS, DEMO_OWN_STATUSES, start())).toEqual([]);
    expect(
      sent(FLOW_KINDS, coloured).kinds.order.statuses.find((one) => one.key === 'on-the-way'),
    ).toMatchObject({ actColour: 'hue-7' });
    const off = setActColour(FLOW_KINDS, coloured, 'order', 'on-the-way', null, credo);
    expect(at(off, 'on-the-way')).not.toHaveProperty('actColour');
    expect(at(off, 'on-the-way')).toBeDefined();
    expect(changed(FLOW_KINDS, DEMO_OWN_STATUSES, off)).toEqual([]);
  });

  it('status-colors#S4: a turn given never sets the button’s colour, and a button colour survives a turn changed', () => {
    const turned = setTurn(
      FLOW_KINDS,
      setActColour(FLOW_KINDS, start(), 'order', 'on-the-way', 'danger', credo),
      'order',
      'on-the-way',
      'dept-1',
      credo,
      () => 'hue-2',
    );
    expect(at(turned, 'on-the-way')).toMatchObject({ turn: 'dept-1', actColour: 'danger' });
    const fresh = setTurn(
      FLOW_KINDS,
      draftOf(BARE_FLOW),
      'order',
      'confirmed',
      'dept-1',
      credo,
      () => 'hue-2',
    );
    expect(at(fresh, 'confirmed')).not.toHaveProperty('actColour');
  });

  it('status-colors#S5: lists a stage’s own step with credo’s word while it holds a button colour, and unlists it when the last thing of the company’s goes', () => {
    const base = draftOf(BARE_FLOW);
    const coloured = setActColour(FLOW_KINDS, base, 'order', 'confirmed', 'danger', credo);
    expect(coloured.config.kinds.order.statuses).toEqual([
      { key: 'confirmed', stage: 'confirmed', word: credo, actColour: 'danger' },
    ]);
    // a name or a colour of the step keeps it while the button colour goes
    const named = setAct(
      FLOW_KINDS,
      coloured,
      'order',
      'confirmed',
      { vi: 'Chốt', en: 'Lock' },
      credo,
    );
    expect(
      at(setActColour(FLOW_KINDS, named, 'order', 'confirmed', null, credo), 'confirmed'),
    ).toMatchObject({ act: { vi: 'Chốt', en: 'Lock' } });
    // emptying both name boxes keeps it while a button colour is held
    expect(
      renameStatus(FLOW_KINDS, coloured, 'order', 'confirmed', { vi: '', en: '' }, credo).config
        .kinds.order.statuses,
    ).toEqual([{ key: 'confirmed', stage: 'confirmed', word: credo, actColour: 'danger' }]);
    expect(
      setActColour(FLOW_KINDS, coloured, 'order', 'confirmed', null, credo).config.kinds.order
        .statuses,
    ).toEqual([]);
  });

  it('status-colors#S5: changes nothing at a key no status holds, or where there is no button colour to take off', () => {
    const base = draftOf(BARE_FLOW);
    expect(setActColour(FLOW_KINDS, base, 'order', 'nowhere', 'danger', credo)).toBe(base);
    expect(setActColour(FLOW_KINDS, base, 'order', 'confirmed', null, credo)).toBe(base);
  });
});

describe('the act of a step’s button', () => {
  const credo = { vi: 'Chờ giao', en: 'To deliver' };
  const name = (one: string) => ({ vi: one, en: one });
  const start = () => draftOf(DEMO_OWN_STATUSES);
  const at = (draft: { config: FlowConfig }, key: string) =>
    draft.config.kinds.order.statuses.find((one) => one.key === key);
  /** credo's words for its press as the page says them, in both languages. */
  const words = (_kind: string, button: string, _language: string, alone: boolean) =>
    alone && button === 'confirm'
      ? 'Xác nhận đơn'
      : (({ confirm: 'Giao đơn này', cancel: 'Hủy đơn hàng' } as Record<string, string>)[button] ??
        '');

  it('status-colors#S5: names and takes off the act of a step, sends it mended, and reads it back as typed', () => {
    expect(actIn(start(), 'order', 'on-the-way')).toEqual({
      vi: 'Bắt đầu giao',
      en: 'Start delivery',
    });
    expect(actIn(start(), 'order', 'confirmed')).toEqual({ vi: '', en: '' });
    const typed = setAct(
      FLOW_KINDS,
      start(),
      'order',
      'on-the-way',
      { vi: 'Đi giao', en: '' },
      credo,
    );
    expect(actIn(typed, 'order', 'on-the-way')).toEqual({ vi: 'Đi giao', en: '' });
    expect(at({ config: sent(FLOW_KINDS, typed) }, 'on-the-way')?.act).toEqual(name('Đi giao'));
    expect(changed(FLOW_KINDS, DEMO_OWN_STATUSES, typed)).toEqual(['order']);
    expect(changed(FLOW_KINDS, DEMO_OWN_STATUSES, start())).toEqual([]);
    const off = setAct(FLOW_KINDS, typed, 'order', 'on-the-way', { vi: ' ', en: '' }, credo);
    expect(at(off, 'on-the-way')).not.toHaveProperty('act');
    expect(at(off, 'on-the-way')).toBeDefined();
  });

  it('status-colors#S5: an act that is the same in both languages opens with the second empty, so that renaming the first renames both', () => {
    const same = {
      ...DEMO_OWN_STATUSES,
      kinds: {
        ...DEMO_OWN_STATUSES.kinds,
        order: {
          ...DEMO_OWN_STATUSES.kinds.order,
          statuses: DEMO_OWN_STATUSES.kinds.order.statuses.map((one) =>
            one.key === 'on-the-way' ? { ...one, act: name('Giao') } : one,
          ),
        },
      },
    };
    expect(actIn(draftOf(same), 'order', 'on-the-way')).toEqual({ vi: 'Giao', en: '' });
    // a word that repeats and an act that does not, and the other way round
    const wordOnly = {
      ...same,
      kinds: {
        ...same.kinds,
        order: {
          ...same.kinds.order,
          statuses: same.kinds.order.statuses.map((one) =>
            one.key === 'on-the-way'
              ? { ...one, word: name('Đang'), act: { vi: 'Giao', en: 'Go' } }
              : one,
          ),
        },
      },
    };
    expect(at(draftOf(wordOnly), 'on-the-way')).toMatchObject({
      word: { vi: 'Đang', en: '' },
      act: { vi: 'Giao', en: 'Go' },
    });
  });

  it('status-colors#S5: lists a stage’s own step with credo’s word while it holds an act, and unlists it when the last thing of the company’s goes', () => {
    const base = draftOf(BARE_FLOW);
    const acted = setAct(FLOW_KINDS, base, 'order', 'confirmed', name('Chốt đơn'), credo);
    expect(acted.config.kinds.order.statuses).toEqual([
      { key: 'confirmed', stage: 'confirmed', word: credo, act: name('Chốt đơn') },
    ]);
    // a colour keeps it while the act goes, and an act keeps it while the colour goes
    const coloured = setColour(FLOW_KINDS, acted, 'order', 'confirmed', 'danger', credo);
    expect(
      at(setAct(FLOW_KINDS, coloured, 'order', 'confirmed', name(''), credo), 'confirmed'),
    ).toMatchObject({ colour: 'danger' });
    expect(
      at(setColour(FLOW_KINDS, coloured, 'order', 'confirmed', null, credo), 'confirmed'),
    ).toMatchObject({ act: name('Chốt đơn') });
    // emptying both name boxes keeps it while an act is held
    expect(
      renameStatus(FLOW_KINDS, acted, 'order', 'confirmed', { vi: '', en: '' }, credo).config.kinds
        .order.statuses,
    ).toEqual([{ key: 'confirmed', stage: 'confirmed', word: credo, act: name('Chốt đơn') }]);
    expect(
      setAct(FLOW_KINDS, acted, 'order', 'confirmed', { vi: '', en: '' }, credo).config.kinds.order
        .statuses,
    ).toEqual([]);
    // a step of the company's stays listed when its act goes
    expect(
      at(setAct(FLOW_KINDS, start(), 'order', 'on-the-way', name(''), credo), 'on-the-way'),
    ).toBeDefined();
  });

  it('status-colors#S5: changes nothing at a key no status holds, or where there is no act to take off', () => {
    const base = draftOf(BARE_FLOW);
    expect(setAct(FLOW_KINDS, base, 'order', 'nowhere', name('x'), credo)).toBe(base);
    expect(setAct(FLOW_KINDS, base, 'order', 'confirmed', name(''), credo)).toBe(base);
  });

  it('status-colors#S9: a button name two steps share is said at the later one, in the languages shown, and the same name in two kinds is not refused', () => {
    const two = (act: { vi: string; en: string }) =>
      setAct(
        FLOW_KINDS,
        setAct(FLOW_KINDS, draftOf(DEMO_PREPARED), 'order', 'prepared', name('Soạn hàng'), credo),
        'order',
        'on-the-way',
        act,
        credo,
      );
    expect(missing(FLOW_KINDS, two(name('Đi giao')), ['vi', 'en'], words)).toEqual([]);
    expect(missing(FLOW_KINDS, two(name('soạn hàng')), ['vi', 'en'], words)).toEqual([
      { kind: 'order', key: 'on-the-way', why: 'actTwice' },
    ]);
    // only the languages shown are compared
    expect(missing(FLOW_KINDS, two({ vi: 'Soạn hàng', en: 'Go' }), ['en'], words)).toEqual([]);
    expect(missing(FLOW_KINDS, two({ vi: 'Soạn hàng', en: 'Go' }), ['vi'], words)).toEqual([
      { kind: 'order', key: 'on-the-way', why: 'actTwice' },
    ]);
    // the same name on the delivery is another kind's button
    const other = setAct(
      FLOW_KINDS,
      two(name('Đi giao')),
      'request',
      'picked-up',
      name('Soạn hàng'),
      credo,
    );
    expect(missing(FLOW_KINDS, other, ['vi', 'en'], words)).toEqual([]);
  });

  it('office-act#1: the order’s finish step takes a button name like any press, refused where another button holds it, and a company that names none is refused nothing', () => {
    const at = (act: { vi: string; en: string }, first: string) =>
      setAct(
        FLOW_KINDS,
        setAct(FLOW_KINDS, draftOf(DEMO_PREPARED), 'order', 'prepared', name(first), credo),
        'order',
        'fulfilled',
        act,
        credo,
      );
    expect(missing(FLOW_KINDS, at(name('Đã giao tay'), 'Soạn hàng'), ['vi', 'en'], words)).toEqual(
      [],
    );
    expect(missing(FLOW_KINDS, at(name('soạn hàng'), 'Soạn hàng'), ['vi', 'en'], words)).toEqual([
      { kind: 'order', key: 'fulfilled', why: 'actTwice' },
    ]);
    expect(missing(FLOW_KINDS, draftOf(DEMO_PREPARED), ['vi', 'en'], words)).toEqual([]);
  });

  it('status-colors#S9: credo’s words count as shown: a step named like the confirm, or like “Xác nhận đơn” where the company confirms first, is refused while the confirm keeps them', () => {
    const named = (act: string, first: boolean) =>
      setConfirmFirst(
        FLOW_KINDS,
        setAct(FLOW_KINDS, draftOf(DEMO_PREPARED), 'order', 'prepared', name(act), credo),
        'order',
        first,
      );
    expect(missing(FLOW_KINDS, named('Giao đơn này', false), ['vi', 'en'], words)).toEqual([
      { kind: 'order', key: 'prepared', why: 'actTwice' },
    ]);
    expect(missing(FLOW_KINDS, named('Giao đơn này', true), ['vi', 'en'], words)).toEqual([]);
    expect(missing(FLOW_KINDS, named('Xác nhận đơn', true), ['vi', 'en'], words)).toEqual([
      { kind: 'order', key: 'prepared', why: 'actTwice' },
    ]);
    // once the confirm's own step names an act, credo's words are no longer shown there
    const renamed = setAct(
      FLOW_KINDS,
      named('Giao đơn này', false),
      'order',
      'confirmed',
      name('Chốt đơn'),
      credo,
    );
    expect(missing(FLOW_KINDS, renamed, ['vi', 'en'], words)).toEqual([]);
    // no words given: nothing of credo's is compared
    expect(missing(FLOW_KINDS, named('Giao đơn này', false))).toEqual([]);
  });

  it('status-colors#S9: the sends of a confirmed order and a led step’s default button count as shown, in the languages shown, for the order alone', () => {
    const page = {
      sends: (kind: string) =>
        kind === 'order'
          ? [
              { vi: 'Giao đơn này', en: 'Send this order' },
              { vi: 'Giao lại đơn này', en: 'Send this order again' },
              { vi: 'Giao phần còn lại', en: 'Send the rest' },
            ]
          : [],
      next: (word: string, language: string) =>
        `${language === 'vi' ? 'Chuyển sang' : 'Move to'} ${word}`,
    };
    const base = draftOf(DEMO_PREPARED);
    const onTheWay = at(base, 'on-the-way')!.word;
    const named = (act: { vi: string; en: string }, kind = 'order', key = 'prepared') =>
      setAct(FLOW_KINDS, base, kind, key, act, credo);
    const run = (draft: typeof base, languages: ('vi' | 'en')[] = ['vi', 'en']) =>
      missing(FLOW_KINDS, draft, languages, words, page);
    const twice = [{ kind: 'order', key: 'prepared', why: 'actTwice' }];
    expect(run(named(name('Giao lại đơn này')))).toEqual(twice);
    expect(run(named(name('giao phần còn lại')))).toEqual(twice);
    expect(run(named({ vi: 'Soạn', en: 'Send the rest' }), ['en'])).toEqual(twice);
    expect(run(named({ vi: 'Soạn', en: 'Send the rest' }), ['vi'])).toEqual([]);
    // a led step that names no act says “Chuyển sang” and its name
    expect(run(named(name(`Chuyển sang ${onTheWay.vi}`)))).toEqual(twice);
    expect(run(named({ vi: 'Soạn', en: `Move to ${onTheWay.en}` }), ['en'])).toEqual(twice);
    expect(run(named(name('Chuyển sang nơi khác')))).toEqual([]);
    // the same words on the delivery are another page's
    expect(
      run(setAct(FLOW_KINDS, base, 'request', 'picked-up', name('Giao lại đơn này'), credo)),
    ).toEqual([]);
    // no page words given: nothing of the page's is compared
    expect(missing(FLOW_KINDS, named(name('Giao lại đơn này')), ['vi', 'en'], words)).toEqual([]);
  });

  it('status-colors#S13: an act at a step no press lands on and no way leads to is read nowhere, and is never refused for being said twice', () => {
    const lone = setAct(
      FLOW_KINDS,
      setAct(FLOW_KINDS, draftOf(BARE_FLOW), 'request', 'waiting', name('Xong'), {
        vi: 'Chờ',
        en: 'Wait',
      }),
      'request',
      'delivered',
      name('Xong'),
      credo,
    );
    expect(missing(FLOW_KINDS, lone, ['vi', 'en'], words)).toEqual([]);
  });
});
