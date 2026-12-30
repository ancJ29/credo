import {
  type ActivityEntry,
  addDays,
  AUTH_HEADER,
  CLIENT_HEADER,
  type CStorageClient,
  customerRoutes,
  LINK_DAYS,
  ROUTES,
  type TrackedReply,
  TRACKING_OFF,
  trackedReplySchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { DAY, deliverWithPhoto, logTo, ordersTenant } from '../../tests/orders';
import { putPart } from '../../tests/settings';
import { DAY_MS, seedTenant } from '../../tests/tenant';
import { startingConfig } from '../records/clients';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

const PHONE = '0907500001';

/** A company that gives its customers links, with every line its log writes and every entry it sends kept. */
async function shop(
  setting: { on: boolean; phone?: string } | undefined = { on: true },
  wrap?: (client: CStorageClient) => CStorageClient,
) {
  const lines: string[] = [];
  const logged: ActivityEntry[] = [];
  const o = await ordersTenant(cs, {
    logger: { level: 'trace', stream: { write: (line: string) => void lines.push(line) } },
    activity: logTo(logged),
    ...(wrap ? { wrap } : {}),
  });
  const set = async (next: { on: boolean; phone?: string } | undefined) => {
    await putPart(o.t.client, o.t.id, 'config', {
      ...startingConfig('Acme'),
      orderByMessage: true,
      ...(next ? { customerTracking: next } : {}),
    });
  };
  await set(setting);
  const give = (customer: string, call = o.office.call) =>
    call.send('POST', customerRoutes.link(customer));
  /** A customer's link, as what follows `#` of the address given. */
  const linkOf = async (customer: string) => {
    const reply = await give(customer);
    expect(reply.statusCode).toBe(200);
    const { link } = reply.json<{ link: string }>();
    expect(link.startsWith(`/track?client-code=${o.t.code}#${customer}.`)).toBe(true);
    return link.split('#')[1];
  };
  const track = (handle: string | undefined, code = o.t.code) =>
    o.t.app.app.inject({
      method: 'GET',
      url: ROUTES.track,
      headers: { [CLIENT_HEADER]: code, ...(handle ? { [AUTH_HEADER]: handle } : {}) },
    });
  const seen = async (handle: string): Promise<TrackedReply> => {
    const reply = await track(handle);
    expect(reply.statusCode).toBe(200);
    expect(reply.headers['cache-control']).toBe('no-store');
    return trackedReplySchema.parse(reply.json());
  };
  return { ...o, set, give, linkOf, track, seen, lines, logged };
}

/** An order given to a driver who signs in, and delivered by them. */
async function delivered(s: Awaited<ReturnType<typeof shop>>) {
  const driver = await s.t.staff('DRV-3', { own: { 'deliveries.canDeliver': true } });
  const done = await s.confirmed(await s.made(), driver);
  const reply = await deliverWithPhoto(driver.call, done.record.request!.id, done.request!.v);
  expect(reply.statusCode).toBe(200);
  return done;
}

describe('GET /api/track', () => {
  it('sends the link’s own customer their unfinished orders, and nothing of anybody else’s', async () => {
    const s = await shop();
    const draft = await s.made();
    const waiting = await s.confirmed(await s.made());
    const lans = await s.confirmed(await s.made({ customerId: s.ids.lan }));
    const walkIn = await s.confirmed(
      await s.made({ customerId: undefined, walkIn: { name: 'Anh Hùng' } }),
    );
    const done = await delivered(s);

    const anh = await s.seen(await s.linkOf(s.ids.anh));
    expect(anh.customer).toBe('Anh Hùng');
    expect(anh.orders.map((order) => [order.number, order.stage]).sort()).toEqual(
      [
        [waiting.record.number, 'waiting'],
        [done.record.number, 'delivered'],
      ].sort(),
    );
    const text = JSON.stringify(anh);
    for (const other of [draft, lans, walkIn]) expect(text).not.toContain(other.record.number);
    // no id of anything, and no price, is in the answer
    expect(text).not.toMatch(/[0-9A-HJKMNP-TV-Z]{26}/);
    expect(text).not.toContain('95000');
    expect(text).not.toContain('Chị Lan');
    const lan = await s.seen(await s.linkOf(s.ids.lan));
    expect(lan.orders.map((order) => order.number)).toEqual([lans.record.number]);
  });

  it('is gone the day after the next, and reads an order and its note from whichever day made them', async () => {
    const s = await shop();
    await delivered(s);
    const late = await s.confirmed(await s.made(), s.driverTwo, { day: addDays(DAY, 3) });
    const handle = await s.linkOf(s.ids.anh);
    s.t.time.advance(2 * DAY_MS);
    const { orders } = await s.seen(handle);
    expect(orders.map((order) => [order.number, order.stage, order.on])).toEqual([
      [late.record.number, 'waiting', addDays(DAY, 3)],
    ]);
  });

  it('refuses with one 401: no link, a wrong secret, another customer’s secret, another company', async () => {
    const s = await shop();
    const anh = await s.linkOf(s.ids.anh);
    const lan = await s.linkOf(s.ids.lan);
    const other = await seedTenant(s.t.client, 'other-co');
    await putPart(s.t.client, other, 'config', {
      ...startingConfig('Other'),
      customerTracking: { on: true },
    });
    const refusals = [
      await s.track(undefined),
      await s.track(anh.slice(0, -1) + (anh.endsWith('A') ? 'B' : 'A')),
      await s.track(`${s.ids.anh}.${lan.split('.')[1]}`),
      await s.track(`${s.ids.anh}.short`),
      await s.track(anh, 'other-co'),
    ];
    for (const reply of refusals) {
      expect(reply.statusCode).toBe(401);
      expect(reply.json()).toEqual({ error: 'Unauthorized' });
    }
    expect((await s.track(anh)).statusCode).toBe(200);
  });

  it('gives the same link again, good for another term, and shuts an ended one for good', async () => {
    const s = await shop();
    const first = await s.linkOf(s.ids.anh);
    s.t.time.advance((LINK_DAYS - 1) * DAY_MS);
    // The office's session ran out with the days: the root's own call.
    const signed = async () => {
      const reply = await s.t.app.inject({
        method: 'POST',
        url: '/api/auth/sign-in',
        headers: { 'x-device-id': 'device-aaaa-0001' },
        payload: { name: 'root', password: 'correct horse battery' },
      });
      const { authId } = reply.json<{ authId: string }>();
      return async () => {
        const given = await s.t.app.inject({
          method: 'POST',
          url: customerRoutes.link(s.ids.anh),
          headers: { [AUTH_HEADER]: authId, 'x-device-id': 'device-aaaa-0001' },
        });
        expect(given.statusCode).toBe(200);
        return given.json<{ link: string; endsAt: number }>();
      };
    };
    const again = await (await signed())();
    expect(again.link.split('#')[1]).toBe(first);
    expect(again.endsAt).toBe(s.t.time.now() + LINK_DAYS * DAY_MS);
    s.t.time.advance(LINK_DAYS * DAY_MS);
    expect((await s.track(first)).statusCode).toBe(401);
    const after = await (await signed())();
    expect(after.link.split('#')[1]).not.toBe(first);
    expect((await s.track(first)).statusCode).toBe(401);
    expect((await s.track(after.link.split('#')[1])).statusCode).toBe(200);
  });

  it('shuts a link turned off, and makes another one at the next press', async () => {
    const s = await shop();
    const first = await s.linkOf(s.ids.anh);
    const off = await s.office.call.send('DELETE', customerRoutes.link(s.ids.anh));
    expect(off.statusCode).toBe(200);
    expect((await s.track(first)).statusCode).toBe(401);
    const next = await s.linkOf(s.ids.anh);
    expect(next).not.toBe(first);
    expect((await s.track(first)).statusCode).toBe(401);
    expect((await s.track(next)).statusCode).toBe(200);
  });

  it('shuts every link while the setting is off, and a deleted customer’s for good', async () => {
    const s = await shop();
    const handle = await s.linkOf(s.ids.lan);
    await s.set({ on: false });
    expect((await s.track(handle)).statusCode).toBe(401);
    const refused = await s.give(s.ids.lan);
    expect(refused.statusCode).toBe(400);
    expect(refused.json()).toMatchObject({ details: TRACKING_OFF });
    await s.set(undefined);
    expect((await s.track(handle)).statusCode).toBe(401);
    await s.set({ on: true });
    expect((await s.track(handle)).statusCode).toBe(200);
    const list = await s.t.client.getRecord(s.t.keys.customers);
    const records = (list!.data as { records: { record: { id: string } }[] }).records;
    await s.t.client.putRecord(
      s.t.keys.customers,
      {
        ...(list!.data as object),
        records: records.filter(({ record }) => record.id !== s.ids.lan),
      },
      list!.tag,
    );
    expect((await s.track(handle)).statusCode).toBe(401);
    expect((await s.give(s.ids.lan)).statusCode).toBe(404);
  });

  /** A customer deleted by the customers' own route. */
  async function remove(s: Awaited<ReturnType<typeof shop>>, id: string) {
    const list = await s.t.client.getRecord(s.t.keys.customers);
    const { records } = list!.data as { records: { v: string; record: { id: string } }[] };
    const reply = await s.t.rootCall.send('DELETE', customerRoutes.one(id), {
      version: records.find(({ record }) => record.id === id)!.v,
    });
    expect(reply.statusCode).toBe(200);
  }

  it('does not open a customer added again under a deleted one’s id by the old link', async () => {
    const s = await shop();
    const old = await s.linkOf(s.ids.lan);
    await remove(s, s.ids.lan);
    const added = await s.t.rootCall.send('POST', ROUTES.customers, {
      id: s.ids.lan,
      name: 'Người khác',
      extra: {},
    });
    expect(added.statusCode).toBe(200);
    expect((await s.track(old)).statusCode).toBe(401);
  });

  it('deletes a customer though their link could not be removed, the link shut all the same', async () => {
    const s = await shop({ on: true }, (client) => ({
      ...client,
      removeRecord: (key, ifTag) =>
        key.includes('customer-link.')
          ? Promise.reject(new Error('the store is away'))
          : client.removeRecord(key, ifTag),
    }));
    const handle = await s.linkOf(s.ids.lan);
    await remove(s, s.ids.lan);
    expect((await s.track(handle)).statusCode).toBe(401);
    expect(s.lines.join('')).toContain('could not be removed');
    expect(s.lines.join('')).not.toContain(handle.split('.')[1]);
  });

  it('keeps the secret out of the log and the activity log, and says only whose link was given', async () => {
    const s = await shop();
    const handle = await s.linkOf(s.ids.anh);
    await s.seen(handle);
    await s.track(`${handle}x`);
    const secret = handle.split('.')[1];
    // listed while the link's record is there to be read
    const stored = await s.t.client.listRecords(`tenant.${s.t.id}.`);
    expect(JSON.stringify(stored)).toContain(`customer-link.${s.ids.anh}`);
    expect(JSON.stringify(stored)).not.toContain(secret);
    await s.office.call.send('DELETE', customerRoutes.link(s.ids.anh));
    expect(s.lines.join('')).toContain(ROUTES.track);
    expect(s.lines.join('')).not.toContain(secret);
    const acts = s.logged.filter((entry) => entry.action.startsWith('customer.link'));
    expect(acts.map(({ action, targetId, memo }) => [action, targetId, memo['after']])).toEqual([
      ['customer.link', s.ids.anh, { code: 'KH-1' }],
      ['customer.linkOff', s.ids.anh, { code: 'KH-1' }],
    ]);
    expect(JSON.stringify(s.logged)).not.toContain(secret);
  });

  it('keeps the phone from a stranger while the tick is off, and over a save that names none', async () => {
    const s = await shop({ on: false, phone: PHONE });
    const stranger = async () =>
      (await s.t.app.inject({ method: 'GET', url: ROUTES.config })).json<{
        version: string;
        config: { customerTracking?: { on: boolean; phone?: string } };
      }>();
    expect((await stranger()).config.customerTracking).toEqual({ on: false });
    const mine = (await s.office.call.get(ROUTES.config)).json<{
      config: { customerTracking: object };
    }>();
    expect(mine.config.customerTracking).toEqual({ on: false, phone: PHONE });
    const { version, config } = await stranger();
    const saved = await s.t.app.inject({
      method: 'PUT',
      url: ROUTES.config,
      headers: {
        [AUTH_HEADER]: (
          await s.t.app.inject({
            method: 'POST',
            url: '/api/auth/sign-in',
            headers: { 'x-device-id': 'device-aaaa-0001' },
            payload: { name: 'root', password: 'correct horse battery' },
          })
        ).json<{ authId: string }>().authId,
        'x-device-id': 'device-aaaa-0001',
      },
      payload: { config, version },
    });
    expect(saved.statusCode).toBe(200);
    expect(saved.json()).toMatchObject({
      config: { customerTracking: { on: false, phone: PHONE } },
    });
    await s.set({ on: true, phone: PHONE });
    expect((await stranger()).config.customerTracking).toEqual({ on: true, phone: PHONE });
  });
});
