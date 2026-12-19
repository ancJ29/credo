import {
  type CStorageClient,
  DEVICE_HEADER,
  customerRoutes,
  orderRoutes,
  productRoutes,
  parseQr,
  sha256Hex,
  type StoredSession,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { personCalls, staffTenant } from '../../tests/staff';
import { docIn } from '../../tests/lists';
import { deliverWithPhoto, ordersTenant } from '../../tests/orders';
import { DEVICE, seedEmployee, signIn } from '../../tests/tenant';
import { hashPassword } from '../calling/password';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

const { added, add, me } = personCalls;
type Tenant = Awaited<ReturnType<typeof staffTenant>>;

/** A company whose people may be sent an email, a QR code and an invitation. */
async function company(options: Parameters<typeof staffTenant>[1] = {}) {
  const t = await staffTenant(cs, options);
  await t.methods({ qr: true, email: true });
  return t;
}

async function person(t: Tenant, over: object = {}) {
  const reply = await added(t.rootCall, over);
  return {
    id: reply.employee.employee.id,
    version: reply.employee.version,
    password: reply.password as string,
  };
}

const status = async (t: Tenant, name: string, password: string) =>
  (await signIn(t.app, { name, password })).response.statusCode;

/** The session a sign-in by `name` opens, answered with who it names. */
async function nameOf(t: Tenant, name: string, password: string) {
  const { response, body } = await signIn(t.app, { name, password });
  expect(response.statusCode).toBe(200);
  const who = await me(t, body.authId);
  return who.json<{ user: { name: string } }>().user.name;
}

const recode = (t: Tenant, id: string, version: string, code: string) =>
  personCalls.recode(t.rootCall, id, version, code);

const email = (t: Tenant, id: string, version: string, to: string) =>
  t.rootCall.send('PUT', `/api/employees/${id}/email`, { version, email: to });

/** The link an invitation or a QR code opens, as `{ id, secret }`. */
async function oneTime(t: Tenant, id: string, kind: 'invite' | 'qr') {
  const reply = await t.rootCall.send('POST', `/api/employees/${id}/${kind}`);
  expect(reply.statusCode).toBe(200);
  const url = new URL(reply.json<{ link: string }>().link, 'http://x');
  return parseQr(url.searchParams.get(kind))!;
}

const open = (t: Tenant, one: { id: string; secret: string }) =>
  t.app.inject({
    method: 'POST',
    url: '/api/auth/sign-in-qr',
    headers: { [DEVICE_HEADER]: DEVICE },
    payload: one,
  });

describe('A person’s code changed signs nobody out and closes nothing: their account is theirs by their id', () => {
  it('keeps the session, the invitation, the QR code and the email, and the next sign-in takes the new code', async () => {
    const t = await company();
    const lan = await person(t, { code: 'EMP-1', name: 'Lan' });
    const bao = await person(t, { code: 'EMP-2', name: 'Bao' });
    const session = await signIn(t.app, { name: 'EMP-1', password: lan.password });
    const invitation = await oneTime(t, lan.id, 'invite');
    const qr = await oneTime(t, bao.id, 'qr');
    const set = await email(
      t,
      lan.id,
      (await personCalls.doc(t.rootCall, lan.id)).version,
      'lan@x.example',
    );
    const version = set.json<{ version: string }>().version;

    const changed = await recode(t, lan.id, version, 'NEW-1');
    expect(changed.statusCode).toBe(200);
    expect((await recode(t, bao.id, bao.version, 'NEW-2')).statusCode).toBe(200);

    expect((await me(t, session.body.authId)).statusCode).toBe(200);
    const opened = await open(t, invitation);
    expect(opened.statusCode).toBe(200);
    expect((await me(t, opened.json<{ authId: string }>().authId)).json()).toMatchObject({
      user: { name: 'Lan' },
    });
    expect((await open(t, qr)).statusCode).toBe(200);
    expect(await nameOf(t, 'lan@x.example', lan.password)).toBe('Lan');
    expect(await nameOf(t, 'new-1', lan.password)).toBe('Lan');
    expect(await status(t, 'EMP-1', lan.password)).toBe(401);
  });
});

describe('A code freed and given to another person never reaches the first person’s account', () => {
  it('opens the other person’s own account by the code, and the first person’s password, session, email and invitation stay the first’s', async () => {
    const t = await company();
    const lan = await person(t, { code: 'EMP-1', name: 'Lan' });
    const session = await signIn(t.app, { name: 'EMP-1', password: lan.password });
    const invitation = await oneTime(t, lan.id, 'invite');
    const set = await email(
      t,
      lan.id,
      (await personCalls.doc(t.rootCall, lan.id)).version,
      'lan@x.example',
    );
    await recode(t, lan.id, set.json<{ version: string }>().version, 'NEW-1');

    const bao = await person(t, { code: 'EMP-1', name: 'Bao' });

    // The code is Bao's now, with Bao's password alone.
    expect(await nameOf(t, 'EMP-1', bao.password)).toBe('Bao');
    expect(await status(t, 'EMP-1', lan.password)).toBe(401);
    // Lan's session, email, invitation and new code are Lan's still.
    expect((await me(t, session.body.authId)).json()).toMatchObject({ user: { name: 'Lan' } });
    expect(await nameOf(t, 'lan@x.example', lan.password)).toBe('Lan');
    expect(await status(t, 'lan@x.example', bao.password)).toBe(401);
    const opened = await open(t, invitation);
    expect(opened.statusCode).toBe(200);
    expect((await me(t, opened.json<{ authId: string }>().authId)).json()).toMatchObject({
      user: { name: 'Lan' },
    });
    // What is done to Bao is not done to Lan: a new password and a lock end Bao's sessions alone.
    const baoSession = await signIn(t.app, { name: 'EMP-1', password: bao.password });
    const lanSession = await signIn(t.app, { name: 'NEW-1', password: lan.password });
    await t.rootCall.send('PUT', `/api/employees/${bao.id}/password`, { password: null });
    await t.rootCall.send('POST', `/api/employees/${bao.id}/archive`, { version: bao.version });
    expect((await me(t, baoSession.body.authId)).statusCode).toBe(401);
    expect((await me(t, lanSession.body.authId)).statusCode).toBe(200);
    expect(await status(t, 'NEW-1', lan.password)).toBe(200);
  });
});

describe('A wait after wrong tries cannot be escaped by a change of code', () => {
  it('goes on under the new code: the sixth wrong try waits, and the right password is refused until the wait is over', async () => {
    const t = await company();
    const lan = await person(t, { code: 'EMP-1', name: 'Lan' });
    for (let wrong = 0; wrong < 5; wrong++) {
      expect(await status(t, 'EMP-1', 'Wrong-pass-9!')).toBe(401);
    }
    await recode(t, lan.id, lan.version, 'NEW-1');

    expect(await status(t, 'NEW-1', 'Wrong-pass-9!')).toBe(429);
    expect(await status(t, 'NEW-1', lan.password)).toBe(429);
    // The wait is the person's, not the name typed: their email meets it too, and their old code, which nobody holds now, meets none (a 401 at once).
    expect(await status(t, 'EMP-1', lan.password)).toBe(401);
    t.time.advance(31_000);
    expect(await status(t, 'NEW-1', lan.password)).toBe(200);
  });
});

describe('A sign-in record of the older form, kept under a code, opens nothing', () => {
  it('signs no one in and no session, leaves its person with no password yet, and a new password works', async () => {
    const t = await company();
    // Lan, as the older form kept them: a record under the code that holds a password, and a session of it.
    const lan = await seedEmployee(t.client, t.id, { code: 'EMP-1', name: 'Lan', password: null });
    const old = {
      passwordHash: await hashPassword('Old-record-1!'),
      root: false,
      employeeId: lan.employee.id,
      passwordAt: 0,
      generation: 'g',
    };
    await t.client.putRecord(t.keys.user('emp-1'), old);
    const secret = 'an-old-secret';
    const held: StoredSession = {
      secretHash: await sha256Hex(secret),
      user: 'emp-1',
      expiresAt: t.time.now() + 86_400_000,
      device: DEVICE,
      generation: 'g',
      issuedAt: t.time.now(),
    };
    await t.client.putRecord(t.keys.session('oldsession0001'), held);

    expect(await status(t, 'EMP-1', 'Old-record-1!')).toBe(401);
    expect((await me(t, `oldsession0001.${secret}`)).statusCode).toBe(401);
    expect((await personCalls.doc(t.rootCall, lan.employee.id)).signIn.ready).toBe(false);
    const given = await t.rootCall.send('PUT', `/api/employees/${lan.employee.id}/password`, {
      password: 'TypedPass1!',
    });
    expect(given.statusCode).toBe(200);
    expect(await nameOf(t, 'EMP-1', 'TypedPass1!')).toBe('Lan');
    expect(await status(t, 'EMP-1', 'Old-record-1!')).toBe(401);
  });
});

describe('A locked or a deleted person signs in by no way', () => {
  it('is refused by code, by email, by QR code and by invitation, whether locked or deleted', async () => {
    const t = await company();
    const locked = await person(t, { code: 'EMP-1', name: 'Locked' });
    const deleted = await person(t, { code: 'EMP-2', name: 'Deleted' });
    const set = await email(t, locked.id, locked.version, 'locked@x.example');
    const mail = await email(t, deleted.id, deleted.version, 'deleted@x.example');
    const qr = await oneTime(t, locked.id, 'qr');
    const invite = await oneTime(t, deleted.id, 'invite');

    const off = await t.rootCall.send('POST', `/api/employees/${locked.id}/archive`, {
      version: set.json<{ version: string }>().version,
    });
    const gone = await t.rootCall.send('POST', `/api/employees/${deleted.id}/delete`, {
      version: mail.json<{ version: string }>().version,
    });
    expect([off.statusCode, gone.statusCode]).toEqual([200, 200]);

    for (const [name, password] of [
      ['EMP-1', locked.password],
      ['locked@x.example', locked.password],
      ['EMP-2', deleted.password],
      ['deleted@x.example', deleted.password],
    ] as const) {
      expect([name, await status(t, name, password)]).toEqual([name, 401]);
    }
    expect((await open(t, qr)).statusCode).toBe(401);
    expect((await open(t, invite)).statusCode).toBe(401);
  });
});

describe('An unknown code, an unknown email and a wrong password answer the same and cost the same reads', () => {
  it('answers the same 401 body, and an unknown code reads exactly what a known code with a wrong password reads', async () => {
    const reads: string[] = [];
    const t = await company({
      wrap: (client): CStorageClient => ({
        ...client,
        async getRecord(key) {
          reads.push('get');
          return await client.getRecord(key);
        },
        async tags(names) {
          reads.push('tags');
          return await client.tags(names);
        },
        async listRecords(prefix, ...rest) {
          reads.push('list');
          return await client.listRecords(prefix, ...rest);
        },
      }),
    });
    const lan = await person(t, { code: 'EMP-1', name: 'Lan' });
    await email(t, lan.id, lan.version, 'lan@x.example');
    const tried = async (name: string) => {
      reads.length = 0;
      const { response } = await signIn(t.app, { name, password: 'Wrong-pass-9!' });
      return { body: response.body, status: response.statusCode, reads: [...reads] };
    };

    // The staff list is read whole once, then held while its version stands: the first try warms it.
    await tried('NOBODY-0');
    const wrong = await tried('EMP-1');
    const unknownCode = await tried('NOBODY-9');
    const wrongEmail = await tried('lan@x.example');
    const unknownEmail = await tried('nobody@x.example');

    for (const one of [unknownCode, wrongEmail, unknownEmail]) {
      expect([one.status, one.body]).toEqual([wrong.status, wrong.body]);
    }
    expect(wrong.status).toBe(401);
    expect(unknownCode.reads).toEqual(wrong.reads);
    // An email names no record of a code, so a known and an unknown one differ only by the person's own reads.
    expect(unknownEmail.reads.length).toBeLessThanOrEqual(wrongEmail.reads.length);
  });

  it('counts the wrong tries of an unknown code and of a known one alike: the sixth waits for both', async () => {
    const t = await company();
    await person(t, { code: 'EMP-1', name: 'Lan' });
    for (const name of ['EMP-1', 'NOBODY-9']) {
      for (let wrong = 0; wrong < 5; wrong++) {
        expect(await status(t, name, 'Wrong-pass-9!')).toBe(401);
      }
      expect([name, await status(t, name, 'Wrong-pass-9!')]).toEqual([name, 429]);
    }
  });
});

describe('The code ROOT, in any case, can never be taken by a person', () => {
  it('is refused to an add by hand and to a change, and a company with an owner holds no person of that code', async () => {
    const t = await company();
    const lan = await person(t, { code: 'EMP-1' });

    for (const code of ['ROOT', 'root', ' Root ']) {
      expect([code, (await add(t.rootCall, { code })).statusCode]).toEqual([code, 409]);
      expect([code, (await recode(t, lan.id, lan.version, code)).statusCode]).toEqual([code, 409]);
    }
    expect((await personCalls.codes(t.rootCall)).sort()).toEqual(['EMP-1']);
    // and the root, signed in, is still the root
    expect((await signIn(t.app)).response.statusCode).toBe(200);
  });
});

describe('A customer’s and a product’s code changed breaks no order: they are found by id', () => {
  it('keeps the order written before, takes the new code in the draft saved after, and the first is confirmed and delivered', async () => {
    const w = await ordersTenant(cs);
    const before = await w.made();
    const draft = await w.made();
    const customer = await docIn(w.t.rootCall, 'customers', w.ids.anh);
    const product = await docIn(w.t.rootCall, 'products', w.ids.cement);

    const renamed = await w.t.rootCall.send('PUT', customerRoutes.one(w.ids.anh), {
      version: customer.v,
      code: 'khach-1',
      name: 'Anh Hùng',
      extra: { phone: '0901 111 222', address: '12 Lê Lợi' },
    });
    const recoded = await w.t.rootCall.send('PUT', productRoutes.one(w.ids.cement), {
      version: product.v,
      code: 'xm-1',
      name: 'Xi măng',
      unit: 'bao',
      price: 95000,
      stocked: true,
      extra: {},
    });
    expect([renamed.statusCode, recoded.statusCode]).toEqual([200, 200]);

    expect((await w.storedOrder(before.record.id)).customer).toMatchObject({ code: 'KH-1' });
    const saved = await w.office.call.send('PUT', orderRoutes.one(draft.record.id), {
      ...w.resaveBody(),
      version: draft.v,
    });
    expect(saved.statusCode).toBe(200);
    expect((await w.storedOrder(draft.record.id)).customer).toMatchObject({ code: 'KHACH-1' });

    const driver = await w.t.staff('DRV-S', { department: { 'deliveries.canDeliver': true } });
    const sent = await w.confirmed(before, driver);
    const request = await w.requestDoc(sent.record.request!.id, driver.call);
    const delivered = await deliverWithPhoto(driver.call, request.record.id, request.v);
    expect(delivered.statusCode).toBe(200);
  });
});
