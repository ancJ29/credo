import type { DeliveryRequest, FlowConfig, FlowPress, Order } from '@credo/shared';
import type { FastifyRequest } from 'fastify';
import { entered } from '../audit';
import { entryOf, whoOf } from '../guard';
import type { Asked } from '../records/asked';
import { listOf } from '../records/filed';
import { readFlow } from '../records/flow';
import { flowAct, stampOf } from '../records/flow-act';
import {
  changeAll,
  type Doc,
  type Lookup,
  movedOf,
  part,
  type Step,
  type Whole,
} from '../records/whole';
import type { Deps } from './request';

/** One press on the order as it was read, written with the delivery it names (`order.request`) where it names one, both
 * or neither: `presses` says from the two lists, read together, what the engine is asked (none: nothing is written).
 * Answered with the order and that delivery, or a null one. `flow` is the config where the caller read it to
 * ask who presses (`asked`). */
export async function pressOrder(
  request: FastifyRequest,
  { id, request: link }: Order,
  presses: (lookup: Lookup, flow: FlowConfig) => FlowPress[],
  { now, dateNow }: Pick<Deps, 'now'> & { dateNow: () => number },
  asked: Asked,
  read?: FlowConfig,
) {
  const entry = entryOf(request);
  const flow = read ?? (await readFlow(request.storage));
  const act = flowAct(
    flow,
    [
      ...(link ? [{ kind: 'request' as const, of: listOf('deliveries', link.id) }] : []),
      { kind: 'order', of: listOf('orders', id), pressed: id },
    ],
    (lookup) => presses(lookup, flow),
    stampOf(whoOf(request), now(), dateNow()),
    asked,
  );
  const done = await changeAll(request, act.parts, act.fresh);
  entry.flowed(act.flowed());
  const [withdrawn, saved] = link ? done : [null, done[0]];
  return {
    ...entered(request, entry, saved),
    request: withdrawn && movedOf(withdrawn),
  };
}

/** A change of the order that moves no step, written with the delivery note it names (`order.request`) where it names one,
 * both or neither: `order` is the order's write in its list, and `note` gives a note still waiting as it follows the
 * order, or none where it is left as it is. Answered with the order and the note written, or a null one. */
export async function mendOrder(
  request: FastifyRequest,
  { id, request: link }: Order,
  order: (list: Whole<Order>, lookup: Lookup) => Step<Order, Doc<Order>>,
  note: (found: DeliveryRequest, lookup: Lookup) => DeliveryRequest | undefined,
) {
  const entry = entryOf(request);
  const orderPart = part(listOf('orders', id), order);
  const done = link
    ? await changeAll(request, [
        orderPart,
        part(listOf('deliveries', link.id), (list, lookup): Step<DeliveryRequest, undefined> => {
          const found = list.records.find(({ record }) => record.id === link.id);
          const next = found?.record.state === 'waiting' ? note(found.record, lookup) : undefined;
          return next ? { put: [next], answer: undefined } : { answer: undefined };
        }),
      ] as const)
    : await changeAll(request, [orderPart] as const);
  const [saved, moved] = done as [(typeof done)[0], (typeof done)[1] | undefined];
  return { ...entered(request, entry, saved), request: moved ? movedOf(moved) : null };
}
