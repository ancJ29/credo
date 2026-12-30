import { type ActionId, can, type Customer, type PermissionId } from '@credo/shared';
import type { FastifyContextConfig, FastifyInstance, FastifyRequest, RouteOptions } from 'fastify';
import { declare, type Entry, personOf } from './audit';
import type { OperatorOn } from './calling/operator-sessions';
import { forbidden } from './errors';
import { refuseBehind } from './page-forms';
import { paramsOf, type SignedIn } from './routes/request';

/** Who may call a route, as the route's own line says it. */
export type Guard =
  | { kind: 'open'; why: string }
  | { kind: 'openInCompany'; why: string }
  | { kind: 'anyPerson'; why: string; renews?: (body: unknown) => boolean }
  | { kind: 'right'; rights: readonly [PermissionId, ...PermissionId[]] }
  | { kind: 'step'; rights: readonly [PermissionId, ...PermissionId[]]; sees: PermissionId }
  | { kind: 'rootOnly' }
  | { kind: 'operatorOnly' }
  | { kind: 'everyRight'; rights: readonly [PermissionId, ...PermissionId[]] }
  | { kind: 'customerLink'; why: string };

/** Anybody: the route reads no company and no session. `why` says what makes it safe. */
export const open = (why: string): Guard => ({ kind: 'open', why });
/** Anybody who names a company: the route is drawn or answered from it before anyone signs in. */
export const openInCompany = (why: string): Guard => ({ kind: 'openInCompany', why });
/** Whoever is signed in to the company, whatever they hold: the route's answer is the same for each.
 * `renews` reads the body, and the person is then asked after it (a body names whether the session
 * is made longer); and says whether it is. */
export const anyPerson = (
  why: string,
  options: { renews?: (body: unknown) => boolean } = {},
): Guard => ({
  kind: 'anyPerson',
  why,
  ...options,
});
/** Whoever holds one of these rights, and the root. */
export const right = (...rights: [PermissionId, ...PermissionId[]]): Guard => ({
  kind: 'right',
  rights,
});
/** Whoever holds every one of these rights, and the root. */
export const everyRight = (...rights: [PermissionId, ...PermissionId[]]): Guard => ({
  kind: 'everyRight',
  rights,
});
/** Whoever holds a customer's private link, in the handle header: no person, root or operator, and no other
 * route reads a link. `why` says what the route gives such a caller. */
export const customerLink = (why: string): Guard => ({ kind: 'customerLink', why });
/** A press that moves a record to a step, which a company's list may give to somebody else: whoever holds
 * the right, as `right` lets; else whoever holds `sees`, and only where the company has a list at all.
 * Who the step's list lets is asked once the body says which step (`mustPress`). */
export const step = (
  rights: PermissionId | readonly [PermissionId, ...PermissionId[]],
  sees: PermissionId,
): Guard => ({ kind: 'step', rights: typeof rights === 'string' ? [rights] : rights, sees });
/** The company's root alone. */
export const rootOnly: Guard = { kind: 'rootOnly' };
/** A signed-in operator. */
export const operatorOnly: Guard = { kind: 'operatorOnly' };

/** What a route says of the change it makes: the action its entry writes and what the entry is about
 * (`':id'` a part of the address, `'self'` the caller's own id, any other word the record's name,
 * none a create or an import), or why it writes none. Never both. */
export type Writes =
  | { audit: ActionId; target?: string; exempt?: never }
  | { exempt: string; audit?: never; target?: never };

declare module 'fastify' {
  interface FastifyContextConfig {
    /** Who may call the route: the app does not start while a route has none. */
    guard?: Guard;
    /** What the route's entry is about, read by the steps the guard gives the route. */
    target?: string;
  }
  interface FastifyRequest {
    /** Who is calling, once the route's guard has asked: read by `whoOf`. */
    who: SignedIn | null;
    /** The operator calling, read by `operatorOn`. */
    operator: OperatorOn | null;
    /** The customer whose link the call carries, read by `linkedOn`. */
    linked: Customer | null;
    /** The entry the guard declared for the route, read by `entryOf`. */
    entry: Entry | null;
  }
}

/** A route's options: its guard and what it writes, on its own line. Its return type is written out:
 * left to inference, Fastify's types refuse it. */
export function guarded(guard: Guard, writes?: Writes): { config: FastifyContextConfig } {
  return { config: { guard, ...writes } };
}

/** What the guard's steps need of the app. */
export type GuardDeps = {
  /** The company the call names, or the call goes no further. */
  resolveTenant: (request: FastifyRequest) => Promise<void>;
  /** The plain-call gate: throws the 406 where the back end refuses a plain call. */
  gate: (request: FastifyRequest) => void;
  /** The person the handle names, or a 401. */
  signedIn: (request: FastifyRequest, options?: { renew?: boolean }) => Promise<SignedIn>;
  /** The operator the handle names, or a 401. */
  operatorSignedIn: (request: FastifyRequest) => Promise<OperatorOn>;
  /** The customer whose link the handle is, or a 401. */
  linkedCustomer: (request: FastifyRequest) => Promise<Customer>;
  /** Whether the company has a list of who presses any step. */
  limitsSteps: (request: FastifyRequest) => Promise<boolean>;
};

/** One step of a route's own `onRequest` or `preHandler`: async always, since Fastify waits for a
 * hook that returns no promise to call back. */
type Step = (request: FastifyRequest) => Promise<void>;

/** A step that waits for nothing, as a promise, so that what it throws is a refusal Fastify reads. */
const sync =
  (run: (request: FastifyRequest) => void): Step =>
  (request) =>
    Promise.resolve().then(() => run(request));

const listOf = <T>(held: T | T[] | undefined): T[] =>
  held === undefined ? [] : ([held].flat() as T[]);

/** The part of the call an entry is about, as the line says it. */
function targetOf(target: string | undefined, request: FastifyRequest, who: SignedIn) {
  if (target === undefined) return undefined;
  if (target === 'self') return who.employeeId ?? undefined;
  if (target.startsWith(':')) return paramsOf(request)[target.slice(1)];
  return target;
}

/**
 * Gives every route the steps its guard says, before its body is read: the company, the plain-call
 * gate, the person or the operator, the entry of its change and the right. A route that names no
 * guard makes the registration throw, so the app does not start. Call it before any route.
 */
export function guardRoutes(app: FastifyInstance, deps: GuardDeps) {
  app.decorateRequest('who', null);
  app.decorateRequest('operator', null);
  app.decorateRequest('linked', null);
  app.decorateRequest('entry', null);

  app.addHook('onRoute', (route: RouteOptions) => {
    const config: FastifyContextConfig | undefined = route.config;
    if (!config?.guard) {
      throw new Error(`${[route.method].flat().join(', ')} ${route.url} names no guard`);
    }
    const { guard, audit, target } = config;
    const gate: Step = sync((request) => deps.gate(request));
    const company: Step[] = [deps.resolveTenant, gate];
    /** The person the handle names; `renew` says whether the session is made longer. */
    const asked =
      (renew: (request: FastifyRequest) => boolean): Step =>
      async (request) => {
        request.who = await deps.signedIn(request, { renew: renew(request) });
      };
    /** The entry of a change, declared before the right is asked: a refusal is entered as well. */
    const entered: Step[] = audit
      ? [
          sync((request) => {
            const who = whoOf(request);
            request.entry = declare(request, personOf(who), targetOf(target, request, who));
          }),
        ]
      : [];
    const must = (holds: (who: SignedIn) => boolean): Step =>
      sync((request) => {
        if (!holds(whoOf(request))) throw forbidden();
      });
    /** The page's forms against the back end's, once the person is known and may: the last step. */
    const current: Step[] = audit ? [sync((request) => refuseBehind(request, audit))] : [];
    let before: Step[] = [];
    let after: Step[] = [];
    switch (guard.kind) {
      case 'open':
        before = [gate];
        break;
      case 'openInCompany':
        before = company;
        break;
      case 'anyPerson': {
        const { renews } = guard;
        if (renews) {
          // The session is read after the body, which says whether it is made longer.
          before = company;
          after = [asked((request) => renews(request.body)), ...entered];
        } else before = [...company, asked(() => true), ...entered, ...current];
        break;
      }
      case 'right':
        before = [
          ...company,
          asked(() => true),
          ...entered,
          must((who) => guard.rights.some((one) => can(who, one))),
          ...current,
        ];
        break;
      case 'step': {
        const mayAsk: Step = async (request) => {
          const who = whoOf(request);
          if (guard.rights.some((one) => can(who, one))) return;
          // the lists are read only for who holds no right of the press
          if (can(who, guard.sees) && (await deps.limitsSteps(request))) return;
          throw forbidden();
        };
        before = [...company, asked(() => true), ...entered, mayAsk, ...current];
        break;
      }
      case 'everyRight':
        before = [
          ...company,
          asked(() => true),
          ...entered,
          must((who) => guard.rights.every((one) => can(who, one))),
          ...current,
        ];
        break;
      case 'customerLink':
        before = [
          ...company,
          async (request) => {
            request.linked = await deps.linkedCustomer(request);
          },
        ];
        break;
      case 'rootOnly':
        before = [...company, asked(() => true), ...entered, must((who) => who.root), ...current];
        break;
      case 'operatorOnly':
        before = [
          gate,
          async (request) => {
            request.operator = await deps.operatorSignedIn(request);
          },
        ];
        break;
    }
    route.onRequest = [...listOf(route.onRequest), ...before];
    if (after.length) route.preHandler = [...listOf(route.preHandler), ...after];
  });
}

/** Who is calling a route whose guard asks for a person: a plain fault where the guard gives none. */
export function whoOf(request: FastifyRequest): SignedIn {
  if (!request.who) throw new Error('this route’s guard names no person');
  return request.who;
}

/** The operator calling a route whose guard asks for one: a plain fault where it gives none. */
export function operatorOn(request: FastifyRequest): OperatorOn {
  if (!request.operator) throw new Error('this route’s guard names no operator');
  return request.operator;
}

/** The customer whose link a call carries: a plain fault where the route's guard asks for none. */
export function linkedOn(request: FastifyRequest): Customer {
  if (!request.linked) throw new Error('this route’s guard names no link');
  return request.linked;
}

/** The entry the guard declared for a company's change: a plain fault where it declared none. */
export function entryOf(request: FastifyRequest): Entry {
  if (!request.entry) throw new Error('this route’s guard declared no entry');
  return request.entry;
}
