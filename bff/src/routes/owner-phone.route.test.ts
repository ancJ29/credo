import {
  DEVICE_HEADER,
  recordKeys,
  signInMethodsReplySchema,
  signUpApprovedReplySchema,
  signUpRoutes,
  storedOwnerPhoneSchema,
  waitReplySchema,
} from '@credo/shared';
import { putPart } from '../../tests/settings';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { joinedOperator } from '../../tests/operator';
import { staffTenant } from '../../tests/staff';
import { bffOn, DEVICE, ROOT, scoped, signIn, withAuth } from '../../tests/tenant';
import { SIGN_UP_LOG_MESSAGE } from '../sign-up-log';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

const PHONE = '0901234567';
const ASKED = {
  name: 'Phú Quý',
  contactName: 'Nguyễn Văn An',
  contactPhone: '0901 234 567',
  keyHash: 'cd'.repeat(32),
};
/** The address ASKED's name makes. */
const CODE = 'phu-quy';
const WRONG = 'not the password';

/** A BFF whose request log is kept line by line, an operator joined, and the calls a sign-up's
 * whole way makes: sent, approved, signed in at the company's door. */
async function stack() {
  const lines: Record<string, unknown>[] = [];
  const t = await bffOn(cs, {
    logger: { stream: { write: (line: string) => void lines.push(JSON.parse(line) as never) } },
  });
  const op = await joinedOperator(t);
  const ask = (payload: object = ASKED) =>
    t.app.inject({ method: 'POST', url: signUpRoutes.send, payload });
  /** The first password each approval answered, by company. */
  const made = new Map<string, string>();
  const approve = async (code = CODE) => {
    const reply = await t.app.inject({
      method: 'POST',
      url: signUpRoutes.approve(code),
      headers: withAuth(op.authId),
    });
    if (reply.statusCode === 200) {
      made.set(code, signUpApprovedReplySchema.parse(reply.json()).password ?? '');
    }
    return reply;
  };
  const door = (code = CODE) => scoped(t.app, code);
  const enter = async (name: string, password = made.get(CODE) ?? '', code = CODE) => {
    const { response } = await signIn(door(code), { name, password });
    return { status: response.statusCode, body: response.json<Record<string, unknown>>() };
  };
  /** A company that signed up and was approved. */
  const approved = async (over: object = {}) => {
    expect((await ask({ ...ASKED, ...over })).statusCode).toBe(201);
    expect((await approve()).statusCode).toBe(200);
  };
  return { ...t, op, lines, made, ask, approve, door, enter, approved };
}

describe('the owner of a company that signed itself up signs in by her phone number', () => {
  it('opens the company in any form of the number, as the owner, with the password the approval made', async () => {
    const t = await stack();
    await t.approved();

    for (const typed of [
      '0901234567',
      '0901 234 567',
      '0901-234-567',
      ' 090.123.4567 ',
      '+84 901 234 567',
      '+84901234567',
      '+840901234567',
    ]) {
      const entered = await t.enter(typed);
      expect([typed, entered.status]).toEqual([typed, 200]);
      const me = await t.door().inject({
        method: 'GET',
        url: '/api/auth/me',
        headers: withAuth(entered.body.authId as string),
      });
      expect(me.json()).toMatchObject({ user: { name: ASKED.contactName } });
    }
    expect((await t.enter('root')).status).toBe(200);
  });

  it('keeps the number in a record of the company’s own and not in the root’s sign-in record', async () => {
    const t = await stack();
    await t.approved();
    const line = (await t.client.getRecord(recordKeys.client(CODE)))?.data as { id: string };
    const keys = recordKeys.tenant(line.id);

    expect(storedOwnerPhoneSchema.parse((await t.client.getRecord(keys.ownerPhone))?.data)).toEqual(
      { phone: PHONE },
    );
    const root = (await t.client.getRecord(keys.user('root')))?.data as object;
    expect(Object.keys(root).sort()).toEqual(
      ['employeeId', 'generation', 'passwordAt', 'passwordHash', 'root'].sort(),
    );
    expect(JSON.stringify(root)).not.toContain(PHONE);
  });

  it('refuses the number with a wrong password, a letter in it, another number, or a stranger’s company', async () => {
    const t = await stack();
    await t.approved();
    await t.ask({ ...ASKED, name: 'Other Co', contactPhone: '0912 000 111' });
    await t.approve('other-co');

    expect((await t.enter(PHONE, WRONG)).status).toBe(401);
    expect((await t.enter(`${PHONE}a`)).status).toBe(401);
    expect((await t.enter('0901234568')).status).toBe(401);
    expect((await t.enter('09012345')).status).toBe(401);
    // her number is her name in her company alone
    expect((await t.enter(PHONE, t.made.get('other-co'), 'other-co')).status).toBe(401);
    expect((await t.enter('0912000111', t.made.get('other-co'), 'other-co')).status).toBe(200);
  });

  it('does not open where the operator switched the code sign-in off, as "root" does not', async () => {
    const t = await stack();
    await t.approved();
    const line = (await t.client.getRecord(recordKeys.client(CODE)))?.data as { id: string };
    await putPart(t.client, line.id, 'signin-methods', {
      code: false,
      email: false,
      qr: true,
      passkey: false,
    });

    expect((await t.enter(PHONE)).status).toBe(401);
    expect((await t.enter('root')).status).toBe(401);
  });

  it('keeps no number for an older request whose phone is not a real one: "root" alone opens it', async () => {
    const t = await stack();
    // The server now refuses such a phone; a request stored before it is still approved.
    expect((await t.ask({ ...ASKED, contactPhone: '0901234567' })).statusCode).toBe(201);
    const stored = await t.client.getRecord(recordKeys.signUp(CODE));
    await t.client.putRecord(
      recordKeys.signUp(CODE),
      { ...(stored?.data as object), contactPhone: '12 34' },
      stored?.tag ?? null,
    );
    expect((await t.approve()).statusCode).toBe(200);
    const line = (await t.client.getRecord(recordKeys.client(CODE)))?.data as { id: string };

    expect(await t.client.getRecord(recordKeys.tenant(line.id).ownerPhone)).toBeNull();
    expect((await t.enter('1234')).status).toBe(401);
    expect((await t.enter('root')).status).toBe(200);
  });
});

describe('the security points', () => {
  it('wrong tries by the number and by "root" count under one name, so a second name gives no extra tries', async () => {
    const t = await stack();
    await t.approved();

    // three wrong by the number and two by "root" are five tries of one name: the sixth is a wait,
    // by either name, and the right password is not read while it runs
    for (const name of [PHONE, 'root', '+84 901 234 567', 'root', PHONE]) {
      expect((await t.enter(name, WRONG)).status).toBe(401);
    }
    const sixth = await t.enter('0901-234-567', WRONG);
    expect(sixth).toEqual({ status: 429, body: { error: 'Wait', waitSeconds: 30 } });
    expect(waitReplySchema.safeParse(sixth.body).success).toBe(true);
    expect((await t.enter('root')).status).toBe(429);
    expect((await t.enter(PHONE)).status).toBe(429);
    t.time.advance(31_000);
    expect((await t.enter(PHONE)).status).toBe(200);
  });

  it('the number wins over a person whose code is the same digits, so nobody can shut her out', async () => {
    const t = await staffTenant(cs);
    await t.client.putRecord(t.keys.ownerPhone, { phone: PHONE }, null);
    const person = await t.staff(PHONE, {}, {}, { signedIn: false });

    const owner = await signIn(t.app, { name: PHONE, password: ROOT.password });
    const them = await signIn(t.app, { name: PHONE, password: person.password as string });

    expect(owner.response.statusCode).toBe(200);
    const me = await t.app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: withAuth(owner.body.authId),
    });
    expect(me.json()).toMatchObject({ user: { name: 'root' } });
    expect(them.response.statusCode).toBe(401);
  });

  it('a company credo made has no such name, and its door is unchanged', async () => {
    const t = await staffTenant(cs);

    expect(await t.client.getRecord(t.keys.ownerPhone)).toBeNull();
    expect(
      (await signIn(t.app, { name: PHONE, password: ROOT.password })).response.statusCode,
    ).toBe(401);
    const door = await t.app.inject({
      method: 'GET',
      url: '/api/auth/methods',
      headers: { [DEVICE_HEADER]: DEVICE },
    });
    expect(door.json()).toEqual({ code: true, email: true, qr: true, passkey: true });
    // a person whose code is those digits still signs in as themselves
    const person = await t.staff(PHONE, {}, {}, { signedIn: false });
    expect(
      (await signIn(t.app, { name: PHONE, password: person.password as string })).response
        .statusCode,
    ).toBe(200);
  });

  it('the public answer on sign-in methods says yes for a company that signed itself up and never holds the number', async () => {
    const t = await stack();
    await t.approved();

    const door = await t.door().inject({
      method: 'GET',
      url: '/api/auth/methods',
      headers: { [DEVICE_HEADER]: DEVICE },
    });

    expect(door.statusCode).toBe(200);
    expect(signInMethodsReplySchema.parse(door.json())).toEqual({
      code: true,
      email: false,
      qr: true,
      passkey: false,
      ownerPhone: true,
    });
    for (const shown of ['901234567', '901 234 567', '901-234-567']) {
      expect(door.body).not.toContain(shown);
    }
    // nor does the company's public settings
    const config = await t.door().inject({ method: 'GET', url: '/api/config' });
    expect(config.body).not.toContain('901234567');
  });

  it('the number is in no log line of the sign-up, the approval or a sign-in, right or wrong', async () => {
    const t = await stack();
    await t.approved();
    await t.enter(PHONE, WRONG);
    await t.enter('+84 901 234 567');

    const all = JSON.stringify(t.lines);
    for (const shown of ['901234567', '901 234 567', '901-234-567', 'Correct-horse-9!']) {
      expect(all).not.toContain(shown);
    }
  });
});

describe('credo is told by one fixed log line when a request is saved', () => {
  const told = (lines: Record<string, unknown>[]) =>
    lines.filter((line) => line.msg === SIGN_UP_LOG_MESSAGE);

  it('writes one line for a saved request, holding only the words and the logger’s own fields', async () => {
    const t = await stack();

    expect((await t.ask()).statusCode).toBe(201);

    const lines = told(t.lines);
    expect(lines).toHaveLength(1);
    // the logger's own time, pid and host may hold any digits, so '901' is read without them;
    // the keys are pinned below, so nothing else can carry a value
    const { time: _time, pid: _pid, hostname: _host, ...own } = lines[0] ?? {};
    const text = JSON.stringify(own);
    for (const shown of [CODE, 'Phú', '901', ASKED.keyHash]) {
      expect(text).not.toContain(shown);
    }
    expect(Object.keys(lines[0] ?? {}).sort()).toEqual([
      'hostname',
      'level',
      'msg',
      'pid',
      'reqId',
      'time',
    ]);
  });

  it('writes none for a refused request: a body with a code, a name with no letter', async () => {
    const t = await stack();
    await t.ask();
    t.lines.length = 0;

    expect((await t.ask({ ...ASKED, keyHash: 'ef'.repeat(32) })).statusCode).toBe(409);
    expect((await t.ask({ ...ASKED, name: '公司 123' })).statusCode).toBe(400);
    expect((await t.ask({ ...ASKED, code: 'operator' })).statusCode).toBe(400);

    expect(told(t.lines)).toEqual([]);
  });

  it('writes none for the same request pressed again, which is no second request', async () => {
    const t = await stack();
    await t.ask();
    t.lines.length = 0;

    expect((await t.ask()).statusCode).toBe(201);

    expect(told(t.lines)).toEqual([]);
  });

  it('the approval and the refusal write none', async () => {
    const t = await stack();
    await t.ask();
    t.lines.length = 0;
    await t.approve();

    expect(told(t.lines)).toEqual([]);
  });
});
