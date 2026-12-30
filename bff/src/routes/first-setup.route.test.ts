import {
  clientStaffSetupReplySchema,
  clientStaffSetupRoute,
  CStorageError,
  type CStorageClient,
  type Employee,
  firstSetupReplySchema,
  isDeleted,
  meReplySchema,
  optionsReplySchema,
  recordKeys,
  ROOT_NAME,
  ROUTES,
  sessionReplySchema,
  signInRoutes,
  STARTING_SHOWN,
  firstSetupQuietRoute,
  staffSwitchesReplySchema,
  storedClientSchema,
  type FirstSetupPlan,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { SoftwareAuthenticator } from '../../tests/authenticator';
import { recordingActivity } from '../../tests/audit';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { joinedOperator } from '../../tests/operator';
import { partOf, putPart } from '../../tests/settings';
import {
  bffOn,
  DEVICE,
  ORIGIN,
  OTHER_DEVICE,
  scoped,
  signIn,
  storedPeople,
  withAuth,
} from '../../tests/tenant';
import { newId } from '../ids';
import { pressFirstSetup } from '../records/first-setup';
import { tenantStorage } from '../records/records';
import { writeParts } from '../records/settings';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

const HER = 'Nguyễn Thị Hoa';
const USR4 = { prefix: 'USR-', digits: 4 };
/** The plan of the mockup's first look, with the numbering the walk takes. */
const PLAN: FirstSetupPlan = {
  departments: [
    { name: 'Văn phòng', people: 2 },
    { name: 'Kho', people: 3 },
  ],
  numbering: USR4,
};

/** What a test does to the store's writes: it runs before a write of the key, or cuts one so that it
 * never lands. `arm` counts the writes from then on, so the company's own making is not among them. */
const hooks = {
  counts: new Map<string, number>(),
  before: undefined as undefined | ((key: string, nth: number) => Promise<void>),
  cut: undefined as undefined | ((key: string, nth: number) => boolean),
  /** A key whose read fails, as a store that cannot be reached does. */
  unreadable: undefined as undefined | ((key: string) => boolean),
  /** The request log's lines at warn and above. */
  logged: [] as string[],
  arm() {
    this.counts.clear();
    this.before = undefined;
    this.cut = undefined;
    this.unreadable = undefined;
    this.logged.length = 0;
  },
};
const hooked = (client: CStorageClient): CStorageClient => ({
  ...client,
  // not async: a promise more on a read would move the races these tests set up
  getRecord(key) {
    if (hooks.unreadable?.(key)) return Promise.reject(new CStorageError(503, 'the read was cut'));
    return client.getRecord(key);
  },
  async putRecord(key, data, ifTag) {
    const nth = (hooks.counts.get(key) ?? 0) + 1;
    hooks.counts.set(key, nth);
    await hooks.before?.(key, nth);
    if (hooks.cut?.(key, nth)) throw new CStorageError(503, 'the write was cut');
    return await client.putRecord(key, data, ifTag);
  },
});

let made = 0;
/** A company as the operator's create makes it, its owner signed in by the root's password. */
async function company() {
  hooks.arm();
  const activity = recordingActivity();
  const t = await bffOn(cs, {
    activity: activity.client,
    wrap: hooked,
    logger: {
      level: 'warn',
      stream: {
        write: (line: string) => {
          if (line.includes('audit route answered with no entry declared')) throw new Error(line);
          hooks.logged.push(line);
        },
      },
    },
  });
  const op = await joinedOperator(t);
  made += 1;
  const code = `first-co-${made}`;
  const create = await t.app.inject({
    method: 'POST',
    url: '/api/operator/clients',
    headers: withAuth(op.authId),
    payload: { code, name: 'Hoa Trading', ownerName: HER },
  });
  expect(create.statusCode).toBe(201);
  const { password } = create.json<{ password: string }>();
  const line = storedClientSchema.parse((await t.client.getRecord(recordKeys.client(code)))?.data);
  const keys = recordKeys.tenant(line.id);
  // A company the console makes starts with Branding alone: the operator ticks Staff for the one that sets itself up.
  await putPart(t.client, line.id, 'settings-shown', { ...STARTING_SHOWN, staff: true });
  const door = scoped(t.app, code);
  const own = await signIn(door, { name: ROOT_NAME, password });
  expect(own.response.statusCode).toBe(200);
  // the company's own making is not the press's to say
  activity.entries.length = 0;
  const call = (
    method: 'GET' | 'POST' | 'PUT',
    url: string,
    authId: string,
    payload?: object,
    device = DEVICE,
  ) => door.inject({ method, url, headers: withAuth(authId, device), payload });
  const me = async (authId = own.body.authId, device = DEVICE) =>
    meReplySchema.parse((await call('GET', ROUTES.me, authId, undefined, device)).json());
  const press = (plan?: FirstSetupPlan | object, authId = own.body.authId, device = DEVICE) =>
    call('POST', ROUTES.firstSetup, authId, plan === undefined ? {} : { plan }, device);
  const putOff = (authId = own.body.authId, device = DEVICE, word = 'ask') =>
    call('POST', firstSetupQuietRoute, authId, { quiet: word }, device);
  const people = () => storedPeople(t.client, line.id);
  const part = async () =>
    (await partOf(t.client, line.id, 'first-setup'))?.record as {
      made: { state: string } & Record<string, unknown>;
      quiet: string[];
    };
  const operatorSetup = async () => {
    const read = await t.app.inject({
      method: 'GET',
      url: clientStaffSetupRoute(code),
      headers: withAuth(op.authId),
    });
    return clientStaffSetupReplySchema.parse(read.json());
  };
  const operatorSaves = async (next: object, version?: string) => {
    const was = await operatorSetup();
    return await t.app.inject({
      method: 'PUT',
      url: clientStaffSetupRoute(code),
      headers: withAuth(op.authId),
      payload: { setup: { ...was.setup, ...next }, version: version ?? was.version },
    });
  };
  const addPerson = (payload: object) =>
    call('POST', ROUTES.employees, own.body.authId, { extra: {}, ...payload });
  return {
    ...t,
    op,
    activity,
    code,
    id: line.id,
    keys,
    password,
    door,
    own,
    call,
    me,
    press,
    putOff,
    people,
    part,
    operatorSetup,
    operatorSaves,
    addPerson,
  };
}
type Co = Awaited<ReturnType<typeof company>>;

const madeOf = (reply: { json: () => unknown }) => firstSetupReplySchema.parse(reply.json()).made;
const codes = (list: Employee[]) => list.map((one) => one.code).sort();

/** A colleague with a password, as the owner adds them, signed in. */
async function colleague(t: Co) {
  const added = await t.addPerson({ name: 'Bình', code: 'BINH' });
  expect(added.statusCode).toBe(201);
  const { password, employee } = added.json<{
    password: string;
    employee: { employee: { id: string } };
  }>();
  const session = await signIn(t.door, { name: 'BINH', password });
  return { id: employee.employee.id, authId: session.body.authId };
}

describe('Who is told of the first setup, and who is asked', () => {
  it('tells the owner of a company the operator made that it is open and asked, at a sign-in and at `me`', async () => {
    const t = await company();
    const session = await signIn(t.door, { name: ROOT_NAME, password: t.password });
    expect(sessionReplySchema.parse(session.response.json()).firstSetup).toEqual({
      state: 'open',
      ask: true,
      quiet: [],
    });
    expect((await t.me()).firstSetup).toEqual({ state: 'open', ask: true, quiet: [] });
  });

  it('tells the owner after a passkey as after a password', async () => {
    const t = await company();
    await putPart(t.client, t.id, 'signin-methods', {
      code: true,
      email: false,
      qr: true,
      passkey: true,
    });
    const authenticator = new SoftwareAuthenticator(ORIGIN);
    const added = await t.door.inject({
      method: 'POST',
      url: signInRoutes.ownPasskeyOptions,
      headers: withAuth(t.own.body.authId),
      payload: { current: t.password },
    });
    const asked = optionsReplySchema.parse(added.json());
    const stored = await t.door.inject({
      method: 'POST',
      url: signInRoutes.ownPasskeyAdd,
      headers: withAuth(t.own.body.authId),
      payload: { token: asked.token, response: authenticator.register(asked.options as never, {}) },
    });
    expect(stored.statusCode).toBe(201);
    const options = optionsReplySchema.parse(
      (
        await t.door.inject({
          method: 'POST',
          url: signInRoutes.passkeyOptions,
          headers: { 'x-device-id': DEVICE },
        })
      ).json(),
    );
    const entered = await t.door.inject({
      method: 'POST',
      url: signInRoutes.passkeySignIn,
      headers: { 'x-device-id': DEVICE },
      payload: {
        token: options.token,
        response: authenticator.authenticate(options.options, {}),
      },
    });
    expect(entered.statusCode).toBe(200);
    expect(sessionReplySchema.parse(entered.json()).firstSetup).toEqual({
      state: 'open',
      ask: true,
      quiet: [],
    });
  });

  it('tells a colleague nothing, and refuses the press and the question put off, 403', async () => {
    const t = await company();
    const other = await colleague(t);
    expect(await t.me(other.authId)).not.toHaveProperty('firstSetup');
    expect((await t.press(PLAN, other.authId)).statusCode).toBe(403);
    expect((await t.putOff(other.authId)).statusCode).toBe(403);
    expect(await t.people()).toHaveLength(2);
    expect((await t.part()).made.state).toBe('open');
  });

  it('tells a root with no person nothing, even where the company holds the part, and refuses her the press, 403', async () => {
    const t = await company();
    // The root's record as the data set leaves it: no link to a person.
    const root = await t.client.getRecord(t.keys.user(ROOT_NAME));
    await t.client.putRecord(
      t.keys.user(ROOT_NAME),
      { ...(root!.data as object), employeeId: null },
      root!.tag,
    );
    const session = await signIn(t.door, { name: ROOT_NAME, password: t.password });
    expect(sessionReplySchema.parse(session.response.json())).not.toHaveProperty('firstSetup');
    expect((await t.press(PLAN, session.body.authId)).statusCode).toBe(403);
    expect((await t.putOff(session.body.authId)).statusCode).toBe(403);
  });

  it('asks nobody of a company with no such part: one the data set or the terminal made', async () => {
    const t = await company();
    const settings = (await t.client.getRecord(t.keys.settings))!;
    const { 'first-setup': _gone, ...rest } = settings.data as Record<string, unknown>;
    await t.client.putRecord(t.keys.settings, rest, settings.tag);
    expect(await t.me()).not.toHaveProperty('firstSetup');
    expect((await t.press(PLAN)).statusCode).toBe(403);
    expect((await t.putOff()).statusCode).toBe(403);
  });

  it('asks, and sets up, a company that holds no staff setup part, as one with none', async () => {
    const t = await company();
    const settings = (await t.client.getRecord(t.keys.settings))!;
    const { 'staff-setup': _gone, ...rest } = settings.data as Record<string, unknown>;
    await t.client.putRecord(t.keys.settings, rest, settings.tag);
    expect((await t.me()).firstSetup?.ask).toBe(true);
    expect(madeOf(await t.press(PLAN))).toEqual({ departments: 2, people: 5 });
    expect((await t.operatorSetup()).setup.departments.map((one) => one.name)).toEqual([
      'Văn phòng',
      'Kho',
    ]);
  });

  it('a fault in what the sign-in and `me` read of the setup is logged with the tenant’s id and no name, reads as not told, and the sign-in stands', async () => {
    const t = await company();
    hooks.arm();
    // the read the opening's question makes, and no other: the sign-in reads the same record for its own business
    hooks.unreadable = (key) =>
      key === t.keys.settings && new Error().stack!.includes('firstSetupOf');

    const session = await signIn(t.door, { name: ROOT_NAME, password: t.password });
    const me = await t.call('GET', ROUTES.me, session.body.authId);
    const change = await t.call('GET', ROUTES.me, t.own.body.authId);

    expect(session.response.statusCode).toBe(200);
    expect(sessionReplySchema.parse(session.response.json())).not.toHaveProperty('firstSetup');
    expect(me.statusCode).toBe(200);
    expect(meReplySchema.parse(me.json())).not.toHaveProperty('firstSetup');
    expect(change.statusCode).toBe(200);
    const logged = hooks.logged.join('');
    expect(logged).toContain(t.id);
    expect(logged).not.toContain(HER);
    expect(logged).not.toContain(ROOT_NAME);
    hooks.arm();
    expect((await t.me()).firstSetup?.ask).toBe(true);
  });

  it('does not shut the owner out where the part does not parse: she is asked nothing', async () => {
    const t = await company();
    await putPart(t.client, t.id, 'first-setup', 'broken');
    const session = await signIn(t.door, { name: ROOT_NAME, password: t.password });
    expect(session.response.statusCode).toBe(200);
    expect(sessionReplySchema.parse(session.response.json())).not.toHaveProperty('firstSetup');
  });

  it('does not ask once a department stands, once a second person is there, or while credo hides the Staff group', async () => {
    const withDepartment = await company();
    expect(
      (
        await withDepartment.operatorSaves({
          departments: [{ name: 'Kho', permissions: {}, extra: {} }],
        })
      ).statusCode,
    ).toBe(200);
    expect((await withDepartment.me()).firstSetup).toEqual({
      state: 'open',
      ask: false,
      quiet: [],
    });

    const withPerson = await company();
    expect((await withPerson.addPerson({ name: 'Bình' })).statusCode).toBe(201);
    expect((await withPerson.me()).firstSetup?.ask).toBe(false);

    const hidden = await company();
    await putPart(hidden.client, hidden.id, 'settings-shown', {
      branding: true,
      languages: true,
      staff: false,
    });
    expect((await hidden.me()).firstSetup?.ask).toBe(false);
    expect((await hidden.press(PLAN)).statusCode).toBe(403);

    // A company that starts with Branding alone is not asked until the operator ticks Staff, and then is.
    const started = await company();
    await putPart(started.client, started.id, 'settings-shown', { ...STARTING_SHOWN });
    expect((await started.me()).firstSetup?.ask).toBe(false);
    expect((await started.press(PLAN)).statusCode).toBe(403);
    await putPart(started.client, started.id, 'settings-shown', {
      ...STARTING_SHOWN,
      staff: true,
    });
    expect((await started.me()).firstSetup?.ask).toBe(true);
  });

  it('asks about a second person only while that person is not deleted', async () => {
    const t = await company();
    const added = await t.addPerson({ name: 'Bình' });
    const { employee } = added.json<{ employee: { employee: Employee; version: string } }>();
    expect((await t.me()).firstSetup?.ask).toBe(false);
    const deleted = await t.call(
      'POST',
      `${ROUTES.employees}/${employee.employee.id}/delete`,
      t.own.body.authId,
      { version: employee.version },
    );
    expect(deleted.statusCode).toBe(200);
    expect((await t.me()).firstSetup?.ask).toBe(true);
  });

  it('asks a setup begun even where "Để sau" was pressed: it is work she ordered, and the press with no plan ends it', async () => {
    const t = await company();
    hooks.arm();
    hooks.cut = (key, nth) => key === t.keys.employees && nth === 1;
    expect((await t.press(PLAN)).statusCode).toBe(503);
    hooks.arm();
    expect((await t.putOff()).statusCode).toBe(204);
    const again = await signIn(t.door, { name: ROOT_NAME, password: t.password });
    expect(sessionReplySchema.parse(again.response.json()).firstSetup).toEqual({
      state: 'begun',
      ask: true,
      quiet: ['ask'],
    });
    expect(madeOf(await t.press(undefined, again.body.authId))).toEqual({
      departments: 2,
      people: 5,
    });
    expect((await t.me()).firstSetup).toEqual({ state: 'done', ask: false, quiet: ['ask'] });
  });

  it('asks no more after "Để sau", on this device or another, and keeps it over a new sign-in', async () => {
    const t = await company();
    const other = await signIn(t.door, { name: ROOT_NAME, password: t.password }, OTHER_DEVICE);
    expect((await t.putOff()).statusCode).toBe(204);
    expect((await t.me(other.body.authId, OTHER_DEVICE)).firstSetup).toEqual({
      state: 'open',
      ask: false,
      quiet: ['ask'],
    });
    const again = await signIn(t.door, { name: ROOT_NAME, password: t.password });
    expect(sessionReplySchema.parse(again.response.json()).firstSetup).toEqual({
      state: 'open',
      ask: false,
      quiet: ['ask'],
    });
    // put off twice writes nothing more, and leaves one word
    const before = await partOf(t.client, t.id, 'first-setup');
    expect((await t.putOff()).statusCode).toBe(204);
    expect(await partOf(t.client, t.id, 'first-setup')).toEqual(before);
    expect(t.activity.entries).toEqual([]);
    expect((await t.putOff(t.own.body.authId, DEVICE, 'other')).statusCode).toBe(400);
  });

  it('row: each reminder silenced is kept in quiet, told at the next opening and after a new sign-in, and the setup stays', async () => {
    const t = await company();
    const other = await signIn(t.door, { name: ROOT_NAME, password: t.password }, OTHER_DEVICE);
    expect((await t.putOff(t.own.body.authId, DEVICE, 'setup')).statusCode).toBe(204);
    expect((await t.me(other.body.authId, OTHER_DEVICE)).firstSetup).toEqual({
      state: 'open',
      ask: true,
      quiet: ['setup'],
    });
    expect((await t.putOff(t.own.body.authId, DEVICE, 'names')).statusCode).toBe(204);
    // twice writes nothing more
    const before = await partOf(t.client, t.id, 'first-setup');
    expect((await t.putOff(t.own.body.authId, DEVICE, 'names')).statusCode).toBe(204);
    expect(await partOf(t.client, t.id, 'first-setup')).toEqual(before);
    const again = await signIn(t.door, { name: ROOT_NAME, password: t.password });
    expect(sessionReplySchema.parse(again.response.json()).firstSetup).toEqual({
      state: 'open',
      ask: true,
      quiet: ['setup', 'names'],
    });
    expect(t.activity.entries).toEqual([]);
  });

  it('is the owner’s alone: a colleague silences nothing', async () => {
    const t = await company();
    const other = await colleague(t);
    expect((await t.putOff(other.authId, DEVICE, 'names')).statusCode).toBe(403);
    expect((await t.putOff(other.authId, DEVICE, 'setup')).statusCode).toBe(403);
    expect((await t.part()).quiet).toEqual([]);
  });
});

describe('The press, and the cuts and races of its three writes', () => {
  it('makes the departments, the people and the owner’s code, answers what was made, and says each in the log', async () => {
    const t = await company();
    const reply = await t.press(PLAN);

    expect(reply.statusCode).toBe(200);
    expect(madeOf(reply)).toEqual({ departments: 2, people: 5 });
    const people = await t.people();
    expect(codes(people)).toEqual([
      'USR-0001',
      'USR-0002',
      'USR-0003',
      'USR-0004',
      'USR-0005',
      'USR-0006',
    ]);
    const owner = people.find((one) => one.name === HER)!;
    expect(owner.code).toBe('USR-0001');
    expect(owner.department).toBeNull();
    expect(owner.signedIn).toBeUndefined();
    const setup = await t.operatorSetup();
    expect(setup.setup.departments.map((one) => one.name)).toEqual(['Văn phòng', 'Kho']);
    expect(setup.setup.numbering).toEqual(USR4);
    expect(new Set(setup.setup.departments.map((one) => one.colourSlot)).size).toBe(2);
    const named = people.filter((one) => one.name !== HER);
    expect(named.every((one) => one.name === one.code)).toBe(true);
    expect(named.every((one) => one.signedIn === false)).toBe(true);
    expect(named.map((one) => one.department?.name).sort()).toEqual([
      'Kho',
      'Kho',
      'Kho',
      'Văn phòng',
      'Văn phòng',
    ]);
    expect(named.every((one) => one.position === null && !isDeleted(one))).toBe(true);
    expect((await t.part()).made).toEqual({ state: 'done', departments: 2, people: 5 });
    expect((await t.me()).firstSetup).toEqual({ state: 'done', ask: false, quiet: [] });
    // the numbers are counted, so a person added now takes the next
    const next = await t.addPerson({ name: 'Mới' });
    expect(next.json<{ employee: { employee: Employee } }>().employee.employee.code).toBe(
      'USR-0007',
    );
    // the old number is never given again under its own prefix
    const usr = await t.addPerson({ name: 'Cũ', code: 'NV-001' });
    expect(usr.statusCode).toBe(201);
  });

  it('where the operator gave the company its format before her first opening, her NV- number still follows it: she ends USR-0001, the people USR-0002 on, and NV-001 is never given again', async () => {
    const t = await company();
    expect((await t.operatorSaves({ numbering: USR4 })).statusCode).toBe(200);

    const reply = await t.press(PLAN);

    expect(madeOf(reply)).toEqual({ departments: 2, people: 5 });
    const people = await t.people();
    expect(codes(people)).toEqual([
      'USR-0001',
      'USR-0002',
      'USR-0003',
      'USR-0004',
      'USR-0005',
      'USR-0006',
    ]);
    expect(people.find((one) => one.name === HER)!.code).toBe('USR-0001');
    const usr = await t.addPerson({ name: 'Cũ', code: 'NV-001' });
    expect(usr.statusCode).toBe(201);
  });

  it('writes one line for the setup, one employee.create a person, employee.code for the owner, and no line for a press again', async () => {
    const t = await company();
    expect((await t.press(PLAN)).statusCode).toBe(200);
    const people = await t.people();
    const owner = people.find((one) => one.name === HER)!;
    const lines = t.activity.entries;
    expect(lines.map((one) => one.action).sort()).toEqual([
      'employee.code',
      'employee.create',
      'employee.create',
      'employee.create',
      'employee.create',
      'employee.create',
      'staff.setup',
    ]);
    const created = lines.filter((one) => one.action === 'employee.create');
    expect(created.map((one) => one.targetId).sort()).toEqual(
      people
        .filter((one) => one.id !== owner.id)
        .map((one) => one.id)
        .sort(),
    );
    const codeLine = lines.find((one) => one.action === 'employee.code')!;
    expect(codeLine.targetId).toBe(owner.id);
    expect(codeLine.actorId).toBe(`employee.${owner.id}`);
    expect(codeLine.memo).toMatchObject({
      outcome: 'saved',
      before: { code: 'NV-001' },
      after: { code: 'USR-0001' },
    });
    const setupLine = lines.find((one) => one.action === 'staff.setup')!;
    expect(setupLine.memo).toMatchObject({
      outcome: 'saved',
      before: { departments: [] },
      after: { departments: [{ name: 'Văn phòng' }, { name: 'Kho' }], numbering: USR4 },
    });
    lines.length = 0;
    expect((await t.press(PLAN)).statusCode).toBe(200);
    expect(lines).toEqual([]);
  });

  it('makes people nobody can sign in as: no sign-in record, no password, no right of their own', async () => {
    const t = await company();
    await t.press(PLAN);
    const records = await t.client.listRecords(t.keys.userPrefix);
    expect(records.records.map(({ key }) => key)).toEqual([t.keys.user(ROOT_NAME)]);
    const tried = await signIn(t.door, { name: 'USR-0002', password: 'Anything-9!' });
    expect(tried.response.statusCode).toBe(401);
    const people = await t.people();
    expect(people.every((one) => Object.keys(one.permissions).length === 0)).toBe(true);
  });

  it('keeps the owner’s code where the format is the one she has, and where she holds a word of her own', async () => {
    const same = await company();
    expect(
      madeOf(
        await same.press({
          departments: [{ name: 'Kho', people: 2 }],
          numbering: { prefix: 'NV-', digits: 3 },
        }),
      ),
    ).toEqual({ departments: 1, people: 2 });
    expect(codes(await same.people())).toEqual(['NV-001', 'NV-002', 'NV-003']);
    expect(same.activity.entries.map((one) => one.action)).not.toContain('employee.code');

    const word = await company();
    const me = (await word.people())[0];
    const changed = await word.call('PUT', `${ROUTES.employees}/${me.id}`, word.own.body.authId, {
      version: (await word.call('GET', '/api/copies/staff', word.own.body.authId)).json<{
        data: { people: { employee: Employee; version: string }[] };
      }>().data.people[0].version,
      name: HER,
      code: 'CHU',
      extra: {},
    });
    expect(changed.statusCode).toBe(200);
    expect(madeOf(await word.press(PLAN))).toEqual({ departments: 2, people: 5 });
    expect(codes(await word.people())).toEqual([
      'CHU',
      'USR-0001',
      'USR-0002',
      'USR-0003',
      'USR-0004',
      'USR-0005',
    ]);
  });

  it('with no department and nobody, "Bắt đầu dùng" goes the same three writes: the format is saved, her code follows it, it ends done at 0 and 0, with no word put off', async () => {
    const t = await company();
    const reply = await t.press({ departments: [], numbering: USR4 });
    expect(madeOf(reply)).toEqual({ departments: 0, people: 0 });
    expect((await t.operatorSetup()).setup.numbering).toEqual(USR4);
    expect(codes(await t.people())).toEqual(['USR-0001']);
    expect(await t.part()).toEqual({
      made: { state: 'done', departments: 0, people: 0 },
      quiet: [],
    });
    expect(t.activity.entries.map((one) => one.action).sort()).toEqual([
      'employee.code',
      'staff.setup',
    ]);
    expect((await t.me()).firstSetup).toEqual({ state: 'done', ask: false, quiet: [] });
  });

  it('with no department and nobody and the format she has, her code stays and only the setup is said', async () => {
    const t = await company();
    expect(
      madeOf(await t.press({ departments: [], numbering: { prefix: 'NV-', digits: 3 } })),
    ).toEqual({ departments: 0, people: 0 });
    expect(t.activity.entries.map((one) => one.action)).toEqual(['staff.setup']);
  });

  it('with no department and nobody, cut after begin: the press again finishes it, her code follows once, and each line is said once', async () => {
    const t = await company();
    hooks.arm();
    hooks.cut = (key, nth) => key === t.keys.employees && nth === 1;
    expect((await t.press({ departments: [], numbering: USR4 })).statusCode).toBe(503);
    expect((await t.part()).made.state).toBe('begun');
    hooks.arm();
    expect(madeOf(await t.press(undefined))).toEqual({ departments: 0, people: 0 });
    expect(codes(await t.people())).toEqual(['USR-0001']);
    expect((await t.part()).made.state).toBe('done');
    expect(t.activity.entries.map((one) => one.action).sort()).toEqual([
      'employee.code',
      'staff.setup',
    ]);
  });

  it('with departments and nobody, makes the departments alone', async () => {
    const t = await company();
    expect(
      madeOf(await t.press({ departments: [{ name: 'Kho', people: 0 }], numbering: USR4 })),
    ).toEqual({
      departments: 1,
      people: 0,
    });
    expect(codes(await t.people())).toEqual(['USR-0001']);
  });

  it('refuses a plan that is no plan, 400, and an open setup with none, writing nothing', async () => {
    const t = await company();
    const refusals = [
      { departments: [{ name: 'Kho', people: 101 }], numbering: USR4 },
      {
        departments: [
          { name: 'Kho', people: 1 },
          { name: 'KHO', people: 1 },
        ],
        numbering: USR4,
      },
      { departments: [{ name: ' ', people: 1 }], numbering: USR4 },
      { departments: [], numbering: { prefix: '', digits: 1 } },
      { departments: [{ name: 'Kho', people: 99 }], numbering: { prefix: 'USR-', digits: 2 } },
    ];
    for (const plan of refusals)
      expect((await t.press(plan)).statusCode, JSON.stringify(plan)).toBe(400);
    expect((await t.call('POST', ROUTES.firstSetup, t.own.body.authId, {})).statusCode).toBe(400);
    expect(
      (await t.call('POST', ROUTES.firstSetup, t.own.body.authId, { plan: PLAN, more: 1 }))
        .statusCode,
    ).toBe(400);
    expect(await t.people()).toHaveLength(1);
    expect((await t.part()).made.state).toBe('open');
    expect(t.activity.entries.filter((one) => one.memo?.outcome === 'saved')).toEqual([]);
  });

  it('row: the press never arrives: nothing is kept, she is asked again', async () => {
    const t = await company();
    expect(await t.people()).toHaveLength(1);
    expect((await t.operatorSetup()).setup.departments).toEqual([]);
    expect((await t.part()).made).toEqual({ state: 'open' });
    expect((await t.me()).firstSetup?.ask).toBe(true);
  });

  it('row: cut after begin: the departments, the format and the ids are kept; the press again makes the people with the same ids, and tomorrow it finishes by itself', async () => {
    const t = await company();
    hooks.arm();
    hooks.cut = (key, nth) => key === t.keys.employees && nth === 1;

    const cut = await t.press(PLAN);

    expect(cut.statusCode).toBe(503);
    expect(await t.people()).toHaveLength(1);
    // the departments stand, so the setup's line stands as saved, not refused
    expect(t.activity.entries.map((one) => [one.action, one.memo?.outcome])).toEqual([
      ['staff.setup', 'saved'],
    ]);
    const kept = (await t.part()).made as {
      state: string;
      people: { id: string }[];
      departments: number;
    };
    expect(kept.state).toBe('begun');
    expect(kept.people).toHaveLength(5);
    expect((await t.operatorSetup()).setup.departments.map((one) => one.name)).toEqual([
      'Văn phòng',
      'Kho',
    ]);
    // closed, she is asked again on the next opening
    const next = await signIn(t.door, { name: ROOT_NAME, password: t.password });
    expect(sessionReplySchema.parse(next.response.json()).firstSetup).toEqual({
      state: 'begun',
      ask: true,
      quiet: [],
    });
    // it finishes with no plan at all
    hooks.arm();
    const finished = await t.press(undefined, next.body.authId);
    expect(madeOf(finished)).toEqual({ departments: 2, people: 5 });
    const people = await t.people();
    expect(
      people
        .filter((one) => one.name !== HER)
        .map((one) => one.id)
        .sort(),
    ).toEqual(kept.people.map((one) => one.id).sort());
    expect(people).toHaveLength(6);
    // over the two presses: one setup line, one create a person, one code line
    expect(t.activity.entries.map((one) => one.action).sort()).toEqual([
      'employee.code',
      'employee.create',
      'employee.create',
      'employee.create',
      'employee.create',
      'employee.create',
      'staff.setup',
    ]);
    expect(t.activity.entries.every((one) => one.memo?.outcome === 'saved')).toBe(true);
  });

  it('row: cut after begin, put off with "Để sau", then people added by hand: the opening does not ask, and a press with no plan or with one ends it as done with nobody made twice', async () => {
    const t = await company();
    hooks.arm();
    hooks.cut = (key, nth) => key === t.keys.employees && nth === 1;
    expect((await t.press(PLAN)).statusCode).toBe(503);
    hooks.arm();
    expect((await t.putOff()).statusCode).toBe(204);
    for (const name of ['Lan', 'Minh', 'Nam']) {
      expect((await t.addPerson({ name })).statusCode).toBe(201);
    }

    const next = await signIn(t.door, { name: ROOT_NAME, password: t.password });
    expect(sessionReplySchema.parse(next.response.json()).firstSetup).toEqual({
      state: 'begun',
      ask: false,
      quiet: ['ask'],
    });
    expect((await t.me()).firstSetup?.ask).toBe(false);
    // the press from a page with a plan, over such a setup, makes nobody either
    const withPlan = await t.press(PLAN, next.body.authId);
    expect(madeOf(withPlan)).toEqual({ departments: 2, people: 0 });
    expect(await t.people()).toHaveLength(4);
    expect((await t.part()).made).toEqual({ state: 'done', departments: 2, people: 0 });
    expect((await t.me()).firstSetup).toEqual({ state: 'done', ask: false, quiet: ['ask'] });
  });

  it('row: the same cut and "Để sau" with a person added, the press with no plan ends it with nobody made', async () => {
    const t = await company();
    hooks.arm();
    hooks.cut = (key, nth) => key === t.keys.employees && nth === 1;
    expect((await t.press(PLAN)).statusCode).toBe(503);
    hooks.arm();
    await t.putOff();
    await t.addPerson({ name: 'Lan' });

    expect(madeOf(await t.press())).toEqual({ departments: 2, people: 0 });
    expect(await t.people()).toHaveLength(2);
  });

  it('row: the same cut and "Để sau" with nobody added: the opening still asks and the press finishes it by itself', async () => {
    const t = await company();
    hooks.arm();
    hooks.cut = (key, nth) => key === t.keys.employees && nth === 1;
    expect((await t.press(PLAN)).statusCode).toBe(503);
    hooks.arm();
    await t.putOff();

    expect((await t.me()).firstSetup).toEqual({ state: 'begun', ask: true, quiet: ['ask'] });
    expect(madeOf(await t.press())).toEqual({ departments: 2, people: 5 });
    expect(await t.people()).toHaveLength(6);
  });

  it('row: cut after people: every person is there, still begun; the press again writes nobody and ends it', async () => {
    const t = await company();
    hooks.arm();
    hooks.cut = (key, nth) => key === t.keys.settings && nth === 2;

    expect((await t.press(PLAN)).statusCode).toBe(503);

    expect(await t.people()).toHaveLength(6);
    expect((await t.part()).made.state).toBe('begun');
    // everybody made has the line that says how: the cut press has said its writes
    const said = () => t.activity.entries.map((one) => one.action).sort();
    const every = [
      'employee.code',
      'employee.create',
      'employee.create',
      'employee.create',
      'employee.create',
      'employee.create',
      'staff.setup',
    ];
    expect(said()).toEqual(every);
    expect(t.activity.entries.every((one) => one.memo?.outcome === 'saved')).toBe(true);
    hooks.arm();
    const again = await t.press(PLAN);
    expect(madeOf(again)).toEqual({ departments: 2, people: 5 });
    expect(await t.people()).toHaveLength(6);
    expect((await t.part()).made.state).toBe('done');
    // the press after it writes nobody, so adds nothing
    expect(said()).toEqual(every);
  });

  it('row: the answer lost after done: the press again gets the same numbers and writes nothing', async () => {
    const t = await company();
    const first = await t.press(PLAN);
    const before = await t.client.getRecord(t.keys.settings);
    const people = await t.client.getRecord(t.keys.employees);
    t.activity.entries.length = 0;

    const again = await t.press(PLAN);

    expect(madeOf(again)).toEqual(madeOf(first));
    expect((await t.client.getRecord(t.keys.settings))?.tag).toBe(before?.tag);
    expect((await t.client.getRecord(t.keys.employees))?.tag).toBe(people?.tag);
    expect(t.activity.entries).toEqual([]);
  });

  it('row: two devices press at once with other boxes: the first begin wins, both open the list, both say what was made', async () => {
    for (let round = 0; round < 3; round += 1) {
      const t = await company();
      const other = await signIn(
        t.door,
        { name: ROOT_NAME, password: t.password },
        'device-bbbb-0002',
      );
      const alike = {
        departments: [{ name: 'Giao hàng', people: 4 }],
        numbering: { prefix: 'GH-', digits: 2 },
      };

      const [one, two] = await Promise.all([
        t.press(PLAN),
        t.press(alike, other.body.authId, OTHER_DEVICE),
      ]);

      expect([one.statusCode, two.statusCode]).toEqual([200, 200]);
      const [a, b] = [madeOf(one), madeOf(two)];
      expect(a).toEqual(b);
      const people = await t.people();
      expect(people).toHaveLength(1 + a!.people);
      expect(new Set(people.map((person) => person.id)).size).toBe(people.length);
      expect(new Set(people.map((person) => person.code)).size).toBe(people.length);
      expect((await t.part()).made.state).toBe('done');
      expect(t.activity.entries.filter((entry) => entry.action === 'employee.create')).toHaveLength(
        a!.people,
      );
      expect(t.activity.entries.filter((entry) => entry.action === 'staff.setup')).toHaveLength(1);
    }
  });

  it('row: one finishes while the other is being filled in: her press is the row above, and nothing moves under her hands', async () => {
    const t = await company();
    expect((await t.press(PLAN)).statusCode).toBe(200);
    const kept = await t.client.getRecord(t.keys.employees);

    const late = await t.press({
      departments: [{ name: 'Khác', people: 7 }],
      numbering: { prefix: 'ZZ-', digits: 3 },
    });

    expect(madeOf(late)).toEqual({ departments: 2, people: 5 });
    expect((await t.client.getRecord(t.keys.employees))?.tag).toBe(kept?.tag);
    expect((await t.operatorSetup()).setup.numbering).toEqual(USR4);
  });

  it('row: "Để sau" on one, the press on the other: both are kept, it is made and not asked again', async () => {
    const t = await company();
    const other = await signIn(
      t.door,
      { name: ROOT_NAME, password: t.password },
      'device-bbbb-0002',
    );
    hooks.arm();
    hooks.before = async (key, nth) => {
      if (key === t.keys.settings && nth === 1) {
        hooks.before = undefined;
        expect((await t.putOff(other.body.authId, OTHER_DEVICE)).statusCode).toBe(204);
      }
    };

    const reply = await t.press(PLAN);

    expect(madeOf(reply)).toEqual({ departments: 2, people: 5 });
    expect(await t.part()).toEqual({
      made: { state: 'done', departments: 2, people: 5 },
      quiet: ['ask'],
    });
    expect((await t.me()).firstSetup).toEqual({ state: 'done', ask: false, quiet: ['ask'] });
  });

  it('row: both reminders silenced at the same moment, and one with a press of the setup: every word is kept', async () => {
    const t = await company();
    const other = await signIn(
      t.door,
      { name: ROOT_NAME, password: t.password },
      'device-bbbb-0002',
    );
    hooks.arm();
    hooks.before = async (key, nth) => {
      if (key === t.keys.settings && nth === 1) {
        hooks.before = undefined;
        expect((await t.putOff(other.body.authId, OTHER_DEVICE, 'names')).statusCode).toBe(204);
      }
    };
    const both = await Promise.all([
      t.putOff(t.own.body.authId, DEVICE, 'setup'),
      t.putOff(t.own.body.authId, DEVICE, 'ask'),
    ]);
    expect(both.map((reply) => reply.statusCode)).toEqual([204, 204]);
    expect([...(await t.part()).quiet].sort()).toEqual(['ask', 'names', 'setup']);

    hooks.arm();
    hooks.before = async (key, nth) => {
      if (key === t.keys.settings && nth === 1) {
        hooks.before = undefined;
        expect((await t.putOff(other.body.authId, OTHER_DEVICE, 'setup')).statusCode).toBe(204);
      }
    };
    expect(madeOf(await t.press(PLAN))).toEqual({ departments: 2, people: 5 });
    const after = await t.part();
    expect(after.made).toEqual({ state: 'done', departments: 2, people: 5 });
    expect([...after.quiet].sort()).toEqual(['ask', 'names', 'setup']);
  });

  it('row: credo’s operator saves departments before begin: theirs stay, nothing is made, the answer says so', async () => {
    const t = await company();
    hooks.arm();
    hooks.before = async (key, nth) => {
      if (key === t.keys.settings && nth === 1) {
        hooks.before = undefined;
        expect(
          (await t.operatorSaves({ departments: [{ name: 'Của họ', permissions: {}, extra: {} }] }))
            .statusCode,
        ).toBe(200);
      }
    };

    const reply = await t.press(PLAN);

    expect(reply.statusCode).toBe(200);
    expect(madeOf(reply)).toBeNull();
    expect((await t.operatorSetup()).setup.departments.map((one) => one.name)).toEqual(['Của họ']);
    expect((await t.operatorSetup()).setup.numbering).toBeUndefined();
    expect(await t.people()).toHaveLength(1);
    expect((await t.part()).made.state).toBe('open');
    // only the operator's own save is in the log: the press wrote nothing
    expect(t.activity.entries.map((one) => one.action)).toEqual(['client.staffSetup']);
    expect((await t.me()).firstSetup?.ask).toBe(false);
  });

  it('row: the operator opened the setup before begin and saves after: hers stays, and the operator is told 409 with the setup as it is', async () => {
    const t = await company();
    const opened = await t.operatorSetup();
    expect((await t.press(PLAN)).statusCode).toBe(200);

    const saved = await t.operatorSaves(
      { departments: [{ name: 'Muộn', permissions: {}, extra: {} }] },
      opened.version,
    );

    expect(saved.statusCode).toBe(409);
    expect((await t.operatorSetup()).setup.departments.map((one) => one.name)).toEqual([
      'Văn phòng',
      'Kho',
    ]);
  });

  it('row: a department removed, or the format changed, by the operator between begin and people: its people are made with no department and the codes follow the format as it is then', async () => {
    const t = await company();
    hooks.arm();
    hooks.cut = (key, nth) => key === t.keys.employees && nth === 1;
    expect((await t.press(PLAN)).statusCode).toBe(503);
    const read = await t.operatorSetup();
    const kept = read.setup.departments.filter((one) => one.name === 'Văn phòng');
    expect(
      (await t.operatorSaves({ departments: kept, numbering: { prefix: 'NS-', digits: 4 } }))
        .statusCode,
    ).toBe(200);

    hooks.arm();
    expect(madeOf(await t.press(PLAN))).toEqual({ departments: 2, people: 5 });

    const people = (await t.people()).filter((one) => one.name !== HER);
    expect(codes(people)).toEqual(['NS-0001', 'NS-0002', 'NS-0003', 'NS-0004', 'NS-0005']);
    expect(people.filter((one) => one.department === null)).toHaveLength(3);
    expect(people.filter((one) => one.department?.name === 'Văn phòng')).toHaveLength(2);
    // her own code is the one decided at begin
    expect((await t.people()).find((one) => one.name === HER)?.code).toBe('USR-0001');
  });

  it('row: a colour or a switch saved at the same moment: both are kept', async () => {
    const t = await company();
    hooks.arm();
    hooks.before = async (key, nth) => {
      if (key === t.keys.settings && nth === 1) {
        hooks.before = undefined;
        const read = await t.app.inject({
          method: 'GET',
          url: `/api/operator/clients/${t.code}/staff-switches`,
          headers: withAuth(t.op.authId),
        });
        const held = staffSwitchesReplySchema.parse(read.json());
        const saved = await t.app.inject({
          method: 'PUT',
          url: `/api/operator/clients/${t.code}/staff-switches`,
          headers: withAuth(t.op.authId),
          payload: { switches: { ...held.switches, avatar: true }, version: held.version },
        });
        expect(saved.statusCode).toBe(200);
      }
    };

    expect(madeOf(await t.press(PLAN))).toEqual({ departments: 2, people: 5 });

    expect((await partOf(t.client, t.id, 'staff-switches'))?.record).toMatchObject({
      avatar: true,
    });
    expect((await t.part()).made.state).toBe('done');
  });

  it('row: somebody added from her other tab before begin: they are kept and so is everything planned, the codes one later than the screen said', async () => {
    const t = await company();
    const added = await t.addPerson({ name: 'Bình' });
    expect(added.statusCode).toBe(201);

    const reply = await t.press(PLAN);

    expect(madeOf(reply)).toEqual({ departments: 2, people: 5 });
    expect(await t.people()).toHaveLength(7);
    expect((await t.operatorSetup()).setup.departments).toHaveLength(2);
    expect((await t.part()).made).toMatchObject({ state: 'done', people: 5 });
  });

  it('row: somebody added between begin and people: they are kept, the codes come after theirs, and one person more is there', async () => {
    const t = await company();
    hooks.arm();
    hooks.cut = (key, nth) => key === t.keys.employees && nth === 1;
    expect((await t.press(PLAN)).statusCode).toBe(503);
    hooks.arm();
    const added = await t.addPerson({ name: 'Bình', code: 'USR-0004' });
    expect(added.statusCode).toBe(201);

    expect(madeOf(await t.press(PLAN))).toEqual({ departments: 2, people: 5 });

    expect(codes(await t.people())).toEqual([
      'USR-0001',
      'USR-0004',
      'USR-0005',
      'USR-0006',
      'USR-0007',
      'USR-0008',
      'USR-0009',
    ]);
    expect((await t.people()).filter((one) => one.name === 'Bình')).toHaveLength(1);
  });

  it('row: somebody holds the code meant for her between the two: she keeps hers, and the people come after', async () => {
    const t = await company();
    hooks.arm();
    hooks.cut = (key, nth) => key === t.keys.employees && nth === 1;
    expect((await t.press(PLAN)).statusCode).toBe(503);
    hooks.arm();
    expect((await t.addPerson({ name: 'Bình', code: 'USR-0001' })).statusCode).toBe(201);

    expect(madeOf(await t.press(PLAN))).toEqual({ departments: 2, people: 5 });

    const people = await t.people();
    expect(people.find((one) => one.name === HER)?.code).toBe('NV-001');
    expect(codes(people)).toEqual([
      'NV-001',
      'USR-0001',
      'USR-0002',
      'USR-0003',
      'USR-0004',
      'USR-0005',
      'USR-0006',
    ]);
    expect(t.activity.entries.map((one) => one.action)).not.toContain('employee.code');
  });

  it('row: her own code typed by hand between the two: her word stands', async () => {
    const t = await company();
    hooks.arm();
    hooks.cut = (key, nth) => key === t.keys.employees && nth === 1;
    expect((await t.press(PLAN)).statusCode).toBe(503);
    hooks.arm();
    const doc = (await t.call('GET', '/api/copies/staff', t.own.body.authId)).json<{
      data: { people: { employee: Employee; version: string }[] };
    }>().data.people[0];
    const typed = await t.call('PUT', `${ROUTES.employees}/${doc.employee.id}`, t.own.body.authId, {
      version: doc.version,
      name: HER,
      code: 'CHU',
      extra: {},
    });
    expect(typed.statusCode).toBe(200);

    expect(madeOf(await t.press(PLAN))).toEqual({ departments: 2, people: 5 });

    expect((await t.people()).find((one) => one.name === HER)?.code).toBe('CHU');
  });

  it('a person deleted from the list before people are made is not given the owner’s code', async () => {
    const t = await company();
    hooks.arm();
    hooks.cut = (key, nth) => key === t.keys.employees && nth === 1;
    expect((await t.press(PLAN)).statusCode).toBe(503);
    hooks.arm();
    // a deleted person holding the code meant for her does not stop her taking it
    const { seedPeople } = await import('../../tests/tenant');
    await seedPeople(t.client, t.id, {
      id: newId(),
      code: 'USR-0001',
      name: 'Đã xóa',
      department: null,
      position: null,
      permissions: {},
      archived: true,
      extra: { isDeleted: true },
    });

    expect(madeOf(await t.press(PLAN))).toEqual({ departments: 2, people: 5 });

    const people = await t.people();
    expect(people.find((one) => one.name === HER)?.code).toBe('USR-0001');
    expect(people.filter((one) => one.code === 'USR-0001')).toHaveLength(2);
  });
});

/** `count` people added by hand, each with the code the list gives; their ids and versions. */
async function addedThere(t: Co, count: number) {
  const there: { id: string; version: string; code: string }[] = [];
  for (let at = 0; at < count; at += 1) {
    const added = await t.addPerson({ name: `Có sẵn ${at + 1}` });
    expect(added.statusCode).toBe(201);
    const { employee } = added.json<{ employee: { employee: Employee; version: string } }>();
    there.push({
      id: employee.employee.id,
      version: employee.version,
      code: employee.employee.code,
    });
  }
  return there;
}

describe('The press over people already there', () => {
  it('row: two people there, then the press: they stay as they are, the departments and the planned people come, the codes after every code held', async () => {
    const t = await company();
    const there = await addedThere(t, 2);
    expect(there.map((one) => one.code)).toEqual(['NV-002', 'NV-003']);
    expect((await t.me()).firstSetup?.ask).toBe(false);

    const reply = await t.press(PLAN);

    expect(madeOf(reply)).toEqual({ departments: 2, people: 5 });
    const people = await t.people();
    expect(codes(people)).toEqual([
      'NV-002',
      'NV-003',
      'USR-0001',
      'USR-0002',
      'USR-0003',
      'USR-0004',
      'USR-0005',
      'USR-0006',
    ]);
    for (const one of there) {
      const kept = people.find((person) => person.id === one.id)!;
      expect([kept.code, kept.department]).toEqual([one.code, null]);
    }
    expect(people.find((one) => one.name === HER)!.code).toBe('USR-0001');
    expect((await t.operatorSetup()).setup.departments).toHaveLength(2);
    expect((await t.part()).made).toEqual({ state: 'done', departments: 2, people: 5 });
    expect(t.activity.entries.filter((one) => one.action === 'employee.create')).toHaveLength(7);
  });

  it('row: ten people imported, then the press of an older page: both, twenty in all, the answer says the ten made', async () => {
    const t = await company();
    await addedThere(t, 10);

    const reply = await t.press({
      departments: [{ name: 'Kho', people: 10 }],
      numbering: { prefix: 'USR-', digits: 4 },
    });

    expect(madeOf(reply)).toEqual({ departments: 1, people: 10 });
    expect(await t.people()).toHaveLength(21);
  });

  it('row: somebody there deleted before the press: their number is not given again', async () => {
    const t = await company();
    const [gone] = await addedThere(t, 1);
    const deleted = await t.call(
      'POST',
      `${ROUTES.employees}/${gone.id}/delete`,
      t.own.body.authId,
      { version: gone.version },
    );
    expect(deleted.statusCode).toBe(200);
    await addedThere(t, 1);

    expect(madeOf(await t.press(PLAN))).toEqual({ departments: 2, people: 5 });

    const live = (await t.people()).filter((one) => !isDeleted(one));
    expect(live.filter((one) => one.code === gone.code)).toHaveLength(0);
    expect(codes(live)).toEqual([
      'NV-003',
      'USR-0001',
      'USR-0002',
      'USR-0003',
      'USR-0004',
      'USR-0005',
      'USR-0006',
    ]);
  });

  it('row: two people there, put off, cut after begin: the departments, the ids and others 2 are kept; "Thử lại", another device and the next opening each make the planned people once', async () => {
    const t = await company();
    await addedThere(t, 2);
    hooks.arm();
    hooks.cut = (key, nth) => key === t.keys.employees && nth === 1;
    expect((await t.press(PLAN)).statusCode).toBe(503);
    hooks.arm();
    expect((await t.putOff()).statusCode).toBe(204);

    const kept = (await t.part()).made as unknown as { others: number; people: { id: string }[] };
    expect(kept.others).toBe(2);
    expect(kept.people).toHaveLength(5);
    expect((await t.operatorSetup()).setup.departments).toHaveLength(2);
    const next = await signIn(t.door, { name: ROOT_NAME, password: t.password });
    expect(sessionReplySchema.parse(next.response.json()).firstSetup).toEqual({
      state: 'begun',
      ask: true,
      quiet: ['ask'],
    });
    expect(madeOf(await t.press(undefined, next.body.authId))).toEqual({
      departments: 2,
      people: 5,
    });
    expect(await t.people()).toHaveLength(8);
    expect(madeOf(await t.press(PLAN))).toEqual({ departments: 2, people: 5 });
    expect(await t.people()).toHaveLength(8);
  });

  it('row: the same cut put off, "Thử lại" with the plan again makes the planned people once', async () => {
    const t = await company();
    await addedThere(t, 2);
    hooks.arm();
    hooks.cut = (key, nth) => key === t.keys.employees && nth === 1;
    expect((await t.press(PLAN)).statusCode).toBe(503);
    hooks.arm();
    await t.putOff();

    expect(madeOf(await t.press(PLAN))).toEqual({ departments: 2, people: 5 });
    expect(await t.people()).toHaveLength(8);
  });

  it('row: two people there, put off, cut after people: everybody is there, and the next press writes nobody and ends it', async () => {
    const t = await company();
    await addedThere(t, 2);
    hooks.arm();
    hooks.cut = (key, nth) => key === t.keys.settings && nth === 2;
    expect((await t.press(PLAN)).statusCode).toBe(503);
    hooks.arm();
    await t.putOff();
    expect(await t.people()).toHaveLength(8);
    const kept = await t.client.getRecord(t.keys.employees);

    expect(madeOf(await t.press())).toEqual({ departments: 2, people: 5 });

    expect(await t.people()).toHaveLength(8);
    expect((await t.client.getRecord(t.keys.employees))?.tag).toBe(kept?.tag);
    expect((await t.part()).made).toEqual({ state: 'done', departments: 2, people: 5 });
  });

  it('row: the same cut after begin, then somebody added by hand: nobody planned is made, the departments are', async () => {
    const t = await company();
    await addedThere(t, 2);
    hooks.arm();
    hooks.cut = (key, nth) => key === t.keys.employees && nth === 1;
    expect((await t.press(PLAN)).statusCode).toBe(503);
    hooks.arm();
    await t.putOff();
    expect((await t.addPerson({ name: 'Thêm tay' })).statusCode).toBe(201);
    expect((await t.me()).firstSetup?.ask).toBe(false);

    expect(madeOf(await t.press())).toEqual({ departments: 2, people: 0 });

    expect(await t.people()).toHaveLength(4);
    expect((await t.part()).made).toEqual({ state: 'done', departments: 2, people: 0 });
  });

  it('row: the same, and somebody of before deleted too: the count is as it was, so the planned people are made', async () => {
    const t = await company();
    const there = await addedThere(t, 2);
    hooks.arm();
    hooks.cut = (key, nth) => key === t.keys.employees && nth === 1;
    expect((await t.press(PLAN)).statusCode).toBe(503);
    hooks.arm();
    await t.putOff();
    expect((await t.addPerson({ name: 'Thêm tay' })).statusCode).toBe(201);
    const deleted = await t.call(
      'POST',
      `${ROUTES.employees}/${there[0].id}/delete`,
      t.own.body.authId,
      { version: there[0].version },
    );
    expect(deleted.statusCode).toBe(200);
    expect((await t.me()).firstSetup?.ask).toBe(true);

    expect(madeOf(await t.press())).toEqual({ departments: 2, people: 5 });

    expect((await t.people()).filter((one) => !isDeleted(one))).toHaveLength(8);
  });

  it('row: a colleague holds the code meant for her as it begins: hers stays and no code line is said', async () => {
    const t = await company();
    expect((await t.addPerson({ name: 'Bình', code: 'USR-0001' })).statusCode).toBe(201);

    expect(madeOf(await t.press(PLAN))).toEqual({ departments: 2, people: 5 });

    const people = await t.people();
    expect(people.find((one) => one.name === HER)!.code).toBe('NV-001');
    expect(codes(people)).toEqual([
      'NV-001',
      'USR-0001',
      'USR-0002',
      'USR-0003',
      'USR-0004',
      'USR-0005',
      'USR-0006',
    ]);
    expect(t.activity.entries.map((one) => one.action)).not.toContain('employee.code');
    expect((await t.part()).made).toMatchObject({ state: 'done' });
  });

  it('row: departments saved before begin, by the operator, with people there: those stay, nothing is made, and the answer says so', async () => {
    const t = await company();
    await addedThere(t, 2);
    expect(
      (await t.operatorSaves({ departments: [{ name: 'Kho', permissions: {}, extra: {} }] }))
        .statusCode,
    ).toBe(200);

    expect(madeOf(await t.press(PLAN))).toBeNull();

    expect(await t.people()).toHaveLength(3);
    expect((await t.operatorSetup()).setup.departments.map((one) => one.name)).toEqual(['Kho']);
    expect((await t.part()).made.state).toBe('open');
  });

  it('row: two devices press at once with other boxes, two people there: the first begin wins and both open the list with the same numbers', async () => {
    const t = await company();
    await addedThere(t, 2);
    const other = await signIn(
      t.door,
      { name: ROOT_NAME, password: t.password },
      'device-bbbb-0002',
    );

    const [one, two] = await Promise.all([
      t.press(PLAN),
      t.press(
        {
          departments: [{ name: 'Giao hàng', people: 4 }],
          numbering: { prefix: 'GH-', digits: 2 },
        },
        other.body.authId,
        OTHER_DEVICE,
      ),
    ]);

    expect([one.statusCode, two.statusCode]).toEqual([200, 200]);
    expect(madeOf(one)).toEqual(madeOf(two));
    const people = await t.people();
    expect(people).toHaveLength(3 + madeOf(one)!.people);
    expect(new Set(people.map((person) => person.code)).size).toBe(people.length);
  });

  it('a setup begun stored with no others reads as none, is asked, and finishes as today', async () => {
    const t = await company();
    const id = newId();
    await putPart(t.client, t.id, 'first-setup', {
      made: { state: 'begun', departments: 0, people: [{ id, departmentId: null }] },
      quiet: ['ask'],
    });
    expect((await t.me()).firstSetup).toEqual({ state: 'begun', ask: true, quiet: ['ask'] });
    expect((await t.addPerson({ name: 'Thêm tay' })).statusCode).toBe(201);
    expect((await t.me()).firstSetup?.ask).toBe(false);

    expect(madeOf(await t.press())).toEqual({ departments: 0, people: 0 });
  });

  it('the same stored with no others and nobody added: the planned person is made', async () => {
    const t = await company();
    const id = newId();
    await putPart(t.client, t.id, 'first-setup', {
      made: { state: 'begun', departments: 0, people: [{ id, departmentId: null }] },
      quiet: ['ask'],
    });

    expect(madeOf(await t.press())).toEqual({ departments: 0, people: 1 });
    expect((await t.people()).some((one) => one.id === id)).toBe(true);
  });
});

describe('The records under the press, read directly', () => {
  it('refuses a press for a person the list does not hold or has deleted: 403, nothing written', async () => {
    const t = await company();
    const asking = { storage: tenantStorage(t.client, t.id), log: { info: () => undefined } };

    await expect(pressFirstSetup(asking, newId(), PLAN, () => undefined)).rejects.toMatchObject({
      status: 403,
    });

    expect(await t.people()).toHaveLength(1);
    expect((await t.part()).made.state).toBe('open');
  });

  it('refuses a company with no settings record: 403', async () => {
    const t = await company();
    const asking = { storage: tenantStorage(t.client, newId()), log: { info: () => undefined } };
    await expect(pressFirstSetup(asking, newId(), PLAN, () => undefined)).rejects.toMatchObject({
      status: 403,
    });
  });

  it('writes parts only over a record the company holds: none is a call that writes nothing', async () => {
    const t = await company();
    const answer = await writeParts(tenantStorage(t.client, newId()), (settings) => ({
      parts: {},
      answer: settings === null,
    }));
    expect(answer).toBe(true);
  });
});
