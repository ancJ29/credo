import {
  addDays,
  type CopiesReply,
  dayCopy,
  type DeliveryRequest,
  HELD_COPIES_MAX,
  type HeldCopies,
  madeDaysFor,
  madeOn,
  numberOrder,
} from '@credo/shared';
import { DEMO_DELIVERIES } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { dueOn } from './due';

const USER = { name: 'Mai', root: true, permissions: {} } as CopiesReply['user'];

/** A back end holding these requests, each in the list of the day its id says: it answers the lists asked for
 * that it holds, and records how many names each ask carried. */
function holding(requests: readonly DeliveryRequest[], over: Partial<CopiesReply> = {}) {
  const asks: number[] = [];
  const ask = (held: HeldCopies): Promise<CopiesReply> => {
    asks.push(Object.keys(held).length);
    const moved: CopiesReply['moved'] = {};
    for (const name of Object.keys(held) as (keyof HeldCopies)[]) {
      const records = requests
        .filter((one) => dayCopy('deliveries', madeOn(one.id)!) === name)
        .map((record) => ({ v: 'v', record }));
      if (records.length > 0) moved[name] = { version: 'v', data: { records } };
    }
    return Promise.resolve({ moved, left: [], failed: [], user: USER, ...over });
  };
  return { ask, asks };
}

describe('the delivery requests for a delivery day, read from the lists they were made in', () => {
  const [first] = DEMO_DELIVERIES;
  const day = first.day;

  it('asks the 90 made-days a day may hold, at most as many at once as one call names, and gives those for the day by their numbers, from every list', async () => {
    const earlier = { ...DEMO_DELIVERIES.find((one) => madeOn(one.id) !== day)!, day };
    const { ask, asks } = holding([
      first,
      earlier,
      { ...first, number: 'GH-261218-000', day: addDays(day, 1) },
    ]);

    const found = await dueOn(ask, day);

    expect(found.map(({ record }) => record.id).sort()).toEqual([first.id, earlier.id].sort());
    expect(found.map(({ record }) => record.number)).toEqual(
      found.map(({ record }) => record.number).sort(numberOrder),
    );
    expect(asks.reduce((sum, count) => sum + count, 0)).toBe(
      madeDaysFor(day, addDays(day, 29)).length,
    );
    expect(asks.every((count) => count <= HELD_COPIES_MAX)).toBe(true);
    expect(asks).toHaveLength(2);
  });

  it('is an error where the answer leaves a list out or one could not be read: a day is never drawn short', async () => {
    const name = dayCopy('deliveries', madeOn(first.id)!);
    await expect(dueOn(holding([first], { left: [name] }).ask, day)).rejects.toThrow(
      /not all read/,
    );
    await expect(dueOn(holding([first], { failed: [name] }).ask, day)).rejects.toThrow(
      /not all read/,
    );
  });
});
