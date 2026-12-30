import {
  DEVICE_HEADER,
  INVITE_DAYS,
  parseQr,
  PERMISSIONS,
  QR_MINUTES,
  rootPasswordRoute,
  sha256Hex,
  signInRoutes,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { recordingActivity } from '../../tests/audit';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { joinedOperator, touchFor } from '../../tests/operator';
import { staffTenant } from '../../tests/staff';
import { OTHER_DEVICE, ROOT, seedEmployee, signIn, withAuth } from '../../tests/tenant';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

const MINUTE = 60_000;
const NEW_PASSWORD = 'New-password-2@';
type Tenant = Awaited<ReturnType<typeof staffTenant>>;

/** The company's root made a person, as the operator's create of a new company leaves it. */
async function withPerson(t: Tenant) {
  const { employee } = await seedEmployee(t.client, t.id, {
    code: 'EMP-0001',
    name: 'Nguyễn Thị Hoa',
    password: null,
  });
  const held = (await t.client.getRecord(t.keys.user('root')))!;
  await t.client.putRecord(
    t.keys.user('root'),
    { ...(held.data as object), employeeId: employee.id },
    held.tag,
  );
  return employee;
}

const issue = (t: Tenant, current: string = ROOT.password, call = t.rootCall) =>
  call.send('POST', signInRoutes.ownQr, { current });

async function issued(t: Tenant) {
  const reply = await issue(t);
  expect(reply.statusCode).toBe(200);
  const body = reply.json<{ link: string; expiresAt: number; replaced?: true }>();
  const parsed = parseQr(new URL(body.link, 'http://x').searchParams.get('qr'));
  return { ...body, ...parsed! };
}

const open = (t: Tenant, { id, secret }: { id: string; secret: string }) =>
  t.app.inject({
    method: 'POST',
    url: signInRoutes.qr,
    headers: { [DEVICE_HEADER]: OTHER_DEVICE },
    payload: { id, secret },
  });

const me = (t: Tenant, authId: string, device?: string) =>
  t.app.inject({ method: 'GET', url: '/api/auth/me', headers: withAuth(authId, device) });

const stored = async (t: Tenant) => (await t.client.listRecords(t.keys.signInQr(''))).records;

describe('The root’s own QR code', () => {
  it.each([
    ['a root who is a person', true],
    ['a root with no person', false],
  ])('%s signs in on a second device, the first staying in', async (_, linked) => {
    const t = await staffTenant(cs);
    const person = linked ? await withPerson(t) : null;

    const code = await issued(t);
    // Two phones at once: one is signed in.
    const both = await Promise.all([open(t, code), open(t, code)]);
    const [reply, other] = both.sort((a, b) => a.statusCode - b.statusCode);

    expect(other.statusCode).toBe(401);
    expect(code.id).toBe(t.id);
    expect(code.expiresAt).toBe(t.time.now() + QR_MINUTES * MINUTE);
    expect(reply.statusCode).toBe(200);
    const { authId, user } = reply.json<{
      authId: string;
      user: { root: boolean; person?: string };
    }>();
    expect([user.root, user.person]).toEqual([true, person?.id]);
    expect((await me(t, authId, OTHER_DEVICE)).statusCode).toBe(200);
    expect((await me(t, t.root)).statusCode).toBe(200);
    // Spent: a later opening of the code is refused.
    expect((await open(t, code)).statusCode).toBe(401);
  });

  it('SECURITY: a wrong password is a 403 that writes nothing and is counted in the door’s one wait', async () => {
    const t = await staffTenant(cs);

    const answers: number[] = [];
    for (let n = 0; n < 6; n++) answers.push((await issue(t, 'not the password')).statusCode);

    expect(answers).toEqual([403, 403, 403, 403, 403, 429]);
    expect((await signIn(t.app)).response.statusCode).toBe(429);
    expect((await issue(t)).statusCode).toBe(429);
    expect(await stored(t)).toHaveLength(0);
  });

  it('SECURITY: a person who is not the root is refused, whatever rights they hold', async () => {
    const t = await staffTenant(cs);
    const own = Object.fromEntries(PERMISSIONS.map((right) => [right, true]));
    const other = await t.staff('OFFICE', { own });

    const reply = await issue(t, other.password as string, other.call);

    expect(reply.statusCode).toBe(403);
    expect(await stored(t)).toHaveLength(0);
  });

  it('with the QR sign-in off, the issue is a 403 marked so and a code made before it opens nothing', async () => {
    const t = await staffTenant(cs);
    const code = await issued(t);
    await t.methods({ qr: false });

    const refused = await issue(t);

    expect([refused.statusCode, refused.json()]).toEqual([
      403,
      { error: 'Forbidden', details: 'qr-off' },
    ]);
    expect((await open(t, code)).statusCode).toBe(401);
  });

  it('SECURITY: a code is refused past its time, after a new password, and under an invitation’s mark', async () => {
    const t = await staffTenant(cs);

    const old = await issued(t);
    t.time.advance(QR_MINUTES * MINUTE);
    expect((await open(t, old)).statusCode).toBe(401);

    // A live one, written over by the next, is said replaced.
    const live = await issued(t);
    expect(live.replaced).toBeUndefined();
    expect((await issued(t)).replaced).toBe(true);
    expect((await open(t, live)).statusCode).toBe(401);

    const before = await issued(t);
    const changed = await t.rootCall.send('PUT', signInRoutes.password, {
      current: ROOT.password,
      password: NEW_PASSWORD,
    });
    expect(changed.statusCode).toBe(200);
    expect((await open(t, before)).statusCode).toBe(401);
    // The closed one is not said replaced.
    const { authId } = changed.json<{ authId: string }>();
    const after = await t.as(authId).send('POST', signInRoutes.ownQr, { current: NEW_PASSWORD });
    expect(after.json()).not.toHaveProperty('replaced');

    const secret = 'a-secret-marked-as-an-invitation';
    const root = (await t.client.getRecord(t.keys.user('root')))!.data as { generation: string };
    const held = (await t.client.getRecord(t.keys.signInQr(t.id)))!;
    await t.client.putRecord(
      t.keys.signInQr(t.id),
      {
        hash: await sha256Hex(secret),
        expiresAt: t.time.now() + INVITE_DAYS * 24 * 60 * MINUTE,
        invite: true,
        generation: root.generation,
      },
      held.tag,
    );
    expect((await open(t, { id: t.id, secret })).statusCode).toBe(401);

    // A store that holds no root record is not this company's: the code names no one.
    const orphan = await t.client.getRecord(t.keys.user('root'));
    const last = await t.as(authId).send('POST', signInRoutes.ownQr, { current: NEW_PASSWORD });
    const link = new URL(last.json<{ link: string }>().link, 'http://x');
    await t.client.removeRecord(t.keys.user('root'), orphan!.tag);
    expect((await open(t, parseQr(link.searchParams.get('qr'))!)).statusCode).toBe(401);
  });

  it('SECURITY: a record under the company’s id that keeps no generation opens nothing', async () => {
    const t = await staffTenant(cs);
    const secret = 'a-secret-that-keeps-no-generation';
    await t.client.putRecord(
      t.keys.signInQr(t.id),
      { hash: await sha256Hex(secret), expiresAt: t.time.now() + MINUTE },
      null,
    );

    expect((await open(t, { id: t.id, secret })).statusCode).toBe(401);
  });

  it('SECURITY: credo’s reset of the root’s password closes a live code', async () => {
    const t = await staffTenant(cs);
    const code = await issued(t);
    // The operator's calls name no company of their own: the app without the tests' client header.
    const bare = { ...t, app: t.app.app };
    const op = await joinedOperator(bare);
    const confirm = await touchFor(bare, op.authId, op.authenticator, 'root-password', {}, t.code);

    const reset = await bare.app.inject({
      method: 'POST',
      url: rootPasswordRoute(t.code),
      headers: withAuth(op.authId),
      payload: { password: NEW_PASSWORD, confirm },
    });

    expect(reset.statusCode).toBe(200);
    expect((await open(t, code)).statusCode).toBe(401);
  });

  it('SECURITY: the log’s line is a QR code issued and holds neither the password nor the secret', async () => {
    const recorded = recordingActivity();
    const t = await staffTenant(cs, { activity: recorded.client });
    const person = await withPerson(t);

    const code = await issued(t);

    const lines = recorded.entries.filter((entry) => entry.action === 'employee.qr');
    expect(lines.map((line) => [line.actorId, line.targetId])).toEqual([
      [`employee.${person.id}`, person.id],
    ]);
    const written = JSON.stringify(recorded.entries);
    for (const hidden of [ROOT.password, code.secret, await sha256Hex(code.secret)]) {
      expect(written).not.toContain(hidden);
    }
  });
});
