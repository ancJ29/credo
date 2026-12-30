import {
  DEVICE_HEADER,
  type Employee,
  optionsReplySchema,
  PERMISSIONS,
  signInRoutes,
  sha256Hex,
  storedUserSchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId } from '../ids';
import { SoftwareAuthenticator } from '../../tests/authenticator';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { recordingActivity } from '../../tests/audit';
import { personCalls, staffTenant } from '../../tests/staff';
import { passkeyHandle, readOwnerId } from '../records/owner';
import { tenantStorage } from '../records/records';
import { hashPassword } from '../calling/password';
import {
  DEVICE,
  movePerson,
  ORIGIN,
  ROOT,
  seedEmployee,
  signIn,
  withAuth,
} from '../../tests/tenant';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

const PHONE = '0901234567';
const HER_NAME = 'Nguyễn Thị Hoa';
const HER_CODE = 'EMP-0001';
const EVERY_RIGHT = Object.fromEntries(PERMISSIONS.map((right) => [right, true]));

/** A company whose root links its owner, the first person, as the operator's create leaves it: her
 * person, a sign-in record under her code holding no password, the root's record with the link and
 * her phone number as a sign-in name. */
async function ownerTenant() {
  const t = await staffTenant(cs);
  const { employee } = await seedEmployee(t.client, t.id, {
    code: HER_CODE,
    name: HER_NAME,
    password: null,
    extra: { phone: PHONE },
  });
  const held = (await t.client.getRecord(t.keys.user('root')))!;
  await t.client.putRecord(
    t.keys.user('root'),
    { ...(held.data as object), employeeId: employee.id },
    held.tag,
  );
  await t.client.putRecord(t.keys.ownerPhone, { phone: PHONE }, null);
  const her = (await signIn(t.app)).body.authId;
  const enter = async (name: string, password: string = ROOT.password) =>
    (await signIn(t.app, { name, password })).response;
  return { ...t, owner: employee, her, herCall: t.as(her), enter };
}
type Owner = Awaited<ReturnType<typeof ownerTenant>>;

const colleagueOf = async (t: Owner) =>
  await t.staff('OFFICE', { own: EVERY_RIGHT }, { name: 'Tuấn' });

describe('One account: "root", her phone number and her code open the root’s record', () => {
  it('opens as her by each of the three names, with the one password, and her session names her', async () => {
    const t = await ownerTenant();

    for (const name of ['root', PHONE, '0901-234-567', HER_CODE, HER_CODE.toLowerCase()]) {
      const reply = await t.enter(name);
      expect([name, reply.statusCode]).toEqual([name, 200]);
      expect(reply.json()).toMatchObject({
        user: { name: HER_NAME, root: true, person: t.owner.id },
      });
    }
    // The session is the root's record: it signs the root out of nothing else and keeps its name.
    const stored = await t.client.getRecord(t.keys.user('root'));
    expect(storedUserSchema.parse(stored?.data).root).toBe(true);
  });

  it('SECURITY: one count of wrong tries across the three names, and one wait', async () => {
    const t = await ownerTenant();

    const answers: number[] = [];
    for (const name of ['root', PHONE, HER_CODE, 'root', PHONE]) {
      answers.push((await t.enter(name, 'not the password')).statusCode);
    }
    // Five wrong tries under three names are five under one: the next try waits, whichever name.
    expect(answers).toEqual([401, 401, 401, 401, 401]);
    expect((await t.enter(HER_CODE, 'not the password')).statusCode).toBe(429);
    expect((await t.enter('root')).statusCode).toBe(429);
    expect((await t.enter(PHONE)).statusCode).toBe(429);
  });

  it('SECURITY: a record of her person’s own, kept under her id or her code, opens nothing, even with a password written in it', async () => {
    const t = await ownerTenant();
    const held = (await t.client.getRecord(t.keys.user('root')))!.data as { employeeId: string };
    const own = {
      passwordHash: await hashPassword('Staff-pass-1!'),
      root: false,
      employeeId: held.employeeId,
      passwordAt: 0,
      generation: '',
    };
    await t.client.putRecord(t.keys.user(held.employeeId), own);
    await t.client.putRecord(t.keys.user(HER_CODE.toLowerCase()), own);

    // A password only the code's record holds is no password of hers, under her code or any name.
    for (const name of [HER_CODE, 'root', PHONE]) {
      expect([name, (await t.enter(name, 'Staff-pass-1!')).statusCode]).toEqual([name, 401]);
    }
    // The one password is the root's, by her code too.
    expect((await t.enter(HER_CODE)).statusCode).toBe(200);
  });

  it('an email given to her opens her one account, never the record under her code', async () => {
    const t = await ownerTenant();
    const set = await t.herCall.send('PUT', signInRoutes.email(t.owner.id), {
      email: 'hoa@example.test',
      version: (await personCalls.doc(t.herCall, t.owner.id)).version,
    });
    expect(set.statusCode).toBe(200);

    const reply = await t.enter('hoa@example.test');

    expect(reply.statusCode).toBe(200);
    expect(reply.json()).toMatchObject({
      user: { name: HER_NAME, root: true, person: t.owner.id },
    });
    const tries: number[] = [];
    for (let n = 0; n < 6; n++)
      tries.push((await t.enter('hoa@example.test', 'not the password')).statusCode);
    expect(tries).toEqual([401, 401, 401, 401, 401, 429]);
    expect((await t.enter('root')).statusCode).toBe(429);
  });

  it('her code changed: the old one opens nothing, the new one opens her account', async () => {
    const t = await ownerTenant();
    const version = (await personCalls.doc(t.herCall, t.owner.id)).version;

    const changed = await personCalls.recode(t.herCall, t.owner.id, version, 'HOA-1');

    expect(changed.statusCode).toBe(200);
    expect((await t.enter(HER_CODE)).statusCode).toBe(401);
    expect((await t.enter('HOA-1')).statusCode).toBe(200);
  });

  it('SECURITY: a colleague’s change of her name, phone or photo moves no sign-in', async () => {
    const t = await ownerTenant();
    const colleague = await colleagueOf(t);
    const before = await t.client.getRecord(t.keys.user('root'));
    const doc = await personCalls.doc(colleague.call, t.owner.id);

    const saved = await colleague.call.send('PUT', `/api/employees/${t.owner.id}`, {
      name: 'Someone Else',
      extra: { phone: '0988776655' },
      version: doc.version,
    });

    expect(saved.statusCode).toBe(200);
    expect(await t.client.getRecord(t.keys.user('root'))).toEqual(before);
    expect(await t.client.getRecord(t.keys.ownerPhone)).toMatchObject({ data: { phone: PHONE } });
    // Her number still opens her; the number put on her page opens nothing.
    expect((await t.enter(PHONE)).statusCode).toBe(200);
    expect((await t.enter('0988776655')).statusCode).toBe(401);
    expect((await t.enter('root')).json()).toMatchObject({ user: { name: 'Someone Else' } });
  });
});

describe('Her code is hers and the root’s to change', () => {
  const save = (call: Awaited<ReturnType<typeof colleagueOf>>['call'], id: string, over: object) =>
    personCalls.doc(call, id).then((doc) =>
      call.send('PUT', `/api/employees/${id}`, {
        name: doc.employee.name,
        extra: {},
        version: doc.version,
        ...over,
      }),
    );

  it('SECURITY: a colleague’s new code on her person is a 403 and moves nothing; the same code she holds, or no code, is saved', async () => {
    const t = await ownerTenant();
    const colleague = await colleagueOf(t);

    const refused = await save(colleague.call, t.owner.id, { code: 'EMP-0077' });
    const same = await save(colleague.call, t.owner.id, { code: HER_CODE });
    const none = await save(colleague.call, t.owner.id, { name: 'Hoa Nguyễn' });

    expect([refused.statusCode, same.statusCode, none.statusCode]).toEqual([403, 200, 200]);
    expect((await personCalls.doc(t.herCall, t.owner.id)).employee.code).toBe(HER_CODE);
    expect((await t.enter('EMP-0077')).statusCode).toBe(401);
    expect((await t.enter(HER_CODE)).statusCode).toBe(200);
  });

  it('her own change of it, and the root’s, are saved, and a colleague’s code on anyone else is not refused', async () => {
    const t = await ownerTenant();
    const colleague = await colleagueOf(t);
    const other = await seedEmployee(t.client, t.id, { code: 'EMP-0002', name: 'Bình' });

    const hers = await save(t.herCall, t.owner.id, { code: 'EMP-0050' });
    const roots = await save(t.rootCall, t.owner.id, { code: 'EMP-0051' });
    const others = await save(colleague.call, other.employee.id, { code: 'EMP-0052' });

    expect([hers.statusCode, roots.statusCode, others.statusCode]).toEqual([200, 200, 200]);
    expect((await t.enter('EMP-0051')).statusCode).toBe(200);
  });
});

describe('Her person is answered as the owner, who can sign in', () => {
  it('says owner and ready in the person’s answer and in the staff copy, and for no one else', async () => {
    const t = await ownerTenant();
    await seedEmployee(t.client, t.id, { code: 'EMP-0002', name: 'Bình', password: null });

    const doc = await personCalls.doc(t.herCall, t.owner.id);
    const copy = (await t.herCall.get('/api/copies/staff')).json<{
      data: { people: { employee: Employee; signIn: { ready: boolean } }[] };
    }>();

    expect(doc.employee.owner).toBe(true);
    expect(doc.signIn).toEqual({ name: HER_CODE, ready: true });
    expect(
      copy.data.people.map((one) => [one.employee.code, one.employee.owner, one.signIn.ready]),
    ).toEqual([
      [HER_CODE, true, true],
      ['EMP-0002', undefined, false],
    ]);
  });
});

describe('Nobody shuts her out or takes her over: the server’s 403', () => {
  const acts = (t: Owner, id: string) =>
    [
      ['lock', 'POST', `/api/employees/${id}/archive`, { version: newId() }],
      ['delete', 'POST', `/api/employees/${id}/delete`, { version: newId() }],
      ['password', 'PUT', `/api/employees/${id}/password`, { password: null }],
      ['qr', 'POST', signInRoutes.issueQr(id), undefined],
      ['invite', 'POST', signInRoutes.issueInvite(id), undefined],
      ['passkeys count', 'GET', signInRoutes.employeePasskeys(id), undefined],
      ['passkeys removal', 'DELETE', signInRoutes.employeePasskeys(id), undefined],
    ] as const;

  it('SECURITY: each act on her person is a 403 for a colleague with every right, and for herself', async () => {
    const t = await ownerTenant();
    const colleague = await colleagueOf(t);
    const before = await t.client.getRecord(t.keys.user('root'));

    for (const [name, method, url, payload] of acts(t, t.owner.id)) {
      for (const [who, call] of [
        ['colleague', colleague.call],
        ['herself', t.herCall],
      ] as const) {
        const reply = await call.send(method as 'POST', url, payload);
        expect([name, who, reply.statusCode]).toEqual([name, who, 403]);
      }
    }
    expect(await t.client.getRecord(t.keys.user('root'))).toEqual(before);
    expect((await t.client.listRecords(t.keys.signInQr(''))).records).toHaveLength(0);
    const person = await personCalls.doc(t.herCall, t.owner.id);
    expect(person.employee).toMatchObject({ archived: false, owner: true });
  });

  it('the same acts on anyone else are not refused: the guard is hers alone', async () => {
    const t = await ownerTenant();
    const other = await seedEmployee(t.client, t.id, { code: 'EMP-0002', name: 'Bình' });

    const qr = await t.herCall.send('POST', signInRoutes.issueQr(other.employee.id));
    const password = await t.herCall.send('PUT', `/api/employees/${other.employee.id}/password`, {
      password: null,
    });

    expect([qr.statusCode, password.statusCode]).toEqual([200, 200]);
    // Her answer says owner, and only hers does.
    const { people } = (await personCalls.copy(t.herCall)).data;
    expect(people.map(({ employee }) => employee).map((one) => [one.code, one.owner])).toEqual([
      [HER_CODE, true],
      ['EMP-0002', undefined],
    ]);
  });

  it('SECURITY: a QR code or an invitation that names her person is a 401, one made for anyone else opens', async () => {
    const t = await ownerTenant();
    const other = await seedEmployee(t.client, t.id, { code: 'EMP-0002', name: 'Bình' });
    const secret = 'a-secret-an-older-release-made';
    const hash = await sha256Hex(secret);
    for (const id of [t.owner.id, other.employee.id]) {
      await t.client.putRecord(
        t.keys.signInQr(id),
        { hash, expiresAt: t.time.now() + 60_000 },
        null,
      );
    }
    const press = (id: string) =>
      t.app.inject({
        method: 'POST',
        url: signInRoutes.qr,
        headers: { [DEVICE_HEADER]: DEVICE },
        payload: { id, secret },
      });

    const hers = await press(t.owner.id);
    const theirs = await press(other.employee.id);

    expect([hers.statusCode, theirs.statusCode]).toEqual([401, 200]);
    expect(await t.client.getRecord(t.keys.signInQr(t.owner.id))).not.toBeNull();
  });

  it('her person locked or deleted in the store: she enters, as the root she is', async () => {
    const t = await ownerTenant();
    await movePerson(t.client, t.id, t.owner.id, { archived: true });
    const locked = await t.enter('root');
    expect(locked.statusCode).toBe(200);
    expect(locked.json()).toMatchObject({
      user: { name: HER_NAME, root: true, person: t.owner.id },
    });

    await movePerson(t.client, t.id, t.owner.id, { extra: { isDeleted: true } });
    const gone = await t.enter('root');
    expect(gone.statusCode).toBe(200);
    expect(gone.json()).toEqual({
      authId: expect.any(String) as string,
      expiresAt: expect.any(Number) as number,
      user: { name: 'root', root: true, permissions: expect.any(Object) as object },
    });
  });
});

describe('Her passkeys and sessions do not move', () => {
  const decoded = (base64url: string) => Buffer.from(base64url, 'base64url').toString();

  it('SECURITY: her passkey sits under the company’s id, enters as her, and one under her person’s id opens nothing', async () => {
    const t = await ownerTenant();
    const authenticator = new SoftwareAuthenticator(ORIGIN);
    const options = await t.herCall.send('POST', signInRoutes.ownPasskeyOptions, {
      current: ROOT.password,
    });
    const asked = optionsReplySchema.parse(options.json());
    expect(decoded((asked.options as unknown as { user: { id: string } }).user.id)).toBe(t.id);
    const added = await t.herCall.send('POST', signInRoutes.ownPasskeyAdd, {
      token: asked.token,
      response: authenticator.register(asked.options as never),
    });
    expect(added.statusCode).toBe(201);
    expect(await t.client.getRecord(t.keys.passkeys(t.id))).not.toBeNull();
    expect(await t.client.getRecord(t.keys.passkeys(t.owner.id))).toBeNull();

    const door = async (claim: object = {}) => {
      const next = optionsReplySchema.parse(
        (await t.app.inject({ method: 'POST', url: signInRoutes.passkeyOptions })).json(),
      );
      return await t.app.inject({
        method: 'POST',
        url: signInRoutes.passkeySignIn,
        headers: { [DEVICE_HEADER]: DEVICE },
        payload: { token: next.token, response: authenticator.authenticate(next.options, claim) },
      });
    };
    const entered = await door();
    expect(entered.statusCode).toBe(200);
    expect(entered.json()).toMatchObject({
      user: { name: HER_NAME, root: true, person: t.owner.id },
    });

    // The same passkey copied under her person's id, and named by it: refused.
    const held = (await t.client.getRecord(t.keys.passkeys(t.id)))!;
    await t.client.putRecord(t.keys.passkeys(t.owner.id), held.data, null);
    const named = await door({ userHandle: Buffer.from(t.owner.id).toString('base64url') });
    expect(named.statusCode).toBe(401);
  });

  it('her own password changes by the current one, under the root’s record, and ends her other sessions', async () => {
    const t = await ownerTenant();
    const other = (await signIn(t.app, ROOT, 'device-bbbb-0002')).body.authId;

    const changed = await t.app.inject({
      method: 'PUT',
      url: signInRoutes.password,
      headers: withAuth(t.her),
      payload: { current: ROOT.password, password: 'A-new-secret-9!' },
    });

    expect(changed.statusCode).toBe(200);
    expect(
      (await t.as(changed.json<{ authId: string }>().authId).get('/api/auth/me')).statusCode,
    ).toBe(200);
    expect(
      (
        await t.app.inject({
          method: 'GET',
          url: '/api/auth/me',
          headers: withAuth(other, 'device-bbbb-0002'),
        })
      ).statusCode,
    ).toBe(401);
    expect((await t.enter(HER_CODE, 'A-new-secret-9!')).statusCode).toBe(200);
    expect((await t.enter(PHONE)).statusCode).toBe(401);
  });
});

describe('A root with no person is as it was', () => {
  it('signs in, answers and is entered exactly as before: no person, no owner word', async () => {
    const t = await staffTenant(cs);
    await seedEmployee(t.client, t.id, { code: 'EMP-0001', name: 'Bình' });
    const entered = await t.app.inject({
      method: 'POST',
      url: '/api/auth/sign-in',
      headers: { [DEVICE_HEADER]: DEVICE },
      payload: ROOT,
    });
    const body = entered.json<{ user: object }>();
    expect(Object.keys(body.user).sort()).toEqual(['name', 'permissions', 'root']);
    expect(body.user).toMatchObject({ name: 'root', root: true });
    const { people } = (await personCalls.copy(t.rootCall)).data;
    expect(people).toHaveLength(1);
    expect(JSON.stringify(people)).not.toContain('"owner"');
    // A company with no root record at all has no owner either.
    await t.client.removeRecord(
      t.keys.user('root'),
      (await t.client.getRecord(t.keys.user('root')))!.tag,
    );
    expect(await readOwnerId(tenantStorage(t.client, t.id))).toBeNull();
  });
});

describe('No person is added under the company’s own id: it is her passkeys’ record', () => {
  /** The adds the log tells as made: a refused one is entered as refused, with nothing after it. */
  const created = (recorded: { entries: { action: string; memo?: unknown }[] }) =>
    recorded.entries.filter(
      ({ action, memo }) =>
        action === 'employee.create' && (memo as { outcome?: string }).outcome === 'saved',
    );

  it('SECURITY: an add under the company’s id is a 400 for a colleague and for the owner, with no person and no entry, and no passkey record can be shared', async () => {
    const recorded = recordingActivity();
    const t = await staffTenant(cs, { activity: recorded.client });
    const colleague = await t.staff('OFFICE', { own: EVERY_RIGHT }, { name: 'Tuấn' });
    const before = await personCalls.codes(t.rootCall);
    const entries = created(recorded).length;

    for (const call of [colleague.call, t.rootCall]) {
      const reply = await personCalls.add(call, { id: t.id });
      expect(reply.statusCode).toBe(400);
    }

    expect(await personCalls.codes(t.rootCall)).toEqual(before);
    expect(created(recorded)).toHaveLength(entries);
    const { people } = (await personCalls.copy(t.rootCall)).data;
    expect(people.map(({ employee }) => employee.id)).not.toContain(t.id);
    // The handle of every person of the list is theirs alone, never the record of the company's own.
    for (const { employee } of people) {
      expect(passkeyHandle({ root: false, employeeId: employee.id }, t.id)).not.toBe(t.id);
    }
  });

  it('SECURITY: the same for the owner who has her person, and for an add that sends a code', async () => {
    const t = await ownerTenant();

    const reply = await personCalls.add(t.herCall, { id: t.id, code: 'EMP-0009' });

    expect(reply.statusCode).toBe(400);
    const { people } = (await personCalls.copy(t.herCall)).data;
    expect(people.map(({ employee }) => employee.code)).toEqual([HER_CODE]);
  });
});

describe('The handle a person’s passkeys sit under', () => {
  it('is the company’s id for a root, with a person or without, and the person’s own id for anyone else', () => {
    expect(passkeyHandle({ root: true, employeeId: null }, 'company')).toBe('company');
    expect(passkeyHandle({ root: true, employeeId: 'person' }, 'company')).toBe('company');
    expect(passkeyHandle({ root: false, employeeId: 'person' }, 'company')).toBe('person');
    expect(passkeyHandle({ root: false, employeeId: null }, 'company')).toBe('company');
  });
});
