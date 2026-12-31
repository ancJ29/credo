import { DAY_CLOSED, newFiledId, NOTE_MAX } from '@credo/shared';
import {
  DEMO_CUSTOMERS,
  DEMO_DELIVERIES,
  demoId,
  DEMO_PRODUCTS,
  DEMO_RECONCILIATIONS,
  DEMO_TODAY,
} from '@credo/shared/demo';
import { afterEach, describe, expect, it } from 'vitest';
import { deliveryAt, requestsOn } from '../tests/deliveries';
import { orderAt } from '../tests/orders';
import { ApiError } from './api';
import { createFakeApi } from './fake';
import { newId } from './ids';

/** The fake, as the demo company's root or as nobody. */
function fake() {
  const held: { client: string | null } = { client: 'fake.session' };
  const api = createFakeApi({
    device: { authId: () => held.client, operatorAuthId: () => null },
    cue: null,
    drift: false,
    // the office's "delivered" is nobody's until a company names who
    presses: { 'request/delivered': { departments: [], people: [demoId(101)], without: [] } },
  });
  return { api, held };
}

const refused = async (answer: Promise<unknown>) =>
  await answer.then(
    () => 'answered',
    (error: unknown) => (error instanceof ApiError ? error.status : 'not an ApiError'),
  );

describe('the fake refuses a body the server refuses', () => {
  it('a give with a memo too long or one product twice, and a cancel or a moved day with a word more', async () => {
    const { api } = fake();
    const id = newFiledId('orders', DEMO_TODAY, newId());
    await api.createOrder({
      id,
      customerId: DEMO_CUSTOMERS[0].id,
      lines: [{ productId: DEMO_PRODUCTS[0].id, quantity: 2 }],
      extra: {},
    });
    const { v } = await orderAt(api, DEMO_TODAY, id);
    const [note] = (await requestsOn(api, DEMO_TODAY)).filter((one) => one.state === 'waiting');
    const give = {
      id: newFiledId('deliveries', DEMO_TODAY, newId()),
      version: v,
      driverId: note.driver.id,
      day: DEMO_TODAY,
    };
    const line = { productId: DEMO_PRODUCTS[0].id, quantity: 1 };
    const held = await deliveryAt(api, DEMO_TODAY, note.id);
    const odd = { more: true } as object;

    for (const answer of [
      api.sendOrder(id, { ...give, driverNote: 'x'.repeat(NOTE_MAX + 1) }),
      api.sendOrder(id, { ...give, lines: [line, line] }),
      api.cancelOrder(id, { version: v, ...odd }),
      api.cancelDelivery(note.id, { version: held.v, ...odd }),
      api.moveDelivery(note.id, { version: held.v, day: DEMO_TODAY, ...odd }),
    ]) {
      expect(await refused(answer)).toBe(400);
    }
    expect((await orderAt(api, DEMO_TODAY, id)).v).toBe(v);
  });

  it('a save of the company’s settings', async () => {
    const { api } = fake();
    const { config, version } = await api.getConfig();

    expect(await refused(api.saveConfig({ ...config, name: '' }, version))).toBe(400);
    expect((await api.getConfig()).version).toBe(version);
  });
});

describe('the fake and the phone of a setting that is off', () => {
  it('keeps it where the save turns it off with none, and tells it to whoever is signed in alone', async () => {
    const { api, held } = fake();
    const phone = '0903111222';
    const save = async (on: boolean, with_?: string) => {
      const { config, version } = await api.getConfig();
      const setting = { on, ...(with_ ? { phone: with_ } : {}) };
      await api.saveConfig(
        { ...config, deliverySlip: setting, customerTracking: setting },
        version,
      );
    };
    await save(true, phone);
    await save(false);

    const signedIn = (await api.getConfig()).config;
    expect([signedIn.deliverySlip, signedIn.customerTracking]).toEqual([
      { on: false, phone },
      { on: false, phone },
    ]);
    held.client = null;
    const signedOut = (await api.getConfig()).config;
    expect([signedOut.deliverySlip, signedOut.customerTracking]).toEqual([
      { on: false },
      { on: false },
    ]);
  });
});

describe('the fake’s delivered on a day already closed for its driver', () => {
  const note = DEMO_DELIVERIES.find((one) => one.day === DEMO_TODAY && one.state === 'waiting')!;
  const kept = DEMO_RECONCILIATIONS.length;
  // a close cancels what waits, so only a note that reached the day beside the close waits on it: said by the data
  afterEach(() => void DEMO_RECONCILIATIONS.splice(kept));

  it('is refused to the driver and to the office', async () => {
    DEMO_RECONCILIATIONS.push({
      ...DEMO_RECONCILIATIONS[0],
      id: note.driver.id,
      day: note.day,
      driver: note.driver,
    });
    const { api, held } = fake();
    held.client = `fake.session.${demoId(101)}`;
    const closed = { status: 400, detail: DAY_CLOSED };
    const order = await orderAt(api, note.order.day, note.order.id);

    await expect(api.markDelivered(note.order.id, { version: order.v })).rejects.toMatchObject(
      closed,
    );
    held.client = `fake.session.${note.driver.id}`;
    const { v } = await deliveryAt(api, DEMO_TODAY, note.id);
    await expect(api.deliver(note.id, { version: v })).rejects.toMatchObject(closed);
  });
});
