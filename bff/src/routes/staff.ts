import { randomBytes, randomUUID } from 'node:crypto';
import {
  ATTEMPTS,
  type AddEmployeeRequest,
  addEmployeeRequestSchema,
  archiveEmployeeRequestSchema,
  changeCodeRequestSchema,
  clientCodeSchema,
  CLIENT_HEADER,
  CStorageError,
  byCode,
  type Employee,
  type EmployeeDoc,
  employeeRoutes,
  employeeSchema,
  IMPORT_ROUTE,
  importCallSchema,
  DELETED_KEY,
  isDeleted,
  type ImportResult,
  keptPerson,
  keptSetupParts,
  normaliseEmployeeCode,
  nextCode,
  type Numbering,
  normaliseSignInName,
  PERMISSIONS,
  type PersonViewer,
  personFor,
  type PhotoReply,
  QR_MINUTES,
  qrLink,
  type PermissionId,
  recordKeys,
  ROUTES,
  saveEmployeeRequestSchema,
  savePhotoRequestSchema,
  saveStaffSetupRequestSchema,
  setEmailRequestSchema,
  setPasswordRequestSchema,
  sha256Hex,
  signInRoutes,
  staffConfig,
  type StaffSetup,
  type StoredPhoto,
  storedNumberingSchema,
  storedPhotoSchema,
  type StoredUser,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { declare, exempt, personOf } from '../audit';
import { HttpError, parse, replyFor } from '../errors';
import { readOwnPasskeys, removeAllOwnPasskeys } from '../records/passkeys';
import { recordTools, type TenantStorage } from '../records/records';
import { hashPassword, madePassword } from '../calling/password';
import {
  namesBack,
  NO_SETUP_VERSION,
  readEmailClaim,
  readEmployee,
  readQr,
  readSetup,
  endSessions,
  readSignIn,
  setSignInPassword,
} from '../records/staff-records';

/** The longest an add can run: the BFF's or Lambda's timeout. A sign-in claim its person does not
 * name back is a failed add's, to be taken over, only once it is older than this; before that
 * its add may still be about to write the person. */
export const ADD_MAX_MS = 60_000;

/** The reason an import row is not added, by the status its add failed with; any other is a fault. */
const IMPORT_REASONS: Partial<Record<number, Exclude<ImportResult, { kind: 'added' }>['reason']>> =
  {
    400: 'invalid',
    409: 'taken',
    503: 'busy',
  };

/** Who is calling, with the setup the check read when it had to (never for the root). */
type Who = {
  /** The person's name, or the root's sign-in name. */
  name: string;
  root: boolean;
  permissions: Record<PermissionId, boolean>;
  /** The person's id; none for the root. */
  employeeId?: string | null;
  setup?: Awaited<ReturnType<typeof readSetup>>;
};

export type Deps = {
  now: () => number;
  forClient: { onRequest: (request: FastifyRequest) => Promise<void> };
  signedIn: (request: FastifyRequest) => Promise<Who>;
  mustBeRoot: (who: Who) => void;
  mustCan: (who: Who, id: PermissionId) => void;
};

const conflict = (current: unknown) => new HttpError(409, 'Conflict', { current });

/** A route's path parameters as the URL carries them, unchecked: each is a string. */
export const paramsOf = (request: FastifyRequest) => request.params as Record<string, string>;

/** A route's `:id` that is no id names no record. */
export function idOf(request: FastifyRequest) {
  const id = z.uuid().safeParse(paramsOf(request).id);
  if (!id.success) throw new HttpError(404, 'Not found');
  return id.data;
}

/** The staff routes: each checks who may call it on the server, with the permissions the app
 * resolved from the layers, and the root-only ones by the root flag alone. */
export function registerStaffRoutes(app: FastifyInstance, deps: Deps) {
  registerStaffSetup(app, deps);
  registerStaffReads(app, deps);
  registerStaffAdds(app, deps);
  registerStaffChanges(app, deps);
  registerStaffPhotos(app, deps);
  registerStaffSignIns(app, deps);
}

const setupDoc = (storage: TenantStorage) => readSetup(storage, storage.tenantId);

/** What a call answers of a setup read: the setup as the company has it and its tag, nothing of
 * how the two records were read. */
const servedSetup = ({ setup, version }: Awaited<ReturnType<typeof readSetup>>) => ({
  setup,
  version,
});

/** What a call's viewer is sent of a person: the setup as served and whether they may see personal
 * information (the root always). The setup is the one the check read, or is read now. */
async function viewerOf(storage: TenantStorage, who: Who): Promise<PersonViewer> {
  const read = who.setup ?? (await setupDoc(storage));
  return { setup: read.setup, sees: who.permissions['staff.canSeePersonal'] };
}

/** A person as the viewer is sent them, with how they sign in: ready once the root has given a
 * password to the record that names them. */
async function docOf(
  storage: TenantStorage,
  found: { employee: Employee; tag: string },
  viewer: PersonViewer,
) {
  const signIn = await readSignIn(
    storage,
    storage.tenantId,
    normaliseSignInName(found.employee.code),
  );
  const ready = signIn?.user.employeeId === found.employee.id && !!signIn.user.passwordHash;
  const doc: EmployeeDoc = {
    employee: personFor(found.employee, viewer),
    version: found.tag,
    signIn: { name: found.employee.code, ready },
  };
  return doc;
}

async function mustFind(storage: TenantStorage, id: string) {
  const found = await readEmployee(storage, storage.tenantId, id);
  // A deleted person is gone to every caller, though their record stays.
  if (!found || isDeleted(found.employee)) throw new HttpError(404, 'Not found');
  return found;
}

/** The link a person holds to a unit: the id and the name as saved. An unknown unit is a 400. */
function linkTo(units: StaffSetup['departments'], id: string | null | undefined, kind: string) {
  if (id === null || id === undefined) return null;
  const unit = units.find((candidate) => candidate.id === id);
  if (!unit) throw new HttpError(400, 'Bad request', { details: `${kind}: no such unit` });
  return { id: unit.id, name: unit.name };
}

/** Every person, those who left too. Never a short list that looks whole: more than c-storage
 * returns, or a record that does not parse, is a 500 that names the kind and not the key. */
async function everyone(storage: TenantStorage) {
  const listed = await recordTools(storage).every(
    recordKeys.tenant(storage.tenantId).employeePrefix,
    employeeSchema,
    'employee',
  );
  return listed.map(({ record }) => record);
}

/** Claims the sign-in name for a person, before the person is written. A record already under
 * the name that its person names back is a taken code. One its person does not name back is
 * answered 503 while its claim time, `passwordAt`, is younger than the longest an add runs (it may
 * be a running add's), and is a failed add's after that, taken over with the tag it was read at.
 * `now` is the app's clock, `deps.now`. */
async function claimSignIn(
  now: () => number,
  storage: TenantStorage,
  name: string,
  record: StoredUser,
) {
  const key = recordKeys.tenant(storage.tenantId).user(name);
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    if ((await storage.putRecord(key, record, null)) === 'saved') return;
    const found = await readSignIn(storage, storage.tenantId, name);
    const raw = found ? null : await storage.getRecord(key);
    if (raw) throw new HttpError(409, 'That code is taken');
    if (found) {
      // The root's record names no person and is never a failed add's; nor is a person's who is
      // there.
      if (found.user.root || (await namesBack(storage, storage.tenantId, name, found.user))) {
        throw new HttpError(409, 'That code is taken');
      }
      // A claim no one is named by yet, inside the longest an add runs, may be an add still
      // writing its person: not taken, not free either. The UI says the save failed and keeps
      // what was typed, and the retry meets the person, or the free code.
      if (now() - found.user.passwordAt <= ADD_MAX_MS) {
        throw new HttpError(503, 'Service unavailable');
      }
      if ((await storage.putRecord(key, record, found.tag)) === 'saved') return;
    }
  }
  throw new HttpError(409, 'That code is taken');
}

/** The last number given under a prefix, with the tag of the record that holds it. */
async function numberingOf(storage: TenantStorage) {
  const found = await storage.getRecord(recordKeys.tenant(storage.tenantId).staffNumbering);
  if (!found) return { given: {} as Record<string, number>, tag: null };
  const parsed = storedNumberingSchema.safeParse(found.data);
  if (!parsed.success) throw new Error('the numbering record does not parse');
  return { given: parsed.data.given, tag: found.tag };
}

/** Raises the last number given under `prefix` to at least `number`, over the tag it was read at,
 * read again when it moved, a few times at most. A code the code route frees counts as given. */
async function raiseGiven(storage: TenantStorage, prefix: string, number: number) {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const held = await numberingOf(storage);
    if ((held.given[prefix] ?? 0) >= number) return;
    const given = { ...held.given, [prefix]: number };
    const saved = await storage.putRecord(
      recordKeys.tenant(storage.tenantId).staffNumbering,
      { given },
      held.tag,
    );
    if (saved === 'saved') return;
  }
  throw new CStorageError(412, 'the numbering moved on every attempt to be raised');
}

/** The person as stored now, for an answer; none if they are gone. */
async function newest(storage: TenantStorage, id: string, viewer: PersonViewer) {
  const found = await readEmployee(storage, storage.tenantId, id);
  return found && !isDeleted(found.employee) ? await docOf(storage, found, viewer) : null;
}

/** A department or a position the save removes is refused while anyone working holds it. A person
 * who left does not count: their record keeps the name as saved. */
async function mustNotStrandPeople(storage: TenantStorage, was: StaffSetup, now: StaffSetup) {
  const gone = (kind: 'departments' | 'positions') =>
    new Set(
      was[kind].filter((unit) => !now[kind].some((kept) => kept.id === unit.id)).map((u) => u.id),
    );
  const departments = gone('departments');
  const positions = gone('positions');
  if (departments.size === 0 && positions.size === 0) return;
  const held = (await everyone(storage)).some(
    (person) =>
      !person.archived &&
      ((person.department !== null && departments.has(person.department.id)) ||
        (person.position !== null && positions.has(person.position.id))),
  );
  if (held) throw new HttpError(400, 'Bad request', { details: 'setup: a unit still has people' });
}

/** The staff setup, its departments and positions: read, and saved. */
function registerStaffSetup(app: FastifyInstance, deps: Deps) {
  const { forClient, signedIn, mustBeRoot, mustCan } = deps;

  app.get(ROUTES.staffSetup, forClient, async (request) => {
    const who = await signedIn(request);
    mustCan(who, 'staff.canView');
    return servedSetup(who.setup ?? (await setupDoc(request.storage)));
  });

  app.put(
    ROUTES.staffSetup,
    { ...forClient, config: { audit: 'staff.setup' } },
    async (request) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who), 'setup');
      mustBeRoot(who);
      const body = parse(saveStaffSetupRequestSchema, request.body);
      const current = await setupDoc(request.storage);
      if (current.version !== body.version) throw conflict(servedSetup(current));
      /** An id sent must be one this list already holds: the BFF mints, a caller never chooses. */
      const mint = (units: typeof body.setup.departments, held: StaffSetup['departments']) => {
        const known = new Set(held.map((unit) => unit.id));
        const given = units.flatMap((unit) => (unit.id ? [unit.id] : []));
        if (new Set(given).size !== given.length || given.some((id) => !known.has(id))) {
          throw new HttpError(400, 'Bad request', {
            details: 'setup: an id is repeated or unknown',
          });
        }
        return units.map((unit) => ({ ...unit, id: unit.id ?? randomUUID() }));
      };
      const setup: StaffSetup = {
        departments: mint(body.setup.departments, current.stored.departments),
        positions: mint(body.setup.positions, current.stored.positions),
        // A part the request leaves out stays as it was, so a caller that predates it erases
        // nothing; credo's switches stay as stored, whatever the request sends.
        ...keptSetupParts(body.setup, current.stored),
        extra: body.setup.extra,
      };
      await mustNotStrandPeople(request.storage, current.stored, setup);
      const key = recordKeys.tenant(request.tenantId).staffSetup;
      const saved = await request.storage.putRecord(
        key,
        setup,
        body.version === NO_SETUP_VERSION ? null : body.version,
      );
      if (saved === 'moved') throw conflict(servedSetup(await setupDoc(request.storage)));
      entry.saved(current.stored, setup);
      return servedSetup(await setupDoc(request.storage));
    },
  );
}

/** Everyone, and one person, for those who may view the staff. */
function registerStaffReads(app: FastifyInstance, deps: Deps) {
  const { forClient, signedIn, mustCan } = deps;

  app.get(ROUTES.employees, forClient, async (request) => {
    const who = await signedIn(request);
    mustCan(who, 'staff.canView');
    const viewer = await viewerOf(request.storage, who);
    const employees = (await everyone(request.storage))
      .filter((person) => !isDeleted(person))
      .map((person) => personFor(person, viewer));
    employees.sort(byCode);
    return { employees };
  });

  app.get(employeeRoutes.one(':id'), forClient, async (request) => {
    const who = await signedIn(request);
    mustCan(who, 'staff.canView');
    const viewer = await viewerOf(request.storage, who);
    return await docOf(request.storage, await mustFind(request.storage, idOf(request)), viewer);
  });
}

/** A person added by hand, and the root's import of many, each row through `addPerson`. */
function registerStaffAdds(app: FastifyInstance, deps: Deps) {
  const { now, forClient, signedIn, mustBeRoot, mustCan } = deps;

  /** The codes of the people listed, read the first time a numbered code needs them and kept for the
   * rest of a call, to which each person written is added. */
  type Listed = { codes: string[] | null };

  const codesOf = async (storage: TenantStorage) =>
    (await everyone(storage)).map((person) => person.code);

  /** The code after every code ever given, claimed as a sign-in name. A number is raised in the
   * numbering record, over the tag it was read at, before it is claimed: a number freed by a code
   * change, or lost to a claim that is taken or may be a running add's, is never given again. A
   * record that moved is read again; after `ATTEMPTS` tries the save fails (503). */
  async function claimNumbered(
    storage: TenantStorage,
    numbering: Numbering,
    record: StoredUser,
    personWith: (code: string) => Employee,
    listed: Listed | null,
  ) {
    const key = recordKeys.tenant(storage.tenantId).staffNumbering;
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const held = await numberingOf(storage);
      const last = held.given[numbering.prefix] ?? 0;
      // An add by hand lists the people at every try. An import's call lists them once, at its first
      // numbered row: the numbering record is what keeps a number from being given twice.
      const known = listed ? (listed.codes ??= await codesOf(storage)) : await codesOf(storage);
      const code = nextCode(numbering, [...known, `${numbering.prefix}${last}`]);
      personWith(code);
      const given = {
        ...held.given,
        [numbering.prefix]: Number(code.slice(numbering.prefix.length)),
      };
      if ((await storage.putRecord(key, { given }, held.tag)) === 'moved') continue;
      try {
        await claimSignIn(now, storage, normaliseSignInName(code), record);
        return code;
      } catch (error) {
        // Taken (409) or maybe a running add's (503): the next number may be free.
        if (!(error instanceof HttpError)) throw error;
        // A code taken meanwhile is one the call's list does not hold: the next try lists again.
        if (error.status === 409 && listed) listed.codes = null;
      }
    }
    throw new HttpError(503, 'Service unavailable');
  }

  /** One person added, as the add by hand and each row of the import do it: the checks, the
   * numbering, the sign-in name claimed, then the person written last. With `withPassword` the
   * sign-in gets a first password, shown once; without, the person comes with none. A refusal is
   * an `HttpError`: 400 for a unit or a code that is no good, 409 for a code taken. */
  async function addPerson(
    storage: TenantStorage,
    read: { setup: StaffSetup },
    who: Who,
    body: AddEmployeeRequest,
    withPassword: boolean,
    listed: Listed | null = null,
  ) {
    // Only the root gives a department, a position or a sign-in.
    if (!who.root && (body.departmentId != null || body.positionId != null)) {
      throw new HttpError(403, 'Forbidden');
    }
    // Personal items only from who sees them.
    const viewer = { setup: read.setup, sees: who.permissions['staff.canSeePersonal'] };
    if (body.personal !== undefined && !viewer.sees) throw new HttpError(403, 'Forbidden');
    const kept = keptPerson(body, { extra: {} }, viewer);
    const department = linkTo(read.setup.departments, body.departmentId, 'department');
    const position = linkTo(read.setup.positions, body.positionId, 'position');

    const id = randomUUID();
    const password = withPassword ? madePassword() : null;
    const claim: StoredUser = {
      passwordHash: password ? await hashPassword(password) : null,
      root: false,
      employeeId: id,
      passwordAt: now(),
      generation: randomUUID(),
    };
    /** The person as it will be stored, read by the schema every reader uses before any write, so
     * no record the list cannot read is ever stored. */
    const personWith = (code: string): Employee => {
      const person = employeeSchema.safeParse({
        id,
        code,
        name: body.name,
        department,
        position,
        permissions: {},
        archived: false,
        ...kept,
      });
      if (!person.success) throw new HttpError(400, 'Bad request', { details: 'code' });
      return person.data;
    };
    let person: Employee;
    if (body.code === undefined) {
      const code = await claimNumbered(
        storage,
        staffConfig(read.setup).numbering,
        claim,
        personWith,
        listed,
      );
      person = personWith(code);
    } else {
      const code = normaliseEmployeeCode(body.code);
      person = personWith(code);
      await claimSignIn(now, storage, normaliseSignInName(code), claim);
    }
    // The person is written last: the list finds them as soon as they are there.
    let written: 'saved' | 'moved';
    try {
      written = await storage.putRecord(
        recordKeys.tenant(storage.tenantId).employee(id),
        person,
        null,
      );
    } catch (error) {
      // The write may have landed while its answer was lost: the person is there, or the failure
      // stands. A write that lands after this read leaves the row failed with the person there, and
      // a retry of a row without a code then adds a second person: that window is accepted.
      if (!(await readEmployee(storage, storage.tenantId, id))) throw error;
      written = 'saved';
    }
    if (written === 'moved') {
      throw new CStorageError(412, 'a record already sat under a fresh id');
    }
    listed?.codes?.push(person.code);
    return { person, password };
  }

  app.post(
    ROUTES.employees,
    { ...forClient, config: { audit: 'employee.create' } },
    async (request, reply) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who));
      mustCan(who, 'staff.canCreate');
      const body = parse(addEmployeeRequestSchema, request.body);
      const read = who.setup ?? (await setupDoc(request.storage));
      const { person, password } = await addPerson(request.storage, read, who, body, who.root);
      entry.target(person.id);
      entry.saved(null, person);
      const employee = await docOf(
        request.storage,
        await mustFind(request.storage, person.id),
        await viewerOf(request.storage, who),
      );
      return reply.status(201).send({ employee, password });
    },
  );

  /** The root's import: each row is one add by hand, without a sign-in, one after another so the
   * numbering counts past the row before. A call answers one result per row: a row the add refuses
   * is its result (409 taken, 400 invalid), and a row the system could not answer for (503: a claim
   * that may be a running add's, the store down) is `busy`, to be sent again, and the call goes on.
   * Any other failure is a fault and ends the call as it would any route: the rows before it stay. */
  app.post(
    IMPORT_ROUTE,
    { ...forClient, config: { audit: 'employee.import' } },
    async (request) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who));
      mustBeRoot(who);
      const call = parse(importCallSchema, request.body);
      const read = await setupDoc(request.storage);
      const results: ImportResult[] = [];
      const listed: Listed = { codes: null };
      const added = () => results.flatMap((one) => (one.kind === 'added' ? [one.employee] : []));
      try {
        for (const raw of call.rows) {
          const row = addEmployeeRequestSchema.safeParse(raw);
          if (!row.success) {
            results.push({ kind: 'refused', reason: 'invalid' });
            continue;
          }
          try {
            const { person } = await addPerson(request.storage, read, who, row.data, false, listed);
            results.push({ kind: 'added', employee: person });
          } catch (error) {
            const { status } = replyFor(error);
            const reason = IMPORT_REASONS[status];
            if (!reason) throw error;
            results.push({ kind: 'refused', reason });
          }
        }
      } catch (error) {
        // A fault ends the call and the people before it stay: each is entered, the call's own
        // refusal standing only when none was stored.
        if (added().length > 0) entry.created(added());
        throw error;
      }
      entry.created(added());
      return { results };
    },
  );
}

/** A person changed: saved, archived, restored, given a password, given a new code. */
function registerStaffChanges(app: FastifyInstance, deps: Deps) {
  const { now, forClient, signedIn, mustBeRoot, mustCan } = deps;

  app.put(
    employeeRoutes.one(':id'),
    { ...forClient, config: { audit: 'employee.save' } },
    async (request) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who), paramsOf(request).id);
      mustCan(who, 'staff.canEdit');
      const found = await mustFind(request.storage, idOf(request));
      const body = parse(saveEmployeeRequestSchema, request.body);
      const current = found.employee;
      // Whoever is not the root changes a person's name and `extra` alone: any other change is a 403
      // and writes nothing.
      const sameLayer = (a: Employee['permissions'], b: Employee['permissions']) =>
        PERMISSIONS.every((id) => a[id] === b[id]);
      if (
        !who.root &&
        ((body.departmentId !== undefined &&
          body.departmentId !== (current.department?.id ?? null)) ||
          (body.positionId !== undefined && body.positionId !== (current.position?.id ?? null)) ||
          (body.permissions !== undefined && !sameLayer(body.permissions, current.permissions)))
      ) {
        throw new HttpError(403, 'Forbidden');
      }
      const viewer = await viewerOf(request.storage, who);
      // Personal items are sent only by who sees them.
      if (body.personal !== undefined && !viewer.sees) throw new HttpError(403, 'Forbidden');
      const { setup } = who.root ? await setupDoc(request.storage) : { setup: null };
      const { shortName: _name, personal: _personal, ...base } = current;
      /** A link left as it is keeps the name it was saved with, whether or not its unit remains. */
      const link = (
        kept: Employee['department'],
        units: StaffSetup['departments'] | undefined,
        sent: string | null | undefined,
        kind: string,
      ) =>
        sent === undefined || sent === (kept?.id ?? null) || !units
          ? kept
          : linkTo(units, sent, kind);
      const updated: Employee = {
        ...base,
        name: body.name,
        ...keptPerson(body, current, viewer),
        department: link(current.department, setup?.departments, body.departmentId, 'department'),
        position: link(current.position, setup?.positions, body.positionId, 'position'),
        permissions: who.root && body.permissions ? body.permissions : current.permissions,
      };
      const key = recordKeys.tenant(request.tenantId).employee(current.id);
      if ((await request.storage.putRecord(key, updated, body.version)) === 'moved') {
        throw conflict(await newest(request.storage, current.id, viewer));
      }
      entry.saved(current, updated);
      return await newest(request.storage, current.id, viewer);
    },
  );

  app.post(
    employeeRoutes.archive(':id'),
    { ...forClient, config: { audit: 'employee.archive' } },
    async (request) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who), paramsOf(request).id);
      const viewer = await viewerOf(request.storage, who);
      mustCan(who, 'staff.canDelete');
      const found = await mustFind(request.storage, idOf(request));
      const body = parse(archiveEmployeeRequestSchema, request.body);
      const key = recordKeys.tenant(request.tenantId).employee(found.employee.id);
      if (
        (await request.storage.putRecord(
          key,
          { ...found.employee, archived: true },
          body.version,
        )) === 'moved'
      ) {
        throw conflict(await newest(request.storage, found.employee.id, viewer));
      }
      entry.saved(found.employee, { ...found.employee, archived: true });
      // A fresh generation on their sign-in record, so a session from before cannot wake when they
      // are switched back on; the password stays. None to write for someone with no sign-in record.
      await endSessions(
        request.storage,
        request.tenantId,
        normaliseSignInName(found.employee.code),
        (user) => user.employeeId === found.employee.id,
      );
      return await newest(request.storage, found.employee.id, viewer);
    },
  );

  /** Back on: the flag written off over the version read, and the sessions ended once more; the
   * password and code are as the switch off left them. */
  app.post(
    employeeRoutes.restore(':id'),
    { ...forClient, config: { audit: 'employee.restore' } },
    async (request) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who), paramsOf(request).id);
      const viewer = await viewerOf(request.storage, who);
      mustCan(who, 'staff.canDelete');
      const found = await mustFind(request.storage, idOf(request));
      const body = parse(archiveEmployeeRequestSchema, request.body);
      const key = recordKeys.tenant(request.tenantId).employee(found.employee.id);
      if (
        (await request.storage.putRecord(
          key,
          { ...found.employee, archived: false },
          body.version,
        )) === 'moved'
      ) {
        throw conflict(await newest(request.storage, found.employee.id, viewer));
      }
      entry.saved(found.employee, { ...found.employee, archived: false });
      // The switch off may have written the flag and failed to end the sessions: ended again here, so
      // no handle from before wakes whatever it managed. A person who left holds no live session.
      await endSessions(
        request.storage,
        request.tenantId,
        normaliseSignInName(found.employee.code),
        (user) => user.employeeId === found.employee.id,
      );
      return await newest(request.storage, found.employee.id, viewer);
    },
  );

  /** A person deleted, the root's alone: the one write over the version read sets the flag off and
   * `extra.isDeleted`, the sessions are ended as the lock ends them, and the answer is 204. The record,
   * its history, its code and its email stay; every read and act then answers 404. */
  app.post(
    employeeRoutes.delete(':id'),
    { ...forClient, config: { audit: 'employee.delete' } },
    async (request, reply) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who), paramsOf(request).id);
      mustBeRoot(who);
      const viewer = await viewerOf(request.storage, who);
      const found = await mustFind(request.storage, idOf(request));
      const body = parse(archiveEmployeeRequestSchema, request.body);
      // Read by the schema every reader uses before the write, as the add does: a record the list
      // could not read (an `extra` within a few bytes of its limit) is refused, nothing written.
      const deleted: Employee = parse(employeeSchema, {
        ...found.employee,
        archived: true,
        extra: { ...found.employee.extra, [DELETED_KEY]: true },
      });
      const key = recordKeys.tenant(request.tenantId).employee(found.employee.id);
      if ((await request.storage.putRecord(key, deleted, body.version)) === 'moved') {
        throw conflict(await newest(request.storage, found.employee.id, viewer));
      }
      entry.saved(found.employee, deleted);
      await endSessions(
        request.storage,
        request.tenantId,
        normaliseSignInName(found.employee.code),
        (user) => user.employeeId === found.employee.id,
      );
      return reply.status(204).send();
    },
  );

  app.put(
    employeeRoutes.password(':id'),
    { ...forClient, config: { audit: 'employee.password' } },
    async (request) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who), paramsOf(request).id);
      mustBeRoot(who);
      const found = await mustFind(request.storage, idOf(request));
      const body = parse(setPasswordRequestSchema, request.body);
      const password = body.password ?? madePassword();
      const passwordHash = await hashPassword(password);
      const name = normaliseSignInName(found.employee.code);
      const set = await setSignInPassword(
        request.storage,
        request.tenantId,
        name,
        (user) => user.employeeId === found.employee.id,
        passwordHash,
        now,
      );
      // Another's record, or none: the person check answers 409.
      if (set === 'not owned') throw new HttpError(409, 'Conflict');
      // The act alone: neither the password nor its hash goes in the memo.
      entry.saved(null, null);
      return { password };
    },
  );

  /** A new code: a sign-in record under the new name, holding the password the person has, is
   * claimed first; the person is written with it last, the moment it takes effect; the old record
   * is removed after, so the old code is free again. A person written between the read and the write
   * gives the new name back. A password given before the old record is removed is carried onto
   * the new one. */
  app.put(
    employeeRoutes.code(':id'),
    { ...forClient, config: { audit: 'employee.code' } },
    async (request) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who), paramsOf(request).id);
      const viewer = await viewerOf(request.storage, who);
      mustBeRoot(who);
      const found = await mustFind(request.storage, idOf(request));
      const body = parse(changeCodeRequestSchema, request.body);
      // A person who left keeps their code taken, so it is never freed by a change.
      if (body.version !== found.tag || found.employee.archived) {
        throw conflict(await docOf(request.storage, found, viewer));
      }
      const code = normaliseEmployeeCode(body.code);
      if (code === found.employee.code) {
        request.audit = []; // nothing changed, so nothing is entered
        return await docOf(request.storage, found, viewer);
      }
      const keys = recordKeys.tenant(request.tenantId);
      const oldName = normaliseSignInName(found.employee.code);
      const old = await readSignIn(request.storage, request.tenantId, oldName);
      if (!old || old.user.employeeId !== found.employee.id) throw new HttpError(409, 'Conflict');
      // The code about to be freed counts as given, so a numbered add never gives its number again,
      // whether it was typed or numbered: raised first, since a number burned is harmless.
      const { prefix } = staffConfig((await setupDoc(request.storage)).setup).numbering;
      const freed = new RegExp(`^${prefix}(\\d+)$`).exec(found.employee.code);
      if (freed) await raiseGiven(request.storage, prefix, Number(freed[1]));
      const name = normaliseSignInName(code);
      await claimSignIn(now, request.storage, name, {
        passwordHash: old.user.passwordHash,
        root: false,
        employeeId: found.employee.id,
        passwordAt: now(),
        generation: randomUUID(),
      });
      const saved = await request.storage.putRecord(
        keys.employee(found.employee.id),
        { ...found.employee, code },
        found.tag,
      );
      if (saved === 'moved') {
        const mine = await readSignIn(request.storage, request.tenantId, name);
        if (mine?.user.employeeId === found.employee.id) {
          await request.storage.removeRecord(keys.user(name), mine.tag);
        }
        throw conflict(await newest(request.storage, found.employee.id, viewer));
      }
      entry.saved(found.employee, { ...found.employee, code });
      // The old record is removed over the tag it was read at. If it moved, a password may have been
      // given in between: carry its hash onto the new record under a fresh generation, then try the
      // removal again over the tag just read, a few times at most.
      let seen = old;
      for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
        if ((await request.storage.removeRecord(keys.user(oldName), seen.tag)) === 'removed') {
          return await newest(request.storage, found.employee.id, viewer);
        }
        const again = await readSignIn(request.storage, request.tenantId, oldName);
        // Gone, or taken over by another person: nothing of this person's is left to free.
        if (!again || again.user.employeeId !== found.employee.id) {
          return await newest(request.storage, found.employee.id, viewer);
        }
        // A person who no longer holds the new code has changed again, perhaps back to this old one,
        // whose record is then the claim of that change and not this change's to remove.
        const current = await mustFind(request.storage, found.employee.id);
        if (current.employee.code !== code)
          return await newest(request.storage, found.employee.id, viewer);
        const mine = await readSignIn(request.storage, request.tenantId, name);
        if (mine?.user.employeeId === found.employee.id) {
          // A claim copies the hash, and a password given writes a fresh salted one: a record that
          // holds this change's hash is a change back's claim, which is not this change's to remove.
          if (again.user.passwordHash === mine.user.passwordHash) {
            return await newest(request.storage, found.employee.id, viewer);
          }
          await request.storage.putRecord(
            keys.user(name),
            {
              ...mine.user,
              passwordHash: again.user.passwordHash,
              passwordAt: now(),
              generation: randomUUID(),
            },
            mine.tag,
          );
        }
        seen = again;
      }
      throw new CStorageError(412, 'the old sign-in moved on every attempt to be removed');
    },
  );
}

/** A person's photo, read and replaced. */
function registerStaffPhotos(app: FastifyInstance, deps: Deps) {
  const { forClient, signedIn, mustCan } = deps;

  /** A person's photo as stored, with the version it is at; none yet is `null` and `''`. A record
   * that does not parse is a fault, a 500 naming its kind and never its key. */
  async function photoOf(storage: TenantStorage, id: string): Promise<PhotoReply> {
    const found = await storage.getRecord(recordKeys.tenant(storage.tenantId).employeePhoto(id));
    if (!found) return { photo: null, version: '' };
    const parsed = storedPhotoSchema.safeParse(found.data);
    if (!parsed.success) throw new Error('a photo record does not parse');
    return { photo: parsed.data.photo, version: found.tag };
  }

  /** The photo is the company's only while credo's switch is on: 403 otherwise, as the email's and
   * the QR's routes are. */
  async function mustKeepPhotos(storage: TenantStorage, who: Who) {
    const read = who.setup ?? (await setupDoc(storage));
    if (!staffConfig(read.setup).fields.avatar) throw new HttpError(403, 'Forbidden');
  }

  app.get(employeeRoutes.photo(':id'), forClient, async (request) => {
    const who = await signedIn(request);
    mustCan(who, 'staff.canView');
    await mustKeepPhotos(request.storage, who);
    const found = await mustFind(request.storage, idOf(request));
    return await photoOf(request.storage, found.employee.id);
  });

  app.put(
    employeeRoutes.photo(':id'),
    { ...forClient, config: { audit: 'employee.photo' } },
    async (request) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who), paramsOf(request).id);
      mustCan(who, 'staff.canEdit');
      await mustKeepPhotos(request.storage, who);
      const found = await mustFind(request.storage, idOf(request));
      const body = parse(savePhotoRequestSchema, request.body);
      const key = recordKeys.tenant(request.tenantId).employeePhoto(found.employee.id);
      const stored: StoredPhoto = { photo: body.photo };
      const saved = await request.storage.putRecord(
        key,
        stored,
        body.version === '' ? null : body.version,
      );
      if (saved === 'moved') throw conflict(await photoOf(request.storage, found.employee.id));
      // The act alone: the photo's bytes are never in the memo.
      entry.saved(null, null);
      return await photoOf(request.storage, found.employee.id);
    },
  );
}

/** How a person signs in besides a password: an email, and a QR code. */
function registerStaffSignIns(app: FastifyInstance, deps: Deps) {
  const { now, forClient, signedIn, mustBeRoot } = deps;

  /** Claims an email for a person, before their record holds it. A record already under the email
   * whose person holds it is a taken email (409, with no `current`). One whose person does not hold
   * it is a failed set's, or a running set's while its claim is younger than the longest a call runs
   * (503, as a sign-in claim's), and is taken over with the tag it was read at after that. */
  async function claimEmail(storage: TenantStorage, email: string, employeeId: string) {
    const key = recordKeys.tenant(storage.tenantId).signInEmail(email);
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const record = { employeeId, at: now() };
      if ((await storage.putRecord(key, record, null)) === 'saved') return;
      const held = await readEmailClaim(storage, storage.tenantId, email);
      if (!held) continue;
      const holder = await readEmployee(storage, storage.tenantId, held.claim.employeeId);
      if (holder?.employee.email === email) throw new HttpError(409, 'That email is taken');
      if (now() - held.claim.at <= ADD_MAX_MS) throw new HttpError(503, 'Service unavailable');
      if ((await storage.putRecord(key, record, held.tag)) === 'saved') return;
    }
    throw new CStorageError(412, 'the email record moved on every attempt to be claimed');
  }

  /** Removes an email's record, once, over the tag it was read at, when it was this person's.
   * A `moved` is a new claim of the same email (only a claim writes that record), which is the
   * person's now or another's: it is left alone, never read again and removed. */
  async function dropEmail(
    storage: TenantStorage,
    email: string,
    held: Awaited<ReturnType<typeof readEmailClaim>>,
    employeeId: string,
  ) {
    if (held?.claim.employeeId === employeeId) {
      await storage.removeRecord(recordKeys.tenant(storage.tenantId).signInEmail(email), held.tag);
    }
  }

  /** An email given, changed or taken back: the root's alone, and only while the company has the
   * email sign-in on (403 otherwise). The new email is claimed first, the
   * person is written with it over the tag they were read at, and the old record is removed after, so
   * the old email is free again. A version that moved gives the claim back and answers 409 with the
   * person. No mail is sent whatever the answer. */
  app.put(
    signInRoutes.email(':id'),
    { ...forClient, config: { audit: 'employee.email' } },
    async (request) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who), paramsOf(request).id);
      const viewer = await viewerOf(request.storage, who);
      mustBeRoot(who);
      const found = await mustFind(request.storage, idOf(request));
      if (!staffConfig((await setupDoc(request.storage)).setup).fields.email) {
        throw new HttpError(403, 'Forbidden');
      }
      const body = parse(setEmailRequestSchema, request.body);
      if (body.version !== found.tag) throw conflict(await docOf(request.storage, found, viewer));
      const before = found.employee.email ?? null;
      if (body.email === before) {
        request.audit = []; // nothing changed, so nothing is entered
        return await docOf(request.storage, found, viewer);
      }
      // The old email's record, read before the new one is claimed: it is removed over this tag
      // alone, so a claim of the same email made since (a change back) is never removed.
      const old =
        before === null ? null : await readEmailClaim(request.storage, request.tenantId, before);
      const { email: _kept, ...without } = found.employee;
      const updated: Employee = body.email === null ? without : { ...without, email: body.email };
      if (body.email !== null) await claimEmail(request.storage, body.email, found.employee.id);
      const key = recordKeys.tenant(request.tenantId).employee(found.employee.id);
      if ((await request.storage.putRecord(key, updated, found.tag)) === 'moved') {
        if (body.email !== null) {
          const mine = await readEmailClaim(request.storage, request.tenantId, body.email);
          await dropEmail(request.storage, body.email, mine, found.employee.id);
        }
        throw conflict(await newest(request.storage, found.employee.id, viewer));
      }
      entry.saved(found.employee, updated);
      if (before !== null) await dropEmail(request.storage, before, old, found.employee.id);
      return await newest(request.storage, found.employee.id, viewer);
    },
  );

  /** A QR code for one sign-in, the root's alone and only while the company has the QR sign-in on:
   * 32 random bytes of which only the hash is kept, in the person's one record, replacing the last
   * over the tag it was read at. The secret is in the answer's link and nowhere else. */
  app.post(
    signInRoutes.issueQr(':id'),
    { ...forClient, config: { audit: 'employee.qr' } },
    async (request) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who), paramsOf(request).id);
      mustBeRoot(who);
      const found = await mustFind(request.storage, idOf(request));
      if (!staffConfig((await setupDoc(request.storage)).setup).fields.qr) {
        throw new HttpError(403, 'Forbidden');
      }
      const id = found.employee.id;
      const key = recordKeys.tenant(request.tenantId).signInQr(id);
      const secret = randomBytes(32).toString('base64url');
      const expiresAt = now() + QR_MINUTES * 60_000;
      const record = { hash: await sha256Hex(secret), expiresAt };
      for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
        const last = await readQr(request.storage, request.tenantId, id);
        if ((await request.storage.putRecord(key, record, last ? last.tag : null)) === 'saved') {
          // The act alone: neither the secret nor its hash is in the memo.
          entry.saved(null, null);
          const code = clientCodeSchema.parse(request.headers[CLIENT_HEADER]);
          return { link: qrLink(code, id, secret), expiresAt };
        }
      }
      throw new CStorageError(412, 'the QR record moved on every attempt to be replaced');
    },
  );

  /** The person a root's call names, for their passkeys: the root alone, the person in this company,
   * and the company's switch on (404 where passkeys are off). */
  async function passkeysOf(request: FastifyRequest, who: Who) {
    mustBeRoot(who);
    const found = await mustFind(request.storage, idOf(request));
    if (!staffConfig((await setupDoc(request.storage)).setup).fields.passkey) {
      throw new HttpError(404, 'Not found');
    }
    return found.employee;
  }

  /** How many passkeys a person holds, the root's alone. */
  app.get(
    signInRoutes.employeePasskeys(':id'),
    exempt('a count changes no client’s data', forClient),
    async (request) => {
      const { id } = await passkeysOf(request, await signedIn(request));
      const held = await readOwnPasskeys(request.storage, request.tenantId, id);
      return { count: held?.record.passkeys.length ?? 0 };
    },
  );

  /** Every passkey of a person removed, the root's alone, for a lost phone: the passkeys go first,
   * so a failure after leaves them refused, then the person's sessions end as an archive's do. The
   * root's own session stands; the password stays. */
  app.delete(
    signInRoutes.employeePasskeys(':id'),
    { ...forClient, config: { audit: 'employee.passkeysRemove' } },
    async (request) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who), paramsOf(request).id);
      const person = await passkeysOf(request, who);
      await removeAllOwnPasskeys(request.storage, request.tenantId, person.id);
      entry.saved(null, null);
      await endSessions(
        request.storage,
        request.tenantId,
        normaliseSignInName(person.code),
        (user) => user.employeeId === person.id,
      );
      return { count: 0 };
    },
  );
}
