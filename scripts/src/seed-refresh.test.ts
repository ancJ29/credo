import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '@credo/bff';
import { newId } from '@credo/bff/ids';
import { memoryStorage } from '@credo/bff/tests/memory-storage';
import {
  AUTH_HEADER,
  can,
  CLIENT_HEADER,
  copyRoute,
  type Customer,
  customerRoutes,
  DEVICE_HEADER,
  newFiledId,
  orderRoutes,
  type Product,
  ROUTES,
  savedOrderSchema,
  type SessionReply,
} from '@credo/shared';
import { DEMO_KINDS } from '@credo/shared/demo-kinds';
import { describe, expect, it } from 'vitest';
import { LOCAL_ROOT_PASSWORD, setUpShops } from './local-companies';
import { runSeed } from './seed';
import { app, run, unit } from './seed-support';

const SPORTSWEAR = DEMO_KINDS.find((kind) => kind.key === 'sportswear')!;
const KIND = ['--kind', 'sportswear'];
const LOCAL = { address: 'http://localhost:4000' };
const writes = (calls: string[]) =>
  calls.filter((call) => /^(PUT|POST \/api\/(customers|products|employees))/.test(call));

describe('seed --refresh', () => {
  it('is refused with 2 before any call where the address is not this machine’s', async () => {
    for (const address of ['https://ridge.example.test', 'https://localhost:4000']) {
      const state = app();
      const { status, err } = await run(state, { address }, [...KIND, '--refresh']);
      expect(status).toBe(2);
      expect(err).toEqual(['--refresh is for a copy on this machine alone (http://localhost)']);
      expect(state.calls).toEqual([]);
      expect(state.plain).toEqual([]);
    }
  });

  it('brings the kind’s own records to the entry, naming each, and leaves every other record and value', async () => {
    const [boss, clerk] = SPORTSWEAR.staff.departments;
    const [first, , , , fifth, sixth] = SPORTSWEAR.customers.records;
    const [jacket, second] = SPORTSWEAR.products.records;
    const place = (fifth.extra.addresses as { id: string; address: string }[])[0];
    const mine = { id: newId(), address: 'Nhà xe Của Tôi' };
    const own = { id: newId(), code: 'KH-900', name: 'Mine', extra: {} };
    const state = app({
      setup: {
        departments: [
          unit(boss),
          unit({ ...clerk, permissions: { ...clerk.permissions, 'customers.canView': true } }),
        ],
        positions: [],
        extra: {},
      },
      version: 'v1',
      customers: [
        { id: newId(), code: 'kh-001', name: 'Old name', extra: { phone: '1', note: 'kept' } },
        {
          id: newId(),
          code: fifth.code,
          name: fifth.name,
          // the same place under another id, and one the person added
          extra: { ...fifth.extra, addresses: [{ id: newId(), address: place.address }, mine] },
        },
        // no address book held at all
        {
          id: newId(),
          code: sixth.code,
          name: sixth.name,
          extra: { ...sixth.extra, addresses: 0 },
        },
        own,
      ],
      productFields: SPORTSWEAR.products.fields,
      products: [
        { ...jacket, id: newId(), unit: 'chiếc', price: 5, extra: { ...jacket.extra, note: 'n' } },
        // no price held, as the sportswear shop's products are
        { ...second, id: newId(), name: 'Other name' },
      ],
    });
    const argv = [...KIND, '--areas', 'staff,customers,products', '--refresh'];

    const checked = await run(state, LOCAL, [...argv, '--check']);
    expect(checked.out).toContain('would change the department Nhân viên: rights');
    expect(checked.out).toContain(
      'would change kh-001 Old name: name, phone, address, lat, lng, mapUrl',
    );
    expect(writes(state.calls)).toEqual([]);

    const { status, out } = await run(state, LOCAL, argv);
    expect(status).toBe(0);
    expect(out.filter((line) => line.startsWith('changed '))).toEqual([
      'changed the department Nhân viên: rights',
      'changed kh-001 Old name: name, phone, address, lat, lng, mapUrl',
      `changed ${fifth.code} ${fifth.name}: usualPlace, addresses`,
      `changed ${sixth.code} ${sixth.name}: addresses`,
      `changed ${jacket.code} ${jacket.name}: unit`,
      `changed ${second.code} Other name: name`,
    ]);
    expect(state.setup.departments[1].permissions).toEqual(clerk.permissions);
    expect(state.customers[0]).toMatchObject({
      name: first.name,
      extra: { ...first.extra, note: 'kept' },
    });
    expect(state.customers[1].extra.addresses).toEqual([
      { ...place, id: expect.any(String) as string },
      mine,
    ]);
    expect(state.customers[2].extra.addresses).toEqual(sixth.extra.addresses);
    // the address the person typed keeps its id, and that id is the usual one
    const [held] = state.customers[1].extra.addresses as { id: string }[];
    expect(held.id).not.toBe(place.id);
    expect(state.customers[1].extra.usualPlace).toBe(held.id);
    expect(state.customers[2].extra.usualPlace).toBe(sixth.extra.usualPlace);
    expect(state.customers[3]).toEqual(own);
    expect(state.products[1]).not.toHaveProperty('price');
    expect(state.products[0]).toMatchObject({ unit: jacket.unit, price: 5 });
    expect(state.products[0].extra).toEqual({ ...jacket.extra, note: 'n' });

    const before = state.calls.length;
    const again = await run(state, LOCAL, argv);
    expect(again.out.filter((line) => line.startsWith('changed '))).toEqual([]);
    expect(writes(state.calls.slice(before))).toEqual([]);
  });

  it('without the switch changes nothing a company holds', async () => {
    const state = app({
      customers: [{ id: newId(), code: 'KH-001', name: 'Old name', extra: {} }],
    });
    const { out } = await run(state, LOCAL, [...KIND, '--areas', 'customers']);
    expect(out.some((line) => line.startsWith('changed '))).toBe(false);
    expect(state.customers[0].name).toBe('Old name');
  });

  it('on the app itself: a shop loaded before is brought to the entry, and its staff then write, confirm and give an order to a nhà xe with no other page', async () => {
    const { storage } = memoryStorage();
    const dir = await mkdtemp(join(tmpdir(), 'credo-seed-refresh-'));
    const path = join(dir, 'shops.json');
    await writeFile(
      path,
      JSON.stringify([{ code: 'thu-hai', name: 'Tiệm Thử', owner: { name: 'Chủ', code: 'quay' } }]),
    );
    const server = buildApp({
      storage,
      now: Date.now,
      origin: 'http://localhost',
      serviceKey: 'a test',
      logger: false,
    });
    const out: string[] = [];
    const seed = async (...more: string[]) => {
      out.length = 0;
      const status = await runSeed(
        [...KIND, '--areas', 'settings,staff,customers,products', '--same-password', ...more],
        {
          out: (line) => out.push(line),
          err: (line) => out.push(line),
          ask: (question) =>
            Promise.resolve(question.includes('address') ? 'http://localhost' : 'thu-hai'),
          askSecret: () => Promise.resolve(LOCAL_ROOT_PASSWORD),
          pick: () => Promise.resolve([]),
          fetch: (async (input: string, init: { headers: Headers; body: Uint8Array }) => {
            const reply = await server.inject({
              method: 'POST',
              url: new URL(input).pathname,
              headers: Object.fromEntries(init.headers),
              payload: Buffer.from(init.body),
            });
            return new Response(new Uint8Array(reply.rawPayload), { status: reply.statusCode });
          }) as unknown as typeof fetch,
        },
      );
      expect(status, out.join('\n')).toBe(0);
      return out.filter((line) => line.startsWith('changed ') || line.startsWith('would change '));
    };
    // the shop as it was loaded before: the staff also saw customers, and no address had a map link
    const clerk = SPORTSWEAR.staff.departments[1];
    const { permissions } = clerk;
    const records = SPORTSWEAR.customers.records;
    const extras = records.map((one) => one.extra);
    try {
      await setUpShops({
        storage,
        path,
        origin: 'http://localhost',
        made: {},
        note: async () => {},
      });
      clerk.permissions = { ...permissions, 'customers.canView': true };
      for (const one of records) {
        const { mapUrl: _link, addresses, ...rest } = one.extra;
        one.extra = {
          ...rest,
          ...(addresses
            ? {
                addresses: (addresses as { mapUrl?: string }[]).map(
                  ({ mapUrl: _gone, ...held }) => held,
                ),
              }
            : {}),
        };
      }
      await seed();
      clerk.permissions = permissions;
      records.forEach((one, at) => (one.extra = extras[at]));

      expect(await seed('--refresh', '--check')).toHaveLength(9);
      const changed = await seed('--refresh');
      expect(changed[0]).toBe('changed the department Nhân viên: rights');
      expect(changed.slice(1)).toEqual(
        records.map(
          (one, at) =>
            `changed ${one.code} ${one.name}: ${at < 4 ? 'mapUrl' : 'mapUrl, addresses'}`,
        ),
      );
      expect(await seed('--refresh')).toEqual([]);

      const headers = { [CLIENT_HEADER]: 'thu-hai', [DEVICE_HEADER]: 'device-staff' };
      const signedIn = await server.inject({
        method: 'POST',
        url: ROUTES.signIn,
        headers,
        payload: { name: 'NV-002', password: LOCAL_ROOT_PASSWORD },
      });
      const { authId, user } = signedIn.json<SessionReply>();
      const call = async (method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) =>
        await server.inject({
          method,
          url,
          headers: { ...headers, [AUTH_HEADER]: authId },
          payload,
        });
      // the menu: orders and delivery notes alone
      for (const right of ['orders.canView', 'deliveries.canView'] as const) {
        expect(can(user, right), right).toBe(true);
      }
      for (const right of ['staff.canView', 'customers.canView', 'products.canView'] as const) {
        expect(can(user, right), right).toBe(false);
      }

      type Listed<R> = { records: { record: R }[] };
      const read = async <T>(name: 'customers' | 'products' | 'staff') =>
        (await call('GET', copyRoute(name))).json<{ data: T }>().data;
      const customer = (await read<Listed<Customer>>('customers')).records.find(
        ({ record }) => record.code === 'KH-005',
      )!.record;
      const product = (await read<Listed<Product>>('products')).records[0].record;
      const { people } = await read<{ people: { employee: { id: string; code: string } }[] }>(
        'staff',
      );
      const driver = people.find(({ employee }) => employee.code === 'NV-004')!.employee;
      const day = new Date().toISOString().slice(0, 10);
      const written = await call('POST', ROUTES.orders, {
        id: newFiledId('orders', day, newId()),
        customerId: customer.id,
        lines: [{ productId: product.id, quantity: 2 }],
        extra: {},
      });
      expect(written.statusCode, written.body).toBeLessThan(300);
      const order = savedOrderSchema.parse(written.json());
      const [, nhaXe] = [customer.extra, (customer.extra.addresses as object[])[0]] as {
        address: string;
        mapUrl: string;
      }[];
      const confirmed = await call('POST', orderRoutes.confirm(order.record.id), {
        version: order.v,
      });
      expect(confirmed.statusCode, confirmed.body).toBe(200);
      const given = await call('POST', orderRoutes.send(order.record.id), {
        id: newFiledId('deliveries', day, newId()),
        version: savedOrderSchema.parse(confirmed.json()).v,
        driverId: driver.id,
        day: order.record.day,
        place: { address: nhaXe.address, mapUrl: nhaXe.mapUrl },
      });
      expect(given.statusCode, given.body).toBe(200);
      expect(savedOrderSchema.parse(given.json()).record.request?.driver.id).toBe(driver.id);

      // what stands behind the other pages is refused
      for (const [method, url, payload] of [
        ['PUT', customerRoutes.one(customer.id), { version: 'x', name: 'x', extra: {} }],
        ['POST', ROUTES.customers, { name: 'x', extra: {} }],
        ['POST', ROUTES.products, { name: 'x', unit: 'cái', stocked: false, extra: {} }],
        ['POST', ROUTES.employees, { name: 'x', extra: {} }],
        ['PUT', ROUTES.staffSetup, {}],
      ] as const) {
        expect((await call(method, url, payload)).statusCode, `${method} ${url}`).toBe(403);
      }
    } finally {
      clerk.permissions = permissions;
      records.forEach((one, at) => (one.extra = extras[at]));
      await server.close();
      await rm(dir, { recursive: true, force: true });
    }
  }, 30_000);
});
