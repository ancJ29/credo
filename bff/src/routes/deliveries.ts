import {
  can,
  cancelRequestSchema,
  changeDriverRequestSchema,
  DAY_CLOSED,
  dayCopy,
  type DeliveryRequest,
  deliverSentRequestSchema,
  failDeliveryRequestSchema,
  deliveryRoutes,
  driverNotedAs,
  driverNoteRequestSchema,
  handedNote,
  markedNote,
  pointedAs,
  pointRequestSchema,
  customerIdOf,
  filledFrom,
  limitsPresses,
  madeOn,
  moveDeliveryRequestSchema,
  seenRequestSchema,
  moveStatusRequestSchema,
  orderDayOf,
  placesFromPhoto,
  sendableOn,
  type FlowConfig,
  FLOW_KINDS,
  statusOf,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { type Entry, entered } from '../audit';
import { conflict, forbidden, HttpError, parse } from '../errors';
import { entryOf, guarded, right, step, whoOf } from '../guard';
import { type Asked, mustBegin, mustPress, ownDriver } from '../records/asked';
import { closedDayOf } from '../records/closed-days';
import { cancelledRequest, deliveriesOf } from '../records/deliveries';
import { keepPhotos } from '../records/delivery-photos';
import { mustChangeDriver, newDriver } from '../records/drivers';
import { findFiled, listOf } from '../records/filed';
import { CUSTOMER_LIST } from '../records/lists';
import { readFlow, readFlowAndConfig, readFlowAndPresses } from '../records/flow';
import { flowAct, stampOf } from '../records/flow-act';
import { ordersOf } from '../records/orders';
import { pinFromPhoto } from '../records/photo-pin';
import {
  change,
  changeAll,
  movedOf,
  mustFind,
  readWhole,
  saveOver,
  type Step,
  type Whole,
} from '../records/whole';
import { registerListCopy } from './copies';
import { dayOf, filedIdOf, type Deps } from './request';

/** The signed-in driver, who the guard has found allowed to deliver, and a person (a root with no
 * person holds none, so it is a 403; the owner is a root with one, and delivers). */
export function mustBeDriver(request: FastifyRequest) {
  const who = whoOf(request);
  if (!who.employeeId) throw forbidden();
  return { driverId: who.employeeId, who };
}

/** A waiting request taken to what `next` makes of it, over the version read (`saveOver`): one that no
 * longer waits is a 409 as it is now, unless it already stands as this act leaves it. */
function settled(
  list: Whole<DeliveryRequest>,
  id: string,
  version: string,
  next: (found: DeliveryRequest) => DeliveryRequest,
) {
  const found = mustFind(list, id);
  if (found.v === version && found.record.state !== 'waiting') throw conflict(found);
  return saveOver(list, id, version, next);
}

/** The delivery requests' routes: a day's copy, whole to who may see notes or orders and to anybody else the notes
 * they carry (`COPY_RIGHTS`), and a request
 * delivered by its own driver or cancelled by the office. Each act writes the request and its order in
 * one call, so both stand or neither. It answers both, each as its list now holds it. */
export function registerDeliveryRoutes(
  app: FastifyInstance,
  { now, dateNow }: Pick<Deps, 'now'> & { dateNow: () => number },
) {
  registerListCopy(app, dayCopy('deliveries', ':day'), (request) => deliveriesOf(dayOf(request)), {
    priced: true,
  });

  /** One request changed in its day's list, and the request's entry: none where nothing was written. */
  async function settle(
    request: FastifyRequest,
    entry: Entry,
    step: (
      list: Whole<DeliveryRequest>,
    ) => Step<DeliveryRequest, Whole<DeliveryRequest>['records'][0]>,
  ) {
    const list = listOf('deliveries', filedIdOf(request, 'deliveries'));
    return entered(request, entry, await change(request, list, step));
  }

  app.post(
    deliveryRoutes.deliver(':id'),
    guarded(right('deliveries.canDeliver'), { audit: 'delivery.deliver', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const { driverId, who } = mustBeDriver(request);
      const body = parse(deliverSentRequestSchema, request.body);
      const id = filedIdOf(request, 'deliveries');
      const { storage } = request;
      // The delivery's own day is the one a closed day is looked for on, read before the photo.
      const {
        day,
        order: linked,
        state,
        driver,
      } = (await findFiled(storage, 'deliveries', id)).record;
      // Another driver's delivery is refused before its photo link is touched (checked again inside the act).
      if (driver.id !== driverId) throw forbidden();
      // The photos were asked for first, a link to their names: none, or a kept id with no ask, and no
      // picture was sent, so the request stays waiting. While it waits the link is rewritten to the photos
      // kept; a request no longer waiting keeps its link as it is. A driver who may see and change customers fixes where the delivery went:
      // its copy's empty phone and address are filled from the customer's record as it is now. Any other
      // driver's is written as is.
      const photo = await keepPhotos(storage, id, body.photos, state === 'waiting');
      // A waiting request of a day closed for its driver is delivered by nobody: the office moves it or cancels it.
      const closed = await closedDayOf(storage, day, driverId);
      const fills = can(who, 'customers.canView') && can(who, 'customers.canEdit');
      const customers = fills ? (await readWhole(storage, CUSTOMER_LIST)).records : [];
      const { flow, config } = await readFlowAndConfig(storage);
      // The delivery and its order are one write: both are delivered and fulfilled, or neither. The
      // engine's rules say what Delivered does to the order.
      const act = flowAct(
        flow,
        [
          { kind: 'request', of: listOf('deliveries', id), pressed: id },
          { kind: 'order', of: ordersOf(linked.day) },
        ],
        (lookup) => {
          const list = lookup(listOf('deliveries', id));
          const found = mustFind(list, id).record;
          if (found.driver.id !== driverId) throw forbidden();
          if (closed && found.state === 'waiting') {
            throw new HttpError(400, 'Bad request', { details: DAY_CLOSED });
          }
          const step = settled(list, id, body.version, (found) => ({
            ...found,
            customer: filledFrom(
              found.customer,
              customers.find(({ record }) => record.id === customerIdOf(found.customer))?.record,
            ),
            state: 'delivered',
            deliveredAt: found.deliveredAt ?? now(),
          }));
          if (!photo) {
            throw new HttpError(400, 'Bad request', { details: 'photo: no address was asked for' });
          }
          return step.put ? [{ kind: 'request', id, button: 'deliver', next: step.put[0] }] : [];
        },
        stampOf(whoOf(request), now(), dateNow()),
        ownDriver(),
      );
      const [saved, fulfilled] = await changeAll(request, act.parts, act.fresh);
      entry.flowed(act.flowed());
      const answer = { ...entered(request, entry, saved), order: movedOf(fulfilled) };
      // Only the report that made it delivered pins, after its write; a failure there is not the report's.
      const [made] = saved.put;
      if (made && config && placesFromPhoto(config)) {
        const placed = await pinFromPhoto(
          request,
          made.record as DeliveryRequest,
          body.photos ?? [],
          config.shopPlace!,
        );
        if (placed) {
          entry.beside([{ ...placed, action: 'customer.place', extra: { deliveryId: id } }]);
        }
      }
      return answer;
    },
  );

  /** A waiting delivery's day changed in place: one write of the delivery alone, over the version read. Its
   * id, its list, its photo and its order's link stay (the order reads the delivery's day while it waits).
   * The day must be one `sendableOn` allows and open for the delivery's driver; one that no longer waits is
   * a 409 as it is now. A day closed after this look takes the delivery all the same: it stays waiting on a
   * closed day, which can be moved or cancelled and never delivered. */
  app.post(
    deliveryRoutes.day(':id'),
    guarded(right('orders.canEdit'), { audit: 'delivery.day', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(moveDeliveryRequestSchema, request.body);
      const id = filedIdOf(request, 'deliveries');
      const { storage } = request;
      const held = await findFiled(storage, 'deliveries', id);
      // One that no longer waits is shown as it is now, before any day is judged.
      if (held.record.state !== 'waiting') throw conflict(held);
      if (!sendableOn(orderDayOf(held.record.order), madeOn(id) as string, body.day)) {
        throw new HttpError(400, 'Bad request', {
          details: 'a day on or after the order’s day, not too far from the day it was sent',
        });
      }
      if (await closedDayOf(storage, body.day, held.record.driver.id)) {
        throw new HttpError(400, 'Bad request', { details: DAY_CLOSED });
      }
      const saved = await settle(request, entry, (list) => {
        const found = mustFind(list, id);
        if (found.record.state !== 'waiting') throw conflict(found);
        // the driver reads that the day moved (`corrected`); a move to the day it has leaves the delivery as it is
        return saveOver(list, id, body.version, (was) =>
          was.day === body.day
            ? was
            : markedNote(was, { ...was, day: body.day }, now(), whoOf(request).name),
        );
      });
      return { ...saved, order: null };
    },
  );

  /** A waiting delivery given to another driver, set off or not: one write of the driver alone over the version
   * read, so its day, its step and everything else stay (the order reads the delivery's driver while it waits).
   * The driver it has already is answered as it stands, whatever the version; one that no longer waits is a 409
   * as it is now. As for a day's change, a closed day of the new driver is refused, and one closed after this
   * look takes the delivery all the same. */
  app.post(
    deliveryRoutes.driver(':id'),
    guarded(step('orders.canEdit', 'orders.canView'), { audit: 'delivery.driver', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(changeDriverRequestSchema, request.body);
      const id = filedIdOf(request, 'deliveries');
      const { storage } = request;
      await mustChangeDriver(request);
      const held = await findFiled(storage, 'deliveries', id);
      if (held.record.state !== 'waiting') throw conflict(held);
      const driver =
        held.record.driver.id === body.driverId
          ? held.record.driver
          : await newDriver(storage, body.driverId, held.record.day);
      const saved = await settle(request, entry, (list) => {
        const found = mustFind(list, id);
        // one settled meanwhile holds another version, which `saveOver` meets with a 409
        if (found.record.driver.id === driver.id) return { answer: found };
        return saveOver(list, id, body.version, (was) => handedNote(was, driver));
      });
      return { ...saved, order: null };
    },
  );

  /** A waiting delivery's memo for its driver changed or, with `''`, taken off: one write of the delivery alone,
   * over the version read, and no write where it says that already. One that no longer waits is a 409 as it is
   * now. It is not the order's note, and leaves no "corrected" mark. */
  app.post(
    deliveryRoutes.driverNote(':id'),
    guarded(right('orders.canEdit'), { audit: 'delivery.driverNote', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(driverNoteRequestSchema, request.body);
      const id = filedIdOf(request, 'deliveries');
      const saved = await settle(request, entry, (list) => {
        const found = mustFind(list, id);
        if (found.record.state !== 'waiting') throw conflict(found);
        // one that says it already is answered as it stands, whatever the version, and nothing is written
        if (driverNotedAs(found.record, body.driverNote) === found.record) return { answer: found };
        return saveOver(list, id, body.version, (was) => driverNotedAs(was, body.driverNote));
      });
      return { ...saved, order: null };
    },
  );

  /** A waiting delivery changed by an act on its stop, as its memo is: one write of the delivery alone over the
   * version read, none where it holds the value already, and one that no longer waits is a 409 as it is now. */
  const stopSet = async (
    request: FastifyRequest,
    version: string,
    next: (was: DeliveryRequest) => DeliveryRequest,
  ) => {
    const id = filedIdOf(request, 'deliveries');
    const saved = await settle(request, entryOf(request), (list) => {
      const found = mustFind(list, id);
      if (found.record.state !== 'waiting') throw conflict(found);
      if (next(found.record) === found.record) return { answer: found };
      return saveOver(list, id, version, next);
    });
    return { ...saved, order: null };
  };

  /** The point of a waiting delivery's address pinned: the delivery's copy alone, never the customer's record. */
  app.post(
    deliveryRoutes.point(':id'),
    guarded(right('orders.canEdit'), { audit: 'delivery.point', target: ':id' }),
    async (request) => {
      const body = parse(pointRequestSchema, request.body);
      return await stopSet(request, body.version, (was) => pointedAs(was, body.point));
    },
  );

  /** A delivery's "corrected" mark read and cleared by its own driver ("understood"), over the version read. One
   * already cleared, the version moved, is answered as it stands. */
  app.post(
    deliveryRoutes.seen(':id'),
    guarded(right('deliveries.canDeliver'), { audit: 'delivery.seen', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const { driverId } = mustBeDriver(request);
      const body = parse(seenRequestSchema, request.body);
      const id = filedIdOf(request, 'deliveries');
      const saved = await settle(request, entry, (list) => {
        if (mustFind(list, id).record.driver.id !== driverId) throw forbidden();
        return saveOver(list, id, body.version, (was) => {
          const { corrected: _read, ...rest } = was;
          return rest;
        });
      });
      return { ...saved, order: null };
    },
  );

  /** A waiting delivery cancelled over the version read, its order freed with it in one write: by the office
   * (who the list of the note's "cancelled" names, else `deliveries.canDelete`), or, with `own`, by its own driver who could not make it. Goods that are out
   * leave the order `returning` (the engine's own code). */
  async function cancelling(
    request: FastifyRequest,
    body: { version: string; reason?: string },
    asked: Asked,
    flow: FlowConfig,
    own?: string,
  ) {
    const entry = entryOf(request);
    const id = filedIdOf(request, 'deliveries');
    const { order: linked } = (await findFiled(request.storage, 'deliveries', id)).record;
    // The request and its order are one write: it is cancelled and the order freed, or neither.
    const act = flowAct(
      flow,
      [
        { kind: 'request', of: listOf('deliveries', id), pressed: id },
        { kind: 'order', of: ordersOf(linked.day) },
      ],
      (lookup) => {
        const list = lookup(listOf('deliveries', id));
        if (own !== undefined && mustFind(list, id).record.driver.id !== own) throw forbidden();
        const step = settled(list, id, body.version, (found) => ({
          ...cancelledRequest(found, body.reason),
          ...(own === undefined ? {} : { failed: true as const }),
        }));
        return step.put ? [{ kind: 'request', id, button: 'cancel', next: step.put[0] }] : [];
      },
      stampOf(whoOf(request), now(), dateNow()),
      asked,
    );
    const [saved, freed] = await changeAll(request, act.parts, act.fresh);
    entry.flowed(act.flowed());
    return { ...entered(request, entry, saved), order: movedOf(freed) };
  }

  app.post(
    deliveryRoutes.cancel(':id'),
    guarded(step('deliveries.canDelete', 'deliveries.canView'), {
      audit: 'delivery.cancel',
      target: ':id',
    }),
    async (request) => {
      const body = parse(cancelRequestSchema, request.body);
      const rules = await readFlowAndPresses(request.storage);
      const asked = mustPress(whoOf(request), rules, { press: 'cancelNote' });
      return await cancelling(request, body, asked, rules.flow);
    },
  );

  /** The driver's own waiting delivery that could not be made: cancelled with the reason they give (never the
   * office's right to cancel), and the office gives it again. */
  app.post(
    deliveryRoutes.fail(':id'),
    guarded(right('deliveries.canDeliver'), { audit: 'delivery.cancel', target: ':id' }),
    async (request) => {
      const { driverId } = mustBeDriver(request);
      const body = parse(failDeliveryRequestSchema, request.body);
      const flow = await readFlow(request.storage);
      return await cancelling(request, body, ownDriver(), flow, driverId);
    },
  );

  /** A delivery moved to another of the company's statuses inside its stage, by its own driver, or who the
   * step's list names, else whoever edits deliveries, over the version read: the engine says whether the company's map allows it, and what the
   * move sets off (a rule of the company's on the order) is written with it. A move pressed again after its
   * answer was lost, the delivery already standing there, is answered as it stands. */
  app.post(
    deliveryRoutes.status(':id'),
    guarded(step(['deliveries.canDeliver', 'deliveries.canEdit'], 'deliveries.canView'), {
      audit: 'delivery.status',
      target: ':id',
    }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(moveStatusRequestSchema, request.body);
      const id = filedIdOf(request, 'deliveries');
      const who = whoOf(request);
      const held = await findFiled(request.storage, 'deliveries', id);
      const { order: linked, driver } = held.record;
      const rules = await readFlowAndPresses(request.storage);
      const { flow } = rules;
      // The driver's own delivery asks no list; it asks the right the route did before there were lists.
      const own =
        who.employeeId === driver.id &&
        (can(who, 'deliveries.canDeliver') || can(who, 'deliveries.canEdit'));
      const press = { press: 'move', kind: 'request', to: body.status } as const;
      const passing = own ? undefined : mustBegin(who, rules, press);
      // Who is not the driver and moves the note forward takes the order past steps by the company's rule:
      // their lists are asked as of a move. The order is read for that only where a step is limited.
      const passed =
        passing &&
        who.employeeId !== driver.id &&
        held.v === body.version &&
        limitsPresses(rules.presses)
          ? (await findFiled(request.storage, 'orders', linked.id)).record
          : undefined;
      const asked = passing ? passing(passed, held.record) : ownDriver();
      const act = flowAct(
        flow,
        [
          { kind: 'request', of: listOf('deliveries', id), pressed: id },
          { kind: 'order', of: ordersOf(linked.day) },
        ],
        (lookup) => {
          const found = mustFind(lookup(listOf('deliveries', id)), id);
          // given to another since it was read: refused with no record, as the report is
          if (own && found.record.driver.id !== who.employeeId) throw forbidden();
          if (found.v !== body.version) {
            if (statusOf(FLOW_KINDS, flow, 'request', found.record) === body.status) return [];
            throw conflict(found);
          }
          // asked again of the order as it is written over, which may have moved since it was read
          if (passed)
            passing!(mustFind(lookup(ordersOf(linked.day)), linked.id).record, found.record);
          return [{ kind: 'request', id, move: body.status }];
        },
        stampOf(whoOf(request), now(), dateNow()),
        asked,
      );
      const [saved, moved] = await changeAll(request, act.parts, act.fresh);
      entry.flowed(act.flowed());
      return { ...entered(request, entry, saved), order: movedOf(moved) };
    },
  );
}
