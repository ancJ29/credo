import type { Employee } from '@credo/shared';
import {
  DEMO_CUSTOMERS,
  DEMO_DELIVERIES,
  DEMO_EMPLOYEES,
  DEMO_ORDERS,
  DEMO_PRODUCTS,
} from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { demoLogEntries, type MadeOrders } from './demo-log';

describe('the demo’s log', () => {
  it('writes what the app’s routes write: an order with a delivery is confirmed, then sent, whatever day the delivery is on', () => {
    const people = DEMO_EMPLOYEES.map((one) => ({ ...one })) as unknown as Employee[];
    const made: MadeOrders = Object.fromEntries(
      DEMO_ORDERS.map((order) => [
        order.number,
        {
          orderId: `order-${order.number}`,
          requestId: DEMO_DELIVERIES.some((one) => one.order.id === order.id)
            ? `request-${order.number}`
            : null,
        },
      ]),
    );

    const entries = demoLogEntries({
      tenantId: 'demo',
      people,
      customers: DEMO_CUSTOMERS,
      products: DEMO_PRODUCTS,
      made,
    });

    const actions = entries.map((entry) => entry.action);
    expect(actions).toContain('order.confirm');
    expect(actions.filter((action) => action === 'order.send')).toHaveLength(
      actions.filter((action) => action === 'order.confirm').length,
    );
    // an order delivered on another day than its own is confirmed and sent the same way
    const later = DEMO_DELIVERIES.find((one) => one.day !== one.order.day);
    expect(later).toBeDefined();
    const order = DEMO_ORDERS.find((one) => one.id === later!.order.id)!;
    const mine = entries.filter((entry) => entry.targetId === made[order.number]?.orderId);
    expect(mine.map((entry) => entry.action)).toContain('order.confirm');
  });

  it('writes a cancel for an order cancelled before any delivery was asked of it', () => {
    const people = DEMO_EMPLOYEES.map((one) => ({ ...one })) as unknown as Employee[];
    const made: MadeOrders = Object.fromEntries(
      DEMO_ORDERS.map((order) => [
        order.number,
        { orderId: `order-${order.number}`, requestId: null },
      ]),
    );

    const entries = demoLogEntries({
      tenantId: 'demo',
      people,
      customers: DEMO_CUSTOMERS,
      products: DEMO_PRODUCTS,
      made,
    });

    const cancelled = DEMO_ORDERS.filter((one) => one.state === 'cancelled').length;
    expect(cancelled).toBeGreaterThan(0);
    expect(entries.filter((entry) => entry.action === 'order.cancel')).toHaveLength(cancelled);
  });
});

const madeFor = (withRequests: boolean): MadeOrders =>
  Object.fromEntries(
    DEMO_ORDERS.map((order) => [
      order.number,
      {
        orderId: `order-${order.number}`,
        requestId: withRequests ? `request-${order.number}` : null,
      },
    ]),
  );
const entries = (withRequests: boolean) =>
  demoLogEntries({
    tenantId: 'demo',
    people: DEMO_EMPLOYEES,
    customers: DEMO_CUSTOMERS,
    products: DEMO_PRODUCTS,
    made: madeFor(withRequests),
  });

describe('the demo company’s history', () => {
  it('is written oldest first, each entry the client’s own, in the log’s memo shape', () => {
    const log = entries(true);

    expect(log.length).toBeGreaterThan(100);
    const times = log.map((one) => Date.parse(one.timestamp));
    expect(times).toEqual([...times].sort((a, b) => a - b));
    for (const one of log) {
      expect(one.clientId).toBe('demo');
      expect(one.memo).toMatchObject({ outcome: 'saved' });
    }
  });

  it('names an order by its number and day, and a delivery by its request’s, so the page can draw the code', () => {
    const log = entries(true);

    const first = log.find((one) => one.action === 'order.create');
    expect(first?.memo.after).toMatchObject({ number: DEMO_ORDERS[0]?.number });
    const delivered = log.find((one) => one.action === 'delivery.deliver');
    expect((delivered?.memo.after as { number: string }).number).toMatch(/^GH-/);
    expect(delivered?.targetId).toMatch(/^request-/);
  });

  it('shows one waiting delivery as moved to its later day by the office, with the day before and after', () => {
    const moves = entries(true).filter((one) => one.action === 'delivery.day');

    expect(moves).toHaveLength(1);
    const { before, after } = moves[0].memo as {
      before: { number: string; day: string };
      after: { number: string; day: string };
    };
    expect(after.number).toBe(before.number);
    expect(after.day > before.day).toBe(true);
    const request = DEMO_DELIVERIES.find((one) => one.number === after.number);
    expect(request).toMatchObject({ state: 'waiting', day: after.day });
  });

  it('with no request made for an order, a cancelled order is still cancelled by the manager and no delivery is logged', () => {
    const log = entries(false);

    expect(log.some((one) => one.action === 'order.cancel')).toBe(true);
    expect(log.some((one) => one.action.startsWith('delivery.'))).toBe(false);
    expect(log.some((one) => one.action === 'order.confirm')).toBe(false);
  });

  it('puts the people beyond the founders in by the manager, over several days, one entry each', () => {
    const extra = Array.from({ length: 12 }, (_, at) => ({
      ...DEMO_EMPLOYEES[0],
      id: `extra-${at}`,
      code: `EMP-X${at}`,
      archived: at === 0,
    }));
    const log = demoLogEntries({
      tenantId: 'demo',
      people: [...DEMO_EMPLOYEES, ...extra],
      customers: DEMO_CUSTOMERS,
      products: DEMO_PRODUCTS,
      made: madeFor(true),
    });

    const added = log.filter(
      (one) => one.action === 'employee.create' && one.targetId?.startsWith('extra-'),
    );
    expect(added).toHaveLength(extra.length);
    expect(new Set(added.map((one) => one.timestamp.slice(0, 10))).size).toBe(2);
    expect(log.some((one) => one.action === 'employee.archive' && one.targetId === 'extra-0')).toBe(
      true,
    );
  });
});
