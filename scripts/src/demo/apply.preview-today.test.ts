import { newId } from '@credo/bff/ids';
import {
  COPIES_ROUTE,
  type CopiesReply,
  copyRoute,
  dayCopy,
  newFiledId,
  ROUTES,
  storedOrdersSchema,
  type StoredProducts,
} from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { dueOn } from '../due';
import { FORGETTING_SINK } from '../running/photo-store';
import { applyCopy, driverFor } from './apply';
import { A1, asRoot, fresh, make, tenantOf, TODAY, useCStorage } from './apply-support';
import { addDays, atMinute } from './days';
import { writeLedger } from './ledger';
import { openFateOf, plannedDeliveries, plannedOrders } from './orders';

useCStorage();

/** What a copy shown today holds of today: its orders and requests as far as the run's moment goes. */
describe('today previewed, as far as the run’s moment goes', () => {
  type Root = Awaited<ReturnType<typeof asRoot>>;
  const ordersOf = async (root: Root) =>
    storedOrdersSchema
      .parse(
        (await root('GET', copyRoute(dayCopy('orders', TODAY)))).json<{ data: unknown }>().data,
      )
      .records.map(({ record }) => record);
  const requestsOf = async (root: Root) =>
    (
      await dueOn(
        async (held) => (await root('POST', COPIES_ROUTE, { held })).json<CopiesReply>(),
        TODAY,
      )
    ).map(({ record }) => record);
  const codeOf = (customer: { code: string } | { walkIn: true }) =>
    'code' in customer ? customer.code : '';
  const keysOf = (orders: Awaited<ReturnType<typeof ordersOf>>) =>
    orders.map((one) => `${codeOf(one.customer)}|${one.madeAt}`).sort();
  /** The moment an order of today's plan is whole by: its last event of its own. */
  const endOf = (plan: ReturnType<typeof plannedOrders>[number]) =>
    plan.outcome === 'cancelled' ? plan.cancelAt : plan.sentAt || plan.madeAt;
  const plan = plannedOrders(A1.client, A1.scenario, TODAY);
  const ends = plan.map(endOf).sort((a, b) => a - b);
  /** A moment in the middle of the day's orders: some are whole by it, some are not. */
  const MIDDAY = ends[Math.floor(ends.length / 2)];
  const END = atMinute(addDays(TODAY, 1), 0) - 1;

  it('makes the orders whole by the moment and delivers the requests whose time has come, and a later run adds only the rest, nothing twice', async () => {
    const storage = await fresh();
    const made = await make(storage, A1);
    const root = await asRoot(storage, A1.code, made.password);
    const lines: string[] = [];

    const first = await applyCopy(
      storage,
      A1,
      TODAY,
      (line) => lines.push(line),
      undefined,
      MIDDAY,
    );

    expect(first.status).toBe('ok');
    // nothing of today is told as already there (the fill's own skips are another test's)
    expect(first.skipped.filter((line) => line.includes('already'))).toEqual([]);
    const early = plan.filter((one) => endOf(one) <= MIDDAY);
    expect(early.length).toBeGreaterThan(0);
    expect(early.length).toBeLessThan(plan.length);
    expect(keysOf(await ordersOf(root))).toEqual(
      early.map((one) => `${one.customer}|${one.madeAt}`).sort(),
    );
    const requests = await requestsOf(root);
    // an order that stands at a step of the default flow (given its delivery note and waiting, or not yet given one) is not delivered
    const due = plannedDeliveries(A1.client, A1.scenario, TODAY).filter(
      (one) => openFateOf(A1.client, A1.scenario, one, TODAY) === null,
    );
    const delivered = requests.filter((one) => one.state === 'delivered');
    expect(delivered).toHaveLength(due.filter((one) => one.deliverAt <= MIDDAY).length);
    expect(requests.some((one) => one.state === 'waiting')).toBe(true);

    const again = await applyCopy(storage, A1, TODAY, undefined, undefined, END);

    expect(again).toMatchObject({ status: 'ok', days: [], skipped: [] });
    expect(keysOf(await ordersOf(root))).toEqual(
      plan.map((one) => `${one.customer}|${one.madeAt}`).sort(),
    );
    const later = await requestsOf(root);
    expect(later.filter((one) => one.state === 'delivered')).toHaveLength(due.length);
    expect(new Set(later.map((one) => one.id)).size).toBe(later.length);
  });

  it('is found and left, without a word, by the next day’s run, which applies today as a day', async () => {
    const storage = await fresh();
    const made = await make(storage, A1);
    const root = await asRoot(storage, A1.code, made.password);
    await applyCopy(storage, A1, TODAY, undefined, undefined, MIDDAY);
    const before = (await ordersOf(root)).length;

    const next = await applyCopy(storage, A1, addDays(TODAY, 1));

    expect(next).toMatchObject({ status: 'ok', days: [TODAY], skipped: [] });
    expect(await ordersOf(root)).toHaveLength(plan.length);
    expect(before).toBeLessThan(plan.length);
    const requests = await requestsOf(root);
    expect(requests.some((one) => one.state === 'waiting')).toBe(false);
  });

  it('leaves a walk-in order of the day as it is, and a copy filled with orders alone has none of its requests delivered', async () => {
    const storage = await fresh();
    const made = await make(storage, A1);
    const id = await tenantOf(storage, A1.code);
    const root = await asRoot(storage, A1.code, made.password);
    await writeLedger(
      storage,
      id,
      {
        client: A1.client,
        scenario: A1.scenario,
        firstDay: addDays(TODAY, -(21 - 1) - 1),
        lastDay: addDays(TODAY, -(21 - 1) - 2),
        filled: false,
        blocks: ['orders'],
      },
      null,
    );
    await applyCopy(storage, A1, addDays(TODAY, -1));
    const driver = driverFor(storage, id, A1.code, FORGETTING_SINK);
    await driver.open(atMinute(TODAY, 8 * 60));
    const { data: products } = await driver.must<{ data: StoredProducts }>(
      'GET',
      copyRoute('products'),
    );
    await driver.must('POST', ROUTES.orders, {
      id: newFiledId('orders', TODAY, newId()),
      walkIn: { name: 'Khách lẻ' },
      lines: [{ productId: products.records[0].record.id, quantity: 1 }],
      extra: {},
    });
    await driver.close();

    const report = await applyCopy(storage, A1, TODAY, undefined, undefined, END);

    expect(report.status).toBe('ok');
    const orders = await ordersOf(root);
    expect(orders).toHaveLength(plan.length + 1);
    expect(orders.filter((one) => 'walkIn' in one.customer)).toHaveLength(1);
    const requests = await requestsOf(root);
    expect(requests.length).toBeGreaterThan(0);
    expect(requests.every((one) => one.state === 'waiting' || one.state === 'cancelled')).toBe(
      true,
    );
  });
});
