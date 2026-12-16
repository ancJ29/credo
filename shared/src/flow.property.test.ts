import { describe, expect, it } from 'vitest';
import { flowKey, run, statusOf } from './flow';
import { checkFlow, type FlowConfig, type FlowRecord } from './flow-config';
import { FLOW_KINDS } from './kinds';

/** A small seeded generator, so a counterexample is the same every run. */
function generator(seed: number) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    chance: (p: number) => next() < p,
    pick: <T>(of: T[]) => of[Math.floor(next() * of.length)],
  };
}
type Random = ReturnType<typeof generator>;

const word = (key: string) => ({ vi: key, en: key });

/** A random config over the two kinds that passes the check: statuses inside the stages where work goes
 * on, the rules the table allows (a rule into the stage the order stands in gets the moves it needs). */
function configOf(random: Random): FlowConfig {
  const stages = { order: ['draft', 'confirmed'], request: ['waiting'] };
  const statuses = {
    order: [] as FlowConfig['kinds'][string]['statuses'],
    request: [] as FlowConfig['kinds'][string]['statuses'],
  };
  const moves: Record<string, [string, string][]> = { order: [], request: [] };
  const keysIn = (kind: 'order' | 'request', stage: string) => [
    stage,
    ...statuses[kind].filter((one) => one.stage === stage).map(({ key }) => key),
  ];
  for (const kind of ['order', 'request'] as const) {
    for (const stage of stages[kind]) {
      for (let at = 0; at < (random.chance(0.6) ? random.pick([1, 2]) : 0); at += 1) {
        const key = `${stage}-${at}`;
        statuses[kind].push({ key, stage, word: word(key) });
        moves[kind].push([stage, key]);
      }
      for (const from of keysIn(kind, stage)) {
        for (const to of keysIn(kind, stage)) {
          if (
            from !== to &&
            random.chance(0.5) &&
            !moves[kind].some(([f, t]) => f === from && t === to)
          ) {
            moves[kind].push([from, to]);
          }
        }
      }
    }
  }
  const orderKeys = [...keysIn('order', 'confirmed')];
  const rules: FlowConfig['rules'] = [
    {
      key: 'r-delivered',
      when: { kind: 'request', status: 'delivered' },
      then: { link: 'order', status: 'fulfilled' },
    },
  ];
  const into = (target: string) => {
    for (const from of orderKeys) {
      if (from !== target && !moves.order.some(([f, t]) => f === from && t === target))
        moves.order.push([from, target]);
    }
  };
  for (const from of ['cancelled', ...keysIn('request', 'waiting')]) {
    if (random.chance(0.6)) {
      const target = random.pick(orderKeys);
      into(target);
      rules.push({
        key: `r-${from}`,
        when: { kind: 'request', status: from },
        then: { link: 'order', status: target },
      });
    }
  }
  if (random.chance(0.5)) {
    // the other way: an order under way puts its delivery under way
    const target = random.pick(keysIn('request', 'waiting'));
    for (const from of keysIn('request', 'waiting')) {
      if (from !== target && !moves.request.some(([f, t]) => f === from && t === target))
        moves.request.push([from, target]);
    }
    rules.push({
      key: 'r-push',
      when: { kind: 'order', status: random.pick(orderKeys) },
      then: { link: 'request', status: target },
    });
  }
  const config = {
    kinds: {
      order: { statuses: statuses.order, moves: moves.order },
      request: { statuses: statuses.request, moves: moves.request },
    },
    rules,
  };
  // a push the other rules answer is a loop: the check says so, and the push goes
  const checked = checkFlow(FLOW_KINDS, config);
  return 'problem' in checked && checked.problem === 'loop'
    ? { ...config, rules: rules.filter(({ key }) => key !== 'r-push') }
    : config;
}

type World = Map<string, { kind: string; record: FlowRecord }>;
const DAY = '2026-12-01';

/** The buttons, stood in by the test: each press a person may make now, with the record as the button leaves it. */
function presses(world: World, config: FlowConfig, random: Random, serial: { n: number }) {
  const all = [...world.values()];
  const orders = all.filter(({ kind }) => kind === 'order').map(({ record }) => record);
  const deliveries = all.filter(({ kind }) => kind === 'request').map(({ record }) => record);
  const made = (order: FlowRecord) => {
    serial.n += 1;
    const id = `D${serial.n}`;
    return {
      link: { id, day: DAY },
      made: [
        { kind: 'request', record: { id, state: 'waiting', order: { id: order.id }, day: DAY } },
      ],
    };
  };
  const options: (() => Parameters<typeof run>[3][number])[] = [];
  for (const order of orders) {
    const link = order.request as { id: string } | null;
    const delivered = link && world.get(flowKey('request', link.id))?.record.state === 'delivered';
    if (order.state === 'draft' || (order.state === 'confirmed' && link === null)) {
      options.push(() => {
        const { link: made_, made: records } = made(order);
        return {
          kind: 'order',
          id: order.id,
          button: order.state === 'draft' ? 'confirm' : 'send',
          next: { ...order, request: made_ },
          made: records,
        };
      });
    }
    if ((order.state === 'draft' || order.state === 'confirmed') && !delivered) {
      options.push(() => ({
        kind: 'order',
        id: order.id,
        button: 'cancel',
        next: { ...order, request: null },
      }));
    }
    const from = statusOf(FLOW_KINDS, config, 'order', order);
    for (const [f, to] of config.kinds.order.moves) {
      if (f === from) options.push(() => ({ kind: 'order', id: order.id, move: to }));
    }
  }
  for (const delivery of deliveries.filter(({ state }) => state === 'waiting')) {
    options.push(() => ({ kind: 'request', id: delivery.id, button: 'deliver', next: delivery }));
    options.push(() => ({ kind: 'request', id: delivery.id, button: 'cancel', next: delivery }));
    const from = statusOf(FLOW_KINDS, config, 'request', delivery);
    for (const [f, to] of config.kinds.request.moves) {
      if (f === from) options.push(() => ({ kind: 'request', id: delivery.id, move: to }));
    }
  }
  return options.length === 0 ? undefined : random.pick(options)();
}

/** What holds today, after every press. */
function problemsOf(world: World, config: FlowConfig): string[] {
  const found: string[] = [];
  const get = (kind: string, id: string) => world.get(flowKey(kind, id))?.record;
  for (const { kind, record } of world.values()) {
    const own = statusOf(FLOW_KINDS, config, kind, record);
    if (record.status !== undefined && record.status !== own)
      found.push(`${kind}/${record.id} holds a status that is not its stage's`);
    if (kind === 'order') {
      const link = record.request as { id: string } | null;
      const delivery = link && get('request', link.id);
      if (record.state === 'fulfilled' && delivery?.state !== 'delivered')
        found.push(`${record.id} fulfilled without a delivered delivery`);
      if (delivery?.state === 'delivered' && record.state !== 'fulfilled')
        found.push(`${record.id} not fulfilled though delivered`);
      if (
        link &&
        !['waiting', 'delivered'].includes(delivery?.state ?? '') &&
        record.state !== 'cancelled'
      )
        found.push(`${record.id} names a delivery that is gone`);
      if (record.state === 'cancelled' && delivery?.state === 'waiting')
        found.push(`${record.id} cancelled with a waiting delivery`);
    } else if (record.state !== 'cancelled') {
      const order = get('order', (record.order as { id: string }).id);
      const named = (order?.request as { id: string } | null)?.id === record.id;
      if (!named || !['confirmed', 'fulfilled'].includes(order?.state ?? ''))
        found.push(`${record.id} is not its order's`);
    }
  }
  return found;
}

describe('the flow engine under random configs and presses', () => {
  it("own-statuses#14: keeps what holds today after every press and refuses no person's press for a rule", () => {
    const random = generator(20261216);
    let pressed = 0;
    for (let at = 0; at < 300; at += 1) {
      const config = configOf(random);
      const checked = checkFlow(FLOW_KINDS, config);
      expect('flow' in checked, JSON.stringify(checked)).toBe(true);
      const world: World = new Map(
        [1, 2, 3, 4].map((n) => [
          flowKey('order', `O${n}`),
          { kind: 'order', record: { id: `O${n}`, state: 'draft', request: null } },
        ]),
      );
      const serial = { n: 0 };
      for (let step = 0; step < 40; step += 1) {
        const press = presses(world, config, random, serial);
        if (!press) {
          // everything is finished: a new order is drafted
          serial.n += 1;
          world.set(flowKey('order', `O${serial.n + 10}`), {
            kind: 'order',
            record: { id: `O${serial.n + 10}`, state: 'draft', request: null },
          });
          pressed += 1;
          continue;
        }
        const result = run(FLOW_KINDS, config, world, [press]);
        expect(result, JSON.stringify({ config, press })).toHaveProperty('writes');
        if ('refused' in result) throw new Error('refused');
        for (const { kind, record } of result.writes)
          world.set(flowKey(kind, record.id), { kind, record });
        pressed += 1;
        expect(problemsOf(world, config), JSON.stringify({ config, press })).toEqual([]);
      }
    }
    expect(pressed).toBe(300 * 40);
  });
});
