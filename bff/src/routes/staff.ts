import {
  type AddEmployeeRequest,
  addEmployeeRequestSchema,
  archiveEmployeeRequestSchema,
  changeCodeRequestSchema,
  type CopyMoved,
  type Employee,
  employeeRoutes,
  IMPORT_ROUTE,
  importCallSchema,
  importPersonRowSchema,
  type ImportResult,
  isDeleted,
  keptPerson,
  normaliseEmployeeCode,
  PERMISSIONS,
  type PhotoReply,
  RECORD_DELETED,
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
import { type Entry, pressedAgain } from '../audit';
import { conflict, HttpError, parse } from '../errors';
import { entryOf, guarded, right, rootOnly, whoOf } from '../guard';
import { mustNotBeOwner } from '../records/owner';
import { parsed, type TenantStorage } from '../records/records';
import { type Deps, idOf, type Who } from './request';
import { groupIsShown } from '../records/settings-shown';
import type { Claim } from '../records/sign-ins';
import { codeTaken } from '../records/codes';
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
import { readSetup, endSessions, setPersonPassword } from '../records/staff-records';

/** The staff routes: each checks who may call it on the server, with the permissions the app
 * resolved from the layers, and the root-only ones by the root flag alone. */
export function registerStaffRoutes(app: FastifyInstance, deps: Pick<Deps, 'now'>) {
  registerStaffSetup(app);
  registerStaffAdds(app, deps);
  registerStaffChanges(app, deps);
  registerStaffPhotos(app);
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

/** Ends the sessions of a person's sign-in, the record under their id. */
export const endSessionsOf = (storage: TenantStorage, person: Employee) =>
  endSessions(storage, person.id);

/** The claim of an email that wrote its record, or the answer where it wrote none. */
export function mustClaim(claim: Claim) {
  if (claim === 'taken') throw new HttpError(409, 'That email is taken');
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
function registerStaffSetup(app: FastifyInstance) {
  app.get(ROUTES.staffSetup, guarded(right('staff.canView')), async (request) => {
    const who = whoOf(request);
    return servedSetup(who.setup ?? (await readSetup(request.storage)));
  });

  app.put(
    ROUTES.staffSetup,
    guarded(rootOnly, { audit: 'staff.setup', target: 'setup' }),
    async (request) => {
      const entry = entryOf(request);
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
function registerStaffAdds(app: FastifyInstance, { now }: Pick<Deps, 'now'>) {
  /** Whoever may add people adds one; the root's comes with a first password, shown once. */
  app.post(
    ROUTES.employees,
    guarded(right('staff.canCreate'), { audit: 'employee.create' }),
    async (request, reply) => {
      const who = whoOf(request);
      const entry = entryOf(request);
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
      // Pressed again: nothing was written and nothing is entered. The person is the answer where they
      // hold what was sent, else a 409 that carries them; one deleted since is gone.
      if (result.kind === 'again') {
        if (isDeleted(result.doc.record)) {
          // a repeat enters nothing, refused or not
          request.audit = [];
          throw new HttpError(404, 'Not found', { details: RECORD_DELETED });
        }
        const employee = await docOf(request.storage, result.doc);
        return reply
          .status(201)
          .send({ employee: pressedAgain(request, employee, result.same), password: null, copy });
      }
      if (result.kind === 'refused') {
        if (result.reason === 'taken') throw codeTaken();
        throw new HttpError(400, 'Bad request');
      }
      entry.target(result.person.id);
      entry.saved(null, put[0].record);
      const { password } = result;
      return reply
        .status(201)
        .send({ employee: await docOf(request.storage, put[0]), password, copy });
    },
  );

  /** The root's import: the rows that hold are one write, without a sign-in, and each row has its
   * result. A call that is no 200 added none of them, and is sent again whole. */
  app.post(IMPORT_ROUTE, guarded(rootOnly, { audit: 'employee.import' }), async (request) => {
    const entry = entryOf(request);
    const call = parse(importCallSchema, request.body);
    const rows = call.rows.map((raw): AddEmployeeRequest | null => {
      const row = importPersonRowSchema.safeParse(raw);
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
        // A row holds no id, so none of them is pressed again.
        one.kind === 'added' ? { kind: 'added', employee: one.person } : (one as ImportResult),
      ),
    };
  });
}

/** A person changed: saved, switched off and back on, deleted, given a password, given a new code. */
function registerStaffChanges(app: FastifyInstance, { now }: Pick<Deps, 'now'>) {
  app.put(
    employeeRoutes.one(':id'),
    guarded(right('staff.canEdit'), { audit: 'employee.save', target: ':id' }),
    async (request) => {
      const who = whoOf(request);
      const entry = entryOf(request);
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
    app.post(
      route,
      guarded(right('staff.canDelete'), { audit, target: ':id' }),
      async (request) => {
        const entry = entryOf(request);
        const id = idOf(request);
        const { version } = parse(archiveEmployeeRequestSchema, request.body);
        if (archived) await mustNotBeOwner(request.storage, id);
        const changed = await changePerson(request, id, version, (found) => ({
          ...found,
          archived,
        }));
        const answer = await answered(request, entry, changed);
        await endSessionsOf(request.storage, changed.was);
        return answer;
      },
    );
  }

  /** A person deleted, the root's alone: their record, its history, its code and its email stay, and
   * every read and act then answers 404. A second delete's 404 carries `RECORD_DELETED`, which the app
   * reads as the end the delete wanted. */
  app.post(
    employeeRoutes.delete(':id'),
    guarded(rootOnly, { audit: 'employee.delete', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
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
    guarded(rootOnly, { audit: 'employee.password', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const id = idOf(request);
      const body = parse(setPasswordRequestSchema, request.body);
      await mustNotBeOwner(request.storage, id);
      const { record: person } = await mustFindPerson(request.storage, id);
      const password = body.password ?? madePassword();
      await setPersonPassword(request.storage, person.id, await hashPassword(password), now);
      // The act alone: neither the password nor its hash goes in the memo.
      entry.saved(null, null);
      return { password };
    },
  );

  /** A new code: the person's list is written with it, in one write, over the version read, the code
   * they had counted as given in the same write; nothing else moves. Their sign-in, their passkeys, their
   * email, their sessions and their invitation hang on their id, so nobody is signed out and no link is
   * closed; the next sign-in takes the new code. A code another person holds, the deleted and the locked
   * too, or `ROOT`, is a 409 marked `CODE_TAKEN` with no person in it. */
  app.put(
    employeeRoutes.code(':id'),
    guarded(rootOnly, { audit: 'employee.code', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const id = idOf(request);
      const body = parse(changeCodeRequestSchema, request.body);
      const { storage } = request;
      const found = await mustFindPerson(storage, id);
      const code = normaliseEmployeeCode(body.code);
      if (code === found.record.code) return await unchanged(request, entry, id);
      // A person who left keeps their code, read only until they are back.
      if (body.version !== found.v || found.record.archived) {
        throw conflict(await docOf(storage, found));
      }
      const { numbering } = staffConfig((await readSetup(storage)).setup);
      const changed = await changePerson(
        request,
        id,
        body.version,
        (held) => ({ ...held, code }),
        numbering,
      );
      return await answered(request, entry, changed);
    },
  );
}

/** A person's photo, read and replaced. */
function registerStaffPhotos(app: FastifyInstance) {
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

  app.get(employeeRoutes.photo(':id'), guarded(right('staff.canView')), async (request) => {
    const who = whoOf(request);
    await mustKeepPhotos(request.storage, who);
    const { record } = await mustFindPerson(request.storage, idOf(request));
    return await photoOf(request.storage, record.id);
  });

  app.put(
    employeeRoutes.photo(':id'),
    guarded(right('staff.canEdit'), { audit: 'employee.photo', target: ':id' }),
    async (request) => {
      const who = whoOf(request);
      const entry = entryOf(request);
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
