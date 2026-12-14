import { CUSTOMER_KIND, PRODUCT_KIND } from './lists';
import { ORDER_KIND, REQUEST_KIND } from './orders';
import { CLOSED_DAY_KIND } from './reconciliations';
import { type RecordKind } from './schema-forms';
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
} as const satisfies Record<string, RecordKind>;
