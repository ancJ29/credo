import { describe, expect, it } from 'vitest';
import { ROOT_ACTOR, type ReadEntry } from './activity';
import {
  deliveryActsOf,
  deliveryIdsOf,
  orderHistoryReplySchema,
  orderActOf,
  orderActsOf,
  ruleActsOf,
} from './order-history';
import { orderRoutes } from './wire';

let counter = 0;
function entry(over: Partial<ReadEntry> & { memo?: unknown } = {}): ReadEntry {
  counter += 1;
  return {
    id: `e${counter}`,
    clientId: 'c1',
    actorId: 'employee.p1',
    action: 'order.create',
    targetId: 'o1',
    memo: { by: 'Tuấn', before: null, after: { number: 'DH-1' }, outcome: 'saved' },
    createdAt: '2026-12-13T09:00:00.000Z',
    ...over,
  };
}

const given = (action: 'order.confirm' | 'order.send', driver: string, request = 'd1') =>
  entry({
    action,
    memo: {
      by: 'Tuấn',
      before: null,
      after: { request: { id: request, driver: { id: 'x', name: driver } }, total: 5 },
      outcome: 'saved',
    },
  });

describe('An order’s history route', () => {
  it('is the order’s own, then history', () => {
    expect(orderRoutes.history('abc')).toBe('/api/orders/abc/history');
  });
});

describe('A count and the answer to a shortage', () => {
  const after = (more: object) => ({ by: 'Tuấn', before: null, after: more, outcome: 'saved' });

  it('names the step the count came to and the answer, never a quantity, and no line without them', () => {
    const count = { short: [{ productId: 'p', quantity: 8 }], answer: 'drop' };
    const counted = orderActOf(
      entry({ action: 'order.count', memo: after({ state: 'confirmed', status: 'short' }) }),
    );
    expect(counted).toMatchObject({ action: 'order.count', status: 'short' });
    const answered = orderActOf(entry({ action: 'order.short', memo: after({ count }) }));
    expect(answered).toMatchObject({ action: 'order.short', answer: 'drop' });
    expect(JSON.stringify(answered)).not.toContain('quantity');
    expect(orderActOf(entry({ action: 'order.count', memo: after({}) }))).toBeNull();
    expect(orderActOf(entry({ action: 'order.short', memo: after({}) }))).toBeNull();
  });
});

describe('One entry of an order or its delivery is one line of who did what', () => {
  it('names the act, when and who, and for a given order to whom, never a value', () => {
    const made = entry();
    expect(orderActOf(made)).toEqual({
      id: made.id,
      action: 'order.create',
      at: '2026-12-13T09:00:00.000Z',
      by: 'Tuấn',
      byId: 'p1',
    });
    expect(orderActOf(given('order.confirm', 'Bình'))).toMatchObject({ to: 'Bình' });
    expect(orderActOf(given('order.send', 'Cường'))).toMatchObject({
      action: 'order.send',
      to: 'Cường',
    });
    expect(JSON.stringify(orderActOf(given('order.confirm', 'Bình')))).not.toContain('total');
  });

  it('names a memo’s delete alone, never its writing', () => {
    expect(orderActOf(entry({ action: 'order.memo' }))).toBeNull();
    expect(orderActOf(entry({ action: 'order.memoDelete' }))).toMatchObject({
      action: 'order.memoDelete',
      by: 'Tuấn',
    });
  });

  it('gives a delivery’s move the day it was moved to, and none for a move whose memo holds no day', () => {
    const moved = entry({
      action: 'delivery.day',
      memo: {
        by: 'Tuấn',
        before: { number: 'GH-1', day: '2026-12-13' },
        after: { number: 'GH-1', day: '2026-12-16' },
        outcome: 'saved',
      },
    });
    expect(orderActOf(moved)).toEqual({
      id: moved.id,
      action: 'delivery.day',
      at: '2026-12-13T09:00:00.000Z',
      by: 'Tuấn',
      byId: 'p1',
      delivery: 'o1',
      day: '2026-12-16',
    });
    expect(orderActOf(entry({ action: 'delivery.day' }))).toBeNull();
  });

  it('gives a change of driver the new driver’s name and id, and none for a memo with no driver', () => {
    const changed = entry({
      action: 'delivery.driver',
      memo: {
        by: 'Tuấn',
        before: { driver: { id: 'x', name: 'Bình' } },
        after: { driver: { id: 'y', name: 'Cường' } },
        outcome: 'saved',
      },
    });
    expect(orderActOf(changed)).toEqual({
      id: changed.id,
      action: 'delivery.driver',
      at: '2026-12-13T09:00:00.000Z',
      by: 'Tuấn',
      byId: 'p1',
      delivery: 'o1',
      to: 'Cường',
      toId: 'y',
    });
    expect(orderActOf(entry({ action: 'delivery.driver' }))).toBeNull();
  });

  it('gives the id of the person who did it, and of the driver given; an entry that kept no driver’s id names the driver alone', () => {
    const made = given('order.send', 'Cường');
    expect(orderActOf(made)).toMatchObject({ by: 'Tuấn', byId: 'p1', to: 'Cường', toId: 'x' });
    const old = orderActOf(
      entry({
        action: 'order.confirm',
        memo: { by: 'Tuấn', after: { request: { id: 'd1', driver: { name: 'Bình' } } } },
      }),
    );
    expect(old).toMatchObject({ to: 'Bình' });
    expect(old).not.toHaveProperty('toId');
  });

  it('gives no id for the account’s owner with no person, whose name is withheld too, nor for an operator or an actor that names nobody, on a press’s line and a rule’s', () => {
    const moved = [{ kind: 'order', to: 'left', rule: 'on-its-way' }];
    for (const actorId of [ROOT_ACTOR, 'operator.o1', 'employee.']) {
      const one = entry({ actorId, memo: { by: 'Tuấn', after: {}, moved } });
      for (const line of [orderActOf(one), ...ruleActsOf(one)]) {
        expect(line, actorId).not.toHaveProperty('byId');
        expect(line?.by).toBe(actorId === ROOT_ACTOR ? null : 'Tuấn');
      }
    }
    const [ruled] = ruleActsOf(entry({ memo: { by: 'Tuấn', after: {}, moved } }));
    expect(ruled).toMatchObject({ by: 'Tuấn', byId: 'p1' });
  });

  it('gives the change of a delivery’s memo for its driver a line with who made it, and nothing of its words', () => {
    const changed = entry({
      action: 'delivery.driverNote',
      memo: { by: 'Tuấn', before: { number: 'GH-1' }, after: { number: 'GH-1' }, outcome: 'saved' },
    });
    expect(orderActOf(changed)).toEqual({
      id: changed.id,
      action: 'delivery.driverNote',
      at: '2026-12-13T09:00:00.000Z',
      by: 'Tuấn',
      byId: 'p1',
      delivery: 'o1',
    });
  });

  it('order-correct#6: a correction is a line of the order’s history, with who made it', () => {
    const corrected = entry({
      action: 'order.correct',
      memo: { by: 'Tuấn', before: null, after: { state: 'confirmed' }, outcome: 'saved' },
    });
    expect(orderActOf(corrected)).toEqual({
      id: corrected.id,
      action: 'order.correct',
      at: '2026-12-13T09:00:00.000Z',
      by: 'Tuấn',
      byId: 'p1',
    });
  });

  it('customer-return: a customer’s return is a line of the order, by whoever recorded it', () => {
    const back = entry({
      action: 'order.return',
      memo: { by: 'Tuấn', before: null, after: { state: 'fulfilled' }, outcome: 'saved' },
    });
    expect(orderActOf(back)).toMatchObject({ action: 'order.return', by: 'Tuấn' });
  });

  it('own-statuses#8: a move to another status names the status the record stands at after it', () => {
    const own = entry({
      action: 'order.status',
      memo: {
        by: 'Tuấn',
        before: null,
        after: { state: 'confirmed', status: 'on-the-way' },
        outcome: 'saved',
      },
    });
    expect(orderActOf(own)).toMatchObject({ action: 'order.status', status: 'on-the-way' });
    const back = entry({
      action: 'delivery.status',
      memo: { by: 'Tuấn', before: null, after: { state: 'waiting' }, outcome: 'saved' },
    });
    expect(orderActOf(back)).toMatchObject({ action: 'delivery.status', status: 'waiting' });
    expect(
      orderActOf(entry({ action: 'order.status', memo: { by: 'Tuấn', after: 3 } })),
    ).toBeNull();
  });

  it('own-statuses#15: a press’s rule gives a line for the order it moved, in the press’s person and time, and one for the delivery it moved too, saying which kind, and none for what the kind’s own code moved', () => {
    const press = entry({
      action: 'delivery.deliver',
      memo: {
        by: 'Tuấn',
        before: null,
        after: { state: 'delivered' },
        outcome: 'saved',
        moved: [
          {
            kind: 'order',
            id: 'o1',
            from: 'confirmed',
            to: 'fulfilled',
            rule: 'delivered-fulfils',
          },
          { kind: 'request', id: 'd2', from: 'waiting', to: 'cancelled', rule: 'x' },
          { kind: 'order', id: 'o2', from: 'draft', to: 'cancelled', rule: null },
        ],
        passed: [],
      },
    });
    expect(ruleActsOf(press)).toEqual([
      {
        id: `${press.id}:delivered-fulfils`,
        action: 'delivery.deliver',
        at: '2026-12-13T09:00:00.000Z',
        by: 'Tuấn',
        byId: 'p1',
        ruled: { status: 'fulfilled', rule: 'delivered-fulfils', kind: 'order' },
      },
      {
        id: `${press.id}:x`,
        action: 'delivery.deliver',
        at: '2026-12-13T09:00:00.000Z',
        by: 'Tuấn',
        byId: 'p1',
        ruled: { status: 'cancelled', rule: 'x', kind: 'request' },
        delivery: press.targetId,
      },
    ]);
    expect(orderActsOf([press]).map((line) => line.ruled?.rule ?? line.action)).toEqual([
      'delivered-fulfils',
      'x',
      'delivery.deliver',
    ]);
    expect(ruleActsOf({ ...press, actorId: ROOT_ACTOR })[0].by).toBeNull();
    expect(ruleActsOf(entry({ action: 'order.create' }))).toEqual([]);
    expect(ruleActsOf(entry({ action: 'customer.save' }))).toEqual([]);
    expect(ruleActsOf(entry({ memo: 'x' }))).toEqual([]);
  });

  it('words-details#23: a delivery cancelled as a day was closed says so, and one cancelled by hand does not', () => {
    const cancel = (memo: object) =>
      entry({
        action: 'delivery.cancel',
        targetId: 'd1',
        memo: { by: 'Tuấn', before: null, after: { number: 'GH-1' }, outcome: 'saved', ...memo },
      });
    expect(orderActOf(cancel({ byClose: true }))).toMatchObject({
      action: 'delivery.cancel',
      byClose: true,
    });
    expect(orderActOf(cancel({}))).not.toHaveProperty('byClose');
    // the order it freed by a rule is a line of its own, in the closer’s name
    const closed = cancel({
      byClose: true,
      moved: [{ kind: 'order', id: 'o1', from: 'prepared', to: 'confirmed', rule: 'back' }],
      passed: [],
    });
    expect(orderActsOf([closed]).map((line) => line.ruled?.rule ?? line.action)).toEqual([
      'back',
      'delivery.cancel',
    ]);
  });

  it('a delivery’s line says which delivery it is and whether its own driver did it; an order’s line says neither', () => {
    const cancel = (over: Partial<ReadEntry>, after: object, action = 'delivery.cancel') =>
      orderActOf(
        entry({
          action,
          targetId: 'd1',
          memo: { by: 'Tuấn', before: null, after, outcome: 'saved' },
          ...over,
        }),
      );
    const driven = { driver: { id: 'p1' } };

    expect(cancel({ actorId: 'employee.p1' }, driven)).toMatchObject({
      delivery: 'd1',
      byDriver: true,
    });
    const office = cancel({ actorId: 'employee.p2' }, driven);
    expect(office).toMatchObject({ delivery: 'd1' });
    expect(office).not.toHaveProperty('byDriver');
    expect(cancel({ actorId: ROOT_ACTOR }, driven)).not.toHaveProperty('byDriver');
    expect(cancel({ actorId: 'employee.p1' }, { number: 'GH-1' })).not.toHaveProperty('byDriver');
    expect(cancel({ targetId: null }, driven)).not.toHaveProperty('delivery');
    const order = cancel({ actorId: 'employee.p1' }, driven, 'order.cancel');
    expect(order).not.toHaveProperty('delivery');
    expect(order).not.toHaveProperty('byDriver');
  });

  it('a change of driver to oneself is not the driver’s own act', () => {
    const line = orderActOf(
      entry({
        actorId: 'employee.p1',
        action: 'delivery.driver',
        targetId: 'd1',
        memo: {
          by: 'Tuấn',
          before: null,
          after: { driver: { id: 'p1', name: 'Tuấn' } },
          outcome: 'saved',
        },
      }),
    );
    expect(line).toMatchObject({ delivery: 'd1', toId: 'p1' });
    expect(line).not.toHaveProperty('byDriver');
  });

  it('a cancel of an order or a delivery says why, as the record after the act holds it, and one with none says none', () => {
    const cancel = (action: string, after: object) =>
      entry({
        action,
        targetId: 'x1',
        memo: { by: 'Tuấn', before: null, after, outcome: 'saved' },
      });
    expect(orderActOf(cancel('order.cancel', { cancelReason: 'Hết hàng' }))).toMatchObject({
      reason: 'Hết hàng',
    });
    expect(orderActOf(cancel('delivery.cancel', { cancelReason: 'Khách vắng' }))).toMatchObject({
      reason: 'Khách vắng',
    });
    expect(orderActOf(cancel('order.cancel', { number: 'DH-1' }))).not.toHaveProperty('reason');
    // another act names no reason, whatever its record holds
    expect(orderActOf(cancel('order.confirm', { cancelReason: 'x' }))).not.toHaveProperty('reason');
  });

  it('says a driver’s report, a cancel of the rest alone and the goods taken back as what they were', () => {
    const act = (action: string, after: object) =>
      orderActOf(
        entry({
          action,
          targetId: 'x1',
          memo: { by: 'Tuấn', before: null, after, outcome: 'saved' },
        }),
      );
    expect(act('delivery.cancel', { failed: true })).toMatchObject({ failed: true });
    expect(act('delivery.cancel', { state: 'cancelled' })).not.toHaveProperty('failed');
    expect(act('order.cancel', { state: 'fulfilled' })).toMatchObject({ rest: true });
    expect(act('order.cancel', { state: 'cancelled' })).not.toHaveProperty('rest');
    expect(act('order.cancel', { number: 'DH-1' })).not.toHaveProperty('rest');
    expect(act('order.received-back', {})).toMatchObject({ action: 'order.received-back' });
  });

  it('an urgent act says whether the order stood urgent after it, as the record after the act holds it', () => {
    const urgent = (after: object) =>
      entry({
        action: 'order.urgent',
        targetId: 'x1',
        memo: { by: 'Tuấn', before: null, after, outcome: 'saved' },
      });
    expect(orderActOf(urgent({ urgent: true }))).toMatchObject({ urgent: true });
    expect(orderActOf(urgent({ urgent: false }))).toMatchObject({ urgent: false });
    expect(orderActOf(urgent({ number: 'DH-1' }))).toMatchObject({ urgent: false });
  });

  it('a carrier put right says each thing that changed, from what to what; an act that changed neither has no line', () => {
    const one = { how: 'carrier', carrier: 'GHN', code: 'A1' };
    const put = (before: object | null, after: object) =>
      orderActOf(
        entry({
          action: 'order.carrier',
          memo: {
            by: 'Tuấn',
            before: before && { outside: before },
            after: { outside: after },
            outcome: 'saved',
          },
        }),
      );
    expect(put(one, { ...one, carrier: 'Xe' })).toMatchObject({
      action: 'order.carrier',
      mended: { carrier: { from: 'GHN', to: 'Xe' } },
    });
    expect(put(one, { ...one, code: 'A2' })?.mended).toEqual({ code: { from: 'A1', to: 'A2' } });
    expect(put(one, { how: 'carrier', carrier: 'GHN' })?.mended).toEqual({ code: { from: 'A1' } });
    expect(put({ how: 'carrier', carrier: 'GHN' }, one)?.mended).toEqual({ code: { to: 'A1' } });
    expect(put(one, one)).toBeNull();
    expect(put(null, one)).toBeNull();
    expect(put(one, { how: 'counter' })).toBeNull();
  });

  it('an outside act says how the order left, with the carrier’s name and never its code; one with no such record has no line', () => {
    const outside = (after: object, action = 'order.outside') =>
      entry({
        action,
        targetId: 'x1',
        memo: { by: 'Tuấn', before: null, after, outcome: 'saved' },
      });
    expect(orderActOf(outside({ outside: { how: 'counter' } }))).toMatchObject({
      action: 'order.outside',
      outside: { how: 'counter' },
    });
    const carrier = orderActOf(
      outside({ outside: { how: 'carrier', carrier: 'GHN', code: 'SECRET-1' } }),
    );
    expect(carrier).toMatchObject({ outside: { how: 'carrier', carrier: 'GHN' } });
    expect(JSON.stringify(carrier)).not.toContain('SECRET-1');
    expect(orderActOf(outside({ number: 'DH-1' }))).toBeNull();
    expect(orderActOf(outside({ outside: { how: 'post' } }))).toBeNull();
    // the finish names no way: its line is its own
    const done = orderActOf(outside({ outside: { how: 'counter' } }, 'order.outside-done'));
    expect(done).toMatchObject({ action: 'order.outside-done' });
    expect(done).not.toHaveProperty('outside');
  });

  it('reads a line from an older back end, which has no kind, as the order’s', () => {
    expect(
      orderHistoryReplySchema.parse({
        lines: [
          {
            id: 'a',
            action: 'delivery.deliver',
            at: '2026-12-13T09:00:00.000Z',
            by: null,
            ruled: { status: 'fulfilled', rule: 'r' },
          },
        ],
      }).lines[0].ruled,
    ).toEqual({ status: 'fulfilled', rule: 'r', kind: 'order' });
  });

  it('reads the owner’s acts as no name', () => {
    expect(orderActOf(entry({ actorId: ROOT_ACTOR }))?.by).toBeNull();
  });

  it('gives a given order with no driver in its memo as the act alone', () => {
    expect(
      orderActOf(entry({ action: 'order.confirm', memo: { by: 'T', after: { request: null } } })),
    ).not.toHaveProperty('to');
  });

  it('gives no line for a refused attempt, the asking for a photo, an unknown act or a memo in no shape', () => {
    expect(orderActOf(entry({ memo: { by: 'T', outcome: 'refused' } }))).toBeNull();
    expect(orderActOf(entry({ action: 'delivery.photo' }))).toBeNull();
    expect(orderActOf(entry({ action: 'customer.save' }))).toBeNull();
    expect(orderActOf(entry({ memo: 'text' }))).toBeNull();
  });
});

describe('The deliveries an order ever had stand in its own entries', () => {
  it('lists each once, from what stood and not from a refused attempt or a memo with none', () => {
    const refused = entry({
      action: 'order.send',
      memo: {
        by: 'T',
        outcome: 'refused',
        after: { request: { id: 'zz', driver: { name: 'n' } } },
      },
    });
    expect(
      deliveryIdsOf([
        given('order.confirm', 'Bình', 'd1'),
        given('order.send', 'Cường', 'd2'),
        given('order.send', 'Cường', 'd2'),
        refused,
        entry({ action: 'order.confirm', memo: { by: 'T', after: {} } }),
        entry({ action: 'order.confirm', memo: 'x' }),
        entry(),
      ]),
    ).toEqual(['d1', 'd2']);
  });
});

describe('The entries of the order and its deliveries are one list, newest first', () => {
  it('sorts by time, keeps an entry both sides hold once and drops what gives no line', () => {
    const made = entry({ createdAt: '2026-12-13T09:00:00.000Z' });
    const delivered = entry({
      action: 'delivery.deliver',
      createdAt: '2026-12-13T11:00:00.000Z',
      memo: { by: 'Bình', outcome: 'saved' },
    });
    const confirmed = { ...given('order.confirm', 'Bình'), createdAt: '2026-12-13T10:00:00.000Z' };
    const lines = orderActsOf([made, confirmed, delivered, delivered, entry({ memo: 'x' })]);
    expect(lines.map((line) => line.action)).toEqual([
      'delivery.deliver',
      'order.confirm',
      'order.create',
    ]);
  });

  it('is the reply’s shape, and refuses a line with a value in it', () => {
    const line = orderActOf(entry())!;
    expect(orderHistoryReplySchema.parse({ lines: [line] }).lines).toHaveLength(1);
    expect(() => orderHistoryReplySchema.parse({ lines: [{ ...line, total: 5 }] })).toThrow();
  });
});

describe('One delivery’s part of its order’s history', () => {
  const at = (minute: number, over: Partial<ReadEntry>) =>
    entry({ ...over, createdAt: `2026-12-13T09:${String(minute).padStart(2, '0')}:00.000Z` });
  const gives = (minute: number, action: 'order.confirm' | 'order.send', id: string) =>
    at(minute, { action, memo: given(action, 'Bình', id).memo });
  const of = (minute: number, action: string, id: string, more: object = {}) =>
    at(minute, {
      action,
      targetId: id,
      memo: {
        by: 'Bình',
        after: { state: 'waiting', status: 'left', day: '2026-12-14', driver: { id: 'x' } },
        outcome: 'saved',
        ...more,
      },
    });
  const said = (entries: ReadEntry[], id: string) =>
    deliveryActsOf(orderActsOf(entries), id).map((line) =>
      line.ruled ? `${line.action}>${line.ruled.kind}` : line.action,
    );

  it('holds the press that gave it and its own lines, newest first, none of the order alone or of another delivery', () => {
    const moved = [
      { kind: 'order', to: 'left', rule: 'on-its-way' },
      { kind: 'request', to: 'left', rule: 'with-it' },
    ];
    const entries = [
      at(0, {}),
      gives(1, 'order.confirm', 'd1'),
      of(2, 'delivery.status', 'd1', { moved }),
      of(3, 'delivery.cancel', 'd1'),
      at(4, { action: 'order.urgent' }),
      gives(5, 'order.send', 'd2'),
      of(6, 'delivery.day', 'd2'),
      of(7, 'delivery.deliver', 'd2'),
    ];

    expect(said(entries, 'd1')).toEqual([
      'delivery.cancel',
      'delivery.status>request',
      'delivery.status',
      'order.confirm',
    ]);
    expect(said(entries, 'd2')).toEqual(['delivery.deliver', 'delivery.day', 'order.send']);
    expect(said(entries, 'none')).toEqual([]);
  });

  it('holds what was done to the order while it was the live one, and nothing after that ended it', () => {
    const correct = (minute: number) => at(minute, { action: 'order.correct' });
    const cancel = (minute: number) => at(minute, { action: 'order.cancel' });
    const entries = [correct(0), gives(1, 'order.send', 'd1'), correct(2), cancel(3), cancel(4)];

    expect(said(entries, 'd1')).toEqual(['order.cancel', 'order.correct', 'order.send']);
  });

  it('puts a rule’s line that names no delivery on the live one', () => {
    const ruled = at(2, {
      action: 'order.status',
      memo: {
        by: 'Tuấn',
        after: { state: 'confirmed', status: 'packed' },
        outcome: 'saved',
        moved: [{ kind: 'request', to: 'ready', rule: 'r' }],
      },
    });
    const entries = [gives(1, 'order.send', 'd1'), ruled, gives(3, 'order.send', 'd2')];

    expect(said(entries, 'd1')).toEqual(['order.status>request', 'order.send']);
    expect(said(entries, 'd2')).toEqual(['order.send']);
  });

  it('keeps the live delivery through a confirm that gave none', () => {
    const confirmed = at(2, {
      action: 'order.confirm',
      memo: {
        by: 'Tuấn',
        after: { state: 'confirmed' },
        outcome: 'saved',
        moved: [{ kind: 'request', to: 'ready', rule: 'r' }],
      },
    });
    const entries = [gives(1, 'order.send', 'd1'), confirmed];

    expect(said(entries, 'd1')).toEqual(['order.confirm>request', 'order.send']);
  });
});
