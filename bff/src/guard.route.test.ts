import type { Declared } from './audit';
import Fastify, { type FastifyRequest } from 'fastify';
import { describe, expect, it } from 'vitest';
import type { OperatorOn } from './calling/operator-sessions';
import { HttpError, replyFor, unauthorized } from './errors';
import {
  anyPerson,
  entryOf,
  linkedOn,
  guarded,
  guardRoutes,
  open,
  openInCompany,
  operatorOn,
  operatorOnly,
  right,
  rootOnly,
  step,
  whoOf,
} from './guard';
import type { SignedIn } from './routes/request';

/** The people a call can name, by its `x-who` header: the root, a person who holds nothing, a person
 * who holds the right to view staff, and one who holds no person's id (a bare root). */
const PEOPLE: Record<string, object> = {
  root: { name: 'root', root: true, permissions: {}, employeeId: 'root-id' },
  none: { name: 'None', root: false, permissions: {}, employeeId: 'none-id' },
  staff: {
    name: 'Staff',
    root: false,
    permissions: { 'staff.canView': true },
    employeeId: 'staff-id',
  },
  deliver: {
    name: 'Driver',
    root: false,
    permissions: { 'deliveries.canDeliver': true },
    employeeId: 'driver-id',
  },
  bare: { name: 'root', root: true, permissions: {}, employeeId: null },
};

/** Small apps over stand-ins for the app's own steps, each noting when it ran. */
function appWith() {
  const order: string[] = [];
  const audit: { seen: Declared[] | null } = { seen: null };
  const app = Fastify({ logger: false });
  app.setErrorHandler((error, _request, reply) => {
    const { status, body } = replyFor(error);
    return reply.status(status).send(body);
  });
  app.decorateRequest('audit', null);
  app.addHook('onSend', async (request, _reply, payload) => {
    audit.seen = request.audit;
    return payload;
  });
  const asked = (request: FastifyRequest) => String(request.headers['x-who'] ?? '');
  guardRoutes(app, {
    resolveTenant: (request) => {
      order.push('company');
      if (request.headers['x-company'] === 'none') {
        return Promise.reject(new HttpError(404, 'Unknown client'));
      }
      return Promise.resolve();
    },
    gate: (request) => {
      order.push('gate');
      if (request.headers['x-plain']) throw new HttpError(406, 'Not acceptable');
    },
    signedIn: (request, options) => {
      order.push(`person renew=${String(options?.renew)}`);
      const who = PEOPLE[asked(request)];
      return who ? Promise.resolve(who as unknown as SignedIn) : Promise.reject(unauthorized());
    },
    linkedCustomer: () => Promise.reject(unauthorized()),
    limitsSteps: (request) => {
      order.push('lists');
      return Promise.resolve(Boolean(request.headers['x-lists']));
    },
    operatorSignedIn: (request) => {
      order.push('operator');
      return asked(request) === 'operator'
        ? Promise.resolve({ id: 'op-id', name: 'Operator' } as OperatorOn)
        : Promise.reject(unauthorized());
    },
  });
  const handler = (name: string) => () => {
    order.push(name);
    return { ok: true };
  };
  return { app, order, audit, handler };
}

const as = (who: string, extra: Record<string, string> = {}) => ({ 'x-who': who, ...extra });

describe('The steps a route’s guard gives it', () => {
  it('asks the company, the plain-call gate, the person and the right, in that order, before the handler', async () => {
    const { app, order, handler } = appWith();
    app.get('/staff', guarded(right('staff.canView')), handler('handler'));

    const reply = await app.inject({ method: 'GET', url: '/staff', headers: as('staff') });

    expect(reply.statusCode).toBe(200);
    expect(order).toEqual(['company', 'gate', 'person renew=true', 'handler']);
  });

  it('lets a step’s route to whoever holds its right, and to whoever sees only where the company has a list', async () => {
    const { app, order, handler } = appWith();
    app.get('/step', guarded(step('staff.canView', 'deliveries.canDeliver')), handler('handler'));
    const call = (who: string, lists: Record<string, string> = {}) =>
      app.inject({ method: 'GET', url: '/step', headers: as(who, lists) });

    expect((await call('staff')).statusCode).toBe(200);
    expect(order).not.toContain('lists');
    expect((await call('deliver')).statusCode).toBe(403);
    expect((await call('deliver', { 'x-lists': 'yes' })).statusCode).toBe(200);
    order.length = 0;
    expect((await call('none', { 'x-lists': 'yes' })).statusCode).toBe(403);
    // who may not see is refused before the lists are read
    expect(order).not.toContain('lists');
  });

  it('tells a call that names no company what the company step says, before the gate or the person', async () => {
    const { app, order, handler } = appWith();
    app.get('/staff', guarded(right('staff.canView')), handler('handler'));

    const reply = await app.inject({
      method: 'GET',
      url: '/staff',
      headers: as('staff', { 'x-company': 'none' }),
    });

    expect(reply.statusCode).toBe(404);
    expect(order).toEqual(['company']);
  });

  it('tells a plain call to a back end that refuses it 406 before any session is read or any entry made', async () => {
    const { app, order, audit, handler } = appWith();
    app.put(
      '/staff/:id',
      guarded(right('staff.canView'), { audit: 'employee.save', target: ':id' }),
      handler('handler'),
    );

    const reply = await app.inject({
      method: 'PUT',
      url: '/staff/7',
      headers: as('staff', { 'x-plain': '1' }),
      payload: {},
    });

    expect(reply.statusCode).toBe(406);
    expect(order).toEqual(['company', 'gate']);
    expect(audit.seen).toBeNull();
  });

  it('reads nothing of the body before a 401 or a 403: a body that is no JSON is told as no session or no right is', async () => {
    const { app, handler } = appWith();
    app.put('/staff/:id', guarded(right('staff.canView')), handler('handler'));
    const send = (who: string) =>
      app.inject({
        method: 'PUT',
        url: '/staff/7',
        headers: { ...as(who), 'content-type': 'application/json' },
        payload: '{not json',
      });

    expect((await send('nobody')).statusCode).toBe(401);
    expect((await send('none')).statusCode).toBe(403);
    expect((await send('staff')).statusCode).toBe(400);
  });

  it('lets one of several rights pass, and the root whatever it holds, and refuses the rest', async () => {
    const { app, handler } = appWith();
    app.get(
      '/photo',
      guarded(right('deliveries.canView', 'deliveries.canDeliver')),
      handler('handler'),
    );
    const call = async (who: string) =>
      (await app.inject({ method: 'GET', url: '/photo', headers: as(who) })).statusCode;

    expect(await call('deliver')).toBe(200);
    expect(await call('root')).toBe(200);
    expect(await call('staff')).toBe(403);
    expect(await call('none')).toBe(403);
  });

  it('lets the root alone through a route of the root’s', async () => {
    const { app, handler } = appWith();
    app.post(
      '/import',
      guarded(rootOnly, { exempt: 'it changes nothing of a company’s' }),
      handler('h'),
    );
    const call = async (who: string) =>
      (await app.inject({ method: 'POST', url: '/import', headers: as(who), payload: {} }))
        .statusCode;

    expect(await call('root')).toBe(200);
    expect(await call('staff')).toBe(403);
    expect(await call('nobody')).toBe(401);
  });

  it('gives any person the route that asks no right, and no one else', async () => {
    const { app, order, handler } = appWith();
    app.get('/me', guarded(anyPerson('each person is told who they are')), handler('handler'));

    const none = await app.inject({ method: 'GET', url: '/me', headers: as('none') });
    const nobody = await app.inject({ method: 'GET', url: '/me', headers: as('nobody') });

    expect(none.statusCode).toBe(200);
    expect(nobody.statusCode).toBe(401);
    expect(order.slice(0, 4)).toEqual(['company', 'gate', 'person renew=true', 'handler']);
  });

  it('gives a company’s open route the company and the gate alone, and an open route the gate alone', async () => {
    const { app, order, handler } = appWith();
    app.get('/config', guarded(openInCompany('the sign-in page is drawn from it')), handler('a'));
    app.get('/manifest', guarded(open('the browser fetches it with no header')), handler('b'));

    await app.inject({ method: 'GET', url: '/config' });
    await app.inject({ method: 'GET', url: '/manifest' });

    expect(order).toEqual(['company', 'gate', 'a', 'gate', 'b']);
  });

  it('guards the HEAD route Fastify adds to a GET as the GET, and once', async () => {
    const { app, order, handler } = appWith();
    app.get('/staff', guarded(right('staff.canView')), handler('handler'));

    const refused = await app.inject({ method: 'HEAD', url: '/staff', headers: as('none') });
    const let_ = await app.inject({ method: 'HEAD', url: '/staff', headers: as('staff') });

    expect(refused.statusCode).toBe(403);
    expect(let_.statusCode).toBe(200);
    expect(order.filter((one) => one === 'gate')).toHaveLength(2);
  });

  it('keeps the steps a route has of its own, before its guard’s', async () => {
    const { app, order, handler } = appWith();
    app.get(
      '/staff',
      {
        ...guarded(right('staff.canView')),
        onRequest: (_request: unknown, _reply: unknown, done: () => void) => {
          order.push('own onRequest');
          done();
        },
        preHandler: (_request: unknown, _reply: unknown, done: () => void) => {
          order.push('own preHandler');
          done();
        },
      },
      handler('handler'),
    );

    await app.inject({ method: 'GET', url: '/staff', headers: as('staff') });

    expect(order).toEqual([
      'own onRequest',
      'company',
      'gate',
      'person renew=true',
      'own preHandler',
      'handler',
    ]);
  });
});

describe('The entry a route’s guard declares', () => {
  const entries = async (
    target: string | undefined,
    who: string,
    url = '/staff/7',
  ): Promise<Declared[] | null> => {
    const { app, audit, handler } = appWith();
    app.put(
      '/staff/:id',
      guarded(right('staff.canView'), {
        audit: 'employee.save',
        ...(target === undefined ? {} : { target }),
      }),
      handler('handler'),
    );
    await app.inject({ method: 'PUT', url, headers: as(who), payload: {} });
    return audit.seen;
  };

  it('is declared for the one who is refused, naming the part of the address it is about', async () => {
    expect(await entries(':id', 'none')).toEqual([
      {
        actorId: 'employee.none-id',
        action: 'employee.save',
        targetId: '7',
        memo: { by: 'None', before: null, outcome: 'refused' },
      },
    ]);
  });

  it('names the caller’s own id for `self`, none for a bare root, the record’s name for a word and nothing for none', async () => {
    expect((await entries('self', 'none'))?.[0]?.targetId).toBe('none-id');
    expect((await entries('self', 'bare'))?.[0]?.targetId).toBeUndefined();
    expect((await entries('config', 'none'))?.[0]?.targetId).toBe('config');
    expect((await entries(undefined, 'none'))?.[0]?.targetId).toBeUndefined();
  });

  it('is declared by the one who holds the right too, and for none who is not signed in', async () => {
    expect((await entries(':id', 'staff'))?.[0]?.memo.outcome).toBe('refused');
    expect(await entries(':id', 'nobody')).toBeNull();
  });

  it('is found in the handler by `entryOf`', async () => {
    const { app } = appWith();
    app.put(
      '/staff/:id',
      guarded(right('staff.canView'), { audit: 'employee.save' }),
      (request) => {
        entryOf(request).saved(null, { name: 'x' });
        return { ok: true };
      },
    );

    const reply = await app.inject({
      method: 'PUT',
      url: '/staff/7',
      headers: as('staff'),
      payload: {},
    });

    expect(reply.statusCode).toBe(200);
  });
});

describe('A person asked after the body is read', () => {
  it('is asked once the body is read, and renewed as the body says', async () => {
    const { app, order, handler } = appWith();
    app.post(
      '/copies',
      guarded(
        anyPerson('a device reads its copies', {
          renews: (body) => ((body ?? {}) as { renew?: unknown }).renew === undefined,
        }),
        { exempt: 'a read of the copies changes no company’s data' },
      ),
      handler('handler'),
    );
    const send = (payload: object) =>
      app.inject({ method: 'POST', url: '/copies', headers: as('none'), payload });

    await send({});
    await send({ renew: false });
    const none = await app.inject({ method: 'POST', url: '/copies', headers: as('none') });

    expect(none.statusCode).toBe(200);
    expect(order).toEqual([
      'company',
      'gate',
      'person renew=true',
      'handler',
      'company',
      'gate',
      'person renew=false',
      'handler',
      'company',
      'gate',
      'person renew=true',
      'handler',
    ]);
  });

  it('is not asked at all of a body that is no JSON, which is a 400, and a 401 where none is signed in', async () => {
    const { app, order, handler } = appWith();
    app.post(
      '/copies',
      guarded(anyPerson('a device reads its copies', { renews: () => true }), {
        exempt: 'a read of the copies changes no company’s data',
      }),
      handler('handler'),
    );
    const send = (who: string, payload: string) =>
      app.inject({
        method: 'POST',
        url: '/copies',
        headers: { ...as(who), 'content-type': 'application/json' },
        payload,
      });

    expect((await send('none', '{bad')).statusCode).toBe(400);
    expect(order).toEqual(['company', 'gate']);
    expect((await send('nobody', '{}')).statusCode).toBe(401);
  });

  it('declares its entry once the person is known, and refuses by the right at once', async () => {
    const { app, audit, handler } = appWith();
    app.post(
      '/copies',
      guarded(anyPerson('a device reads its copies', { renews: () => true }), {
        audit: 'employee.save',
        target: 'self',
      }),
      handler('handler'),
    );

    await app.inject({ method: 'POST', url: '/copies', headers: as('none'), payload: {} });

    expect(audit.seen?.[0]?.targetId).toBe('none-id');
  });
});

describe('The operator’s guard', () => {
  it('asks the gate and the operator alone, and hands the handler who it is', async () => {
    const { app, order } = appWith();
    app.get('/operator/me', guarded(operatorOnly), (request) => {
      order.push('handler');
      return { id: operatorOn(request).id };
    });

    const reply = await app.inject({ method: 'GET', url: '/operator/me', headers: as('operator') });
    const refused = await app.inject({ method: 'GET', url: '/operator/me', headers: as('none') });

    expect(reply.json()).toEqual({ id: 'op-id' });
    expect(refused.statusCode).toBe(401);
    expect(order).toEqual(['gate', 'operator', 'handler', 'gate', 'operator']);
  });
});

describe('What a handler is handed where its guard gives none', () => {
  it('throws a plain fault, a 500, from whoOf, operatorOn, linkedOn and entryOf', async () => {
    const { app } = appWith();
    app.get('/who', guarded(open('a route that asks no one at all')), (request) => whoOf(request));
    app.get('/operator', guarded(open('a route that asks no one at all')), (request) =>
      operatorOn(request),
    );
    app.get('/entry', guarded(open('a route that asks no one at all')), (request) =>
      entryOf(request),
    );
    app.get('/linked', guarded(open('a route that asks no one at all')), (request) =>
      linkedOn(request),
    );

    for (const url of ['/who', '/operator', '/entry', '/linked']) {
      expect((await app.inject({ method: 'GET', url })).statusCode, url).toBe(500);
    }
  });

  it('is handed the person by whoOf where the guard asks one', async () => {
    const { app } = appWith();
    app.get('/me', guarded(anyPerson('each person is told who they are')), (request) => ({
      name: whoOf(request).name,
    }));

    const reply = await app.inject({ method: 'GET', url: '/me', headers: as('none') });

    expect(reply.json()).toEqual({ name: 'None' });
  });
});

describe('A route that names no guard', () => {
  it('makes the registration throw, naming its method and address, so the app does not start', () => {
    const { app, handler } = appWith();

    expect(() => app.put('/api/x', handler('h'))).toThrow('PUT /api/x names no guard');
    expect(() => app.put('/api/y', { config: {} }, handler('h'))).toThrow(
      'PUT /api/y names no guard',
    );
  });
});
