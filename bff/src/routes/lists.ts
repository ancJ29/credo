import {
  type ActionId,
  type AddCustomerRequest,
  addCustomerRequestSchema,
  type AddProductRequest,
  addProductRequestSchema,
  can,
  type Customer,
  customerAddedAs,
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
  numberIn,
  type Numbering,
  PRODUCT_NUMBERING,
  type PermissionId,
  type Product,
  productAddedAs,
  productRoutes,
  productSchema,
  ROUTES,
  type SaveCustomerRequest,
  saveCustomerRequestSchema,
  type SaveProductRequest,
  saveProductRequestSchema,
  pricesOn,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { entered, pressedAgain } from '../audit';
import { forbidden, HttpError, parse } from '../errors';
import { entryOf, guarded, right, rootOnly, whoOf } from '../guard';
import { newId } from '../ids';
import { counting, mustHoldCode } from '../records/codes';
import { removeLink } from '../records/customer-link';
import { CUSTOMER_LIST, PRODUCT_LIST } from '../records/lists';
import type { TenantStorage } from '../records/records';
import { change, type Doc, mustHold, type Whole, type WholeList, saveOver } from '../records/whole';
import { readSettingOn } from '../records/config';
import { registerListCopy } from './copies';
import { idOf } from './request';

/** What one list is to the routes: where it is kept, how a row is read, how a record is checked, what
 * a save may change. The two lists differ in nothing else. */
type ListKind<
  Record extends { id: string; code: string },
  Save extends { version: string },
  Row extends { id?: string | undefined; code?: string | undefined },
> = {
  copy: 'customers' | 'products';
  list: WholeList<Record>;
  /** What else goes with a record deleted for good. */
  gone?: (storage: TenantStorage, id: string) => Promise<void>;
  /** The actions the list's changes declare in the activity log. */
  audits: { save: ActionId; create: ActionId; import: ActionId; delete: ActionId };
  route: string;
  /** One record's route, `:id` filled in by the caller. */
  one: (id: string) => string;
  importRoute: string;
  /** The list's own rights: to add a record, to change one and to delete one. */
  rights: { create: PermissionId; edit: PermissionId; delete: PermissionId };
  record: z.ZodType<Record>;
  /** A row of an add by hand: the code may be left out, and the page may send the id it made. */
  row: z.ZodType<Row>;
  /** Whether a record holds every value an add by hand sent (`customerAddedAs`): what an add pressed
   * again is answered by. */
  addedAs: (row: Row, record: Record) => boolean;
  /** Whether a row or a save holds what the company's settings ask of it: a product's price while prices are required.
   * None where the kind asks nothing of the settings, and then they are never read. */
  holds?: (value: Row | Save, pricesRequired: boolean) => boolean;
  /** Set where the list holds a price: a product's price is sent to, and may be set by, who holds `prices.canView` alone. */
  priced?: {
    /** Whether a row or a save names a price. */
    named: (value: unknown) => boolean;
  };
  /** A row of an import call: the code is required. */
  importRow: z.ZodType<{ code: string }>;
  /** How a code is made when an add leaves it out. */
  numbering: Numbering;
  /** A save's body: the version read and every value a person may correct, never an id or a
   * code that is not typed. The route parses with this, so the rule on a value lives in the schema and nowhere else. */
  save: z.ZodType<Save>;
  /** The record a save asks for, built on the one read: the body's values over it. */
  apply: (found: Record, body: Save, keepsPrice: boolean) => Record;
};

const CUSTOMERS: ListKind<Customer, SaveCustomerRequest, AddCustomerRequest> = {
  copy: 'customers',
  list: CUSTOMER_LIST,
  audits: {
    save: 'customer.save',
    create: 'customer.create',
    import: 'customer.import',
    delete: 'customer.delete',
  },
  route: ROUTES.customers,
  one: customerRoutes.one,
  importRoute: listImportRoute('customers'),
  rights: {
    create: 'customers.canCreate',
    edit: 'customers.canEdit',
    delete: 'customers.canDelete',
  },
  record: customerSchema,
  // so that the same id added again is not opened by the old link
  gone: removeLink,
  row: addCustomerRequestSchema,
  addedAs: customerAddedAs,
  importRow: importCustomerRowSchema,
  numbering: CUSTOMER_NUMBERING,
  save: saveCustomerRequestSchema,
  apply: (found, body) => ({
    ...found,
    code: body.code === undefined ? found.code : normaliseEmployeeCode(body.code),
    name: body.name,
    extra: body.extra,
  }),
};

const PRODUCTS: ListKind<Product, SaveProductRequest, AddProductRequest> = {
  copy: 'products',
  list: PRODUCT_LIST,
  audits: {
    save: 'product.save',
    create: 'product.create',
    import: 'product.import',
    delete: 'product.delete',
  },
  route: ROUTES.products,
  one: productRoutes.one,
  importRoute: listImportRoute('products'),
  rights: {
    create: 'products.canCreate',
    edit: 'products.canEdit',
    delete: 'products.canDelete',
  },
  record: productSchema,
  row: addProductRequestSchema,
  addedAs: productAddedAs,
  holds: (value, pricesRequired) => !pricesRequired || value.price !== undefined,
  priced: { named: (value) => (value as { price?: unknown } | null)?.price !== undefined },
  importRow: importProductRowSchema,
  numbering: PRODUCT_NUMBERING,
  save: saveProductRequestSchema,
  apply: (found, body, keepsPrice) => ({
    ...found,
    code: body.code === undefined ? found.code : normaliseEmployeeCode(body.code),
    name: body.name,
    unit: body.unit,
    // Who is sent no price keeps the one stored: it is no part of what they could correct.
    price: keepsPrice ? found.price : body.price,
    stocked: body.stocked,
    extra: body.extra,
  }),
};

type Result<Record extends { id: string }> =
  | { kind: 'added'; record: Record }
  /** The id sent is a record the list holds: an add pressed again, and whether it sent what that holds. */
  | { kind: 'again'; found: Doc<Record>; same: boolean }
  | { kind: 'refused'; reason: 'taken' | 'invalid' };

/** The customers' and the products' routes: a list's copy is sent to everybody of the company it is not kept
 * from (`COPY_RIGHTS`), whoever may
 * add, change or delete its records does, and the company's root alone imports into it, checked on the
 * server. A list is one record, and every write to it goes through `change` (`records/whole.ts`). */
export function registerListRoutes(app: FastifyInstance) {
  function registerList<
    Record extends { id: string; code: string },
    Save extends { version: string },
    Row extends { id?: string | undefined; code?: string | undefined },
  >(kind: ListKind<Record, Save, Row>) {
    registerListCopy(app, kind.copy, () => kind.list, { priced: kind.priced !== undefined });

    /** Whether the caller is sent the list's prices, and so may name one; a save's body that names a price from who is not is a 403. An add is never refused for it: a person names a
     * new product's price and nothing stored is overwritten, and the answer to the add withholds it from them. */
    function mustMayNamePrice(request: FastifyRequest, body: unknown) {
      if (!kind.priced || can(whoOf(request), 'prices.canView')) return false;
      if (kind.priced.named(body)) throw forbidden();
      return true;
    }

    /** Rows read as so many adds, one after another, by the import and by a clerk's add alike, against
     * the list in hand: each parsed by `schema` (the import's, whose code is required, or the add's,
     * whose code may be left out), its code capitalised and looked for among the list's and the ones
     * the rows before it took. A code left out is the one after the highest of those and of every
     * number ever given, so a deleted record's is not given again. One result a row, in order. A row
     * that sends an id the list holds is an add pressed again: nothing is drawn or put for it, and its
     * result says whether the record holds what it sent. */
    function added(
      list: Whole<Record>,
      rows: unknown[],
      schema: z.ZodType<{ id?: string | undefined; code?: string | undefined }>,
      pricesRequired: boolean,
    ) {
      const codes = new Set(list.records.map(({ record }) => record.code));
      const { prefix } = kind.numbering;
      let { numbering } = list;
      const results = rows.map((raw): Result<Record> => {
        const row = schema.safeParse(raw);
        // A row the company's settings refuse (no price where one is required) is a row that is not valid.
        if (!row.success || (kind.holds && !kind.holds(row.data as Row, pricesRequired))) {
          return { kind: 'refused', reason: 'invalid' };
        }
        const sent = row.data.id;
        const found = sent && list.records.find(({ record }) => record.id === sent);
        // Only the add by hand's schema holds an id, so the row is its own.
        if (found)
          return { kind: 'again', found, same: kind.addedAs(row.data as Row, found.record) };
        let code = row.data.code && normaliseEmployeeCode(row.data.code);
        if (code === undefined) {
          code = nextCode(kind.numbering, [...codes, `${prefix}${numbering?.[prefix] ?? 0}`]);
          numbering = { ...numbering, [prefix]: numberIn(code, prefix) };
        }
        if (codes.has(code)) return { kind: 'refused', reason: 'taken' };
        codes.add(code);
        return {
          kind: 'added',
          record: kind.record.parse({ ...row.data, id: sent ?? newId(), code }),
        };
      });
      const put = results.flatMap((one) => (one.kind === 'added' ? [one.record] : []));
      return { put, numbering, answer: results };
    }

    /** The root's import: the rows that hold are one write, and each row has its result. A call that is
     * no 200 added none of them, and is sent again whole. */
    app.post(
      kind.importRoute,
      guarded(rootOnly, { audit: kind.audits.import }),
      async (request) => {
        const entry = entryOf(request);
        const { rows } = parse(importCallSchema, request.body);
        const pricesRequired = kind.holds ? await readSettingOn(request.storage, pricesOn) : true;
        const done = await change(request, kind.list, (list) =>
          added(list, rows, kind.importRow, pricesRequired),
        );
        entry.created(done.put.map(({ record }) => record));
        return { results: done.answer };
      },
    );

    /** A clerk's add: whoever may add to the list adds one record as the import adds a row, a price named included. The right is
     * checked before the body is read. A code the list holds is a 409, a body the row rule refuses a
     * 400. */
    app.post(
      kind.route,
      guarded(right(kind.rights.create), { audit: kind.audits.create }),
      async (request) => {
        const entry = entryOf(request);
        const pricesRequired = kind.holds ? await readSettingOn(request.storage, pricesOn) : true;
        const done = await change(request, kind.list, (list) =>
          added(list, [request.body], kind.row, pricesRequired),
        );
        const [result] = done.answer;
        // Pressed again: nothing was written and nothing is entered; what the list holds is answered where
        // it holds what was sent, else it is the 409 that carries it.
        if (result.kind === 'again') {
          return { ...pressedAgain(request, result.found, result.same), copy: done.copy };
        }
        if (result.kind === 'refused') {
          throw result.reason === 'taken'
            ? new HttpError(409, 'Conflict')
            : new HttpError(400, 'Bad request');
        }
        const [doc] = done.put;
        entry.target(doc.record.id);
        entry.saved(null, doc.record);
        return { ...doc, copy: done.copy };
      },
    );

    /** A save over the version read: the values the kind's `apply` takes from the body, the id never, and
     * the code where the body sends one (a body without it keeps the one held). The right is checked before the body is read. A record saved since is a 409 with the
     * record as it is now, or, where it already holds these values, the record as it is with nothing
     * written (`saveOver`); another record's save is no conflict. */
    app.put(
      kind.one(':id'),
      guarded(right(kind.rights.edit), { audit: kind.audits.save, target: ':id' }),
      async (request) => {
        const entry = entryOf(request);
        const id = idOf(request);
        const body = parse(kind.save, request.body);
        const keepsPrice = mustMayNamePrice(request, body);
        if (
          !keepsPrice &&
          kind.holds &&
          !kind.holds(body, await readSettingOn(request.storage, pricesOn))
        ) {
          throw new HttpError(400, 'Bad request');
        }
        const saved = await change(request, kind.list, (list) => {
          const step = saveOver(list, id, body.version, (found) =>
            kind.apply(found, body, keepsPrice),
          );
          if (!step.put) return step;
          // The version has held: the code is judged over the whole list, and the number it frees is counted.
          const was = step.answer.record;
          const [now] = step.put;
          mustHoldCode(
            list.records.map(({ record }) => record),
            was,
            now.code,
          );
          if (now.code === was.code) return step;
          return { ...step, numbering: counting(list.numbering, kind.numbering, was.code) };
        });
        return entered(request, entry, saved);
      },
    );

    /** A delete for good over the version read, the right asked before anything is read: the record
     * goes from the list, its code free again, and the entry keeps it as it was. One gone already is a
     * 404 that carries `RECORD_DELETED`, which the app reads as the end the delete wanted. */
    app.delete(
      kind.one(':id'),
      guarded(right(kind.rights.delete), { audit: kind.audits.delete, target: ':id' }),
      async (request) => {
        const entry = entryOf(request);
        const id = idOf(request);
        const body = parse(deleteRecordRequestSchema, request.body);
        const done = await change(request, kind.list, (list) => {
          const answer = mustHold(list, id, body.version);
          // The number it held is counted, so that it is never given again.
          return {
            out: id,
            numbering: counting(list.numbering, kind.numbering, answer.code),
            answer,
          };
        });
        // the record is deleted: nothing after it fails the delete
        await kind.gone?.(request.storage, id).catch((error: unknown) => {
          request.log.warn({ err: error }, 'what goes with a deleted record could not be removed');
        });
        entry.saved(done.answer, null);
        return { copy: done.copy };
      },
    );
  }

  registerList(CUSTOMERS);
  registerList(PRODUCTS);
}
