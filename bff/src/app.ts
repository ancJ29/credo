import {
  type ActivityClient,
  AUTH_HEADER,
  type BodyEncoding,
  CLIENT_HEADER,
  clientCodeSchema,
  type CStorageClient,
  DEVICE_HEADER,
  HOME_BOX,
  layersOf,
  limitsPresses,
  recordKeys,
  resolvePermissions,
  type SessionReplyBody,
  SIGN_UP_WAITING,
  storedClientSchema,
  type StoredUser,
  withheldFrom,
  withoutMemos,
  withoutOrderFields,
  withoutPersonal,
} from '@credo/shared';
import Fastify, { type FastifyRequest, type RouteOptions } from 'fastify';
import { type Declared, type Entry, LOST_ENTRY_MESSAGES } from './audit';
import { createOperatorSessions } from './calling/operator-sessions';
import { createSessions } from './calling/sessions';
import type { Deadline } from './deadline';
import { guardRoutes } from './guard';
import { HttpError, replyFor, unauthorized } from './errors';
import type { PhotoStore } from './photo-store';
import { readConfig } from './records/config';
import { sentTo } from './records/copies';
import { customerOfLink, linkKeyFrom } from './records/customer-link';
import { firstSetupTold } from './records/first-setup';
import { readPresses } from './records/presses';
import { readOwnerPerson } from './records/owner';
import { type StoreOfLine, type TenantStorage, tenantStorage } from './records/records';
import { readEmployee, STAFF_LIST } from './records/staff-list';
import { change } from './records/whole';
import { readSetup, readSignIn } from './records/staff-records';
import { registerMoveClientRoutes } from './routes/client-move';
import { registerClientSettingsRoutes } from './routes/client-settings';
import { registerClientStaffSetupRoutes } from './routes/client-staff-setup';
import {
  registerClientDocumentSetupRoutes,
  registerDocumentSetupRoutes,
} from './routes/document-setup';
import { registerClientListSetupRoutes, registerListSetupRoutes } from './routes/list-setup';
import { registerClientRoutes } from './routes/clients';
import { registerOwnerPhoneRoutes } from './routes/owner-phone';
import { registerDeleteClientRoutes } from './routes/clients-delete';
import { registerConfigRoutes } from './routes/config';
import { registerCopies } from './routes/copies';
import { registerDeliveryRoutes } from './routes/deliveries';
import { registerFirstSetupRoutes } from './routes/first-setup';
import { registerDeliveryPhotoRoutes } from './routes/delivery-photo';
import { registerOrderPhotoRoutes } from './routes/order-photo';
import { registerListRoutes } from './routes/lists';
import { registerManifestRoute } from './routes/manifest';
import { registerOperatorAuth } from './routes/operator-auth';
import { registerOperatorTeamRoutes } from './routes/operator-team';
import { registerOrderHistory } from './routes/order-history';
import { registerOrderMemoRoutes } from './routes/order-memos';
import { registerRecordFieldRoutes } from './routes/record-fields';
import { registerOrderOutsideRoutes } from './routes/order-outside';
import { registerOrderRoutes } from './routes/orders';
import { registerOrderPaymentRoutes } from './routes/order-payments';
import { registerOrderReturnRoutes } from './routes/order-return';
import { registerOrderCountRoutes } from './routes/order-count';
import { registerOrderStatusRoutes } from './routes/order-status';
import { registerOwnPasskeyRoutes } from './routes/own-passkeys';
import { registerPersonHistory } from './routes/person-history';
import { registerPictureRoutes } from './routes/pictures';
import { registerReconciliationRoutes } from './routes/reconciliations';
import { registerRoundRoutes } from './routes/rounds';
import { registerStockRoutes } from './routes/stock';
import { type Handed, type SignedIn, userViewOf, type Who } from './routes/request';
import { registerRootPasswordRoutes } from './routes/root-password';
import {
  registerClientPressesRoutes,
  registerFlowRoutes,
  registerFlowSetupRoutes,
  registerPressesRoutes,
} from './routes/flow';
import { registerSettingsShownRoutes } from './routes/settings-shown';
import { registerSignInRoutes } from './routes/sign-in';
import { registerSignInMethodsRoutes } from './routes/sign-in-methods';
import { registerSignUpRoutes } from './routes/sign-up';
import { registerStaffRoutes } from './routes/staff';
import { registerStaffDelete } from './routes/staff-delete';
import { registerStaffNames } from './routes/staff-names';
import { registerStaffCopy } from './routes/staff-copy';
import { registerStaffSignIns } from './routes/staff-sign-ins';
import { registerStaffSwitchesRoutes } from './routes/staff-switches';
import { makeTunnel, registerTunnelRoutes } from './routes/tunnel';
import { registerTrackingRoutes } from './routes/tracking';

declare module 'fastify' {
  interface FastifyRequest {
    /** The minted id of the tenant a client's call names, set before the route runs. */
    tenantId: string;
    /** The storage client of that tenant alone, set beside `tenantId`: it refuses any key that is
     * not the tenant's own. */
    storage: TenantStorage;
    /** The entries the route declares for its change; the hook sends them before the reply. */
    audit: Declared[] | null;
  }
}

export type AppDeps = {
  /** The one c-storage service this BFF is. Every tenant's records sit in it under its id. */
  storage: CStorageClient;
  /** The other boxes, each by name: a company whose line names one has its records there, and
   * only its line on `storage`. None, there is the home box alone. */
  boxes?: Record<string, CStorageClient>;
  /** The audit service, or none where it is not configured: the change is saved and the lost entry
   * logged, never refused. */
  activity?: ActivityClient | null;
  /** Where delivery photos are kept, or none where it is not configured: asking a photo address is
   * then a 503 and every other route runs. */
  photoStore?: PhotoStore | null;
  /** The environment's name (`ENV_NAME`), the first part of every photo's key; `local` where none. */
  envName?: string;
  now: () => number;
  /** The clock of the sign-up route alone, where a local stack holds the day (`SIGN_UP_FIXED_TIME`); `now` where none. Read by no other route: they read `today`. */
  signUpNow?: () => number;
  /** The clock the orders, deliveries, closes and stock read the day from, where a local stack holds it
   * (`TODAY_FIXED_TIME`); `now` where none. */
  today?: () => number;
  /** The address the operator opens (`APP_ORIGIN`): passkeys are checked against it, never the
   * request's host. */
  origin: string;
  /** The BFF's own service key, which the operator's challenges are signed under. */
  serviceKey: string;
  /** On or off, or on into a stream a test reads. */
  logger: boolean | { level?: string; stream: { write: (line: string) => void } };
  /** The commit this BFF was built from, `dev` unstamped. */
  build?: string;
  /** `on`: a plain call is refused with a 406 and the page calls through the tunnel. `off` (the
   * default): every call names its own path. The tunnel answers either way. */
  bodyEncoding?: BodyEncoding;
  /** The environment's plain key (`plainKeyFrom`): a call that carries it passes the 406 gate. None, no call does. */
  plainKey?: string | undefined;
  /** The budget of each call: where it is handed, a call's waits on the store and the log's reads
   * end at its budget. None, a call has none (a test's app on a bare client). */
  deadline?: Deadline;
  /** Told of every route as Fastify registers it: the route-list test reads the list from here. */
  onRoute?: (route: RouteOptions) => void;
};

/** The root's view: always one, so a caller that holds her record has no refusal to meet. A root whose
 * record links her person is drawn, named and entered as her; one whose link is none, or whose person is
 * gone or deleted, is today's root, in every byte of its answer. */
async function rootViewOf(
  storage: TenantStorage,
  name: string,
  user: StoredUser,
  handed: Handed = {},
): Promise<Who & { employeeId: string | null }> {
  const owner =
    handed.person && handed.person.id === user.employeeId
      ? handed.person
      : await readOwnerPerson(storage, user.employeeId);
  return owner
    ? {
        name: owner.name,
        root: true,
        permissions: resolvePermissions([], true),
        employeeId: owner.id,
        code: owner.code,
      }
    : {
        name,
        root: true,
        permissions: resolvePermissions([], true),
        employeeId: null,
        code: null,
      };
}

/** Who a sign-in record names, as the app shows and checks them: the root, or a person who is
 * there and not archived (locked or deleted), with what their layers allow. Anything less
 * is no one. The layers are read here, at every call, so the root's change holds at the person's
 * next step; one that cannot be read throws and answers 503, never a partial set. The setup read
 * for them is handed on, so a route does not read it again. */
async function viewOf(
  storage: TenantStorage,
  name: string,
  user: StoredUser,
  handed: Handed = {},
): Promise<(Who & { employeeId: string | null }) | null> {
  if (user.root) return await rootViewOf(storage, name, user, handed);
  // A person's record is kept under their id, which is the name: a person already read is used only
  // if it is theirs; any other is read.
  const person =
    handed.person && handed.person.id === name ? handed.person : await readEmployee(storage, name);
  if (!person || person.archived) return null;
  const read = handed.setup ?? (await readSetup(storage));
  return {
    name: person.name,
    root: false,
    permissions: resolvePermissions(
      layersOf(read.setup, {
        departmentId: person.department?.id,
        positionId: person.position?.id,
        own: person.permissions,
      }),
    ),
    employeeId: person.id,
    department: person.department?.id ?? null,
    code: person.code,
    ...(person.signedIn === false ? { neverSignedIn: true as const } : {}),
    setup: read,
  };
}

export function buildApp({
  storage,
  boxes = {},
  activity = null,
  photoStore = null,
  envName = 'local',
  now,
  signUpNow = now,
  today = now,
  origin,
  serviceKey,
  logger,
  build = 'dev',
  bodyEncoding = 'off',
  plainKey,
  deadline,
  onRoute,
}: AppDeps) {
  const app = Fastify({ logger });
  const tunnel = makeTunnel({ bodyEncoding, plainKey });
  // First of all: the rest of the call, the hooks after this one included, runs inside its budget.
  if (deadline) app.addHook('onRequest', deadline.hook);
  if (onRoute) app.addHook('onRoute', onRoute);
  /** A tenant's sessions: its own records, so a handle minted under another id names none. */
  const sessionsOf = (storage: TenantStorage) =>
    createSessions({ storage, now, keyOf: recordKeys.tenant(storage.tenantId).session });
  app.decorateRequest('tenantId', '');
  // Null until `resolveTenant` sets it; every route that reads it runs after that hook.
  app.decorateRequest('storage', null as unknown as TenantStorage);
  app.decorateRequest('audit', null);

  /** Sends the entry a route declared, before the reply and under the client's own bound. Whatever
   * goes wrong, the change stands: the entry is logged as lost, naming what it was and never a key. */
  app.addHook('onSend', async (request, reply, payload) => {
    const declared = request.audit;
    if (!declared?.length) {
      // A route that carries an action and answers well without declaring its entry has forgotten
      // `declare()`: the change stands, and the miss is logged where a test can fail on it. A route
      // that has nothing to name on purpose declares an empty list.
      if (!declared && request.routeOptions.config.audit && reply.statusCode < 400) {
        request.log.error(
          { action: request.routeOptions.config.audit, url: request.routeOptions.url },
          'audit route answered with no entry declared',
        );
      }
      return payload;
    }
    const lost = {
      action: declared[0]?.action,
      targetId: declared[0]?.targetId,
      entries: declared.length,
    };
    if (!activity) {
      request.log.warn(lost, LOST_ENTRY_MESSAGES.notConfigured);
      return payload;
    }
    const timestamp = new Date(now()).toISOString();
    const entries = declared.map(({ clientId = request.tenantId, ...entry }) => ({
      ...entry,
      clientId,
      timestamp,
    }));
    try {
      // Outside the call's budget: the write keeps its own bound, and an entry of a change saved is
      // sent even when the budget ran out in the change's last wait.
      await (deadline ? deadline.apart(() => activity.log(entries)) : activity.log(entries));
    } catch (error) {
      request.log.warn({ ...lost, err: error }, LOST_ENTRY_MESSAGES.failed);
    }
    return payload;
  });

  app.setErrorHandler((error, request, reply) => {
    const { status, body } = replyFor(error);
    if (status >= 500) request.log.error({ err: error }, 'request failed');
    return reply.status(status).send(body);
  });

  /** The client over a box the back end holds, or none. */
  const boxStorage = (box: string) =>
    box === HOME_BOX ? storage : new Map(Object.entries(boxes)).get(box);

  /**
   * The one answer to "which store does this line's company stand on": the box the line names, by
   * the move it carries. A company's own calls get 503 (try again) from the mark to the switch and
   * from the switch until `sweepAt`; the operator's acts and the terminal's get 409, whatever the
   * state, while a move is on the line. A box not held is the logged 503, as it always was. Only
   * the move's route reads past a mark.
   */
  const storeOfLine: StoreOfLine = (line, caller, log) => {
    const { box = HOME_BOX, move } = line;
    if (move && caller === 'act') throw new HttpError(409, 'The client is moving');
    if (
      move?.form === 'copying' ||
      (move?.form === 'sweeping' && move.closed && now() < move.sweepAt)
    ) {
      throw new HttpError(503, 'Service unavailable');
    }
    const held = boxStorage(box);
    if (!held) {
      // The line names a box this back end was not handed: a fault of the setting, like a store
      // that does not answer, so the screens offer a retry. The log names the box, never a key.
      log.error({ box }, 'a company names a box this back end does not hold');
      throw new HttpError(503, 'Service unavailable');
    }
    return held;
  };

  /** Runs first on every client route, before the body is read and before any session: the code
   * names the tenant or the call goes no further. It scopes and never authenticates. */
  async function resolveTenant(request: FastifyRequest) {
    const code = clientCodeSchema.safeParse(request.headers[CLIENT_HEADER]);
    if (!code.success) throw new HttpError(400, 'Bad request', { details: CLIENT_HEADER });
    const found = await tenantOfCode(code.data, request);
    request.tenantId = found.tenantId;
    request.storage = found.storage;
    // From here every line of the call, "request completed" included (the reply holds this same
    // logger), names its company by the minted id: never the code, the name or a person. A logger
    // that cannot bind (the silent one) has nothing to name it in.
    (request.log as { setBindings?: (bindings: object) => void }).setBindings?.({
      company: found.tenantId,
    });
  }

  /** A company by its code: unknown is a 404, a box not held a 503. The public picture route reads
   * its company this way, from the address and no header. */
  async function tenantOfCode(code: string, request: FastifyRequest) {
    const found = await storage.getRecord(recordKeys.client(code));
    if (!found) {
      // An address a company signed up for and waits on says so, in the 404's detail, and no more.
      const waiting = await storage.getRecord(recordKeys.signUp(code));
      throw new HttpError(404, 'Unknown client', waiting ? { details: SIGN_UP_WAITING } : {});
    }
    const line = storedClientSchema.parse(found.data);
    return {
      tenantId: line.id,
      storage: tenantStorage(storeOfLine(line, 'company', request.log), line.id),
    };
  }

  /** Who the handle names in this tenant. A handle that names no live session, one used from a device other
   * than the one it was issued to or from none (its session is ended), a sign-in record no longer there or
   * given a password since the session was issued (its generation no longer equal to the record's), or a
   * person who left, is a 401; a store that cannot answer throws, and answers 503. `renew: false` leaves
   * the session's end where it is. */
  async function signedIn(
    request: FastifyRequest,
    { renew = true }: { renew?: boolean } = {},
  ): Promise<SignedIn> {
    const handle = request.headers[AUTH_HEADER];
    const session =
      typeof handle === 'string'
        ? await sessionsOf(request.storage).resolve(handle, request.headers[DEVICE_HEADER], {
            renew,
          })
        : null;
    const found = session ? await readSignIn(request.storage, session.user) : null;
    if (!session || !found || session.generation !== found.user.generation) throw unauthorized();
    const view = await viewOf(request.storage, session.user, found.user);
    if (!view) throw unauthorized();
    return {
      ...view,
      signInName: session.user,
      signIn: found,
      issuedAt: session.issuedAt,
      passkey: session.passkey ?? null,
    };
  }

  /** Ends the session the device's kept handle still names, which the app sends on every call. Only
   * whoever holds the handle's secret ends it: naming a device ends nothing. */
  async function endKept(request: FastifyRequest) {
    const kept = request.headers[AUTH_HEADER];
    if (typeof kept === 'string') await sessionsOf(request.storage).end(kept);
  }

  /** A person's first sign-in: the mark `signedIn: false` made at their add is made `true`, in one write of the
   * list, only where the record holds `false`. A person of before, the owner and the root hold none. */
  async function signedInOnce(request: FastifyRequest, id: string) {
    await change({ storage: request.storage, log: request.log }, STAFF_LIST, (list) => {
      const found = list.records.find(({ record }) => record.id === id)?.record;
      /* v8 ignore next 2 -- the list as it is by now: another sign-in of theirs wrote the mark first */
      if (found?.signedIn !== false) return { answer: null };
      return { put: [{ ...found, signedIn: true }], answer: null };
    });
  }

  /** The one ending of every way to sign in, once it is known good: the session the device still
   * keeps is ended, a new one is issued to the device the call names, and the person is answered as
   * the app shows them. `passkey` is the id of the key that signed in, none for any other way, and
   * `issuedAt` the first issue of a session this one replaces (`renewed` alone hands it). */
  async function signInAs(
    request: FastifyRequest,
    device: string,
    as: {
      name: string;
      generation: string;
      view: Who;
      passkey?: string | null;
      issuedAt?: number;
    },
  ): Promise<SessionReplyBody> {
    await endKept(request);
    const sessions = sessionsOf(request.storage);
    const issued = await sessions.issue(device, as.name, as.generation, as.passkey, as.issuedAt);
    if (as.view.neverSignedIn) await signedInOnce(request, as.view.employeeId as string);
    // Told to the owner alone, beside the user: the page opens on the setup from it.
    const firstSetup = await firstSetupTold(request, as.view);
    return { ...issued, user: userViewOf(as.view), ...(firstSetup ? { firstSetup } : {}) };
  }

  /** The person's sign-in record written anew, its new generation ending every session issued
   * before it; this device gets the session that replaces the one it held, issued at the same time as
   * the one it replaces, so an old session is never made new by its holder's own act. A record that moved
   * since the session read it has ended the session: a 401. */
  async function renewed(
    request: FastifyRequest,
    who: SignedIn,
    device: string,
    entry: Entry,
    changed: StoredUser,
  ) {
    const key = recordKeys.tenant(request.tenantId).user(who.signInName);
    if ((await request.storage.putRecord(key, changed, who.signIn.tag)) === 'moved')
      throw unauthorized();
    entry.saved(null, null);
    return await signInAs(request, device, {
      name: who.signInName,
      generation: changed.generation,
      view: who,
      passkey: who.passkey,
      issuedAt: who.issuedAt,
    });
  }

  const operatorSessions = createOperatorSessions({ storage, now });
  const linkKey = linkKeyFrom(serviceKey);
  guardRoutes(app, {
    resolveTenant,
    gate: tunnel.gate,
    signedIn,
    operatorSignedIn: operatorSessions.operatorSignedIn,
    linkedCustomer: async (request) => {
      const customer = await customerOfLink(
        request.storage,
        linkKey,
        request.headers[AUTH_HEADER],
        now(),
      );
      if (!customer) throw unauthorized();
      return customer;
    },
    limitsSteps: async (request) => limitsPresses((await readPresses(request.storage)).presses),
  });

  // What every answer to a person holds of money and of a colleague is the person's own to be sent: a record
  // that carries a price, an amount or a total loses them on the way out for who holds no right to them, and a
  // person's record its personal items for who may not see them, whatever route answers (a copy, a write's
  // answer, a conflict's current record). A person who holds both rights is sent the answer itself. An
  // order's own fields go the same way for who holds no right to orders, and its memos for who may not see
  // orders.
  app.addHook('preSerialization', async (request, _reply, payload) => {
    if (!request.who) return payload;
    const sent = sentTo(request.who);
    return withoutMemos(
      withoutOrderFields(
        withoutPersonal(withheldFrom(payload, sent.sight), sent.personal),
        sent.fields,
      ),
      sent.copy('orders'),
    );
  });

  registerConfigRoutes(app, { signedIn });
  registerManifestRoute(app, { readConfig, tenantOfCode });
  registerPictureRoutes(app, { readConfig, tenantOfCode });
  const signIns = { now, serviceKey, viewOf, signInAs, renewed };
  registerSignInRoutes(app, { ...signIns, endKept });
  registerOwnPasskeyRoutes(app, { ...signIns, origin });

  const { confirmed } = registerOperatorAuth(app, {
    storage,
    now,
    origin,
    serviceKey,
    operatorSessions,
  });
  registerRootPasswordRoutes(app, { storage, storeOfLine, now, confirmed });
  registerStaffSwitchesRoutes(app, { storage, storeOfLine });
  registerSignInMethodsRoutes(app, { storage, storeOfLine });
  registerSettingsShownRoutes(app, { storage, storeOfLine });
  registerFlowRoutes(app, { storage, storeOfLine });
  registerClientPressesRoutes(app, { storage, storeOfLine });
  registerClientSettingsRoutes(app, { storage, storeOfLine, readConfig });
  registerClientStaffSetupRoutes(app, { storage, storeOfLine });
  registerClientListSetupRoutes(app, { storage, storeOfLine });
  registerClientDocumentSetupRoutes(app, { storage, storeOfLine });
  registerDeleteClientRoutes(app, { storage, storeOfLine, now, confirmed });
  registerMoveClientRoutes(app, { storage, boxStorage, now, confirmed });
  registerOperatorTeamRoutes(app, { storage, now, confirmed });
  registerSignUpRoutes(app, { storage, now: signUpNow });
  registerClientRoutes(app, { storage, boxes, boxStorage, now, build });
  registerOwnerPhoneRoutes(app, { storage, boxStorage });

  registerListSetupRoutes(app, { build });
  registerDocumentSetupRoutes(app);
  registerFlowSetupRoutes(app);
  registerPressesRoutes(app);
  registerStaffRoutes(app, { now });
  registerStaffDelete(app);
  registerFirstSetupRoutes(app);
  registerStaffNames(app);
  registerStaffSignIns(app, { now });
  registerStaffCopy(app, { build });
  registerCopies(app, { build });
  registerPersonHistory(app, { activity });
  registerListRoutes(app);
  registerTrackingRoutes(app, { now, dateNow: today, linkKey });
  registerOrderRoutes(app, { now, dateNow: today });
  registerOrderStatusRoutes(app, { now, dateNow: today });
  registerOrderCountRoutes(app, { now, dateNow: today });
  registerOrderOutsideRoutes(app, { now, dateNow: today });
  registerRecordFieldRoutes(app);
  registerOrderReturnRoutes(app, { now, dateNow: today });
  registerOrderPaymentRoutes(app, { now, dateNow: today });
  registerOrderMemoRoutes(app, { now });
  registerOrderHistory(app, { activity });
  registerDeliveryRoutes(app, { now, dateNow: today });
  registerDeliveryPhotoRoutes(app, { now, dateNow: today, photoStore, envName });
  registerOrderPhotoRoutes(app, { now, dateNow: today, photoStore, envName });
  registerReconciliationRoutes(app, { now, dateNow: today });
  registerStockRoutes(app, { now, dateNow: today });
  registerRoundRoutes(app, { now, dateNow: today });
  registerTunnelRoutes(app, tunnel);

  return app;
}
