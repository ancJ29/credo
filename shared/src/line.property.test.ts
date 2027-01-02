import { describe, expect, it } from 'vitest';
import { DEMO_OWN_LINE, DEMO_PREPARED_LINE, DEMO_TURNS_LINE } from './demo';
import { flowKey, run, statusOf } from './flow';
import { checkFlow, type FlowConfig, type FlowRecord, LINE_STEPS_MAX } from './flow-config';
import { FLOW_KINDS } from './kinds';
import { givesNow } from './orders-flow';
import { checkLine, countSteps, DEFAULT_LINE, flowOfLine, type Line } from './line';
import { stepsAsked, stepsPassed, unaskedSteps } from './presses';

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

const look = (word: string) => ({ word: { vi: word, en: word } });

function lineOf(random: Random): Line {
  const steps = ['a', 'b', 'c'].slice(0, random.pick([0, 1, 2, 3])).map((key) => ({
    key,
    ...look(key),
    ...(random.chance(0.3) ? { aside: true as const, ask: look('ask').word } : {}),
  }));
  const main = ['confirmed', ...steps.filter((step) => !step.aside).map(({ key }) => key)];
  const left = random.chance(0.7)
    ? { note: look('left'), ...(random.chance(0.5) ? { order: look('gone') } : {}) }
    : undefined;
  const countable = steps.flatMap(({ key }) => (countSteps(steps, key) ? [key] : []));
  return {
    steps,
    ...(countable.length > 0 && random.chance(0.7) ? { count: random.pick(countable) } : {}),
    ...(random.chance(0.4) ? { giveFrom: random.pick(main) } : {}),
    ...(random.chance(0.4)
      ? { rest: random.pick(['confirmed', ...steps.map(({ key }) => key)]) }
      : {}),
    ...(random.chance(0.4) ? { parted: look('parted') } : {}),
    ...(random.chance(0.5) ? { given: { order: look('given') } } : {}),
    ...(left ? { left } : {}),
    ...(random.chance(0.7)
      ? {
          stock: {
            hold: random.pick([null, 'confirmed', ...steps.map(({ key }) => key)]),
            out: left ? random.pick(['left', 'delivered'] as const) : 'delivered',
          },
        }
      : {}),
  };
}

type World = Map<string, { kind: string; record: FlowRecord }>;
type Press = Parameters<typeof run>[3][number];

/** Every press a person may make now, each with the step it leaves the order at of its own, where it says. */
function options(world: World, config: FlowConfig, serial: { n: number }) {
  const order = world.get(flowKey('order', 'o'))!.record;
  const link = order.request as { id: string } | null;
  const at = statusOf(FLOW_KINDS, config, 'order', order);
  const found: { press: Press; own?: string; made?: true }[] = [];
  if (order.state === 'draft') {
    found.push({
      press: { kind: 'order', id: 'o', button: 'confirm', next: order },
      own: 'confirmed',
    });
  }
  if (order.state === 'confirmed') {
    for (const [from, to] of config.kinds.order.moves) {
      if (from === at) found.push({ press: { kind: 'order', id: 'o', move: to }, own: to });
    }
    if (link === null && givesNow(config, order)) {
      const id = `n${++serial.n}`;
      const given = config.kinds.order.given;
      const lines = [{ productId: 'p', quantity: 1 }];
      found.push({
        press: {
          kind: 'order',
          id: 'o',
          button: 'send',
          next: {
            ...order,
            request: {
              id,
              day: '2026-12-01',
              ...(at === 'confirmed' ? {} : { from: at }),
              ...(config.kinds.order.rest ? { after: config.kinds.order.rest } : {}),
              part: lines,
              ...(given ? { landed: true } : {}),
            },
          },
          made: [
            {
              kind: 'request',
              record: { id, state: 'waiting', order: { id: 'o' }, day: '2026-12-01', lines },
            },
          ],
          ...(given ? { status: given } : {}),
        },
        made: true,
      });
    }
  }
  const note = link && world.get(flowKey('request', link.id))?.record;
  if (note && note.state === 'waiting') {
    const where = statusOf(FLOW_KINDS, config, 'request', note);
    for (const [from, to] of config.kinds.request.moves) {
      if (from === where) found.push({ press: { kind: 'request', id: note.id, move: to } });
    }
    for (const button of ['deliver', 'cancel']) {
      found.push({ press: { kind: 'request', id: note.id, button, next: note } });
    }
  }
  return found;
}

describe('the flow of a random line under random presses', () => {
  it('refuses no press by a rule, never holds below zero, and a note gone leaves the order where it stood', () => {
    const random = generator(20261225);
    let cancelled = 0;
    for (let at = 0; at < 400; at += 1) {
      const line = lineOf(random);
      expect(checkLine(line), JSON.stringify(line)).toHaveProperty('line');
      const config = flowOfLine(line);
      expect(checkFlow(FLOW_KINDS, config), JSON.stringify(line)).toHaveProperty('flow');
      const world: World = new Map([
        [
          flowKey('order', 'o'),
          {
            kind: 'order',
            record: {
              id: 'o',
              state: 'draft',
              request: null,
              lines: [{ productId: 'p', quantity: 40 }],
            },
          },
        ],
      ]);
      const serial = { n: 0 };
      let own = 'confirmed';
      let held = 0;
      const trail: string[] = [];
      for (let step = 0; step < 30; step += 1) {
        const found = options(world, config, serial);
        if (found.length === 0) break;
        const chosen = random.pick(found);
        const result = run(FLOW_KINDS, config, world, [chosen.press]);
        trail.push(JSON.stringify(chosen.press));
        const label = `${JSON.stringify(line)}\n${trail.join('\n')}`;
        expect(result, label).toHaveProperty('writes');
        if ('refused' in result) throw new Error('refused');
        for (const { kind, record } of result.writes)
          world.set(flowKey(kind, record.id), { kind, record });
        for (const { items } of result.goods) {
          for (const item of items) held += item.held;
        }
        expect(held, label).toBeGreaterThanOrEqual(0);
        own = chosen.own ?? own;
        const order = world.get(flowKey('order', 'o'))!.record;
        // a part delivered sends what is left where the line says
        if ('button' in chosen.press && chosen.press.button === 'deliver') {
          own = config.kinds.order.rest ?? own;
        }
        // with no note on it, a confirmed order reads its own step: cancelled, or a part delivered
        if (order.state === 'confirmed' && order.request === null) {
          expect(statusOf(FLOW_KINDS, config, 'order', order), label).toBe(own);
          if ('button' in chosen.press && chosen.press.button === 'cancel') cancelled += 1;
        }
      }
    }
    expect(cancelled).toBeGreaterThan(100);
  }, 30_000);
});

/** A line as an owner may leave it after edits: any of three steps in any order, the order's names, the leaving
 * and both stock choices changed. */
function editedOf(random: Random): Line {
  const steps = ['a', 'b', 'c']
    .filter(() => random.chance(0.6))
    .map((key) => ({ key, ...look(key) }));
  if (random.chance(0.5)) steps.reverse();
  const left = random.chance(0.6)
    ? { note: look('left'), ...(random.chance(0.5) ? { order: look('gone') } : {}) }
    : undefined;
  return {
    steps,
    ...(random.chance(0.5) ? { given: { order: look('given') } } : {}),
    ...(left ? { left } : {}),
    ...(random.chance(0.8)
      ? {
          stock: {
            hold: random.pick(['confirmed', 'confirmed', ...steps.map(({ key }) => key)]),
            out: left ? random.pick(['left', 'delivered'] as const) : 'delivered',
          },
        }
      : {}),
  };
}

describe('the line edited under an open order', () => {
  it('refuses no press, keeps a part’s rest held, and a note cancelled leaves the order at the step it read', () => {
    const random = generator(20261226);
    let kept = 0;
    let rests = 0;
    for (let at = 0; at < 300; at += 1) {
      let line = editedOf(random);
      const world: World = new Map([
        [
          flowKey('order', 'o'),
          {
            kind: 'order',
            record: {
              id: 'o',
              state: 'draft',
              request: null,
              lines: [{ productId: 'p', quantity: 40 }],
            },
          },
        ],
      ]);
      const serial = { n: 0 };
      let held = 0;
      const trail = [JSON.stringify(line)];
      for (let step = 0; step < 24; step += 1) {
        if (random.chance(0.25)) {
          line = editedOf(random);
          trail.push(JSON.stringify(line));
        }
        const config = flowOfLine(line);
        const found = options(world, config, serial);
        if (found.length === 0) break;
        const { press } = random.pick(found);
        const before = world.get(flowKey('order', 'o'))!.record;
        const read = statusOf(FLOW_KINDS, config, 'order', before);
        const result = run(FLOW_KINDS, config, world, [press]);
        trail.push(JSON.stringify(press));
        const label = trail.join('\n');
        if ('refused' in result) throw new Error(`${result.refused.reason}\n${label}`);
        for (const { kind, record } of result.writes)
          world.set(flowKey(kind, record.id), { kind, record });
        for (const { items } of result.goods) {
          for (const item of items) held += item.held;
        }
        expect(held, label).toBeGreaterThanOrEqual(0);
        const order = world.get(flowKey('order', 'o'))!.record;
        if (order.state === 'fulfilled') expect(held, label).toBe(0);
        const cancels = 'button' in press && press.kind === 'request' && press.button === 'cancel';
        if (cancels && read !== 'given' && read !== 'left') {
          expect(statusOf(FLOW_KINDS, config, 'order', order), label).toBe(read);
          kept += 1;
        }
        const waits = order.request as { part?: unknown } | null;
        const wrote = result.writes.some(({ kind }) => kind === 'order');
        if (
          wrote &&
          order.state === 'confirmed' &&
          waits?.part &&
          line.stock?.hold === 'confirmed'
        ) {
          expect(order.restGoods, label).toBe('held');
          rests += 1;
        }
      }
    }
    expect(Math.min(kept, rests)).toBeGreaterThan(50);
  }, 30_000);
});

describe('a line that is refused', () => {
  const steps = [{ key: 'a', ...look('a') }];

  it('says which of the four it is, and where', () => {
    expect(checkLine({ steps: 'none' })).toEqual({ problem: 'shape', at: 'steps' });
    expect(checkLine({ steps: [...steps, ...steps] })).toEqual({ problem: 'key', at: 'a' });
    expect(checkLine({ steps: [{ key: 'left', ...look('a') }] })).toEqual({
      problem: 'key',
      at: 'left',
    });
    expect(checkLine({ steps, stock: { hold: 'b', out: 'delivered' } })).toEqual({
      problem: 'hold',
      at: 'b',
    });
    expect(checkLine({ steps, stock: { hold: 'a', out: 'left' } })).toEqual({
      problem: 'out',
      at: 'left',
    });
  });
});

describe('the line of a shop that records the goods leaving', () => {
  const flow = flowOfLine({
    steps: [{ key: 'a', ...look('a') }],
    given: { order: look('given') },
    left: { note: look('left'), order: look('gone') },
  });

  it('asks the note’s list of a carrier’s send and of the order’s step "left"', () => {
    expect(stepsAsked(flow, { press: 'outside', how: 'carrier' })).toEqual(['request/left']);
    expect(unaskedSteps(flow)).toEqual(new Set(['order/given', 'order/left']));
    const at = { id: 'o', state: 'confirmed' };
    expect(stepsPassed(flow, { press: 'outside', how: 'carrier' }, at)).toEqual(['order/a']);
    // the office's move of a note to "left" takes the order along, past its steps
    const note = { id: 'n', state: 'waiting' };
    expect(stepsPassed(flow, { press: 'move', kind: 'request', to: 'left' }, at, note)).toEqual([
      'order/a',
      'request/waiting',
      'request/left',
    ]);
  });

  it('names the give’s button by the note’s word for it, where the order has none', () => {
    const named = flowOfLine({
      steps: [],
      given: {
        order: look('given'),
        note: { ...look('waiting'), act: { vi: 'Giao', en: 'Give' } },
      },
    });
    expect(named.kinds.order.statuses).toContainEqual(
      expect.objectContaining({ key: 'given', act: { vi: 'Giao', en: 'Give' } }),
    );
  });

  it('brings an order back to the stage’s own where the step it stood at was taken off', () => {
    const world: World = new Map([
      [
        flowKey('order', 'o'),
        {
          kind: 'order',
          record: {
            id: 'o',
            state: 'confirmed',
            status: 'left',
            request: { id: 'n', day: '2026-12-01', from: 'gone' },
            lines: [{ productId: 'p', quantity: 1 }],
          },
        },
      ],
      [
        flowKey('request', 'n'),
        { kind: 'request', record: { id: 'n', state: 'waiting', order: { id: 'o' }, lines: [] } },
      ],
    ]);
    const note = world.get(flowKey('request', 'n'))!.record;
    const result = run(FLOW_KINDS, flow, world, [
      { kind: 'request', id: 'n', button: 'cancel', next: note },
    ]);
    expect(result).toMatchObject({
      moved: [{ kind: 'order', from: 'left', to: 'confirmed', rule: 'cancelled-frees' }],
    });
  });
});

describe('the config a line makes', () => {
  it('passes the check of configs, its delivery steps reached by credo’s rules alone', () => {
    for (const line of [DEFAULT_LINE, DEMO_PREPARED_LINE, DEMO_OWN_LINE, DEMO_TURNS_LINE]) {
      expect(checkFlow(FLOW_KINDS, flowOfLine(line))).toHaveProperty('flow');
    }
  });

  it('passes the check for the longest line a shop may save, every other step given a look', () => {
    const line: Line = {
      draft: look('draft'),
      confirmed: look('confirmed'),
      steps: Array.from({ length: LINE_STEPS_MAX }, (_, at) => ({
        key: `s${at}`,
        ...look(`s${at}`),
      })),
      given: { note: look('waiting'), order: look('given') },
      left: { note: look('left'), order: look('gone') },
      delivered: { note: look('delivered'), order: look('done') },
      cancelled: { note: look('cancelled'), order: look('dropped') },
      stock: { hold: 'confirmed', out: 'left' },
    };
    expect(checkLine(line)).toHaveProperty('line');
    expect(checkFlow(FLOW_KINDS, flowOfLine(line))).toHaveProperty('flow');
  });
});
