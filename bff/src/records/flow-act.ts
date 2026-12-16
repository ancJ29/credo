import {
  type FlowConfig,
  type FlowKinds,
  FLOW_KINDS,
  type FlowPress,
  type FlowRecord,
  type FlowResult,
  flowKey,
  madeOn,
  newFiledId,
  run,
  type Stock,
  type StockChange,
  type StockMove,
  stockAfter,
} from '@credo/shared';
import { HttpError } from '../errors';
import { newId } from '../ids';
import type { Who } from '../routes/request';
import { listOf } from './filed';
import { STOCK_LIST, stockMovesOf } from './stock';
import { type Doc, type Lookup, part, type WholeList } from './whole';

const FILED = { order: 'orders', request: 'deliveries' } as const;
/** A list an act writes, and the kind of record it holds. */
export type FlowTarget = {
  kind: keyof typeof FILED;
  of: WholeList<{ id: string }>;
  /** The record the person presses, whose list answers with it as it was read. */
  pressed?: string;
};

/** Who pressed and when: what a change of the figures is filed under (`day` is the server's own date). */
export type Stamp = { by: StockMove['by']; at: number; day: string };

/** The stamp of a press by this person, at `at`, on the day `today` (the server's date clock) says. */
export const stampOf = (who: Who, at: number, today: number): Stamp => ({
  by: { id: who.employeeId ?? null, code: null, name: who.name },
  at,
  day: new Date(today).toISOString().slice(0, 10),
});

/**
 * The parts of a {@link changeAll} that run one press through the flow engine: the lists of the act are
 * read together, `presses` makes the person's press from them (its own checks stay there), the engine
 * sets the statuses and runs the company's rules, and each part puts the records of its list that the
 * engine wrote. What the engine refuses is a 409 `flow:<reason>` and nothing is written. Pass `fresh` to
 * `changeAll`: each try asks the engine again. Two parts come after the act's own, so that no caller's
 * answers move: the company's stock list and the day's changes of it; what the engine says its records'
 * goods did is folded into the figures and filed as one change a record, in the same write.
 */
export function flowAct(
  config: FlowConfig,
  targets: FlowTarget[],
  presses: (lookup: Lookup) => FlowPress[],
  stamp: Stamp,
) {
  let ran: Extract<FlowResult, { writes: unknown }> | undefined;
  let stock: { stock: Stock[]; moves: StockMove[] } | undefined;
  const result = (lookup: Lookup) => {
    if (ran) return ran;
    const world = new Map<string, { kind: string; record: FlowRecord }>();
    for (const { kind, of } of targets) {
      for (const { record } of lookup(of).records) {
        world.set(flowKey(kind, record.id), { kind, record: record as FlowRecord });
      }
    }
    const pressed = presses(lookup);
    for (const { kind, id } of pressed) {
      const record = world.get(flowKey(kind, id))?.record;
      const { link } = (FLOW_KINDS as FlowKinds)[kind];
      const other = record ? link.idOf(record) : null;
      // The engine skips a linked record that is absent: that is right for a record gone or an id that names no day, never for a list left out.
      if (
        other !== null &&
        madeOn(other) !== null &&
        !targets.some((one) => one.kind === link.kind && belongs(one.of, link.kind, other))
      ) {
        throw new Error('the pressed record is linked to a list that is no part of the write');
      }
    }
    const out = run(FLOW_KINDS, config, world, pressed);
    if ('refused' in out) {
      throw new HttpError(409, 'Conflict', {
        details: `flow:${out.refused.reason}`,
        at: out.refused.at,
      });
    }
    const kept = out.writes.filter(({ kind, record }) =>
      targets.some((one) => one.kind === kind && belongs(one.of, kind, record.id)),
    );
    if (kept.length !== out.writes.length) {
      throw new Error('the flow wrote a record whose list is no part of the write');
    }
    ran = out;
    return out;
  };
  /** The figures after what the press did to the goods, and the changes to file: once a try. */
  const stocked = (lookup: Lookup) => {
    if (stock) return stock;
    const out = result(lookup);
    const orders = new Map(
      out.writes.map(({ kind, record }) => [flowKey(kind, record.id), record]),
    );
    const changes: StockChange[] = out.goods.flatMap(({ items }) =>
      items.map(({ item, hand, held }) => ({ product: item, hand, held })),
    );
    const now = stockAfter(
      lookup(STOCK_LIST).records.map(({ record }) => record),
      changes,
    );
    let at = 0;
    const moves = out.goods.map((one): StockMove => {
      const items = now.items.slice(at, (at += one.items.length));
      const order = orders.get(flowKey(one.kind, one.id))!;
      return {
        id: newFiledId('stockMoves', stamp.day, newId()),
        cause: { kind: 'order', id: one.id, number: String(order.number) },
        by: stamp.by,
        at: stamp.at,
        from: one.from,
        to: one.to,
        items,
      };
    });
    stock = { stock: now.stock, moves };
    return stock;
  };
  const parts = targets.map(({ kind, of, pressed }) =>
    part(of, (list, lookup) => ({
      put: result(lookup)
        .writes.filter((one) => one.kind === kind && belongs(of, kind, one.record.id))
        .map(({ record }) => record as { id: string }),
      // the record the person pressed, as it was read, where this list holds it
      answer: list.records.find(({ record }) => record.id === pressed) as Doc<{ id: string }>,
    })),
  );
  const extra = [
    part(STOCK_LIST, (_list, lookup) => ({ put: stocked(lookup).stock, answer: undefined })),
    part(stockMovesOf(stamp.day), (_list, lookup) => ({
      put: stocked(lookup).moves,
      answer: undefined,
    })),
  ] as unknown as typeof parts;
  return {
    parts: [...parts, ...extra],
    fresh: () => {
      ran = undefined;
      stock = undefined;
    },
    /** What the last try moved and passed, for the press's entry. */
    flowed: () => ({ moved: ran!.moved, passed: ran!.passed }),
  };
}

const belongs = (of: WholeList<{ id: string }>, kind: keyof typeof FILED, id: string) =>
  listOf(FILED[kind], id).key('') === of.key('');
