import { type Line, newFiledId, type OrderDoc } from '@credo/shared';
import {
  DEMO_CUSTOMERS,
  DEMO_EMPLOYEES,
  DEMO_PRODUCTS,
  DEMO_TODAY,
  demoId,
} from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { ApiError } from './api';
import { createFakeApi, parseCue } from './fake';

const look = (word: string) => ({ word: { vi: word, en: word } });
const LINE: Line = {
  steps: [
    { key: 'found', ...look('found') },
    { key: 'short', aside: true, ...look('short') },
    { key: 'counted', ...look('counted') },
    { key: 'awaited', aside: true, ...look('awaited') },
  ],
  rest: 'awaited',
  count: 'found',
};
const ROOT = 'fake.session';
const OFFICE = `fake.session.${DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0001')!.id}`;
const cement = DEMO_PRODUCTS[0].id;
const one = (quantity: number) => [{ productId: cement, quantity }];

const memory = () => {
  const kept = new Map<string, string>();
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
};

const done = async (answer: Promise<{ kind: string; doc?: unknown }>) => {
  const reply = await answer;
  expect(reply.kind).toBe('done');
  return reply.doc as OrderDoc;
};
const status = async (answer: Promise<unknown>) =>
  await answer.then(
    (reply) => (reply as { kind: string }).kind,
    (error: unknown) => (error as ApiError).status,
  );

let made = 0;
async function shop(line: Line = LINE, cue: string | null = null) {
  const storage = memory();
  let held = ROOT;
  const device = { authId: () => held, operatorAuthId: () => null };
  const as = (handle: string) => (held = handle);
  const api = createFakeApi({ device, cue: cue === null ? null : parseCue(cue), storage });
  const save = async (next: Line) => {
    const { version } = await api.getFlowSetup();
    await api.saveFlowSetup({ line: next, version });
  };
  await save(line);
  /** A confirmed order of 5 cement at the counting step. */
  const found = async () => {
    const draft = await done(
      api.createOrder({
        id: newFiledId('orders', DEMO_TODAY, demoId(800 + (made += 1))),
        customerId: DEMO_CUSTOMERS[0].id,
        lines: one(5),
        extra: {},
      }),
    );
    const id = draft.record.id;
    const confirmed = await done(api.confirmOrder(id, { version: draft.v }));
    const moved = await done(api.moveOrderStatus(id, { version: confirmed.v, status: 'found' }));
    return { id, v: moved.v };
  };
  return { api, as, save, found };
}

describe('the fake Api’s count', () => {
  it('counts, refuses the move by hand, gives what is there and counts the rest anew', async () => {
    const { api, as, found } = await shop();
    const order = await found();
    expect(
      await status(api.moveOrderStatus(order.id, { version: order.v, status: 'counted' })),
    ).toBe(409);
    expect(await status(api.countOrder(order.id, { version: order.v, short: [{} as never] }))).toBe(
      400,
    );
    expect(await status(api.countOrder(order.id, { version: order.v, short: one(6) }))).toBe(400);
    const counted = await done(api.countOrder(order.id, { version: order.v, short: one(2) }));
    expect(counted.record).toMatchObject({ status: 'short', count: { short: one(2) } });
    expect((await done(api.countOrder(order.id, { version: order.v, short: one(2) }))).v).toBe(
      counted.v,
    );
    expect(await status(api.countOrder(order.id, { version: order.v, short: one(1) }))).toBe(
      'conflict',
    );
    expect(
      await status(api.answerShort(order.id, { version: counted.v, answer: 'x' as never })),
    ).toBe(400);
    const answered = await done(api.answerShort(order.id, { version: counted.v, answer: 'part' }));
    expect(answered.record).toMatchObject({ status: 'counted', count: { answer: 'part' } });
    expect((await done(api.answerShort(order.id, { version: counted.v, answer: 'part' }))).v).toBe(
      answered.v,
    );
    expect(await status(api.answerShort(order.id, { version: counted.v, answer: 'wait' }))).toBe(
      'conflict',
    );
    const lines = await api.orderHistory(order.id);
    expect(lines.lines.map(({ action }) => action)).toEqual(
      expect.arrayContaining(['order.count', 'order.short']),
    );
    // past the counting step there is nothing to count
    expect(await status(api.countOrder(order.id, { version: answered.v, short: [] }))).toBe(
      'conflict',
    );
    const back = await done(
      api.moveOrderStatus(order.id, { version: answered.v, status: 'found' }),
    );
    expect(back.record).not.toHaveProperty('count');
    as(OFFICE);
    const theirs = await done(api.countOrder(order.id, { version: back.v, short: [] }));
    expect(theirs.record.count!.by.id).not.toBeNull();
  });

  it('waits, goes without the rest, and drops the count on a correction of the goods and a reopen', async () => {
    const { api, found } = await shop();
    const order = await found();
    const counted = await done(api.countOrder(order.id, { version: order.v, short: one(2) }));
    const waiting = await done(api.answerShort(order.id, { version: counted.v, answer: 'wait' }));
    expect(waiting.record.status).toBe('awaited');
    const without = await done(api.answerShort(order.id, { version: waiting.v, answer: 'drop' }));
    expect(without.record).toMatchObject({ status: 'counted', givenUp: [{ quantity: 2 }] });
    expect(without.record.lines[0].quantity).toBe(3);
    expect(await status(api.answerShort(order.id, { version: without.v, answer: 'part' }))).toBe(
      'conflict',
    );
    const correct = (version: string, quantity: number, note: string) =>
      done(api.correctOrder(order.id, { version, lines: one(quantity), note }));
    const other = await found();
    const short = await done(api.countOrder(other.id, { version: other.v, short: one(1) }));
    const noted = await done(
      api.correctOrder(other.id, { version: short.v, lines: one(5), note: 'Gọi' }),
    );
    expect(noted.record.count).toBeDefined();
    const changed = await done(api.correctOrder(other.id, { version: noted.v, lines: one(4) }));
    expect(changed.record).not.toHaveProperty('count');
    const noted2 = await correct(without.v, 3, 'Gọi');
    expect(noted2.record.givenUp).toHaveLength(1);
    const draft = await done(api.reopenOrder(order.id, { version: noted2.v }));
    expect(draft.record).not.toHaveProperty('givenUp');
  });

  it('refuses to hand over outside while something is short, and does once the order goes without it', async () => {
    const { api, found } = await shop();
    for (const outside of [
      { how: 'counter' as const },
      { how: 'carrier' as const, carrier: 'Xe' },
    ]) {
      const order = await found();
      const counted = await done(api.countOrder(order.id, { version: order.v, short: one(2) }));
      const part = await done(api.answerShort(order.id, { version: counted.v, answer: 'part' }));
      expect(await status(api.sendOrderOutside(order.id, { version: part.v, outside }))).toBe(
        'conflict',
      );
      const lowered = await done(api.answerShort(order.id, { version: part.v, answer: 'drop' }));
      const sent = await done(api.sendOrderOutside(order.id, { version: lowered.v, outside }));
      expect(sent.record.outside).toEqual(outside);
    }
  });

  it('refuses a count where nothing is counted, and an answer the line has no step for', async () => {
    const { rest: _rest, ...noRest } = LINE;
    const { api, save, found } = await shop(noRest);
    const order = await found();
    const counted = await done(api.countOrder(order.id, { version: order.v, short: [] }));
    expect(counted.record.status).toBe('counted');
    expect(await status(api.answerShort(order.id, { version: counted.v, answer: 'wait' }))).toBe(
      'conflict',
    );
    const { count: _count, ...uncounting } = LINE;
    await save(uncounting);
    expect(await status(api.countOrder(order.id, { version: counted.v, short: [] }))).toBe(
      'conflict',
    );
    expect(await status(api.answerShort(order.id, { version: counted.v, answer: 'part' }))).toBe(
      'conflict',
    );
  });

  it('meets a press cued to conflict with the order as it stands', async () => {
    for (const call of ['countOrder', 'answerShort'] as const) {
      const { api, found } = await shop(LINE, `${call}:409`);
      const order = await found();
      expect(
        await status(
          call === 'countOrder'
            ? api.countOrder(order.id, { version: order.v, short: [] })
            : api.answerShort(order.id, { version: order.v, answer: 'part' }),
        ),
      ).toBe('conflict');
    }
  });
});
