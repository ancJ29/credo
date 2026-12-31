import { readFile } from 'node:fs/promises';
import { buildApp } from '@credo/bff';
import { newId } from '@credo/bff/ids';
import {
  type ActivityClient,
  AUTH_HEADER,
  CLIENT_HEADER,
  copyRoute,
  configDocSchema,
  type CStorageClient,
  customerPlaces,
  type CustomField,
  DEFAULT_LINE,
  DEVICE_HEADER,
  deliveryRoutes,
  type Employee,
  FLOW_KINDS,
  type FlowConfig,
  flowOfLine,
  type FlowRecord,
  type FlowWho,
  IMPORT_CALL_ROWS,
  keepsUsualPlaces,
  type Line,
  listImportRoute,
  movesFrom,
  newFiledId,
  orderRoutes,
  type PhotoAddressReply,
  type Point,
  pointOf,
  ROUTES,
  type SavedDelivery,
  type SavedOrder,
  type SessionReply,
  type StaffCopyData,
  statusOf,
  type StoredCustomers,
  type StoredProducts,
  usualPlaceOf,
  vietnamAt,
  vietnamDay,
  addDays,
  dayCopy,
  type StoredOrders,
} from '@credo/shared';
import type { DaysAt } from './days-pace';
import {
  askedCells,
  asSent,
  between,
  type DemoDays,
  type PlannedOrder,
  planDays,
  readyOrders,
} from './days-plan';
import { type PhotoSink, sendPicture } from './running/photo-store';

/** The device every act of the days is signed in on. */
const DEVICE = 'device-local-days';

/** The two invented pictures a delivery goes with: its slip always, the packed goods besides for some. */
const PICTURES = ['delivery-slip.jpg', 'delivery-packs.jpg'];
export const pictures = () =>
  Promise.all(
    PICTURES.map(async (name) => {
      const bytes = await readFile(new URL(`./days-photos/${name}`, import.meta.url));
      return `data:image/jpeg;base64,${bytes.toString('base64')}`;
    }),
  );

/** The calls of one company's own people on the app in this process: each as the signed-in person named by `authId`
 * (none for the sign-in), and `signIn`, which answers that id. A refusal throws, with the call. */
export function companyCalls(app: ReturnType<typeof buildApp>, code: string, device = DEVICE) {
  const call = async <T>(
    method: 'GET' | 'POST' | 'PUT',
    url: string,
    authId: string | null,
    payload?: object,
  ) => {
    const reply = await app.inject({
      method,
      url,
      headers: {
        [CLIENT_HEADER]: code,
        [DEVICE_HEADER]: device,
        ...(authId ? { [AUTH_HEADER]: authId } : {}),
      },
      payload,
    });
    if (reply.statusCode >= 300) throw new Error(`${method} ${url} answered ${reply.statusCode}`);
    return reply.json<T>();
  };
  const signIn = async (name: string, password: string) =>
    (await call<SessionReply>('POST', ROUTES.signIn, null, { name, password })).authId;
  return { call, signIn };
}

/** A company's own steps a record goes through inside the stage it stands at, in the order its buttons are offered. */
export function ownSteps(
  flow: FlowConfig,
  kind: 'order' | 'request',
  record: FlowRecord,
  who: FlowWho,
) {
  const seen = new Set([statusOf(FLOW_KINDS, flow, kind, record)]);
  // a step beside the path is passed by
  for (const { key, aside } of flow.kinds[kind].statuses) if (aside) seen.add(key);
  const steps: string[] = [];
  let at = record;
  for (;;) {
    const next = movesFrom(flow, kind, at, who, 'vi').find(({ key }) => !seen.has(key));
    if (!next) return steps;
    seen.add(next.key);
    steps.push(next.key);
    at = { ...at, status: next.key };
  }
}

type Act = { at: number; run: () => Promise<unknown> };

/**
 * A shop just made and filled, given the orders of its last days (`planDays`): the product's own back end in this
 * process, its clock at each act's time, each act made by the person who would do it, signed in, so every id, number,
 * rule and line of the log is the product's own. An act later than `now` is left undone, so the newest orders stand
 * where their day has got to. Answers how many orders were written; a failure says how far it got. `watch`, where
 * given, is told after each act where the days stand, and stops them by throwing (`daysPace`).
 */
export async function makeDays({
  storage,
  code,
  password,
  days,
  now,
  activity,
  photos,
  watch,
}: {
  storage: CStorageClient;
  code: string;
  /** The password of the company's root and of each of its people. */
  password: string;
  days: DemoDays;
  now: number;
  activity: ActivityClient;
  photos: PhotoSink;
  watch?: ((at: DaysAt) => void) | undefined;
}): Promise<number> {
  let clock = now;
  const app = buildApp({
    storage,
    now: () => clock,
    activity,
    photoStore: photos.store,
    origin: 'http://localhost',
    serviceKey: 'the local shops',
    logger: false,
  });
  const calls = companyCalls(app, code);
  const { call } = calls;
  // Signed in at the moment of the run, the latest of the clock's times, so each session holds for every act before it.
  const signIn = (name: string) => calls.signIn(name, password);
  let written = 0;
  let planned = 0;
  try {
    const root = await signIn('root');
    const copy = async <T>(name: 'staff' | 'customers' | 'products' | 'list-fields') =>
      (await call<{ data: T }>('GET', copyRoute(name), root)).data;
    const today = vietnamDay(now);

    // The customers the days need, written before the first order.
    clock = vietnamAt(vietnamDay(now - days.back * 24 * 60 * 60 * 1000), '07:30');
    const extraCustomer = days.ready?.customer;
    const imported = [...days.customers, ...(extraCustomer ? [extraCustomer] : [])];
    for (let from = 0; from < imported.length; from += IMPORT_CALL_ROWS) {
      const rows = imported.slice(from, from + IMPORT_CALL_ROWS);
      await call('POST', listImportRoute('customers'), root, { rows });
    }
    clock = now;

    const { people } = await copy<StaffCopyData>('staff');
    const of = async (department: string) => {
      const found = people
        .map(({ employee }) => employee)
        .filter((one) => one.department?.name === department && !one.archived);
      if (found.length === 0) throw new Error(`nobody stands in ${department}`);
      const sessions: { person: Employee; authId: string }[] = [];
      for (const person of found) sessions.push({ person, authId: await signIn(person.code) });
      return sessions;
    };
    const writers = await of(days.writers);
    const drivers = await of(days.drivers);
    const customers = (await copy<StoredCustomers>('customers')).records.map(
      ({ record }) => record,
    );
    const products = (await copy<StoredProducts>('products')).records.map(({ record }) => record);
    const fields = await copy<{ line?: Line; products: CustomField[] }>('list-fields');
    const flow = flowOfLine(fields.line ?? DEFAULT_LINE);
    // where the company picks both fields the entry names on an order's line, the figures go there, not in the note
    const picked = [days.note.sizes, days.note.colours].every((key) =>
      fields.products.some((field) => field.key === key && field.pickedOnOrder),
    );
    const values = (value: unknown) => (Array.isArray(value) ? value.map(String) : []);
    const { config } = configDocSchema.parse(await call('GET', ROUTES.config, root));
    // where a customer's goods go that is not their own address (a carrier's depot): the usual one of their book, and where
    // the company keeps none, the book's first
    const depotOf = (customer: StoredCustomers['records'][number]['record']) =>
      keepsUsualPlaces(config)
        ? usualPlaceOf(customer)
        : customerPlaces(customer).find((place) => place.id !== undefined);
    const goods = products.map((one) => ({
      code: one.code,
      sizes: values(one.extra[days.note.sizes]),
      colours: values(one.extra[days.note.colours]),
    }));
    const drawn = planDays(
      today,
      days,
      // the ready orders' own customer is left out: one more would draw the whole month anew
      customers
        .map((one) => one.code)
        .filter((code) => code !== extraCustomer?.code)
        .sort(),
      goods,
      { cancel: config.cancelReasons ?? [], fail: config.failReasons ?? [] },
      new Set(customers.filter((one) => depotOf(one) !== undefined).map((one) => one.code)),
    );
    const readied = readyOrders(today, days, drawn, goods, drivers.length);
    // a ready order is written at its own minute, after the day's last
    const ready = new Set(readied.map((order) => order.made));
    const plan = asSent(drawn, readied).filter((order) => order.made <= now);
    planned = plan.length;

    const orderSteps = ownSteps(
      flow,
      'order',
      { id: '', state: 'confirmed' },
      { root: true, permissions: {} },
    );
    const noteSteps = ownSteps(
      flow,
      'request',
      { id: '', state: 'waiting', driver: { id: '' } },
      { root: false, permissions: {}, employeeId: '' },
    );
    // the step beside the path a confirmed order may wait at: of the last two days' orders one in ten is left there
    const aside = flow.kinds['order'].statuses.find(
      ({ key, aside }) =>
        aside && flow.kinds['order'].moves.some(([a, b]) => a === 'confirmed' && b === key),
    )?.key;
    const waits = (order: PlannedOrder) =>
      !order.cancelled &&
      !order.carrier &&
      !ready.has(order.made) &&
      order.day >= addDays(today, -1) &&
      order.helper < 0.1;
    const images = await pictures();
    const share = <T>(list: T[], at: number) => list[Math.floor(at * list.length)];

    const actsOf = (order: PlannedOrder): Act[] => {
      const writer = share(writers, order.writer).authId;
      const helper = share(writers, order.helper).authId;
      const driver = share(drivers, order.driver);
      const customer = customers.find((one) => one.code === order.customer)!;
      const depot = depotOf(customer);
      let saved: SavedOrder;
      let note: { id: string; v: string; point: Point | undefined };
      const id = () => saved.record.id;
      const acts: Act[] = [
        {
          at: order.made,
          run: async () => {
            const note = picked ? order.remark : order.note;
            saved = await call<SavedOrder>('POST', ROUTES.orders, writer, {
              id: newFiledId('orders', order.day, newId()),
              customerId: customer.id,
              lines: order.lines.map(({ code: of, quantity, cells }) => ({
                productId: products.find((one) => one.code === of)!.id,
                quantity,
                ...(picked ? askedCells(cells, days.note) : {}),
              })),
              extra: order.extra ?? {},
              ...(note === undefined ? {} : { note }),
              ...(order.promised === undefined ? {} : { deliverOn: order.promised }),
              ...(order.urgent ? { urgent: true } : {}),
            });
            written += 1;
          },
        },
        {
          at: order.confirmed,
          run: async () => {
            saved = await call<SavedOrder>('POST', orderRoutes.confirm(id()), writer, {
              version: saved.v,
            });
          },
        },
        ...orderSteps.map((status, at) => ({
          at: between(order.confirmed, order.given, (at + 1) / (orderSteps.length + 1)),
          run: async () => {
            saved = await call<SavedOrder>('POST', orderRoutes.status(id()), helper, {
              version: saved.v,
              status,
            });
          },
        })),
      ];
      if (aside !== undefined && waits(order)) {
        return [
          // the order as written and confirmed, no step of the path
          ...acts.slice(0, 2),
          {
            at: between(order.confirmed, order.given, 0.5),
            run: () =>
              call('POST', orderRoutes.status(id()), helper, { version: saved.v, status: aside }),
          },
        ];
      }
      const { cancelled } = order;
      if (cancelled) {
        return [
          ...acts.filter((act) => act.at < cancelled.at),
          {
            at: cancelled.at,
            run: () =>
              call('POST', orderRoutes.cancel(id()), writer, {
                version: saved.v,
                ...(cancelled.reason === undefined ? {} : { reason: cancelled.reason }),
              }),
          },
        ];
      }
      const { carrier } = order;
      if (carrier) {
        return [
          ...acts,
          {
            at: order.given,
            run: () =>
              call('POST', orderRoutes.outside(id()), root, {
                version: saved.v,
                outside: { how: 'carrier', carrier: carrier.name, code: carrier.code },
              }),
          },
        ];
      }
      /** Given to its driver at the instant, for the day. */
      const give = (at: number, day: string): Act => ({
        at,
        run: async () => {
          const on = vietnamDay(at);
          saved = await call<SavedOrder>('POST', orderRoutes.send(id()), helper, {
            id: newFiledId('deliveries', on, newId()),
            version: saved.v,
            driverId: driver.person.id,
            day,
            ...(depot
              ? { place: { address: depot.address, mapUrl: depot.mapUrl, ...pointOf(depot) } }
              : {}),
            ...(order.driverNote === undefined ? {} : { driverNote: order.driverNote }),
            ...(order.noteExtra ? { extra: order.noteExtra } : {}),
          });
          const { record, v } = saved.request!;
          note = { id: record.id, v, point: pointOf(record.customer.extra) };
        },
      });
      acts.push(give(order.given, order.sentFor));
      const pressNote = async (url: string, authId: string, body: object) => {
        const reply = await call<SavedDelivery>('POST', url, authId, { version: note.v, ...body });
        note = { ...note, v: reply.v };
        return reply;
      };
      /** The note's own steps (loaded, left), close before the driver is at the door, on that day. */
      const setOff = (from: number, there: number): Act[] => {
        const leaves = Math.max(between(from, there, 0.8), there - 3_600_000);
        const gap = (there - leaves) / (noteSteps.length + 1);
        return noteSteps.map((status, at) => ({
          at: Math.round(leaves + gap * at),
          run: () => pressNote(deliveryRoutes.status(note.id), driver.authId, { status }),
        }));
      };
      if (order.moved !== undefined) {
        acts.push({
          at: order.moved,
          run: () =>
            pressNote(deliveryRoutes.day(note.id), helper, { day: vietnamDay(order.delivered) }),
        });
      }
      if (order.late) return acts;
      const { failed } = order;
      if (failed) {
        acts.push(
          ...setOff(order.given, failed.at),
          {
            at: failed.at,
            run: async () => {
              const { reason } = failed;
              await pressNote(deliveryRoutes.fail(note.id), driver.authId, { reason });
              // a driver is answered no order: its version is read as the office reads it
              const { records } = (
                await call<{ data: StoredOrders }>(
                  'GET',
                  copyRoute(dayCopy('orders', order.day)),
                  writer,
                )
              ).data;
              saved = { ...saved, v: records.find(({ record }) => record.id === id())!.v };
            },
          },
          give(failed.again, failed.sentFor),
        );
      }
      acts.push(...setOff(failed?.again ?? order.given, order.delivered), {
        at: order.delivered,
        run: async () => {
          const kept: string[] = [];
          for (const picture of images.slice(0, order.packs ? 2 : 1)) {
            const address = async (body: object) => {
              const url = deliveryRoutes.photoAddress(note.id);
              return (await call<PhotoAddressReply>('POST', url, driver.authId, body)).url;
            };
            kept.push(await sendPicture(photos, picture, order.delivered, address, note.point));
          }
          await pressNote(deliveryRoutes.deliver(note.id), driver.authId, { photos: kept });
        },
      });
      return acts;
    };

    // Every act of every order in the order of its time, so the numbers of a day rise with its hours.
    const acts = plan
      .flatMap(actsOf)
      .filter((act) => act.at <= now)
      .sort((a, b) => a.at - b.at);
    for (const [at, act] of acts.entries()) {
      clock = act.at;
      await act.run();
      watch?.({ done: at + 1, acts: acts.length, written, planned });
    }
    return written;
  } catch (error) {
    throw new Error(`${written} of ${planned} orders written: ${(error as Error).message}`, {
      cause: error,
    });
  } finally {
    await app.close();
  }
}
