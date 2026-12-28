import {
  type FiledKind,
  type FlowConfig,
  type FlowKinds,
  FLOW_KINDS,
  type FlowPress,
  type FlowRecord,
  type FlowResult,
  flowKey,
  dayNumberIn,
  madeOn,
  run,
  serverDay,
  type Stock,
  type StockMove,
  type StockStamp,
  WRITES_PER_CALL,
  foldGoods,
} from '@credo/shared';
import { HttpError } from '../errors';
import { newId } from '../ids';
import type { Who } from '../routes/request';
import { actorFrom } from './actor';
import type { Asked } from './asked';
import { listOf } from './filed';
import { STOCK_LIST, stockMovesOf } from './stock';
import { type Doc, type Lookup, part, type WholeList } from './whole';

/** The filed kind each flow kind's records are kept under: a flow kind added to `FLOW_KINDS` does not compile until answered here. */
const FLOW_FILED = { order: 'orders', request: 'deliveries' } as const satisfies Record<
  keyof typeof FLOW_KINDS,
  FiledKind
>;
/** A list an act writes, and the kind of record it holds. */
export type FlowTarget = {
  kind: keyof typeof FLOW_FILED;
  of: WholeList<{ id: string }>;
  /** The record the person presses, whose list answers with it as it was read. */
  pressed?: string;
  /** The list holds codes numbered by their day under this name (`numbering`): the part writes the list's count as
   * the highest number of the records it puts, in the same write as they are. */
  counts?: string;
};

/** Who pressed and when: what a change of the figures is filed under (`day` is the server's own date). */
export type Stamp = StockStamp;

/** The stamp of a press by this person, at `at`, on the day `today` (the server's date clock) says. */
export const stampOf = (who: Who, at: number, today: number): Stamp => ({
  by: actorFrom(who),
  at,
  day: serverDay(today),
});

/**
 * The parts of a {@link changeAll} that run one press through the flow engine: the lists of the act are
 * read together, `presses` makes the person's press from them (its own checks stay there), the engine
 * sets the statuses and runs the company's rules, and each part puts the records of its list that the
 * engine wrote. What the engine refuses is a 409 `flow:<reason>` and nothing is written. Pass `fresh` to
 * `changeAll`: each try asks the engine again. Two parts come after the act's own, so that no caller's
 * answers move: the company's stock list and the day's changes of it; what the engine says its records'
 * goods did is folded into the figures and filed as one change a record, in the same write. `asked` is why
 * the press may run (`mustPress`, `ownDriver`, `byItself`): a route that did not ask has none to hand.
 */
export function flowAct(
  config: FlowConfig,
  targets: FlowTarget[],
  presses: (lookup: Lookup) => FlowPress[],
  stamp: Stamp,
  _asked: Asked,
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
    stock ??= foldGoods(
      lookup(STOCK_LIST).records.map(({ record }) => record),
      result(lookup).goods,
      result(lookup).writes,
      stamp,
      newId,
    );
    return stock;
  };
  const parts = targets.map(({ kind, of, pressed, counts }) =>
    part(of, (list, lookup) => {
      const put = result(lookup)
        .writes.filter((one) => one.kind === kind && belongs(of, kind, one.record.id))
        .map(({ record }) => record as unknown as { id: string; number: string });
      return {
        put,
        ...(counts === undefined
          ? {}
          : {
              numbering: {
                ...list.numbering,
                [counts]: Math.max(
                  list.numbering?.[counts] ?? 0,
                  ...put.map((one) => dayNumberIn(one.number, madeOn(one.id) as string)),
                ),
              },
            }),
        // the record the person pressed, as it was read, where this list holds it
        answer: list.records.find(({ record }) => record.id === pressed) as Doc<{ id: string }>,
      };
    }),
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

/** The lists of the stock's own that every act writes besides its targets: the company's stock and the day's changes of it. */
const STOCK_LISTS = 2;

/**
 * The made-days of an act cut into batches that each fit one call of writes to the store
 * ({@link WRITES_PER_CALL}): a batch's lists are its made-days', the days of the orders they free (a day
 * shared by two made-days counts once) and the stock's two. A made-day that fills a batch alone is a batch
 * alone, and `changeAll` refuses it by name.
 */
export function madeDayBatches(days: { madeDay: string; orderDays: string[] }[]): string[][] {
  const batches: string[][] = [];
  let made: string[] = [];
  let orders = new Set<string>();
  for (const { madeDay, orderDays } of days) {
    const joined = new Set([...orders, ...orderDays]);
    if (made.length > 0 && made.length + 1 + joined.size + STOCK_LISTS > WRITES_PER_CALL) {
      batches.push(made);
      made = [];
      orders = new Set(orderDays);
    } else {
      orders = joined;
    }
    made.push(madeDay);
  }
  if (made.length > 0) batches.push(made);
  return batches;
}

const belongs = (of: WholeList<{ id: string }>, kind: keyof typeof FLOW_FILED, id: string) =>
  listOf(FLOW_FILED[kind], id).key('') === of.key('');
