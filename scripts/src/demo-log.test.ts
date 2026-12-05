import { DEMO_CUSTOMERS, DEMO_EMPLOYEES, DEMO_ORDERS, DEMO_PRODUCTS } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { demoLogEntries, type MadeOrders } from './demo-log';

const made = (withRequests: boolean): MadeOrders =>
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
    made: made(withRequests),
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

    const made = log.find((one) => one.action === 'order.create');
    expect(made?.memo.after).toMatchObject({ number: DEMO_ORDERS[0]?.number });
    const delivered = log.find((one) => one.action === 'delivery.deliver');
    expect(delivered?.memo.after).toMatchObject({ number: expect.stringMatching(/^GH-/) });
    expect(delivered?.targetId).toMatch(/^request-/);
  });

  it('with no request made for an order, a cancelled order is still cancelled by the manager and no delivery is logged', () => {
    const log = entries(false);

    expect(log.some((one) => one.action === 'order.cancel')).toBe(true);
    expect(log.some((one) => one.action.startsWith('delivery.'))).toBe(false);
    expect(log.some((one) => one.action === 'order.confirm')).toBe(false);
  });
});
