import {
  customerRoutes,
  PERMISSIONS,
  type PermissionId,
  SWITCHES,
  type StaffSwitches,
} from '@credo/shared';
import { putPart } from './settings';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { startingConfig } from '../src/records/clients';
import { newId } from '../src/ids';
import { GUARDS, type Rule } from './guards';
import { memoryStorage } from './memory-storage';
import { joinedOperator } from './operator';
import {
  CODE,
  ORIGIN,
  scoped,
  seedEmployee,
  seedTenant,
  signIn,
  type TenantApp,
  withAuth,
} from './tenant';

/** What each caller of every route is answered, over the table of who may call it: a route is
 * refused (a 401 for no session, a 403 for no right) or let past exactly as `GUARDS` says. Let
 * past is any answer but those two: a body of nothing is a 400, an id nobody holds a 404. */

const NOW = Date.UTC(2026, 9, 28, 9, 0, 0);
const NOBODY = 'nobody-co';
const DAY = '2026-10-28';

/** A rule that asks every one of its rights (a list of rights asks any one of them). */
const asksEvery = (rule: Rule): rule is Extract<Rule, { every: readonly PermissionId[] }> =>
  typeof rule === 'object' && !Array.isArray(rule) && 'every' in rule;

const rightsOf = (rule: Rule): readonly PermissionId[] => {
  if (typeof rule === 'string') {
    return PERMISSIONS.includes(rule as PermissionId) ? [rule as PermissionId] : [];
  }
  if (asksEvery(rule)) return [];
  // a step's route of a company with no list asks its right alone
  return 'step' in rule ? [rule.step].flat() : rule;
};

/** The route with its parts filled in with what no record holds, so that no call changes anything. */
function urlOf(name: string, id: string) {
  const [, pattern] = name.split(' ') as [string, string];
  const operator = pattern.startsWith('/api/operator');
  return pattern
    .replace(':id', id)
    .replace(':driverId', id)
    .replace(':day', DAY)
    .replace(':kind', 'logo')
    .replace(':code', operator ? NOBODY : CODE);
}

/** A body of nothing, but for the one route that answers a 403 to who sends it, holding a password: an
 * empty one is its 400, past the guard. */
const bodyOf = (name: string) =>
  name === 'POST /api/auth/passkey/add-options' ? { current: '' } : {};

type Caller = { call: (name: string) => Promise<number> };

let unsigned: Caller;
let root: Caller;
let noRight: Caller;
let all: Caller;
let operator: Caller;
/** The operator's handle sent with the company's code, as no page sends it. */
let operatorInCompany: Caller;
let linked: Caller;
let both: Caller;
const holders = new Map<PermissionId, Caller>();

beforeAll(async () => {
  const { storage } = memoryStorage();
  const app = buildApp({
    storage,
    now: () => NOW,
    origin: ORIGIN,
    serviceKey: 'service-key',
    logger: false,
  });
  const id = await seedTenant(storage, CODE);
  // Every switch of the company is on, so that no route is refused for a switch.
  const on = Object.fromEntries(SWITCHES.map((key) => [key, true])) as StaffSwitches;
  await putPart(storage, id, 'staff-switches', on);
  const company = scoped(app, CODE);
  const gone = newId();
  const as = (app: TenantApp, authId: string | null): Caller => ({
    call: async (name) => {
      const [method] = name.split(' ');
      const reply = await app.inject({
        method: method,
        url: urlOf(name, gone),
        headers: authId === null ? {} : withAuth(authId),
        ...(method === 'GET' ? {} : { payload: bodyOf(name) }),
      });
      return reply.statusCode;
    },
  });
  const person = async (code: string, permissions: Partial<Record<PermissionId, boolean>>) => {
    await seedEmployee(storage, id, { code, permissions });
    const session = await signIn(company, { name: code, password: 'Staff-pass-1!' });
    return as(company, session.body.authId);
  };
  unsigned = as(company, null);
  const rootAuth = (await signIn(company)).body.authId;
  root = as(company, rootAuth);
  // A customer's link, given by the root to a customer of a company that gives links.
  await putPart(storage, id, 'config', {
    ...startingConfig('Acme'),
    customerTracking: { on: true },
  });
  const send = async (url: string, payload?: object) =>
    await company.inject({ method: 'POST', url, headers: withAuth(rootAuth), payload });
  const customer = (await send('/api/customers', { name: 'Khách', extra: {} })).json<{
    record: { id: string };
  }>().record;
  const { link } = (await send(customerRoutes.link(customer.id))).json<{ link: string }>();
  linked = as(company, link.split('#')[1]!);
  noRight = await person('NO-RIGHT', {});
  both = await person('BOTH', { 'customers.canEdit': true, 'orders.canView': true });
  all = await person('EVERY-RIGHT', Object.fromEntries(PERMISSIONS.map((one) => [one, true])));
  for (const [index, one] of PERMISSIONS.entries()) {
    holders.set(one, await person(`ONLY-${index}`, { [one]: true }));
  }
  // The operator's calls carry no company: the session is theirs alone.
  const joined = await joinedOperator({
    client: storage,
    app,
    time: { now: () => NOW },
  } as never);
  operator = as(app, joined.authId);
  operatorInCompany = as(company, joined.authId);
}, 30_000);

const refused = (status: number) => status === 401 || status === 403;

describe('Who may call each route, by the table of routes', () => {
  const routes = Object.entries(GUARDS);

  it('holds the table of 180 routes', () => {
    expect(routes).toHaveLength(180);
  });

  it('tells whoever is not signed in 401 on every route that is not open', async () => {
    for (const [name, rule] of routes) {
      const status = await unsigned.call(name);
      if (rule === 'open' || rule === 'company') expect(refused(status), name).toBe(false);
      else expect(status, name).toBe(401);
    }
  }, 30_000);

  it('lets the root past every route of the company and tells it 401 on the operator’s', async () => {
    for (const [name, rule] of routes) {
      // A route that asks for no one is called unsigned: a sign-out would end the session.
      if (rule === 'open' || rule === 'company') continue;
      const status = await root.call(name);
      if (rule === 'operator' || rule === 'link') expect(status, name).toBe(401);
      // The root names no person: the driver's own routes and the first setup are a person's alone.
      else if (
        [
          'POST /api/deliveries/:id/deliver',
          'POST /api/deliveries/:id/fail',
          'POST /api/deliveries/:id/seen',
          'POST /api/deliveries/:id/photo-address',
          'POST /api/deliveries/:id/photo-sent',
          'POST /api/first-setup',
          'POST /api/first-setup/quiet',
        ].includes(name)
      )
        expect(status, name).toBe(403);
      else expect(refused(status), name).toBe(false);
    }
  }, 30_000);

  it('tells a person with no right 403 on every route that asks one, and lets them past a route for any person', async () => {
    for (const [name, rule] of routes) {
      if (rule === 'open' || rule === 'company' || rule === 'operator') continue;
      const status = await noRight.call(name);
      if (rule === 'link') expect(status, name).toBe(401);
      else if (rule === 'person') expect(refused(status), name).toBe(false);
      else expect(status, name).toBe(403);
    }
  }, 30_000);

  it('lets a person with only the right a route asks past it, and tells one with only another right 403', async () => {
    for (const [name, rule] of routes) {
      const rights = rightsOf(rule);
      if (rights.length === 0) continue;
      for (const right of PERMISSIONS) {
        const status = await holders.get(right)!.call(name);
        if (rights.includes(right)) expect(refused(status), `${name} for ${right}`).toBe(false);
        else expect(status, `${name} for ${right}`).toBe(403);
      }
    }
  }, 30_000);

  it('tells a person who holds every right 403 on the routes of the root alone', async () => {
    for (const [name, rule] of routes) {
      if (rule !== 'root') continue;
      expect(await all.call(name), name).toBe(403);
    }
  }, 30_000);

  it('asks every right of a route that asks several: one of them alone, or none, is a 403', async () => {
    const several = routes.filter(([, rule]) => asksEvery(rule));
    expect(several).toHaveLength(2);
    for (const [name, rule] of several) {
      for (const right of PERMISSIONS) {
        expect(await holders.get(right)!.call(name), `${name} for ${right}`).toBe(403);
      }
      expect(refused(await both.call(name)), `${name} for ${JSON.stringify(rule)}`).toBe(false);
    }
  }, 30_000);

  it('opens the link’s one route to a customer’s link, and no other: a link is no one’s session', async () => {
    for (const [name, rule] of routes) {
      if (rule === 'open' || rule === 'company') continue;
      const status = await linked.call(name);
      if (rule === 'link') expect(status, name).toBe(200);
      else expect(status, name).toBe(401);
    }
  }, 30_000);

  it('tells a person, the root and an operator 401 on the link’s route', async () => {
    for (const caller of [unsigned, noRight, all, both, root, operatorInCompany]) {
      expect(await caller.call('GET /api/track')).toBe(401);
    }
  }, 30_000);

  it('lets a signed-in operator past the operator’s routes', async () => {
    for (const [name, rule] of routes) {
      if (rule !== 'operator') continue;
      expect(refused(await operator.call(name)), name).toBe(false);
    }
  }, 30_000);
});
