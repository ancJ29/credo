import {
  type FlowConfig,
  FLOW_KINDS,
  type FlowMoved,
  type FlowPress,
  type FlowRecord,
  flowKey,
  run,
} from '@credo/shared';
import { HttpError } from '../errors';
import { listOf } from './filed';
import { type Doc, type Lookup, part, type WholeList } from './whole';

const FILED = { order: 'orders', request: 'deliveries' } as const;
/** A list an act writes, and the kind of record it holds. */
export type FlowTarget = {
  kind: keyof typeof FILED;
  of: WholeList<{ id: string }>;
  /** The record the person presses, whose list answers with it as it was read. */
  pressed?: string;
};

/**
 * The parts of a {@link changeAll} that run one press through the flow engine: the lists of the act are
 * read together, `presses` makes the person's press from them (its own checks stay there), the engine
 * sets the statuses and runs the company's rules, and each part puts the records of its list that the
 * engine wrote. What the engine refuses is a 409 `flow:<reason>` and nothing is written. Pass `fresh` to
 * `changeAll`: each try asks the engine again.
 */
export function flowAct(
  config: FlowConfig,
  targets: FlowTarget[],
  presses: (lookup: Lookup) => FlowPress[],
) {
  let ran:
    | { writes: { kind: string; record: FlowRecord }[]; moved: FlowMoved[]; passed: string[] }
    | undefined;
  const result = (lookup: Lookup) => {
    if (ran) return ran;
    const world = new Map<string, { kind: string; record: FlowRecord }>();
    for (const { kind, of } of targets) {
      for (const { record } of lookup(of).records) {
        world.set(flowKey(kind, record.id), { kind, record: record as FlowRecord });
      }
    }
    const out = run(FLOW_KINDS, config, world, presses(lookup));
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
  const parts = targets.map(({ kind, of, pressed }) =>
    part(of, (list, lookup) => ({
      put: result(lookup)
        .writes.filter((one) => one.kind === kind && belongs(of, kind, one.record.id))
        .map(({ record }) => record as { id: string }),
      // the record the person pressed, as it was read, where this list holds it
      answer: list.records.find(({ record }) => record.id === pressed) as Doc<{ id: string }>,
    })),
  );
  return {
    parts,
    fresh: () => {
      ran = undefined;
    },
    /** What the last try moved and passed, for the press's entry. */
    flowed: () => ({ moved: ran!.moved, passed: ran!.passed }),
  };
}

const belongs = (of: WholeList<{ id: string }>, kind: keyof typeof FILED, id: string) =>
  listOf(FILED[kind], id).key('') === of.key('');
