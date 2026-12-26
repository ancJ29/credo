import { createHash } from 'node:crypto';
import {
  type ActivityClient,
  type ActivityEntry,
  DEVICE_HEADER,
  employeeRoutes,
  INVITE_DAYS,
  parseQr,
  storedSignInQrSchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId } from '../ids';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { personCalls, staffTenant } from '../../tests/staff';
import { DEVICE, OTHER_DEVICE, signIn, withAuth } from '../../tests/tenant';

// The owner's invitation: the QR code's record with three days and a mark. Each of its security
// points is a test of its own.

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

const { added, me } = personCalls;
type Tenant = Awaited<ReturnType<typeof staffTenant>>;

const DAY = 86_400_000;
const THIRD_DEVICE = 'device-three-0000000000';

async function inviteTenant(options: Parameters<typeof staffTenant>[1] = {}) {
  const t = await staffTenant(cs, options);
  await t.methods({ qr: true });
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

const invite = (t: Tenant, id: string, call = t.rootCall) =>
  call.send('POST', `/api/employees/${id}/invite`);

async function invited(t: Tenant, id: string) {
  const reply = await invite(t, id);
  expect(reply.statusCode).toBe(200);
  const body = reply.json<{ link: string; expiresAt: number }>();
  const url = new URL(body.link, 'http://x');
  return { ...body, url, secret: parseQr(url.searchParams.get('invite'))!.secret };
}

const press = (
  t: Tenant,
  id: string,
  secret: string,
  headers: Record<string, string> = { [DEVICE_HEADER]: DEVICE },
) =>
  t.app.inject({
    method: 'POST',
    url: '/api/auth/sign-in-qr',
    headers,
    payload: { id, secret },
  });

const qr = (t: Tenant, id: string) => t.rootCall.send('POST', `/api/employees/${id}/qr`);

describe('An invitation is the QR code’s record with three days and a mark', () => {
  it('its link puts the invitation first and the company’s code last, three days from now, and the person has one live record', async () => {
    const t = await inviteTenant();
    const tuan = await person(t, { code: 'EMP-0004' });

    const first = await invited(t, tuan.id);

    expect(first.link).toBe(`/login?invite=${tuan.id}.${first.secret}&client-code=${t.code}`);
    expect(first.expiresAt).toBe(t.time.now() + INVITE_DAYS * DAY);
    expect(Buffer.from(first.secret, 'base64url')).toHaveLength(32);
    const stored = await t.client.getRecord(t.keys.signInQr(tuan.id));
    const signedIn = await t.client.getRecord(t.keys.user(tuan.id));
    expect(storedSignInQrSchema.parse(stored?.data)).toEqual({
      hash: createHash('sha256').update(first.secret).digest('hex'),
      expiresAt: first.expiresAt,
      invite: true,
      generation: (signedIn?.data as { generation: string }).generation,
    });
    expect((await t.client.listRecords(t.keys.signInQr(''))).records).toHaveLength(1);
  });

  it('SECURITY: only the owner issues one, and only while the QR switch is on: a colleague with every staff right is a 403, the switch off is a 403, nothing is stored', async () => {
    const t = await staffTenant(cs);
    const tuan = await person(t, { code: 'EMP-0004' });
    await t.methods({ qr: false });
    const off = await invite(t, tuan.id);
    await t.methods({ qr: true });
    const office = await t.staff('OFFICE', {
      own: {
        'staff.canView': true,
        'staff.canCreate': true,
        'staff.canEdit': true,
        'staff.canDelete': true,
      },
    });
    const colleague = await invite(t, tuan.id, office.call);
    const nobody = await invite(t, newId());

    expect([off.statusCode, colleague.statusCode, nobody.statusCode]).toEqual([403, 403, 404]);
    expect(await t.client.getRecord(t.keys.signInQr(tuan.id))).toBeNull();
  });

  it('SECURITY: only the hash is stored, and the secret is in the answer’s link alone', async () => {
    const t = await inviteTenant();
    const tuan = await person(t, { code: 'EMP-0004' });
    const link = await invited(t, tuan.id);

    const everything = JSON.stringify(await t.client.listRecords(`tenant.${t.id}.`));
    expect(everything).not.toContain(link.secret);
    expect(everything).toContain(createHash('sha256').update(link.secret).digest('hex'));
  });

  it('SECURITY: the secret is in no activity entry, no log line and no error', async () => {
    const entries: ActivityEntry[] = [];
    const none = () => Promise.resolve({ entries: [], next: null });
    const activity: ActivityClient = {
      mintToken: () => Promise.resolve('token'),
      readTarget: none,
      readActor: none,
      log: (more) => {
        entries.push(...more);
        return Promise.resolve();
      },
    };
    const lines: string[] = [];
    const t = await inviteTenant({
      activity,
      logger: { stream: { write: (line: string) => void lines.push(line) } },
    });
    const tuan = await person(t, { code: 'EMP-0004' });
    const link = await invited(t, tuan.id);
    const refused: string[] = [];
    refused.push((await press(t, tuan.id, `${link.secret.slice(0, -1)}_`)).body);
    const pressed = await press(t, tuan.id, link.secret);
    refused.push((await press(t, tuan.id, link.secret)).body);
    // the same through a person archived, and a switch off
    const bao = await person(t, { code: 'EMP-0005' });
    const other = await invited(t, bao.id);
    await t.methods({ qr: false });
    refused.push((await press(t, bao.id, other.secret)).body);

    const action = entries.find((entry) => entry.action === 'employee.invite');
    expect(action?.targetId).toBe(tuan.id);
    for (const secret of [link.secret, other.secret]) {
      expect(JSON.stringify(entries)).not.toContain(secret);
      expect(lines.join('\n')).not.toContain(secret);
      expect(refused.join('\n')).not.toContain(secret);
      expect(pressed.body).not.toContain(secret);
    }
    expect(JSON.stringify(entries)).not.toContain(
      createHash('sha256').update(link.secret).digest('hex'),
    );
  });

  it('SECURITY: it signs in at three days less a moment and not after', async () => {
    const t = await inviteTenant();
    const early = await person(t, { code: 'EMP-0001' });
    const late = await person(t, { code: 'EMP-0002' });
    const a = await invited(t, early.id);
    const b = await invited(t, late.id);

    t.time.advance(INVITE_DAYS * DAY - 1);
    const before = await press(t, early.id, a.secret);
    t.time.advance(1);
    const after = await press(t, late.id, b.secret);

    expect([before.statusCode, after.statusCode]).toEqual([200, 401]);
  });

  it('SECURITY: a second press is a 401, and of two at once one enters', async () => {
    const t = await inviteTenant();
    const tuan = await person(t, { code: 'EMP-0004' });
    const link = await invited(t, tuan.id);

    const both = await Promise.all([
      press(t, tuan.id, link.secret),
      press(t, tuan.id, link.secret, { [DEVICE_HEADER]: OTHER_DEVICE }),
    ]);

    expect(both.map((reply) => reply.statusCode).sort()).toEqual([200, 401]);
    expect(await t.client.getRecord(t.keys.signInQr(tuan.id))).toBeNull();
    expect((await press(t, tuan.id, link.secret)).statusCode).toBe(401);
  });

  it('SECURITY: a new invitation or a new QR code kills the last, and an invitation kills a QR code', async () => {
    const t = await inviteTenant();
    const tuan = await person(t, { code: 'EMP-0004' });
    const one = await invited(t, tuan.id);
    const two = await invited(t, tuan.id);
    const qrCode = await qr(t, tuan.id);
    const qrSecret = parseQr(
      new URL(qrCode.json<{ link: string }>().link, 'http://x').searchParams.get('qr'),
    )!.secret;

    expect((await press(t, tuan.id, one.secret)).statusCode).toBe(401);
    expect((await press(t, tuan.id, two.secret)).statusCode).toBe(401);
    const three = await invited(t, tuan.id);
    expect((await press(t, tuan.id, qrSecret)).statusCode).toBe(401);
    expect((await press(t, tuan.id, three.secret)).statusCode).toBe(200);
  });

  it('says an earlier one is replaced only where it could still have signed them in', async () => {
    const t = await inviteTenant();
    const tuan = await person(t, { code: 'EMP-0004' });
    const replaced = async (reply: ReturnType<typeof invite>) =>
      (await reply).json<{ replaced?: true }>().replaced;

    // none held, then one that stands, of either kind
    expect(await replaced(invite(t, tuan.id))).toBeUndefined();
    expect(await replaced(qr(t, tuan.id))).toBe(true);
    expect(await replaced(invite(t, tuan.id))).toBe(true);
    // past its time
    t.time.advance(INVITE_DAYS * DAY);
    expect(await replaced(invite(t, tuan.id))).toBeUndefined();
    // spent
    const sent = await invited(t, tuan.id);
    expect((await press(t, tuan.id, sent.secret)).statusCode).toBe(200);
    expect(await replaced(invite(t, tuan.id))).toBeUndefined();
    // an invitation closed by a new password
    await t.rootCall.send('PUT', `/api/employees/${tuan.id}/password`, {
      password: 'New-password-2@',
    });
    expect(await replaced(invite(t, tuan.id))).toBeUndefined();
  });

  /** The person's sign-in record's generation as it is stored now. */
  const generationOf = async (t: Tenant, id: string) =>
    ((await t.client.getRecord(t.keys.user(id)))?.data as { generation: string }).generation;

  it('SECURITY: a new password from the owner closes an invitation already sent, the same 401 as every refusal, and the person’s own press of a newer one opens', async () => {
    const t = await inviteTenant();
    const tuan = await person(t, { code: 'EMP-0004' });
    const sent = await invited(t, tuan.id);
    const wrong = await press(t, tuan.id, `${sent.secret.slice(0, -1)}_`);

    const given = await t.rootCall.send('PUT', `/api/employees/${tuan.id}/password`, {
      password: 'New-password-2@',
    });
    const late = await press(t, tuan.id, sent.secret);

    expect(given.statusCode).toBe(200);
    expect([late.statusCode, late.body]).toEqual([401, wrong.body]);
    const fresh = await invited(t, tuan.id);
    expect((await press(t, tuan.id, fresh.secret)).statusCode).toBe(200);
  });

  it('SECURITY: a lock then an unlock closes an invitation sent before, and so do the person’s own new password and passkeys removed by the owner', async () => {
    const t = await inviteTenant();
    const lan = await person(t, { code: 'EMP-0001' });
    const own = await person(t, { code: 'EMP-0002' });
    const phone = await person(t, { code: 'EMP-0003' });
    const lanSent = await invited(t, lan.id);
    const ownSent = await invited(t, own.id);
    const phoneSent = await invited(t, phone.id);

    const off = await t.rootCall.send('POST', `/api/employees/${lan.id}/archive`, {
      version: lan.version,
    });
    await t.rootCall.send('POST', `/api/employees/${lan.id}/restore`, {
      version: off.json<{ version: string }>().version,
    });
    const held = (await signIn(t.app, { name: 'emp-0002', password: own.password }, OTHER_DEVICE))
      .body.authId;
    await t.app.inject({
      method: 'PUT',
      url: '/api/auth/password',
      headers: withAuth(held, OTHER_DEVICE),
      payload: { current: own.password, password: 'New-password-2@' },
    });
    await t.rootCall.send('DELETE', `/api/employees/${phone.id}/passkeys`);

    expect((await press(t, lan.id, lanSent.secret)).statusCode).toBe(401);
    expect((await press(t, own.id, ownSent.secret)).statusCode).toBe(401);
    expect((await press(t, phone.id, phoneSent.secret)).statusCode).toBe(401);
  });

  it('SECURITY: an untouched invitation still opens once; a code changed closes none, for the record is the person’s and not the code’s; one with no generation opens nothing; the generation is in no answer', async () => {
    const t = await inviteTenant();
    const kept = await person(t, { code: 'EMP-0001' });
    const moved = await person(t, { code: 'EMP-0002' });
    const old = await person(t, { code: 'EMP-0003' });
    const keptSent = await invited(t, kept.id);
    const movedSent = await invited(t, moved.id);
    const oldSent = await invited(t, old.id);
    const generation = await generationOf(t, kept.id);
    await t.client.putRecord(t.keys.signInQr(old.id), {
      hash: createHash('sha256').update(oldSent.secret).digest('hex'),
      expiresAt: oldSent.expiresAt,
      invite: true,
    });
    const renamed = await personCalls.recode(t.rootCall, moved.id, moved.version, 'EMP-0009');

    const first = await press(t, kept.id, keptSent.secret);
    const second = await press(t, kept.id, keptSent.secret);

    expect(renamed.statusCode).toBe(200);
    expect([first.statusCode, second.statusCode]).toEqual([200, 401]);
    // the code changed, and the invitation sent before still opens, as the person
    const afterRename = await press(t, moved.id, movedSent.secret);
    expect(afterRename.statusCode).toBe(200);
    expect((await me(t, afterRename.json<{ authId: string }>().authId)).statusCode).toBe(200);
    expect((await press(t, old.id, oldSent.secret)).statusCode).toBe(401);
    expect(`${keptSent.link}${first.body}${second.body}`).not.toContain(generation);
  });

  it('a person with no sign-in record yet is a person with no password yet: the invitation keeps the empty record’s generation and opens once, and the press makes their record', async () => {
    const t = await inviteTenant();
    const bare = await person(t, { code: 'EMP-0004' });
    const lone = await t.client.getRecord(t.keys.user(bare.id));
    await t.client.removeRecord(t.keys.user(bare.id), lone!.tag);

    const sent = await invited(t, bare.id);

    const stored = await t.client.getRecord(t.keys.signInQr(bare.id));
    expect(storedSignInQrSchema.parse(stored?.data)).toHaveProperty('generation', '');
    const first = await press(t, bare.id, sent.secret);
    expect(first.statusCode).toBe(200);
    expect((await me(t, first.json<{ authId: string }>().authId)).statusCode).toBe(200);
    expect(await generationOf(t, bare.id)).toMatch(/^[0-9a-f-]{36}$/);
    expect((await press(t, bare.id, sent.secret)).statusCode).toBe(401);
  });

  it('SECURITY: a locked person, a deleted one, a wrong secret and the switch turned off are each the same 401 and spend nothing', async () => {
    const t = await inviteTenant();
    const locked = await person(t, { code: 'EMP-0001' });
    const gone = await person(t, { code: 'EMP-0002' });
    const plain = await person(t, { code: 'EMP-0003' });
    const off = await person(t, { code: 'EMP-0004' });
    const a = await invited(t, locked.id);
    const b = await invited(t, gone.id);
    const c = await invited(t, plain.id);
    const d = await invited(t, off.id);
    await t.rootCall.send('POST', `/api/employees/${locked.id}/archive`, {
      version: locked.version,
    });
    await t.rootCall.send('POST', employeeRoutes.delete(gone.id), { version: gone.version });
    await t.methods({ qr: false });

    const replies = [
      await press(t, locked.id, a.secret),
      await press(t, gone.id, b.secret),
      await press(t, plain.id, `${c.secret.slice(0, -1)}${c.secret.endsWith('A') ? 'B' : 'A'}`),
      await press(t, off.id, d.secret),
    ];

    expect(replies.map((reply) => reply.statusCode)).toEqual([401, 401, 401, 401]);
    expect(new Set(replies.map((reply) => reply.body)).size).toBe(1);
    expect(await t.client.getRecord(t.keys.signInQr(plain.id))).not.toBeNull();
    expect(await t.client.getRecord(t.keys.signInQr(off.id))).not.toBeNull();
    await t.methods({ qr: true });
    expect((await press(t, plain.id, c.secret)).statusCode).toBe(200);
  });

  it('SECURITY: the press ends the person’s earlier sessions and no one else’s; a QR code’s sign-in ends none', async () => {
    const t = await inviteTenant();
    const tuan = await person(t, { code: 'EMP-0004' });
    const binh = await person(t, { code: 'EMP-0005' });
    const stranger = (
      await signIn(t.app, { name: 'emp-0004', password: tuan.password }, THIRD_DEVICE)
    ).body.authId;
    const phone = (await signIn(t.app, { name: 'emp-0004', password: tuan.password }, OTHER_DEVICE))
      .body.authId;
    const binhs = (await signIn(t.app, { name: 'emp-0005', password: binh.password })).body.authId;
    const rootsId = t.rootCall;
    const link = await invited(t, tuan.id);

    const pressed = await press(t, tuan.id, link.secret);

    expect(pressed.statusCode).toBe(200);
    const fresh = pressed.json<{ authId: string }>().authId;
    expect((await me(t, stranger, THIRD_DEVICE)).statusCode).toBe(401);
    expect((await me(t, phone, OTHER_DEVICE)).statusCode).toBe(401);
    expect((await me(t, fresh)).statusCode).toBe(200);
    expect((await me(t, binhs)).statusCode).toBe(200);
    expect((await rootsId.get('/api/copies/staff')).statusCode).toBe(200);

    // a QR code ends none, as before
    const code = await qr(t, tuan.id);
    const secret = parseQr(
      new URL(code.json<{ link: string }>().link, 'http://x').searchParams.get('qr'),
    )!.secret;
    const other = await press(t, tuan.id, secret, { [DEVICE_HEADER]: OTHER_DEVICE });
    expect(other.statusCode).toBe(200);
    expect((await me(t, fresh)).statusCode).toBe(200);
    expect((await me(t, other.json<{ authId: string }>().authId, OTHER_DEVICE)).statusCode).toBe(
      200,
    );
  });

  it('the person pressed in is the person invited, never the owner: their own name and rights, none of the owner’s acts', async () => {
    const t = await inviteTenant();
    const tuan = await person(t, { name: 'Tuấn', code: 'EMP-0004' });
    const link = await invited(t, tuan.id);

    const pressed = await press(t, tuan.id, link.secret);
    const session = pressed.json<{ authId: string; user: { name: string; root: boolean } }>();

    expect(session.user).toMatchObject({ name: 'Tuấn', root: false });
    const own = await me(t, session.authId);
    expect(own.json<{ user: { root: boolean } }>().user.root).toBe(false);
    const again = await t.app.inject({
      method: 'POST',
      url: `/api/employees/${tuan.id}/invite`,
      headers: withAuth(session.authId),
    });
    expect(again.statusCode).toBe(403);
  });

  it('the invitation is entered in the person’s history as its own act', async () => {
    const entries: ActivityEntry[] = [];
    const none = () => Promise.resolve({ entries: [], next: null });
    const t = await inviteTenant({
      activity: {
        mintToken: () => Promise.resolve('token'),
        readTarget: none,
        readActor: none,
        log: (more) => {
          entries.push(...more);
          return Promise.resolve();
        },
      },
    });
    const tuan = await person(t, { code: 'EMP-0004' });
    await invited(t, tuan.id);

    expect(entries.filter((entry) => entry.action === 'employee.invite')).toHaveLength(1);
    expect(entries.some((entry) => entry.action === 'employee.qr')).toBe(false);
  });
});
