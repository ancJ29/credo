import {
  type FlowConfig,
  type FlowKinds,
  type FlowRecord,
  GOODS,
  type GoodsKind,
  type GoodsLine,
  type GoodsWord,
  statusStages,
} from './flow-config';

export const goodsWordIsValid = (word: unknown): word is GoodsWord =>
  typeof word === 'string' && Object.hasOwn(GOODS, word);

/** Whether a company keeps stock: its orders' goods table holds a word other than `free` at some status. */
export const keepsStock = (config: FlowConfig) =>
  Object.values(config.kinds['order']?.goods ?? {}).some((word) => word !== 'free');

/** The statuses as the engine runs them while the company keeps no stock: no kind holds a goods table. The stored config is
 * not changed; a config with no table is returned as it is. */
export const withoutGoods = (config: FlowConfig): FlowConfig =>
  Object.values(config.kinds).every((kind) => kind.goods === undefined)
    ? config
    : {
        ...config,
        kinds: Object.fromEntries(
          Object.entries(config.kinds).map(([key, { goods: _goods, ...rest }]) => [key, rest]),
        ),
      };

/** What a record's goods did to one item's figures, in thousandths of its unit. */
export type GoodsItem = { item: string; hand: number; held: number };
/** One record's goods moving from a word to another, and what it did to each item. */
export type GoodsChange = {
  kind: string;
  id: string;
  from: GoodsWord;
  to: GoodsWord;
  items: GoodsItem[];
};

const thousandths = (quantity: number) => Math.round(quantity * 1000);

/** Where a company places the goods of a kind's record at a status: its table's word where the stage allows it,
 * else `free`. The one function the engine and the page of the statuses both ask. */
export function goodsAt(kinds: FlowKinds, config: FlowConfig, kind: string, status: string) {
  const stage = statusStages(kinds, config, kind).get(status);
  const allowed = stage === undefined ? undefined : kinds[kind].goods?.at[stage];
  const table = config.kinds[kind]?.goods;
  const word = table && Object.hasOwn(table, status) ? table[status] : undefined;
  return allowed && goodsWordIsValid(word) && allowed.includes(word) ? word : ('free' as const);
}

/** Goods of some lines at one word. A record's goods are up to three of these: what is on its way or whole (at the
 * record's own word), what is held back while a part is on its way (at the word of the status it stood at), and what left
 * for good (always `out`). */
export type GoodsGroup = { lines: GoodsLine[]; word: GoodsWord };

/** What moving a record's goods from these groups to those does to each item: every group of the new over its lines,
 * less every group of the old. An item left as it was is not named. */
export function groupsDifference(before: GoodsGroup[], after: GoodsGroup[]): GoodsItem[] {
  const items = new Map<string, GoodsItem>();
  const add = (groups: GoodsGroup[], sign: 1 | -1) => {
    for (const { lines, word } of groups) {
      for (const { item, quantity } of lines) {
        const one = items.get(item) ?? { item, hand: 0, held: 0 };
        one.hand += sign * GOODS[word].hand * thousandths(quantity);
        one.held += sign * GOODS[word].held * thousandths(quantity);
        items.set(item, one);
      }
    }
  };
  add(after, 1);
  add(before, -1);
  return [...items.values()].filter(({ hand, held }) => hand !== 0 || held !== 0);
}

/** Whether a table places goods outside `free` at some status: the company keeps stock of that kind. */
const keepsGoods = (table: Record<string, string> | undefined) =>
  Object.values(table ?? {}).some((word) => word !== 'free');

/** A record's goods as its fields say them, the word of each group read as stored. */
const groupsOf = (
  goods: GoodsKind,
  record: FlowRecord,
  words: { main: GoodsWord; rest: GoodsWord },
  out: GoodsLine[],
): GoodsGroup[] => [
  { lines: goods.lines(record), word: words.main },
  { lines: goods.rest(record).lines, word: words.rest },
  { lines: out, word: 'out' },
];

/**
 * A written record of a goods kind with its word settled, and what that did to the items: the word its status
 * gives (with no table, none, but goods that are out stay out until the record leaves the stages that hold
 * them), against the word the stored record carries. A record with no lines counts from `free`, whatever word it
 * was stored with, and is never `held`; `out` it keeps, since it has left with whoever carries it. With a part on its way, the lines held back have a word
 * of their own (the status the order stood at when it was given), and the parts delivered count as out for
 * good for a company that keeps stock, and stay as they were counted for one that does not. A pinned record's goods stay `out`. Null where a
 * stored word is none this version knows.
 */
export function settleGoods(
  kinds: FlowKinds,
  config: FlowConfig,
  kind: string,
  record: FlowRecord,
  status: string,
  prior: FlowRecord | undefined,
): { record: FlowRecord; change: GoodsChange | null } | null {
  const goods = kinds[kind].goods!;
  /** Whether a record has no goods at all: nothing on its way, held back or gone. */
  const bare = (one: FlowRecord) =>
    [goods.lines(one), goods.rest(one).lines, goods.out(one)].every((lines) => lines.length === 0);
  const stored = prior && !bare(prior) ? (prior.goods ?? 'free') : 'free';
  const storedRest = prior?.restGoods ?? 'free';
  if (!goodsWordIsValid(stored) || !goodsWordIsValid(storedRest)) return null;
  const table = config.kinds[kind]?.goods;
  const wordAt = (at: string, was: GoodsWord) =>
    table
      ? goodsAt(kinds, config, kind, at)
      : was === 'out' && goods.at[record.state]?.includes('out')
        ? 'out'
        : 'free';
  const none = bare(record);
  const at = goods.pinned(record)
    ? 'out'
    : wordAt(status, none && prior?.goods === 'out' ? 'out' : stored);
  const to = none && at === 'held' ? 'free' : at;
  const held = goods.rest(record);
  // a step the order stood at that the company has since taken off reads as the order's stage, as the way back does
  const heldAt = statusStages(kinds, config, kind).has(held.status) ? held.status : record.state;
  const restTo = held.lines.length === 0 ? 'free' : wordAt(heldAt, storedRest);
  const outBefore = (prior?.goodsOut ?? []) as GoodsLine[];
  const outTo = keepsGoods(table) ? goods.out(record) : outBefore;
  const { goods: _word, restGoods: _rest, goodsOut: _out, ...rest } = record;
  const settled = {
    ...rest,
    ...(to === 'free' ? {} : { goods: to }),
    ...(restTo === 'free' ? {} : { restGoods: restTo }),
    ...(outTo.length === 0 ? {} : { goodsOut: outTo }),
  };
  const items = groupsDifference(
    prior ? groupsOf(goods, prior, { main: stored, rest: storedRest }, outBefore) : [],
    groupsOf(goods, settled, { main: to, rest: restTo }, outTo),
  );
  return {
    record: settled,
    change: items.length === 0 ? null : { kind, id: record.id, from: stored, to, items },
  };
}
