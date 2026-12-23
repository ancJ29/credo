import { buildApp } from '@credo/bff';
import { FILED_LISTS } from '@credo/bff/filed';
import { newVersion } from '@credo/bff/ids';
import { joinByLink } from '@credo/bff/tests/join';
import { memoryStorage } from '@credo/bff/tests/memory-storage';
import {
  type ActivityClient,
  type ActivityEntry,
  ACTIONS,
  OWN_ACTIONS,
  addDays,
  AUTH_HEADER,
  CLIENT_HEADER,
  DEVICE_HEADER,
  SEED_DEVICE,
  clientLinkPath,
  CStorageError,
  clientListReplySchema,
  type CStorageClient,
  listImportRoute,
  listSetupSchema,
  storedOf,
  recordKeys,
  storedClientSchema,
  storedAccountSchema,
  storedLinkSchema,
  storedRosterSchema,
  sha256Hex,
  storedUserSchema,
  type DeliveryRequest,
  paymentStateOf,
  type Employee,
  type Order,
  type Reconciliation,
  type StaffSetupDoc,
  tenantConfigSchema,
  storedCustomersSchema,
  storedProductsSchema,
  byCode,
  FILED,
  type FiledKind,
  filedKindOf,
  madeOn,
  numberOrder,
  copyRoute,
  dayCopy,
  type StoredClosedDays,
  type StoredDeliveries,
  type StoredOrders,
  type StaffCopyData,
} from '@credo/shared';
import {
  DEMO_CLIENTS,
  DEMO_CODE,
  DEMO_CONFIG,
  DEMO_CUSTOMER_FIELDS,
  DEMO_CUSTOMERS,
  DEMO_PRODUCT_FIELDS,
  DEMO_DELIVERIES,
  DEMO_DELIVERY_PHOTOS,
  DEMO_EMPLOYEES,
  DEMO_MORE_EMPLOYEES,
  DEMO_LOGO,
  DEMO_INVITED_NAME,
  DEMO_OPERATOR_ID,
  DEMO_PASSKEYS,
  DEMO_PERSON_PASSKEYS,
  DEMO_PERSON_PASSKEYS_CODE,
  DEMO_SIGN_UPS,
  DEMO_ORDERS,
  DEMO_PHOTOS,
  DEMO_PRODUCTS,
  DEMO_RECONCILIATIONS,
  DEMO_ROOT_NAME,
  DEMO_STAFF_SETUP,
  DEMO_TEAM,
  DEMO_TODAY,
  OPERATOR_NAME,
} from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { daysAround } from './demo-days';
import { closeBodyOf, ROOT_NAME, seedClient, seedDemo, setDemoRootPassword } from './generator';
import { FORGETTING_SINK } from './running/photo-store';

const ORIGIN = 'http://localhost:3181';
/** The app on the generator's storage, as a stack's BFF is, with the address the operator opens. */
const appOn = (storage: CStorageClient) =>
  buildApp({
    storage,
    now: () => Date.now(),
    origin: ORIGIN,
    serviceKey: 'a-key',
    photoStore: FORGETTING_SINK.store,
    logger: false,
  });

describe('the demo generator', () => {
  it('The demo client is made by the operator’s create, its root signs in through the BFF, and the invited operator joins by the link', async () => {
    const { records, storage } = memoryStorage();

    const { rootPassword, invitedToken } = await seedDemo(storage);

    const index = storedClientSchema.parse(records.get(recordKeys.client(DEMO_CODE)));
    const keys = recordKeys.tenant(index.id);
    expect(storedUserSchema.parse(records.get(keys.user(ROOT_NAME))).root).toBe(true);
    const { config } = records.get(keys.settings) as { config: { record: unknown } };
    expect(tenantConfigSchema.parse(config.record)).toEqual(DEMO_CONFIG);
    expect(config.record).not.toHaveProperty('logo');
    expect(records.get(keys.picture('logo'))).toEqual({ picture: DEMO_LOGO });
    const app = appOn(storage);
    const root = (password: string) =>
      app.inject({
        method: 'POST',
        url: '/api/auth/sign-in',
        headers: { 'x-device-id': 'device-aaaa-0001', 'x-client-code': DEMO_CODE },
        payload: { name: ROOT_NAME, password },
      });
    expect((await root(rootPassword)).json()).toMatchObject({ user: { root: true } });
    expect((await root('not the password')).statusCode).toBe(401);
    const joined = await joinByLink(app, invitedToken, ORIGIN);
    expect(joined.session.operator.name).toBe(DEMO_INVITED_NAME);
  });

  it('The demo root’s password is replaced by the caller’s own, and the first one no longer signs in', async () => {
    const { storage } = memoryStorage();
    const { rootPassword } = await seedDemo(storage);

    await setDemoRootPassword(storage, 'a-password-of-my-own');

    const app = appOn(storage);
    const root = (password: string) =>
      app.inject({
        method: 'POST',
        url: '/api/auth/sign-in',
        headers: { 'x-device-id': 'device-aaaa-0001', 'x-client-code': DEMO_CODE },
        payload: { name: ROOT_NAME, password },
      });
    expect((await root('a-password-of-my-own')).json()).toMatchObject({ user: { root: true } });
    expect((await root(rootPassword)).statusCode).toBe(401);
  });

  it('The demo client holds the data set’s customers and products, each under a minted id, with the stocked flag as the data set has it', async () => {
    const { records, storage } = memoryStorage();
    await seedDemo(storage);

    const index = storedClientSchema.parse(records.get(recordKeys.client(DEMO_CODE)));
    const keys = recordKeys.tenant(index.id);
    const customers = storedCustomersSchema.parse(records.get(keys.customers)).records;
    const products = storedProductsSchema.parse(records.get(keys.products)).records;

    // the form a record is stamped with when the list is written is not the data set's
    const withoutId = ({
      id: _id,
      schemaVersion: _form,
      ...row
    }: {
      id: string;
      schemaVersion?: string;
    }) => row;
    expect(customers.map(({ record }) => withoutId(record))).toEqual(DEMO_CUSTOMERS.map(withoutId));
    expect(products.map(({ record }) => withoutId(record))).toEqual(DEMO_PRODUCTS.map(withoutId));
    // the company's own fields of its customers are set, as the root sets them, for the values the customers hold
    const setup = storedOf(listSetupSchema).parse(
      (records.get(keys.settings) as Record<string, { record: unknown }>)['customer-setup'].record,
    );
    expect(setup.customFields).toEqual(DEMO_CUSTOMER_FIELDS);
    // and the same for the products'
    const productSetup = storedOf(listSetupSchema).parse(
      (records.get(keys.settings) as Record<string, { record: unknown }>)['product-setup'].record,
    );
    expect(productSetup.customFields).toEqual(DEMO_PRODUCT_FIELDS);
    expect(DEMO_PRODUCTS.some((one) => !one.stocked)).toBe(true);
    expect(products.some(({ record }) => !record.stocked)).toBe(true);
  });

  it('The demo client’s closed days record the cash as paid, and three open orders are paid by hand by transfer: two in part and one whole', async () => {
    const { records, storage } = memoryStorage();
    await seedDemo(storage);

    const held = [...records.values()].flatMap((value) => {
      const list = value as { records?: { record: Order }[] };
      return (list.records ?? []).flatMap(({ record }) =>
        record.payments === undefined ? [] : [record],
      );
    });
    const byHand = held.filter(({ payments }) => payments!.every(({ from }) => from === undefined));
    expect(byHand.map(({ payments }) => payments![0].method)).toEqual([
      'transfer',
      'transfer',
      'transfer',
    ]);
    expect(byHand.map((order) => paymentStateOf({ ...order, total: order.total! })).sort()).toEqual(
      ['paid', 'partial', 'partial'],
    );
    // the closes recorded each delivered note's cash: a payment from the note, in cash
    const closed = held.filter(({ payments }) => payments!.some(({ from }) => from !== undefined));
    expect(closed.length).toBeGreaterThan(0);
    expect(closed.every(({ payments }) => payments!.every(({ method }) => method === 'cash'))).toBe(
      true,
    );
  });

  it('stops the run when a list’s import is refused', async () => {
    const { storage } = memoryStorage();
    const down: CStorageClient = {
      ...storage,
      putRecord: (key, data, ifTag) =>
        key.includes('.products.')
          ? Promise.reject(new CStorageError(503, 'down'))
          : storage.putRecord(key, data, ifTag),
    };

    await expect(seedDemo(down)).rejects.toThrow(
      `POST ${listImportRoute('products')} answered 503`,
    );
  });

  it('The operators are the data set’s: the active one with its two passkeys at their fixed times, the invited one with a link the first made, and nothing readable stored: hashes alone', async () => {
    const { records, storage } = memoryStorage();

    const { rootPassword, invitedToken, operatorHandle, operatorPasskey } = await seedDemo(storage);

    const all = JSON.stringify([...records]);
    expect(all).not.toContain(operatorPasskey.privateKey);
    expect(operatorPasskey.id).toBe(DEMO_PASSKEYS[0].id);
    expect(Buffer.from(operatorPasskey.userHandle, 'base64url').toString()).toBe(DEMO_OPERATOR_ID);
    expect(all).not.toContain(rootPassword);
    expect(all).not.toContain(invitedToken);
    expect(all).not.toContain(operatorHandle.split('.')[1]);
    const roster = storedRosterSchema.parse(records.get(recordKeys.operatorRoster));
    expect(roster.operators).toEqual([
      expect.objectContaining({
        id: DEMO_OPERATOR_ID,
        name: OPERATOR_NAME,
        state: 'active',
        addedBy: null,
      }),
      expect.objectContaining({
        id: DEMO_TEAM[1].id,
        name: DEMO_TEAM[1].name,
        state: 'active',
        addedAt: DEMO_TEAM[1].addedAt,
      }),
      expect.objectContaining({
        name: DEMO_INVITED_NAME,
        state: 'invited',
        addedBy: DEMO_OPERATOR_ID,
        addedAt: DEMO_TEAM[2].addedAt,
      }),
    ]);
    const held = storedAccountSchema.parse(
      records.get(recordKeys.operatorAccount(DEMO_OPERATOR_ID)),
    );
    expect(held.linkHash).toBeNull();
    expect(held.signedInAt).toBe(DEMO_TEAM[0].signedInAt);
    const colleague = storedAccountSchema.parse(
      records.get(recordKeys.operatorAccount(DEMO_TEAM[1].id)),
    );
    expect([colleague.passkeys.length, colleague.signedInAt]).toEqual([
      DEMO_TEAM[1].passkeys,
      DEMO_TEAM[1].signedInAt,
    ]);
    expect(
      held.passkeys.map(({ id, name, addedAt, lastUsedAt }) => ({
        id,
        name: name ?? null,
        addedAt,
        lastUsedAt,
      })),
    ).toEqual(DEMO_PASSKEYS);
    for (const { publicKey } of held.passkeys) {
      const key = Buffer.from(publicKey, 'base64url');
      expect([key.length, key[0]]).toEqual([77, 0xa5]);
    }
    const invited = storedAccountSchema.parse(
      records.get(recordKeys.operatorAccount(roster.operators[2].id)),
    );
    expect(invited.passkeys).toEqual([]);
    expect(invited.signedInAt).toBeNull();
    const hash = await sha256Hex(invitedToken);
    expect(invited.linkHash).toBe(hash);
    expect(storedLinkSchema.parse(records.get(recordKeys.operatorLink(hash)))).toMatchObject({
      operatorId: roster.operators[2].id,
      madeBy: DEMO_OPERATOR_ID,
    });
    // Made at the data set's fixed time, its link still ends after the stack's own clock.
    expect(
      storedLinkSchema.parse(records.get(recordKeys.operatorLink(hash))).endsAt,
    ).toBeGreaterThan(Date.now());
  });

  it('The active operator is signed in by the handle the seed gives, and its passkeys read through the BFF as the fake’s do', async () => {
    const { storage } = memoryStorage();
    const { operatorHandle } = await seedDemo(storage);
    const app = appOn(storage);
    const headers = { 'x-auth-id': operatorHandle, [DEVICE_HEADER]: SEED_DEVICE };

    const me = await app.inject({ method: 'GET', url: '/api/operator/me', headers });
    const listed = await app.inject({ method: 'GET', url: '/api/operator/passkeys', headers });

    expect(me.json()).toEqual({ operator: { id: DEMO_OPERATOR_ID, name: OPERATOR_NAME } });
    expect(listed.json()).toEqual({
      passkeys: DEMO_PASSKEYS.map((passkey, index) => ({ ...passkey, current: index === 0 })),
    });
  });

  it('A stack holds the data set’s one waiting request at its day, which the operator’s list shows as the fake’s does', async () => {
    const { storage } = memoryStorage();
    const { operatorHandle } = await seedDemo(storage);
    const app = appOn(storage);

    const listed = await app.inject({
      method: 'GET',
      url: '/api/operator/sign-ups',
      headers: { 'x-auth-id': operatorHandle, [DEVICE_HEADER]: SEED_DEVICE },
    });

    expect(listed.statusCode).toBe(200);
    expect(listed.json()).toEqual({ signUps: DEMO_SIGN_UPS });
    // The request holds its three boxes and the day, and no password hash.
    const kept = await storage.getRecord(recordKeys.signUp(DEMO_SIGN_UPS[0]?.code ?? ''));
    expect(Object.keys(kept?.data as object).sort()).toEqual([
      'contactName',
      'contactPhone',
      'name',
      'sentAt',
    ]);
  });

  it('The data set names the root as the BFF does, so the fake’s sign-in is the real one’s', () => {
    expect(DEMO_ROOT_NAME).toBe(ROOT_NAME);
  });

  it('makes a link of its own for each stack', async () => {
    const [one, two] = [
      await seedDemo(memoryStorage().storage),
      await seedDemo(memoryStorage().storage),
    ];

    expect(one.invitedToken).not.toBe(two.invitedToken);
    expect(one.invitedToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('never seeds over a service that holds data, the operator’s or the demo client’s', async () => {
    const { storage } = memoryStorage();
    // each refusal is read at the key the seeding stopped on, the last record it read or
    // wrote: the same words come from every one of them
    const stoppedAt = async () => {
      const tried: string[] = [];
      const spy: CStorageClient = {
        ...storage,
        getRecord: (key) => {
          tried.push(key);
          return storage.getRecord(key);
        },
        putRecord: (key, data, ifTag) => {
          tried.push(key);
          return storage.putRecord(key, data, ifTag);
        },
      };
      await expect(seedDemo(spy)).rejects.toThrow(
        'the service already holds data: not seeded over',
      );
      return tried[tried.length - 1];
    };
    await seedDemo(storage);
    expect(await stoppedAt()).toBe(recordKeys.operatorRoster);

    // the operator's line gone, the operator's account still there
    await storage.removeRecord(recordKeys.operatorRoster);
    expect(await stoppedAt()).toBe(recordKeys.operatorAccount(DEMO_OPERATOR_ID));

    // the operator's account gone too, the colleague's account still there
    await storage.removeRecord(recordKeys.operatorRoster);
    await storage.removeRecord(recordKeys.operatorAccount(DEMO_OPERATOR_ID));
    expect(await stoppedAt()).toBe(recordKeys.operatorAccount(DEMO_TEAM[1].id));

    // the colleague's account gone too, the demo client still there
    await storage.removeRecord(recordKeys.operatorRoster);
    await storage.removeRecord(recordKeys.operatorAccount(DEMO_OPERATOR_ID));
    await storage.removeRecord(recordKeys.operatorAccount(DEMO_TEAM[1].id));
    expect(await stoppedAt()).toBe(recordKeys.client(DEMO_CODE));

    // the demo client gone too, one of the data set's other clients still there
    await storage.removeRecord(recordKeys.operatorRoster);
    await storage.removeRecord(recordKeys.operatorAccount(DEMO_OPERATOR_ID));
    await storage.removeRecord(recordKeys.operatorAccount(DEMO_TEAM[1].id));
    await storage.removeRecord(recordKeys.client(DEMO_CODE));
    expect(await stoppedAt()).toBe(
      recordKeys.client(DEMO_CLIENTS.find((client) => client.code !== DEMO_CODE)!.code),
    );
  });

  it('The stack’s operator lists the data set’s three clients with their fixed days, the demo company’s name as made, and newest first', async () => {
    const { storage } = memoryStorage();
    const { invitedToken } = await seedDemo(storage);
    const app = appOn(storage);
    const { session } = await joinByLink(app, invitedToken, ORIGIN);

    const listed = await app.inject({
      method: 'GET',
      url: '/api/operator/clients',
      headers: { 'x-auth-id': session.authId, [DEVICE_HEADER]: 'device-aaaa-0001' },
    });

    expect(clientListReplySchema.parse(listed.json()).clients).toEqual(
      [...DEMO_CLIENTS]
        .sort((a, b) => b.madeAt - a.madeAt)
        .map((client) => ({ ...client, link: clientLinkPath(client.code), box: 'home' })),
    );
  });

  it('The demo environment’s history is written to the audit service over what the generator made: two weeks of acts in batches, each on a record or person the stack holds, only the acts that exist, and the week’s orders and deliveries by their numbers', async () => {
    const { storage } = memoryStorage();
    const batches: ActivityEntry[][] = [];
    const none = () => Promise.resolve({ entries: [], next: null });
    const activity: ActivityClient = {
      mintToken: () => Promise.resolve('token'),
      readTarget: none,
      readActor: none,
      log: (entries) => {
        batches.push(entries);
        return Promise.resolve();
      },
    };
    const { code } = await seedClient(
      storage,
      'walk-log',
      undefined,
      undefined,
      FORGETTING_SINK,
      DEMO_MORE_EMPLOYEES,
      activity,
    );

    const entries = batches.flat();
    expect(batches.length).toBeGreaterThan(0);
    for (const batch of batches) expect(batch.length).toBeLessThanOrEqual(200);
    expect(entries.length).toBeGreaterThan(100);
    // oldest first, the order the log is written in; every act one the log knows, the person's own
    const times = entries.map((entry) => Date.parse(entry.timestamp));
    expect(times).toEqual([...times].sort((a, b) => a - b));
    const own = new Set<string>(OWN_ACTIONS);
    for (const entry of entries) {
      expect(Object.keys(ACTIONS)).toContain(entry.action);
      expect(own.has(entry.action), entry.action).toBe(true);
      expect(entry.memo).toMatchObject({ outcome: 'saved' });
    }
    // two weeks of the kinds a person sees: orders made and sent, deliveries, lists, people, settings
    const kinds = new Set(entries.map((entry) => entry.action));
    for (const kind of [
      'order.create',
      'order.confirm',
      'order.cancel',
      'delivery.photo',
      'delivery.deliver',
      'customer.save',
      'product.save',
      'employee.create',
      'employee.save',
      'reconciliation.close',
      'config.save',
    ])
      expect(kinds.has(kind as ActivityEntry['action']), kind).toBe(true);
    // an order's line carries its number and day, which the page names it by
    const order = entries.find((entry) => entry.action === 'order.create');
    expect(order?.memo.after).toMatchObject({ number: DEMO_ORDERS[0]?.number });
    expect(entries.every((entry) => entry.clientId === entries[0]?.clientId)).toBe(true);
    // the log is written over the client the stack made, and no other
    expect(code).toBe('walk-log');
  });

  it('The demo environment’s thirty more people are added after the data set’s own, through the same routes: listed with their units, locked ones locked, none in a unit where they have none; a client made with none holds the 8', async () => {
    const { storage } = memoryStorage();
    const { code, rootPassword } = await seedClient(
      storage,
      'walk-more',
      undefined,
      undefined,
      FORGETTING_SINK,
      DEMO_MORE_EMPLOYEES,
    );
    const app = appOn(storage);
    const headers = { [CLIENT_HEADER]: code, [DEVICE_HEADER]: 'device-aaaa-0001' };
    const { authId } = (
      await app.inject({
        method: 'POST',
        url: '/api/auth/sign-in',
        headers,
        payload: { name: ROOT_NAME, password: rootPassword },
      })
    ).json<{ authId: string }>();
    const listed = (
      await app.inject({
        method: 'GET',
        url: copyRoute('staff'),
        headers: { ...headers, [AUTH_HEADER]: authId },
      })
    ).json<{ data: StaffCopyData }>();
    const employees = listed.data.people.map(({ employee }) => employee);
    expect(employees).toHaveLength(38);
    const link = (unit: { name: string } | null) => unit?.name ?? null;
    const shape = (person: Employee) => ({
      code: person.code,
      name: person.name,
      department: link(person.department),
      position: link(person.position),
      archived: person.archived,
      extra: person.extra,
    });
    expect(
      employees
        .filter((person) => DEMO_MORE_EMPLOYEES.some((m) => m.code === person.code))
        .map(shape),
    ).toEqual([...DEMO_MORE_EMPLOYEES].sort((a, b) => (a.code < b.code ? -1 : 1)).map(shape));
    expect(employees.filter((person) => person.archived)).toHaveLength(5);
  });

  it('A client made through the stack’s seed door is made now, and one given a time is made then', async () => {
    const { records, storage } = memoryStorage();
    const before = Date.now();
    await seedClient(storage, 'walk-1');
    await seedClient(storage, 'walk-2', 42);

    expect(
      storedClientSchema.parse(records.get(recordKeys.client('walk-1'))).madeAt,
    ).toBeGreaterThanOrEqual(before);
    expect(storedClientSchema.parse(records.get(recordKeys.client('walk-2'))).madeAt).toBe(42);
  });

  describe('one data set for the fake and the stack', () => {
    /** A call to the BFF over this storage, as the person holding `authId` (the root's when none). */
    function bff(storage: CStorageClient, code: string) {
      const app = appOn(storage);
      const call = (
        method: 'GET' | 'POST',
        url: string,
        authId?: string,
        payload?: Record<string, unknown>,
      ) =>
        app.inject({
          method,
          url,
          headers: {
            'x-client-code': code,
            'x-device-id': 'device-aaaa-0001',
            ...(authId ? { 'x-auth-id': authId } : {}),
          },
          payload,
        });
      const signIn = async (name: string, password: string) => {
        const reply = await call('POST', '/api/auth/sign-in', undefined, { name, password });
        return reply.statusCode === 200 ? reply.json<{ authId: string }>().authId : null;
      };
      return { call, signIn };
    }

    /** The company's people as the staff's copy answers them. */
    const employeesOf = async (call: ReturnType<typeof bff>['call'], authId: string) =>
      (await call('GET', copyRoute('staff'), authId))
        .json<{ data: StaffCopyData }>()
        .data.people.map(({ employee }) => employee)
        .sort(byCode);

    it('The staff the BFF lists are the data set’s people, in the units its setup names, with what each holds', async () => {
      const { storage } = memoryStorage();
      const { code, rootPassword } = await seedClient(storage, 'walk-1');
      const { call, signIn } = bff(storage, code);
      const root = (await signIn(ROOT_NAME, rootPassword))!;

      const listed = { employees: await employeesOf(call, root) };
      const setup = (await call('GET', '/api/staff-setup', root)).json<StaffSetupDoc>().setup;

      const nameless = ({ id: _id, ...unit }: { id: string }) => unit;
      expect(setup.departments.map(nameless)).toEqual(DEMO_STAFF_SETUP.departments.map(nameless));
      expect(setup.positions.map(nameless)).toEqual(DEMO_STAFF_SETUP.positions.map(nameless));
      // The field switches, the company's own fields and the numbering are the data set's too.
      expect(setup.fields).toEqual(DEMO_STAFF_SETUP.fields);
      expect(setup.customFields).toEqual(DEMO_STAFF_SETUP.customFields);
      expect(setup.numbering).toEqual(DEMO_STAFF_SETUP.numbering);
      const link = (unit: { name: string } | null) => unit?.name ?? null;
      const shape = (person: Employee) => ({
        code: person.code,
        name: person.name,
        department: link(person.department),
        position: link(person.position),
        permissions: person.permissions,
        archived: person.archived,
        extra: person.extra,
      });
      expect(listed.employees.map(shape)).toEqual(
        [...DEMO_EMPLOYEES].sort((a, b) => (a.code < b.code ? -1 : 1)).map(shape),
      );
      // A person's unit is the one the setup now holds under its minted id.
      for (const person of listed.employees) {
        const held = setup.departments.find((unit) => unit.id === person.department?.id);
        expect(held?.name ?? null, person.code).toBe(link(person.department));
      }
    });

    it('A stack’s company holds the data set’s two passkeys for EMP-0001 at their days, which the person’s own list shows, and no one else holds any', async () => {
      const { storage } = memoryStorage();
      const { code, people } = await seedClient(storage, 'walk-19');
      const { call, signIn } = bff(storage, code);
      const lan = (await signIn(DEMO_PERSON_PASSKEYS_CODE, people[DEMO_PERSON_PASSKEYS_CODE]))!;

      const listed = (await call('GET', '/api/auth/passkeys', lan)).json<{
        passkeys: {
          id: string;
          name: string | null;
          addedAt: number;
          lastUsedAt: number | null;
          current: boolean;
        }[];
      }>();

      expect(listed.passkeys).toEqual(
        DEMO_PERSON_PASSKEYS.map(({ id, name, addedAt, lastUsedAt }) => ({
          id,
          name,
          addedAt,
          lastUsedAt,
          current: false,
        })),
      );
      const others = (await storage.listRecords('tenant.')).records.filter((record) =>
        record.key.includes('.passkeys.'),
      );
      expect(others).toHaveLength(1);
    });

    it('The week of orders and requests the BFF lists is the data set’s, with its numbers, days, states, drivers and times', async () => {
      const { storage } = memoryStorage();
      const kept = new Map<string, Buffer>();
      const { code, rootPassword } = await seedClient(storage, 'walk-1', undefined, undefined, {
        store: FORGETTING_SINK.store,
        keep: (address, bytes) => void kept.set(new URL(address).pathname, bytes),
      });
      const { call, signIn } = bff(storage, code);
      const root = (await signIn(ROOT_NAME, rootPassword))!;

      const orders: Order[] = [];
      const requests: DeliveryRequest[] = [];
      for (let back = 6; back >= -1; back--) {
        const day = addDays(DEMO_TODAY, -back);
        orders.push(
          ...(await call('GET', copyRoute(dayCopy('orders', day)), root))
            .json<{ data: StoredOrders }>()
            .data.records.map(({ record }) => record),
        );
        requests.push(
          ...(await call('GET', copyRoute(dayCopy('deliveries', day)), root))
            .json<{ data: StoredDeliveries }>()
            .data.records.map(({ record }) => record),
        );
      }

      const orderShape = (order: Order) => ({
        number: order.number,
        day: order.day,
        state: order.state,
        customer: 'code' in order.customer ? order.customer.code : '',
        lines: order.lines.map((line) => [line.code, line.quantity, line.amount]),
        total: order.total,
        request: order.request && [
          order.request.number,
          order.request.day,
          order.request.driver.code,
        ],
        madeAt: order.madeAt,
      });
      const requestShape = (request: DeliveryRequest) => ({
        number: request.number,
        day: request.day,
        state: request.state,
        driver: request.driver.code,
        order: request.order.number,
        total: request.total,
        collect: request.collect,
        madeAt: request.madeAt,
        deliveredAt: request.deliveredAt,
      });
      const byNumber = <T extends { number: string }>(a: T, b: T) =>
        numberOrder(a.number, b.number);
      expect(orders.map(orderShape).sort(byNumber)).toEqual(
        DEMO_ORDERS.map(orderShape).sort(byNumber),
      );
      expect(requests.map(requestShape).sort(byNumber)).toEqual(
        DEMO_DELIVERIES.map(requestShape).sort(byNumber),
      );
      // each delivered request holds its drawn photo: the route's address names an object the seed
      // sent, with the drawn picture's bytes
      for (const request of requests.filter((one) => one.state === 'delivered')) {
        const mine = DEMO_DELIVERIES.find((one) => one.number === request.number)!;
        const { photos } = (await call('GET', `/api/deliveries/${request.id}/photo`, root)).json<{
          photos: { url: string }[];
        }>();
        const drawn = DEMO_DELIVERY_PHOTOS[mine.id].map((one) =>
          Buffer.from(one.split(',')[1], 'base64'),
        );
        expect(photos, request.number).toHaveLength(drawn.length);
        photos.forEach(({ url }, at) =>
          expect(kept.get(new URL(url).pathname)?.equals(drawn[at]), request.number).toBe(true),
        );
      }
    });

    it('A close names the cash only for a day whose delivered notes hold a total: none for a day with none to collect', () => {
      const note = DEMO_DELIVERIES.find((one) => one.state === 'delivered' && one.total)!;
      const id = note.driver.id;
      expect(closeBodyOf([note], id)).toEqual({
        delivered: [note.id],
        waiting: [],
        handedIn: note.total,
        shown: note.total,
      });
      // the same note with no total, or only cancelled: no cash is sent, and none is asked
      const unpriced = { ...note, total: undefined };
      expect(closeBodyOf([unpriced], id)).toEqual({ delivered: [note.id], waiting: [] });
      expect(closeBodyOf([{ ...note, state: 'cancelled' }], id)).toEqual({
        delivered: [],
        waiting: [],
      });
    });

    it('The data set’s past days are closed through the route, as EMP-0001 at the time the data set gives, with its cash and its requests, and today’s are open', async () => {
      const { storage } = memoryStorage();
      const { code, rootPassword } = await seedClient(storage, 'walk-1');
      const { call, signIn } = bff(storage, code);
      const root = (await signIn(ROOT_NAME, rootPassword))!;
      const closed: Reconciliation[] = [];
      for (let back = 6; back >= 0; back--) {
        const day = addDays(DEMO_TODAY, -back);
        closed.push(
          ...(await call('GET', copyRoute(dayCopy('closed-days', day)), root))
            .json<{ data: StoredClosedDays }>()
            .data.records.map(({ record }) => record),
        );
      }
      const shape = (one: Reconciliation) => ({
        day: one.day,
        driver: one.driver.code,
        requests: one.requests.map((request) => [request.number, request.total]),
        toCollect: one.toCollect,
        handedIn: one.handedIn,
        difference: one.difference,
        closedBy: one.closedBy.code,
        closedAt: one.closedAt,
      });

      expect(closed.map(shape)).toEqual(DEMO_RECONCILIATIONS.map(shape));
      expect(closed.some((one) => one.day === DEMO_TODAY)).toBe(false);
    });

    describe('the local copy’s days around today', () => {
      /** A calendar day and a Vietnam time of it, in milliseconds. */
      const vietnamAt = (day: string, time: string) => {
        const [year, month, date] = day.split('-').map(Number) as [number, number, number];
        const [hour, minute] = time.split(':').map(Number) as [number, number];
        return Date.UTC(year, month - 1, date, hour - 7, minute);
      };
      const TODAY = '2026-03-11';

      /** The company seeded with `around` set, and each day's orders, requests and closings read back. */
      async function seededAround(around: number) {
        const { storage } = memoryStorage();
        const { code, rootPassword } = await seedClient(
          storage,
          'around-1',
          undefined,
          undefined,
          FORGETTING_SINK,
          [],
          undefined,
          around,
        );
        const { call, signIn } = bff(storage, code);
        const root = (await signIn(ROOT_NAME, rootPassword))!;
        const orders: Order[] = [];
        const requests: DeliveryRequest[] = [];
        const closed: Reconciliation[] = [];
        for (let offset = -15; offset <= 8; offset++) {
          const day = addDays(TODAY, offset);
          orders.push(
            ...(await call('GET', copyRoute(dayCopy('orders', day)), root))
              .json<{ data: StoredOrders }>()
              .data.records.map(({ record }) => record),
          );
          requests.push(
            ...(await call('GET', copyRoute(dayCopy('deliveries', day)), root))
              .json<{ data: StoredDeliveries }>()
              .data.records.map(({ record }) => record),
          );
          closed.push(
            ...(await call('GET', copyRoute(dayCopy('closed-days', day)), root))
              .json<{ data: StoredClosedDays }>()
              .data.records.map(({ record }) => record),
          );
        }
        return { orders, requests, closed };
      }

      it('makes each day’s orders as the days say: a draft alone, both cancels, the delivered ones with a time, and the past days closed', async () => {
        const now = vietnamAt(TODAY, '12:00');
        const { orders, requests, closed } = await seededAround(now);
        const specs = daysAround(TODAY);
        const around = orders.filter((one) => one.day >= addDays(TODAY, -14));

        expect(around).toHaveLength(specs.length);
        const count = (kind: string) => specs.filter((one) => one.kind === kind).length;
        // a draft and an order not yet given its delivery note have no request
        const placed = specs.filter((one) => one.kind !== 'draft' && one.kind !== 'ungiven');
        expect(around.filter((one) => one.state === 'draft')).toHaveLength(count('draft'));
        expect(around.filter((one) => one.state === 'cancelled')).toHaveLength(
          count('order-cancelled'),
        );
        const aroundRequests = requests.filter(
          (one) => one.day >= addDays(TODAY, -14) && one.day <= addDays(TODAY, 7),
        );
        expect(aroundRequests).toHaveLength(placed.length);
        expect(aroundRequests.filter((one) => one.state === 'cancelled')).toHaveLength(
          count('request-cancelled') + count('order-cancelled'),
        );
        const delivered = aroundRequests.filter((one) => one.state === 'delivered');
        expect(delivered).toHaveLength(count('delivered'));
        for (const one of delivered) expect(one.deliveredAt).toBeDefined();
        // a time of today past the moment of the run is held at it
        for (const one of around.filter((one) => one.day === TODAY)) {
          expect(one.madeAt).toBeLessThanOrEqual(now);
        }
        // a driver's day before today is closed unless one of its requests still waits (a late delivery, "Trễ"): a day
        // is closed where some driver has no waiting request, and none of today's or later
        const driverDays = new Map<string, boolean>();
        for (const one of placed.filter((spec) => spec.sentFor! < TODAY)) {
          const key = `${one.sentFor!}|${one.driver!}`;
          driverDays.set(key, (driverDays.get(key) ?? false) || one.kind === 'waiting');
        }
        const closedDays = [...new Set(closed.map((one) => one.day))].sort();
        expect(closedDays).toEqual(
          [
            ...new Set(
              [...driverDays].filter(([, waiting]) => !waiting).map(([key]) => key.split('|')[0]),
            ),
          ].sort(),
        );
      });

      it('keeps the days’ own times when the run is before seven in the morning in Vietnam', async () => {
        const { orders } = await seededAround(vietnamAt(TODAY, '05:00'));
        const specs = daysAround(TODAY).filter((one) => one.day === TODAY);
        const mine = orders
          .filter((one) => one.day === TODAY)
          .map((one) => one.madeAt)
          .sort();

        expect(mine).toEqual(specs.map((one) => vietnamAt(TODAY, one.time)).sort());
        expect(Math.max(...mine)).toBeGreaterThan(vietnamAt(TODAY, '05:00'));
      });
    });

    it('Each photo the data set holds is on its person, and no one else has one', async () => {
      const { storage } = memoryStorage();
      const { code, rootPassword } = await seedClient(storage, 'walk-1');
      const { call, signIn } = bff(storage, code);
      const root = (await signIn(ROOT_NAME, rootPassword))!;
      const listed = { employees: await employeesOf(call, root) };

      const photoOf = async (person: Employee) =>
        (await call('GET', `/api/employees/${person.id}/photo`, root)).json<{
          photo: string | null;
        }>().photo;
      const held = Object.fromEntries(
        await Promise.all(
          listed.employees.map(async (person): Promise<[string, string | null]> => [
            person.code,
            await photoOf(person),
          ]),
        ),
      );

      const expected = Object.fromEntries(
        DEMO_EMPLOYEES.map((person) => [person.code, DEMO_PHOTOS[person.id] ?? null]),
      );
      expect(Object.values(expected).filter((photo) => photo !== null)).toHaveLength(
        Object.keys(DEMO_PHOTOS).length,
      );
      expect(held).toEqual(expected);
    });

    it('Each data-set person signs in with the first password the generator returns, except the one the data set gives no sign-in', async () => {
      const { storage } = memoryStorage();
      const { code, people } = await seedClient(storage, 'walk-1');
      const { call, signIn } = bff(storage, code);

      const withSignIn = DEMO_EMPLOYEES.filter((person) => person.code !== 'EMP-0007');
      expect(Object.keys(people).sort()).toEqual(withSignIn.map((person) => person.code).sort());
      for (const person of withSignIn.filter((p) => !p.archived)) {
        expect(await signIn(person.code, people[person.code]), person.code).not.toBeNull();
        expect(await signIn(person.code, 'not the password'), person.code).toBeNull();
      }
      expect(await signIn('EMP-0008', people['EMP-0008'])).toBeNull();
      expect(await signIn('EMP-0007', 'any password at all')).toBeNull();
      // What the data set gives the office person is what the BFF resolves for them.
      const office = (await signIn('EMP-0001', people['EMP-0001']))!;
      const me = (await call('GET', '/api/auth/me', office)).json<{
        user: { permissions: Record<string, boolean> };
      }>();
      expect(me.user.permissions).toMatchObject({
        'staff.canView': true,
        'staff.canCreate': true,
        'staff.canEdit': true,
        'staff.canDelete': true,
      });
      const driver = (await signIn('EMP-0005', people['EMP-0005']))!;
      expect((await call('GET', '/api/staff-setup', driver)).statusCode).toBe(403);
    });

    it('Each full run starts on a client of its own: a second client holds the data set afresh, whatever the first was changed to, and a code taken is refused', async () => {
      const { storage } = memoryStorage();
      const first = await seedClient(storage, 'walk-1');
      const one = bff(storage, 'walk-1');
      const root = (await one.signIn(ROOT_NAME, first.rootPassword))!;
      await one.call('POST', '/api/employees', root, {
        name: 'Mai Linh',
        code: 'EMP-0100',
        extra: {},
      });

      const second = await seedClient(storage, 'walk-2');
      const two = bff(storage, 'walk-2');
      const other = (await two.signIn(ROOT_NAME, second.rootPassword))!;

      const count = async (b: ReturnType<typeof bff>, authId: string) =>
        (await employeesOf(b.call, authId)).length;
      expect(await count(one, root)).toBe(DEMO_EMPLOYEES.length + 1);
      expect(await count(two, other)).toBe(DEMO_EMPLOYEES.length);
      expect(second.rootPassword).not.toBe(first.rootPassword);
      await expect(seedClient(storage, 'walk-1')).rejects.toThrow('not seeded over');
    });

    it('No record of the demo company holds a code but as words beside an id: no key or field names one, and a value that is one stands with its record’s id', async () => {
      const { records, storage } = memoryStorage();
      await seedClient(storage, 'walk-1');
      const codes = new Set(
        [...DEMO_EMPLOYEES, ...DEMO_CUSTOMERS, ...DEMO_PRODUCTS].flatMap(({ code }) => [
          code,
          code.toLowerCase(),
        ]),
      );
      const bare: string[] = [];
      const read = (where: string, value: unknown, beside: object = {}) => {
        if (typeof value === 'string') {
          const words = where.endsWith('.code') && ('id' in beside || 'productId' in beside);
          if (codes.has(value) && !words) bare.push(where);
        } else if (Array.isArray(value)) {
          value.forEach((one, at) => read(`${where}[${at}]`, one));
        } else if (value && typeof value === 'object') {
          for (const [name, one] of Object.entries(value)) {
            // a field named by a code, as a debt kept under its customer's: the code is no pointer
            if (codes.has(name)) bare.push(`${where}.${name}`);
            read(`${where}.${name}`, one, value);
          }
        }
      };
      for (const [key, data] of records) {
        if (key.startsWith('tenant.') && key.split('.').some((part) => codes.has(part))) {
          bare.push(key.replace(/^tenant\.[^.]*\./, ''));
        }
        read(
          key
            .replace(/^tenant\.[^.]*\./, '')
            .replace(/\d{4}-\d{2}-\d{2}/, 'day')
            .replace(/^session\.[^.]+/, 'session'),
          data,
        );
      }
      expect([...new Set(bare.map((where) => where.replace(/\[\d+\]/g, '[]')))]).toEqual([]);
    });

    it('Every text of a stored record that reads as a filed id is in its kind’s list of the day it says, and every pointer at a filed record is one of its kind’s ids', async () => {
      const { records, storage } = memoryStorage();
      await seedClient(storage, 'walk-1');
      const tenant = [...records.keys()]
        .map((key) => /^tenant\.([^.]+)\./.exec(key)?.[1])
        .find((id) => id !== undefined)!;
      /** The field a pointer at each filed kind is named by, in a record that points at one: a kind added to
       * `FILED` is named here, or this does not compile. */
      const POINTER: Record<FiledKind, string> = {
        orders: 'order',
        deliveries: 'request',
        stockMoves: 'stockMove',
      };
      const kinds = Object.keys(FILED) as FiledKind[];
      const readsAs: string[] = [];
      const lost: string[] = [];
      const wrong: string[] = [];
      const read = (where: string, value: unknown, parent: string | null = null) => {
        if (typeof value === 'string') {
          const kind = filedKindOf(value);
          if (kind) {
            readsAs.push(kind);
            const list = records.get(FILED_LISTS[kind](madeOn(value)!).key(tenant)) as
              { records: { record: { id: string } }[] } | undefined;
            if (!list?.records.some(({ record }) => record.id === value)) lost.push(where);
          }
        } else if (Array.isArray(value)) {
          value.forEach((one, at) => read(`${where}[${at}]`, one, parent));
        } else if (value && typeof value === 'object') {
          for (const [name, one] of Object.entries(value)) {
            // a pointer: the id inside what a record keeps under the kind's name, or as `<kind>Id`
            for (const kind of kinds) {
              const pointed =
                name === POINTER[kind] ? (one as { id?: unknown } | null)?.id : undefined;
              const named: unknown = name === `${POINTER[kind]}Id` ? one : undefined;
              for (const id of [pointed, named]) {
                if (typeof id === 'string' && filedKindOf(id) !== kind)
                  wrong.push(`${where}.${name}`);
              }
            }
            read(`${where}.${name}`, one, name);
          }
        }
      };
      for (const [key, data] of records) {
        if (key.startsWith(`tenant.${tenant}.`)) {
          read(key.replace(/^tenant\.[^.]*\./, '').replace(/\d{4}-\d{2}-\d{2}/, 'day'), data);
        }
      }
      // the data set has orders, so the walk met some: it is no empty pass
      expect(readsAs).toContain('orders');
      expect(readsAs).toContain('deliveries');
      expect([...new Set(lost.map((where) => where.replace(/\[\d+\]/g, '[]')))]).toEqual([]);
      expect([...new Set(wrong.map((where) => where.replace(/\[\d+\]/g, '[]')))]).toEqual([]);
    });

    it('A data set the BFF would refuse stops the run, saying which call', async () => {
      const { storage } = memoryStorage();
      // The setup is saved over the version the run read, and moves in between: the BFF's 409.
      const refusing: CStorageClient = {
        ...storage,
        putRecord: async (key, data, ifTag) => {
          const held = key.endsWith('.settings') ? await storage.getRecord(key) : null;
          const part = (record: unknown) =>
            (record as { 'staff-setup'?: { v: string } } | undefined)?.['staff-setup']?.v;
          if (held && part(data) !== part(held.data)) {
            const raced = {
              'staff-setup': {
                v: newVersion(),
                record: { departments: [], positions: [], extra: {} },
              },
            };
            await storage.putRecord(key, { ...(held.data as object), ...raced }, held.tag);
          }
          return await storage.putRecord(key, data, ifTag);
        },
      };

      await expect(seedClient(refusing, 'walk-1')).rejects.toThrow(
        /PUT \/api\/staff-setup answered 409/,
      );
    });
  });
});
