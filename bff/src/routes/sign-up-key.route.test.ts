import { randomBytes } from 'node:crypto';
import {
  DEVICE_HEADER,
  CLIENT_HEADER,
  meReplySchema,
  recordKeys,
  sessionReplySchema,
  sha256Hex,
  SIGN_UP_KEY_DAYS,
  signInRoutes,
  signUpApprovedReplySchema,
  signUpRoutes,
  storedClientSchema,
  storedSignUpKeySchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId } from '../ids';
import { recordingActivity } from '../../tests/audit';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { joinedOperator } from '../../tests/operator';
import {
  bffOn,
  DAY_MS,
  DEVICE,
  OTHER_DEVICE,
  scoped,
  seedTenant,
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

/** A sign-up's key as her phone makes it: a random secret, and the hash alone that is sent. */
async function made() {
  const secret = randomBytes(32).toString('base64url');
  return { secret, hash: await sha256Hex(secret) };
}

/** A BFF with an operator joined, its log and its activity kept: the calls a sign-up's whole way makes. */
async function stack() {
  const lines: string[] = [];
  const activity = recordingActivity();
  const t = await bffOn(cs, {
    activity: activity.client,
    logger: { stream: { write: (line: string) => void lines.push(line) } },
  });
  const op = await joinedOperator(t);
  /** The name of `code`'s words makes that address (`phu-quy` from "phu quy"). */
  const sendSignUp = (code: string, keyHash: string) =>
    t.app.inject({
      method: 'POST',
      url: signUpRoutes.send,
      payload: { name: code.replace(/-/g, ' '), contactName: 'An', contactPhone: PHONE, keyHash },
    });
  /** The first password each approval answered, by company. */
  const passwords = new Map<string, string>();
  const approve = async (code: string) => {
    const reply = await t.app.inject({
      method: 'POST',
      url: signUpRoutes.approve(code),
      headers: withAuth(op.authId),
    });
    if (reply.statusCode === 200) {
      passwords.set(code, signUpApprovedReplySchema.parse(reply.json()).password ?? '');
    }
    return reply;
  };
  const trade = (code: string, secret: string, device = DEVICE) =>
    t.app.inject({
      method: 'POST',
      url: signInRoutes.signUpKey,
      headers: { [CLIENT_HEADER]: code, [DEVICE_HEADER]: device },
      payload: { secret },
    });
  /** A company that signed up with a key and was approved. */
  const opened = async (code = 'phu-quy') => {
    const key = await made();
    expect((await sendSignUp(code, key.hash)).statusCode).toBe(201);
    expect((await approve(code)).statusCode).toBe(200);
    const line = storedClientSchema.parse(
      (await t.client.getRecord(recordKeys.client(code)))?.data,
    );
    return { ...key, code, password: passwords.get(code) ?? '', id: line.id, keyRecord: recordKeys.tenant(line.id).signUpKey };
  };
  const me = (code: string, authId: string) =>
    t.app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { ...withAuth(authId), [CLIENT_HEADER]: code },
    });
  return { ...t, op, lines, activity, sendSignUp, approve, trade, opened, me };
}
type T = Awaited<ReturnType<typeof stack>>;

/** A refusal's whole answer, to be compared with every other refusal. */
const refusal = (reply: { statusCode: number; body: string }) => [reply.statusCode, reply.body];

describe('the key a sign-up leaves on her phone trades once for her sign-in', () => {
  it('signs the root in after the approval, as the company’s owner, and the session is an ordinary one', async () => {
    const t = await stack();
    const company = await t.opened();

    const reply = await t.trade(company.code, company.secret);

    expect(reply.statusCode).toBe(200);
    const session = sessionReplySchema.parse(reply.json());
    expect(session.user.root).toBe(true);
    expect(session.user.name).toBe('An');
    const who = await t.me(company.code, session.authId);
    expect(who.statusCode).toBe(200);
    expect(meReplySchema.parse(who.json()).user.root).toBe(true);
    // The key is spent: the record is gone, and so is its use.
    expect(await t.client.getRecord(company.keyRecord)).toBeNull();
  });

  it('only the hash is stored, and no list, answer, entry or log line carries the hash or the secret', async () => {
    const t = await stack();
    const key = await made();
    const sent = await t.sendSignUp('phu-quy', key.hash);
    const list = await t.app.inject({
      method: 'GET',
      url: signUpRoutes.list,
      headers: withAuth(t.op.authId),
    });
    const approved = await t.approve('phu-quy');
    const line = storedClientSchema.parse(
      (await t.client.getRecord(recordKeys.client('phu-quy')))?.data,
    );
    const stored = await t.client.getRecord(recordKeys.tenant(line.id).signUpKey);
    const traded = await t.trade('phu-quy', key.secret);
    const config = await scoped(t.app, 'phu-quy').inject({ method: 'GET', url: '/api/config' });

    expect(storedSignUpKeySchema.parse(stored?.data).hash).toBe(key.hash);
    for (const reply of [sent, list, approved, traded, config]) {
      expect(reply.body).not.toContain(key.secret);
      expect(reply.body).not.toContain(key.hash);
    }
    const everything = JSON.stringify([t.lines, t.activity.entries]);
    expect(everything).not.toContain(key.secret);
    expect(everything).not.toContain(key.hash);
    // No record of the company holds the secret, and the key's hash sits in its one record.
    const held = await t.client.listRecords(`${recordKeys.tenant(line.id).all}`);
    const withHash = held.records.filter((one) => JSON.stringify(one.data).includes(key.hash));
    expect(withHash.map((one) => one.key)).toEqual([]);
    for (const one of held.records) expect(JSON.stringify(one.data)).not.toContain(key.secret);
  });

  it('refuses the secret while the company waits, and after a refusal, with no session and nothing spent', async () => {
    const t = await stack();
    const key = await made();
    await t.sendSignUp('phu-quy', key.hash);

    const waiting = await t.trade('phu-quy', key.secret);
    await t.app.inject({
      method: 'DELETE',
      url: signUpRoutes.one('phu-quy'),
      headers: withAuth(t.op.authId),
    });
    const refused = await t.trade('phu-quy', key.secret);

    expect(waiting.statusCode).toBe(404);
    expect(waiting.body).not.toContain('authId');
    expect(refused.statusCode).toBe(404);
    expect(refused.body).not.toContain('authId');
    expect(await t.client.getRecord(recordKeys.client('phu-quy'))).toBeNull();
  });

  it('refuses the secret at 7 days, and takes it a moment before', async () => {
    const t = await stack();
    const early = await t.opened('early-co');
    const late = await t.opened('late-co');

    t.time.advance(SIGN_UP_KEY_DAYS * DAY_MS - 1);
    const before = await t.trade(early.code, early.secret);
    t.time.advance(1);
    const after = await t.trade(late.code, late.secret);

    expect(before.statusCode).toBe(200);
    expect(after.statusCode).toBe(401);
  });

  it('counts the 7 days from the approval, not from the request', async () => {
    const t = await stack();
    const key = await made();
    await t.sendSignUp('phu-quy', key.hash);
    t.time.advance(10 * 60_000);
    expect((await t.approve('phu-quy')).statusCode).toBe(200);
    t.time.advance(SIGN_UP_KEY_DAYS * DAY_MS - 1);

    expect((await t.trade('phu-quy', key.secret)).statusCode).toBe(200);
  });

  it('refuses another company’s secret, and a wrong one spends nothing', async () => {
    const t = await stack();
    const one = await t.opened('one-co');
    const two = await t.opened('two-co');

    const crossed = await t.trade(two.code, one.secret);
    const wrong = await t.trade(one.code, (await made()).secret);
    const right = await t.trade(one.code, one.secret);

    expect(crossed.statusCode).toBe(401);
    expect(wrong.statusCode).toBe(401);
    expect(right.statusCode).toBe(200);
    expect(await t.client.getRecord(two.keyRecord)).not.toBeNull();
  });

  it('dies with a new owner password: the root’s own change, and the operator’s', async () => {
    const t = await stack();
    const company = await t.opened();
    const other = await t.opened('other-co');
    const door = scoped(t.app, company.code);
    const root = await signIn(door, { name: 'root', password: company.password });

    const changed = await door.inject({
      method: 'PUT',
      url: signInRoutes.password,
      headers: withAuth(root.body.authId),
      payload: { current: company.password, password: 'Another-horse-7!' },
    });
    const traded = await t.trade(company.code, company.secret);

    expect(changed.statusCode).toBe(200);
    expect(traded.statusCode).toBe(401);
    // A company whose owner never changed hers is untouched by that.
    expect((await t.trade(other.code, other.secret)).statusCode).toBe(200);
  });

  it('dies with a password the operator sets anew', async () => {
    const t = await stack();
    const company = await t.opened();
    const record = await t.client.getRecord(recordKeys.tenant(company.id).user('root'));
    // What the operator's reset writes: the root's record under a new generation.
    await t.client.putRecord(
      recordKeys.tenant(company.id).user('root'),
      { ...(record?.data as object), generation: 'a-new-generation' },
      record?.tag ?? null,
    );

    expect((await t.trade(company.code, company.secret)).statusCode).toBe(401);
  });

  it('opens nothing where the sign-in record named "root" is no root’s', async () => {
    const t = await stack();
    const company = await t.opened();
    const record = await t.client.getRecord(recordKeys.tenant(company.id).user('root'));
    await t.client.putRecord(
      recordKeys.tenant(company.id).user('root'),
      { ...(record?.data as object), root: false, employeeId: newId() },
      record?.tag ?? null,
    );

    expect((await t.trade(company.code, company.secret)).statusCode).toBe(401);
  });

  it('opens nothing where the root’s sign-in record is missing', async () => {
    const t = await stack();
    const company = await t.opened();
    const record = await t.client.getRecord(recordKeys.tenant(company.id).user('root'));
    await t.client.removeRecord(recordKeys.tenant(company.id).user('root'), record?.tag ?? '');

    expect((await t.trade(company.code, company.secret)).statusCode).toBe(401);
  });

  it('a second trade is a 401, and of two at once one enters', async () => {
    const t = await stack();
    const company = await t.opened();

    const both = await Promise.all([
      t.trade(company.code, company.secret),
      t.trade(company.code, company.secret, OTHER_DEVICE),
    ]);

    expect(both.map((reply) => reply.statusCode).sort()).toEqual([200, 401]);
    expect((await t.trade(company.code, company.secret)).statusCode).toBe(401);
  });

  it('every refusal is the same 401, whatever the reason', async () => {
    const t = await stack();
    const wrong = await t.opened('wrong-co');
    const spent = await t.opened('spent-co');
    const old = await t.opened('old-co');
    const changed = await t.opened('changed-co');
    const crossed = await t.opened('crossed-co');
    await seedTenant(t.client, 'made-by-credo');
    await t.trade(spent.code, spent.secret);
    t.time.advance(SIGN_UP_KEY_DAYS * DAY_MS);
    const root = await t.client.getRecord(recordKeys.tenant(changed.id).user('root'));
    await t.client.putRecord(
      recordKeys.tenant(changed.id).user('root'),
      { ...(root?.data as object), generation: 'another' },
      root?.tag ?? null,
    );

    const reasons = [
      await t.trade(wrong.code, (await made()).secret),
      await t.trade(spent.code, spent.secret),
      await t.trade(old.code, old.secret),
      await t.trade(changed.code, changed.secret),
      await t.trade(crossed.code, wrong.secret),
      await t.trade('made-by-credo', wrong.secret),
    ];

    expect(reasons.map((reply) => reply.statusCode)).toEqual([401, 401, 401, 401, 401, 401]);
    for (const reply of reasons) expect(refusal(reply)).toEqual(refusal(reasons[0]));
  });

  it('a new company that takes a refused one’s address is not opened by the old key', async () => {
    const t = await stack();
    const old = await made();
    await t.sendSignUp('phu-quy', old.hash);
    await t.app.inject({
      method: 'DELETE',
      url: signUpRoutes.one('phu-quy'),
      headers: withAuth(t.op.authId),
    });
    const fresh = await made();
    expect((await t.sendSignUp('phu-quy', fresh.hash)).statusCode).toBe(201);
    expect((await t.approve('phu-quy')).statusCode).toBe(200);

    const stale = await t.trade('phu-quy', old.secret);
    const right = await t.trade('phu-quy', fresh.secret);

    expect(stale.statusCode).toBe(401);
    expect(right.statusCode).toBe(200);
  });

  it('a company whose request held no key, or that credo made, has nothing to trade', async () => {
    const t = await stack();
    await seedTenant(t.client, 'made-by-credo');
    const any = (await made()).secret;

    expect((await t.trade('made-by-credo', any)).statusCode).toBe(401);
    expect(await t.client.listRecords(recordKeys.tenant('none').all)).toMatchObject({
      records: [],
    });
  });

  it('the body is checked first: a short secret or one field more is a 400, and nothing is spent', async () => {
    const t = await stack();
    const company = await t.opened();
    const post = (payload: object) =>
      t.app.inject({
        method: 'POST',
        url: signInRoutes.signUpKey,
        headers: { [CLIENT_HEADER]: company.code, [DEVICE_HEADER]: DEVICE },
        payload,
      });

    expect((await post({ secret: 'short' })).statusCode).toBe(400);
    expect((await post({ secret: company.secret, more: 1 })).statusCode).toBe(400);
    expect((await post({})).statusCode).toBe(400);

    expect((await t.trade(company.code, company.secret)).statusCode).toBe(200);
  });

  it('the key is written before the index, so a company that exists always has its key', async () => {
    const order: string[] = [];
    const lines: string[] = [];
    const t = await bffOn(cs, {
      logger: { stream: { write: (line: string) => void lines.push(line) } },
      wrap: (client) => ({
        ...client,
        putRecord: async (key, data, tag) => {
          order.push(key);
          return await client.putRecord(key, data, tag);
        },
      }),
    });
    const op = await joinedOperator(t);
    const key = await made();
    await t.app.inject({
      method: 'POST',
      url: signUpRoutes.send,
      payload: { name: 'Phú Quý', contactName: 'An', contactPhone: PHONE, keyHash: key.hash },
    });
    order.length = 0;

    await t.app.inject({
      method: 'POST',
      url: signUpRoutes.approve('phu-quy'),
      headers: withAuth(op.authId),
    });

    const at = (suffix: string) => order.findIndex((one) => one.endsWith(suffix));
    expect(at('.sign-up-key')).toBeGreaterThan(-1);
    expect(at('.sign-up-key')).toBeLessThan(order.indexOf(recordKeys.client('phu-quy')));
  });
});

export type { T };
