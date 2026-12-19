import type { InjectOptions } from 'fastify';
import { putPart } from './settings';
import {
  DEVICE_HEADER,
  CLIENT_HEADER,
  type ActivityClient,
  type BodyEncoding,
  type CStorageClient,
  type Employee,
  EVERY_SIGN_IN_METHOD,
  NO_SWITCHES,
  normaliseSignInName,
  recordKeys,
  storedStaffSchema,
  type StoredUser,
} from '@credo/shared';
import { newId } from '../src/ids';
import { buildApp } from '../src/app';
import type { PhotoStore } from '../src/photo-store';
import { hashPassword } from '../src/calling/password';
import { startingConfig } from '../src/records/clients';
import { tenantStorage } from '../src/records/records';
import { STAFF_LIST } from '../src/records/staff-list';
import { change } from '../src/records/whole';
import { freshTenant, type RunningCStorage } from './c-storage';

export const DEVICE = 'device-aaaa-0001';
export const OTHER_DEVICE = 'device-bbbb-0002';
export const ROOT = { name: 'root', password: 'correct horse battery' };

export const CODE = 'acme-co';
/** The address the tests' operator opens: the relying party is its host, `localhost`. */
export const ORIGIN = 'http://localhost:3181';

/** A password's scrypt hash, made once for each password in the process: a test's setup then spends
 * its time on the routes, not on hashing the same few passwords again. */
const hashes = new Map<string, Promise<string>>();
const hashed = (password: string) => {
  let hash = hashes.get(password);
  if (!hash) {
    hash = hashPassword(password);
    hashes.set(password, hash);
  }
  return hash;
};

export { DAY_MS } from '@credo/shared';

/** A clock the test moves, started on a fixed day. */
function clock() {
  let time = Date.UTC(2026, 9, 28, 9, 0, 0);
  return {
    now: () => time,
    advance: (ms: number) => {
      time += ms;
    },
  };
}

export async function seedUser(
  storage: CStorageClient,
  tenantId: string,
  user: { name: string; password: string; root: boolean },
) {
  const stored: StoredUser = {
    passwordHash: await hashed(user.password),
    root: user.root,
    employeeId: null,
    passwordAt: 0,
    generation: '',
  };
  await storage.putRecord(recordKeys.tenant(tenantId).user(normaliseSignInName(user.name)), stored);
}

/** A person and their sign-in under their id, written as the root's add leaves them, with the test's password (none: no record, no password yet). */
export async function seedEmployee(
  storage: CStorageClient,
  tenantId: string,
  person: Partial<Employee> & { code: string; password?: string | null },
) {
  const { password = 'Staff-pass-1!', ...given } = person;
  const employee: Employee = {
    id: newId(),
    name: 'A person',
    department: null,
    position: null,
    permissions: {},
    archived: false,
    extra: {},
    ...given,
  };
  // A person with no password has no sign-in record yet, as the root's add leaves them.
  if (password !== null) {
    const stored: StoredUser = {
      passwordHash: await hashed(password),
      root: false,
      employeeId: employee.id,
      passwordAt: 0,
      generation: '',
    };
    await storage.putRecord(recordKeys.tenant(tenantId).user(employee.id), stored);
  }
  await seedPeople(storage, tenantId, employee);
  return { employee, password };
}

/** People written into a company's staff list as they are, with no sign-in: what no route would write. */
export const seedPeople = (storage: CStorageClient, tenantId: string, ...put: Employee[]) =>
  change(
    { storage: tenantStorage(storage, tenantId), log: { info: () => undefined } },
    STAFF_LIST,
    () => ({ put, answer: null }),
  );

/** A person of a company changed where they are stored, as another person's save in between. */
export async function movePerson(
  storage: CStorageClient,
  tenantId: string,
  id: string,
  over: Partial<Employee>,
) {
  const found = (await storedPeople(storage, tenantId)).find((one) => one.id === id)!;
  await seedPeople(storage, tenantId, { ...found, ...over });
}

/** A client under which a company's staff list moves just before each write of it, while `busy` says so. */
export const movingStaff =
  (busy: () => boolean) =>
  (client: CStorageClient): CStorageClient => ({
    ...client,
    async putRecord(key, data, ifTag) {
      if (busy() && key.endsWith('.employees.list')) {
        await client.putRecord(key, (await client.getRecord(key))?.data ?? { records: [] });
      }
      return await client.putRecord(key, data, ifTag);
    },
  });

/** A company's people as its staff list stores them, the deleted too, in the order added. */
export async function storedPeople(storage: CStorageClient, tenantId: string): Promise<Employee[]> {
  const found = await storage.getRecord(recordKeys.tenant(tenantId).employees);
  return found ? storedStaffSchema.parse(found.data).records.map(({ record }) => record) : [];
}

/** A tenant's index, its root, its sign-in methods and its switches, as a script's create leaves them
 * but with the test's known password, and no settings yet. Returns the minted id. */
export async function seedTenant(storage: CStorageClient, code: string) {
  const id = newId();
  await storage.putRecord(recordKeys.client(code), { id, name: 'Acme' }, null);
  await seedUser(storage, id, { ...ROOT, root: true });
  await putPart(storage, id, 'signin-methods', EVERY_SIGN_IN_METHOD);
  await putPart(storage, id, 'staff-switches', NO_SWITCHES);
  return id;
}

/** The default request log of a test: silent, but a route that carries an action and answers well
 * without declaring its entry throws out of the hook, so the route's own test goes red. */
const forgottenEntryFails = {
  level: 'error',
  stream: {
    write: (line: string) => {
      if (line.includes('audit route answered with no entry declared')) throw new Error(line);
    },
  },
};

/** The settings every made company has, which `seedTenant` leaves out (many tests need them absent):
 * the operator's delete reads them to know a line names the company's own box. */
export async function seedSettings(storage: CStorageClient, id: string) {
  await putPart(storage, id, 'config', startingConfig('Acme'));
}

/** A photo store that exists on no network: only the addresses signed for it are looked at. */
const TEST_PHOTO_STORE: PhotoStore = {
  url: 'https://photos.test/bucket',
  keyId: 'TESTKEYID',
  keySecret: 'test-key-secret',
};

/** The BFF over a service of its own on the running c-storage, where tests keep apart. */
export async function bffOn(
  cs: RunningCStorage,
  options: {
    now?: () => number;
    /** The sign-up route's own clock, as a local stack holds it with `SIGN_UP_FIXED_TIME`. */
    signUpNow?: () => number;
    /** The clock the orders, deliveries, closes and stock read the day from, as a local stack holds it with `TODAY_FIXED_TIME`. */
    today?: () => number;
    wrap?: (client: CStorageClient) => CStorageClient;
    /** Other boxes, each by name, as `STORAGE_BOXES` hands them in. */
    boxes?: Record<string, CStorageClient>;
    activity?: ActivityClient;
    /** Where photos are kept; the test store unless a test says none (`null`). */
    photoStore?: PhotoStore | null;
    logger?: Parameters<typeof buildApp>[0]['logger'];
    build?: string;
    /** The operator's address (`APP_ORIGIN`); a test of ridge's names passes `operator.<domain>`. */
    origin?: string;
    /** `on` makes the BFF refuse a plain call (a 406); `off` is the default. */
    bodyEncoding?: BodyEncoding;
    /** The plain key an `on` BFF lets a plain call through with; none, no call passes. */
    plainKey?: string;
    /** The environment's name (`ENV_NAME`), the first part of a photo's key; `local` unless a test says. */
    envName?: string;
  } = {},
) {
  const service = await freshTenant(cs);
  const time = clock();
  const storage = options.wrap ? options.wrap(service.client) : service.client;
  const app = buildApp({
    storage,
    ...(options.boxes === undefined ? {} : { boxes: options.boxes }),
    ...(options.activity === undefined ? {} : { activity: options.activity }),
    photoStore: options.photoStore === undefined ? TEST_PHOTO_STORE : options.photoStore,
    now: options.now ?? time.now,
    ...(options.signUpNow === undefined ? {} : { signUpNow: options.signUpNow }),
    ...(options.today === undefined ? {} : { today: options.today }),
    origin: options.origin ?? ORIGIN,
    serviceKey: service.accessKey,
    logger: options.logger ?? forgottenEntryFails,
    ...(options.build === undefined ? {} : { build: options.build }),
    ...(options.bodyEncoding === undefined ? {} : { bodyEncoding: options.bodyEncoding }),
    ...(options.plainKey === undefined ? {} : { plainKey: options.plainKey }),
    ...(options.envName === undefined ? {} : { envName: options.envName }),
  });
  return { ...service, app, time };
}

/** A tenant in a service of its own: the client's index and its root seeded as the operator's
 * create makes them, but with the test's known password and no settings yet (a test that wants
 * settings asks the create, or saves them). The app sends the tenant's code on every call. */
export async function tenantWithRoot(
  cs: RunningCStorage,
  options: Parameters<typeof bffOn>[1] & { code?: string } = {},
) {
  const code = options.code ?? CODE;
  const base = await bffOn(cs, options);
  const id = await seedTenant(base.client, code);
  const app = scoped(base.app, code);
  return { ...base, app, id, code, keys: recordKeys.tenant(id) };
}

/** The same app, every call sent with a client's code unless the call names its own headers. */
export function scoped(app: ReturnType<typeof buildApp>, code: string) {
  return {
    inject: (options: InjectOptions) =>
      app.inject({ ...options, headers: { [CLIENT_HEADER]: code, ...options.headers } }),
    app,
  };
}

export type TenantApp = Pick<ReturnType<typeof scoped>, 'inject'>;

export async function signIn(
  app: TenantApp,
  credentials: { name: string; password: string } = ROOT,
  device = DEVICE,
) {
  const response = await app.inject({
    method: 'POST',
    url: '/api/auth/sign-in',
    headers: { [DEVICE_HEADER]: device },
    payload: credentials,
  });
  return { response, body: response.json<{ authId: string; expiresAt: number }>() };
}

/** A signed-in call's headers: the handle, and the device it was issued under (the tests' own
 * unless the sign-in named another). */
export const withAuth = (authId: string, device = DEVICE) => ({
  'x-auth-id': authId,
  [DEVICE_HEADER]: device,
});
