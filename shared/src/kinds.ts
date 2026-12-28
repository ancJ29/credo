import { CUSTOMER_KIND, PRODUCT_KIND } from './lists';
import type { FlowKinds } from './flow-config';
import { PHOTO_RECORD_KIND } from './photo';
import { ORDER_KIND, REQUEST_KIND } from './orders';
import { ORDER_FLOW, REQUEST_FLOW } from './orders-flow';
import { CLOSED_DAY_KIND } from './reconciliations';
import { ROUND_KIND } from './rounds';
import { newestOf, type RecordKind } from './schema-forms';
import { STOCK_KIND, STOCK_MOVE_KIND } from './stock';
import { PERSON_KIND } from './staff';

/** Every kind of record that has its form inside it, by the name a person of the code says it: the one
 * list a check reads, so that a version used twice or a first form that converts is refused. */
export const KINDS = {
  customer: CUSTOMER_KIND,
  product: PRODUCT_KIND,
  person: PERSON_KIND,
  order: ORDER_KIND,
  request: REQUEST_KIND,
  closedDay: CLOSED_DAY_KIND,
  stock: STOCK_KIND,
  stockMove: STOCK_MOVE_KIND,
  photo: PHOTO_RECORD_KIND,
  round: ROUND_KIND,
} as const satisfies Record<string, RecordKind>;

/** What the flow engine is told of each kind that has stages, under the same names as `KINDS`. */
export const FLOW_KINDS = { order: ORDER_FLOW, request: REQUEST_FLOW } as const satisfies FlowKinds;

/** The name of a kind in `KINDS`. */
export type KindName = keyof typeof KINDS;

const KIND_NAMES = Object.keys(KINDS) as KindName[];

/** The newest form of each kind, as the page says it on a call: `customer=…,product=…`. */
export const pageForms = () =>
  KIND_NAMES.map((name) => `${name}=${newestOf(KINDS[name])}`).join(',');

/**
 * Whether a page is behind for a kind of record: the header names a form of it that is not the newest, or
 * none (a release taken back, a newer page). No header is no judgement: the seeds and the checks send none.
 */
export function isBehind(header: string | undefined, kind: KindName) {
  if (header === undefined) return false;
  const held = header.split(',').find((one) => one.startsWith(`${kind}=`));
  return held?.slice(kind.length + 1) !== newestOf(KINDS[kind]);
}
