import { randomUUID } from 'node:crypto';
import {
  type AddEmployeeRequest,
  addEmployeeRequestSchema,
  archiveEmployeeRequestSchema,
  ATTEMPTS,
  changeCodeRequestSchema,
  type CopyMoved,
  CStorageError,
  type Employee,
  employeeRoutes,
  IMPORT_ROUTE,
  importCallSchema,
  type ImportResult,
  keptPerson,
  normaliseEmployeeCode,
  normaliseSignInName,
  PERMISSIONS,
  type PhotoReply,
  recordKeys,
  ROUTES,
  type SavedEmployee,
  saveEmployeeRequestSchema,
  savePhotoRequestSchema,
  saveStaffSetupRequestSchema,
  setPasswordRequestSchema,
  staffConfig,
  type StoredPhoto,
  storedPhotoSchema,
  type StaffUnit,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { declare, type Entry, personOf } from '../audit';
import { conflict, HttpError, parse } from '../errors';
import { mustNotBeOwner } from '../records/owner';
import { parsed, type TenantStorage } from '../records/records';
import { type Deps, idOf, paramsOf, type Who } from './request';
import { groupIsShown } from '../records/settings-shown';
import { type Claim, claimSignIn } from '../records/sign-ins';
import { addPeople, linkTo } from '../records/staff-adds';
import {
  type ChangedPerson,
  changePerson,
  deletePerson,
  docOf,
  mustFindPerson,
  type Person,
} from '../records/staff-list';
import { saveSetup, servedSetup } from '../records/staff-setup';
import { hashPassword, madePassword } from '../calling/password';
import { readSetup, endSessions, readSignIn, setSignInPassword } from '../records/staff-records';

/** The staff routes: each checks who may call it on the server, with the permissions the app
 * resolved from the layers, and the root-only ones by the root flag alone. */
export function registerStaffRoutes(app: FastifyInstance, deps: Deps) {
  registerStaffSetup(app, deps);
  registerStaffAdds(app, deps);
  registerStaffChanges(app, deps);
  registerStaffPhotos(app, deps);
}

/** What a change to a person answers: them as they are now, and how the write moved the list. */
const savedOf = async (
  storage: TenantStorage,
  person: Person,
  copy: CopyMoved,
): Promise<SavedEmployee> => ({ ...(await docOf(storage, person)), copy });

/** A change to a person entered and answered. One that wrote nothing (a save pressed again after its
 * answer was lost) enters nothing. */
export async function answered(
  request: FastifyRequest,
  entry: Entry,
  { was, now, copy }: ChangedPerson,
) {
  if (was === now.record) request.audit = [];
  else entry.saved(was, now.record);
  return await savedOf(request.storage, now, copy);
}

/** The answer of a change that asks for what already stands, which writes nothing: the person held is
 * answered with their list as it is. */
export const unchanged = async (request: FastifyRequest, entry: Entry, id: string) =>
  await answered(request, entry, await changePerson(request, id, '', (held) => held));

/** Ends the sessions of a person's sign-in, where the record under their code is theirs. */
export const endSessionsOf = (storage: TenantStorage, person: Employee) =>
  endSessions(storage, normaliseSignInName(person.code), (user) => user.employeeId === person.id);

/** The claim that wrote its record, or the answer where it wrote none. */
export function mustClaim(claim: Claim, what: 'code' | 'email') {
  if (claim === 'taken') throw new HttpError(409, `That ${what} is taken`);
  if (claim === 'busy') throw new HttpError(503, 'Service unavailable');
  return claim;
}

/** Personal items are taken only from who sees them, whatever the app draws. */
function mustSeePersonal(who: Who, body: { personal?: unknown }) {
  const sees = who.permissions['staff.canSeePersonal'];
  if (body.personal !== undefined && !sees) throw new HttpError(403, 'Forbidden');
  return sees;
}

/** The staff setup, its departments and positions: read, and saved. */
function registerStaffSetup(app: FastifyInstance, deps: Deps) {
  const { forClient, signedIn, mustBeRoot, mustCan } = deps;

  app.get(ROUTES.staffSetup, forClient, async (request) => {
    const who = await signedIn(request);
    mustCan(who, 'staff.canView');
    return servedSetup(who.setup ?? (await readSetup(request.storage)));
  });

  app.put(
    ROUTES.staffSetup,
    { ...forClient, config: { audit: 'staff.setup' } },
    async (request) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who), 'setup');
      mustBeRoot(who);
      // The staff setup is the Staff group's: refused while credo does not show the company that group.
      if (!(await groupIsShown(request.storage, 'staff'))) throw new HttpError(403, 'Forbidden');
      const body = parse(saveStaffSetupRequestSchema, request.body);
      const { before, after, served } = await saveSetup(request.storage, body);
      entry.saved(before, after);
      return served;
    },
  );
}

/** A person added by hand, and the root's import of many, each row as one add (`addPeople`). */
function registerStaffAdds(app: FastifyInstance, deps: Deps) {
  const { now, forClient, signedIn, mustBeRoot, mustCan } = deps;

  /** Whoever may add people adds one; the root's comes with a first password, shown once. */
  app.post(
    ROUTES.employees,
    { ...forClient, config: { audit: 'employee.create' } },
    async (request, reply) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who));
      mustCan(who, 'staff.canCreate');
      const body = parse(addEmployeeRequestSchema, request.body);
      // Only the root gives a department, a position or a sign-in.
      if (!who.root && (body.departmentId != null || body.positionId != null)) {
        throw new HttpError(403, 'Forbidden');
      }
      const sees = mustSeePersonal(who, body);
      const { setup } = who.setup ?? (await readSetup(request.storage));
      const { results, put, copy } = await addPeople(request, [body], {
        setup,
        now,
        sees,
        withPassword: who.root,
      });
      const [result] = results;
      if (result.kind === 'refused') {
        if (result.reason !== 'invalid') mustClaim(result.reason, 'code');
        throw new HttpError(400, 'Bad request');
      }
      entry.target(result.person.id);
      entry.saved(null, result.person);
      const { password } = result;
      return reply
        .status(201)
        .send({ employee: await docOf(request.storage, put[0]), password, copy });
    },
  );

  /** The root's import: the rows that hold are one write, without a sign-in, and each row has its
   * result. A call that is no 200 added none of them, and is sent again whole. */
  app.post(
    IMPORT_ROUTE,
    { ...forClient, config: { audit: 'employee.import' } },
    async (request) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who));
      mustBeRoot(who);
      const call = parse(importCallSchema, request.body);
      const rows = call.rows.map((raw): AddEmployeeRequest | null => {
        const row = addEmployeeRequestSchema.safeParse(raw);
        return row.success ? row.data : null;
      });
      const { setup } = await readSetup(request.storage);
      const { results, put } = await addPeople(request, rows, {
        setup,
        now,
        sees: true,
        withPassword: false,
      });
      entry.created(put.map(({ record }) => record));
      return {
        results: results.map((one): ImportResult =>
          one.kind === 'added' ? { kind: 'added', employee: one.person } : one,
        ),
      };
    },
  );
}

/** A person changed: saved, switched off and back on, deleted, given a password, given a new code. */
function registerStaffChanges(app: FastifyInstance, deps: Deps) {
  const { now, forClient, signedIn, mustBeRoot, mustCan } = deps;

  app.put(
    employeeRoutes.one(':id'),
    { ...forClient, config: { audit: 'employee.save' } },
    async (request) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who), paramsOf(request).id);
      mustCan(who, 'staff.canEdit');
      const id = idOf(request);
      const body = parse(saveEmployeeRequestSchema, request.body);
      const sees = mustSeePersonal(who, body);
      const { setup } = who.setup ?? (await readSetup(request.storage));
      /** A link left as it is keeps the name it was saved with, whether or not its unit remains. */
      const link = (
        kept: Employee['department'],
        units: readonly StaffUnit[],
        sent: string | null | undefined,
      ) => {
        if (sent === undefined || sent === (kept?.id ?? null)) return kept;
        // Whoever is not the root changes a person's details alone.
        if (!who.root) throw new HttpError(403, 'Forbidden');
        const linked = linkTo(units, sent);
        if (linked === undefined) {
          throw new HttpError(400, 'Bad request', { details: 'no such department or position' });
        }
        return linked;
      };
      const layer = ({ permissions: held }: Employee) => {
        const sent = body.permissions;
        if (sent === undefined || PERMISSIONS.every((right) => sent[right] === held[right])) {
          return held;
        }
        if (!who.root) throw new HttpError(403, 'Forbidden');
        return sent;
      };
      const changed = await changePerson(request, id, body.version, (found) => {
        const { shortName: _name, personal: _personal, ...base } = found;
        return {
          ...base,
          name: body.name,
          ...keptPerson(body, found, { setup, sees }),
          department: link(found.department, setup.departments, body.departmentId),
          position: link(found.position, setup.positions, body.positionId),
          permissions: layer(found),
        };
      });
      return await answered(request, entry, changed);
    },
  );

  /** A person switched off or back on: the flag written over the version read, then a fresh generation
   * on their sign-in record, so that no session from before the switch off wakes after it, whichever of
   * the two managed to end them. The password and the code are left as they are. */
  for (const { route, audit, archived } of [
    { route: employeeRoutes.archive(':id'), audit: 'employee.archive', archived: true },
    { route: employeeRoutes.restore(':id'), audit: 'employee.restore', archived: false },
  ] as const) {
    app.post(route, { ...forClient, config: { audit } }, async (request) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who), paramsOf(request).id);
      mustCan(who, 'staff.canDelete');
      const id = idOf(request);
      const { version } = parse(archiveEmployeeRequestSchema, request.body);
      if (archived) await mustNotBeOwner(request.storage, id);
      const changed = await changePerson(request, id, version, (found) => ({ ...found, archived }));
      const answer = await answered(request, entry, changed);
      await endSessionsOf(request.storage, changed.was);
      return answer;
    });
  }

  /** A person deleted, the root's alone: their record, its history, its code and its email stay, and
   * every read and act then answers 404. A second delete's 404 carries `RECORD_DELETED`, which the app
   * reads as the end the delete wanted. */
  app.post(
    employeeRoutes.delete(':id'),
    { ...forClient, config: { audit: 'employee.delete' } },
    async (request) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who), paramsOf(request).id);
      mustBeRoot(who);
      const id = idOf(request);
      const { version } = parse(archiveEmployeeRequestSchema, request.body);
      await mustNotBeOwner(request.storage, id);
      const { was, now: deleted, copy } = await deletePerson(request, id, version);
      entry.saved(was, deleted.record);
      await endSessionsOf(request.storage, was);
      return { copy };
    },
  );

  app.put(
    employeeRoutes.password(':id'),
    { ...forClient, config: { audit: 'employee.password' } },
    async (request) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who), paramsOf(request).id);
      mustBeRoot(who);
      const id = idOf(request);
      const body = parse(setPasswordRequestSchema, request.body);
      await mustNotBeOwner(request.storage, id);
      const { record: person } = await mustFindPerson(request.storage, id);
      const password = body.password ?? madePassword();
      const set = await setSignInPassword(
        request.storage,
        normaliseSignInName(person.code),
        (user) => user.employeeId === id,
        await hashPassword(password),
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
   * claimed first; the person is written with it last, the moment it takes effect, the code they had
   * counted as given in the same write; the old record is removed after, so the old code is free again.
   * A refusal of the write gives the new name back. */
  app.put(
    employeeRoutes.code(':id'),
    { ...forClient, config: { audit: 'employee.code' } },
    async (request) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who), paramsOf(request).id);
      mustBeRoot(who);
      const id = idOf(request);
      const body = parse(changeCodeRequestSchema, request.body);
      const { storage } = request;
      const keys = recordKeys.tenant(request.tenantId);
      const found = await mustFindPerson(storage, id);
      const code = normaliseEmployeeCode(body.code);
      if (code === found.record.code) return await unchanged(request, entry, id);
      // A person who left keeps their code taken, so it is never freed by a change.
      if (body.version !== found.v || found.record.archived) {
        throw conflict(await docOf(storage, found));
      }
      const oldName = normaliseSignInName(found.record.code);
      const old = await readSignIn(storage, oldName);
      if (old?.user.employeeId !== id) throw new HttpError(409, 'Conflict');
      const name = normaliseSignInName(code);
      const claim = await claimSignIn(
        storage,
        name,
        { ...old.user, passwordAt: now(), generation: randomUUID() },
        now,
      );
      const { tag } = mustClaim(claim, 'code');
      const { numbering } = staffConfig((await readSetup(storage)).setup);
      const changed = await changePerson(
        request,
        id,
        body.version,
        (held) => ({ ...held, code }),
        numbering,
      ).catch(async (error: unknown) => {
        if (error instanceof HttpError) await storage.removeRecord(keys.user(name), tag);
        throw error;
      });
      entry.saved(changed.was, changed.now.record);
      await freeOldName(storage, { id, code }, oldName, old, now);
      return await savedOf(storage, changed.now, changed.copy);
    },
  );
}

/** The sign-in record of the code a person no longer has, removed over the tag it was read at. If it
 * moved, a password may have been given in between: its hash is carried onto the new code's record under
 * a fresh generation, then the removal is tried again over the tag just read, a few times at most. */
async function freeOldName(
  storage: TenantStorage,
  { id, code }: Pick<Employee, 'id' | 'code'>,
  oldName: string,
  old: NonNullable<Awaited<ReturnType<typeof readSignIn>>>,
  now: () => number,
) {
  const keys = recordKeys.tenant(storage.tenantId);
  const name = normaliseSignInName(code);
  let seen = old;
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    if ((await storage.removeRecord(keys.user(oldName), seen.tag)) === 'removed') return;
    const again = await readSignIn(storage, oldName);
    // Gone, or taken over by another person: nothing of this person's is left to free.
    if (again?.user.employeeId !== id) return;
    // A person who no longer holds the new code has changed again, perhaps back to this old one,
    // whose record is then the claim of that change and not this change's to remove.
    if ((await mustFindPerson(storage, id)).record.code !== code) return;
    const mine = await readSignIn(storage, name);
    if (mine?.user.employeeId === id) {
      // A claim copies the hash, and a password given writes a fresh salted one: a record that
      // holds this change's hash is a change back's claim, which is not this change's to remove.
      if (again.user.passwordHash === mine.user.passwordHash) return;
      await storage.putRecord(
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
}

/** A person's photo, read and replaced. */
function registerStaffPhotos(app: FastifyInstance, deps: Deps) {
  const { forClient, signedIn, mustCan } = deps;

  /** A person's photo as stored, with the version it is at; none yet is `null` and `''`. A record
   * that does not parse is a fault, a 500 naming its kind and never its key. */
  async function photoOf(storage: TenantStorage, id: string): Promise<PhotoReply> {
    const found = await storage.getRecord(recordKeys.tenant(storage.tenantId).employeePhoto(id));
    if (!found) return { photo: null, version: '' };
    return { photo: parsed(storedPhotoSchema, 'a photo', found).photo, version: found.tag };
  }

  /** The photo is the company's only while credo's switch is on: 403 otherwise, as the email's and
   * the QR's routes are. */
  async function mustKeepPhotos(storage: TenantStorage, who: Who) {
    const read = who.setup ?? (await readSetup(storage));
    if (!staffConfig(read.setup).fields.avatar) throw new HttpError(403, 'Forbidden');
  }

  app.get(employeeRoutes.photo(':id'), forClient, async (request) => {
    const who = await signedIn(request);
    mustCan(who, 'staff.canView');
    await mustKeepPhotos(request.storage, who);
    const { record } = await mustFindPerson(request.storage, idOf(request));
    return await photoOf(request.storage, record.id);
  });

  app.put(
    employeeRoutes.photo(':id'),
    { ...forClient, config: { audit: 'employee.photo' } },
    async (request) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who), paramsOf(request).id);
      mustCan(who, 'staff.canEdit');
      const body = parse(savePhotoRequestSchema, request.body);
      await mustKeepPhotos(request.storage, who);
      const { record } = await mustFindPerson(request.storage, idOf(request));
      const key = recordKeys.tenant(request.tenantId).employeePhoto(record.id);
      const stored: StoredPhoto = { photo: body.photo };
      const saved = await request.storage.putRecord(
        key,
        stored,
        body.version === '' ? null : body.version,
      );
      if (saved === 'moved') throw conflict(await photoOf(request.storage, record.id));
      // The act alone: the photo's bytes are never in the memo.
      entry.saved(null, null);
      return await photoOf(request.storage, record.id);
    },
  );
}
