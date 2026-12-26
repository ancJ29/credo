import {
  type DeliveryRequest,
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
import { change, changeAll, movedOf, mustFind, part, saveOver, type Step } from '../records/whole';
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
      const entry = entryOf(request);
      const body = parse(saveOrderFieldsRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const held = await findFiled(request.storage, 'orders', id);
      const link = held.record.request;
      // the fields say which values the note takes: read only where there is a note to write
      const fields = link
        ? (await readListSetup(request.storage, 'orders')).setup.customFields
        : [];
      const orderPart = part(listOf('orders', id), (list) => {
        const found = mustFind(list, id);
        if (found.record.state === 'cancelled') throw conflict(found);
        if (sameValue(found.record.extra, body.extra)) return { answer: found };
        return saveOver(list, id, body.version, (was) => ({ ...was, extra: body.extra }));
      });
      const done = link
        ? await changeAll(request, [
            orderPart,
            part(
              listOf('deliveries', link.id),
              (list, lookup): Step<DeliveryRequest, undefined> => {
                const order = mustFind(lookup(listOf('orders', id)), id);
                const found = list.records.find(({ record }) => record.id === link.id);
                if (
                  !found ||
                  found.record.state !== 'waiting' ||
                  sameValue(order.record.extra, body.extra)
                ) {
                  return { answer: undefined };
                }
                const noted = noteFieldsOf(body.extra, fields);
                if (sameValue(found.record.order.extra, noted)) return { answer: undefined };
                const { extra: _was, ...kept } = found.record.order;
                return {
                  put: [
                    {
                      ...found.record,
                      order: noted === undefined ? kept : { ...kept, extra: noted },
                    },
                  ],
                  answer: undefined,
                };
              },
            ),
          ] as const)
        : await changeAll(request, [orderPart] as const);
      const [saved, moved] = done as [(typeof done)[0], (typeof done)[1] | undefined];
      return { ...entered(request, entry, saved), request: moved ? movedOf(moved) : null };
    },
  );

  /** A delivery note's own values changed by the office over the version read (`orders.canEdit`), on a note
   * waiting or delivered. The values it holds already are no write; a cancelled note is a 409 as it is now.
   * A closed day keeps what it was closed with. */
  app.post(
    deliveryRoutes.fields(':id'),
    guarded(right('orders.canEdit'), { audit: 'delivery.fields', target: ':id' }),
    async (request) => {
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
    },
  );
}
