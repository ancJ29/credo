import { z } from 'zod';

/** A record as the engine sees it: its id, its stage (`state`) and, where it is not its stage's own,
 * its status. Every other field is the kind's. */
export type FlowRecord = Record<string, unknown> & { id: string; state: string; status?: string };

/** A button a person presses, or one only a rule may press (`rule`: the stages its cause may stand in). */
export type FlowButton = {
  from: readonly string[];
  to: string;
  rule?: readonly string[];
  /** Set on a button a rule presses and a person presses too (the office's "Đã giao" of an order): its word is then the act of the step it lands on, which the editor asks for like any press's. */
  acts?: true;
  /** The record as the button leaves it, given the record that set it off. */
  apply?: (record: FlowRecord, cause: FlowRecord) => FlowRecord;
  /** Whether a rule may press it, given the record as it stands and the record that set it off; a rule whose button says no is passed. */
  when?: (record: FlowRecord, cause: FlowRecord) => boolean;
};

/** What a kind's own code does when a record enters a stage: a record moved to a stage, or changed in place. */
export type FlowEffect = {
  kind: string;
  id: string;
  stage?: string;
  patch?: (record: FlowRecord) => FlowRecord;
};

/** What the engine is told of a kind. `stands` names every stage, and where the linked record stands when
 * a rule fires from a record in that stage (`null`: it is never found). */
export type FlowKind = {
  starts: readonly string[];
  /** The stages that finish a record. The first is the finish a record is meant for (the page's path ends there); every other is an exit (a cancel, a refusal), drawn apart from the path. */
  ends: readonly string[];
  stands: Record<string, string | null>;
  buttons: Record<string, FlowButton>;
  link: {
    kind: string;
    idOf: (record: FlowRecord) => string | null;
    live: (record: FlowRecord, other: FlowRecord) => boolean;
  };
  enter?: Record<
    string,
    (
      record: FlowRecord,
      before: FlowRecord,
      get: (kind: string, id: string) => FlowRecord | undefined,
    ) => FlowEffect[]
  >;
  /** The status a record stood at of its own before the record linked to it took it elsewhere. */
  stood?: (record: FlowRecord) => string;
  /** The record as a person's move to `status` leaves it, beyond the status itself. */
  moved?: (record: FlowRecord, status: string) => FlowRecord;
  /** What a record of this kind carries that a company may set aside or send out; none, a kind with no goods. */
  goods?: GoodsKind;
};
export type FlowKinds = Record<string, FlowKind>;

/** The three words of where an order's goods are, each what one unit does to the two figures of an item: how
 * many are in the warehouse (`hand`) and how many of those are set aside for orders (`held`). */
export const GOODS = {
  free: { hand: 0, held: 0 }, // nothing is done
  held: { hand: 0, held: 1 }, // set aside, still in the warehouse
  out: { hand: -1, held: 0 }, // gone from the warehouse
  // goods received will be one more row: in: { hand: 1, held: 0 }
} as const;
export type GoodsWord = keyof typeof GOODS;
/** One item a record carries and how much, in the item's own unit. */
export type GoodsLine = { item: string; quantity: number };
/** What a kind says of its goods: the lines it carries, and for each stage where a company may place them the
 * words it may use there. A stage not named holds `free` always. */
export type GoodsKind = {
  /** The lines at the record's own word: where a part is on its way, that part, else every line not delivered. */
  lines: (record: FlowRecord) => GoodsLine[];
  /** The lines that left for good (the parts delivered). */
  out: (record: FlowRecord) => GoodsLine[];
  /** The lines held back while a part is on its way, and the status whose word they hold; no lines, no part on its way. */
  rest: (record: FlowRecord) => { lines: GoodsLine[]; status: string };
  /** Whether the record's goods stay out whatever its status says (they left and nobody has received them back). */
  pinned: (record: FlowRecord) => boolean;
  at: Record<string, readonly GoodsWord[]>;
};

const STATUSES = 20;
/** The bounds the config's schema holds: a kind's statuses and ways, the rules in all, a status's name, a key's length. The ways are the statuses and the stage's own, each with a way to every other, so that a stage left free never meets the limit. */
export const FLOW_LIMITS = {
  statuses: STATUSES,
  moves: (STATUSES + 1) * STATUSES,
  rules: 20,
  name: 40,
  key: 32,
} as const;

/** A status's key: 1 to 32 of `a-z`, digits and `-`, a letter first. */
export const flowKeySchema = z
  .string()
  .regex(new RegExp(`^[a-z][a-z0-9-]{0,${FLOW_LIMITS.key - 1}}$`));
const wordSchema = z.string().trim().min(1).max(FLOW_LIMITS.name);
/** The colours a company may give a step, by name, never a hex: the four the app's meanings draw and the nine hues the departments draw. */
export const FLOW_COLOURS = [
  'info',
  'success',
  'warning',
  'danger',
  'hue-1',
  'hue-2',
  'hue-3',
  'hue-4',
  'hue-5',
  'hue-6',
  'hue-7',
  'hue-8',
  'hue-9',
] as const;
export type FlowColour = (typeof FLOW_COLOURS)[number];
/** A department's colour slot (1 to 9) as the hue a step is drawn in: `hue-<slot>`, the one place the two are joined. */
export const hueOfSlot = (slot: number): FlowColour => `hue-${slot}` as FlowColour;
/** The icons a company may give a step, by name from this list, never a free name: the six the legacy app's order statuses carry and the six the design's statuses carry (Tabler's, drawn by the page). */
export const FLOW_ICONS = [
  'clipboard-list',
  'check',
  'package',
  'truck-delivery',
  'package-export',
  'file-off',
  'pencil',
  'file-plus',
  'circle-check',
  'truck',
  'clock',
  'circle-x',
] as const;
export type FlowIcon = (typeof FLOW_ICONS)[number];
export const flowStatusSchema = z.strictObject({
  key: flowKeySchema,
  stage: flowKeySchema,
  word: z.strictObject({ vi: wordSchema, en: wordSchema }),
  /** The colour the status is drawn in, wherever it shows; none, its stage's colour. */
  colour: z.enum(FLOW_COLOURS).optional(),
  /** The icon the status's badge draws before its word, wherever it shows; none, no icon. */
  icon: z.enum(FLOW_ICONS).optional(),
  /** The act that brings a record here, as the button names it ("Bắt đầu giao" for "Đang giao"); none, credo's words, or "Chuyển sang" and the status's name. Bounded as the name is. */
  act: z.strictObject({ vi: wordSchema, en: wordSchema }).optional(),
  /** Kept readable so no stored company breaks; it no longer changes a look: the button that brings a record here is drawn in the status's own `colour`. */
  actColour: z.enum(FLOW_COLOURS).optional(),
  /** Whose turn it was, as an older version saved it: read and dropped. Who presses each step says it (`presses`). */
  turn: z.unknown().optional(),
  /** A step beside the path: reached from the step before it, left to the step after it or back. The path passes it by. */
  aside: z.literal(true).optional(),
  /** The question the presses of a record standing here answer, said over them. */
  ask: z.strictObject({ vi: wordSchema, en: wordSchema }).optional(),
});
/** A status as it is read: what an older version saved and nothing asks any more is left behind. */
const readStatusSchema = flowStatusSchema.transform(({ turn: _turn, ...status }) => status);
const savedKindSchema = z.strictObject({
  statuses: z.array(readStatusSchema).max(FLOW_LIMITS.statuses),
  moves: z.array(z.tuple([flowKeySchema, flowKeySchema])).max(FLOW_LIMITS.moves),
  /** At each status, where the goods of a record are: a word of `GOODS`, which the check reads. */
  goods: z.record(flowKeySchema, z.string().max(20)).optional(),
  /** The company confirms an order first, its goods set aside, and gives it to a driver and a day later. */
  confirmFirst: z.literal(true).optional(),
  /** The status a give to a driver lands the order on: a status of the confirmed stage, whose act is the give's word. */
  given: flowKeySchema.optional(),
  /** The status a carrier's send lands the order on: a status of the confirmed stage, or `null` for none (the order keeps its step). Not set, `outsideSentAt` says which. */
  carrierSent: flowKeySchema.nullable().optional(),
  /** The one status a record is given, or sent outside, from; none, any. */
  giveFrom: flowKeySchema.optional(),
  /** The status what is left goes to once a part is delivered; none, where the record stood at the give. */
  rest: flowKeySchema.optional(),
  /** How a record with a part delivered reads until it is whole, under the key `parted`; none, its status. */
  parted: flowStatusSchema.pick({ word: true, colour: true, icon: true }).optional(),
  /** The office's report of a delivery, as an older version switched it on: read and dropped. A list at the note's
   * "delivered" says who of the office may report one (`presses`). */
  officeDelivered: z.unknown().optional(),
});
const kindConfigSchema = savedKindSchema.transform(({ officeDelivered: _office, ...kind }) => kind);
export const flowRuleSchema = z.strictObject({
  key: flowKeySchema,
  when: z.strictObject({ kind: flowKeySchema, status: flowKeySchema }),
  then: z.strictObject({
    link: flowKeySchema,
    status: flowKeySchema,
    /** The rule is credo's own: it needs no way among the moves, which are what a person presses. */
    jumps: z.literal(true).optional(),
    /** The linked record goes back where it stood (`FlowKind.stood`), and `status` is not read. */
    back: z.literal(true).optional(),
  }),
});
/** A company's statuses and moves for each kind, and its rules between kinds. */
export const flowConfigSchema = z.strictObject({
  kinds: z.record(flowKeySchema, kindConfigSchema),
  rules: z.array(flowRuleSchema).max(FLOW_LIMITS.rules),
});
export type FlowConfig = z.infer<typeof flowConfigSchema>;

export type FlowProblem =
  | 'shape'
  | 'unknown-kind'
  | 'unknown-stage'
  | 'unknown-status'
  | 'duplicate-status'
  | 'wrong-stage'
  | 'finished-status'
  | 'bad-move'
  | 'unreachable'
  | 'duplicate-rule'
  | 'no-link'
  | 'never-found'
  | 'no-way'
  | 'no-button'
  | 'unentered'
  | 'loop'
  | 'goods-kind'
  | 'goods-status'
  | 'goods-word'
  | 'goods-unsaid'
  | 'confirm-first'
  | 'given-status'
  | 'carrier-status';
export type FlowChecked = { flow: FlowConfig } | { problem: FlowProblem; at: string };

/** Every status of a kind and its stage: each stage's own (its key is the stage's name), then the company's. A kind this version does not know has none. */
export const statusStages = (kinds: FlowKinds, config: FlowConfig, kind: string) =>
  new Map<string, string>(
    !Object.hasOwn(kinds, kind)
      ? []
      : [
          ...Object.keys(kinds[kind].stands).map((stage) => [stage, stage] as const),
          ...(config.kinds[kind]?.statuses ?? []).map(({ key, stage }) => [key, stage] as const),
        ],
  );

/** The static check: a config the kinds can run, or the first thing wrong with it and where. It reads
 * only the kinds' declarations, so a config it passes never refuses a person's press for a rule. Nothing
 * outside the tests calls it: a company stores its line, and the tests prove with it that `flowOfLine`
 * makes a config the kinds can run. */
export function checkFlow(kinds: FlowKinds, input: unknown): FlowChecked {
  const parsed = flowConfigSchema.safeParse(input);
  if (!parsed.success) return { problem: 'shape', at: parsed.error.issues[0].path.join('.') };
  return checkFlowMeaning(kinds, parsed.data);
}

/** The check of what a config means, over one already read: what is stored (read by `storedOf`, which
 * keeps a field this version does not know) is judged by its statuses, moves and rules, never by the
 * strict shape a request is read by. */
export function checkFlowMeaning(kinds: FlowKinds, flow: FlowConfig): FlowChecked {
  const bad = (problem: FlowProblem, at: string) => ({ problem, at });
  for (const [kind, { statuses, moves, goods, confirmFirst, given, carrierSent }] of Object.entries(
    flow.kinds,
  )) {
    if (!Object.hasOwn(kinds, kind)) return bad('unknown-kind', kind);
    const { stands, ends } = kinds[kind];
    // confirming first is asked of a kind with a confirm button
    if (confirmFirst && !kinds[kind].buttons.confirm) return bad('confirm-first', kind);
    // the given status is one of the confirmed stage, on a kind whose confirmed orders are sent
    if (given !== undefined) {
      const at = statuses.find(({ key }) => key === given);
      if (!kinds[kind].buttons.send || at?.stage !== kinds[kind].buttons.send.to)
        return bad('given-status', `${kind}/${given}`);
    }
    // a carrier's send lands as a give does, or nowhere
    if (carrierSent !== undefined) {
      const at = statuses.find(({ key }) => key === carrierSent);
      if (
        !kinds[kind].buttons.send ||
        (carrierSent !== null && at?.stage !== kinds[kind].buttons.send.to)
      )
        return bad('carrier-status', `${kind}/${carrierSent}`);
    }
    const seen = new Set<string>();
    for (const { key, stage } of statuses) {
      if (!Object.hasOwn(stands, stage)) return bad('unknown-stage', `${kind}/${key}`);
      if (seen.has(key)) return bad('duplicate-status', `${kind}/${key}`);
      seen.add(key);
      if (Object.hasOwn(stands, key) && key !== stage) return bad('wrong-stage', `${kind}/${key}`);
      if (ends.includes(stage) && key !== stage) return bad('finished-status', `${kind}/${key}`);
    }
    const all = statusStages(kinds, flow, kind);
    for (const [from, to] of moves) {
      if (!all.has(from) || !all.has(to)) return bad('unknown-status', `${kind}/${from}>${to}`);
      if (from === to || all.get(from) !== all.get(to))
        return bad('bad-move', `${kind}/${from}>${to}`);
    }
    // where a rule of credo's own takes a record: reached with no way among the moves
    const jumped = flow.rules
      .filter(({ then }) => then.link === kind && (then.jumps === true || then.back === true))
      .map(({ then }) => then.status);
    // with such a rule, the step a give lands on is one too: the give reaches it, never a move
    const own = jumped.length > 0 && given !== undefined ? [...jumped, given] : jumped;
    for (const [key, stage] of all) {
      // reach every status from its stage's own by the moves
      const reached = new Set([stage, ...own]);
      for (let grew = true; grew;) {
        grew = false;
        for (const [from, to] of moves) {
          if (reached.has(from) && !reached.has(to)) {
            reached.add(to);
            grew = true;
          }
        }
      }
      if (!reached.has(key)) return bad('unreachable', `${kind}/${key}`);
    }
    if (goods) {
      const at = kinds[kind].goods?.at;
      if (!at) return bad('goods-kind', kind);
      for (const [key, word] of Object.entries(goods)) {
        const allowed = at[all.get(key) ?? ''];
        if (!allowed) return bad('goods-status', `${kind}/${key}`);
        if (!allowed.includes(word as GoodsWord))
          return bad('goods-word', `${kind}/${key}=${word}`);
      }
      for (const [key, stage] of all) {
        if (at[stage] && !Object.hasOwn(goods, key)) return bad('goods-unsaid', `${kind}/${key}`);
      }
    }
  }
  const held = (kind: string) => statusStages(kinds, flow, kind);
  const moves = (kind: string) => flow.kinds[kind]?.moves ?? [];
  const entered = new Set<string>();
  for (const [kind, { starts, buttons }] of Object.entries(kinds)) {
    for (const stage of starts) entered.add(`${kind}/${stage}`);
    for (const { to, rule } of Object.values(buttons)) if (!rule) entered.add(`${kind}/${to}`);
  }
  const keys = new Set<string>();
  const edges = new Map<string, string[]>();
  for (const { key, when, then } of flow.rules) {
    if (!Object.hasOwn(kinds, when.kind)) return bad('unknown-kind', key);
    const kind = kinds[when.kind];
    if (then.link !== kind.link.kind) return bad('no-link', key);
    const from = held(when.kind).get(when.status);
    const to = held(then.link).get(then.status);
    if (from === undefined || to === undefined) return bad('unknown-status', key);
    const slot = `${when.kind}/${when.status}/${then.link}`;
    if (keys.has(slot) || keys.has(key)) return bad('duplicate-rule', key);
    keys.add(slot).add(key);
    const stands = kind.stands[from];
    if (stands === null) return bad('never-found', key);
    if (then.jumps === true || then.back === true) {
      // credo's own rule between a note and its order: no way among the moves is asked of it
    } else if (to === stands) {
      for (const [other, stage] of held(then.link)) {
        const way = moves(then.link).some(([f, t]) => f === other && t === then.status);
        if (stage === stands && other !== then.status && !way) return bad('no-way', key);
      }
    } else if (
      !Object.values(kinds[then.link].buttons).some(
        (b) => b.to === to && b.rule?.includes(from) && b.from.includes(stands),
      )
    ) {
      return bad('no-button', key);
    }
    entered.add(`${then.link}/${to}`);
    edges.set(`${when.kind}/${when.status}`, [
      ...(edges.get(`${when.kind}/${when.status}`) ?? []),
      `${then.link}/${then.status}`,
    ]);
  }
  for (const [kind, { stands }] of Object.entries(kinds)) {
    const missing = Object.keys(stands).find((stage) => !entered.has(`${kind}/${stage}`));
    if (missing) return bad('unentered', `${kind}/${missing}`);
  }
  const done = new Set<string>();
  const walk = (node: string, path: string[]): string | undefined => {
    if (path.includes(node)) return node;
    if (done.has(node)) return undefined;
    for (const next of edges.get(node) ?? []) {
      const found = walk(next, [...path, node]);
      if (found) return found;
    }
    done.add(node);
    return undefined;
  };
  for (const node of edges.keys()) {
    const found = walk(node, []);
    if (found) return bad('loop', found);
  }
  return { flow };
}
