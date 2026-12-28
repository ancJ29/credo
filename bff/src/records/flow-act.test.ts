import {
  addDays,
  dayCode,
  DEFAULT_FLOW,
  type FlowRecord,
  newFiledId,
  recordKeys,
  REQUEST_NUMBERING,
  WRITES_PER_CALL,
} from '@credo/shared';
import { DEMO_ORDERS } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../../tests/memory-storage';
import { newId } from '../ids';
import { flowAct, madeDayBatches, stampOf } from './flow-act';
import { byItself } from './asked';
import { deliveriesOf } from './deliveries';
import { ordersOf } from './orders';
import { tenantStorage } from './records';
import { change, changeAll } from './whole';

const draft = DEMO_ORDERS.find(({ state }) => state === 'draft')!;
const STAMP = { by: { id: null, code: null, name: 'root' }, at: 1_000, day: draft.day };
const asRecord = (order: object) => order as FlowRecord;

/** A company holding the demo's draft order in its day's list. */
async function company() {
  const { storage } = memoryStorage();
  const asking = { storage: tenantStorage(storage, newId()), log: { info: () => undefined } };
  await change(asking, ordersOf(draft.day), () => ({ put: [draft], answer: null }));
  return asking;
}

describe('the parts that run a press through the flow engine', () => {
  it('own-statuses#4: an engine refusal is a 409 flow:<reason> naming the record, and nothing is written', async () => {
    const asking = await company();
    const act = flowAct(
      DEFAULT_FLOW,
      [{ kind: 'order', of: ordersOf(draft.day), pressed: draft.id }],
      // a send of an order that is a draft: the engine refuses its stage
      () => [{ kind: 'order', id: draft.id, button: 'send', next: asRecord(draft) }],
      STAMP,
      byItself(),
    );
    await expect(changeAll(asking, act.parts, act.fresh)).rejects.toMatchObject({
      status: 409,
      extra: { details: 'flow:stage', at: `order/${draft.id}` },
    });
  });

  it('own-statuses#4: a record the engine writes into a list the act did not name is a fault, never a lost write', async () => {
    const asking = await company();
    const stray = newFiledId('deliveries', '2026-01-05', 'abc');
    const act = flowAct(
      DEFAULT_FLOW,
      [{ kind: 'order', of: ordersOf(draft.day), pressed: draft.id }],
      () => [
        {
          kind: 'order',
          id: draft.id,
          button: 'confirm',
          next: asRecord(draft),
          made: [{ kind: 'request', record: { id: stray, state: 'waiting' } }],
        },
      ],
      STAMP,
      byItself(),
    );
    await expect(changeAll(asking, act.parts, act.fresh)).rejects.toThrow('no part of the write');
  });

  it('own-statuses#4: a press on a record linked to a list the act left out is a fault, never a link read as absent', async () => {
    const asking = await company();
    const sent = DEMO_ORDERS.find(({ request }) => request !== null)!;
    await change(asking, ordersOf(sent.day), () => ({ put: [sent], answer: null }));
    const act = flowAct(
      DEFAULT_FLOW,
      [{ kind: 'order', of: ordersOf(sent.day), pressed: sent.id }],
      () => [{ kind: 'order', id: sent.id, button: 'cancel', next: asRecord(sent) }],
      STAMP,
      byItself(),
    );
    await expect(changeAll(asking, act.parts, act.fresh)).rejects.toThrow(
      'linked to a list that is no part of the write',
    );
  });

  it('own-statuses#4: a press on a record no list holds is the engine’s refusal, never a fault of the link', async () => {
    const asking = await company();
    const act = flowAct(
      DEFAULT_FLOW,
      [{ kind: 'order', of: ordersOf(draft.day), pressed: draft.id }],
      () => [{ kind: 'order', id: 'nowhere', button: 'cancel', next: asRecord(draft) }],
      STAMP,
      byItself(),
    );
    await expect(changeAll(asking, act.parts, act.fresh)).rejects.toBeDefined();
  });
});

describe('a target that counts', () => {
  const code = (count: number) => dayCode(REQUEST_NUMBERING, draft.day, count);
  /** The draft confirmed with a request numbered `number`, the request's list counting as `counts` says. */
  async function confirmedWith(
    number: string,
    kept?: number,
    counts: string | undefined = 'deliveries',
  ) {
    const asking = await company();
    const key = recordKeys.tenant(asking.storage.tenantId).deliveries(draft.day);
    if (kept !== undefined) {
      await asking.storage.putRecord(key, { numbering: { deliveries: kept }, records: [] }, null);
    }
    const request = {
      id: newFiledId('deliveries', draft.day, newId()),
      number,
      state: 'waiting',
    };
    const act = flowAct(
      DEFAULT_FLOW,
      [
        { kind: 'request', of: deliveriesOf(draft.day), ...(counts ? { counts } : {}) },
        { kind: 'order', of: ordersOf(draft.day), pressed: draft.id },
      ],
      () => [
        {
          kind: 'order',
          id: draft.id,
          button: 'confirm',
          next: asRecord({ ...draft, state: 'confirmed' }),
          made: [{ kind: 'request', record: request }],
        },
      ],
      STAMP,
      byItself(),
    );
    await changeAll(asking, act.parts, act.fresh);
    return (await asking.storage.getRecord(key))!.data as { numbering?: Record<string, number> };
  }

  it('writes the list’s count as the highest number of the day the records it puts hold, in the same write', async () => {
    expect((await confirmedWith(code(3))).numbering).toEqual({ deliveries: 3 });
  });

  it('never lowers a count the list kept, and counts a record of another day or an old code as none', async () => {
    expect((await confirmedWith(code(3), 5)).numbering).toEqual({ deliveries: 5 });
    expect(
      (await confirmedWith(dayCode(REQUEST_NUMBERING, addDays(draft.day, -1), 9), 2)).numbering,
    ).toEqual({ deliveries: 2 });
    expect((await confirmedWith('GH-00041')).numbering).toEqual({ deliveries: 0 });
  });

  it('leaves the list’s count alone where the target does not count', async () => {
    expect((await confirmedWith(code(3), undefined, '')).numbering).toBeUndefined();
  });
});

describe('the stamp of a press', () => {
  it('own-stock#7: files the person with their id, code and name, and the root with none of the first two', () => {
    const permissions = {} as never;
    expect(
      stampOf({ name: 'Lan', root: false, permissions, employeeId: 'p1', code: 'EMP-2' }, 5, 0),
    ).toEqual({ by: { id: 'p1', code: 'EMP-2', name: 'Lan' }, at: 5, day: '1970-01-01' });
    expect(stampOf({ name: 'root', root: true, permissions }, 5, 86_400_000).by).toEqual({
      id: null,
      code: null,
      name: 'root',
    });
  });
});

describe('the made-days of an act in batches that fit one call of writes', () => {
  const day = (n: number) => `2026-01-${String(n).padStart(2, '0')}`;
  const days = (count: number, orderDays: (n: number) => string[]) =>
    Array.from({ length: count }, (_, n) => ({ madeDay: day(n + 1), orderDays: orderDays(n) }));

  it('keeps few days in one batch, and counts a day of orders shared by two made-days once', () => {
    expect(madeDayBatches([])).toEqual([]);
    expect(madeDayBatches(days(3, () => ['2026-02-01']))).toEqual([[day(1), day(2), day(3)]]);
  });

  it('cuts where the made-days, the orders days and the stock’s two lists pass what one call takes, never losing or twice naming a day', () => {
    // a made-day and its own order day: two lists each, and two more for the stock
    const batches = madeDayBatches(days(WRITES_PER_CALL, (n) => [`2026-03-${n}`]));

    expect(batches.length).toBeGreaterThan(1);
    expect(batches.flat()).toEqual(days(WRITES_PER_CALL, () => []).map(({ madeDay }) => madeDay));
    for (const batch of batches) expect(batch.length * 2 + 2).toBeLessThanOrEqual(WRITES_PER_CALL);
    expect(batches[0]).toHaveLength((WRITES_PER_CALL - 2) / 2);
  });

  it('gives a made-day that fills a batch alone a batch alone', () => {
    const wide = Array.from({ length: WRITES_PER_CALL }, (_, n) => `2026-04-${n}`);
    expect(
      madeDayBatches([
        { madeDay: day(1), orderDays: wide },
        { madeDay: day(2), orderDays: [] },
      ]),
    ).toEqual([[day(1)], [day(2)]]);
  });
});
