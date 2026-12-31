import { createClient } from '@credo/bff/clients';
import { readAppOrigin, readStorageEnv } from '@credo/bff/env';
import { newId, newVersion } from '@credo/bff/ids';
import {
  addDays,
  AUTH_HEADER,
  CLIENT_HEADER,
  type CStorageClient,
  clientCodeSchema,
  closeRequestFor,
  createCStorageClient,
  DEVICE_HEADER,
  type DeliveryRequest,
  type Driver,
  driverDay,
  newFiledId,
  normaliseClientCode,
  type Order,
  ORDER_KIND,
  type OrderLine,
  reconciliationRoutes,
  recordKeys,
  REQUEST_KIND,
  ROOT_NAME,
  ROUTES,
  type SessionReply,
  serverDay,
  stamped,
  storedDeliveriesSchema,
  storedOrdersSchema,
  totalOf,
} from '@credo/shared';
import { sealedFetch } from './ridge-seal';
import { Refused } from './root-password';

const USAGE =
  'usage: close-measure <code> <environment> (the new company to make: its code must be free; the environment’s name, whose function’s log holds the close’s time; the connection in C_STORAGE_URL, INTERNAL_ACCESS_KEY, SERVICE_CODE and SERVICE_ACCESS_KEY, the app address in APP_ORIGIN)';
/** The run ends by itself after this long, whatever it is doing. */
const LIMIT_MS = 15 * 60_000;
/** The log group of an environment's function, whose REPORT line says the close's time, memory used and billed duration. */
const functionLogGroup = (environment: string) => `/aws/lambda/credo-${environment}-bff`;
/** An environment's name, as its stack and its function carry it. */
const ENVIRONMENT = /^[a-z][a-z0-9-]*$/;
const DEVICE = 'device-close-measure';
const PRICE = 50_000;

/** What the company is filled with: `days` lists of `ordersADay` orders each, the last day today, and today
 * `notes` delivered notes of one driver, the orders of the notes spread over the days. */
export type CloseSize = { days: number; ordersADay: number; notes: number };
/** A company of 90 days at 200 orders a day and one driver's 200 delivered notes today. */
const FULL: CloseSize = { days: 90, ordersADay: 200, notes: 200 };

const numbered = (value: number) => Math.round(value).toLocaleString('en-US');
const clock = (at: number) => new Date(at).toTimeString().slice(0, 8);
const pad = (n: number, width: number) => String(n).padStart(width, '0');

const DRIVER = (): Driver => ({ id: newId(), code: 'TX-01', name: 'Tài xế đo' });

/** One day's orders: `ordersADay` of them, some of which a note delivers (`noted` maps a slot to the note's
 * id and number). Numbers run on from `first`. */
function ordersOf(
  day: string,
  size: CloseSize,
  first: number,
  madeDay: string,
  noted: Map<number, { id: string; number: string }>,
  driver: Driver,
) {
  const orders: Order[] = [];
  for (let slot = 0; slot < size.ordersADay; slot += 1) {
    const lines: OrderLine[] = Array.from({ length: 1 + (slot % 3) }, (_, line) => {
      const quantity = 1 + ((slot + line) % 9);
      return {
        productId: newId(),
        code: `SP-${pad(line + 1, 5)}`,
        name: `Xi măng bao loại số ${line + 1}`,
        unit: 'bao',
        price: PRICE,
        quantity,
        amount: PRICE * quantity,
      };
    });
    const note = noted.get(slot);
    orders.push({
      id: newFiledId('orders', day, newId()),
      number: `DH-${pad(first + slot, 5)}`,
      day,
      state: note ? 'fulfilled' : 'confirmed',
      customer: { walkIn: true, name: `Khách lẻ số ${first + slot}`, extra: {} },
      lines,
      total: totalOf(lines),
      request: note ? { id: note.id, number: note.number, day: madeDay, driver } : null,
      madeAt: Date.parse(`${day}T05:00:00Z`),
      extra: {},
    });
  }
  return orders;
}

/** The lists the company is filled with, by key: every day's orders, and today's delivery requests, each as the
 * store keeps it (`storedListOf`, each record stamped with its newest form). The notes' orders are slot
 * `floor(k / days)` of day `k % days`, so that the close meets every day's list; a note is the delivered request of
 * its order. */
export function listsFor(tenantId: string, today: string, size: CloseSize, now: number) {
  if (size.notes > size.days * size.ordersADay)
    throw new Refused('there are more notes than orders to deliver');
  const driver = DRIVER();
  const days = Array.from({ length: size.days }, (_, n) => addDays(today, n + 1 - size.days));
  const notes = Array.from({ length: size.notes }, (_, k) => ({
    k,
    id: newFiledId('deliveries', today, newId()),
    number: `GH-${pad(k + 1, 5)}`,
  }));
  const requests: DeliveryRequest[] = [];
  const lists = new Map<string, unknown>();
  for (const [at, day] of days.entries()) {
    const noted = new Map(
      notes
        .filter(({ k }) => k % size.days === at)
        .map((note) => [Math.floor(note.k / size.days), note]),
    );
    const orders = ordersOf(day, size, at * size.ordersADay + 1, today, noted, driver);
    for (const [slot, note] of noted) {
      const order = orders[slot];
      requests.push({
        id: note.id,
        number: note.number,
        day: today,
        state: 'delivered',
        driver,
        order: { id: order.id, day, number: order.number },
        customer: order.customer,
        lines: order.lines,
        total: order.total,
        madeAt: now,
        deliveredAt: now,
        extra: {},
      });
    }
    lists.set(recordKeys.tenant(tenantId).orders(day), {
      records: orders.map((record) => ({ v: newVersion(), record: stamped(ORDER_KIND, record) })),
    });
  }
  lists.set(recordKeys.tenant(tenantId).deliveries(today), {
    records: requests.map((record) => ({ v: newVersion(), record: stamped(REQUEST_KIND, record) })),
  });
  return { lists, requests, driver };
}

/** The reads that are the shapes the app reads: every list parsed by shared's own schemas, so a shape the
 * function would refuse stops the fill before its first write. */
function checked(key: string, list: unknown) {
  (key.includes('.deliveries.') ? storedDeliveriesSchema : storedOrdersSchema).parse(list);
}

/** What the company already holds beside what making it wrote: its settings and its root's sign-in. */
async function heldBesides(storage: CStorageClient, tenantId: string) {
  const own = recordKeys.tenant(tenantId);
  const listed = await storage.listRecords(own.all);
  return listed.records
    .map(({ key }) => key)
    .filter((key) => key !== own.settings && key !== own.user(ROOT_NAME) && key !== own.employees);
}

/**
 * `pnpm close-measure <code> <environment>`: one close of a driver's day timed on that environment's function, a company with 90 days of
 * orders at 200 a day. Through a tunnel to the environment's store (the connection in the process's environment),
 * it makes the company `<code>` (refused where the code is taken, so every record in it is its own, and again
 * where it holds any record besides the two making it writes), writes each day's list of orders whole in one
 * call, a line a day, and today's list of one driver's 200 delivered notes, whose orders span the days. Then it
 * signs in as the company's root through the app's address (sealed, as a page sends it), presses the close
 * once, and prints its time, its answer and the command that reads the function's REPORT line. It
 * ends by itself after 15 minutes.
 *
 * Exit 0 the close answered, 1 it was refused or a part failed or the run was stopped, 2 an argument or a
 * code that is taken. Never run against anything but a tunnel to the environment named.
 */
export async function runCloseMeasure(
  argv: string[],
  env: Record<string, string | undefined>,
  io: { out: (line: string) => void; err: (line: string) => void; interrupt: AbortSignal },
  {
    size = FULL,
    now = Date.now,
    fetch: send = fetch,
    storage: given,
  }: {
    size?: CloseSize;
    now?: () => number;
    fetch?: typeof fetch;
    storage?: CStorageClient;
  } = {},
): Promise<number> {
  let doing = 'reading the arguments';
  try {
    const [asked, environment = '', ...extra] = argv;
    const code = normaliseClientCode(asked ?? '');
    if (
      extra.length > 0 ||
      !ENVIRONMENT.test(environment) ||
      !clientCodeSchema.safeParse(code).success
    )
      throw new Refused(USAGE);
    const storageEnv = readStorageEnv(env);
    const origin = readAppOrigin(env);
    const storage =
      given ??
      createCStorageClient({
        baseUrl: storageEnv.C_STORAGE_URL,
        internalAccessKey: storageEnv.INTERNAL_ACCESS_KEY,
        serviceCode: storageEnv.SERVICE_CODE,
        accessKey: storageEnv.SERVICE_ACCESS_KEY,
        fetch: send,
      });
    const began = now();
    io.out(
      `close-measure: ${size.days} days of ${numbered(size.ordersADay)} orders, ${numbered(size.notes)} delivered notes today; it ends by ${clock(began + LIMIT_MS)} at the latest`,
    );
    const stop = AbortSignal.any([io.interrupt, AbortSignal.timeout(LIMIT_MS)]);

    doing = `making the company ${code}`;
    const made = await createClient(storage, { code, name: 'Công ty đo đóng ngày', madeAt: began });
    if (made === 'taken')
      throw new Refused(`the code ${code} names a company already: nothing was written`);
    const others = await heldBesides(storage, made.id);
    if (others.length > 0)
      throw new Refused(
        `the company ${code} holds ${others.length} records this run did not write: nothing was filled`,
      );

    const today = serverDay(began);
    const { lists, requests, driver } = listsFor(made.id, today, size, began);
    let written = 0;
    for (const [key, list] of lists) {
      stop.throwIfAborted();
      checked(key, list);
      doing = `writing the lists: ${written} of ${lists.size}`;
      if ((await storage.putRecord(key, list, null)) === 'moved')
        throw new Error(`${key} was written by someone else meanwhile`);
      written += 1;
      io.out(`${clock(now())} written ${written} of ${lists.size} lists`);
    }

    doing = 'signing in as the root';
    const device: [string, string][] = [
      [CLIENT_HEADER, code],
      [DEVICE_HEADER, DEVICE],
    ];
    const call = (who: [string, string][], method: string, path: string, body: unknown) =>
      sealedFetch(send, origin, method, path, JSON.stringify(body), [...device, ...who], stop);
    const password = made.password;
    const signed = await call([], 'POST', ROUTES.signIn, { name: ROOT_NAME, password });
    if (signed === null || signed.status >= 300)
      throw new Error(
        `the sign-in was refused: ${signed ? signed.status : 'the answer did not open'}`,
      );
    const { authId } = JSON.parse(signed.text) as SessionReply;

    doing = 'closing the day';
    const body = driverDay(requests, driver.id);
    const asking = closeRequestFor(body, body.toCollect);
    const pressed = now();
    const reply = await call(
      [[AUTH_HEADER, authId]],
      'POST',
      reconciliationRoutes.close(today, driver.id),
      asking,
    );
    const took = now() - pressed;
    io.out(
      `close of ${today} for ${numbered(asking.delivered.length)} notes, started ${clock(pressed)}: ${numbered(took)} ms, ${reply === null ? 'the answer did not open' : `answered ${reply.status}`}`,
    );
    io.out(`the company is ${code}; delete it in the console when the run is read`);
    io.out(
      `the function's REPORT lines since the press: aws logs filter-log-events --log-group-name ${functionLogGroup(environment)} --start-time ${pressed - 1000} --filter-pattern REPORT --query 'events[].message' --output text`,
    );
    if (reply === null || reply.status >= 300) {
      io.err(`the close was not accepted: ${reply === null ? 'no answer' : reply.text}`);
      return 1;
    }
    return 0;
  } catch (error) {
    io.err(`close-measure stopped while ${doing}: ${(error as Error).message}`);
    return error instanceof Refused ? 2 : 1;
  }
}
