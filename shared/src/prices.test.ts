import { describe, expect, it } from 'vitest';
import { newFiledId } from './ids';
import { deliveryRequestSchema, orderSchema } from './orders';
import { type PermissionLayer } from './permissions';
import {
  heldTagFor,
  markedVersion,
  priceSightOf,
  PRICE_MARKS,
  type PriceSight,
  withheldFrom,
} from './prices';
import { closedDaySchema, reconciliationSchema } from './reconciliations';
import { copyQuerySchema } from './wire';

const ULID = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
const DAY = '2026-12-22';
const person = (permissions: PermissionLayer = {}, root = false) => ({ root, permissions });

const lines = [
  {
    productId: ULID,
    code: 'VT-1',
    name: 'Xi măng',
    unit: 'bao',
    quantity: 2,
    price: 95000,
    amount: 190000,
  },
  {
    productId: ULID,
    code: 'DV-1',
    name: 'Phí',
    unit: 'lần',
    quantity: 1,
    price: 50000,
    amount: 50000,
  },
];
const order = {
  id: newFiledId('orders', DAY, ULID),
  number: 'DH-261222-001',
  day: DAY,
  state: 'confirmed',
  customer: { walkIn: true, name: 'Anh Hùng', extra: {} },
  lines,
  total: 240000,
  request: null,
  delivered: [
    { id: newFiledId('deliveries', DAY, ULID), number: 'GH-261222-001', day: DAY, lines },
  ],
  payments: [
    {
      id: ULID,
      amount: 1000,
      day: DAY,
      method: 'cash',
      by: { id: null, code: null, name: 'root' },
      at: 1,
    },
  ],
  madeAt: 1,
  extra: {},
};
const delivery = {
  id: newFiledId('deliveries', DAY, ULID),
  number: 'GH-261222-001',
  day: DAY,
  state: 'waiting',
  driver: { id: ULID, code: 'NV-1', name: 'Tùng' },
  order: { id: order.id, day: DAY, number: order.number },
  customer: order.customer,
  lines,
  total: 240000,
  madeAt: 1,
  extra: {},
};
const closed = {
  id: ULID,
  day: DAY,
  driver: delivery.driver,
  requests: [{ id: delivery.id, number: delivery.number, total: 240000 }],
  toCollect: 240000,
  handedIn: 240000,
  difference: 0,
  closedBy: { id: null, code: null, name: 'root' },
  closedAt: 1,
};
const product = {
  id: ULID,
  code: 'VT-1',
  name: 'Xi măng',
  unit: 'bao',
  price: 95000,
  stocked: true,
  extra: {},
};

describe('who is sent which money', () => {
  it('sends every price to who holds the right and to the root, the collected sum alone to who delivers or closes a day, and nothing to the rest', () => {
    expect(priceSightOf(person({ 'prices.canView': true }))).toBe('prices');
    expect(priceSightOf(person({}, true))).toBe('prices');
    expect(priceSightOf(person({ 'deliveries.canDeliver': true }))).toBe('collect');
    expect(priceSightOf(person({ 'deliveries.canEdit': true }))).toBe('collect');
    expect(priceSightOf(person({ 'orders.canView': true }))).toBe('none');
    // the price right wins over the two that collect
    expect(priceSightOf(person({ 'prices.canView': true, 'deliveries.canDeliver': true }))).toBe(
      'prices',
    );
  });
});

describe('a list’s version tells the sight it was made for', () => {
  it('leaves the version of a full sight and of an empty list as it is, and puts the sight’s letter after the tag of any other', () => {
    expect(markedVersion(ULID, 'prices')).toBe(ULID);
    expect(markedVersion('', 'none')).toBe('');
    expect(markedVersion(ULID, 'collect')).toBe(`${ULID}.${PRICE_MARKS.collect}`);
    expect(markedVersion(ULID, 'none')).toBe(`${ULID}.${PRICE_MARKS.none}`);
    for (const sight of ['prices', 'collect', 'none'] as const) {
      expect(copyQuerySchema.safeParse({ version: markedVersion(ULID, sight) }).success).toBe(true);
    }
  });

  it('names the tag a device holds only where its copy was made for the sight asking', () => {
    const sights: PriceSight[] = ['prices', 'collect', 'none'];
    for (const sight of sights) {
      expect(heldTagFor(markedVersion(ULID, sight), sight)).toBe(ULID);
      for (const other of sights.filter((one) => one !== sight)) {
        expect(heldTagFor(markedVersion(ULID, other), sight)).toBeNull();
      }
    }
    // a list that had no write holds `''` for a full sight
    expect(heldTagFor('', 'prices')).toBe('');
    // a version of the staff's form is no list's
    expect(heldTagFor('a.b.c', 'prices')).toBeNull();
  });
});

describe('what a person is sent of a record’s money', () => {
  it('is the value itself for a full sight', () => {
    const value = { moved: { a: { data: { records: [{ v: ULID, record: order }] } } } };
    expect(withheldFrom(value, 'prices')).toBe(value);
  });

  it('takes a product’s price off, wherever it stands, and leaves an order’s line (no `stocked`) to its own rule', () => {
    const sent = withheldFrom(
      { records: [{ v: ULID, record: product }], copy: { before: '', after: ULID } },
      'none',
    );
    expect(sent.records[0].record).toEqual({ ...product, price: undefined });
    expect('price' in sent.records[0].record).toBe(false);
    expect(sent.copy).toEqual({ before: '', after: ULID });
  });

  it('takes an order’s prices, amounts, total and payments off, and the parts’ lines too, and still reads as an order', () => {
    const sent = withheldFrom(
      { v: ULID, record: order, request: { v: ULID, record: delivery } },
      'collect',
    );
    expect(sent.record.lines.every((line) => !('price' in line) && !('amount' in line))).toBe(true);
    expect(sent.record).not.toHaveProperty('total');
    expect(sent.record).not.toHaveProperty('payments');
    expect(sent.record.delivered[0].lines.some((line) => 'price' in line || 'amount' in line)).toBe(
      false,
    );
    expect(orderSchema.safeParse(sent.record).success).toBe(true);
    // an order with no part delivered and no payment is read as one
    const { delivered: _parts, payments: _paid, ...plain } = order;
    expect(withheldFrom(plain, 'none')).not.toHaveProperty('total');
    // what it does not hold of money stays
    expect(sent.record.lines.map((line) => line.quantity)).toEqual([2, 1]);
    expect(sent.record.customer).toEqual(order.customer);
  });

  it('sends in place of an order’s total and payments the payment state they make, for each state, and none where the order shows none', () => {
    const paid = (record: object, sight: 'collect' | 'none' = 'none') =>
      (withheldFrom(record, sight) as { paid?: string }).paid;
    const pay = (amount: number, cancelled?: true) => ({
      ...order.payments[0],
      amount,
      ...(cancelled && { cancelled: { at: 2, by: order.payments[0].by } }),
    });
    expect(paid(order)).toBe('partial');
    expect(paid(order, 'collect')).toBe('partial');
    expect(paid({ ...order, payments: [pay(240000)] })).toBe('paid');
    expect(paid({ ...order, payments: [pay(300000)] })).toBe('paid');
    expect(paid({ ...order, payments: undefined })).toBe('unpaid');
    expect(paid({ ...order, payments: [pay(1000, true)] })).toBe('unpaid');
    // a draft holding no payment, and an order of products with no price, show none
    expect(paid({ ...order, state: 'draft', payments: undefined })).toBeUndefined();
    const { total: _total, ...unpriced } = order;
    expect(paid(unpriced)).toBeUndefined();
    // the state is sent with no sum, and the record still reads as an order
    const sent = withheldFrom(order, 'none');
    expect(JSON.stringify(sent)).not.toMatch(/"(total|payments|price|amount)"/);
    expect(orderSchema.safeParse(sent).success).toBe(true);
    // who sees the prices is sent the order itself, with no state added
    expect(withheldFrom(order, 'prices')).toBe(order);
  });

  it('keeps a delivery’s total for who collects and takes it for who does not, and its lines’ prices from both, and the record still reads as a delivery', () => {
    const collects = withheldFrom(delivery, 'collect');
    expect(collects.total).toBe(240000);
    expect(collects.lines.some((line) => 'price' in line || 'amount' in line)).toBe(false);
    expect(deliveryRequestSchema.safeParse(collects).success).toBe(true);
    const none = withheldFrom(delivery, 'none');
    expect(none).not.toHaveProperty('total');
    expect(deliveryRequestSchema.safeParse(none).success).toBe(true);
  });

  it('sends what is left to collect to who is sent the total, and takes it from who is not, on a note and on a closed day’s', () => {
    const lowered = { ...delivery, collect: 100000 };
    expect(withheldFrom(lowered, 'collect').collect).toBe(100000);
    expect(withheldFrom(lowered, 'none')).not.toHaveProperty('collect');
    const day = { ...closed, requests: [{ ...closed.requests[0], collect: 0 }] };
    expect(withheldFrom(day, 'collect').requests[0].collect).toBe(0);
    expect(withheldFrom(day, 'none').requests[0]).not.toHaveProperty('collect');
    expect(reconciliationSchema.safeParse(withheldFrom(day, 'none')).success).toBe(true);
  });

  it('keeps a closed day’s sums for who collects and takes them, with each note’s total, from who does not', () => {
    expect(withheldFrom(closed, 'collect')).toEqual(closed);
    const none = withheldFrom(closed, 'none');
    expect(none).not.toHaveProperty('toCollect');
    expect(none).not.toHaveProperty('handedIn');
    expect(none).not.toHaveProperty('difference');
    expect(none.requests[0]).not.toHaveProperty('total');
    expect(none.requests[0].number).toBe(delivery.number);
    expect(reconciliationSchema.safeParse(none).success).toBe(true);
    expect(closedDaySchema.safeParse(none).success).toBe(true);
  });

  it('changes nothing it was given, and leaves what holds no money, as it is', () => {
    const before = structuredClone({ order, delivery, closed, product });
    const kept = { name: 'x', list: [1, 'a', null], when: new Date(0), note: undefined };
    withheldFrom({ order, delivery, closed, product, kept }, 'none');
    expect({ order, delivery, closed, product }).toEqual(before);
    expect(withheldFrom(kept, 'none')).toEqual(kept);
    expect(withheldFrom('text', 'none')).toBe('text');
    expect(withheldFrom(null, 'none')).toBeNull();
    // an object that is not a record of money, with the keys of one, keeps them
    expect(withheldFrom({ id: 'not-filed', lines: [{ price: 1 }], total: 5 }, 'none')).toEqual({
      id: 'not-filed',
      lines: [{ price: 1 }],
      total: 5,
    });
    expect(withheldFrom({ id: 1, requests: [], toCollect: 3 }, 'none')).toEqual({
      id: 1,
      requests: [],
      toCollect: 3,
    });
  });
});
