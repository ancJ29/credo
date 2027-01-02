import {
  changeDriverRequestSchema,
  DAY_CLOSED,
  type DeliveryRequest,
  deliveryRoutes,
  driverNotedAs,
  driverNoteRequestSchema,
  handedNote,
  markedNote,
  pointedAs,
  pointRequestSchema,
  madeOn,
  moveDeliveryRequestSchema,
  orderDayOf,
  sendableOn,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { type Entry, entered } from '../audit';
import { conflict, HttpError, parse } from '../errors';
import { entryOf, guarded, right, step, whoOf } from '../guard';
import { closedDayOf } from '../records/closed-days';
import { mustChangeDriver, newDriver } from '../records/drivers';
import { findFiled, listOf } from '../records/filed';
import { change, mustFind, saveOver, type Step, type Whole } from '../records/whole';
import { noteAct } from './note-sent';
import { filedIdOf, type Deps } from './request';

/** One request changed in its day's list, and the request's entry: none where nothing was written. */
export async function settle(
  request: FastifyRequest,
  entry: Entry,
  step: (
    list: Whole<DeliveryRequest>,
  ) => Step<DeliveryRequest, Whole<DeliveryRequest>['records'][0]>,
) {
  const list = listOf('deliveries', filedIdOf(request, 'deliveries'));
  return entered(request, entry, await change(request, list, step));
}

/** The office's changes to a waiting delivery: its day, its driver, its driver's memo and the pin of its address. Each
 * writes the delivery alone over the version read and answers no order, and no record to who may not be sent it
 * (`noteAct`). */
export function registerDeliveryMendRoutes(app: FastifyInstance, { now }: Pick<Deps, 'now'>) {
  /** A waiting delivery's day changed in place: one write of the delivery alone, over the version read. Its
   * id, its list, its photo and its order's link stay (the order reads the delivery's day while it waits).
   * The day must be one `sendableOn` allows and open for the delivery's driver; one that no longer waits is
   * a 409 as it is now. A day closed after this look takes the delivery all the same: it stays waiting on a
   * closed day, which can be moved or cancelled and never delivered. */
  app.post(
    deliveryRoutes.day(':id'),
    guarded(right('orders.canEdit'), { audit: 'delivery.day', target: ':id' }),
    noteAct(async (request) => {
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
    }),
  );

  /** A waiting delivery given to another driver, set off or not: one write of the driver alone over the version
   * read, so its day, its step and everything else stay (the order reads the delivery's driver while it waits).
   * The driver it has already is answered as it stands, whatever the version; one that no longer waits is a 409
   * as it is now. As for a day's change, a closed day of the new driver is refused, and one closed after this
   * look takes the delivery all the same. */
  app.post(
    deliveryRoutes.driver(':id'),
    guarded(step('orders.canEdit', 'orders.canView'), { audit: 'delivery.driver', target: ':id' }),
    noteAct(async (request) => {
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
    }),
  );

  /** A waiting delivery's memo for its driver changed or, with `''`, taken off: one write of the delivery alone,
   * over the version read, and no write where it says that already. One that no longer waits is a 409 as it is
   * now. It is not the order's note, and leaves no "corrected" mark. */
  app.post(
    deliveryRoutes.driverNote(':id'),
    guarded(right('orders.canEdit'), { audit: 'delivery.driverNote', target: ':id' }),
    noteAct(async (request) => {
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
    }),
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
    noteAct(async (request) => {
      const body = parse(pointRequestSchema, request.body);
      return await stopSet(request, body.version, (was) => pointedAs(was, body.point));
    }),
  );
}
