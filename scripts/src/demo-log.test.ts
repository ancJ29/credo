import type { Customer, Employee, Product } from '@credo/shared';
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
  it('writes what the app’s routes write: an order’s first dispatch is its confirm, whatever day the delivery is on, and no send', () => {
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
      customers: DEMO_CUSTOMERS as Customer[],
      products: DEMO_PRODUCTS as Product[],
      made,
    });

    const actions = entries.map((entry) => entry.action);
    expect(actions).toContain('order.confirm');
    expect(actions).not.toContain('order.send');
    // an order delivered on another day than its own is still confirmed, not sent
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
      customers: DEMO_CUSTOMERS as Customer[],
      products: DEMO_PRODUCTS as Product[],
      made,
    });

    const cancelled = DEMO_ORDERS.filter((one) => one.state === 'cancelled').length;
    expect(cancelled).toBeGreaterThan(0);
    expect(entries.filter((entry) => entry.action === 'order.cancel')).toHaveLength(cancelled);
  });
});
