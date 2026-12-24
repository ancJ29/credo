import { filedKindOf } from './ids';
import { type Order, paymentShown, paymentStateOf } from './orders';
import { can, type PermissionLayer } from './permissions';
import { type Plain, walked, without } from './walked';

/**
 * What a person is sent of the money in a company's records: every price, amount and total (`prices`,
 * who holds `prices.canView`); the sum a delivery collects and a driver's day's cash besides (`collect`, who
 * delivers or closes a driver's day); or neither (`none`). The one rule, for the back end and the fake.
 */
export type PriceSight = 'prices' | 'collect' | 'none';

/** What decides a sight: the root, and the rights a person holds. */
type Viewer = { root: boolean; permissions: PermissionLayer };

/** The sight a person has. */
export function priceSightOf(user: Viewer): PriceSight {
  if (can(user, 'prices.canView')) return 'prices';
  return can(user, 'deliveries.canDeliver') || can(user, 'deliveries.canEdit') ? 'collect' : 'none';
}

/** The letter each narrowed sight puts after a copy's version, so a right given or taken away makes the version
 * held another and brings the whole list at the next ask. A full sight adds none: it is what a device held before. */
export const PRICE_MARKS = { collect: 'c', none: 'n' } as const;

/** A list's version as the one it is sent to is told it: the tag, and the sight's letter after a dot where the
 * sight is narrowed. A list no write has made (`''`) has no price to withhold, so its version stays. */
export const markedVersion = (version: string, sight: PriceSight) =>
  version === '' || sight === 'prices' ? version : `${version}.${PRICE_MARKS[sight]}`;

/** The tag a version a device holds names, for the sight asking: the version itself where it was made for that
 * sight, else none, since the device holds a list made for another. */
export function heldTagFor(held: string, sight: PriceSight): string | null {
  const [tag = '', mark, ...rest] = held.split('.');
  if (rest.length > 0) return null;
  if (sight === 'prices') return mark === undefined ? tag : null;
  return mark === PRICE_MARKS[sight] ? tag : null;
}

/** The lines of a record that holds some, each without its price and amount. */
const barelined = (lines: Plain[]) => lines.map((line) => without(line, ['price', 'amount']));

/** What one record holds of money, taken off, by what the record is; the record itself where it is none of them. */
function bare(record: Plain, sight: PriceSight): Plain {
  const { id } = record;
  const filed = typeof id === 'string' ? filedKindOf(id) : null;
  const lines = record['lines'] as Plain[] | undefined;
  if (filed === 'orders' && Array.isArray(lines)) {
    const parts = record['delivered'] as { lines: Plain[] }[] | undefined;
    // The state the person would have read from the sums goes in their place, the sums not.
    const order = record as Pick<Order, 'state' | 'total' | 'payments' | 'paid'>;
    return {
      ...without(record, ['total', 'payments']),
      ...(paymentShown(order) && { paid: paymentStateOf(order) }),
      lines: barelined(lines),
      ...(parts && { delivered: parts.map((part) => ({ ...part, lines: barelined(part.lines) })) }),
    };
  }
  if (filed === 'deliveries' && Array.isArray(lines)) {
    return {
      ...(sight === 'collect' ? record : without(record, ['total', 'collect'])),
      lines: barelined(lines),
    };
  }
  const requests = record['requests'] as Plain[] | undefined;
  if (Array.isArray(requests) && 'closedBy' in record && sight === 'none') {
    return {
      ...without(record, ['toCollect', 'handedIn', 'difference']),
      requests: requests.map((one) => without(one, ['total', 'collect'])),
    };
  }
  if ('stocked' in record && 'unit' in record && 'code' in record)
    return without(record, ['price']);
  return record;
}

/**
 * What a person of this sight is sent of `value`: every product, order, delivery and closed day in it (however
 * deep, in a copy, a write's answer or a conflict's current record) without the money their sight does not
 * hold. A product loses its price; an order its lines' prices and amounts, its total and its payments (the payment state `paid` goes in their place); a delivery
 * its lines' prices and amounts and, unless the sight collects, its total and what is left to collect; a closed day, unless the sight
 * collects, what was to be collected, handed in and the difference, and each note's two figures. A full sight is sent
 * `value` itself; for any other it is copied, never changed.
 */
export function withheldFrom<T>(value: T, sight: PriceSight): T {
  return sight === 'prices' ? value : (walked(value, (record) => bare(record, sight)) as T);
}
