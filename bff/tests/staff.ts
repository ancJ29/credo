import {
  addEmployeeReplySchema,
  driversOf,
  type Employee,
  type EmployeeDoc,
  type PermissionLayer,
  recordKeys,
  savedEmployeeSchema,
  type SignInMethods,
  staffCopySchema,
  type StaffSetup,
  type StaffSwitches,
} from '@credo/shared';
import { expect } from 'vitest';
import { tenantStorage } from '../src/records/records';
import { readSignInMethods, writeSignInMethods } from '../src/records/sign-in-methods';
import { readStaffSwitches, writeStaffSwitches } from '../src/records/staff-records';
import { type RunningCStorage } from './c-storage';
import { ROOT, seedEmployee, signIn, tenantWithRoot, withAuth } from './tenant';

type TenantOptions = Parameters<typeof tenantWithRoot>[1];

/** A tenant with its root signed in, and the calls a staff test makes as anyone. */
export async function staffTenant(cs: RunningCStorage, options: TenantOptions = {}) {
  const t = await tenantWithRoot(cs, options);
  const own = tenantStorage(t.client, t.id);
  const root = (await signIn(t.app)).body.authId;
  const as = (authId: string) => ({
    get: (url: string) => t.app.inject({ method: 'GET', url, headers: withAuth(authId) }),
    send: (method: 'POST' | 'PUT' | 'DELETE', url: string, payload?: unknown) =>
      t.app.inject({ method, url, headers: withAuth(authId), payload: payload as object }),
  });
  /** The root saves a setup over the one stored, and answers the stored one back. */
  const setup = async (next: {
    departments?: object[];
    positions?: object[];
    extra?: object;
    customFields?: object[];
    numbering?: object;
  }) => {
    const read = (await as(root).get('/api/staff-setup')).json<{
      setup: StaffSetup;
      version: string;
    }>();
    // A part left out stays as it is stored: a unit a person holds is not removed by leaving it out.
    const saved = await as(root).send('PUT', '/api/staff-setup', {
      setup: {
        departments: read.setup.departments,
        positions: read.setup.positions,
        extra: {},
        ...next,
      },
      version: read.version,
    });
    return saved.json<{ setup: StaffSetup; version: string }>();
  };
  /** What credo's operator switches on for the company, as the operator's route saves it: the ones
   * named change, the others stay as they were. */
  const switches = async (next: Partial<StaffSwitches>) => {
    const held = await readStaffSwitches(own);
    const all = { ...held.switches, ...next };
    expect(await writeStaffSwitches(own, all, held.version)).not.toBe('moved');
  };
  /** What credo's operator sets as the company's sign-in methods, as the operator's route leaves
   * them: the ones named change, the others stay as they were. */
  const methods = async (next: Partial<SignInMethods>) => {
    const held = await readSignInMethods(own);
    expect(await writeSignInMethods(own, { ...held.methods, ...next }, held.version)).not.toBe(
      'moved',
    );
  };
  /** A person who may sign in with `password`, holding `permissions` of their own and a unit each
   * in the setup, signed in. */
  const staff = async (
    code: string,
    layers: {
      department?: PermissionLayer;
      position?: PermissionLayer;
      own?: PermissionLayer;
    } = {},
    extra: Partial<Employee> = {},
    options: { signedIn?: boolean } = {},
  ) => {
    const before = (await as(root).get('/api/staff-setup')).json<{ setup: StaffSetup }>().setup;
    const seeded = await setup({
      departments: [
        ...before.departments,
        { name: `Dept ${code}`, permissions: layers.department ?? {}, extra: {} },
      ],
      positions: [
        ...before.positions,
        { name: `Position ${code}`, permissions: layers.position ?? {}, extra: {} },
      ],
    });
    const department = seeded.setup.departments.at(-1);
    const position = seeded.setup.positions.at(-1);
    const person = await seedEmployee(t.client, t.id, {
      code,
      department: { id: department!.id, name: department!.name },
      position: { id: position!.id, name: position!.name },
      permissions: layers.own ?? {},
      ...extra,
    });
    // A person who only needs to be there is not signed in: no handle, and a call with it is a 401.
    if (options.signedIn === false) return { ...person, authId: '', call: as('') };
    const session = await signIn(t.app, { name: code, password: person.password as string });
    return { ...person, authId: session.body.authId, call: as(session.body.authId) };
  };
  return {
    ...t,
    root,
    rootCall: as(root),
    as,
    setup,
    switches,
    methods,
    staff,
    ROOT,
    keys: recordKeys.tenant(t.id),
  };
}

type Tenant = Awaited<ReturnType<typeof staffTenant>>;
type Call = Tenant['rootCall'];

/** The person a change answered, without how the write moved the list, as the copy then holds them. */
export function savedDoc(json: unknown): EmployeeDoc {
  const { copy, ...doc } = savedEmployeeSchema.parse(json);
  expect(copy.after).not.toBe('');
  return doc;
}

/** The calls a staff test makes on a person, as the app's routes answer them. */
export const personCalls = {
  body: (over: object = {}) => ({ name: 'Mai Linh', code: 'EMP-1', extra: {}, ...over }),
  add: (call: Call, over: object = {}) =>
    call.send('POST', '/api/employees', personCalls.body(over)),
  /** A person added; an add that is not a 201 fails on its status. */
  added: async (call: Call, over: object = {}) => {
    const reply = await personCalls.add(call, over);
    expect(reply.statusCode).toBe(201);
    return addEmployeeReplySchema.parse(reply.json());
  },
  /** A person's code changed by the ordinary save, which names them as they are in the copy. */
  recode: async (call: Call, id: string, version: string, code: string) => {
    const found = await personCalls.found(call, id);
    return call.send('PUT', `/api/employees/${id}`, {
      version,
      name: found?.employee.name ?? 'Mai Linh',
      extra: {},
      code,
    });
  },
  /** The staff's copy as anyone of the company is sent it. */
  copy: async (call: Call) => {
    const reply = await call.get('/api/copies/staff');
    expect(reply.statusCode).toBe(200);
    const answer = staffCopySchema.parse(reply.json());
    if (!answer.changed) throw new Error('a call with no version is answered whole');
    return answer;
  },
  /** The codes of the people the app offers as a driver, worked out from the copy. */
  drivers: async (call: Call) => {
    const { setup, people } = (await personCalls.copy(call)).data;
    return driversOf(
      setup,
      people.map(({ employee }) => employee),
    ).map(({ code }) => code);
  },
  /** One person as the copy holds them; none is a person the copy lacks. */
  found: async (call: Call, id: string) =>
    (await personCalls.copy(call)).data.people.find(({ employee }) => employee.id === id),
  doc: async (call: Call, id: string) => {
    const found = await personCalls.found(call, id);
    if (!found) throw new Error('the staff copy lacks the person');
    return found;
  },
  codes: async (call: Call) =>
    (await personCalls.copy(call)).data.people.map(({ employee }) => employee.code).sort(),
  me: (t: Tenant, authId: string, device?: string) =>
    t.app.inject({ method: 'GET', url: '/api/auth/me', headers: withAuth(authId, device) }),
};
