import {
  deliveryRoutes,
  noteFieldsOf,
  orderRoutes,
  sameValue,
  saveDeliveryFieldsRequestSchema,
  saveOrderFieldsRequestSchema,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { entered } from '../audit';
import { conflict, parse } from '../errors';
import { entryOf, guarded, right } from '../guard';
import { findFiled, listOf } from '../records/filed';
import { readListSetup } from '../records/list-setup';
import { change, mustFind, saveOver } from '../records/whole';
import { noteAct } from './note-sent';
import { mendOrder } from './press-order';
import { filedIdOf } from './request';

/** The values of a company's own fields changed on a record's page. */
export function registerRecordFieldRoutes(app: FastifyInstance) {
  /** An order's own values changed over the version read (`orders.canEdit`), on any order not cancelled. The
   * values it holds already are no write. It moves no line, note, step, stock or payment; a waiting delivery
   * note of the order takes the ticked values again in the same write, a delivered or cancelled one keeps
   * what it holds. */
  app.post(
    orderRoutes.fields(':id'),
    guarded(right('orders.canEdit'), { audit: 'order.fields', target: ':id' }),
    async (request) => {
      const body = parse(saveOrderFieldsRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const held = await findFiled(request.storage, 'orders', id);
      const link = held.record.request;
      // the fields say which values the note takes: read only where there is a note to write
      const fields = link
        ? (await readListSetup(request.storage, 'orders')).setup.customFields
        : [];
      return await mendOrder(
        request,
        held.record,
        (list) => {
          const found = mustFind(list, id);
          if (found.record.state === 'cancelled') throw conflict(found);
          if (sameValue(found.record.extra, body.extra)) return { answer: found };
          return saveOver(list, id, body.version, (was) => ({ ...was, extra: body.extra }));
        },
        (note, lookup) => {
          const order = mustFind(lookup(listOf('orders', id)), id);
          if (sameValue(order.record.extra, body.extra)) return undefined;
          const noted = noteFieldsOf(body.extra, fields);
          if (sameValue(note.order.extra, noted)) return undefined;
          const { extra: _was, ...kept } = note.order;
          return { ...note, order: noted === undefined ? kept : { ...kept, extra: noted } };
        },
      );
    },
  );

  /** A delivery note's own values changed by the office over the version read (`orders.canEdit`), on a note
   * waiting or delivered. The values it holds already are no write; a cancelled note is a 409 as it is now.
   * A closed day keeps what it was closed with. It answers no record to who may not be sent the note
   * (`noteAct`). */
  app.post(
    deliveryRoutes.fields(':id'),
    guarded(right('orders.canEdit'), { audit: 'delivery.fields', target: ':id' }),
    noteAct(async (request) => {
      const entry = entryOf(request);
      const body = parse(saveDeliveryFieldsRequestSchema, request.body);
      const id = filedIdOf(request, 'deliveries');
      const saved = await change(request, listOf('deliveries', id), (list) => {
        const found = mustFind(list, id);
        if (found.record.state === 'cancelled') throw conflict(found);
        if (sameValue(found.record.extra, body.extra)) return { answer: found };
        return saveOver(list, id, body.version, (was) => ({ ...was, extra: body.extra }));
      });
      return { ...entered(request, entry, saved), order: null };
    }),
  );
}
