import { type FlowConfig, type FlowKinds, type FlowRecord, statusStages } from './flow-config';

/** The three words of where an order's goods are, each what one unit does to the two figures of an item: how
 * many are in the warehouse (`hand`) and how many of those are set aside for orders (`held`). */
export const GOODS = {
  free: { hand: 0, held: 0 }, // nothing is done
  held: { hand: 0, held: 1 }, // set aside, still in the warehouse
  out: { hand: -1, held: 0 }, // gone from the warehouse
  // goods received will be one more row: in: { hand: 1, held: 0 }
} as const;
export type GoodsWord = keyof typeof GOODS;
export const isGoodsWord = (word: unknown): word is GoodsWord =>
  typeof word === 'string' && Object.hasOwn(GOODS, word);

/** One item a record carries and how much, in the item's own unit. */
export type GoodsLine = { item: string; quantity: number };
/** What a kind says of its goods: the lines it carries, and for each stage where a company may place them the
 * words it may use there. A stage not named holds `free` always. */
export type GoodsKind = {
  lines: (record: FlowRecord) => GoodsLine[];
  at: Record<string, readonly GoodsWord[]>;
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
  return allowed && isGoodsWord(word) && allowed.includes(word) ? word : ('free' as const);
}

/** What moving goods of these lines from a word to another does to each item: the new word over the new
 * lines less the old word over the old ones. An item left as it was is not named. */
export function goodsDifference(
  from: GoodsWord,
  before: GoodsLine[],
  to: GoodsWord,
  after: GoodsLine[],
): GoodsItem[] {
  const items = new Map<string, GoodsItem>();
  const add = (lines: GoodsLine[], word: GoodsWord, sign: 1 | -1) => {
    for (const { item, quantity } of lines) {
      const one = items.get(item) ?? { item, hand: 0, held: 0 };
      one.hand += sign * GOODS[word].hand * thousandths(quantity);
      one.held += sign * GOODS[word].held * thousandths(quantity);
      items.set(item, one);
    }
  };
  add(after, to, 1);
  add(before, from, -1);
  return [...items.values()].filter(({ hand, held }) => hand !== 0 || held !== 0);
}

/**
 * A written record of a goods kind with its word settled, and what that did to the items: the word its status
 * gives (with no table, none, but goods that are out stay out until the record leaves the stages that hold
 * them), against the word the stored record carries. Null where the stored word is none this version knows.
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
  const stored = prior?.goods ?? 'free';
  if (!isGoodsWord(stored)) return null;
  const table = config.kinds[kind]?.goods;
  const to = table
    ? goodsAt(kinds, config, kind, status)
    : stored === 'out' && goods.at[record.state]?.includes('out')
      ? 'out'
      : 'free';
  if (stored === 'free' && to === 'free') return { record, change: null };
  const { goods: _word, ...rest } = record;
  const settled = to === 'free' ? rest : { ...rest, goods: to };
  const items = goodsDifference(stored, prior ? goods.lines(prior) : [], to, goods.lines(settled));
  return {
    record: settled,
    change: items.length === 0 ? null : { kind, id: record.id, from: stored, to, items },
  };
}
