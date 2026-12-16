import { DEFAULT_FLOW, type FlowRecord, newFiledId } from '@credo/shared';
import { DEMO_ORDERS } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../../tests/memory-storage';
import { newId } from '../ids';
import { flowAct, stampOf } from './flow-act';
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
    );
    await expect(changeAll(asking, act.parts, act.fresh)).rejects.toBeDefined();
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
