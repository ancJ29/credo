import type { Ref } from '@credo/shared';
import type { Page } from '../nav';

/** A page of a record and the right that opens it. */
type RecordPage = {
  right: Page['id'];
  address: (ref: Ref) => string;
  /** A page made for a phone and a tablet alone (its route's `phoneOnly`). */
  phoneOnly?: true;
};

/** The pages of each kind of record a history line leads to, inside the app: the office's first, then,
 * for a delivery, the person's own. */
const RECORD_PAGES: Record<Ref['kind'], readonly RecordPage[]> = {
  order: [{ right: 'orders', address: ({ id }) => `/orders/${id}` }],
  delivery: [
    { right: 'deliveries', address: ({ id }) => `/deliveries/${id}` },
    { right: 'my-deliveries', address: ({ id }) => `/my-deliveries/${id}`, phoneOnly: true },
  ],
  driverDay: [
    { right: 'deliveries', address: ({ id, day }) => `/deliveries/${day}/drivers/${id}` },
  ],
  customer: [{ right: 'customers', address: ({ id }) => `/customers/${id}` }],
  product: [{ right: 'products', address: ({ id }) => `/products/${id}` }],
};

/** Where a history line on a record leads: its first page that `may` opens, the office's one where no
 * right is asked; none where no page opens (on a PC, `wide`, a page made for a phone does not), and none
 * for a kind a newer release added (its code is drawn with no link). */
export const recordAddress = (
  ref: Ref,
  may: (right: Page['id']) => boolean = () => true,
  wide = false,
) =>
  (RECORD_PAGES as Partial<typeof RECORD_PAGES>)[ref.kind]
    ?.find(({ right, phoneOnly }) => may(right) && !(wide && phoneOnly))
    ?.address(ref);
