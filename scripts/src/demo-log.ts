import {
  type ActivityEntry,
  type Customer,
  type Employee,
  type Product,
  ROOT_ACTOR,
} from '@credo/shared';
import {
  DEMO_CUSTOMERS,
  DEMO_DELIVERIES,
  DEMO_EMPLOYEES,
  DEMO_ORDERS,
  DEMO_PERSON_PASSKEYS,
  DEMO_PERSON_PASSKEYS_CODE,
  DEMO_PHOTOS,
  DEMO_PRODUCTS,
  DEMO_RECONCILIATIONS,
  DEMO_TODAY,
} from '@credo/shared/demo';
import { addDays, atMinute } from './demo/days';

/** The minted ids of what the week's replay made, by the data set's order number. */
export type MadeOrders = Record<string, { orderId: string; requestId: string | null }>;

/** What the demo's log is written over: the records the generator made, by their codes. */
export type DemoLogInput = {
  tenantId: string;
  people: Employee[];
  customers: Customer[];
  products: Product[];
  made: MadeOrders;
};

/** The data set's own code of the person, customer or product at `at` in its list (from one). */
const codeAt = (list: readonly { code: string }[], at: number) => list[at - 1].code;
const EMPLOYEE = (at: number) => codeAt(DEMO_EMPLOYEES, at);
const LAN = EMPLOYEE(1);
const OFFICE_MATE = EMPLOYEE(2);
/** The one founding person the manager added: the rest were put in by the root. */
const ADDED_BY_MANAGER = EMPLOYEE(7);
/** The first eight people of the data set: the founders. */
const FOUNDERS = DEMO_EMPLOYEES.slice(0, 8).map((one) => one.code);
/** The customers and products the log's list saves name, by their place in the data set's lists. */
const CUSTOMER = (at: number) => codeAt(DEMO_CUSTOMERS, at);
const PRODUCT = (at: number) => codeAt(DEMO_PRODUCTS, at);
/** The founding day: the company's people, lists and setup are put in, a month before the data set's today. */
const FOUNDED = 33;
/** The order of the week that goes to the office mate instead of the manager: two in five. */
const MATE_TAKES = (index: number) => index % 5 >= 3;

/** A time of day in Vietnam (UTC+7), `back` days before the data set's today, as the log stamps it. */
const vietnam = (back: number, time: string) => {
  const [hour, minute] = time.split(':').map(Number) as [number, number];
  return atMinute(addDays(DEMO_TODAY, -back), hour * 60 + minute);
};

/**
 * A believable history for the demo company, as the log would hold it had the people done it: the
 * founding day's records, then two weeks of orders made, confirmed, sent, cancelled and delivered at
 * the data set's own times, lists saved, the people's own acts, and the settings. Each entry names
 * records and people the stack holds, and is a time inside working hours. Returned oldest first,
 * the order the log is written in (it reads newest written first).
 */
export function demoLogEntries({
  tenantId,
  people,
  customers,
  products,
  made,
}: DemoLogInput): ActivityEntry[] {
  const person = (code: string) => people.find((one) => one.code === code)!;
  const root = { actorId: ROOT_ACTOR, name: 'root' };
  const actor = (code: string) => ({
    actorId: `employee.${person(code).id}`,
    name: person(code).name,
  });
  const entries: (ActivityEntry & { at: number })[] = [];
  const add = (
    at: number,
    who: { actorId: string; name: string },
    action: ActivityEntry['action'],
    target: string | undefined,
    after: unknown = null,
    before: unknown = null,
  ) => {
    entries.push({
      clientId: tenantId,
      actorId: who.actorId,
      action,
      ...(target === undefined ? {} : { targetId: target }),
      memo: { by: who.name, before, after, outcome: 'saved' },
      timestamp: new Date(at).toISOString(),
      at,
    });
  };

  // The founding day: setup, settings, the lists put in, the first eight people made and given a way in.
  add(vietnam(FOUNDED, '08:50'), root, 'config.save', undefined, { step: 'company' });
  add(vietnam(FOUNDED, '09:10'), root, 'staff.setup', undefined, { step: 'units and fields' });
  add(vietnam(FOUNDED, '09:30'), root, 'config.picture', undefined, { picture: 'logo' });
  const founders = people.filter((one) => FOUNDERS.includes(one.code));
  founders.forEach((one, at) => {
    const adder = one.code === ADDED_BY_MANAGER ? actor(LAN) : root;
    add(
      vietnam(FOUNDED, `10:${String(at * 5).padStart(2, '0')}`),
      adder,
      'employee.create',
      one.id,
      one,
    );
  });
  customers.forEach((one, at) => {
    add(
      vietnam(FOUNDED, `13:${String(at * 2).padStart(2, '0')}`),
      root,
      'customer.import',
      one.id,
      { code: one.code, name: one.name },
    );
  });
  products.forEach((one, at) => {
    add(vietnam(FOUNDED, `14:${String(at * 2).padStart(2, '0')}`), root, 'product.import', one.id, {
      code: one.code,
      name: one.name,
    });
  });
  // Passwords and QR codes: the manager's, then the drivers' (who sign in by a QR on the phone).
  for (const [at, code] of FOUNDERS.slice(0, 6).entries()) {
    add(
      vietnam(FOUNDED - 1, `09:${String(10 + at * 4).padStart(2, '0')}`),
      root,
      'employee.password',
      person(code).id,
    );
  }
  add(vietnam(FOUNDED - 1, '10:15'), root, 'employee.qr', person(LAN).id);
  // The manager's two passkeys, at the times the person's own list gives them.
  const lan = person(DEMO_PERSON_PASSKEYS_CODE);
  for (const passkey of DEMO_PERSON_PASSKEYS) {
    add(passkey.addedAt, actor(LAN), 'employee.passkey', lan.id, { name: passkey.name });
  }
  // Everyone the environment holds besides the first eight was added by the manager, over three days.
  const more = people.filter((one) => !founders.includes(one));
  more.forEach((one, at) => {
    const back = 13 - Math.floor(at / 10);
    const minutes = 9 * 60 + (at % 10) * 35;
    add(
      vietnam(
        back,
        `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`,
      ),
      actor(LAN),
      'employee.create',
      one.id,
      one,
    );
  });

  // Saves of a person, each naming the field that changed (the record now is the record after).
  const saved = (
    back: number,
    time: string,
    by: { actorId: string; name: string },
    code: string,
    field: 'phone' | 'note',
    old: string,
  ) => {
    const now = person(code);
    add(vietnam(back, time), by, 'employee.save', now.id, now, {
      ...now,
      extra: { ...now.extra, [field]: old },
    });
  };
  saved(10, '11:30', root, LAN, 'phone', '0903 111 000');
  saved(8, '14:05', actor(LAN), OFFICE_MATE, 'phone', '0903 111 099');
  saved(6, '09:40', actor(LAN), EMPLOYEE(5), 'note', 'Chưa có ghi chú.');
  saved(5, '16:10', actor(LAN), EMPLOYEE(3), 'phone', '0903 111 098');
  saved(2, '10:25', root, LAN, 'note', 'Phụ trách văn phòng.');
  // Other acts on a person: a photo, a QR for each driver, a code changed, a lock and an unlock.
  const photographed = DEMO_EMPLOYEES.find((one) => DEMO_PHOTOS[one.id] !== undefined)!;
  add(vietnam(12, '15:20'), actor(LAN), 'employee.photo', person(photographed.code).id);
  add(vietnam(11, '08:45'), actor(LAN), 'employee.qr', person(EMPLOYEE(5)).id);
  add(vietnam(11, '08:55'), actor(LAN), 'employee.qr', person(EMPLOYEE(6)).id);
  add(vietnam(9, '11:00'), actor(LAN), 'employee.code', person(EMPLOYEE(4)).id);
  add(vietnam(7, '15:45'), actor(LAN), 'employee.archive', person(EMPLOYEE(4)).id);
  add(vietnam(6, '08:30'), actor(LAN), 'employee.restore', person(EMPLOYEE(4)).id);
  people
    .filter((one) => one.archived)
    .forEach((one, at) => {
      add(
        vietnam(4 - (at % 3), `16:${String(10 + at * 7).padStart(2, '0')}`),
        actor(LAN),
        'employee.archive',
        one.id,
      );
    });

  // Lists: the manager and her mate keep them.
  const customer = (at: number) => customers.find((one) => one.code === CUSTOMER(at))!;
  const product = (at: number) => products.find((one) => one.code === PRODUCT(at))!;
  add(vietnam(9, '10:05'), actor(LAN), 'customer.save', customer(2).id, {
    code: customer(2).code,
  });
  add(vietnam(7, '13:50'), actor(OFFICE_MATE), 'customer.save', customer(4).id, {
    code: customer(4).code,
  });
  add(vietnam(3, '09:20'), actor(LAN), 'customer.create', customer(6).id, {
    code: customer(6).code,
    name: customer(6).name,
  });
  add(vietnam(8, '09:15'), actor(LAN), 'product.save', product(2).id, {
    code: product(2).code,
  });
  add(vietnam(4, '14:30'), actor(OFFICE_MATE), 'product.save', product(4).id, {
    code: product(4).code,
  });
  add(vietnam(2, '15:05'), actor(LAN), 'product.create', product(7).id, {
    code: product(7).code,
    name: product(7).name,
  });
  add(vietnam(7, '11:10'), actor(LAN), 'staff.setup', undefined, { step: 'a field switched on' });
  add(vietnam(4, '10:00'), actor(LAN), 'config.save', undefined, { step: 'company' });

  // The week's orders, at the data set's own times, by the manager or her mate. One waiting delivery for a later
  // day than its order's is shown as moved there once (the office changing a delivery day).
  let moved = false;
  DEMO_ORDERS.forEach((order, index) => {
    const ids = made[order.number];
    const maker = actor(MATE_TAKES(index) ? OFFICE_MATE : LAN);
    add(order.madeAt, maker, 'order.create', ids.orderId, {
      number: order.number,
      day: order.day,
      total: order.total,
    });
    const request = DEMO_DELIVERIES.find((one) => one.order.id === order.id);
    if (!request || !ids.requestId) {
      if (order.state === 'cancelled') {
        add(order.madeAt + 45 * 60_000, actor(LAN), 'order.cancel', ids.orderId, {
          number: order.number,
          day: order.day,
        });
      }
      return;
    }
    // The app confirms a draft order, then sends it to its driver for a day: the two presses, a moment apart.
    add(request.madeAt - 60_000, actor(LAN), 'order.confirm', ids.orderId, {
      number: order.number,
      day: order.day,
    });
    add(request.madeAt, actor(LAN), 'order.send', ids.orderId, {
      number: order.number,
      day: order.day,
      request: request.number,
    });
    const driver = actor(request.driver.code);
    if (order.state === 'cancelled') {
      add(request.madeAt + 40 * 60_000, actor(LAN), 'order.cancel', ids.orderId, {
        number: order.number,
        day: order.day,
      });
    } else if (request.deliveredAt !== undefined) {
      add(request.deliveredAt - 60_000, driver, 'delivery.photo', ids.requestId, {
        number: request.number,
        day: request.day,
      });
      add(request.deliveredAt, driver, 'delivery.deliver', ids.requestId, {
        number: request.number,
        day: request.day,
      });
    } else if (request.state === 'cancelled') {
      add(request.madeAt + 90 * 60_000, actor(LAN), 'delivery.cancel', ids.requestId, {
        number: request.number,
        day: request.day,
      });
    } else if (request.state === 'waiting' && request.day > order.day && !moved) {
      moved = true;
      add(
        request.madeAt + 30 * 60_000,
        actor(LAN),
        'delivery.day',
        ids.requestId,
        { number: request.number, day: request.day },
        { number: request.number, day: order.day },
      );
    }
  });
  // Each past day closed for each driver by the manager, at the data set's own time.
  for (const closed of DEMO_RECONCILIATIONS) {
    add(closed.closedAt, actor(LAN), 'reconciliation.close', person(closed.driver.code).id, {
      day: closed.day,
      driver: { id: person(closed.driver.code).id, code: closed.driver.code },
      handedIn: closed.handedIn,
    });
  }

  return entries.sort((a, b) => a.at - b.at).map(({ at: _at, ...entry }) => entry);
}
