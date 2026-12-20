import { generateKeyPairSync } from 'node:crypto';
import { buildApp } from '@credo/bff';
import { newId } from '@credo/bff/ids';
import { createClient, ROOT_NAME } from '@credo/bff/clients';
import { hashPassword } from '@credo/bff/password';
import { tenantStorage } from '@credo/bff/company-copy';
import { setRootPassword } from '@credo/bff/staff-records';
import { createOperator, makeLink } from '@credo/bff/operators';
import { createSessions, OPERATOR_SESSION } from '@credo/bff/sessions';
import {
  type AddEmployeeReply,
  deliveryRoutes,
  driversOf,
  type PhotoAddressReply,
  orderRoutes,
  type ProductDoc,
  productRoutes,
  type Reconciliation,
  reconciliationRoutes,
  serverDay,
  CLIENT_HEADER,
  type ActivityClient,
  type CStorageClient,
  IMPORT_CALL_ROWS,
  listImportRoute,
  DEVICE_HEADER,
  SEED_DEVICE,
  type EmployeeDoc,
  employeeRoutes,
  type Employee,
  type UnitLink,
  ROUTES,
  type SessionReply,
  type ListSetupDoc,
  type StaffSetupDoc,
  type StaffCopyData,
  type StoredAccount,
  type StoredOwnPasskeys,
  type StoredRoster,
  AUTH_HEADER,
  recordKeys,
  storedClientSchema,
  COPIES_ROUTE,
  type CopiesReply,
  copyRoute,
  type SavedDelivery,
  type SavedOrder,
  type SavedProduct,
  type StoredCustomers,
  type StoredProducts,
  newFiledId,
  driverDay,
  type DeliveryRequest,
  closeRequestFor,
} from '@credo/shared';
import {
  DEMO_CLIENTS,
  DEMO_CODE,
  DEMO_CONFIG,
  DEMO_LOGO,
  DEMO_CUSTOMER_FIELDS,
  DEMO_PRODUCT_FIELDS,
  DEMO_CUSTOMERS,
  DEMO_DELIVERIES,
  DEMO_DELIVERY_PHOTOS,
  DEMO_ORDERS,
  DEMO_RECONCILIATIONS,
  DEMO_EMPLOYEES,
  DEMO_INVITED_NAME,
  DEMO_OPERATOR_ID,
  DEMO_PASSKEYS,
  DEMO_PERSON_PASSKEYS,
  DEMO_PERSON_PASSKEYS_CODE,
  DEMO_SIGN_UPS,
  DEMO_PHOTOS,
  DEMO_PRODUCTS,
  DEMO_TEAM,
  DEMO_STAFF_SETUP,
  DEMO_STAFF_SWITCHES,
  demoId,
  OPERATOR_NAME,
} from '@credo/shared/demo';

import { closedDays, daysAround } from './demo-days';
import { movesTo } from './demo-status';
import { demoLogEntries, type MadeOrders } from './demo-log';
import { dueOn } from './due';
import { FORGETTING_SINK, type PhotoSink, sendPicture } from './running/photo-store';

export { ROOT_NAME };

/** The id the colleague's adder had, an operator since deleted: no roster line holds it. */
const DELETED_ADDER_ID = demoId(204);

/** The generator drives a client's routes alone, through the BFF's own functions: it signs no
 * operator in, so no passkey is ever checked against this address or challenge signed under this key. */
const NO_OPERATOR = { origin: 'http://localhost', serviceKey: 'the generator' };

/** A client the generator made: its code, its root's first password and a first password for each
 * data-set person who may sign in, by code. */
export type SeededClient = { code: string; rootPassword: string; people: Record<string, string> };

/** The data-set person who has no sign-in, and is added by someone else, as the product allows. */
const NO_SIGN_IN = 'EMP-0007';
/** Who adds that person: allowed to add and with no unit to give. */
const ADDER = 'EMP-0001';

/** The code names a client already: nothing was written, and nothing is replaced. */
export class SeededAlready extends Error {
  constructor() {
    super('the service already holds data: not seeded over');
  }
}

/**
 * A client made from the data set: the demo company by the operator's own create function, then
 * its staff setup, its people and the one who left through the BFF's own routes, signed in as the
 * root, so each rule the product holds holds on the data set too. Ids are minted by the BFF; a
 * person's unit is named by the data set's position in its setup. A client of the same code stops
 * the run: nothing is replaced.
 */
export async function seedClient(
  storage: CStorageClient,
  code: string,
  madeAt: number = Date.now(),
  /** The company's name; the data set's own when none is given. */
  name: string = DEMO_CONFIG.name,
  /** Where the delivered requests' pictures go; none keeps nowhere. */
  photos: PhotoSink = FORGETTING_SINK,
  /** People added after the data set's own, through the same routes (the demo environment's `DEMO_MORE_EMPLOYEES`); none for a walk's client. */
  more: readonly Employee[] = [],
  /** The audit service, for the demo environment: when given, the company's history is written to it (`demoLogEntries`). */
  activity?: ActivityClient,
  /** The local copy's alone: the day it is made, in milliseconds. The company also gets orders and requests on the days around it (`replayAround`); none keeps it to the data set's own week, as the walks' stacks and the fake read it. */
  around?: number,
): Promise<SeededClient> {
  const made = await createClient(storage, {
    code,
    name,
    madeAt,
    settings: { ...DEMO_CONFIG, name },
    logo: DEMO_LOGO,
    switches: DEMO_STAFF_SWITCHES,
  });
  if (made === 'taken') throw new SeededAlready();

  // The clock is the BFF's `madeAt` alone; the week's replay sets it at each record's own time.
  let clock: number | null = null;
  const app = buildApp({
    storage,
    now: () => clock ?? Date.now(),
    ...NO_OPERATOR,
    photoStore: photos.store,
    logger: false,
  });
  const call = async <T>(
    method: 'GET' | 'POST' | 'PUT',
    url: string,
    authId: string | null,
    payload?: unknown,
  ) => {
    const reply = await app.inject({
      method,
      url,
      headers: {
        [CLIENT_HEADER]: code,
        [DEVICE_HEADER]: 'device-generator',
        ...(authId ? { [AUTH_HEADER]: authId } : {}),
      },
      payload: payload as object | undefined,
    });
    if (reply.statusCode >= 300) {
      throw new Error(`the generator's ${method} ${url} answered ${reply.statusCode}`);
    }
    return reply.json<T>();
  };
  const signIn = async (name: string, password: string) =>
    (await call<SessionReply>('POST', ROUTES.signIn, null, { name, password })).authId;

  const root = await signIn(ROOT_NAME, made.password);
  const read = await call<StaffSetupDoc>('GET', ROUTES.staffSetup, root);
  const withoutIds = ({ id: _id, ...unit }: { id: string }) => unit;
  const saved = await call<StaffSetupDoc>('PUT', ROUTES.staffSetup, root, {
    setup: {
      departments: DEMO_STAFF_SETUP.departments.map(withoutIds),
      positions: DEMO_STAFF_SETUP.positions.map(withoutIds),
      customFields: DEMO_STAFF_SETUP.customFields,
      numbering: DEMO_STAFF_SETUP.numbering,
      extra: DEMO_STAFF_SETUP.extra,
    },
    version: read.version,
  });
  /** The minted id of the unit the data set holds at this place in its list. Only a person added
   * by the root is given units, and each of them has both in the data set. */
  const minted = (kind: 'departments' | 'positions', link: UnitLink | null) =>
    saved.setup[kind][DEMO_STAFF_SETUP[kind].findIndex((unit) => unit.id === link!.id)].id;

  const people: Record<string, string> = {};
  const add = async (person: Employee, authId: string, units: boolean) => {
    const reply = await call<AddEmployeeReply>('POST', ROUTES.employees, authId, {
      name: person.name,
      code: person.code,
      extra: person.extra,
      ...(person.shortName ? { shortName: person.shortName } : {}),
      ...(person.personal ? { personal: person.personal } : {}),
      ...(units && person.department
        ? { departmentId: minted('departments', person.department) }
        : {}),
      ...(units && person.position ? { positionId: minted('positions', person.position) } : {}),
    });
    if (reply.password !== null) people[person.code] = reply.password;
    let doc: EmployeeDoc = reply.employee;
    if (Object.keys(person.permissions).length > 0) {
      doc = await call<EmployeeDoc>('PUT', employeeRoutes.one(doc.employee.id), root, {
        version: doc.version,
        name: person.name,
        extra: person.extra,
        permissions: person.permissions,
      });
    }
    if (person.code === DEMO_PERSON_PASSKEYS_CODE) {
      // The person's own list: two passkeys at their fixed days, one record under the minted id; the
      // public keys are forgotten ones, so nothing signs in with them and the list alone shows them.
      const key = recordKeys.tenant(made.id).passkeys(doc.employee.id);
      const held: StoredOwnPasskeys = {
        passkeys: DEMO_PERSON_PASSKEYS.map(({ id, name, addedAt, lastUsedAt }) => ({
          id,
          name,
          publicKey: forgottenPublicKey(),
          counter: 0,
          transports: ['internal'],
          addedAt,
          lastUsedAt,
        })),
        spent: [],
      };
      /* v8 ignore next -- unreachable: the client and its person were made a moment ago */
      if ((await storage.putRecord(key, held, null)) === 'moved') throw new SeededAlready();
    }
    const photo = DEMO_PHOTOS[person.id];
    if (photo) {
      await call('PUT', employeeRoutes.photo(doc.employee.id), root, { photo, version: '' });
    }
    if (person.archived) {
      await call<EmployeeDoc>('POST', employeeRoutes.archive(doc.employee.id), root, {
        version: doc.version,
      });
    }
  };
  for (const person of DEMO_EMPLOYEES.filter((p) => p.code !== NO_SIGN_IN)) {
    await add(person, root, true);
  }
  for (const person of more) await add(person, root, true);
  const adder = await signIn(ADDER, people[ADDER]);
  await add(
    DEMO_EMPLOYEES.find((p) => p.code === NO_SIGN_IN)!,
    adder,
    false,
  );

  // The customers' own fields, set as the root sets them in Settings, before the customers that hold their values.
  const customerSetup = await call<ListSetupDoc>('GET', ROUTES.customerSetup, root);
  await call<ListSetupDoc>('PUT', ROUTES.customerSetup, root, {
    setup: { customFields: DEMO_CUSTOMER_FIELDS },
    version: customerSetup.version,
  });

  // The products' own fields, as the customers' are, before the products that hold their values.
  const productSetup = await call<ListSetupDoc>('GET', ROUTES.productSetup, root);
  await call<ListSetupDoc>('PUT', ROUTES.productSetup, root, {
    setup: { customFields: DEMO_PRODUCT_FIELDS },
    version: productSetup.version,
  });

  // The customers and the products, through the root's two import routes as the app sends them: the
  // data set's id is dropped, since the BFF mints it. A call that is refused added none of its rows
  // and stops the run.
  for (const list of ['customers', 'products'] as const) {
    const rows = (list === 'customers' ? DEMO_CUSTOMERS : DEMO_PRODUCTS).map(
      ({ id: _id, ...row }) => row,
    );
    for (let from = 0; from < rows.length; from += IMPORT_CALL_ROWS) {
      const sent = rows.slice(from, from + IMPORT_CALL_ROWS);
      await call('POST', listImportRoute(list), root, { rows: sent });
    }
  }

  const orders = await replayWeek(
    call,
    root,
    (time) => {
      clock = time;
    },
    (driverCode) => signIn(driverCode, people[driverCode]),
    photos,
  );
  await closeWeek(call, signIn, people, (time) => {
    clock = time;
  });
  await payByHand(call, root, orders, (time) => {
    clock = time;
  });
  if (around !== undefined) {
    await replayAround(
      call,
      root,
      around,
      (time) => {
        clock = time;
      },
      (driverCode) => signIn(driverCode, people[driverCode]),
      (code) => signIn(code, people[code]),
      photos,
    );
  }
  clock = null;
  if (activity) await writeDemoLog(call, root, made.id, orders, activity);
  return { code, rootPassword: made.password, people };
}

/** A passkey's public key in the COSE form it is stored in (EC2, ES256), with the private half of
 * its pair as PKCS8, base64. */
function mintedKeyPair() {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const { x, y } = publicKey.export({ format: 'jwk' });
  return {
    publicKey: Buffer.concat([
      Buffer.from([0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21, 0x58, 0x20]),
      Buffer.from(x!, 'base64url'),
      Buffer.from([0x22, 0x58, 0x20]),
      Buffer.from(y!, 'base64url'),
    ]).toString('base64url'),
    privateKey: privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'),
  };
}

/** A public key whose private half is dropped at once: nothing can sign in with the data set's
 * passkeys, which the list shows, but the first. */
const forgottenPublicKey = () => mintedKeyPair().publicKey;

/** The one passkey of the data set's active operator that a walk can touch: the first, whose pair
 * is minted per stack and handed over once, never stored beside the stack or committed. `id` is
 * the credential's, `userHandle` the operator's id as the BFF's ceremonies bind it, both base64url. */
type WalkPasskey = { id: string; privateKey: string; userHandle: string };

type Call = <T>(
  method: 'GET' | 'POST' | 'PUT',
  url: string,
  authId: string | null,
  payload?: unknown,
) => Promise<T>;

/** The delivery requests for a delivery day, each with its version, as the copies answer them. */
const deliveriesOn = async (call: Call, day: string, as: string) =>
  await dueOn((held) => call<CopiesReply>('POST', COPIES_ROUTE, as, { held }), day);

/** The company's setup and its people, as the staff's copy answers them. */
async function staffOf(call: Call, root: string) {
  const { data } = await call<{ data: StaffCopyData }>('GET', copyRoute('staff'), root);
  return { setup: data.setup, people: data.people.map(({ employee }) => employee) };
}

/** The company's two lists as their copies are sent whole, each record with its version. */
const listsOf = async (call: Call, root: string) => {
  const customers = await call<{ data: StoredCustomers }>('GET', copyRoute('customers'), root);
  const products = await call<{ data: StoredProducts }>('GET', copyRoute('products'), root);
  return { customers: customers.data.records, products: products.data.records };
};

/**
 * The data set's week of orders and requests, made through the BFF's own routes as the root, in
 * the order they were made and with the clock at each one's time: an order is saved, confirmed to
 * its driver for the day it was sent for, and cancelled (the order, or only its request) as the
 * data set says; a request the data set delivered is then delivered through the route by its driver,
 * signed in, at the time the data set gives, with its drawn photo. The BFF mints every id and number, so the numbers meet the data set's only because
 * the order of the calls does.
 */
async function replayWeek(
  call: Call,
  root: string,
  setClock: (time: number) => void,
  signInAs: (code: string) => Promise<string>,
  photos: PhotoSink,
): Promise<MadeOrders> {
  const made: MadeOrders = {};
  const { customers, products } = await listsOf(call, root);
  const { setup, people } = await staffOf(call, root);
  const drivers = driversOf(setup, people);
  // A line saved at a price the list no longer has (a draft taken before a product's price rose) is
  // made as it happens in life: the product is set to the price of the day, the order taken, and the
  // product put back to today's price at once after, so no other order's total moves.
  // `products` keeps today's price; only the version each is at moves.
  const setPrice = async (product: ProductDoc, price: number) => {
    const { id, code: _code, schemaVersion: _form, ...values } = product.record;
    const saved = await call<SavedProduct>('PUT', productRoutes.one(id), root, {
      ...values,
      price,
      version: product.v,
    });
    product.v = saved.v;
  };
  for (const order of DEMO_ORDERS) {
    setClock(order.madeAt);
    const lines = order.lines.map((line) => ({
      ...line,
      product: products.find(({ record }) => record.code === line.code)!,
    }));
    // The data set prices every line, so a line's price is held.
    const moved = lines.filter(({ price, product }) => price !== product.record.price);
    let saved: SavedOrder;
    try {
      for (const { product, price } of moved) await setPrice(product, price!);
      // The generator is the page here: it makes the id on the day the data set says, and the BFF's clock,
      // set to the order's time above, holds that day against its own.
      saved = await call<SavedOrder>('POST', ROUTES.orders, root, {
        id: newFiledId('orders', order.day, newId()),
        customerId: customers.find(
          ({ record }) => 'code' in order.customer && record.code === order.customer.code,
        )!.record.id,
        lines: lines.map(({ product, quantity }) => ({ productId: product.record.id, quantity })),
        extra: order.extra,
        ...(order.urgent ? { urgent: true as const } : {}),
      });
    } finally {
      // closed even when the order fails, or the seeded list is left at yesterday's price
      for (const { product } of moved) await setPrice(product, product.record.price!);
    }
    const request = DEMO_DELIVERIES.find((one) => one.order.id === order.id);
    let doc = saved;
    const { id } = saved.record;
    made[order.number] = { orderId: id, requestId: null };
    if (request) {
      setClock(request.madeAt);
      doc = await call<SavedOrder>('POST', orderRoutes.confirm(id), root, {
        // The generator is the page here too: the delivery's id is made on the day the data set says.
        id: newFiledId('deliveries', order.day, newId()),
        version: saved.v,
        driverId: drivers.find((one) => one.code === request.driver.code)!.id,
        day: request.day,
      });
      made[order.number].requestId = doc.request!.record.id;
    }
    const sent = doc.request;
    if (order.state === 'cancelled') {
      await call<SavedOrder>('POST', orderRoutes.cancel(id), root, { version: doc.v });
    } else if (request?.state === 'delivered') {
      setClock(request.deliveredAt!);
      const driver = await signInAs(request.driver.code);
      // The phone's order: ask where to send the picture, send it, then mark delivered.
      // each picture its own ask and its own put, the delivery then naming them
      const kept: string[] = [];
      for (const picture of DEMO_DELIVERY_PHOTOS[request.id]) {
        kept.push(
          await sendPicture(photos, picture, request.deliveredAt!, async (body) => {
            const asked = await call<PhotoAddressReply>(
              'POST',
              deliveryRoutes.photoAddress(sent!.record.id),
              driver,
              body,
            );
            return asked.url;
          }),
        );
      }
      const delivered = deliveryRoutes.deliver(sent!.record.id);
      await call<SavedDelivery>('POST', delivered, driver, { version: sent!.v, photos: kept });
    } else if (request?.state === 'cancelled') {
      const cancelled = deliveryRoutes.cancel(sent!.record.id);
      await call<SavedDelivery>('POST', cancelled, root, { version: sent!.v });
    }
  }
  return made;
}

/** A day as the app reads it in Vietnam (UTC+7). */
const vietnamDay = (at: number) => new Date(at + 7 * 3_600_000).toISOString().slice(0, 10);
/** A Vietnam time of day on a calendar day, in milliseconds. */
const vietnamAt = (day: string, time: string) => {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  const [hour, minute] = time.split(':').map(Number) as [number, number];
  return Date.UTC(year, month - 1, date, hour - 7, minute);
};

/**
 * The local copy's days around today (`daysAround`), made as the week's replay makes its own: each
 * order saved, confirmed to its driver, cancelled or delivered (with a picture, by the driver, signed
 * in) with the clock at that record's own time, so every id and number is the product's own; then each
 * past day's drivers closed by the office, as `closeWeek` does. The server holds an order to the day
 * its clock reads, and a time of today past `now` is held at `now`, so no record is made later than
 * the moment of the run (before 07:00 in Vietnam the day's own times stand). Nothing is added to the audit log.
 */
async function replayAround(
  call: Call,
  root: string,
  now: number,
  setClock: (time: number) => void,
  signInAs: (code: string) => Promise<string>,
  signInPerson: (code: string) => Promise<string>,
  photos: PhotoSink,
) {
  const today = vietnamDay(now);
  const specs = daysAround(today);
  const { customers, products } = await listsOf(call, root);
  const { setup, people } = await staffOf(call, root);
  const drivers = driversOf(setup, people);
  const pictures = Object.values(DEMO_DELIVERY_PHOTOS).flat();
  const at = (day: string, time: string) => {
    const wanted = vietnamAt(day, time);
    return day === today && now >= vietnamAt(day, '07:00') ? Math.min(wanted, now) : wanted;
  };
  let delivered = 0;
  for (const spec of specs) {
    const madeAt = at(spec.day, spec.time);
    setClock(madeAt);
    const saved = await call<SavedOrder>('POST', ROUTES.orders, root, {
      id: newFiledId('orders', spec.day, newId()),
      customerId: customers.find(({ record }) => record.code === spec.customer)!.record.id,
      lines: spec.lines.map(([code, quantity]) => ({
        productId: products.find(({ record }) => record.code === code)!.record.id,
        quantity,
      })),
      extra: {},
      ...(spec.urgent ? { urgent: true } : {}),
    });
    if (spec.kind === 'draft') continue;
    const { id } = saved.record;
    setClock(madeAt + SENT_AFTER_MINUTES * 60_000);
    if (spec.status !== undefined) {
      // an open order: confirmed alone (Mới), pressed on to its step, and given its delivery note only if it has one
      let at = await call<SavedOrder>('POST', orderRoutes.confirm(id), root, { version: saved.v });
      for (const step of movesTo(spec.status)) {
        at = await call<SavedOrder>('POST', orderRoutes.status(id), root, {
          version: at.v,
          status: step,
        });
      }
      if (spec.kind === 'waiting') {
        await call<SavedOrder>('POST', orderRoutes.send(id), root, {
          id: newFiledId('deliveries', spec.day, newId()),
          version: at.v,
          driverId: drivers.find((one) => one.code === spec.driver)!.id,
          day: spec.sentFor,
        });
      }
      continue;
    }
    const confirmed = await call<SavedOrder>('POST', orderRoutes.confirm(id), root, {
      id: newFiledId('deliveries', spec.day, newId()),
      version: saved.v,
      driverId: drivers.find((one) => one.code === spec.driver)!.id,
      day: spec.sentFor,
    });
    const sent = confirmed.request!;
    if (spec.kind === 'order-cancelled') {
      await call<SavedOrder>('POST', orderRoutes.cancel(id), root, { version: confirmed.v });
    } else if (spec.kind === 'request-cancelled') {
      await call<SavedDelivery>('POST', deliveryRoutes.cancel(sent.record.id), root, {
        version: sent.v,
      });
    } else {
      // delivered: the only kind left here (a draft, or one standing at a step, went on above)
      const deliveredAt = at(spec.sentFor!, spec.deliveredAt!);
      setClock(deliveredAt);
      const driver = await signInAs(spec.driver!);
      const kept = await sendPicture(
        photos,
        pictures[delivered % pictures.length],
        deliveredAt,
        async (body) => {
          const asked = await call<PhotoAddressReply>(
            'POST',
            deliveryRoutes.photoAddress(sent.record.id),
            driver,
            body,
          );
          return asked.url;
        },
      );
      delivered += 1;
      await call<SavedDelivery>('POST', deliveryRoutes.deliver(sent.record.id), driver, {
        version: sent.v,
        photos: [kept],
      });
    }
  }
  // every driver's day before today, closed by the office at the day's end, the cash as it was to collect
  for (const day of closedDays(specs, today)) {
    setClock(vietnamAt(day, CLOSED_TIME));
    const office = await signInPerson(CLOSER);
    const requests = (await deliveriesOn(call, day, office)).map(({ record }) => record);
    const byDriver = new Map(requests.map((one) => [one.driver.id, one.driver]));
    for (const driver of [...byDriver.values()].sort((a, b) => a.code.localeCompare(b.code))) {
      const mine = requests.filter((one) => one.driver.id === driver.id);
      // a driver's day with a delivery still waiting is left open, as the office does
      if (mine.some((one) => one.state === 'waiting')) continue;
      await call<Reconciliation>(
        'POST',
        reconciliationRoutes.close(day, driver.id),
        office,
        closeBodyOf(mine, driver.id),
      );
    }
  }
}

/** The close of a driver's day as the office presses it with every cash counted as the notes say: the cash is asked of
 * a day with money to collect (some delivered note holds a total) and refused for one with none. */
export function closeBodyOf(requests: readonly DeliveryRequest[], driverId: string) {
  const day = driverDay(requests, driverId);
  return closeRequestFor(day, day.collects ? day.toCollect : undefined);
}

/** The hour the office closes the days around today, in Vietnam. */
const CLOSED_TIME = '17:45';
/** The minutes after an order that its request is made. */
const SENT_AFTER_MINUTES = 20;

/** Writes the demo company's history (`demoLogEntries`) to the audit service over the records the generator made, in the
 * order the log reads back newest written first. */
async function writeDemoLog(
  call: Call,
  root: string,
  tenantId: string,
  made: MadeOrders,
  activity: ActivityClient,
) {
  const { people } = await staffOf(call, root);
  const { customers, products } = await listsOf(call, root);
  const entries = demoLogEntries({
    tenantId,
    people,
    customers: customers.map(({ record }) => record),
    products: products.map(({ record }) => record),
    made,
  });
  for (let from = 0; from < entries.length; from += DEMO_LOG_BATCH) {
    await activity.log(entries.slice(from, from + DEMO_LOG_BATCH));
  }
}

/** How many entries one call to the audit service carries: well under its bound of a thousand. */
const DEMO_LOG_BATCH = 200;

/** The office person who closes the data set's past days at the day's end. */
const CLOSER = 'EMP-0001';

/**
 * The data set's past days closed, through the route as `EMP-0001`, signed in, at each closed day's
 * time: the requests of the day are read for their ids (the BFF minted them, and the numbers meet
 * the data set's), and the close names the delivered ones and the cash the data set gives.
 */
async function closeWeek(
  call: Call,
  signIn: (code: string, password: string) => Promise<string>,
  people: Record<string, string>,
  setClock: (time: number) => void,
) {
  const office = await signIn(CLOSER, people[CLOSER]);
  for (const closed of DEMO_RECONCILIATIONS) {
    setClock(closed.closedAt);
    const requests = (await deliveriesOn(call, closed.day, office)).map(({ record }) => record);
    const driver = requests.find((one) => one.driver.code === closed.driver.code)!.driver;
    await call<Reconciliation>('POST', reconciliationRoutes.close(closed.day, driver.id), office, {
      delivered: closed.requests.map(
        (one) => requests.find((request) => request.number === one.number)!.id,
      ),
      waiting: [],
      // a day with no cash (none to collect) sends none
      ...(closed.handedIn === undefined ? {} : { handedIn: closed.handedIn }),
    });
  }
}

/**
 * Three of the data set's open orders paid by hand, through the route as the root, by transfer: two in part and one
 * whole, so that every payment state is on the lists ("Chưa thu tiền" is every order no one paid).
 */
async function payByHand(
  call: Call,
  root: string,
  orders: MadeOrders,
  setClock: (time: number) => void,
) {
  const open = DEMO_ORDERS.filter((one) => one.state === 'confirmed' && orders[one.number]);
  for (const [at, order] of open.slice(0, 3).entries()) {
    setClock(order.madeAt + 60_000);
    await call<SavedOrder>('POST', orderRoutes.payments(orders[order.number].orderId), root, {
      id: newId(),
      amount: at === 2 ? order.total! : Math.floor(order.total! / (at + 2)),
      day: serverDay(order.madeAt + 60_000),
      method: 'transfer',
    });
  }
}

/**
 * The data set's operators, as the fake has them: `operator`, active, with the data set's two
 * passkeys at their fixed times and a session signed in (its handle, for a walk to keep on the
 * device without a ceremony that would stamp today on a passkey); and the invited one, with a link
 * `operator` made. Returns that link's token and the session's handle.
 */
async function seedOperators(storage: CStorageClient, now: number) {
  const taken = () => new Error('the service already holds data: not seeded over');
  const first = DEMO_PASSKEYS[0].addedAt;
  const [operator, colleague, newest] = DEMO_TEAM;
  const walkPair = mintedKeyPair();
  const account: StoredAccount = {
    passkeys: DEMO_PASSKEYS.map(({ id, name, addedAt, lastUsedAt }, index) => ({
      id,
      ...(name !== null && { name }),
      publicKey: index === 0 ? walkPair.publicKey : forgottenPublicKey(),
      counter: 0,
      transports: ['internal'],
      addedAt,
      lastUsedAt,
    })),
    linkHash: null,
    generation: 0,
    signedInAt: operator.signedInAt,
    spent: [],
  };
  // The colleague an operator since deleted added: active, with a passkey of their own.
  const colleagueAccount: StoredAccount = {
    passkeys: [
      {
        id: 'demo-passkey-colleague',
        publicKey: forgottenPublicKey(),
        counter: 0,
        transports: ['internal'],
        addedAt: colleague.addedAt,
        lastUsedAt: colleague.signedInAt,
      },
    ],
    linkHash: null,
    generation: 0,
    signedInAt: colleague.signedInAt,
    spent: [],
  };
  const line: StoredRoster = {
    operators: [
      {
        id: DEMO_OPERATOR_ID,
        name: OPERATOR_NAME,
        state: 'active',
        addedBy: null,
        addedAt: first,
        joinedAt: first,
      },
      {
        id: colleague.id,
        name: colleague.name,
        state: 'active',
        addedBy: DELETED_ADDER_ID,
        addedAt: colleague.addedAt,
        joinedAt: colleague.addedAt,
      },
    ],
  };
  if ((await storage.putRecord(recordKeys.operatorRoster, line, null)) === 'moved') throw taken();
  if (
    (await storage.putRecord(recordKeys.operatorAccount(DEMO_OPERATOR_ID), account, null)) ===
    'moved'
  ) {
    throw taken();
  }
  if (
    (await storage.putRecord(recordKeys.operatorAccount(colleague.id), colleagueAccount, null)) ===
    'moved'
  ) {
    throw taken();
  }
  // Made at the data set's fixed time, so the list reads the same on every stack; that time also
  // ends its first link, so the link is made again from the stack's own clock.
  const invited = await createOperator(storage, {
    name: DEMO_INVITED_NAME,
    addedBy: DEMO_OPERATOR_ID,
    now: newest.addedAt,
  });
  /* v8 ignore next -- unreachable: the roster was read empty and written a moment ago */
  if (invited === 'taken') throw taken();
  const invitedToken = await makeLink(storage, {
    operatorId: invited.id,
    kind: 'join',
    madeBy: DEMO_OPERATOR_ID,
    now,
  });
  /* v8 ignore next -- unreachable: the account was written a moment ago */
  if (!invitedToken) throw taken();
  const { authId } = await createSessions({
    storage,
    now: () => now,
    keyOf: recordKeys.operatorSession,
    sliding: OPERATOR_SESSION,
  }).issue(SEED_DEVICE, DEMO_OPERATOR_ID, String(account.generation), DEMO_PASSKEYS[0].id);
  const operatorPasskey: WalkPasskey = {
    id: DEMO_PASSKEYS[0].id,
    privateKey: walkPair.privateKey,
    userHandle: Buffer.from(DEMO_OPERATOR_ID).toString('base64url'),
  };
  return { invitedToken, operatorHandle: authId, operatorPasskey };
}

/**
 * The stack's data: the data set's operators (see `seedOperators`), the demo client made from the
 * data set, and the data set's other clients, made by the same function with their fixed times.
 * Only hashes are stored. Every write is where nothing exists, so a second run over a service
 * stops rather than replaces it. Returns the root's first password, each person's, the invited
 * operator's link token and the operator's session handle, which the stack shows once as the first
 * password was.
 */
export async function seedDemo(
  storage: CStorageClient,
  now: number = Date.now(),
  photos: PhotoSink = FORGETTING_SINK,
  /** The people the demo environment holds besides the data set's (`pnpm local`'s fill); none for a walk's stack. */
  more: readonly Employee[] = [],
  /** The audit service, where the demo environment's history is written; none for a walk's stack. */
  activity?: ActivityClient,
  /** The local copy's alone: the orders and requests on the days around this moment (`seedClient`); none for a walk's stack. */
  around?: number,
) {
  const { invitedToken, operatorHandle, operatorPasskey } = await seedOperators(storage, now);
  const demo = DEMO_CLIENTS.find((client) => client.code === DEMO_CODE)!;
  const { rootPassword, people } = await seedClient(
    storage,
    demo.code,
    demo.madeAt,
    undefined,
    photos,
    more,
    activity,
    around,
  );
  // The operator's list shows three clients: the other two are only made, with their fixed times.
  for (const { code, name, madeAt } of DEMO_CLIENTS.filter((client) => client !== demo)) {
    // Said here, not inherited: a new company starts in Vietnamese alone, and the demo's are in both.
    const settings = {
      languages: DEMO_CONFIG.languages,
      defaultLanguage: DEMO_CONFIG.defaultLanguage,
    };
    if ((await createClient(storage, { code, name, madeAt, settings })) === 'taken') {
      throw new Error('the service already holds data: not seeded over');
    }
  }
  // The company waiting for an operator, at its fixed day: a request beside the client index, holding
  // holding its three boxes and the day, as the fake's waiting company does.
  for (const { code, name, contactName, contactPhone, sentAt } of DEMO_SIGN_UPS) {
    /* v8 ignore next 9 -- unreachable: the operators and the demo client were written a moment ago over nothing */
    if (
      (await storage.putRecord(
        recordKeys.signUp(code),
        { name, contactName, contactPhone, sentAt },
        null,
      )) === 'moved'
    ) {
      throw new Error('the service already holds data: not seeded over');
    }
  }
  return { rootPassword, people, invitedToken, operatorHandle, operatorPasskey };
}

/**
 * Gives the demo client's root one password of the caller's choosing, by the product's own write
 * (as `root-password.ts` does for ridge's copies): the hash replaces the first password's, and
 * a fresh generation ends the generator's own root sessions. The root and the index were written
 * moments ago by `seedDemo`, so the record is the root's and the index parses.
 */
export async function setDemoRootPassword(storage: CStorageClient, password: string) {
  const index = await storage.getRecord(recordKeys.client(DEMO_CODE));
  const { id } = storedClientSchema.parse(index!.data);
  const set = await setRootPassword(
    tenantStorage(storage, id),
    await hashPassword(password),
    Date.now,
  );
  /* v8 ignore next -- unreachable: the root's record was written a moment ago and is the root's */
  if (set === 'not owned') throw new Error('the demo root record changed under the first start');
}
