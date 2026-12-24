import { mkdtemp, rm, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { buildApp } from '@credo/bff';
import { ROOT_NAME } from '@credo/bff/clients';
import { tenantStorage } from '@credo/bff/company-copy';
import { newId } from '@credo/bff/ids';
import { createSessions } from '@credo/bff/sessions';
import { buildAudit, buildCStorage } from '@credo/bff/tests/build';
import {
  addDays,
  AUTH_HEADER,
  CLIENT_HEADER,
  COPIES_ROUTE,
  type CopiesReply,
  type CopyName,
  copyRoute,
  type CreateClientReply,
  DEVICE_HEADER,
  IMPORT_CALL_ROWS,
  dayCopy,
  FRONT_DOOR_HEADER,
  type HeldCopies,
  type ImportCustomerRow,
  type ImportCustomersReply,
  type ImportProductRow,
  type ImportProductsReply,
  listImportRoute,
  newFiledId,
  ORDER_LIST_DAYS,
  type OrdersCopy,
  type ProductDoc,
  productRoutes,
  type ProductsCopy,
  productsCopySchema,
  ROUTES,
  type FirstSaveOrderRequest,
  type SaveProductRequest,
  SEED_DEVICE,
  type SessionReply,
  recordKeys,
  storedClientSchema,
  storedUserSchema,
  vietnamDay,
} from '@credo/shared';
import { atMinute } from './demo/days';
import { newKey } from './local-store';
import { sealedFetch } from './ridge-seal';
import { FORGETTING_SINK } from './running/photo-store';
import { freePort, startProcess, waitUntilUp } from './running/processes';
import { bffEnvironment, listening, type RunningStack, withStack } from './stack';

const USAGE = 'usage: pnpm measure (it takes no argument)';
const BFF_ENTRY = fileURLToPath(new URL('../../bff/src/main.ts', import.meta.url));
/** The run ends by itself after this long, whatever it is doing. */
const LIMIT_MS = 15 * 60_000;
/** How many times a measure is taken where taking it again changes nothing; the middle one is printed. */
const TIMES = 5;

const COMPANY = { code: 'measure', name: 'Công ty đo', ownerName: 'Người đo' };
const DEVICE = 'device-measure';

/** What the company holds when it is measured, and how many products the measured import adds. */
export type Size = {
  products: number;
  customers: number;
  days: number;
  ordersADay: number;
  imported: number;
};
const FULL: Size = { products: 10_000, customers: 1_000, days: 26, ordersADay: 200, imported: 500 };

/** One line of the table; what a measure does not have is null. */
type Row = {
  name: string;
  calls: number | null;
  writes: number | null;
  bytes: number | null;
  ms: number;
  written: number | null;
};

/** What the two rows of a check are, under the table. */
const WAYS = `The old way is one GET /api/copies/<list>?version=<held> for each copy held, each answered "no change"; the new way is one POST ${COPIES_ROUTE} for all of them.`;

function must(held: boolean, message: string): asserts held {
  if (!held) throw new Error(message);
}

const numbered = (value: number) => Math.round(value).toLocaleString('en-US');
const clock = (at: number) => new Date(at).toTimeString().slice(0, 8);

const productRow = (n: number): ImportProductRow => ({
  code: `SP-${String(n).padStart(5, '0')}`,
  name: `Xi măng bao loại số ${n}`,
  unit: 'bao',
  price: 50_000 + (n % 500) * 1_000,
  stocked: n % 2 === 0,
  extra: {},
});
const customerRow = (n: number): ImportCustomerRow => ({
  code: `KH-${String(n).padStart(4, '0')}`,
  name: `Cửa hàng vật liệu số ${n}`,
  extra: { phone: `09${String(n).padStart(8, '0')}`, address: `${n} Trần Phú` },
});
const rowsOf = <T>(from: number, count: number, row: (n: number) => T) =>
  Array.from({ length: count }, (_, at) => row(from + at));

/** The headers a hop sets for itself. */
const OWN_HEADERS = new Set(['host', 'connection', 'content-length']);

/**
 * A hop the measured BFF reaches c-storage through, which counts the calls that pass and, among them,
 * the records written or removed. A call it cannot pass on is cut, as c-storage's own silence would be.
 */
export function countingHop(target: string) {
  const count = { calls: 0, writes: 0 };
  const server = createServer((request, response) => {
    const url = String(request.url);
    count.calls += 1;
    if (request.method !== 'GET' && url.startsWith('/api/records/')) count.writes += 1;
    const passOn = async () => {
      const chunks: Buffer[] = [];
      for await (const chunk of request) chunks.push(chunk as Buffer);
      const answer = await fetch(`${target}${url}`, {
        method: request.method,
        headers: Object.entries(request.headers)
          .filter(([name]) => !OWN_HEADERS.has(name))
          .map(([name, value]) => [name, String(value)]),
        body: chunks.length > 0 ? Buffer.concat(chunks) : null,
      });
      response.writeHead(answer.status, { 'content-type': 'application/json' });
      response.end(Buffer.from(await answer.arrayBuffer()));
    };
    passOn().catch(() => response.destroy());
  });
  return { count, server };
}

/** The app at one address, each call sealed as a page sends it. `taken` is the bytes of every answer
 * so far, as they came over the wire. A call refused ends the run, and so does `stop`. */
function appAt(address: string, door: [string, string][], stop: AbortSignal) {
  const taken = { bytes: 0 };
  const send: typeof fetch = async (input, init) => {
    const reply = await fetch(input, init);
    const body = await reply.arrayBuffer();
    taken.bytes += body.byteLength;
    return new Response(body, { status: reply.status });
  };
  /** `T` is the reply's type in shared: nothing is checked here, so the schema's check is measured once, cold. */
  const call = async <T>(
    who: [string, string][],
    method: string,
    path: string,
    body?: unknown,
  ): Promise<T> => {
    const sent = body === undefined ? '' : JSON.stringify(body);
    const answer = await sealedFetch(send, address, method, path, sent, [...door, ...who], stop);
    must(answer !== null, `${method} ${path}: the answer did not open`);
    must(
      answer.status < 300,
      `${method} ${path} was refused with ${answer.status}: ${answer.text}`,
    );
    return JSON.parse(answer.text) as T;
  };
  return { taken, call };
}
type Call = <T>(method: string, path: string, body?: unknown) => Promise<T>;

/** Rows imported as the app's import page sends them, a call's rows at a time; answers their ids. */
async function importRows(
  call: Call,
  list: 'customers' | 'products',
  rows: unknown[],
  say: (doing: string) => void,
) {
  const ids: string[] = [];
  for (let at = 0; at < rows.length; at += IMPORT_CALL_ROWS) {
    say(`importing the ${list}: ${numbered(at)} of ${numbered(rows.length)}`);
    const { results } = await call<ImportCustomersReply | ImportProductsReply>(
      'POST',
      listImportRoute(list),
      { rows: rows.slice(at, at + IMPORT_CALL_ROWS) },
    );
    for (const one of results) {
      must(one.kind === 'added', `a row of the ${list} was not added`);
      ids.push(one.record.id);
    }
  }
  return ids;
}

/** The company filled through the app's own routes: the two imports, then each day's orders one by
 * one, as drafts of one to three lines. `days` are the days, the last of them today. The imports go to the
 * stack's BFF; the orders of past days go through `addOrder`, the BFF's own code in this process with its
 * clock handed to the day, since a BFF at the real time refuses an id made on a day more than one from its
 * own (a wrong date on a device), as the demo's fill and the generator do. */
async function fill(
  call: Call,
  addOrder: (day: string, body: object) => Promise<void>,
  size: Size,
  days: string[],
  say: (doing: string) => void,
) {
  const products = await importRows(call, 'products', rowsOf(1, size.products, productRow), say);
  const customers = await importRows(
    call,
    'customers',
    rowsOf(1, size.customers, customerRow),
    say,
  );
  const orders = days.flatMap((day) => rowsOf(0, size.ordersADay, (n) => ({ day, n })));
  for (const [at, { day, n }] of orders.entries()) {
    say(`adding the orders: ${numbered(at)} of ${numbered(orders.length)}`);
    await addOrder(day, {
      id: newFiledId('orders', day, newId()),
      customerId: customers[at % customers.length],
      lines: rowsOf(at * 7, 1 + (n % 3), (line) => ({
        productId: products[line % products.length],
        quantity: 1 + (line % 20),
      })),
      extra: {},
    } satisfies FirstSaveOrderRequest);
  }
}

/** The order adds of the measured company: its BFF's code in this process, over the stack's c-storage, signed
 * in as its root by a session issued at the day's noon (Vietnam), the clock being the day's. Each call is as
 * the app sends it; one refused ends the run, naming the status. */
async function ordersAdder(stack: RunningStack) {
  const index = storedClientSchema.parse(
    (await stack.storage.getRecord(recordKeys.client(COMPANY.code)))!.data,
  );
  // The back end's own code in this process: no operator signs in, so no passkey is ever checked
  // against this address or challenge signed under this key. No password is read, made or shown.
  let clock = 0;
  const now = () => clock;
  const app = buildApp({
    storage: stack.storage,
    now,
    origin: 'http://localhost',
    serviceKey: 'the measure',
    photoStore: FORGETTING_SINK.store,
    logger: false,
  });
  const company = tenantStorage(stack.storage, index.id);
  const sessions = createSessions({
    storage: company,
    now,
    keyOf: recordKeys.tenant(index.id).session,
  });
  let authId = '';
  let open: string | null = null;
  return {
    add: async (day: string, body: object) => {
      if (open !== day) {
        clock = atMinute(day, 12 * 60);
        const root = storedUserSchema.parse(
          (await company.getRecord(recordKeys.tenant(index.id).user(ROOT_NAME)))!.data,
        );
        authId = (await sessions.issue(DEVICE, ROOT_NAME, root.generation)).authId;
        open = day;
      }
      const reply = await app.inject({
        method: 'POST',
        url: ROUTES.orders,
        headers: { [CLIENT_HEADER]: COMPANY.code, [DEVICE_HEADER]: DEVICE, [AUTH_HEADER]: authId },
        payload: body,
      });
      must(
        reply.statusCode < 300,
        `POST ${ROUTES.orders} was refused with ${reply.statusCode}: ${reply.body}`,
      );
    },
    close: () => sessions.end(authId),
  };
}

/** The middle of the runs by their time; their other numbers are the same each time. */
async function middleOf(one: () => Promise<Row>) {
  const runs: Row[] = [];
  for (let at = 0; at < TIMES; at += 1) runs.push(await one());
  return runs.sort((a, b) => a.ms - b.ms)[Math.floor(TIMES / 2)];
}

/**
 * The stack's company made and filled, then measured through a BFF started for it, so nothing that
 * BFF may hold of a list is there at the first read; it stands behind the counting hop, on the same
 * c-storage. Each route is called by the name the app calls it by, in one place here.
 */
async function measureOn(
  stack: RunningStack,
  size: Size,
  stop: AbortSignal,
  say: (doing: string) => void,
): Promise<Row[]> {
  const front = appAt(stack.url, [], stop);
  say('making the company');
  const { rootName, password } = await front.call<CreateClientReply>(
    [
      [AUTH_HEADER, stack.operatorHandle],
      [DEVICE_HEADER, SEED_DEVICE],
    ],
    'POST',
    ROUTES.operatorClients,
    COMPANY,
  );
  const device: [string, string][] = [
    [CLIENT_HEADER, COMPANY.code],
    [DEVICE_HEADER, DEVICE],
  ];
  const { authId } = await front.call<SessionReply>(device, 'POST', ROUTES.signIn, {
    name: rootName,
    password,
  });
  const who: [string, string][] = [...device, [AUTH_HEADER, authId]];
  const today = vietnamDay(Date.now());
  const days = rowsOf(1 - size.days, size.days, (n) => addDays(today, n));
  const orders = await ordersAdder(stack);
  try {
    await fill((...asked) => front.call(who, ...asked), orders.add, size, days, say);
  } finally {
    await orders.close();
  }

  say('starting the back end that is measured');
  const { storage, audit } = stack.activityTarget;
  const hop = countingHop(storage.baseUrl);
  const { port: hopPort } = await listening(hop.server);
  const port = await freePort();
  const url = `http://127.0.0.1:${port}`;
  const doorKey = newKey();
  const bff = await startProcess(
    process.execPath,
    ['--import', import.meta.resolve('tsx'), BFF_ENTRY],
    {
      env: bffEnvironment({
        port,
        cStorageUrl: `http://127.0.0.1:${hopPort}`,
        internalAccessKey: storage.internalAccessKey,
        service: { code: storage.serviceCode, accessKey: storage.accessKey },
        audit,
        appOrigin: stack.url,
        frontDoorKey: doorKey,
        bodyEncoding: 'on',
      }),
      logFile: join(stack.dataDir, 'bff-measured.log'),
    },
  );
  try {
    const door: [string, string][] = [[FRONT_DOOR_HEADER, doorKey]];
    await waitUntilUp(
      `${url}${ROUTES.manifest}/${COMPANY.code}`,
      bff,
      'the measured BFF',
      undefined,
      Object.fromEntries(door),
    );
    const app = appAt(url, door, stop);
    const call: Call = (...asked) => app.call(who, ...asked);
    /** One act with what it cost. */
    const cost = async (name: string, act: () => Promise<unknown>): Promise<Row> => {
      const before = { ...hop.count, ...app.taken };
      const began = performance.now();
      await act();
      return {
        name,
        calls: hop.count.calls - before.calls,
        writes: hop.count.writes - before.writes,
        bytes: app.taken.bytes - before.bytes,
        ms: performance.now() - began,
        written: null,
      };
    };

    say('measuring');
    const listed = numbered(size.products);
    // The same route on the other list, so the first read below does not pay for a process just started.
    for (let at = 0; at < TIMES; at += 1) await call('GET', copyRoute('customers'));

    let copy!: Extract<ProductsCopy, { changed: true }>;
    const first = await cost(`First read of ${listed} products`, async () => {
      copy = await call('GET', copyRoute('products'));
    });
    const held = copy.data.records;
    must(held.length === size.products, `the copy holds ${held.length} products`);

    /** A check of copies that stand where they are held, taken both ways (`WAYS`): a call for each copy, as
     * every check once was, and the app's one call for them all. */
    const unchanged = async (name: string, copies: HeldCopies) => {
      const old = await middleOf(() =>
        cost(`${name}, the old way`, async () => {
          const replies = await Promise.all(
            Object.entries(copies).map(([one, version]) =>
              call<{ changed: boolean }>('GET', `${copyRoute(one as CopyName)}?version=${version}`),
            ),
          );
          must(!replies.some(({ changed }) => changed), `${name}: a copy was read whole`);
        }),
      );
      const now = await middleOf(() =>
        cost(`${name}, the new way`, async () => {
          const { moved, failed } = await call<CopiesReply>('POST', COPIES_ROUTE, { held: copies });
          must(Object.keys(moved).length + failed.length === 0, `${name}: a copy was read whole`);
        }),
      );
      return [old, now];
    };
    const check = await unchanged('A check that finds no change', { products: copy.version });

    /** The check a browser makes of a kept copy, on this machine's Node. */
    const checked = (name: string): Promise<Row> => {
      const began = performance.now();
      productsCopySchema.parse(copy);
      const ms = performance.now() - began;
      return Promise.resolve({ name, calls: null, writes: null, bytes: null, ms, written: null });
    };
    const cold = await checked(`The schema check of the ${listed} products' copy, the first time`);
    const steady = await middleOf(() => checked('The same check again'));

    // c-storage writes through the log beside its file: emptied before a save, the log's size after it
    // is what the save wrote. c-storage keeps its own connection, so closing this one removes nothing.
    const file = join(stack.dataDir, 'records.db');
    let doc: ProductDoc = held[0];
    const saved = await middleOf(async () => {
      const database = new DatabaseSync(file);
      database.exec('PRAGMA wal_checkpoint(TRUNCATE)');
      database.close();
      const { id, code: _code, schemaVersion: _form, ...values } = doc.record;
      const row = await cost('One product saved', async () => {
        doc = await call('PUT', productRoutes.one(id), {
          ...values,
          price: values.price! + 1,
          version: doc.v,
        } satisfies SaveProductRequest);
      });
      return { ...row, written: (await stat(`${file}-wal`)).size };
    });

    const more = rowsOf(size.products + 1, size.imported, productRow);
    const imported = await cost(`An import of ${numbered(size.imported)} products`, () =>
      importRows(call, 'products', more, say),
    );

    // The week's page holds a copy of each day.
    const week: HeldCopies = {};
    for (let back = 0; back < ORDER_LIST_DAYS; back += 1) {
      const name = dayCopy('orders', addDays(today, -back));
      week[name] = (await call<OrdersCopy>('GET', copyRoute(name))).version;
    }
    const again = await unchanged(
      `A week of ${numbered(size.ordersADay)} orders a day, read again unchanged`,
      week,
    );

    return [first, ...check, saved, imported, ...again, cold, steady];
  } finally {
    await bff.stop();
    await new Promise((resolve) => hop.server.close(resolve));
  }
}

/** The rows as a Markdown table, its columns level. */
function tableOf(rows: Row[]) {
  const cell = (value: number | null) => (value === null ? '-' : numbered(value));
  const lines = [
    ['Measure', 'Calls to c-storage', 'Writes', 'Bytes to the browser', 'ms', 'Bytes to the file'],
    ...rows.map((row) => [
      row.name,
      cell(row.calls),
      cell(row.writes),
      cell(row.bytes),
      row.ms < 10 ? row.ms.toFixed(1) : cell(row.ms),
      cell(row.written),
    ]),
  ];
  const widths = lines[0].map((_, at) => Math.max(...lines.map((line) => line[at].length)));
  const level = (line: string[]) =>
    `| ${line.map((text, at) => (at === 0 ? text.padEnd(widths[at]) : text.padStart(widths[at]))).join(' | ')} |`;
  const rule = `| ${widths.map((width, at) => (at === 0 ? '-'.repeat(width) : `${'-'.repeat(width - 1)}:`)).join(' | ')} |`;
  return [level(lines[0]), rule, ...lines.slice(1).map(level)];
}

/**
 * `pnpm measure`: what a company of ten thousand products costs to read and to save, as one table. It
 * builds c-storage and the audit service, brings up a stack of its own (free ports, a data folder of
 * its own under the temp folder, no page to open), fills one company through the app's own routes,
 * every call sealed as a page sends it, prints the table and takes everything down, the data with it.
 * Nothing of a standing `pnpm local` is read or touched.
 *
 * The calls counted are every one the BFF makes of c-storage, the sign-in's own reads among them. A
 * time holds the counting hop too, the same at each run, and whatever else the machine is doing.
 *
 * Exit 0 done, 1 a call refused, a part that did not start, or a run stopped (Ctrl-C, or the limit of
 * time), said in one line, 2 an argument.
 */
export async function runMeasure(
  argv: string[],
  io: { out: (line: string) => void; err: (line: string) => void; interrupt: AbortSignal },
  { size = FULL, beatMs = 30_000 }: { size?: Size; beatMs?: number } = {},
): Promise<number> {
  if (argv.length > 0) {
    io.err(USAGE);
    return 2;
  }
  io.out(
    `measuring a company of ${numbered(size.products)} products, ${numbered(size.customers)} customers and ${size.days} days of ${numbered(size.ordersADay)} orders, on a stack of its own; it ends by ${clock(Date.now() + LIMIT_MS)} at the latest`,
  );
  let doing = 'building c-storage';
  const beat = setInterval(() => io.out(`${clock(Date.now())} ${doing}`), beatMs);
  const stop = AbortSignal.any([io.interrupt, AbortSignal.timeout(LIMIT_MS)]);
  const dir = await mkdtemp(join(tmpdir(), 'credo-stack-build-'));
  try {
    // No page is opened, so the UI is not built: its folder holds none.
    const artifacts = {
      cStorage: join(dir, 'c-storage'),
      audit: join(dir, 'audit'),
      uiDir: dir,
      dir,
    };
    await buildCStorage(artifacts.cStorage);
    await buildAudit(artifacts.audit);
    doing = 'starting the stack';
    const rows = await withStack(artifacts, (stack) =>
      measureOn(stack, size, stop, (now) => {
        doing = now;
      }),
    );
    for (const line of [...tableOf(rows), WAYS]) io.out(line);
    return 0;
  } catch (error) {
    io.err(`measure stopped while ${doing}: ${(error as Error).message}`);
    return 1;
  } finally {
    clearInterval(beat);
    await rm(dir, { recursive: true, force: true });
  }
}
