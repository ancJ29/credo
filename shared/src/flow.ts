import {
  type FlowConfig,
  type FlowEffect,
  type FlowKinds,
  type FlowRecord,
  statusStages,
} from './flow-config';
import { type GoodsChange, settleGoods } from './flow-goods';

/** The most records a press may set off one after another. */
export const FLOW_DEPTH = 8;

/** What a person's press is: a button pressed on a record with the record as the button leaves it (and the
 * records it makes), or a move to another status inside the record's stage. */
export type FlowPress =
  | {
      kind: string;
      id: string;
      button: string;
      next: FlowRecord;
      /** The status of the button's stage the record lands on, in place of the one it keeps; one that is not of that stage is refused. */
      status?: string;
      made?: { kind: string; record: FlowRecord }[];
    }
  | { kind: string; id: string; move: string }
  /** A change of the record in place: the record as it is now, the same stage and status, no rule set off; its goods settle.
   * `to` names a status of the record's own stage it lands on instead and, where a rule says so, that rule: it needs no
   * way among the moves, is told as moved by that rule and sets off what follows; a status of another stage is refused. */
  | { kind: string; id: string; touch: FlowRecord; to?: { status: string; rule?: string } };

export type FlowRefusal =
  'missing' | 'unknown-button' | 'stage' | 'no-move' | 'no-button' | 'too-deep' | 'goods-word';
/** A record another record's press moved, and by which rule (`null`: the kind's own code). */
export type FlowMoved = { kind: string; id: string; from: string; to: string; rule: string | null };
export type FlowResult =
  | {
      writes: { kind: string; record: FlowRecord }[];
      moved: FlowMoved[];
      passed: string[];
      /** What each written record's goods did to its items, per record, once a press, after all rules. */
      goods: GoodsChange[];
    }
  | { refused: { reason: FlowRefusal; at: string } };

/** The key a record stands under in a world. */
export const flowKey = (kind: string, id: string) => `${kind}/${id}`;

/** A record's status under a config: its own if the config holds it for the record's stage; else where the record
 * stood (`FlowKind.stood`) while the config holds that step (a step the company took off under it), else its stage's. */
export const statusOf = (
  kinds: FlowKinds,
  config: FlowConfig,
  kind: string,
  record: FlowRecord,
) => {
  if (record.status === undefined) return record.state;
  const stages = statusStages(kinds, config, kind);
  if (stages.get(record.status) === record.state) return record.status;
  const stood = kinds[kind].stood?.(record);
  return stood !== undefined && stages.get(stood) === record.state ? stood : record.state;
};

/** The record with this status, which is dropped where it is the stage's own, so that a company that sets
 * nothing stores what it stored before. */
const settled = (record: FlowRecord, status: string): FlowRecord => {
  const { status: _gone, ...rest } = record;
  return status === record.state ? rest : { ...rest, status };
};

class Refused extends Error {
  constructor(
    readonly reason: FlowRefusal,
    readonly at: string,
  ) {
    super(reason);
  }
}

/**
 * Runs a press, and everything it sets off, over a world of records read: pure, naming no kind, status or
 * company. A record's status moves at most once a press; a rule whose record moved already is passed. It
 * gives every record to write, together, or the first thing that refuses the whole press.
 */
export function run(
  kinds: FlowKinds,
  config: FlowConfig,
  world: ReadonlyMap<string, { kind: string; record: FlowRecord }>,
  presses: FlowPress[],
): FlowResult {
  const work = new Map<string, { kind: string; record: FlowRecord }>();
  const stirred = new Set<string>();
  const moved: FlowMoved[] = [];
  const passed: string[] = [];
  const goods: GoodsChange[] = [];
  const queue: { kind: string; id: string; before: FlowRecord; depth: number }[] = [];
  const get = (kind: string, id: string) =>
    (work.get(flowKey(kind, id)) ?? world.get(flowKey(kind, id)))?.record;
  const need = (kind: string, id: string) => {
    const record = get(kind, id);
    if (!record) throw new Refused('missing', flowKey(kind, id));
    return record;
  };
  const statusIn = (kind: string, record: FlowRecord) => statusOf(kinds, config, kind, record);
  /** Puts a record in its place and, when its status moved, sets off what follows. */
  const land = (
    kind: string,
    record: FlowRecord,
    rule: string | null | undefined,
    depth: number,
  ) => {
    const before = need(kind, record.id);
    const [from, to] = [statusIn(kind, before), statusIn(kind, record)];
    work.set(flowKey(kind, record.id), { kind, record });
    stirred.add(flowKey(kind, record.id));
    if (rule !== undefined) moved.push({ kind, id: record.id, from, to, rule });
    if (from !== to)
      queue.push({
        kind,
        id: record.id,
        before: world.get(flowKey(kind, record.id))!.record,
        depth,
      });
  };
  const effect = ({ kind, id, stage, patch }: FlowEffect, depth: number) => {
    const target = get(kind, id);
    const changed = target && patch?.(target);
    // a record the patch leaves as it is is no write
    if (changed && changed !== target) work.set(flowKey(kind, id), { kind, record: changed });
    if (stage && !stirred.has(flowKey(kind, id))) {
      land(kind, settled({ ...need(kind, id), state: stage }, stage), null, depth);
    }
  };
  const fire = (kind: string, cause: FlowRecord, before: FlowRecord, depth: number) => {
    const status = statusIn(kind, cause);
    const { link } = kinds[kind];
    const otherId = link.idOf(before);
    if (otherId === null) return;
    for (const { key, when, then } of config.rules) {
      if (when.kind !== kind || when.status !== status) continue;
      const other = world.get(flowKey(link.kind, otherId))?.record;
      // a link to a record that is not there is no live link
      if (!other || !link.live(before, other)) continue;
      if (stirred.has(flowKey(link.kind, otherId))) {
        passed.push(key);
        continue;
      }
      const now = need(link.kind, otherId);
      const at = flowKey(link.kind, otherId);
      const stages = statusStages(kinds, config, link.kind);
      // back where it stood, as the record was read; a step the company has since taken off reads as its stage
      const stood = then.back === true ? kinds[link.kind].stood!(other) : undefined;
      const target = stood === undefined ? then.status : stages.has(stood) ? stood : other.state;
      const toStage = stages.get(target)!;
      const nowStatus = statusIn(link.kind, now);
      if (nowStatus === target) {
        // a step the company took off is not kept on the record, so that one recorded again does not take it there
        if (now.status !== undefined && !stages.has(now.status))
          work.set(at, { kind: link.kind, record: settled(now, target) });
        continue;
      }
      if (toStage === now.state) {
        const allowed =
          then.back === true ||
          then.jumps === true ||
          config.kinds[link.kind]?.moves.some(([f, t]) => f === nowStatus && t === target);
        if (!allowed) throw new Refused('no-move', at);
        land(link.kind, settled(now, target), key, depth + 1);
        continue;
      }
      const button = Object.values(kinds[link.kind].buttons).find(
        (b) => b.to === toStage && b.from.includes(now.state) && b.rule?.includes(cause.state),
      );
      if (!button) throw new Refused('no-button', at);
      // the button's own condition: a rule whose button says no is passed
      if (button.when && !button.when(now, cause)) continue;
      const done = button.apply ? button.apply(now, cause) : now;
      land(link.kind, settled({ ...done, state: toStage }, target), key, depth + 1);
    }
  };
  /** The record put at another status of its stage by hand: where the company's rules send this kind back where it
   * stood, that changes where that is. */
  const stoodAt = (kind: string, record: FlowRecord, status: string) => {
    const returns = config.rules.some(
      ({ when, then }) => then.back === true && kinds[when.kind].link.kind === kind,
    );
    return (returns ? kinds[kind].moved?.(record, status) : undefined) ?? record;
  };
  try {
    for (const press of presses) {
      const at = flowKey(press.kind, press.id);
      const before = need(press.kind, press.id);
      if ('move' in press) {
        const from = statusIn(press.kind, before);
        const allowed = config.kinds[press.kind]?.moves.some(
          ([f, t]) => f === from && t === press.move,
        );
        if (!allowed) throw new Refused('no-move', at);
        land(
          press.kind,
          stoodAt(press.kind, settled(before, press.move), press.move),
          undefined,
          1,
        );
        continue;
      }
      if ('touch' in press) {
        const { to } = press;
        if (to && statusStages(kinds, config, press.kind).get(to.status) !== before.state) {
          throw new Refused('stage', at);
        }
        const kept = settled(
          { ...press.touch, state: before.state },
          to?.status ?? statusIn(press.kind, before),
        );
        land(press.kind, to ? stoodAt(press.kind, kept, to.status) : kept, to?.rule, 1);
        continue;
      }
      const button = kinds[press.kind].buttons[press.button];
      if (!button) throw new Refused('unknown-button', at);
      if (!button.from.includes(before.state)) throw new Refused('stage', at);
      for (const made of press.made ?? []) {
        work.set(flowKey(made.kind, made.record.id), made);
        stirred.add(flowKey(made.kind, made.record.id));
      }
      if (
        press.status !== undefined &&
        statusStages(kinds, config, press.kind).get(press.status) !== button.to
      ) {
        throw new Refused('stage', at);
      }
      // a button that leaves a record in its own stage (a send) keeps the status it stands at, unless the press names one
      const kept =
        press.status ?? (before.state === button.to ? statusIn(press.kind, before) : button.to);
      land(press.kind, settled({ ...press.next, state: button.to }, kept), undefined, 1);
    }
    for (let at = 0; at < queue.length; at += 1) {
      const { kind, id, before, depth } = queue[at];
      if (depth > FLOW_DEPTH) throw new Refused('too-deep', flowKey(kind, id));
      const now = need(kind, id);
      if (before.state !== now.state) {
        const effects = kinds[kind].enter?.[now.state]?.(now, before, get) ?? [];
        for (const one of effects) effect(one, depth + 1);
      }
      fire(kind, now, before, depth);
    }
    // goods: once a record a run, after every rule, so the order of the rules cannot matter
    for (const [at, { kind, record }] of [...work]) {
      if (!kinds[kind].goods) continue;
      const settled = settleGoods(
        kinds,
        config,
        kind,
        record,
        statusIn(kind, record),
        world.get(at)?.record,
      );
      if (!settled) throw new Refused('goods-word', at);
      work.set(at, { kind, record: settled.record });
      if (settled.change) goods.push(settled.change);
    }
  } catch (error) {
    if (error instanceof Refused) return { refused: { reason: error.reason, at: error.at } };
    throw error;
  }
  return { writes: [...work.values()], moved, passed, goods };
}
