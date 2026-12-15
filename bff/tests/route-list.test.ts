import type { CStorageClient } from '@credo/shared';
import type { RouteOptions } from 'fastify';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import type { Guard } from '../src/guard';
import { GUARDS, type Rule } from './guards';

const CHANGES = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** The rule of a route's guard, in the words of `GUARDS`. */
function ruleOf(guard: Guard): Rule {
  switch (guard.kind) {
    case 'open':
      return 'open';
    case 'openInCompany':
      return 'company';
    case 'anyPerson':
      return 'person';
    case 'rootOnly':
      return 'root';
    case 'operatorOnly':
      return 'operator';
    case 'right':
      return guard.rights.length === 1 ? guard.rights[0] : guard.rights;
  }
}

/** Every route Fastify registers, as it registers it: the app is built, never started. The HEAD
 * Fastify adds to each GET is the GET's own. */
function registered() {
  const routes: RouteOptions[] = [];
  buildApp({
    storage: {} as CStorageClient,
    now: () => 0,
    origin: 'http://localhost',
    serviceKey: 'k',
    logger: false,
    onRoute: (route) => routes.push(route),
  });
  return routes.flatMap((route) =>
    [route.method]
      .flat()
      .filter((method) => method !== 'HEAD')
      .map((method) => ({
        method,
        url: route.url,
        name: `${method} ${route.url}`,
        guard: route.config?.guard,
        audit: route.config?.audit,
        exempt: route.config?.exempt,
        target: route.config?.target,
      })),
  );
}

describe('The route list: every route names who may call it, and every route that changes data writes an entry or says why not', () => {
  const all = registered();
  const changing = all.filter((one) => CHANGES.has(one.method));

  it('holds every route the app registers, reads included, with the guard `GUARDS` says: a changed right is one line of a diff', () => {
    expect(all.map((one) => one.name).sort()).toEqual(Object.keys(GUARDS).sort());
    for (const one of all) {
      expect(one.guard, one.name).toBeDefined();
      expect(ruleOf(one.guard!), one.name).toEqual(GUARDS[one.name]);
    }
  });

  it('gives each reason of an open route, or of one that asks no right, words of its own, and each target of an entry a part of its address or a word', () => {
    for (const one of all) {
      const guard = one.guard!;
      if ('why' in guard) expect(guard.why.length, one.name).toBeGreaterThan(15);
      if (one.target?.startsWith(':')) expect(one.url, one.name).toContain(one.target);
    }
  });

  it('makes the registration throw for a route that names no guard, naming its method and address, so the app does not start', () => {
    const app = buildApp({
      storage: {} as CStorageClient,
      now: () => 0,
      origin: 'http://localhost',
      serviceKey: 'k',
      logger: false,
    });

    expect(() => app.put('/api/x', () => ({ ok: true }))).toThrow('PUT /api/x names no guard');
  });

  it('lists the routes, and each one declares an entry or names its exemption, never both', () => {
    expect(changing.length).toBeGreaterThan(0);
    const neither = changing.filter((one) => !one.audit && !one.exempt).map((one) => one.name);
    expect(
      neither,
      'a route that changes data declares config.audit or names config.exempt',
    ).toEqual([]);
    const both = changing.filter((one) => one.audit && one.exempt).map((one) => one.name);
    expect(both).toEqual([]);
  });

  it('counts the routes as declared plus exempt', () => {
    const declared = changing.filter((one) => one.audit);
    const exempt = changing.filter((one) => one.exempt);
    expect(declared.length + exempt.length).toBe(changing.length);
    expect({ declared: declared.length, exempt: exempt.length, total: changing.length }).toEqual({
      declared: 54,
      exempt: 25,
      total: 79,
    });
  });

  it('names every exemption with a reason of its own words, and every action in the shared list', async () => {
    const { ACTIONS } = await import('@credo/shared');
    for (const one of changing) {
      if (one.exempt) expect(one.exempt.length, one.name).toBeGreaterThan(15);
      if (one.audit) expect(Object.keys(ACTIONS), one.name).toContain(one.audit);
    }
  });

  it('exempts only the routes that change no client’s data: sign-in, sign-out, the operator’s own account, the read of a device’s copies and the tunnel, whose inner call declares its own entry', () => {
    expect(
      changing
        .filter((one) => one.exempt)
        .map((one) => one.name)
        .sort(),
    ).toEqual([
      'DELETE /api/operator/operators/:id',
      'DELETE /api/operator/passkeys/:id',
      'DELETE /api/operator/sign-ups/:code',
      'POST /api/auth/passkey/add-options',
      'POST /api/auth/passkey/options',
      'POST /api/auth/passkey/sign-in',
      'POST /api/auth/sign-in',
      'POST /api/auth/sign-in-qr',
      'POST /api/auth/sign-out',
      'POST /api/auth/sign-up-key',
      'POST /api/copies',
      'POST /api/first-setup/quiet',
      'POST /api/operator/join',
      'POST /api/operator/join/options',
      'POST /api/operator/operators',
      'POST /api/operator/operators/:id/link',
      'POST /api/operator/passkey/options',
      'POST /api/operator/passkey/sign-in',
      'POST /api/operator/passkeys',
      'POST /api/operator/passkeys/confirm-options',
      'POST /api/operator/passkeys/options',
      'POST /api/operator/sign-out',
      'POST /api/request',
      'POST /api/sign-up',
      'PUT /api/operator/passkeys/:id',
    ]);
  });
});
