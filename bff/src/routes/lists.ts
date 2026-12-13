import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import {
  type ActionId,
  addCustomerRequestSchema,
  addProductRequestSchema,
  ATTEMPTS,
  byCode,
  CStorageError,
  CUSTOMER_NUMBERING,
  customerRoutes,
  customerSchema,
  deleteRecordRequestSchema,
  importCallSchema,
  importCustomerRowSchema,
  importProductRowSchema,
  listImportRoute,
  nextCode,
  normaliseEmployeeCode,
  type Numbering,
  PRODUCT_NUMBERING,
  type PermissionId,
  productRoutes,
  productSchema,
  RECORD_DELETED,
  recordKeys,
  ROUTES,
  saveCustomerRequestSchema,
  saveProductRequestSchema,
  storedNumberingSchema,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { declare, personOf } from '../audit';
import { HttpError, parse, replyFor } from '../errors';
import { listVersionOf } from '../records/copies';
import { removeListRecord } from '../records/lists';
import { recordTools, type TenantStorage } from '../records/records';
import { type CopyDeps, registerCopy } from './copies';
import { type Deps, idOf, paramsOf } from './staff';

/** What one list is to the routes: where its records sit, how a row is read, how a record is
 * checked, what a save may change. The two lists differ in nothing else. */
type ListKind<Record extends { id: string; code: string }, Save extends { version: string }> = {
  /** The list's name in a fault, never a key. */
  name: 'customer' | 'product';
  /** The actions the list's changes declare in the activity log. */
  audits: { save: ActionId; create: ActionId; import: ActionId; delete: ActionId };
  route: string;
  /** One record's route, `:id` filled in by the caller. */
  one: (id: string) => string;
  importRoute: string;
  field: 'customers' | 'products';
  /** The list's own rights: to see it, to add a record, to change one and to delete one. */
  rights: { view: PermissionId; create: PermissionId; edit: PermissionId; delete: PermissionId };
  prefix: (tenantId: string) => string;
  key: (tenantId: string, id: string) => string;
  record: z.ZodType<Record>;
  /** A row of an add by hand: the code may be left out. */
  row: z.ZodType<{ code?: string | undefined }>;
  /** A row of an import call: the code is required. */
  importRow: z.ZodType<{ code: string }>;
  /** How a code is made when an add leaves it out. */
  numbering: Numbering;
  /** A save's body: the version read and every value a person may correct, never an id or a
   * code. The route parses with this, so the rule on a value lives in the schema and nowhere else. */
  save: z.ZodType<Save>;
  /** The record a save asks for, built on the one read: the body's values over it. */
  apply: (found: Record, body: Save) => Record;
};

const CUSTOMERS: ListKind<
  z.infer<typeof customerSchema>,
  z.infer<typeof saveCustomerRequestSchema>
> = {
  name: 'customer',
  audits: {
    save: 'customer.save',
    create: 'customer.create',
    import: 'customer.import',
    delete: 'customer.delete',
  },
  route: ROUTES.customers,
  one: customerRoutes.one,
  importRoute: listImportRoute('customers'),
  field: 'customers',
  rights: {
    view: 'customers.canView',
    create: 'customers.canCreate',
    edit: 'customers.canEdit',
    delete: 'customers.canDelete',
  },
  prefix: (tenantId) => recordKeys.tenant(tenantId).customerPrefix,
  key: (tenantId, id) => recordKeys.tenant(tenantId).customer(id),
  record: customerSchema,
  row: addCustomerRequestSchema,
  importRow: importCustomerRowSchema,
  numbering: CUSTOMER_NUMBERING,
  save: saveCustomerRequestSchema,
  apply: (found, body) => ({ ...found, name: body.name, extra: body.extra }),
};

const PRODUCTS: ListKind<
  z.infer<typeof productSchema>,
  z.infer<typeof saveProductRequestSchema>
> = {
  name: 'product',
  audits: {
    save: 'product.save',
    create: 'product.create',
    import: 'product.import',
    delete: 'product.delete',
  },
  route: ROUTES.products,
  one: productRoutes.one,
  importRoute: listImportRoute('products'),
  field: 'products',
  rights: {
    view: 'products.canView',
    create: 'products.canCreate',
    edit: 'products.canEdit',
    delete: 'products.canDelete',
  },
  prefix: (tenantId) => recordKeys.tenant(tenantId).productPrefix,
  key: (tenantId, id) => recordKeys.tenant(tenantId).product(id),
  record: productSchema,
  row: addProductRequestSchema,
  importRow: importProductRowSchema,
  numbering: PRODUCT_NUMBERING,
  save: saveProductRequestSchema,
  apply: (found, body) => ({
    ...found,
    name: body.name,
    unit: body.unit,
    price: body.price,
    stocked: body.stocked,
    extra: body.extra,
  }),
};

type Result<Record> =
  { kind: 'added'; record: Record } | { kind: 'refused'; reason: 'taken' | 'invalid' | 'busy' };

/** The customers' and the products' routes: whoever may see a list reads it (and its copy, whoever may make or change an order), whoever may add or change its records does, and the company's
 * root alone imports into it, checked on the server. A list is read in code order, never short; an import adds each row as
 * one add, one after another, and answers one result for each row. */
export function registerListRoutes(
  app: FastifyInstance,
  deps: Deps & CopyDeps & { build: string },
) {
  const { forClient, signedIn, mustBeRoot, mustCan } = deps;

  function registerList<
    Record extends { id: string; code: string },
    Save extends { version: string },
  >(kind: ListKind<Record, Save>) {
    /** Every record of the list. Never a short list that looks whole: more than c-storage returns,
     * or a record that does not parse, is a 500 that names the kind and not the key. */
    async function everyone(storage: TenantStorage) {
      const listed = await recordTools(storage).every(
        kind.prefix(storage.tenantId),
        kind.record,
        kind.name,
      );
      return listed.map(({ record }) => record);
    }

    /** One record written once under its fresh id. The write may have landed while its answer was
     * lost: the record is there, or the failure stands. */
    async function write(storage: TenantStorage, record: Record) {
      const key = kind.key(storage.tenantId, record.id);
      let written: 'saved' | 'moved';
      try {
        written = await storage.putRecord(key, record, null);
      } catch (error) {
        if (!(await storage.getRecord(key))) throw error;
        written = 'saved';
      }
      if (written === 'moved') {
        throw new CStorageError(412, 'a record already sat under a fresh id');
      }
    }

    /** The list's copy, each record as its own page reads it (`docOf`, defined below) in code order. */
    registerCopy(
      app,
      deps,
      kind.field,
      [kind.rights.view, 'orders.canCreate', 'orders.canEdit'],
      async (request) => {
        const prefix = kind.prefix(request.storage.tenantId);
        const version = await listVersionOf(request.storage, kind.field, prefix, deps.build);
        return {
          version,
          data: async () => {
            const listed = await recordTools(request.storage).every(prefix, kind.record, kind.name);
            listed.sort((a, b) => byCode(a.record, b.record));
            return {
              [kind.field]: listed.map(({ record, tag }) => docOf({ record, version: tag })),
            };
          },
        };
      },
    );

    app.get(kind.route, forClient, async (request) => {
      mustCan(await signedIn(request), kind.rights.view);
      const records = await everyone(request.storage);
      records.sort(byCode);
      return { [kind.field]: records };
    });

    /** The last number given under the list's prefix, with the tag of the record that holds it. */
    async function givenOf(storage: TenantStorage) {
      const found = await storage.getRecord(recordKeys.tenant(storage.tenantId).listNumbering);
      if (!found) return { given: {} as { [prefix: string]: number }, tag: null };
      const parsed = storedNumberingSchema.safeParse(found.data);
      if (!parsed.success) throw new Error('the numbering record does not parse');
      return { given: parsed.data.given, tag: found.tag };
    }

    /** The code after the highest of the list and of every number ever given, the number raised
     * in the company's numbering record over the tag it was read at before the record is written:
     * two adds at once never get one code, and a deleted record's code is not given again. A
     * record that moved is read again; after `ATTEMPTS` tries the add is a 503. */
    async function numbered(storage: TenantStorage, codes: Set<string>) {
      const { prefix } = kind.numbering;
      for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
        const held = await givenOf(storage);
        const code = nextCode(kind.numbering, [...codes, `${prefix}${held.given[prefix] ?? 0}`]);
        const given = { ...held.given, [prefix]: Number(code.slice(prefix.length)) };
        const saved = await storage.putRecord(
          recordKeys.tenant(storage.tenantId).listNumbering,
          { given },
          held.tag,
        );
        if (saved === 'saved') return code;
      }
      throw new HttpError(503, 'Service unavailable');
    }

    /** One row read as one add, by the import and by a clerk's add alike: the row parsed by
     * `schema` (the import's, whose code is required, or the add's, whose code may be left out and
     * is then made), its code capitalised and searched in `codes`, the record written under a fresh
     * id. A row the add refuses is its result (`invalid`, or `taken` for a code in `codes`); a
     * write the store could not answer for (503) is `busy`; any other failure is thrown. The code
     * joins `codes` once written, or once a write failed 503, for it may have landed with its
     * read-back failed. */
    async function addOne(
      storage: TenantStorage,
      raw: unknown,
      codes: Set<string>,
      schema: z.ZodType<{ code?: string | undefined }>,
    ): Promise<Result<Record>> {
      const row = schema.safeParse(raw);
      if (!row.success) return { kind: 'refused', reason: 'invalid' };
      const typed = row.data.code;
      const code =
        typed === undefined ? await numbered(storage, codes) : normaliseEmployeeCode(typed);
      if (codes.has(code)) return { kind: 'refused', reason: 'taken' };
      const record = kind.record.parse({ ...row.data, id: randomUUID(), code });
      try {
        await write(storage, record);
      } catch (error) {
        if (replyFor(error).status !== 503) throw error;
        codes.add(code);
        return { kind: 'refused', reason: 'busy' };
      }
      codes.add(code);
      return { kind: 'added', record };
    }

    /** The root's import. A row the add refuses is its result (`invalid`, or `taken` for a code in
     * the list or earlier in the call); a row the store could not answer for (503) is `busy`, to be
     * sent again, and the call goes on. Any other failure ends the call as it would any route: the
     * rows before it stay. */
    app.post(
      kind.importRoute,
      { ...forClient, config: { audit: kind.audits.import } },
      async (request) => {
        const who = await signedIn(request);
        const entry = declare(request, personOf(who));
        mustBeRoot(who);
        const call = parse(importCallSchema, request.body);
        // The list is read once a call, and each code written joins it.
        const codes = new Set((await everyone(request.storage)).map((one) => one.code));
        const results: Result<Record>[] = [];
        const added = () => results.flatMap((one) => (one.kind === 'added' ? [one.record] : []));
        try {
          for (const raw of call.rows) {
            results.push(await addOne(request.storage, raw, codes, kind.importRow));
          }
        } catch (error) {
          // A fault ends the call and the rows before it stay: each is entered, the call's own
          // refusal standing only when none was stored.
          if (added().length > 0) entry.created(added());
          throw error;
        }
        entry.created(added());
        return { results };
      },
    );

    /** The record as stored now with its tag, answered as the kind's doc (`{ customer, version }`
     * or `{ product, version }`); none if the company holds none by that id. */
    async function readOne(storage: TenantStorage, id: string) {
      const found = await storage.getRecord(kind.key(storage.tenantId, id));
      if (!found) return null;
      const parsed = kind.record.safeParse(found.data);
      if (!parsed.success) throw new Error(`a ${kind.name} record does not parse`);
      return { record: parsed.data, version: found.tag };
    }
    const docOf = (one: { record: Record; version: string }) => ({
      [kind.name]: one.record,
      version: one.version,
    });

    /** The record as stored now; a 404 when there is none. */
    async function mustRead(storage: TenantStorage, id: string) {
      const one = await readOne(storage, id);
      if (!one) throw new HttpError(404, 'Not found');
      return one;
    }

    /** A clerk's add: whoever may add to the list adds one record by the import's own `addOne`. The
     * permission is checked before the body is read. A code the list holds is a 409 with nothing
     * written, a body the row rule refuses a 400, a store that could not answer a 503; the record
     * written is answered as the kind's doc, with the version it now holds. */
    app.post(
      kind.route,
      { ...forClient, config: { audit: kind.audits.create } },
      async (request) => {
        const who = await signedIn(request);
        const entry = declare(request, personOf(who));
        mustCan(who, kind.rights.create);
        const codes = new Set((await everyone(request.storage)).map((one) => one.code));
        const result = await addOne(request.storage, request.body, codes, kind.row);
        if (result.kind === 'added') {
          entry.target(result.record.id);
          entry.saved(null, result.record);
          return docOf(await mustRead(request.storage, result.record.id));
        }
        if (result.reason === 'taken') throw new HttpError(409, 'Conflict');
        if (result.reason === 'busy') throw new HttpError(503, 'Service unavailable');
        throw new HttpError(400, 'Bad request');
      },
    );

    app.get(kind.one(':id'), forClient, async (request) => {
      mustCan(await signedIn(request), kind.rights.view);
      return docOf(await mustRead(request.storage, idOf(request)));
    });

    /** A save over the version read: the values the kind's `apply` takes from the body, the id and
     * the code never. The permission is checked before the body is read. A write the store did
     * not answer, or a version that moved, is read again once: a record that already holds exactly
     * what was asked is our own write landed and counts as saved; anything else is a genuine
     * conflict, answered 409 with the record as it is now. The version is never skipped. */
    app.put(
      kind.one(':id'),
      { ...forClient, config: { audit: kind.audits.save } },
      async (request) => {
        const who = await signedIn(request);
        const entry = declare(request, personOf(who), paramsOf(request).id);
        mustCan(who, kind.rights.edit);
        const id = idOf(request);
        const body = parse(kind.save, request.body);
        const found = await mustRead(request.storage, id);
        const updated = kind.apply(found.record, body);
        /** Marked at each way the save stands, so the entry reads as a change that landed. */
        const stands = () => entry.saved(found.record, updated);
        let outcome: 'saved' | 'moved';
        try {
          outcome = await request.storage.putRecord(
            kind.key(request.tenantId, id),
            updated,
            body.version,
          );
        } catch (error) {
          // The write may have landed with its answer lost: the record is as asked, or the failure stands.
          const now = await readOne(request.storage, id).catch(() => null);
          // This compare and the `moved` one below hold only while a record's code and id never
          // change: `updated` spreads `found.record`, read now, perhaps after another writer, and
          // overwrites every other field with the body's, so only `id` and `code` come from the read.
          // The day a mutable field (a `changeCode`, an `archived` flag, an order's status) joins a
          // record saved this way, another writer's record could count as our own save: re-think
          // this then.
          if (now && isDeepStrictEqual(now.record, updated)) {
            stands();
            return docOf(now);
          }
          throw error;
        }
        if (outcome === 'saved') {
          stands();
          return docOf(await mustRead(request.storage, id));
        }
        const now = await readOne(request.storage, id);
        if (now && isDeepStrictEqual(now.record, updated)) {
          stands();
          return docOf(now);
        }
        throw new HttpError(409, 'Conflict', { current: now && docOf(now) });
      },
    );

    /** A delete for good over the version read: the right is asked before anything is read, the
     * record found (404), the version compared (a moved one is a 409 with the record as it is now),
     * and the record removed from the store, its code free again. The entry keeps the record as it was.
     * Its own 404s (not there at the first read, gone when a moved version is read again) carry
     * `RECORD_DELETED`, which the app reads as the end the delete wanted. A removal the store did not
     * answer is read once more: the record gone, the delete landed and stands; still there, or not
     * readable, the failure stands. */
    app.delete(
      kind.one(':id'),
      { ...forClient, config: { audit: kind.audits.delete } },
      async (request, reply) => {
        const who = await signedIn(request);
        const entry = declare(request, personOf(who), paramsOf(request).id);
        mustCan(who, kind.rights.delete);
        const id = idOf(request);
        const body = parse(deleteRecordRequestSchema, request.body);
        const found = await readOne(request.storage, id);
        if (!found) throw new HttpError(404, 'Not found', { details: RECORD_DELETED });
        let outcome: 'removed' | 'moved';
        try {
          outcome = await removeListRecord(
            request.storage,
            kind.key(request.tenantId, id),
            body.version,
          );
        } catch (error) {
          // The removal may have landed with its answer lost. A failed read is told from a record gone.
          const gone = await readOne(request.storage, id).then(
            (now) => now === null,
            () => false,
          );
          if (!gone) throw error;
          entry.saved(found.record, null);
          return reply.status(204).send();
        }
        if (outcome === 'moved') {
          const now = await readOne(request.storage, id);
          if (!now) throw new HttpError(404, 'Not found', { details: RECORD_DELETED });
          throw new HttpError(409, 'Conflict', { current: docOf(now) });
        }
        entry.saved(found.record, null);
        return reply.status(204).send();
      },
    );
  }

  registerList(CUSTOMERS);
  registerList(PRODUCTS);
}
