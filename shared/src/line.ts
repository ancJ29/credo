import { z } from 'zod';
import {
  type FlowConfig,
  flowKeySchema,
  flowStatusSchema,
  type GoodsWord,
  LINE_STEPS_MAX,
} from './flow-config';

// A company's order and delivery steps as one line, the thing its settings store. `flowOfLine` makes of it
// the config the engine runs; that config is never stored or sent.

/** The order's keys and the note's that are credo's: no step of a shop's own takes one. */
const CREDO_KEYS: readonly string[] = [
  'draft',
  'confirmed',
  'given',
  'left',
  'parted',
  'waiting',
  'delivered',
  'fulfilled',
  'cancelled',
];

/** How one step reads: its word, its button's word, its colour and its icon, by a status's own bounds. */
export const lookSchema = flowStatusSchema.pick({
  word: true,
  act: true,
  colour: true,
  icon: true,
});
export type Look = z.infer<typeof lookSchema>;

/** A step a person moves to and from: its look, and `ask`, read so that a company that saved one stays readable; no
 * screen draws it. */
const askedSchema = lookSchema.extend({ ask: flowStatusSchema.shape.ask });

/** A delivery step's two names: the note's, and the order's where the order reads so too. */
const bothSchema = z.strictObject({ note: lookSchema.optional(), order: lookSchema.optional() });

export const lineSchema = z.strictObject({
  /** Left out: credo's own words. */
  draft: lookSchema.optional(),
  confirmed: askedSchema.optional(),
  /** The shop's own steps of an order, in order. `aside`: beside the path, which passes it by. */
  steps: z
    .array(askedSchema.extend({ key: flowKeySchema, aside: flowStatusSchema.shape.aside }))
    .max(LINE_STEPS_MAX),
  /** A driver named. No `order`: the order keeps its own step while the note waits. */
  given: bothSchema.optional(),
  /** There: the shop records that the goods left. */
  left: z
    .strictObject({
      note: lookSchema,
      order: lookSchema.optional(),
      /** The driver takes the goods first: a note is reported delivered, or not, only once it stands at this step. */
      first: z.literal(true).optional(),
    })
    .optional(),
  delivered: bothSchema.optional(),
  cancelled: bothSchema.optional(),
  /** Left out: orders touch no goods. Goods are held from `hold` (none: never) and leave at `out`. */
  stock: z
    .strictObject({ hold: flowKeySchema.nullable(), out: z.enum(['left', 'delivered']) })
    .optional(),
  /** The one step an order is given, or sent outside, from. Left out: any. */
  giveFrom: flowKeySchema.optional(),
  /** Where what is left goes once a part is delivered. Left out: where the order stood at the give. */
  rest: flowKeySchema.optional(),
  /** The step at which the goods are counted; the side step right after it takes what is short. Left out: none. */
  count: flowKeySchema.optional(),
  /** The company's own words for the count's button, said of no line without a count. Left out: credo's. */
  countAct: flowStatusSchema.shape.act,
  /** How an order with a part delivered reads until it is whole. Left out: its step's name. */
  parted: lookSchema.pick({ word: true, colour: true, icon: true }).optional(),
});
export type Line = z.infer<typeof lineSchema>;

/** Why a line is refused: not the shape; a step's key twice or one of credo's; goods held from no step it
 * has; goods leaving at "left" on a line without that step; orders given from no step it has, or from one
 * beside the path; what is left sent to no step it has; goods counted at a step that is not of the path, has no
 * side step right after it, or no step of the path after that one; words for the count's button where nothing
 * is counted. */
export type LineProblem =
  'shape' | 'key' | 'hold' | 'out' | 'give' | 'rest' | 'count' | 'countAct';
export type LineChecked = { line: Line } | { problem: LineProblem; at: string };

/** The steps a count at `at` goes between: the side step right after it, where an order short of something stands,
 * and the path's next step after that one; none where the line does not make them. */
export function countSteps(steps: Line['steps'], at: string) {
  const index = steps.findIndex(({ key }) => key === at);
  const beside = steps[index + 1];
  const next = steps.slice(index + 2).find(({ aside }) => !aside);
  if (index < 0 || steps[index].aside || !beside?.aside || !next) return undefined;
  return { at, short: beside.key, next: next.key };
}

/** What a line read by its shape still says wrong, or none: what is stored (read by `storedOf`, which keeps a
 * field this version does not know) is judged by this, never by the strict shape a request is read by. */
export function lineProblem({
  steps,
  left,
  stock,
  giveFrom,
  rest,
  count,
  countAct,
}: Line): { problem: LineProblem; at: string } | undefined {
  const keys = steps.map(({ key }) => key);
  const wrong = keys.find((key, at) => CREDO_KEYS.includes(key) || keys.indexOf(key) !== at);
  if (wrong !== undefined) return { problem: 'key', at: wrong };
  const has = (key: string) => key === 'confirmed' || keys.includes(key);
  if (
    giveFrom !== undefined &&
    (!has(giveFrom) || steps.some(({ key, aside }) => key === giveFrom && aside))
  )
    return { problem: 'give', at: giveFrom };
  if (rest !== undefined && !has(rest)) return { problem: 'rest', at: rest };
  if (count !== undefined && !countSteps(steps, count)) return { problem: 'count', at: count };
  if (count === undefined && countAct !== undefined) return { problem: 'countAct', at: 'countAct' };
  if (!stock) return undefined;
  const { hold, out } = stock;
  if (hold !== null && hold !== 'confirmed' && !keys.includes(hold))
    return { problem: 'hold', at: hold };
  return out === 'left' && !left ? { problem: 'out', at: out } : undefined;
}

export function checkLine(input: unknown): LineChecked {
  const parsed = lineSchema.safeParse(input);
  if (!parsed.success) return { problem: 'shape', at: parsed.error.issues[0].path.join('.') };
  const wrong = lineProblem(parsed.data);
  return wrong ?? { line: parsed.data };
}

/** A line as a request sends it: one the four checks pass. */
export const runnableLineSchema = lineSchema.superRefine((line, ctx) => {
  const wrong = lineProblem(line);
  if (wrong) ctx.addIssue({ code: 'custom', message: `${wrong.problem} at ${wrong.at}` });
});

const status = (key: string, stage: string, look: Look | undefined) => {
  if (look === undefined) return [];
  const { act, ...rest } = look;
  return [{ key, stage, ...rest, ...(act ? { act } : {}) }];
};

type Rules = FlowConfig['rules'];
const rule = (
  key: string,
  from: string,
  then: Omit<Rules[number]['then'], 'link'>,
): Rules[number] => ({
  key,
  when: { kind: 'request', status: from },
  then: { link: 'order', ...then },
});
/** The order back where it stood. */
const BACK = { status: 'confirmed', back: true } as const;

/** What a company that stored no line runs: credo's words and colours, and "Đã gửi" the note's step. */
export const DEFAULT_LINE: Line = {
  draft: { word: { vi: 'Nháp', en: 'Draft' }, colour: 'hue-1', icon: 'pencil' },
  confirmed: {
    word: { vi: 'Mới', en: 'New' },
    act: { vi: 'Chốt đơn', en: 'Place order' },
    colour: 'info',
    icon: 'file-plus',
  },
  steps: [
    {
      key: 'accepted',
      word: { vi: 'Đã xác nhận', en: 'Confirmed' },
      act: { vi: 'Xác nhận', en: 'Confirm' },
      colour: 'hue-3',
      icon: 'circle-check',
    },
    {
      key: 'ready',
      word: { vi: 'Có hàng', en: 'In stock' },
      act: { vi: 'Có hàng', en: 'Mark ready' },
      colour: 'hue-5',
      icon: 'package',
    },
  ],
  given: { note: { word: { vi: 'Đang chờ giao', en: 'Waiting' }, colour: 'hue-9', icon: 'clock' } },
  left: {
    note: {
      word: { vi: 'Đã gửi', en: 'Shipped' },
      act: { vi: 'Gửi hàng', en: 'Ship' },
      colour: 'warning',
      icon: 'truck',
    },
    order: { word: { vi: 'Đã gửi', en: 'Shipped' }, colour: 'warning', icon: 'truck' },
  },
  delivered: {
    note: { word: { vi: 'Đã giao', en: 'Delivered' }, colour: 'success', icon: 'package-export' },
    order: { word: { vi: 'Đã giao', en: 'Delivered' }, colour: 'success', icon: 'package-export' },
  },
  cancelled: {
    note: { word: { vi: 'Đã hủy', en: 'Cancelled' }, colour: 'danger', icon: 'circle-x' },
    order: {
      word: { vi: 'Đã hủy', en: 'Cancelled' },
      act: { vi: 'Hủy', en: 'Cancel' },
      colour: 'danger',
      icon: 'circle-x',
    },
  },
};

/** The config the engine runs for a line. */
export function flowOfLine(line: Line): FlowConfig {
  const { steps, given, left, delivered, cancelled, stock, giveFrom, rest, parted, count } = line;
  const counted = count === undefined ? undefined : countSteps(steps, count);
  // an order step "the goods left" only where something hangs on it
  const orderLeft =
    left && (left.order || stock?.out === 'left')
      ? (left.order ?? given?.order ?? left.note)
      : undefined;
  const act = given?.order?.act ?? given?.note?.act;
  const orderGiven = given?.order && { ...given.order, ...(act ? { act } : {}) };
  // the order's own steps, which a person moves between, one at a time, both ways
  const own = ['confirmed', ...steps.map(({ key }) => key)];
  const main = ['confirmed', ...steps.filter(({ aside }) => !aside).map(({ key }) => key)];
  const moves = main.slice(1).flatMap((key, at): [string, string][] => [
    [main[at], key],
    [key, main[at]],
  ]);
  // a step beside the path: from the one before it and back, and on to the one after, never from that one
  steps.forEach(({ key, aside }, at) => {
    if (!aside) return;
    const before = steps.slice(0, at).findLast((step) => !step.aside)?.key ?? 'confirmed';
    const after = steps.slice(at + 1).find((step) => !step.aside)?.key;
    moves.push([before, key], [key, before]);
    if (after !== undefined) moves.push([key, after]);
  });
  const path = [...own, ...(orderGiven ? ['given'] : []), ...(orderLeft ? ['left'] : [])];
  const heldFrom = !stock || stock.hold === null ? path.length : path.indexOf(stock.hold);
  const goods = stock && {
    ...Object.fromEntries(
      path.map((key, at): [string, GoodsWord] => [
        key,
        key === 'left' && stock.out === 'left' ? 'out' : at >= heldFrom ? 'held' : 'free',
      ]),
    ),
    fulfilled: 'out',
  };
  // where the order goes as its note's goods leave
  const under = orderLeft ? 'left' : orderGiven ? 'given' : undefined;
  return {
    kinds: {
      order: {
        statuses: [
          ...status('draft', 'draft', line.draft),
          ...status('confirmed', 'confirmed', line.confirmed),
          ...steps.map(({ key, ...look }) => ({ key, stage: 'confirmed', ...look })),
          ...status('given', 'confirmed', orderGiven),
          ...status('left', 'confirmed', orderLeft),
          ...status('fulfilled', 'fulfilled', delivered?.order),
          ...status('cancelled', 'cancelled', cancelled?.order),
        ],
        moves,
        ...(goods ? { goods } : {}),
        confirmFirst: true,
        ...(orderGiven ? { given: 'given' } : {}),
        carrierSent: under ?? null,
        ...(giveFrom === undefined ? {} : { giveFrom }),
        ...(rest === undefined ? {} : { rest }),
        ...(parted ? { parted } : {}),
        ...(counted ? { count: counted } : {}),
      },
      request: {
        statuses: [
          // the give's word is its button's alone: the way back to "waiting" is no give
          ...status('waiting', 'waiting', given?.note && { ...given.note, act: undefined }),
          ...status('left', 'waiting', left?.note),
          ...status('delivered', 'delivered', delivered?.note),
          ...status('cancelled', 'cancelled', cancelled?.note),
        ],
        moves: left
          ? [
              ['waiting', 'left'],
              ['left', 'waiting'],
            ]
          : [],
        ...(left?.first ? { reportFrom: 'left' } : {}),
      },
    },
    rules: [
      rule('delivered-fulfils', 'delivered', { status: 'fulfilled' }),
      rule('cancelled-frees', 'cancelled', BACK),
      ...(left && under
        ? [
            rule('on-its-way', 'left', { status: under, jumps: true }),
            rule('back-to-wait', 'waiting', orderGiven ? { status: 'given', jumps: true } : BACK),
          ]
        : []),
    ],
  };
}
