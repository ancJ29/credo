import {
  customerIdOf,
  type DeliveryRequest,
  noteUnplaced,
  photoPoint,
  pinnedByPhoto,
  placesToPin,
  type Point,
} from '@credo/shared';
import type { FastifyBaseLogger } from 'fastify';
import { keptRecords } from './delivery-photos';
import { CUSTOMER_LIST } from './lists';
import type { TenantStorage } from './records';
import { change, readWhole } from './whole';

/**
 * The place of a delivery's customer written from its photos, where the rule (`shared/src/photo-pin.ts`) gives one:
 * the note is judged first, then the customers' list, then the photos' records, and the list is written with the
 * rule asked again of it on each try. Gives the customer's record before and after, or null where nothing was
 * written. It never throws: the report that called it has landed, so a failure is one line of the log, and the next
 * delivery to the address takes it up.
 */
export async function pinFromPhoto(
  asking: { storage: TenantStorage; log: FastifyBaseLogger },
  note: DeliveryRequest,
  photos: readonly string[],
  shop: Point,
) {
  const id = customerIdOf(note.customer);
  const { extra } = note.customer;
  if (id === null || !noteUnplaced(extra)) return null;
  try {
    const list = await readWhole(asking.storage, CUSTOMER_LIST);
    const held = list.records.find(({ record }) => record.id === id);
    if (!held || placesToPin(held.record.extra, extra).length === 0) return null;
    const point = photoPoint(await keptRecords(asking.storage, photos), shop);
    if (!point) return null;
    const {
      answer,
      put: [written],
    } = await change(asking, CUSTOMER_LIST, (now) => {
      const found = now.records.find(({ record }) => record.id === id);
      const next = found && pinnedByPhoto(found.record.extra, extra, point);
      if (!next) return { answer: null };
      return { put: [{ ...found.record, extra: next }], answer: found.record };
    });
    return written ? { id, before: answer, after: written.record } : null;
  } catch (error) {
    asking.log.warn({ err: error }, 'a place from a delivery photo was not saved');
    return null;
  }
}
