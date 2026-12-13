import { randomUUID } from 'node:crypto';
import {
  type ActivityClient,
  AUTH_HEADER,
  changeOwnPasswordRequestSchema,
  CLIENT_HEADER,
  clientCodeSchema,
  clientLinkPath,
  type BodyEncoding,
  type BoxesReply,
  type ClientListReply,
  type ServicesReply,
  createClientRequestSchema,
  type CreateClientReply,
  type CStorageClient,
  deviceIdSchema,
  DEVICE_HEADER,
  layersOf,
  type MeReplyBody,
  type PermissionId,
  normaliseSignInName,
  phoneOfName,
  HOME_BOX,
  recordKeys,
  resolvePermissions,
  ROUTES,
  saveConfigRequestSchema,
  sha256Hex,
  type SessionReplyBody,
  type SignInMethodsReply,
  signInQrRequestSchema,
  signUpKeyRequestSchema,
  signInRequestSchema,
  SIGN_UP_WAITING,
  signInRoutes,
  STARTING_SIGN_IN_METHODS,
  staffConfig,
  storedClientSchema,
  type StoredUser,
  type UserView,
  waitAfter,
  changesHiddenGroup,
} from '@credo/shared';
import Fastify, { type FastifyRequest, type RouteOptions } from 'fastify';
import { readConfig, writeConfig } from './records/config';
import { companiesByBox, createClient, listClients, ROOT_NAME } from './records/clients';
import { type StoreOfLine, type TenantStorage, tenantStorage } from './records/records';
import { clearWait, countTry, waitKeyFrom } from './records/sign-in-wait';
import { shownGroupsOf } from './records/settings-shown';
import { readOwnerId, readOwnerPerson } from './records/owner';
import { readOwnerPhone } from './records/owner-phone';
import { readSignUpKey } from './records/sign-up-key';
import { readSignInMethods } from './records/sign-in-methods';
import { HttpError, parse, replyFor } from './errors';
import {
  type Declared,
  declare,
  type Entry,
  exempt,
  LOST_ENTRY_MESSAGES,
  operatorOf,
  personOf,
} from './audit';
import { constantTimeEqual } from './calling/constant-time';
import type { Deadline } from './deadline';
import { hashPassword, verifyAgainstNobody, verifyPassword } from './calling/password';
import { createSessions } from './calling/sessions';
import {
  namesPerson,
  readEmailClaim,
  readEmployee,
  readQr,
  readSetup,
  type ReadEmployee,
  readSignIn,
  startGeneration,
} from './records/staff-records';
import { registerOperatorAuth } from './routes/operator-auth';
import { OPERATORS_RP_NAME } from './calling/passkeys';
import { registerOwnPasskeyRoutes } from './routes/own-passkeys';
import { registerSignUpRoutes } from './routes/sign-up';
import { registerListRoutes } from './routes/lists';
import { registerDeliveryPhotoRoutes } from './routes/delivery-photo';
import { registerOrderHistory } from './routes/order-history';
import { registerOrderRoutes } from './routes/orders';
import type { PhotoStore } from './photo-store';
import { registerReconciliationRoutes } from './routes/reconciliations';
import { registerOperatorTeamRoutes } from './routes/operator-team';
import { registerDeleteClientRoutes } from './routes/clients-delete';
import { registerMoveClientRoutes } from './routes/client-move';
import { registerRootPasswordRoutes } from './routes/root-password';
import { registerSettingsShownRoutes } from './routes/settings-shown';
import { registerSignInMethodsRoutes } from './routes/sign-in-methods';
import { registerStaffSwitchesRoutes } from './routes/staff-switches';
import { registerClientSettingsRoutes } from './routes/client-settings';
import { registerClientStaffSetupRoutes } from './routes/client-staff-setup';
import { registerManifestRoute } from './routes/manifest';
import { registerPictureRoutes } from './routes/pictures';
import { registerStaffRoutes } from './routes/staff';
import { registerPersonHistory } from './routes/person-history';
import { registerStaffCopy } from './routes/staff-copy';
import { registerTunnelRoutes } from './routes/tunnel';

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

type SetupRead = Awaited<ReturnType<typeof readSetup>>;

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
  now: () => number;
  /** The clock of the sign-up route alone, where a local stack holds the day (`SIGN_UP_FIXED_TIME`); `now` where none. */
  signUpNow?: () => number;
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

const unauthorized = () => new HttpError(401, 'Unauthorized');

export function buildApp({
  storage,
  boxes = {},
  activity = null,
  photoStore = null,
  now,
  signUpNow = now,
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
  // First of all: the rest of the call, the hooks after this one included, runs inside its budget.
  if (deadline) app.addHook('onRequest', deadline.hook);
  /** The key a sign-in wait's name is hashed under, derived once from the service key. */
  const waitKey = waitKeyFrom(serviceKey);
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
  const forClient = { onRequest: resolveTenant };

  /** The stored account if the password is theirs. An unknown account still spends a check, so it
   * takes as long as a wrong password. */
  async function checked<T extends { passwordHash: string }>(account: T | null, password: string) {
    if (!account) return await verifyAgainstNobody(password);
    return (await verifyPassword(password, account.passwordHash)) ? account : null;
  }

  /** Who a sign-in record names, as the app shows and checks them: the root, or a person who is
   * there, not archived and still holding this code, with what their layers allow. Anything less
   * is no one. The layers are read here, at every call, so the root's change holds at the person's
   * next step; one that cannot be read throws and answers 503, never a partial set. The setup read
   * for them is handed on, so a route does not read it again. */
  async function viewOf(
    storage: TenantStorage,
    name: string,
    user: StoredUser,
    handed: { person?: ReadEmployee | null; setup?: SetupRead } = {},
  ) {
    if (user.root) {
      // A root whose record links her person is drawn, named and entered as her; one whose link is
      // none, or whose person is gone or deleted, is today's root, in every byte of its answer.
      const owner =
        handed.person && handed.person.employee.id === user.employeeId
          ? handed.person
          : await readOwnerPerson(storage, storage.tenantId, user.employeeId);
      return owner
        ? {
            name: owner.employee.name,
            root: true,
            permissions: resolvePermissions([], true),
            employeeId: owner.employee.id,
            person: true as const,
          }
        : { name, root: true, permissions: resolvePermissions([], true), employeeId: null };
    }
    // A person already read is used only if the sign-in record names them; any other is read.
    const person =
      handed.person && handed.person.employee.id === user.employeeId
        ? handed.person
        : user.employeeId
          ? await readEmployee(storage, storage.tenantId, user.employeeId)
          : null;
    if (!person || person.employee.archived || !namesPerson(name, person.employee)) return null;
    const read = handed.setup ?? (await readSetup(storage, storage.tenantId));
    return {
      name: person.employee.name,
      root: false,
      permissions: resolvePermissions(
        layersOf(read.setup, {
          departmentId: person.employee.department?.id,
          positionId: person.employee.position?.id,
          own: person.employee.permissions,
        }),
      ),
      employeeId: person.employee.id,
      setup: read,
    };
  }

  /** Who the handle names in this tenant. A handle that names no live session, one used from a device other
   * than the one it was issued to or from none (its session is ended), a sign-in record no longer there or
   * given a password since the session was issued (its generation no longer equal to the record's), or a
   * person who left, is a 401; a store that cannot answer throws, and answers 503. */
  async function signedIn(request: FastifyRequest) {
    const handle = request.headers[AUTH_HEADER];
    const session =
      typeof handle === 'string'
        ? await sessionsOf(request.storage).resolve(handle, request.headers[DEVICE_HEADER])
        : null;
    const found = session
      ? await readSignIn(request.storage, request.tenantId, session.user)
      : null;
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

  /** The answer for a person's own view: no more than the app shows. */
  const userViewOf = ({
    name,
    root,
    permissions,
    person,
  }: {
    name: string;
    root: boolean;
    permissions: Record<PermissionId, boolean>;
    person?: true;
  }): UserView => ({
    name,
    root,
    permissions,
    ...(person ? { person } : {}),
  });

  const forbidden = () => new HttpError(403, 'Forbidden');
  /** The checks every route makes, on the server: the UI's display is never the guard. */
  const mustBeRoot = (who: { root: boolean }) => {
    if (!who.root) throw forbidden();
  };
  const mustCan = (
    who: { root: boolean; permissions: Record<PermissionId, boolean> },
    id: PermissionId,
  ) => {
    if (!who.root && !who.permissions[id]) throw forbidden();
  };
  /** The same, for a route several rights open: one of them is enough. */
  const mustCanAny = (
    who: { root: boolean; permissions: Record<PermissionId, boolean> },
    ids: readonly PermissionId[],
  ) => {
    if (!who.root && !ids.some((id) => who.permissions[id])) throw forbidden();
  };

  /** The code the app sent: `forClient` has checked it names a company. */
  const codeOf = (request: FastifyRequest) => request.headers[CLIENT_HEADER] as string;

  /** A sign-in ends the session the device's kept handle still names, which the app sends on
   * every call. Only whoever holds the handle's secret ends it: naming a device ends nothing. */
  async function endKept(request: FastifyRequest, sessions: ReturnType<typeof createSessions>) {
    const kept = request.headers[AUTH_HEADER];
    if (typeof kept === 'string') await sessions.end(kept);
  }

  /** The person's sign-in record written anew, its new generation ending every session issued
   * before it; this device gets the session that replaces the one it held. A record that moved
   * since the session read it has ended the session: a 401. */
  async function renewed(
    request: FastifyRequest,
    who: Awaited<ReturnType<typeof signedIn>>,
    device: string,
    entry: Entry,
    changed: StoredUser,
  ): Promise<SessionReplyBody> {
    const key = recordKeys.tenant(request.tenantId).user(who.signInName);
    if ((await request.storage.putRecord(key, changed, who.signIn.tag)) === 'moved')
      throw unauthorized();
    entry.saved(null, null);
    const sessions = sessionsOf(request.storage);
    await endKept(request, sessions);
    const issued = await sessions.issue(device, who.signInName, changed.generation, who.passkey);
    return { ...issued, user: userViewOf(who) };
  }

  function deviceOf(request: FastifyRequest) {
    const device = deviceIdSchema.safeParse(request.headers[DEVICE_HEADER]);
    if (!device.success) throw new HttpError(400, 'Bad request', { details: DEVICE_HEADER });
    return device.data;
  }

  app.get(ROUTES.config, forClient, async (request) => {
    const doc = await readConfig(request.storage, codeOf(request));
    if (!doc) throw new HttpError(404, 'Not set up');
    return doc;
  });

  app.put(
    ROUTES.config,
    { ...forClient, config: { audit: 'config.save' } },
    async (request, reply) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who), 'config');
      mustCan(who, 'settings.canEdit');
      const body = parse(saveConfigRequestSchema, request.body);
      const before = await readConfig(request.storage, codeOf(request));
      // A group credo does not show the company is not the company's to change, by its page or its API.
      // Asked only over the version read: a moved version is the write's 409, which offers the newer settings.
      const shown = await shownGroupsOf(request.storage, request.tenantId);
      if (
        before &&
        body.version === before.version &&
        changesHiddenGroup(shown, before.config, body.config)
      )
        throw new HttpError(403, 'Forbidden');
      const result = await writeConfig(request.storage, body.config, body.version);
      if (result === 'moved') {
        return reply
          .status(409)
          .send({ error: 'Conflict', current: await readConfig(request.storage, codeOf(request)) });
      }
      entry.saved(before?.config ?? null, body.config);
      return await readConfig(request.storage, codeOf(request));
    },
  );

  registerManifestRoute(app, { readConfig, tenantOfCode });
  registerPictureRoutes(app, {
    now,
    forClient,
    signedIn,
    mustBeRoot,
    mustCan,
    readConfig,
    tenantOfCode,
  });

  /** The sign-in record a typed name opens: the code's own, or, for an email, the record of the code
   * of the person the email names. A code name reads only the operator's methods record, never the
   * staff setup: a company with none has code + password on (the stand-in's code is always on), so
   * the root still signs in when the setup cannot be read; a record that cannot be read is the 503.
   * Where code + password is off a code name is no one's, and where the email sign-in is off an
   * email names no one (the setup is read first, for the email's stand-in, and handed on): the same
   * refusal as an unknown name, its password check still spent and its try still counted, so
   * neither the answer nor its time says which. No mail is ever sent to an email, so it proves
   * nothing but that the root gave it. */
  async function accountOf(storage: TenantStorage, typed: string) {
    // The root's record is read for every typed name, so the time taken says nothing of whether
    // the name is hers. Her one account answers to "root", her phone number, her code and her
    // email, and the wrong tries count under "root" whichever of them was typed.
    const root = await readSignIn(storage, storage.tenantId, ROOT_NAME);
    const owner = await readOwnerPerson(storage, storage.tenantId, root?.user.employeeId ?? null);
    if (!typed.includes('@')) {
      const record = await readSignInMethods(storage, storage.tenantId);
      if (record && !record.methods.code) return { name: typed, found: null, handed: {} };
      // The owner of a company that signed itself up signs in by her phone number, typed in any
      // form. It is read before any code, so a person whose code is the same digits never shuts
      // her out.
      const phone = phoneOfName(typed);
      const hers =
        (phone !== null && phone === (await readOwnerPhone(storage, storage.tenantId))) ||
        (owner !== null && normaliseSignInName(owner.employee.code) === typed);
      if (hers) return { name: ROOT_NAME, found: root, handed: owner ? { person: owner } : {} };
      return {
        name: typed,
        found: typed === ROOT_NAME ? root : await readSignIn(storage, storage.tenantId, typed),
        handed: owner && typed === ROOT_NAME ? { person: owner } : {},
      };
    }
    const setup = await readSetup(storage, storage.tenantId);
    const none = { name: typed, found: null, handed: { setup } };
    if (!setup.methods.email) return none;
    const claim = await readEmailClaim(storage, storage.tenantId, typed);
    const person = claim
      ? await readEmployee(storage, storage.tenantId, claim.claim.employeeId)
      : null;
    if (!person || person.employee.email !== typed) return none;
    // Her email opens her one account, the root's record, never the record under her code.
    if (root?.user.employeeId === person.employee.id) {
      return { name: ROOT_NAME, found: root, handed: { setup, person } };
    }
    const name = normaliseSignInName(person.employee.code);
    return {
      name,
      found: await readSignIn(storage, storage.tenantId, name),
      handed: { setup, person },
    };
  }

  /** The 429 of a name that must wait, in the shape `waitReplySchema` says. */
  const waitError = (waitSeconds: number) => new HttpError(429, 'Wait', { waitSeconds });

  app.post(
    ROUTES.signIn,
    exempt('a sign-in changes no client’s data', forClient),
    async (request): Promise<SessionReplyBody> => {
      const device = deviceOf(request);
      const body = parse(signInRequestSchema, request.body);
      const typed = normaliseSignInName(body.name);
      const { name, found, handed } = await accountOf(request.storage, typed);
      const counted = await countTry(request.storage, waitKey, name, now);
      if ('refused' in counted) throw waitError(counted.refused);
      // A person the root has not given a password yet has no sign-in to check against.
      const account = found?.user.passwordHash
        ? { ...found.user, passwordHash: found.user.passwordHash }
        : null;
      const user = await checked(account, body.password);
      // One answer for an unknown name, a wrong password and a person who left: which part was
      // wrong is not said.
      const view = user ? await viewOf(request.storage, name, user, handed) : null;
      if (!user || !view) {
        const seconds = waitAfter(counted.wrong);
        throw seconds > 0 ? waitError(seconds) : new HttpError(401, 'Wrong name or password');
      }
      await clearWait(request.storage, waitKey, name);
      const sessions = sessionsOf(request.storage);
      await endKept(request, sessions);
      const { authId, expiresAt } = await sessions.issue(device, name, user.generation);
      return { authId, expiresAt, user: userViewOf(view) };
    },
  );

  /** A phone opening a QR code's link. Every refusal is the same 401, which says only that the code
   * is not good: a wrong secret, one used before or past its time, a company that turned the QR
   * sign-in off, a person who left. The record is removed over the tag it was read at before the
   * session is issued, so two phones opening one code sign in one. An invitation (the same record,
   * marked) also ends the person's other sign-ins: its press writes a fresh generation first, so a
   * stranger who pressed a forwarded link is put out by the person's own press of a new one. An
   * invitation also opens only while the sign-in record holds the generation it was made at. */
  app.post(
    signInRoutes.qr,
    exempt('a sign-in changes no client’s data', forClient),
    async (request): Promise<SessionReplyBody> => {
      const device = deviceOf(request);
      const body = parse(signInQrRequestSchema, request.body);
      const { tenantId, storage } = request;
      const held = await readQr(storage, storage.tenantId, body.id);
      const opened = held ? await sha256Hex(body.secret) : '';
      const person = held ? await readEmployee(storage, storage.tenantId, body.id) : null;
      // A code an older release made for the owner opens nothing: her one account is the root's.
      const isOwner = held ? (await readOwnerId(storage, storage.tenantId)) === body.id : false;
      if (
        !held ||
        !person ||
        isOwner ||
        held.qr.expiresAt <= now() ||
        !constantTimeEqual(Buffer.from(held.qr.hash), Buffer.from(opened))
      ) {
        throw unauthorized();
      }
      // The person and the setup are read once and handed on to the view.
      const setup = await readSetup(storage, storage.tenantId);
      if (!staffConfig(setup.setup).fields.qr) throw unauthorized();
      const name = normaliseSignInName(person.employee.code);
      const found = await readSignIn(storage, storage.tenantId, name);
      const view = found ? await viewOf(storage, name, found.user, { person, setup }) : null;
      // The record must name the person the code was made for: a code changed meanwhile may be Lan's old
      // one, now another's.
      if (!found || found.user.employeeId !== person.employee.id || !view) throw unauthorized();
      // An invitation opens only while the sign-in record is as it was when it was made: a new
      // password, a lock, a new code or removed passkeys have changed it. One made with none opens nothing.
      if (held.qr.invite && held.qr.generation !== found.user.generation) throw unauthorized();
      if (
        (await storage.removeRecord(recordKeys.tenant(tenantId).signInQr(body.id), held.tag)) ===
        'moved'
      ) {
        throw unauthorized();
      }
      const owner = found.user.employeeId;
      const signed = held.qr.invite
        ? await startGeneration(storage, tenantId, name, (user) => user.employeeId === owner)
        : found.user;
      if (!signed) throw unauthorized();
      const sessions = sessionsOf(request.storage);
      await endKept(request, sessions);
      const { authId, expiresAt } = await sessions.issue(device, name, signed.generation);
      return { authId, expiresAt, user: userViewOf(view) };
    },
  );

  /** The key a company's sign-up left on its owner's phone, traded for the root's sign-in. Every
   * refusal is the same 401, which says only that the key is not good: no key held (a company credo
   * made, or one already traded), a wrong secret, past its 7 days, or the root's password changed
   * since the approval. The record is removed over the tag it was read at before the session is
   * issued, so two phones holding one secret sign in one. The secret and its hash are in no answer,
   * entry or log line. */
  app.post(
    signInRoutes.signUpKey,
    exempt('a sign-in changes no client’s data', forClient),
    async (request): Promise<SessionReplyBody> => {
      const device = deviceOf(request);
      const body = parse(signUpKeyRequestSchema, request.body);
      const { tenantId, storage } = request;
      const held = await readSignUpKey(storage, tenantId);
      const opened = held ? await sha256Hex(body.secret) : '';
      const found = held ? await readSignIn(storage, tenantId, ROOT_NAME) : null;
      if (
        !held ||
        !found ||
        held.key.expiresAt <= now() ||
        found.user.generation !== held.key.generation ||
        !constantTimeEqual(Buffer.from(held.key.hash), Buffer.from(opened))
      ) {
        throw unauthorized();
      }
      const view = await viewOf(storage, ROOT_NAME, found.user);
      if (!view) throw unauthorized();
      if (
        (await storage.removeRecord(recordKeys.tenant(tenantId).signUpKey, held.tag)) === 'moved'
      ) {
        throw unauthorized();
      }
      const sessions = sessionsOf(request.storage);
      await endKept(request, sessions);
      const { authId, expiresAt } = await sessions.issue(device, ROOT_NAME, found.user.generation);
      return { authId, expiresAt, user: userViewOf(view) };
    },
  );

  /** What the door may know before anyone signs in: which of the company's four sign-in methods are
   * on, as the operator set them (the stand-in until the first save), and nothing else of its setup.
   * A read, so it changes nothing and needs no exemption. */
  app.get(signInRoutes.methods, forClient, async (request): Promise<SignInMethodsReply> => {
    const { methods } = await readSetup(request.storage, request.storage.tenantId);
    // Said only where it is true, so every other company's answer is byte for byte what it was.
    const signedUp = (await readOwnerPhone(request.storage, request.storage.tenantId)) !== null;
    return signedUp ? { ...methods, ownerPhone: true } : methods;
  });

  /** Whether `password` is the one a sign-in record holds. A record with none (a person who has only
   * come in by a QR code) still spends the check, so it takes as long as a wrong one. */
  async function holdsPassword(user: StoredUser, password: string) {
    if (!user.passwordHash) {
      await verifyAgainstNobody(password);
      return false;
    }
    return await verifyPassword(password, user.passwordHash);
  }

  /** One's own password, the current one first. A new generation signs the person out of every other
   * device; this device gets the session that replaces the one it held. Every write of a sign-in
   * record mints a generation, so a record that moved since the session read it has ended the
   * session: a 401, never a check of the current password against what someone else wrote. */
  app.put(
    signInRoutes.password,
    { ...forClient, config: { audit: 'employee.password' } },
    async (request): Promise<SessionReplyBody> => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who), who.employeeId ?? undefined);
      const device = deviceOf(request);
      const body = parse(changeOwnPasswordRequestSchema, request.body);
      const counted = await countTry(request.storage, waitKey, who.signInName, now);
      if ('refused' in counted) throw waitError(counted.refused);
      if (!(await holdsPassword(who.signIn.user, body.current))) {
        const seconds = waitAfter(counted.wrong);
        throw seconds > 0 ? waitError(seconds) : forbidden();
      }
      await clearWait(request.storage, waitKey, who.signInName);
      return await renewed(request, who, device, entry, {
        ...who.signIn.user,
        passwordHash: await hashPassword(body.password),
        passwordAt: now(),
        generation: randomUUID(),
      });
    },
  );

  app.post(
    ROUTES.signOut,
    exempt('a sign-out changes no client’s data', forClient),
    async (request, reply) => {
      const handle = request.headers[AUTH_HEADER];
      if (typeof handle === 'string') await sessionsOf(request.storage).end(handle);
      return reply.status(204).send();
    },
  );

  app.get(ROUTES.me, forClient, async (request): Promise<MeReplyBody> => ({
    user: userViewOf(await signedIn(request)),
  }));

  /** The session a passkey signs in (named by the key's id when the closure is called), as the QR sign-in's is: the root by the company's own id, a
   * person by their id, each still named by their sign-in record; null otherwise. */
  async function holder(request: FastifyRequest, handle: string) {
    const { tenantId, storage } = request;
    const device = deviceOf(request);
    const person = handle === tenantId ? null : await readEmployee(storage, tenantId, handle);
    if (handle !== tenantId && !person) return null;
    // A passkey under her person's id opens nothing: hers sit under the company's id.
    if (person && (await readOwnerId(storage, tenantId)) === person.employee.id) return null;
    const name = person ? normaliseSignInName(person.employee.code) : ROOT_NAME;
    const found = await readSignIn(storage, tenantId, name);
    const view = found ? await viewOf(storage, name, found.user, { person }) : null;
    if (
      !found ||
      !view ||
      (person ? found.user.employeeId !== person.employee.id : !found.user.root)
    ) {
      return null;
    }
    return async (passkey: string): Promise<SessionReplyBody> => {
      const sessions = sessionsOf(storage);
      await endKept(request, sessions);
      const { authId, expiresAt } = await sessions.issue(
        device,
        name,
        found.user.generation,
        passkey,
      );
      return { authId, expiresAt, user: userViewOf(view) };
    };
  }

  registerOwnPasskeyRoutes(app, {
    now,
    origin,
    serviceKey,
    forClient,
    signedIn,
    deviceOf,
    holder,
    nameOf: async (request) =>
      (await readConfig(request.storage, codeOf(request)))?.config.name ?? OPERATORS_RP_NAME,
    renewed,
  });

  const { operatorSignedIn, confirmed } = registerOperatorAuth(app, {
    storage,
    now,
    origin,
    serviceKey,
  });
  registerRootPasswordRoutes(app, { storage, storeOfLine, now, operatorSignedIn, confirmed });
  registerStaffSwitchesRoutes(app, { storage, storeOfLine, operatorSignedIn });
  registerSignInMethodsRoutes(app, { storage, storeOfLine, operatorSignedIn });
  registerSettingsShownRoutes(app, { storage, storeOfLine, operatorSignedIn });
  registerClientSettingsRoutes(app, { storage, storeOfLine, operatorSignedIn, readConfig });
  registerClientStaffSetupRoutes(app, { storage, storeOfLine, operatorSignedIn });
  registerDeleteClientRoutes(app, { storage, storeOfLine, now, operatorSignedIn, confirmed });
  registerMoveClientRoutes(app, { storage, boxStorage, now, operatorSignedIn, confirmed });
  registerOperatorTeamRoutes(app, { storage, now, operatorSignedIn, confirmed });
  registerSignUpRoutes(app, { storage, now: signUpNow, operatorSignedIn });

  app.get(ROUTES.operatorClients, async (request): Promise<ClientListReply> => {
    await operatorSignedIn(request);
    return { clients: await listClients(storage) };
  });

  app.get(ROUTES.operatorServices, async (request, reply): Promise<ServicesReply> => {
    await operatorSignedIn(request);
    const began = performance.now();
    const { buildVersion } = await storage.health();
    const ms = Math.round(performance.now() - began);
    return reply
      .header('cache-control', 'no-store')
      .send({ build, storage: { build: buildVersion, ms } });
  });

  /** Every box the back end holds, the home box first: its companies by the lines on the home box,
   * and its free disk from its own status. A box that does not answer is shown with no disk, and
   * the others still are. */
  app.get(ROUTES.operatorBoxes, async (request, reply): Promise<BoxesReply> => {
    await operatorSignedIn(request);
    const counts = await companiesByBox(storage);
    const held = [[HOME_BOX, storage] as const, ...Object.entries(boxes).sort()];
    const listed = await Promise.all(
      held.map(async ([name, store]) => {
        const read = await store.status().catch(() => null);
        if (!read) request.log.warn({ box: name }, 'a box did not answer its status');
        return { name, companies: counts.get(name) ?? 0, freeBytes: read?.freeBytes ?? null };
      }),
    );
    return reply.header('cache-control', 'no-store').send({ boxes: listed });
  });

  app.post(
    ROUTES.operatorClients,
    { config: { audit: 'client.create' } },
    async (request, reply): Promise<CreateClientReply> => {
      const operator = await operatorSignedIn(request);
      const body = parse(createClientRequestSchema, request.body);
      const box = body.box ?? HOME_BOX;
      const held = boxStorage(box);
      if (!held) throw new HttpError(400, 'Bad request', { details: 'box' });
      const made = await createClient(storage, {
        code: body.code,
        name: body.name,
        madeAt: now(),
        box: { name: box, storage: held },
        methods: STARTING_SIGN_IN_METHODS,
        base: true,
        owner: { name: body.ownerName },
      });
      if (made === 'taken') throw new HttpError(409, 'That code is taken');
      // The client has no id until it is made, so a refusal before has no client to name.
      declare(request, operatorOf(operator), made.id, made.id).saved(null, {
        code: body.code,
        name: body.name,
      });
      return reply.status(201).send({
        link: clientLinkPath(body.code),
        rootName: ROOT_NAME,
        password: made.password,
      });
    },
  );

  registerStaffRoutes(app, { now, forClient, signedIn, mustBeRoot, mustCan });
  registerStaffCopy(app, { forClient, signedIn, mustCanAny, build });
  registerPersonHistory(app, { forClient, signedIn, mustCan, activity });
  registerListRoutes(app, {
    now,
    forClient,
    signedIn,
    mustBeRoot,
    mustCan,
    mustCanAny,
    build,
  });
  const requests = registerOrderRoutes(app, { now, forClient, signedIn, mustBeRoot, mustCan });
  registerOrderHistory(app, { forClient, signedIn, mustCan, activity });
  registerDeliveryPhotoRoutes(app, { now, forClient, photoStore }, requests);
  registerReconciliationRoutes(app, { now, forClient, signedIn, mustBeRoot, mustCan });
  registerTunnelRoutes(app, { bodyEncoding, plainKey });

  return app;
}
