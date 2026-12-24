import { describe, expect, it } from 'vitest';
import { GUARDS } from '../../bff/tests/guards';
import { CALL_RIGHTS } from '../../ui/src/fakeRights';

/** The routes that ask a right: not those open to anybody, to a company, or to whoever is signed in. */
const byRight = Object.entries(GUARDS).filter(
  ([, rule]) => !['open', 'company', 'person', 'operator'].includes(rule as string),
);
/** The record's lines with their routes as the server writes them. */
const lines = Object.entries(CALL_RIGHTS).map(
  ([call, { routes, right, sees }]) =>
    [call, { routes: routes.map((route) => route.replace(' /', ' /api/')), right, sees }] as const,
);

describe('the fake’s record of who may make each call', () => {
  it('names every route of the server that asks a right, once', () => {
    const named = lines.flatMap(([, { routes }]) => routes);

    expect([...named].sort()).toEqual(byRight.map(([route]) => route).sort());
  });

  it('asks of each call what the server asks of its routes', () => {
    for (const [call, { routes, right, sees }] of lines) {
      for (const route of routes) {
        const asked = sees === undefined ? right : { step: right, sees };
        expect(asked, `${call}: ${route}`).toEqual(GUARDS[route]);
      }
    }
  });
});
