import { describe, expect, it } from 'vitest';
import {
  DEMO_CUSTOMERS,
  DEMO_DELIVERIES,
  DEMO_DELIVERY_PHOTOS,
  DEMO_NEXT_ORDER_NUMBER,
  DEMO_NEXT_REQUEST_NUMBER,
  DEMO_ORDERS,
  DEMO_PRODUCTS,
  DEMO_TODAY,
  demoId,
} from './demo';
import {
  driverNotedAs,
  driverNoteRequestSchema,
  MESSAGE_MAX,
  MESSAGE_PHOTOS_MAX,
  messagedAs,
  messageSchema,
  ORDER_KIND,
  orderSchema,
  storedOrdersSchema,
  NOTE_MAX,
  withoutDriverNote,
  cancelRequestSchema,
  receivedBackRequestSchema,
  orderReturnSchema,
  returnableOf,
  returnLineSchema,
  returnProblem,
  returnRequestSchema,
  correctionStands,
  sameGoods,
  changedSince,
  handedNote,
  markedNote,
  confirmedAlone,
  RETURNS_MAX,
  withReturn,
  addDays,
  afterPart,
  owedDayOf,
  asksByMessage,
  asShown,
  correctable,
  awaitsOffice,
  awaitsOutside,
  mayGoOutside,
  outsideDoneRequestSchema,
  mendCarrierRequestSchema,
  CARRIER_MAX,
  CARRIER_CODE_MAX,
  outsideOrderRequestSchema,
  outsideSchema,
  correctedLines,
  correctOrderRequestSchema,
  seenRequestSchema,
  goesBack,
  deliveredOf,
  isWhole,
  partOf,
  partOfLink,
  PARTS_MAX,
  restOf,
  splitRest,
  withoutRest,
  withPart,
  amountOf,
  daySchema,
  type DeliveryRequest,
  deliveryRequestSchema,
  dayCode,
  codeDayOf,
  dayNumberIn,
  documentNumberSchema,
  driversOf,
  customerIdOf,
  datedAs,
  DELIVER_DATE_REFUSED,
  isWalkIn,
  mayCancel,
  mayReopen,
  ORDER_AHEAD_DAYS,
  ORDER_BEHIND_DAYS,
  ORDER_DATE_REFUSED,
  orderableOn,
  orderCustomerSchema,
  orderDayOf,
  plannableOn,
  reopenOrderRequestSchema,
  walkInCopyOf,
  walkInRequestSchema,
  walkInSchema,
  withPlace,
  filledFrom,
  GONE_CUSTOMER,
  notedAs,
  orderAddedAs,
  isUnnamed,
  goneOf,
  goneProduct,
  newestOrdersFirst,
  moveStatusRequestSchema,
  nextDayNumber,
  numberOrder,
  ORDER_NUMBERING,
  REQUEST_NUMBERING,
  ORDER_STATES,
  type Order,
  orderLineSchema,
  totalOf,
  unpricedProduct,
  priceLines,
  REQUEST_STATES,
  firstSaveOrderRequestSchema,
  resaveOrderRequestSchema,
  saveOrderRequestSchema,
  madeDaysFor,
  serverDay,
  moveDeliveryRequestSchema,
  sendableDays,
  sendableOn,
  SEND_AHEAD_DAYS,
  sendOrderRequestSchema,
  confirmAloneRequestSchema,
  TOTAL_MAX,
  requestOrderOf,
} from './orders';
import { failDeliveryRequestSchema } from './photo';
import { addQuantities, thousandthsOf } from './quantity';
import { madeOn, newFiledId } from './ids';
import { proofIsValid } from './photo';
import type { Employee } from './staff';
import { orderRoutes, deliveryRoutes } from './wire';
import { ORDER_FLOW, orderOpen } from './orders-flow';

const cement = DEMO_PRODUCTS.find((one) => one.code === 'VT-001')!;
const sand = DEMO_PRODUCTS.find((one) => one.code === 'VT-002')!;
const fee = DEMO_PRODUCTS.find((one) => one.code === 'DV-001')!;

const TAG = '01JABCDEFGHJKMNPQRSTVWXYZ0';

describe('an order’s day', () => {
  it('An order’s day is the page’s, a real date; a request’s is on or after it', () => {
    expect(daySchema.safeParse('2026-11-04').success).toBe(true);
    expect(daySchema.safeParse('2028-02-29').success).toBe(true);
    for (const bad of ['2026-02-30', '2026-13-01', '2026-11-4', '04/11/2026', '2026-11-04T10:00']) {
      expect(daySchema.safeParse(bad).success, bad).toBe(false);
    }
    expect(sendableOn('2026-11-04', '2026-11-04', '2026-11-04')).toBe(true);
    expect(sendableOn('2026-11-04', '2026-11-04', '2026-11-05')).toBe(true);
    expect(sendableOn('2026-11-04', '2026-11-04', '2026-11-03')).toBe(false);
    expect(addDays('2026-11-04', -6)).toBe('2026-10-29');
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
  });

  it('serverDay is the calendar date of a time, in UTC, as the server reads it', () => {
    expect(serverDay(Date.UTC(2026, 11, 31, 23, 59, 59))).toBe('2026-12-31');
    expect(serverDay(Date.UTC(2027, 0, 1, 0, 0, 0))).toBe('2027-01-01');
  });
});

describe('pricing an order', () => {
  it('A line’s price is the product’s, set by the app, never typed; the total is the sum of the lines, with no VAT, discount or fee beyond a product’s own line (S1’s transport fee is one); a confirmed order keeps its prices and its customer’s name, phone and address as they were', () => {
    const priced = priceLines(
      [
        { productId: cement.id, quantity: 40 },
        { productId: sand.id, quantity: 3 },
        { productId: fee.id, quantity: 1 },
      ],
      DEMO_PRODUCTS,
      true,
    );

    expect(priced).toEqual({
      kind: 'priced',
      lines: [
        {
          productId: cement.id,
          code: 'VT-001',
          name: cement.name,
          unit: 'bao',
          price: 95_000,
          quantity: 40,
          amount: 3_800_000,
        },
        {
          productId: sand.id,
          code: 'VT-002',
          name: sand.name,
          unit: 'm³',
          price: 320_000,
          quantity: 3,
          amount: 960_000,
        },
        {
          productId: fee.id,
          code: 'DV-001',
          name: fee.name,
          unit: 'chuyến',
          price: 150_000,
          quantity: 1,
          amount: 150_000,
        },
      ],
      total: 4_910_000,
    });
    // a price or a total in a save is refused, so none is ever typed
    const save = { customerId: DEMO_CUSTOMERS[0].id, extra: {} };
    const line = { productId: cement.id, quantity: 1 };
    expect(saveOrderRequestSchema.safeParse({ ...save, lines: [line] }).success).toBe(true);
    expect(
      saveOrderRequestSchema.safeParse({ ...save, lines: [{ ...line, price: 1 }] }).success,
    ).toBe(false);
    expect(saveOrderRequestSchema.safeParse({ ...save, lines: [line], total: 1 }).success).toBe(
      false,
    );
    // the week of orders keeps each line at the price it was saved at, and the customer whole
    for (const order of DEMO_ORDERS) {
      expect(order.total).toBe(order.lines.reduce((sum, one) => sum + one.amount!, 0));
      for (const one of order.lines) expect(one.amount!).toBe(amountOf(one.price!, one.quantity));
      expect(order.customer).toEqual(
        DEMO_CUSTOMERS.find((c) => c.id === customerIdOf(order.customer)),
      );
    }
  });

  it('A first save carries no version and a save again carries the tag it read: a version that is no tag, or one on a first save, is refused', () => {
    const body = {
      customerId: DEMO_CUSTOMERS[0].id,
      lines: [{ productId: cement.id, quantity: 1 }],
      extra: {},
    };
    const tag = demoId(99);
    const id = newFiledId('orders', DEMO_TODAY, demoId(98));
    // the first save carries the page's own id, an order's, made on its day; the save again never
    expect(firstSaveOrderRequestSchema.safeParse({ ...body, id }).success).toBe(true);
    expect(firstSaveOrderRequestSchema.safeParse(body).success).toBe(false);
    expect(firstSaveOrderRequestSchema.safeParse({ ...body, id, version: tag }).success).toBe(
      false,
    );
    for (const wrong of ['x', tag, `D${id.slice(1)}`, `O20261340${tag}`, id.toLowerCase()]) {
      expect(firstSaveOrderRequestSchema.safeParse({ ...body, id: wrong }).success).toBe(false);
    }
    expect(resaveOrderRequestSchema.safeParse({ ...body, version: tag, id }).success).toBe(false);
    expect(resaveOrderRequestSchema.safeParse({ ...body, version: tag }).success).toBe(true);
    for (const version of [undefined, '', 'x', 'a'.repeat(64), tag.slice(1), 7]) {
      expect(resaveOrderRequestSchema.safeParse({ ...body, version }).success).toBe(false);
    }
  });

  it('A save carries the customer’s id and each line’s product id and quantity (0.001 to 100,000 in thousandths, 1 to 50 lines); the BFF reads both lists and prices each line; a price or total sent, a product twice, an id not in its list, or a total over 10¹⁵ is a 400', () => {
    const customerId = DEMO_CUSTOMERS[0].id;
    const save = (lines: unknown[]) =>
      saveOrderRequestSchema.safeParse({ customerId, lines, extra: {} }).success;
    const one = { productId: cement.id, quantity: 1 };
    const many = (count: number) =>
      Array.from({ length: count }, (_, i) => ({
        productId: demoId(i + 1),
        quantity: 1,
      }));

    expect(save([one])).toBe(true);
    expect(save([{ ...one, quantity: 100_000 }])).toBe(true);
    expect(save(many(50))).toBe(true);
    // no line at all is a save's only with `noLines` beside it, which the two saves' own schemas hold
    expect(
      resaveOrderRequestSchema.safeParse({ customerId, lines: [], extra: {}, version: TAG })
        .success,
    ).toBe(false);
    expect(save(many(51))).toBe(false);
    expect(save([{ ...one, quantity: 0 }])).toBe(false);
    expect(save([{ ...one, quantity: 100_001 }])).toBe(false);
    expect(save([{ ...one, quantity: 1.5 }])).toBe(true);
    expect(save([{ ...one, quantity: 0.001 }])).toBe(true);
    expect(save([{ ...one, quantity: 0.0005 }])).toBe(false);
    expect(save([{ ...one, quantity: 2.5555 }])).toBe(false);
    expect(save([one, { productId: cement.id, quantity: 2 }])).toBe(false);
    expect(priceLines([{ productId: 'nope', quantity: 1 }], DEMO_PRODUCTS, true)).toEqual({
      kind: 'unknown',
      productId: 'nope',
    });
    const dear = { ...cement, price: 10 ** 12 };
    expect(priceLines([{ productId: cement.id, quantity: 100_000 }], [dear], true).kind).toBe(
      'too-large',
    );
    expect(
      priceLines(
        [{ productId: cement.id, quantity: Math.ceil(TOTAL_MAX / 10 ** 12) }],
        [dear],
        true,
      ).kind,
    ).toBe('priced');
  });
});

describe('an add pressed again', () => {
  it('An order holds what a first save sent when its customer, each line’s product and quantity in order and its extra are the same; the day, the number and the prices are never compared', () => {
    const [order] = DEMO_ORDERS;
    const sent = {
      customerId: customerIdOf(order.customer) ?? '',
      lines: order.lines.map(({ productId, quantity }) => ({ productId, quantity })),
      extra: order.extra,
    };
    expect(orderAddedAs(sent, order)).toBe(true);
    expect(orderAddedAs({ ...sent, customerId: demoId(98) }, order)).toBe(false);
    expect(orderAddedAs({ ...sent, extra: { other: 1 } }, order)).toBe(false);
    expect(orderAddedAs({ ...sent, lines: [] }, order)).toBe(false);
    const [first, ...rest] = sent.lines;
    expect(orderAddedAs({ ...sent, lines: [{ ...first, quantity: 99 }, ...rest] }, order)).toBe(
      false,
    );
    expect(
      orderAddedAs({ ...sent, lines: [{ ...first, productId: demoId(97) }, ...rest] }, order),
    ).toBe(false);
  });

  it('An order holds what a first save sent only with the same note, none and an empty one the same', () => {
    const [order] = DEMO_ORDERS;
    const sent = {
      customerId: customerIdOf(order.customer) ?? '',
      lines: order.lines.map(({ productId, quantity }) => ({ productId, quantity })),
      extra: order.extra,
    };
    expect(orderAddedAs({ ...sent, note: '' }, order)).toBe(true);
    expect(orderAddedAs({ ...sent, note: 'Gọi trước' }, order)).toBe(false);
    expect(orderAddedAs({ ...sent, note: 'Gọi trước' }, { ...order, note: 'Gọi trước' })).toBe(
      true,
    );
  });
});

describe('a note', () => {
  it('is set, replaced, taken off by an empty one, or left as it is when none is sent', () => {
    type Held = { id: string; note?: string };
    const held: Held = { id: 'a', note: 'cũ' };
    const bare: Held = { id: 'a' };
    expect(notedAs(held, undefined)).toBe(held);
    expect(notedAs(held, 'mới')).toEqual({ id: 'a', note: 'mới' });
    expect(notedAs(held, '')).toEqual({ id: 'a' });
    expect(notedAs(bare, 'mới')).toEqual({ id: 'a', note: 'mới' });
  });
});

describe('the mark of a changed note', () => {
  const was = DEMO_DELIVERIES.find((one) => one.state === 'waiting' && one.status === undefined)!;
  const [first, ...rest] = was.lines;
  const more = [{ ...first, quantity: first.quantity + 1 }, ...rest];

  it('says the goods for other lines and the day for another day, and two changes add up', () => {
    const goods = markedNote(was, { ...was, lines: more }, 10, 'An');
    expect(goods.corrected).toEqual({ at: 10, by: 'An', what: { goods: 10 } });
    const both = markedNote(goods, { ...goods, day: '2027-01-02' }, 20, 'Bình');
    expect(both.corrected).toEqual({ at: 20, by: 'Bình', what: { goods: 10, day: 20 } });
    expect(deliveryRequestSchema.safeParse(both).success).toBe(true);
  });

  it('says the goods for a message on a note with no lines, its words or its photos, and nothing beside lines', () => {
    const bare = { ...was, lines: [], message: { text: 'ba áo' } };
    expect(markedNote(bare, { ...bare, message: { text: 'bốn áo' } }, 10, 'An').corrected).toEqual({
      at: 10,
      by: 'An',
      what: { goods: 10 },
    });
    const photo = { ...bare, message: { ...bare.message, photos: [demoId(1)] } };
    expect(markedNote(bare, photo, 10, 'An').corrected?.what).toEqual({ goods: 10 });
    const { message: _sent, ...silent } = bare;
    expect(markedNote(bare, silent, 10, 'An').corrected?.what).toEqual({ goods: 10 });
    const beside = { ...was, message: { text: 'ba áo' } };
    expect(markedNote(was, beside, 10, 'An')).toBe(beside);
  });

  it('writes none for a note’s words alone, and keeps the one the note had', () => {
    const noted = { ...was, note: 'gọi trước' };
    expect(markedNote(was, noted, 10, 'An')).toBe(noted);
    const marked = markedNote(was, { ...was, lines: more }, 10, 'An');
    expect(markedNote(marked, { ...marked, note: 'x' }, 20, 'An').corrected).toEqual(
      marked.corrected,
    );
  });

  it('is gone as the note goes to another driver', () => {
    const marked = markedNote(was, { ...was, lines: more }, 10, 'An');
    const driver = { ...was.driver, id: demoId(9999) };
    expect(handedNote(marked, driver)).toEqual({ ...was, lines: more, driver });
  });

  it('shows what changed after the change last opened, while the note waits and its driver has not set off', () => {
    const marked = markedNote(was, { ...was, lines: more }, 10, 'An');
    expect(changedSince(marked, 0)).toEqual({ day: false, goods: true });
    expect(changedSince(marked, 10)).toBeUndefined();
    const again = markedNote(marked, { ...marked, day: '2027-01-02' }, 20, 'An');
    expect(changedSince(again, 10)).toEqual({ day: true, goods: false });
    expect(changedSince({ ...marked, status: 'out' }, 0)).toBeUndefined();
    expect(changedSince({ ...marked, state: 'delivered' }, 0)).toBeUndefined();
    expect(changedSince({ ...marked, corrected: { at: 10, by: 'An' } }, 0)).toBeUndefined();
    expect(changedSince(was, 0)).toBeUndefined();
  });
});

describe('numbers', () => {
  it('Each order has a code from its first save, DH-, its day as yymmdd and a number that starts at 001 each day, each delivery request its own, GH-; a number outgrows its digits and is never given twice', () => {
    expect(dayCode(ORDER_NUMBERING, '2026-12-18', 1)).toBe('DH-261218-001');
    expect(dayCode(REQUEST_NUMBERING, '2026-12-18', 42)).toBe('GH-261218-042');
    expect(dayCode(ORDER_NUMBERING, '2026-12-18', 999)).toBe('DH-261218-999');
    expect(dayCode(ORDER_NUMBERING, '2026-12-18', 1000)).toBe('DH-261218-1000');
    expect(dayCode({ prefix: 'S7-', digits: 5 }, '2027-01-02', 3)).toBe('S7-270102-00003');
    // the data set: each order and request is numbered by its day, from 001, each number once
    const byDay = (codes: { day: string; number: string }[]) =>
      codes.map(({ day, number }) => [day, number]);
    expect(byDay(DEMO_ORDERS)).toEqual(
      DEMO_ORDERS.map(({ day }, index) => [
        day,
        dayCode(
          ORDER_NUMBERING,
          day,
          DEMO_ORDERS.slice(0, index + 1).filter((one) => one.day === day).length,
        ),
      ]),
    );
    expect(new Set(DEMO_ORDERS.map((order) => order.number)).size).toBe(DEMO_ORDERS.length);
    expect(new Set(DEMO_DELIVERIES.map((request) => request.number)).size).toBe(
      DEMO_DELIVERIES.length,
    );
    expect(DEMO_DELIVERIES.every((one) => one.number.startsWith('GH-'))).toBe(true);
    expect(DEMO_DELIVERIES.some((request) => request.state === 'cancelled')).toBe(true);
    // both shapes are read; nothing else is
    expect(documentNumberSchema.safeParse('DH-261218-001').success).toBe(true);
    expect(documentNumberSchema.safeParse('SO7-261218-1000').success).toBe(true);
    expect(documentNumberSchema.safeParse('DH-00042').success).toBe(true);
    expect(documentNumberSchema.safeParse('GH-100000').success).toBe(true);
    expect(documentNumberSchema.safeParse('DH-1').success).toBe(false);
    expect(documentNumberSchema.safeParse('XX-00001').success).toBe(false);
    expect(orderSchema.safeParse({ ...DEMO_ORDERS[0], number: 'DH-1' }).success).toBe(false);
    expect(
      deliveryRequestSchema.safeParse({ ...DEMO_DELIVERIES[0], number: 'XX-00001' }).success,
    ).toBe(false);
  });

  it('The code the demo’s next order and next request of today are given goes on from the day’s own', () => {
    const today = DEMO_ORDERS.filter((one) => one.day === DEMO_TODAY);
    expect(DEMO_NEXT_ORDER_NUMBER).toBe(dayCode(ORDER_NUMBERING, DEMO_TODAY, today.length + 1));
    expect(DEMO_NEXT_REQUEST_NUMBER.startsWith(`GH-${DEMO_TODAY.slice(2, 4)}`)).toBe(true);
    expect(DEMO_ORDERS.map((one) => one.number)).not.toContain(DEMO_NEXT_ORDER_NUMBER);
    expect(DEMO_DELIVERIES.map((one) => one.number)).not.toContain(DEMO_NEXT_REQUEST_NUMBER);
  });

  it('A code’s number is read from its right, for the day asked; a code of another day, an old code or a stray text has none', () => {
    expect(dayNumberIn('DH-261218-007', '2026-12-18')).toBe(7);
    expect(dayNumberIn('A1-9-261218-1000', '2026-12-18')).toBe(1000);
    expect(dayNumberIn('DH-261218-007', '2026-12-19')).toBe(0);
    expect(dayNumberIn('DH-00042', '2026-12-18')).toBe(0);
    expect(dayNumberIn('', '2026-12-18')).toBe(0);
  });

  it('A typed code names its day: a code of the new shape, its day part alone, with a prefix of figures, in either case', () => {
    expect(codeDayOf('DH-261029-001')).toBe('2026-10-29');
    expect(codeDayOf('  261029-003 ')).toBe('2026-10-29');
    expect(codeDayOf('S1261029-003')).toBe('2026-10-29');
    expect(codeDayOf('A1-9-261029-1000')).toBe('2026-10-29');
    expect(codeDayOf('261029-')).toBe('2026-10-29');
    expect(codeDayOf('dh-261029')).toBe('2026-10-29');
    expect(codeDayOf('261029')).toBe('2026-10-29');
    expect(codeDayOf('GH-991231-002')).toBe('2099-12-31');
  });

  it('A text that is no code of a day names none: a name, a phone, an old code, a day that is not real, two words, nothing', () => {
    for (const text of [
      'Nguyen',
      '0908220004',
      '0908 220 004',
      'DH-00042',
      '261332',
      '260230',
      'DH-261029-001 DH-261030-001',
      '261029 x',
      '1234567-1234567890',
      '',
      '   ',
    ])
      expect(codeDayOf(text), text).toBeUndefined();
  });

  it('The next number of a day is past the list’s kept count and past the highest the day holds', () => {
    const held = (...numbers: string[]) => ({
      records: numbers.map((number) => ({ record: { number } })),
    });
    expect(nextDayNumber(held(), 'orders', '2026-12-18')).toBe(1);
    expect(nextDayNumber(held('DH-00042', 'DH-261217-009'), 'orders', '2026-12-18')).toBe(1);
    expect(nextDayNumber(held('DH-261218-001', 'DH-261218-003'), 'orders', '2026-12-18')).toBe(4);
    expect(
      nextDayNumber({ numbering: { orders: 5 }, ...held('DH-261218-003') }, 'orders', '2026-12-18'),
    ).toBe(6);
    expect(
      nextDayNumber({ numbering: { orders: 2 }, ...held('SO-261218-009') }, 'orders', '2026-12-18'),
    ).toBe(10);
    expect(nextDayNumber({ numbering: { deliveries: 8 }, ...held() }, 'orders', '2026-12-18')).toBe(
      1,
    );
  });

  it('Codes sort by day, then by number as a number, an old code before every new one, the text last', () => {
    const codes = [
      'DH-261219-001',
      'DH-261218-1000',
      'DH-261218-999',
      'DH-00041',
      'DH-100000',
      'DH-00042',
      'SO-261218-002',
      'DH-261218-002',
    ];
    expect([...codes].sort(numberOrder)).toEqual([
      'DH-00041',
      'DH-00042',
      'DH-100000',
      'DH-261218-002',
      'SO-261218-002',
      'DH-261218-999',
      'DH-261218-1000',
      'DH-261219-001',
    ]);
    expect(numberOrder('x', 'y')).toBeLessThan(0);
    expect(
      newestOrdersFirst(
        { day: '2026-12-18', number: 'DH-261218-999' },
        { day: '2026-12-18', number: 'DH-261218-1000' },
      ),
    ).toBeGreaterThan(0);
    expect(
      newestOrdersFirst(
        { day: '2026-12-18', number: 'DH-00041' },
        { day: '2026-12-18', number: 'DH-261218-001' },
      ),
    ).toBeGreaterThan(0);
  });
});

describe('an order as everyone is shown it', () => {
  const sent = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request)!;
  const live = (state: DeliveryRequest['state']): DeliveryRequest => ({
    ...DEMO_DELIVERIES.find((one) => one.id === sent.request!.id)!,
    state,
  });

  it('An order has its request while that waits, is fulfilled once it is delivered, and has none when it is cancelled or not there', () => {
    expect(asShown(sent, live('waiting'))).toEqual(sent);
    expect(asShown(sent, live('delivered'))).toEqual({ ...sent, state: 'fulfilled' });
    expect(asShown(sent, live('cancelled'))).toEqual({ ...sent, request: null });
    expect(asShown(sent, undefined)).toEqual({ ...sent, request: null });
  });

  it('An order’s link shows the driver of its request, which a change of driver puts in place', () => {
    const driver = { ...sent.request!.driver, id: 'x', name: 'Another' };
    const link = { ...sent.request!, driver };
    expect(asShown(sent, { ...live('waiting'), driver })).toEqual({ ...sent, request: link });
    expect(asShown(sent, { ...live('delivered'), driver })).toEqual({
      ...sent,
      state: 'fulfilled',
      request: link,
    });
  });

  it('An order’s link shows the day of its request, which a move changes in place, while it waits or is delivered', () => {
    const moved = (state: DeliveryRequest['state']): DeliveryRequest => ({
      ...live(state),
      day: addDays(sent.request!.day, 2),
    });
    const link = { ...sent.request!, day: addDays(sent.request!.day, 2) };
    expect(asShown(sent, moved('waiting'))).toEqual({ ...sent, request: link });
    expect(asShown(sent, moved('delivered'))).toEqual({
      ...sent,
      state: 'fulfilled',
      request: link,
    });
    expect(asShown(sent, moved('cancelled'))).toEqual({ ...sent, request: null });
  });

  it('A move is a version and a day, and nothing else', () => {
    const ask = { version: demoId(99), day: DEMO_TODAY };
    expect(moveDeliveryRequestSchema.parse(ask)).toEqual(ask);
    for (const bad of [
      { version: demoId(99) },
      { day: DEMO_TODAY },
      { ...ask, extra: 1 },
      { ...ask, day: '2026-02-30' },
    ]) {
      expect(moveDeliveryRequestSchema.safeParse(bad).success).toBe(false);
    }
  });

  it('An order fulfilled, or one that names no request, is shown as its day holds it', () => {
    const fulfilled: Order = { ...sent, state: 'fulfilled' };
    expect(asShown(fulfilled, live('delivered'))).toEqual(fulfilled);
    const draft: Order = { ...sent, state: 'draft', request: null };
    expect(asShown(draft, undefined)).toEqual(draft);
  });
});

describe('the lists and the routes', () => {
  it('The orders’ list is newest first: the later day, then the later number, a sixth digit counting after five', () => {
    const rows = [
      { day: '2026-11-03', number: 'DH-00009' },
      { day: '2026-11-04', number: 'DH-00010' },
      { day: '2026-11-04', number: 'DH-100000' },
      { day: '2026-11-04', number: 'DH-99999' },
    ];

    expect([...rows].sort(newestOrdersFirst).map((row) => row.number)).toEqual([
      'DH-100000',
      'DH-99999',
      'DH-00010',
      'DH-00009',
    ]);
  });

  const V = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
  it('A cancel’s reason is trimmed, one to 200 letters, and left out by a page of before', () => {
    expect(cancelRequestSchema.parse({ version: V, reason: '  Hết hàng ' })).toEqual({
      version: V,
      reason: 'Hết hàng',
    });
    expect(cancelRequestSchema.parse({ version: V })).toEqual({ version: V });
    expect(cancelRequestSchema.safeParse({ version: V, reason: '   ' }).success).toBe(false);
    expect(cancelRequestSchema.safeParse({ version: V, reason: 'x'.repeat(201) }).success).toBe(
      false,
    );
  });

  it('An order’s routes name it by its id alone, and confirm, send and cancel hang under it', () => {
    expect(orderRoutes.one('a')).toBe('/api/orders/a');
    expect(orderRoutes.confirm('a')).toBe('/api/orders/a/confirm');
    expect(orderRoutes.send('a')).toBe('/api/orders/a/send');
    expect(orderRoutes.cancel('a')).toBe('/api/orders/a/cancel');
    expect(orderRoutes.reopen('a')).toBe('/api/orders/a/reopen');
    expect(deliveryRoutes.cancel('b')).toBe('/api/deliveries/b/cancel');
    expect(orderRoutes.status('a')).toBe('/api/orders/a/status');
    expect(orderRoutes.urgent('a')).toBe('/api/orders/a/urgent');
    expect(orderRoutes.outside('a')).toBe('/api/orders/a/outside');
    expect(orderRoutes.outsideDone('a')).toBe('/api/orders/a/outside-done');
    expect(orderRoutes.carrier('a')).toBe('/api/orders/a/carrier');
    expect(orderRoutes.delivered('a')).toBe('/api/orders/a/delivered');
    expect(deliveryRoutes.status('b')).toBe('/api/deliveries/b/status');
    expect(deliveryRoutes.deliver('b')).toBe('/api/deliveries/b/deliver');
    expect(deliveryRoutes.day('b')).toBe('/api/deliveries/b/day');
    expect(deliveryRoutes.photo('b')).toBe('/api/deliveries/b/photo');
    expect(deliveryRoutes.photoAddress('b')).toBe('/api/deliveries/b/photo-address');
    expect(deliveryRoutes.photoSent('b')).toBe('/api/deliveries/b/photo-sent');
    expect(deliveryRoutes.fail('b')).toBe('/api/deliveries/b/fail');
    expect(orderRoutes.receivedBack('a')).toBe('/api/orders/a/received-back');
    expect(orderRoutes.return('a')).toBe('/api/orders/a/return');
  });

  it('failed-back#6: a delivery that could not be made needs its reason, and goods received back need only the version', () => {
    expect(failDeliveryRequestSchema.parse({ version: V, reason: '  Khách vắng ' })).toEqual({
      version: V,
      reason: 'Khách vắng',
    });
    expect(failDeliveryRequestSchema.safeParse({ version: V }).success).toBe(false);
    // the photos the report keeps: none too, each once
    const reported = (photos: string[]) =>
      failDeliveryRequestSchema.safeParse({ version: V, reason: 'Khách vắng', photos }).success;
    expect(reported([])).toBe(true);
    expect(reported([V, V])).toBe(false);
    expect(receivedBackRequestSchema.parse({ version: V })).toEqual({ version: V });
    expect(receivedBackRequestSchema.safeParse({ version: V, more: 1 }).success).toBe(false);
  });

  it('own-statuses#16: a move carries the version read and a status key, and nothing else', () => {
    expect(moveStatusRequestSchema.safeParse({ version: TAG, status: 'on-the-way' }).success).toBe(
      true,
    );
    expect(moveStatusRequestSchema.safeParse({ version: TAG, status: 'On The Way' }).success).toBe(
      false,
    );
    expect(
      moveStatusRequestSchema.safeParse({ version: TAG, status: 'x', day: '2026-12-01' }).success,
    ).toBe(false);
  });

  it('A confirm and a send carry the version read, the driver and the day, and nothing else', () => {
    const ask = {
      id: newFiledId('deliveries', DEMO_TODAY, demoId(98)),
      version: demoId(99),
      driverId: DEMO_DELIVERIES[0].driver.id,
      day: DEMO_TODAY,
    };

    expect(sendOrderRequestSchema.safeParse(ask).success).toBe(true);
    expect(sendOrderRequestSchema.safeParse({ ...ask, total: 1 }).success).toBe(false);
    expect(sendOrderRequestSchema.safeParse({ ...ask, day: '2026-02-30' }).success).toBe(false);
  });

  it('confirm-first#2: a confirm is the version alone, a driver and a day going by a send', () => {
    const ask = {
      id: newFiledId('deliveries', DEMO_TODAY, demoId(98)),
      version: demoId(99),
      driverId: DEMO_DELIVERIES[0].driver.id,
      day: DEMO_TODAY,
    };
    expect(confirmAloneRequestSchema.safeParse(ask).success).toBe(false);
    expect(confirmAloneRequestSchema.safeParse({ version: demoId(99) }).success).toBe(true);
    expect(
      confirmAloneRequestSchema.safeParse({ version: demoId(99), day: DEMO_TODAY }).success,
    ).toBe(false);
    expect(confirmAloneRequestSchema.safeParse({}).success).toBe(false);
  });

  it('A send names its delivery by an id the page made: a delivery’s, never an order’s, a ulid alone or none', () => {
    const ask = {
      id: newFiledId('deliveries', DEMO_TODAY, demoId(98)),
      version: demoId(99),
      driverId: DEMO_DELIVERIES[0].driver.id,
      day: DEMO_TODAY,
    };
    const { id: _none, ...bare } = ask;

    expect(
      sendOrderRequestSchema.safeParse({ ...ask, id: newFiledId('orders', DEMO_TODAY, demoId(98)) })
        .success,
    ).toBe(false);
    expect(sendOrderRequestSchema.safeParse({ ...ask, id: demoId(98) }).success).toBe(false);
    expect(sendOrderRequestSchema.safeParse(bare).success).toBe(false);
  });
});

describe('how far a delivery day may be', () => {
  it('A delivery is for its order’s day or later, at most 60 days after the day it was made and 29 before, the edges in', () => {
    const made = '2026-12-15';
    expect(sendableOn('2026-12-10', made, '2027-02-13')).toBe(true);
    expect(sendableOn('2026-12-10', made, '2027-02-14')).toBe(false);
    expect(sendableOn('2026-11-01', made, '2026-11-16')).toBe(true);
    expect(sendableOn('2026-11-01', made, '2026-11-15')).toBe(false);
    // never before the order's own day, whatever the 29 days allow
    expect(sendableOn('2026-12-10', made, '2026-12-09')).toBe(false);
    expect(sendableOn('2026-12-10', made, '2026-12-10')).toBe(true);
  });

  it('The first and the last day of a delivery: the order’s day or 29 days before it was made, the later, to 60 days after', () => {
    expect(sendableDays('2026-12-10', '2026-12-15')).toEqual({
      first: '2026-12-10',
      last: '2027-02-13',
    });
    expect(sendableDays('2026-11-01', '2026-12-15').first).toBe('2026-11-16');
  });

  it('Every delivery day a delivery may be for finds that delivery in its 90 made-days, newest first, the last 90 for any day since a month ago', () => {
    const today = '2026-12-16';
    const days = madeDaysFor('2026-12-15', today);
    expect(days).toHaveLength(90);
    expect(days[0]).toBe(today);
    expect(days[89]).toBe('2026-09-18');
    expect(madeDaysFor('2026-11-20', today)).toEqual(days);
    // an older day takes its own 90: the 29 days after it back to 60 before it
    const old = madeDaysFor('2026-06-30', today);
    expect(old[0]).toBe('2026-07-29');
    expect(old[89]).toBe('2026-05-01');
    // the made-days of every delivery that may be for a day are in its window
    for (const day of ['2026-06-30', '2026-12-15']) {
      const window = madeDaysFor(day, today);
      for (
        let made = addDays(day, -60);
        made <= addDays(day, 29) && made <= today;
        made = addDays(made, 1)
      ) {
        expect(sendableOn('2000-01-01', made, day)).toBe(true);
        expect(window).toContain(made);
      }
    }
  });
});

describe('the made-days of a range of delivery days', () => {
  const today = '2026-12-16';

  it('One day is its 90 made-days as before, whether `to` is left out or is the day', () => {
    expect(madeDaysFor('2026-12-10', today, '2026-12-10')).toEqual(
      madeDaysFor('2026-12-10', today),
    );
    expect(madeDaysFor('2026-06-30', today, '2026-06-30')).toEqual(
      madeDaysFor('2026-06-30', today),
    );
  });

  it('A range is the union of its days’ windows, newest first, no day twice', () => {
    const day = '2026-06-10';
    const to = '2026-06-20';
    const window = madeDaysFor(day, today, to);
    const union = new Set<string>();
    for (let at = day; at <= to; at = addDays(at, 1)) {
      madeDaysFor(at, today).forEach((made) => union.add(made));
    }
    expect(window).toHaveLength(union.size);
    expect([...window].sort()).toEqual([...union].sort());
    expect(new Set(window).size).toBe(window.length);
    expect(window).toEqual([...window].sort().reverse());
    expect(window[0]).toBe(addDays(to, 29));
  });

  it('A range starting within the last 29 days is the same 90 made-days as today’s', () => {
    expect(madeDaysFor('2026-11-25', today, '2026-12-16')).toEqual(
      madeDaysFor('2026-12-16', today),
    );
  });

  it('A 31-day range wholly before a month ago is 120 made-days', () => {
    expect(madeDaysFor('2026-06-01', today, '2026-07-01')).toHaveLength(120);
  });

  it('Every made-day of every delivery that may be for a day of the range is in its window', () => {
    const day = '2026-06-01';
    const to = '2026-07-01';
    const window = madeDaysFor(day, today, to);
    for (let at = day; at <= to; at = addDays(at, 1)) {
      for (
        let made = addDays(at, -60);
        made <= addDays(at, 29) && made <= today;
        made = addDays(made, 1)
      ) {
        expect(window).toContain(made);
      }
    }
  });
});

describe('the demo week', () => {
  it('One data set gives the fake and the stack’s generator the same week at fixed times; the fake build’s today is the data set’s', () => {
    for (const order of DEMO_ORDERS)
      expect(orderSchema.safeParse(order).data, order.number).toEqual(order);
    for (const request of DEMO_DELIVERIES) {
      expect(deliveryRequestSchema.safeParse(request).data, request.number).toEqual(request);
    }
    const days = DEMO_ORDERS.map((order) => order.day);
    expect(DEMO_TODAY).toBe('2026-11-04');
    expect(Math.max(...days.map((day) => Date.parse(day)))).toBe(Date.parse(DEMO_TODAY));
    expect(days.every((day) => day >= addDays(DEMO_TODAY, -6))).toBe(true);
    // every order is made between 07:30 and 17:30 in Vietnam, at a fixed instant
    for (const order of DEMO_ORDERS) {
      const hour = new Date(order.madeAt + 7 * 3_600_000);
      const minutes = hour.getUTCHours() * 60 + hour.getUTCMinutes();
      expect(minutes, order.number).toBeGreaterThanOrEqual(7 * 60 + 30);
      expect(minutes, order.number).toBeLessThanOrEqual(17 * 60 + 30);
      expect(hour.toISOString().slice(0, 10), order.number).toBe(order.day);
    }
    // a draft has no request, a confirmed order's live request is the one a request names back
    expect(DEMO_ORDERS.some((order) => order.state === 'draft')).toBe(true);
    expect(DEMO_ORDERS.some((order) => order.state === 'cancelled')).toBe(true);
    for (const order of DEMO_ORDERS.filter((one) => one.request)) {
      const request = DEMO_DELIVERIES.find((one) => one.id === order.request!.id)!;
      expect(['waiting', 'delivered']).toContain(request.state);
      expect(request.order).toEqual({
        id: order.id,
        day: order.day,
        ...(order.urgent ? { urgent: true } : {}),
        number: order.number,
      });
      expect(sendableOn(order.day, madeOn(request.id)!, request.day)).toBe(true);
    }
    // today's requests are in more than one driver's hands, one cancelled
    const today = DEMO_DELIVERIES.filter((request) => request.day === DEMO_TODAY);
    expect(new Set(today.map((request) => request.driver.id)).size).toBe(2);
    expect(today.some((request) => request.state === 'cancelled')).toBe(true);
  });
});

describe('the states', () => {
  it('A request’s states are waiting, delivered and cancelled, an order’s draft, confirmed, fulfilled and cancelled; a delivered request says when, and no other need', () => {
    expect(REQUEST_STATES).toEqual(['waiting', 'delivered', 'cancelled']);
    expect(ORDER_STATES).toEqual(['draft', 'confirmed', 'fulfilled', 'cancelled']);
    const waiting = DEMO_DELIVERIES.find((request) => request.state === 'waiting')!;
    expect('deliveredAt' in waiting).toBe(false);
    expect(deliveryRequestSchema.safeParse(waiting).success).toBe(true);
    const delivered = { ...waiting, state: 'delivered' };
    expect(deliveryRequestSchema.safeParse({ ...delivered, deliveredAt: 1 }).success).toBe(true);
    expect(deliveryRequestSchema.safeParse(delivered).success).toBe(false);
    expect(deliveryRequestSchema.safeParse({ ...waiting, state: 'lost' }).success).toBe(false);
    expect(orderSchema.safeParse({ ...DEMO_ORDERS[0], state: 'fulfilled' }).success).toBe(true);
  });

  it('Each request of a past day is delivered between 14:00 and 17:30 on its day, after it was sent, with one of three drawn photos under 10 KB, and its order is fulfilled; of today’s one was delivered before 10:00 and the rest wait', () => {
    const delivered = DEMO_DELIVERIES.filter((request) => request.state === 'delivered');
    expect(delivered.length).toBeGreaterThan(3);
    for (const request of delivered) {
      const at = new Date(request.deliveredAt! + 7 * 3_600_000);
      expect(at.toISOString().slice(0, 10), request.number).toBe(request.day);
      expect(request.deliveredAt!, request.number).toBeGreaterThan(request.madeAt);
      const order = DEMO_ORDERS.find((one) => one.id === request.order.id)!;
      expect(order.state, request.number).toBe('fulfilled');
      expect(order.request?.id, request.number).toBe(request.id);
      const pictures = DEMO_DELIVERY_PHOTOS[request.id];
      expect(pictures.length, request.number).toBeGreaterThanOrEqual(1);
      expect(pictures.length, request.number).toBeLessThanOrEqual(2);
      for (const picture of pictures) {
        expect(proofIsValid(picture), request.number).toBe(true);
        expect(picture.length, request.number).toBeLessThan(10_000);
      }
      // two pictures to a note are two different ones
      expect(new Set(pictures).size, request.number).toBe(pictures.length);
    }
    // every third delivered note holds two, the rest one
    const lists = delivered.map((request) => DEMO_DELIVERY_PHOTOS[request.id].length);
    expect(lists.filter((count) => count === 2).length).toBeGreaterThan(0);
    expect(lists.filter((count) => count === 2).length).toBe(
      lists.filter((_count, at) => at % 3 === 2).length,
    );
    const past = DEMO_DELIVERIES.filter((request) => request.day < DEMO_TODAY);
    expect(past.every((request) => ['delivered', 'cancelled'].includes(request.state))).toBe(true);
    for (const request of past.filter((one) => one.state === 'delivered')) {
      const minutes = new Date(request.deliveredAt! + 7 * 3_600_000);
      const total = minutes.getUTCHours() * 60 + minutes.getUTCMinutes();
      expect(total, request.number).toBeGreaterThanOrEqual(14 * 60);
      expect(total, request.number).toBeLessThanOrEqual(17 * 60 + 30);
    }
    const today = DEMO_DELIVERIES.filter((request) => request.day === DEMO_TODAY);
    const early = today.filter((request) => request.state === 'delivered');
    expect(early).toHaveLength(1);
    expect(early[0].deliveredAt!).toBeLessThan(Date.UTC(2026, 10, 4, 3, 0));
    expect(today.filter((request) => request.state === 'waiting').length).toBeGreaterThan(1);
    expect(new Set(Object.values(DEMO_DELIVERY_PHOTOS).flat()).size).toBe(3);
  });
});

describe('what a refusal says is gone', () => {
  it('names a customer, or a product with the code its draft held and without one, and nothing else', () => {
    expect(goneOf(GONE_CUSTOMER)).toEqual({ kind: 'customer' });
    expect(goneOf(goneProduct('p-1', 'VT-001'))).toEqual({ kind: 'product', code: 'VT-001' });
    expect(goneOf(goneProduct('p-1'))).toEqual({ kind: 'product', code: null });
    expect(goneOf('a customer and products of the lists')).toBeNull();
    expect(goneOf(null)).toBeNull();
    expect(goneOf(undefined)).toBeNull();
  });
});

describe('what a save by message asks', () => {
  const held = { lines: [{}] as never, message: { text: 'hai thùng', photos: ['a', 'b'] } };
  const none = { lines: [] };
  it.each<[string, Parameters<typeof asksByMessage>, boolean]>([
    ['no products on an order with some', [{ noLines: true }, held], true],
    ['no products kept on an order that has none', [{ noLines: true }, none], false],
    ['words that are new, no photo', [{ message: { text: 'ba thùng' } }, held], true],
    ['a photo that is new', [{ message: { text: 'hai thùng', photos: ['c'] } }, held], true],
    ['the same words, the photos taken off', [{ message: { text: 'hai thùng' } }, held], false],
    [
      'words and fewer photos than held',
      [{ message: { text: 'hai thùng', photos: ['b'] } }, held],
      false,
    ],
  ])('%s', (_, args, asks) => {
    expect(asksByMessage(...args)).toBe(asks);
  });
});

describe('a customer copy filled from the record', () => {
  const copy = { id: 'c-1', code: 'KH-001', name: 'Hưng Thịnh', extra: { note: 'n' } };
  const record = { ...copy, extra: { phone: '0903111001', address: '12 Nguyễn Trãi' } };
  it('fills an empty phone and address, keeping the rest', () => {
    expect(filledFrom(copy, record).extra).toEqual({
      note: 'n',
      phone: '0903111001',
      address: '12 Nguyễn Trãi',
    });
    expect(filledFrom({ ...copy, extra: { phone: '' } }, record).extra['phone']).toBe('0903111001');
  });
  it('never changes a place the copy holds, and leaves the copy as it is without a record or a value', () => {
    const held = { ...copy, extra: { phone: '0900000000', address: 'cũ' } };
    expect(filledFrom(held, record)).toEqual(held);
    expect(filledFrom(copy, null)).toBe(copy);
    expect(filledFrom(copy, undefined)).toBe(copy);
    expect(filledFrom(copy, { ...copy, extra: { phone: '' } })).toEqual(copy);
  });
  it('brings the record’s map link with the address it fills, and never leaves a link beside another address', () => {
    const link = 'https://maps.app.goo.gl/abc';
    const withLink = { ...record, extra: { ...record.extra, mapUrl: link } };
    expect((filledFrom(copy, withLink).extra as Record<string, unknown>)['mapUrl']).toBe(link);
    // a record whose address has no link: none comes, and a stale one on the copy goes with the address it was beside
    expect(filledFrom({ ...copy, extra: { mapUrl: link } }, record).extra).not.toHaveProperty(
      'mapUrl',
    );
    expect(
      filledFrom(copy, { ...record, extra: { ...record.extra, mapUrl: '' } }).extra,
    ).not.toHaveProperty('mapUrl');
    // an address the copy holds keeps its own link
    const held = { ...copy, extra: { address: 'cũ', mapUrl: link } };
    expect(filledFrom(held, record)).toEqual({
      ...held,
      extra: { ...held.extra, phone: '0903111001' },
    });
  });
  it('does not change the copy it was given', () => {
    filledFrom(copy, record);
    expect(copy.extra).toEqual({ note: 'n' });
  });

  it('An amount is the whole part times the price plus the thousandths’ share rounded half up, never under 1; two quantities add in thousandths', () => {
    expect(amountOf(320_000, 2.5)).toBe(800_000);
    expect(amountOf(320_000, 3)).toBe(960_000);
    expect(amountOf(100, 0.001)).toBe(1);
    expect(amountOf(1500, 0.001)).toBe(2);
    expect(amountOf(1499, 0.001)).toBe(1);
    // the whole part and the thousandths are counted apart: no sum of the two passes what a number holds
    expect(amountOf(10 ** 9, 99_999.999)).toBe(99_999_999_000_000);
    expect(addQuantities(0.1, 0.2)).toBe(0.3);
    expect(thousandthsOf(1.005)).toBe(1005);
    expect(
      priceLines([{ productId: cement.id, quantity: 2.5 }], [{ ...cement, price: 320_000 }], true),
    ).toMatchObject({ kind: 'priced', total: 800_000 });
  });
});

describe('the people the office may name as a driver', () => {
  const unit = (n: number, canDeliver?: boolean) => ({
    id: demoId(n),
    name: `Unit ${n}`,
    colourSlot: 1,
    permissions: canDeliver === undefined ? {} : { 'deliveries.canDeliver': canDeliver },
    extra: {},
  });
  const setup = {
    departments: [unit(1, true), unit(2)],
    positions: [unit(3, false), unit(4, true)],
  };
  const person = (code: string, over: Partial<Employee> = {}): Employee => ({
    id: demoId(100 + Number(code.slice(1))),
    code,
    name: `Name ${code}`,
    department: null,
    position: null,
    permissions: {},
    archived: false,
    extra: {},
    ...over,
  });
  const link = (n: number) => ({ id: demoId(n), name: 'x' });
  const codes = (people: Employee[], of: Parameters<typeof driversOf>[0] = setup) =>
    driversOf(of, people).map(({ code }) => code);

  it('are those allowed to deliver by their department, their position or their own layer, the later one winning, in code order', () => {
    const people = [
      person('D9', { permissions: { 'deliveries.canDeliver': true } }),
      person('D1', { department: link(1) }),
      person('D2', { department: link(1), position: link(3) }),
      person('D3', { department: link(2), position: link(4) }),
      person('D4', { department: link(1), permissions: { 'deliveries.canDeliver': false } }),
      person('D5'),
    ];
    expect(codes(people)).toEqual(['D1', 'D3']);
    expect(driversOf(setup, [people[1]])).toEqual([
      { id: people[1].id, code: 'D1', name: 'Name D1' },
    ]);
    // the layer everybody has, in a company that holds one and no department
    const base = { 'deliveries.canDeliver': true };
    expect(codes([person('D5')], { ...setup, departments: [unit(2)], base })).toEqual(['D5']);
  });

  it('are the owner whatever her layers say, and never a person who left', () => {
    const open = { ...setup, departments: [unit(2)] };
    expect(codes([person('D5', { owner: true })], open)).toEqual(['D5']);
    expect(
      codes(
        [
          person('D5', { owner: true, archived: true }),
          person('D1', { department: link(1), archived: true }),
        ],
        open,
      ),
    ).toEqual([]);
  });

  it('are, where a department holds the right, only people of a department: never one with none, the owner without one too', () => {
    const people = [
      person('D1', { department: link(1) }),
      person('D3', { department: link(2), position: link(4) }),
      person('D4', { department: link(2), permissions: { 'deliveries.canDeliver': true } }),
      person('D5', { department: link(2) }),
      person('D6', { owner: true }),
      person('D7', { owner: true, department: link(2) }),
      person('D9', { permissions: { 'deliveries.canDeliver': true } }),
      person('D8', { position: link(4) }),
    ];
    expect(codes(people)).toEqual(['D1', 'D3', 'D4', 'D7']);
    // the layer everybody has does not bring a person with no department back
    const base = { 'deliveries.canDeliver': true };
    expect(
      codes([person('D5'), person('D6', { department: link(2) })], { ...setup, base }),
    ).toEqual(['D6']);
  });

  it('are as before, the owner and the layer everybody has included, where no department holds the right', () => {
    const none = { ...setup, departments: [unit(1, false), unit(2)] };
    const people = [
      person('D5'),
      person('D6', { owner: true }),
      person('D9', { permissions: { 'deliveries.canDeliver': true } }),
      person('D8', { position: link(4) }),
    ];
    expect(codes(people, none)).toEqual(['D6', 'D8', 'D9']);
    expect(codes([person('D5')], { ...none, base: { 'deliveries.canDeliver': true } })).toEqual([
      'D5',
    ]);
    expect(codes([person('D5', { owner: true })], { ...none, departments: [] })).toEqual(['D5']);
  });
});

describe('an order delivered in parts', () => {
  const priced = priceLines(
    [
      { productId: cement.id, quantity: 10 },
      { productId: sand.id, quantity: 3 },
    ],
    DEMO_PRODUCTS,
    true,
  );
  if (priced.kind !== 'priced') throw new Error('priced');
  const base: Order = {
    ...DEMO_ORDERS.find((one) => one.state === 'confirmed')!,
    lines: priced.lines,
    total: priced.total,
    request: null,
  };
  const [cementLine, sandLine] = priced.lines;
  const filed = (n: number) => newFiledId('deliveries', DEMO_TODAY, demoId(n));
  const carried = (id: string, lines: Order['lines']): DeliveryRequest => ({
    ...DEMO_DELIVERIES[0],
    id,
    lines,
    total: lines.reduce((sum, one) => sum + one.amount!, 0),
  });
  const partOfCement = (quantity: number) => {
    const lines = partOf(base, [{ productId: cement.id, quantity }]);
    if (!lines) throw new Error('refused');
    return lines;
  };

  it('part-give#1: the rest of an order with no part is all of it, and a part names a line’s quantity at its price', () => {
    expect(restOf(base)).toEqual(priced.lines);
    expect(partOf(base, undefined)).toEqual(priced.lines);
    expect(isWhole(base)).toBe(false);
    expect(partOf(base, [{ productId: cement.id, quantity: 6 }])).toEqual([
      { ...cementLine, quantity: 6, amount: amountOf(cementLine.price!, 6) },
    ]);
  });

  it('part-give#2: the part that ends a line takes the line’s amount less what earlier parts took, so the parts add to the total', () => {
    const first = partOfCement(2.5);
    const mid = withPart(base, carried(filed(1), first));
    const second = partOf(mid, [{ productId: cement.id, quantity: 4.5 }])!;
    const last = withPart(mid, carried(filed(2), second));
    const ending = partOf(last, [{ productId: cement.id, quantity: 3 }])!;
    const sum = [first, second, ending].flat().reduce((total, one) => total + one.amount!, 0);
    expect(sum).toBe(cementLine.amount);
    expect(ending[0].amount!).toBe(cementLine.amount! - first[0].amount! - second[0].amount!);
    expect(restOf(last)).toEqual([
      { ...cementLine, quantity: 3, amount: ending[0].amount },
      sandLine,
    ]);
  });

  it('part-give#3: a part is refused for a product that is not the order’s, a quantity past the rest, nothing, or an amount below 1', () => {
    expect(partOf(base, [{ productId: fee.id, quantity: 1 }])).toBeNull();
    expect(partOf(base, [{ productId: cement.id, quantity: 10.001 }])).toBeNull();
    expect(partOf(base, [])).toBeNull();
    const cheap = { ...base, lines: [{ ...cementLine, price: 1, quantity: 1, amount: 1 }] };
    expect(partOf(cheap, [{ productId: cement.id, quantity: 0.5 }])).toBeNull();
  });

  it('part-give#4: a part with a figure finer than a thousandth never drifts: 0,1 and 0,2 and 0,3 are one', () => {
    const tenth: Order = {
      ...base,
      lines: [{ ...cementLine, quantity: 0.6, amount: amountOf(cementLine.price!, 0.6) }],
    };
    const one = withPart(
      tenth,
      carried(filed(1), partOf(tenth, [{ productId: cement.id, quantity: 0.1 }])!),
    );
    const two = withPart(
      one,
      carried(filed(2), partOf(one, [{ productId: cement.id, quantity: 0.2 }])!),
    );
    expect(restOf(two)[0].quantity).toBe(0.3);
    expect(isWhole(withPart(two, carried(filed(3), restOf(two))))).toBe(true);
  });

  it('failed-back#5: goods ask to come back only where all that is left is out', () => {
    expect(goesBack({ goods: 'out' })).toBe(true);
    expect(goesBack({ goods: 'held' })).toBe(false);
    expect(goesBack({})).toBe(false);
    expect(goesBack({ goods: 'out', restGoods: 'held' })).toBe(false);
    expect(goesBack({ goods: 'out', request: null })).toBe(true);
    // a part on its way: the rest held at a free word leaves no `restGoods`, and is not out
    const link = { id: filed(1), number: 'GH-00001', day: '2026-01-01', driver: 'd1' };
    expect(goesBack({ goods: 'out', request: { ...link } as never })).toBe(true);
    expect(
      goesBack({
        goods: 'out',
        request: { ...link, part: [{ productId: 'p', quantity: 1 }] } as never,
      }),
    ).toBe(false);
  });

  it('part-give#5: a part is added once, and an order delivered whole in one delivery keeps no parts', () => {
    const whole = carried(filed(1), base.lines);
    expect(afterPart(base, whole)).toBe(base);
    const part = carried(filed(2), partOfCement(6));
    const once = withPart(base, part);
    expect(withPart(once, part)).toBe(once);
    expect(once.delivered).toEqual([
      { id: part.id, number: part.number, day: part.day, lines: part.lines },
    ]);
  });

  it('part-give#6: after a part the order is unlinked and back where it stood at the give; after the last it keeps its parts', () => {
    const link = { ...DEMO_DELIVERIES[0], id: filed(1) };
    const given: Order = {
      ...base,
      status: 'on-the-way',
      request: {
        id: link.id,
        number: link.number,
        day: link.day,
        driver: link.driver,
        from: 'prepared',
      },
    };
    expect(afterPart(given, carried(link.id, partOfCement(6)))).toMatchObject({
      status: 'prepared',
      request: null,
    });
    const unnamed = { ...given, request: { ...given.request!, from: undefined } };
    expect(afterPart(unnamed, carried(link.id, partOfCement(6)))).not.toHaveProperty('status');
    const nearly = withPart(given, carried(filed(5), partOfCement(6)));
    const rest = restOf(nearly);
    const finished = afterPart(nearly, carried(link.id, rest));
    expect(finished.request).not.toBeNull();
    expect(finished.delivered).toHaveLength(2);
  });

  it('part-goods#1: what the parts took and what is on its way or held back are told in the order’s own quantities', () => {
    expect(deliveredOf(base)).toEqual([]);
    expect(splitRest(base)).toEqual({
      onTheWay: [
        { productId: cement.id, quantity: 10 },
        { productId: sand.id, quantity: 3 },
      ],
      heldBack: [],
    });
    const first = carried(filed(1), [...partOfCement(6), { ...sandLine, quantity: 1, amount: 1 }]);
    const once = withPart(base, first);
    expect(deliveredOf(once)).toEqual([
      { productId: cement.id, quantity: 6 },
      { productId: sand.id, quantity: 1 },
    ]);
    // a part on its way is told by the link: it is within the rest, the rest held back; a part passing the rest is cut to it
    const link = { ...DEMO_DELIVERIES[0], id: filed(2) };
    const onItsWay = (part: { productId: string; quantity: number }[]): Order => ({
      ...once,
      request: {
        id: link.id,
        number: link.number,
        day: link.day,
        driver: link.driver,
        part,
      },
    });
    expect(splitRest(onItsWay([{ productId: cement.id, quantity: 3.5 }]))).toEqual({
      onTheWay: [{ productId: cement.id, quantity: 3.5 }],
      heldBack: [
        { productId: cement.id, quantity: 0.5 },
        { productId: sand.id, quantity: 2 },
      ],
    });
    expect(
      splitRest(
        onItsWay([
          { productId: cement.id, quantity: 4 },
          { productId: sand.id, quantity: 2 },
          { productId: sand.id, quantity: 9 },
        ]),
      ),
    ).toEqual({
      onTheWay: [
        { productId: cement.id, quantity: 4 },
        { productId: sand.id, quantity: 2 },
      ],
      heldBack: [],
    });
  });

  it('part-goods#2: the link of a give names the part only where it is less than the whole rest', () => {
    expect(partOfLink(base, partOf(base, undefined)!)).toEqual({});
    expect(
      partOfLink(
        base,
        partOf(base, [
          { productId: cement.id, quantity: 10 },
          { productId: sand.id, quantity: 3 },
        ])!,
      ),
    ).toEqual({});
    expect(partOfLink(base, partOfCement(6))).toEqual({
      part: [{ productId: cement.id, quantity: 6 }],
    });
    // every product but not every quantity, and fewer products with every quantity: a part either way
    const both = partOf(base, [
      { productId: cement.id, quantity: 10 },
      { productId: sand.id, quantity: 1 },
    ])!;
    expect(partOfLink(base, both).part).toHaveLength(2);
    expect(partOfLink(base, partOfCement(10)).part).toHaveLength(1);
  });

  it('part-give#7: an order is shown fulfilled only where its delivered parts add up', () => {
    const request = DEMO_DELIVERIES[0];
    const link = {
      id: request.id,
      number: request.number,
      day: request.day,
      driver: request.driver,
    };
    const given: Order = { ...base, request: link };
    const whole = { ...request, state: 'delivered' as const, lines: base.lines };
    expect(asShown(given, whole)).toEqual({ ...given, state: 'fulfilled' });
    const part = { ...request, state: 'delivered' as const, lines: partOfCement(6) };
    expect(asShown(given, part)).toMatchObject({ state: 'confirmed', request: null });
    expect(asShown({ ...given, state: 'cancelled' }, part)).toEqual({
      ...given,
      state: 'cancelled',
    });
  });

  it('part-give#8: the rest cancelled keeps what was delivered, the amounts and the total worked out again, and is done', () => {
    const first = carried(filed(1), partOfCement(6));
    const second = carried(filed(2), [
      ...partOfCement(1),
      ...partOf(base, [{ productId: sand.id, quantity: 3 }])!,
    ]);
    const order = withPart(withPart({ ...base, status: 'prepared' }, first), second);
    const short = [{ productId: sand.id, quantity: 1 }];
    const count = { at: 1, by: { id: null, name: 'Chủ' }, short };
    const done = withoutRest({ ...order, dropped: { number: 'GH-00009' }, count }, 'khách đổi ý');
    expect(done).toMatchObject({
      state: 'fulfilled',
      request: null,
      cancelReason: 'khách đổi ý',
      lines: [
        {
          productId: cement.id,
          quantity: 7,
          amount: first.lines[0].amount! + second.lines[0].amount!,
        },
        { productId: sand.id, quantity: 3, amount: sandLine.amount },
      ],
    });
    expect(done.total).toBe(done.lines[0].amount! + done.lines[1].amount!);
    expect(done).not.toHaveProperty('status');
    expect(done).not.toHaveProperty('dropped');
    expect(done).not.toHaveProperty('count');
    expect(orderSchema.safeParse(done).error?.issues).toBeUndefined();
    expect(withoutRest(order)).not.toHaveProperty('cancelReason');
    // a line no part took is gone, and an order with no part left whole is none
    const cementOnly = withoutRest(withPart(base, first));
    expect(cementOnly.lines.map((one) => one.productId)).toEqual([cement.id]);
    expect(withoutRest(base).lines).toEqual([]);
  });

  it('part-give#9: a give may name its part, once a product, and an order keeps at most PARTS_MAX parts', () => {
    const body = {
      id: newFiledId('deliveries', DEMO_TODAY, demoId(1)),
      version: TAG,
      driverId: demoId(2),
      day: DEMO_TODAY,
    };
    expect(sendOrderRequestSchema.safeParse(body).success).toBe(true);
    const lines = [{ productId: cement.id, quantity: 2.5 }];
    expect(sendOrderRequestSchema.safeParse({ ...body, lines }).success).toBe(true);
    for (const bad of [[], [...lines, ...lines], [{ productId: cement.id, quantity: 0 }]]) {
      expect(sendOrderRequestSchema.safeParse({ ...body, lines: bad }).success).toBe(false);
    }
    const parts = Array.from({ length: PARTS_MAX + 1 }, (_, at) => ({
      id: DEMO_DELIVERIES[0].id,
      number: DEMO_DELIVERIES[0].number,
      day: DEMO_TODAY,
      lines: [cementLine],
      at,
    }));
    expect(
      orderSchema.safeParse({
        ...base,
        delivered: parts.slice(0, PARTS_MAX).map(({ at: _at, ...one }) => one),
      }).success,
    ).toBe(true);
    expect(
      orderSchema.safeParse({ ...base, delivered: parts.map(({ at: _at, ...one }) => one) })
        .success,
    ).toBe(false);
  });
});

describe('an order put right before its goods are set aside', () => {
  const link = {
    id: DEMO_DELIVERIES[0].id,
    number: DEMO_DELIVERIES[0].number,
    day: DEMO_DELIVERIES[0].day,
    driver: DEMO_DELIVERIES[0].driver,
  };
  const confirmed: Order = {
    ...DEMO_ORDERS.find((one) => one.state === 'confirmed')!,
    request: link,
  };
  delete (confirmed as { goods?: unknown }).goods;
  const waiting = { state: 'waiting' as const };

  it('order-correct#1: is offered to a confirmed order whose goods are free, no part delivered and whose delivery waits at its stage’s own status', () => {
    expect(correctable({ ...confirmed, request: null }, undefined)).toBe(true);
    expect(correctable(confirmed, waiting)).toBe(true);
    // nobody read: the delivery is not at hand
    expect(correctable(confirmed, undefined)).toBe(false);
    expect(correctable(confirmed, null)).toBe(false);
    // somebody started on the delivery: its own status is a company’s
    expect(correctable(confirmed, { state: 'waiting', status: 'picked-up' })).toBe(false);
    expect(correctable(confirmed, { state: 'delivered' })).toBe(false);
    // the delivery carries a part
    expect(correctable({ ...confirmed, request: { ...link, part: [] } }, waiting)).toBe(false);
    // handed over outside: nothing is put right any more
    expect(
      correctable({ ...confirmed, request: null, outside: { how: 'counter' } }, undefined),
    ).toBe(false);
  });

  it('order-correct#2: is refused to any other state, to goods set aside or gone or coming back, and to an order with a part delivered', () => {
    for (const state of ['draft', 'fulfilled', 'cancelled'] as const) {
      expect(correctable({ ...confirmed, state, request: null }, null), state).toBe(false);
    }
    const free = { ...confirmed, request: null };
    expect(correctable({ ...free, goods: 'held' }, null)).toBe(false);
    expect(correctable({ ...free, goods: 'out' }, null)).toBe(false);
    expect(correctable({ ...free, restGoods: 'held' }, null)).toBe(false);
    expect(correctable({ ...free, goodsOut: [{ item: 'p', quantity: 1 }] }, null)).toBe(false);
    expect(correctable({ ...free, goodsOut: [] }, null)).toBe(true);
    expect(correctable({ ...free, returning: true }, null)).toBe(false);
    expect(correctable({ ...free, delivered: [] }, null)).toBe(true);
    expect(
      correctable(
        { ...free, delivered: [{ ...DEMO_ORDERS[0].lines, id: link.id } as never] },
        null,
      ),
    ).toBe(false);
  });

  it('order-correct#3: a line kept keeps its code, name, unit and price and its amount follows its quantity; a line added takes the product’s today', () => {
    const held = priceLines([{ productId: cement.id, quantity: 10 }], DEMO_PRODUCTS, true);
    if (held.kind !== 'priced') throw new Error('priced');
    const old = [{ ...held.lines[0], price: 1000, amount: 10000 }];
    const done = correctedLines(
      old,
      [
        { productId: cement.id, quantity: 4 },
        { productId: fee.id, quantity: 1 },
      ],
      DEMO_PRODUCTS,
      true,
    );
    expect(done).toEqual({
      kind: 'priced',
      lines: [
        { ...old[0], quantity: 4, amount: 4000 },
        {
          productId: fee.id,
          code: fee.code,
          name: fee.name,
          unit: fee.unit,
          price: fee.price,
          quantity: 1,
          amount: amountOf(fee.price!, 1),
        },
      ],
      total: 4000 + amountOf(fee.price!, 1),
    });
    // a product the order held and the list lost is kept; one that neither holds is unknown
    expect(correctedLines(old, [{ productId: cement.id, quantity: 1 }], [], true)).toMatchObject({
      kind: 'priced',
    });
    expect(correctedLines(old, [{ productId: 'ghost', quantity: 1 }], DEMO_PRODUCTS, true)).toEqual(
      {
        kind: 'unknown',
        productId: 'ghost',
      },
    );
    expect(
      correctedLines(
        old,
        [{ productId: cement.id, quantity: (TOTAL_MAX / 1000) * 2 }],
        DEMO_PRODUCTS,
        true,
      ),
    ).toEqual({
      kind: 'too-large',
    });
  });

  it('order-correct#4: the bodies take a version and lines once a product, and the note as a save does', () => {
    const lines = [{ productId: cement.id, quantity: 1 }];
    expect(correctOrderRequestSchema.safeParse({ version: TAG, lines }).success).toBe(true);
    expect(correctOrderRequestSchema.safeParse({ version: TAG, lines, note: '' }).success).toBe(
      true,
    );
    expect(correctOrderRequestSchema.safeParse({ version: TAG, lines: [] }).success).toBe(false);
    expect(
      correctOrderRequestSchema.safeParse({ version: TAG, lines: [...lines, ...lines] }).success,
    ).toBe(false);
    expect(correctOrderRequestSchema.safeParse({ lines }).success).toBe(false);
    expect(seenRequestSchema.safeParse({ version: TAG }).success).toBe(true);
    expect(seenRequestSchema.safeParse({ version: TAG, extra: 1 }).success).toBe(false);
    expect(orderRoutes.correct('o')).toBe('/api/orders/o/correct');
    expect(orderRoutes.seen('o')).toBe('/api/orders/o/seen');
    expect(deliveryRoutes.seen('d')).toBe('/api/deliveries/d/seen');
  });

  it('order-correct#5: an order given before parts, its lines and its delivery’s put right together, is delivered whole and read fulfilled, never as a part', () => {
    const lines = priceLines([{ productId: cement.id, quantity: 4 }], DEMO_PRODUCTS, true);
    if (lines.kind !== 'priced') throw new Error('priced');
    const corrected: Order = {
      ...confirmed,
      lines: lines.lines,
      total: lines.total,
    };
    const delivery = {
      ...DEMO_DELIVERIES[0],
      state: 'delivered' as const,
      lines: lines.lines,
      total: lines.total,
      deliveredAt: 1,
      corrected: { at: 1, by: 'An' },
    };
    expect(asShown(corrected, delivery)).toEqual({ ...corrected, state: 'fulfilled' });
    expect(deliveryRequestSchema.safeParse(delivery).success).toBe(true);
    expect(orderSchema.safeParse({ ...corrected, corrected: { at: 1, by: 'An' } }).success).toBe(
      true,
    );
    expect(orderSchema.safeParse({ ...corrected, corrected: { at: 1 } }).success).toBe(false);
  });
});

describe('A customer’s return of a fulfilled order', () => {
  const V = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
  const done: Order = {
    ...DEMO_ORDERS.find((one) => one.state === 'confirmed')!,
    state: 'fulfilled',
    lines: [
      { ...DEMO_ORDERS[0].lines[0], productId: cement.id, quantity: 3 },
      { ...DEMO_ORDERS[0].lines[0], productId: sand.id, quantity: 0.5 },
    ],
  };
  const by = { id: null, code: null, name: 'root' };
  const ask = (productId: string, quantity: number, good = 0) => ({ productId, quantity, good });

  it('customer-return#4: a return line is a quantity from a thousandth and how much is still good, never more than came back', () => {
    expect(returnLineSchema.safeParse(ask(cement.id, 2, 1.5)).success).toBe(true);
    expect(returnLineSchema.safeParse(ask(cement.id, 2, 0)).success).toBe(true);
    expect(returnLineSchema.safeParse(ask(cement.id, 2, 2.5)).success).toBe(false);
    expect(returnLineSchema.safeParse(ask(cement.id, 0)).success).toBe(false);
    expect(returnLineSchema.safeParse(ask(cement.id, 1, 0.0001)).success).toBe(false);
    expect(returnLineSchema.safeParse({ ...ask(cement.id, 1), more: 1 }).success).toBe(false);
    expect(
      returnRequestSchema.safeParse({ id: V, version: V, lines: [ask(cement.id, 1, 1)] }).success,
    ).toBe(true);
    expect(returnRequestSchema.safeParse({ id: V, version: V, lines: [] }).success).toBe(false);
    expect(returnRequestSchema.safeParse({ id: V, lines: [ask(cement.id, 1)] }).success).toBe(
      false,
    );
    // a page from before the id sends none
    expect(returnRequestSchema.safeParse({ version: V, lines: [ask(cement.id, 1)] }).success).toBe(
      true,
    );
    // a return stored before it carried an id still reads
    const stored = { at: 1, by, lines: [ask(cement.id, 1)] };
    expect(orderReturnSchema.safeParse(stored).success).toBe(true);
    expect(orderReturnSchema.safeParse({ ...stored, id: V }).success).toBe(true);
  });

  it('repeat-press: a correction stands where the order is confirmed with those lines in that order and that note', () => {
    const lines = done.lines.map(({ productId, quantity }) => ({ productId, quantity }));
    const held = { state: 'confirmed' as const, lines: done.lines, note: 'Gọi trước' };
    expect(correctionStands(held, { lines })).toBe(true);
    expect(correctionStands(held, { lines, note: 'Gọi trước' })).toBe(true);
    expect(correctionStands(held, { lines, note: '' })).toBe(false);
    expect(correctionStands({ ...held, note: undefined }, { lines, note: '' })).toBe(true);
    expect(correctionStands({ ...held, state: 'draft' }, { lines })).toBe(false);
    expect(correctionStands(held, { lines: lines.slice(1) })).toBe(false);
    expect(correctionStands(held, { lines: [...lines].reverse() })).toBe(false);
    expect(
      correctionStands(held, {
        lines: lines.map((line) => ({ ...line, quantity: line.quantity + 1 })),
      }),
    ).toBe(false);
  });

  it('repeat-press: a correction with a message stands where the order holds that message', () => {
    const lines = done.lines.map(({ productId, quantity }) => ({ productId, quantity }));
    const message = { text: '10 áo đen' };
    const held = { state: 'confirmed' as const, lines: done.lines, message };
    expect(correctionStands(held, { lines })).toBe(true);
    expect(correctionStands(held, { lines, message: { ...message } })).toBe(true);
    expect(correctionStands(held, { lines, message: { text: '12 áo đen' } })).toBe(false);
    expect(correctionStands(held, { lines, message: null })).toBe(false);
    expect(correctionStands({ ...held, message: undefined }, { lines, message: null })).toBe(true);
    // a photo alone changed is another correction
    const pictured = { ...held, message: { ...message, photos: ['p1'] } };
    expect(correctionStands(pictured, { lines, message: { ...message, photos: ['p1'] } })).toBe(
      true,
    );
    expect(correctionStands(pictured, { lines, message: { ...message, photos: ['p2'] } })).toBe(
      false,
    );
    expect(correctionStands(pictured, { lines, message })).toBe(false);
    const asked = { version: TAG, lines };
    const read = (over: object) => correctOrderRequestSchema.safeParse({ ...asked, ...over });
    expect(read({ message: { text: ' x ' } }).data?.message).toEqual({ text: 'x' });
    expect(read({ message: null }).success).toBe(true);
    expect(read({ message: { text: ' ' } }).success).toBe(false);
  });

  it('repack: the same goods are the same products in the same quantities, in whatever order', () => {
    const lines = [
      { productId: 'P1', quantity: 2 },
      { productId: 'P2', quantity: 1 },
    ];
    expect(sameGoods(lines, [...lines].reverse())).toBe(true);
    expect(sameGoods(lines, [lines[0], { productId: 'P2', quantity: 3 }])).toBe(false);
    expect(sameGoods(lines, [...lines, { productId: 'P3', quantity: 1 }])).toBe(false);
    expect(sameGoods(lines, [lines[0]])).toBe(false);
  });

  it('repack: a picked line’s goods are its cells too, asked or held, in whatever order of cells and keys', () => {
    const black = { of: { size: 'L', colour: 'black' }, quantity: 20 };
    const white = { of: { size: 'M', colour: 'white' }, quantity: 10 };
    const held = [{ productId: 'P1', quantity: 30, picks: { cells: [black, white] } }];
    const asked = (cells: (typeof black)[]) => [{ productId: 'P1', quantity: 30, cells }];
    const turned = { of: { colour: 'black', size: 'L' }, quantity: 20 };
    expect(sameGoods(held, asked([white, turned]))).toBe(true);
    expect(sameGoods(held, held)).toBe(true);
    expect(sameGoods(held, asked([{ ...black, of: { size: 'XL', colour: 'black' } }, white]))).toBe(
      false,
    );
    expect(
      sameGoods(
        held,
        asked([
          { ...black, quantity: 10 },
          { ...white, quantity: 20 },
        ]),
      ),
    ).toBe(false);
    // sizes said where none were, or taken off, are other goods
    expect(sameGoods(held, [{ productId: 'P1', quantity: 30 }])).toBe(false);
  });

  it('repeat-press: a confirm with no driver stands where the order is confirmed with no delivery', () => {
    expect(confirmedAlone({ state: 'confirmed', request: null })).toBe(true);
    expect(confirmedAlone({ state: 'draft', request: null })).toBe(false);
    const request = DEMO_ORDERS.find((one) => one.request)!.request;
    expect(confirmedAlone({ state: 'confirmed', request })).toBe(false);
  });

  it('customer-return#5: what may still come back is what was delivered less what earlier returns took, in thousandths', () => {
    expect(returnableOf(done)).toEqual([
      { productId: cement.id, quantity: 3 },
      { productId: sand.id, quantity: 0.5 },
    ]);
    const after = withReturn(done, {
      at: 1,
      by,
      lines: [ask(cement.id, 3), ask(sand.id, 0.1, 0.1)],
    });
    expect(returnableOf(after)).toEqual([{ productId: sand.id, quantity: 0.4 }]);
    expect(returnableOf({ ...done, state: 'confirmed' })).toEqual([]);
  });

  it('customer-return#6: a return fits only a fulfilled order, names a product once and asks for no more than is left', () => {
    expect(returnProblem(done, [ask(cement.id, 3, 1), ask(sand.id, 0.5)])).toBeNull();
    expect(returnProblem({ ...done, state: 'confirmed' }, [ask(cement.id, 1)])).toBe(
      'not-fulfilled',
    );
    expect(returnProblem(done, [ask(cement.id, 1), ask(cement.id, 1)])).toBe('twice');
    expect(returnProblem(done, [ask(cement.id, 3.001)])).toBe('too-many');
    expect(returnProblem(done, [ask(demoId(7), 1)])).toBe('too-many');
    const after = withReturn(done, { at: 1, by, lines: [ask(cement.id, 3)] });
    expect(returnProblem(after, [ask(cement.id, 0.001)])).toBe('too-many');
  });

  it('customer-return#7: an order keeps its returns beside its lines, at most RETURNS_MAX, and one with none is as it was', () => {
    const one = { at: 1, by, lines: [ask(cement.id, 1, 1)] };
    const kept = withReturn(done, one);
    expect(kept.returns).toEqual([one]);
    expect(withReturn(kept, one).returns).toHaveLength(2);
    expect(orderReturnSchema.safeParse(one).success).toBe(true);
    expect(orderSchema.safeParse(kept).error?.issues).toBeUndefined();
    expect(orderSchema.safeParse(done).success).toBe(true);
    const many = Array.from({ length: RETURNS_MAX + 1 }, () => one);
    expect(orderSchema.safeParse({ ...done, returns: many }).success).toBe(false);
  });
});

describe('the dates of an order', () => {
  const made = '2026-12-15';
  it('may be dated from a week before the day it is typed in to the day after, the edges in, and only a real day', () => {
    expect(ORDER_BEHIND_DAYS).toBe(7);
    expect(ORDER_AHEAD_DAYS).toBe(1);
    expect(orderableOn(made, '2026-12-08')).toBe(true);
    expect(orderableOn(made, '2026-12-07')).toBe(false);
    expect(orderableOn(made, '2026-12-16')).toBe(true);
    expect(orderableOn(made, '2026-12-17')).toBe(false);
    expect(orderableOn(made, '2026-02-30')).toBe(false);
    expect(ORDER_DATE_REFUSED).toBe('order-date');
    expect(DELIVER_DATE_REFUSED).toBe('deliver-date');
  });

  it('may plan its delivery from its own date to the last day a send may be for, the edges in, and only a real day', () => {
    const last = addDays(made, SEND_AHEAD_DAYS);
    expect(plannableOn(made, '2026-12-10', '2026-12-10')).toBe(true);
    expect(plannableOn(made, '2026-12-10', '2026-12-09')).toBe(false);
    expect(plannableOn(made, '2026-12-10', last)).toBe(true);
    expect(plannableOn(made, '2026-12-10', addDays(last, 1))).toBe(false);
    expect(plannableOn(made, '2026-12-10', '2026-13-01')).toBe(false);
    // the plan always fits the send
    expect(sendableOn('2026-12-10', made, last)).toBe(true);
  });

  it('reads the day an order was placed: its own date where it has one, else the day typed in', () => {
    const [order] = DEMO_ORDERS;
    const { orderedOn: _none, ...plain } = order;
    expect(orderDayOf(plain)).toBe(plain.day);
    expect(orderDayOf({ ...plain, orderedOn: '2026-12-01' })).toBe('2026-12-01');
  });

  it('keeps on a delivery the placed date and the urgent flag of its order only where the order holds them', () => {
    const [order] = DEMO_ORDERS;
    const { orderedOn: _a, urgent: _b, ...plain } = order;
    const bare = { id: plain.id, day: plain.day, number: plain.number };
    expect(requestOrderOf(plain)).toEqual(bare);
    expect(requestOrderOf({ ...plain, orderedOn: '2026-12-01' })).toEqual({
      ...bare,
      orderedOn: '2026-12-01',
    });
    expect(requestOrderOf({ ...plain, urgent: true })).toEqual({ ...bare, urgent: true });
    expect(requestOrderOf(plain, { po: 'PO-7' })).toEqual({ ...bare, extra: { po: 'PO-7' } });
  });

  it('sets the dates a save sent: the day typed in takes the placed date off, an empty planned day takes the plan off, a date left out stays', () => {
    const [order] = DEMO_ORDERS;
    const { orderedOn: _a, deliverOn: _b, ...plain } = order;
    const held = { ...plain, orderedOn: '2026-12-01', deliverOn: '2026-12-20' };
    expect(datedAs(held, {})).toBe(held);
    expect(datedAs(plain, { orderedOn: '2026-12-02' }).orderedOn).toBe('2026-12-02');
    expect(datedAs(held, { orderedOn: held.day })).not.toHaveProperty('orderedOn');
    expect(datedAs(held, { orderedOn: held.day }).deliverOn).toBe('2026-12-20');
    expect(datedAs(plain, { deliverOn: '2026-12-21' }).deliverOn).toBe('2026-12-21');
    expect(datedAs(held, { deliverOn: '' })).not.toHaveProperty('deliverOn');
    expect(datedAs(held, { deliverOn: '' }).orderedOn).toBe('2026-12-01');
    // the held order is never changed
    expect(held.orderedOn).toBe('2026-12-01');
  });
});

describe('a walk-in buyer', () => {
  const buyer = { name: 'Khách lẻ', phone: '0903111001', address: '12 Nguyễn Trãi' };
  const link = 'https://maps.app.goo.gl/abc';

  it('is a copy marked walkIn with no id and no code, its phone, address and link in extra', () => {
    expect(walkInCopyOf(buyer)).toEqual({
      walkIn: true,
      name: 'Khách lẻ',
      extra: { phone: '0903111001', address: '12 Nguyễn Trãi' },
    });
    expect(walkInCopyOf({ name: 'A' })).toEqual({ walkIn: true, name: 'A', extra: {} });
    expect(walkInCopyOf({ ...buyer, mapUrl: link }).extra).toEqual({
      phone: '0903111001',
      address: '12 Nguyễn Trãi',
      mapUrl: link,
    });
    // a link with no address to go with it is not kept
    expect(walkInCopyOf({ name: 'A', mapUrl: link }).extra).toEqual({});
    expect(walkInSchema.safeParse(walkInCopyOf(buyer)).success).toBe(true);
    expect(walkInSchema.safeParse({ ...walkInCopyOf(buyer), id: 'x' }).success).toBe(false);
  });

  it('is told from a customer’s copy, which has an id', () => {
    const walkIn = walkInCopyOf(buyer);
    const customer = DEMO_CUSTOMERS[0];
    expect(orderCustomerSchema.safeParse(walkIn).success).toBe(true);
    expect(orderCustomerSchema.safeParse(customer).success).toBe(true);
    expect(isWalkIn(walkIn)).toBe(true);
    expect(isWalkIn(customer)).toBe(false);
    expect(customerIdOf(walkIn)).toBeNull();
    expect(customerIdOf(customer)).toBe(customer.id);
  });

  it('is named in a save by a name, a phone that is a phone, an address and a link that is a Maps link, and nothing else', () => {
    expect(walkInRequestSchema.safeParse(buyer).success).toBe(true);
    expect(walkInRequestSchema.safeParse({ name: 'A' }).success).toBe(true);
    expect(walkInRequestSchema.safeParse({ ...buyer, mapUrl: link }).success).toBe(true);
    expect(walkInRequestSchema.safeParse({ ...buyer, phone: 'abc' }).success).toBe(false);
    expect(walkInRequestSchema.safeParse({ ...buyer, mapUrl: 'https://example.com' }).success).toBe(
      false,
    );
    expect(walkInRequestSchema.safeParse({ ...buyer, id: 'x' }).success).toBe(false);
    expect(walkInRequestSchema.safeParse({ phone: buyer.phone }).success).toBe(false);
  });

  it('names exactly one buyer in a first save and in a save again: a customer or a walk-in, never both and never neither', () => {
    const lines = [{ productId: cement.id, quantity: 1 }];
    const id = newFiledId('orders', DEMO_TODAY, demoId(98));
    const customerId = DEMO_CUSTOMERS[0].id;
    const first = (body: object) =>
      firstSaveOrderRequestSchema.safeParse({ lines, extra: {}, id, ...body });
    const again = (body: object) =>
      resaveOrderRequestSchema.safeParse({ lines, extra: {}, version: TAG, ...body });
    for (const save of [first, again]) {
      expect(save({ customerId }).success).toBe(true);
      expect(save({ walkIn: { name: 'A' } }).success).toBe(true);
      expect(save({ customerId, walkIn: { name: 'A' } }).success).toBe(false);
      expect(save({}).success).toBe(false);
    }
    expect(
      saveOrderRequestSchema.safeParse({ lines, extra: {}, walkIn: { name: 'A' } }).success,
    ).toBe(true);
  });

  it('is held by an add pressed again when the name and the places are the same, and not for another buyer or a customer', () => {
    const [order] = DEMO_ORDERS;
    const customer = walkInCopyOf(buyer);
    const held = { ...order, customer };
    const sent = {
      walkIn: buyer,
      lines: order.lines.map(({ productId, quantity }) => ({ productId, quantity })),
      extra: order.extra,
    };
    expect(orderAddedAs(sent, held)).toBe(true);
    expect(orderAddedAs({ ...sent, walkIn: { ...buyer, name: 'Khác' } }, held)).toBe(false);
    expect(orderAddedAs({ ...sent, walkIn: { ...buyer, address: 'nơi khác' } }, held)).toBe(false);
    expect(orderAddedAs(sent, order)).toBe(false);
    expect(orderAddedAs({ ...sent, walkIn: undefined, customerId: demoId(1) }, held)).toBe(false);
  });

  it('is held by an add pressed again with the same dates: the day typed in is the placed date left out, none planned is none', () => {
    const [order] = DEMO_ORDERS;
    const { orderedOn: _a, deliverOn: _b, ...plain } = order;
    const sent = {
      customerId: customerIdOf(plain.customer) ?? '',
      lines: plain.lines.map(({ productId, quantity }) => ({ productId, quantity })),
      extra: plain.extra,
    };
    expect(orderAddedAs({ ...sent, orderedOn: plain.day }, plain)).toBe(true);
    expect(orderAddedAs({ ...sent, orderedOn: '2026-12-01' }, plain)).toBe(false);
    expect(
      orderAddedAs({ ...sent, orderedOn: '2026-12-01' }, { ...plain, orderedOn: '2026-12-01' }),
    ).toBe(true);
    expect(orderAddedAs({ ...sent, deliverOn: '2026-12-20' }, plain)).toBe(false);
    expect(
      orderAddedAs({ ...sent, deliverOn: '2026-12-20' }, { ...plain, deliverOn: '2026-12-20' }),
    ).toBe(true);
    expect(orderAddedAs({ ...sent, deliverOn: '' }, plain)).toBe(true);
  });

  it('is never filled from a customer’s record: its copy stays as it is', () => {
    const walkIn = walkInCopyOf({ name: 'A' });
    expect(filledFrom(walkIn, DEMO_CUSTOMERS[0])).toBe(walkIn);
  });
});

describe('the place a delivery goes to', () => {
  const customer = {
    id: 'c-1',
    code: 'KH-001',
    name: 'A',
    extra: { address: 'cũ', mapUrl: 'x', phone: '1' },
  };
  it('is the copy’s own with no place chosen, never changed otherwise', () => {
    expect(withPlace(customer, undefined)).toBe(customer);
    const placed = withPlace(customer, { address: 'mới', mapUrl: 'https://maps.app.goo.gl/q' });
    expect(placed.extra).toEqual({
      phone: '1',
      address: 'mới',
      mapUrl: 'https://maps.app.goo.gl/q',
    });
    expect(customer.extra.address).toBe('cũ');
  });
  it('takes the copy’s link away where the place has none, and gives a walk-in buyer one too', () => {
    expect(withPlace(customer, { address: 'mới' }).extra).toEqual({ phone: '1', address: 'mới' });
    const walkIn = walkInCopyOf({ name: 'A' });
    expect(withPlace(walkIn, { address: 'mới' })).toEqual({
      walkIn: true,
      name: 'A',
      extra: { address: 'mới' },
    });
  });
  it('is chosen at a send by an address and, where it has one, a link that is a Maps link', () => {
    const send = (place: unknown) =>
      sendOrderRequestSchema.safeParse({
        id: newFiledId('deliveries', DEMO_TODAY, demoId(97)),
        version: TAG,
        driverId: demoId(1),
        day: DEMO_TODAY,
        place,
      });
    expect(send({ address: '12 Nguyễn Trãi' }).success).toBe(true);
    expect(send({ address: '12', mapUrl: 'https://maps.app.goo.gl/q' }).success).toBe(true);
    expect(send({ address: '' }).success).toBe(false);
    expect(send({ address: '12', mapUrl: 'https://example.com' }).success).toBe(false);
  });
});

describe('an order taken back to draft', () => {
  const [order] = DEMO_ORDERS;
  const confirmed = { ...order, state: 'confirmed' as const };
  it('asks for the version read and nothing else', () => {
    expect(reopenOrderRequestSchema.parse({ version: TAG })).toEqual({ version: TAG });
    expect(reopenOrderRequestSchema.safeParse({}).success).toBe(false);
    expect(reopenOrderRequestSchema.safeParse({ version: TAG, reason: 'x' }).success).toBe(false);
  });
  it('may be only while confirmed and nothing of it has left: no part delivered, no goods out, nothing asked back', () => {
    const open = { state: 'confirmed' as const };
    expect(mayReopen(open)).toBe(true);
    expect(mayReopen(confirmed)).toBe(mayReopen({ ...confirmed, delivered: [] }));
    for (const state of ['draft', 'fulfilled', 'cancelled'] as const) {
      expect(mayReopen({ state }), state).toBe(false);
    }
    expect(mayReopen({ ...open, goods: 'out' })).toBe(false);
    expect(mayReopen({ ...open, goods: 'held' })).toBe(true);
    expect(mayReopen({ ...open, returning: true })).toBe(false);
    expect(mayReopen({ ...open, delivered: [{} as never] })).toBe(false);
  });
});

describe('when an order may be cancelled', () => {
  it('is in the states the order flow’s cancel button is offered from', () => {
    const states = ['draft', 'confirmed', 'fulfilled', 'cancelled'] as const;
    expect(states.filter((state) => mayCancel({ state }))).toEqual(ORDER_FLOW.buttons.cancel.from);
  });
});

describe('an order handed over outside ("Giao ngoài")', () => {
  const open = { state: 'confirmed' as const, request: null };
  it('is the counter, or a carrier by its name and a code that may be left out, both trimmed and bounded', () => {
    expect(outsideSchema.parse({ how: 'counter' })).toEqual({ how: 'counter' });
    expect(outsideSchema.parse({ how: 'carrier', carrier: '  GHN ', code: ' A1 ' })).toEqual({
      how: 'carrier',
      carrier: 'GHN',
      code: 'A1',
    });
    expect(outsideSchema.parse({ how: 'carrier', carrier: 'GHN' })).toEqual({
      how: 'carrier',
      carrier: 'GHN',
    });
    for (const bad of [
      { how: 'carrier' },
      { how: 'carrier', carrier: '  ' },
      { how: 'carrier', carrier: 'x'.repeat(81) },
      { how: 'carrier', carrier: 'GHN', code: '' },
      { how: 'carrier', carrier: 'GHN', code: 'x'.repeat(61) },
      { how: 'counter', carrier: 'GHN' },
      { how: 'post' },
    ]) {
      expect(outsideSchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });
  it('asks for the version read and the way it leaves, or the version alone for the finish', () => {
    expect(outsideOrderRequestSchema.parse({ version: TAG, outside: { how: 'counter' } })).toEqual({
      version: TAG,
      outside: { how: 'counter' },
    });
    expect(outsideOrderRequestSchema.safeParse({ version: TAG }).success).toBe(false);
    expect(outsideDoneRequestSchema.parse({ version: TAG })).toEqual({ version: TAG });
    expect(outsideDoneRequestSchema.safeParse({ version: TAG, outside: {} }).success).toBe(false);
  });
  it('puts a carrier and code right with the send’s own bounds, and never to the counter', () => {
    const outside = { how: 'carrier', carrier: ' GHN ', code: ' A1 ' };
    expect(mendCarrierRequestSchema.parse({ version: TAG, outside }).outside).toEqual({
      how: 'carrier',
      carrier: 'GHN',
      code: 'A1',
    });
    for (const bad of [
      { how: 'counter' },
      { how: 'carrier', carrier: ' ' },
      { how: 'carrier', carrier: 'x'.repeat(CARRIER_MAX + 1) },
      { how: 'carrier', carrier: 'GHN', code: 'x'.repeat(CARRIER_CODE_MAX + 1) },
    ]) {
      expect(mendCarrierRequestSchema.safeParse({ version: TAG, outside: bad }).success).toBe(
        false,
      );
    }
  });
  it('is offered to a confirmed order with no live delivery, no part delivered, no goods asked back and not sent outside already', () => {
    expect(mayGoOutside(open)).toBe(true);
    for (const state of ['draft', 'fulfilled', 'cancelled'] as const) {
      expect(mayGoOutside({ ...open, state }), state).toBe(false);
    }
    expect(mayGoOutside({ ...open, request: { id: 'x' } as never })).toBe(false);
    expect(mayGoOutside({ ...open, delivered: [{} as never] })).toBe(false);
    expect(mayGoOutside({ ...open, delivered: [] })).toBe(true);
    expect(mayGoOutside({ ...open, returning: true })).toBe(false);
    expect(mayGoOutside({ ...open, outside: { how: 'counter' } })).toBe(false);
  });
  it('waits for the office to report its delivery only while it is confirmed with a live note', () => {
    expect(awaitsOffice({ state: 'confirmed', request: { id: 'x' } as never })).toBe(true);
    expect(awaitsOffice({ state: 'confirmed', request: null })).toBe(false);
    for (const state of ['draft', 'fulfilled', 'cancelled'] as const) {
      expect(awaitsOffice({ state, request: { id: 'x' } as never }), state).toBe(false);
    }
  });
  it('holds who marked a note delivered, with an id or a null one, and no other field of it', () => {
    const note = { ...DEMO_DELIVERIES[0], state: 'delivered' as const, deliveredAt: 1 };
    expect(
      deliveryRequestSchema.safeParse({ ...note, markedBy: { id: note.driver.id, name: 'Lan' } })
        .success,
    ).toBe(true);
    expect(
      deliveryRequestSchema.safeParse({ ...note, markedBy: { id: null, name: 'Lan' } }).success,
    ).toBe(true);
    expect(
      deliveryRequestSchema.safeParse({ ...note, markedBy: { id: null, name: 'Lan', x: 1 } })
        .success,
    ).toBe(false);
  });
  it('waits for its delivery to be confirmed only while it is confirmed and sent with a carrier', () => {
    const carrier = { how: 'carrier' as const, carrier: 'GHN' };
    expect(awaitsOutside({ state: 'confirmed', outside: carrier })).toBe(true);
    expect(awaitsOutside({ state: 'confirmed', outside: { how: 'counter' } })).toBe(false);
    expect(awaitsOutside({ state: 'confirmed' })).toBe(false);
    expect(awaitsOutside({ state: 'fulfilled', outside: carrier })).toBe(false);
  });
});

describe('orderOpen', () => {
  it('is true until the order reaches one of its ends (fulfilled, cancelled)', () => {
    expect(orderOpen({ state: 'draft' })).toBe(true);
    expect(orderOpen({ state: 'confirmed' })).toBe(true);
    expect(orderOpen({ state: 'fulfilled' })).toBe(false);
    expect(orderOpen({ state: 'cancelled' })).toBe(false);
  });
});

describe('a price optional', () => {
  const bare = { ...cement, id: demoId(990), code: 'VT-990', price: undefined };
  const askedCement = { productId: cement.id, quantity: 2 };
  const askedBare = { productId: bare.id, quantity: 3 };
  const draft = DEMO_ORDERS.find((one) => one.state === 'draft') ?? DEMO_ORDERS[0];
  const unpricedLine = (quantity: number) => {
    const { price: _price, amount: _amount, ...line } = draft.lines[0];
    return { ...line, quantity };
  };

  it('A line holds a price and its amount, or neither: none is none, never 0', () => {
    const [line] = draft.lines;
    const { price: _price, amount: _amount, ...none } = line;
    expect(orderLineSchema.safeParse(line).success).toBe(true);
    expect(orderLineSchema.safeParse(none).success).toBe(true);
    expect(orderLineSchema.safeParse({ ...none, price: 5 }).success).toBe(false);
    expect(orderLineSchema.safeParse({ ...none, amount: 5 }).success).toBe(false);
    expect(orderLineSchema.safeParse({ ...line, price: 0 }).success).toBe(false);
  });

  it('An order holds a total exactly when every line is priced, and a delivery holds one with no price on its lines where its reader is sent the total alone', () => {
    const lines = [unpricedLine(1), draft.lines[0]];
    const { total: _total, ...held } = draft;
    expect(orderSchema.safeParse(draft).success).toBe(true);
    expect(orderSchema.safeParse({ ...held, lines: [unpricedLine(1)] }).success).toBe(true);
    expect(orderSchema.safeParse({ ...held, lines }).success).toBe(true);
    expect(orderSchema.safeParse({ ...draft, lines }).success).toBe(false);
    expect(orderSchema.safeParse(held).success).toBe(false);
    const note = DEMO_DELIVERIES[0];
    const { total: _noteTotal, ...noteHeld } = note;
    expect(deliveryRequestSchema.safeParse(note).success).toBe(true);
    // a part of an order with no total holds none, though its own lines are priced
    expect(deliveryRequestSchema.safeParse(noteHeld).success).toBe(true);
    expect(deliveryRequestSchema.safeParse({ ...noteHeld, lines: [unpricedLine(1)] }).success).toBe(
      true,
    );
    // a person who collects but sees no price is sent the total and no price (`withheldFrom`)
    expect(deliveryRequestSchema.safeParse({ ...note, lines: [unpricedLine(1)] }).success).toBe(
      true,
    );
  });

  it('adds the lines only where every one holds an amount', () => {
    expect(totalOf([draft.lines[0], draft.lines[0]])).toBe(draft.lines[0].amount! * 2);
    expect(totalOf([draft.lines[0], unpricedLine(1)])).toBeUndefined();
    expect(totalOf([])).toBeUndefined();
  });

  it('prices a line at its product’s price where it holds one, and none where it holds none', () => {
    const bothAsked = [askedCement, askedBare];
    // required: a product with no price is named, nothing else is priced
    expect(priceLines(bothAsked, [cement, bare], true)).toEqual({
      kind: 'unpriced',
      productId: bare.id,
    });
    // optional: the line has no price and no amount, and no total comes of it
    const lone = priceLines([askedBare], [bare], false);
    expect(lone).toEqual({
      kind: 'priced',
      lines: [
        {
          productId: bare.id,
          code: bare.code,
          name: bare.name,
          unit: bare.unit,
          quantity: 3,
        },
      ],
    });
    // some priced: the priced line has its amount, the order no total
    const some = priceLines([askedCement, askedBare], [cement, bare], false);
    expect(some).toMatchObject({ kind: 'priced' });
    expect(some).not.toHaveProperty('total');
    expect(some.kind === 'priced' && some.lines[0].amount).toBe(amountOf(cement.price!, 2));
    // all priced: a total, as always
    expect(priceLines([askedCement], [cement], false)).toMatchObject({
      kind: 'priced',
      total: amountOf(cement.price!, 2),
    });
  });

  it('corrects a line kept as it was, priced or not, and asks a price of a line added only while prices are required', () => {
    const old = [unpricedLine(1)];
    const keep = { productId: old[0].productId, quantity: 4 };
    // a line the order held without a price keeps none, even while prices are required
    const kept = correctedLines(old, [keep], [], true);
    expect(kept).toEqual({ kind: 'priced', lines: [{ ...old[0], quantity: 4 }] });
    // a line added of a product with no price: refused while required, written bare while optional
    expect(correctedLines(old, [keep, askedBare], [bare], true)).toEqual({
      kind: 'unpriced',
      productId: bare.id,
    });
    const added = correctedLines(old, [keep, askedBare], [bare], false);
    expect(added).toMatchObject({ kind: 'priced' });
    expect(added).not.toHaveProperty('total');
  });

  it('names a product with no price in a refusal as it names one that is gone', () => {
    expect(goneOf(unpricedProduct('p1', 'VT-9'))).toEqual({ kind: 'unpriced', code: 'VT-9' });
    expect(goneOf(unpricedProduct('p1'))).toEqual({ kind: 'unpriced', code: null });
    expect(goneOf(goneProduct('p1', 'VT-9'))).toEqual({ kind: 'product', code: 'VT-9' });
    expect(goneOf('product-other:1')).toBeNull();
    expect(goneOf(undefined)).toBeNull();
  });

  it('takes the parts of an order with no price in quantities alone, and its rest keeps none', () => {
    const lines = [unpricedLine(10)];
    const order: Order = { ...draft, lines, total: undefined, request: null };
    const { total: _total, ...held } = order;
    const first = partOf(held, [{ productId: lines[0].productId, quantity: 4 }]);
    expect(first).toEqual([{ ...lines[0], quantity: 4 }]);
    const withFirst = withPart(held, {
      id: DEMO_DELIVERIES[0].id,
      number: DEMO_DELIVERIES[0].number,
      day: DEMO_DELIVERIES[0].day,
      lines: first!,
    });
    expect(restOf(withFirst)).toEqual([{ ...lines[0], quantity: 6 }]);
    const done = withoutRest(withFirst);
    expect(done.lines).toEqual([{ ...lines[0], quantity: 4 }]);
    expect(done).not.toHaveProperty('total');
    expect(orderSchema.safeParse(done).success).toBe(true);
  });
});

describe('a delivery’s memo for its driver', () => {
  const tag = demoId(99);
  const ask = (driverNote: unknown) =>
    driverNoteRequestSchema.safeParse({ version: tag, driverNote });

  it('is set, changed and, for an empty one, taken off, and a delivery that says it already is the same delivery', () => {
    const [note] = DEMO_DELIVERIES;
    const set = driverNotedAs(note, 'Gọi trước');
    expect(set).toEqual({ ...note, driverNote: 'Gọi trước' });
    expect(driverNotedAs(set, 'Gọi trước')).toBe(set);
    expect(driverNotedAs(set, 'Cổng sau')).toEqual({ ...note, driverNote: 'Cổng sau' });
    expect(driverNotedAs(set, '')).toEqual(note);
    expect(driverNotedAs(note, '')).toBe(note);
    expect(deliveryRequestSchema.safeParse(set).data).toEqual(set);
  });

  it('is asked trimmed, empty to take it off, no longer than a note; a send’s is never empty', () => {
    expect(ask('  Gọi trước  ').data?.driverNote).toBe('Gọi trước');
    expect(ask('   ').data?.driverNote).toBe('');
    expect(ask('a'.repeat(NOTE_MAX)).success).toBe(true);
    expect(ask('a'.repeat(NOTE_MAX + 1)).success).toBe(false);
    expect(ask(undefined).success).toBe(false);
    const send = {
      id: DEMO_DELIVERIES[0].id,
      version: tag,
      driverId: demoId(1),
      day: DEMO_TODAY,
    };
    expect(sendOrderRequestSchema.safeParse(send).success).toBe(true);
    expect(sendOrderRequestSchema.safeParse({ ...send, driverNote: 'Gọi' }).success).toBe(true);
    for (const driverNote of ['', '  ', 'a'.repeat(NOTE_MAX + 1)]) {
      expect(sendOrderRequestSchema.safeParse({ ...send, driverNote }).success).toBe(false);
    }
  });

  it('is left off a record the log holds, and any other value stays as it is', () => {
    const note = { number: 'GH-1', driverNote: 'Gọi trước' };
    expect(withoutDriverNote(note)).toEqual({ number: 'GH-1' });
    for (const other of [null, undefined, 'x', DEMO_DELIVERIES[0]]) {
      expect(withoutDriverNote(other)).toBe(other);
    }
  });
});

describe('the last day said to the customer', () => {
  const request = {
    id: 'r',
    number: 'GH-1',
    driver: { id: 'd', code: 'NV-1', name: 'Tùng' },
    day: '2026-10-30',
  };
  const dropped = { number: 'GH-0', day: '2026-10-29' };
  const deliverOn = '2026-10-28';

  it.each([
    ['a waiting note’s', { request, dropped, deliverOn }, '2026-10-30'],
    ['with no note, the lost note’s', { request: null, dropped, deliverOn }, '2026-10-29'],
    [
      'for a note lost before its day was kept, the planned',
      { request: null, dropped: { number: 'GH-0' }, deliverOn },
      '2026-10-28',
    ],
    ['with neither note, the planned', { request: null, deliverOn }, '2026-10-28'],
    ['with a lost note and nothing planned, the note’s', { request: null, dropped }, '2026-10-29'],
    ['with nothing said, none', { request: null }, undefined],
  ] as const)('is %s day', (_name, order, day) => {
    expect(owedDayOf(order)).toBe(day);
  });

  it('is kept on an order where its lost note says it, and an older order without it still reads', () => {
    const older = {
      ...DEMO_ORDERS[0],
      state: 'confirmed',
      request: null,
      dropped: { number: 'GH-00001' },
    };
    expect(orderSchema.parse(older).dropped).toEqual({ number: 'GH-00001' });
    const kept = { ...older, dropped: { number: 'GH-00001', day: '2026-10-29' } };
    expect(orderSchema.parse(kept).dropped?.day).toBe('2026-10-29');
  });
});

describe('an order with no lines, by what the customer sent', () => {
  const [order] = DEMO_ORDERS;
  const { total: _total, ...rest } = order;
  const bare: Order = { ...rest, lines: [], message: { text: '10 áo đen\n5 quần' } };
  const asked = {
    id: newFiledId('orders', DEMO_TODAY, demoId(1)),
    customerId: demoId(2),
    extra: {},
  };

  it('holds no total', () => {
    expect(totalOf([])).toBeUndefined();
    expect(orderSchema.safeParse(bare).success).toBe(true);
    expect(orderSchema.safeParse({ ...bare, total: 1 }).success).toBe(false);
    expect(priceLines([], DEMO_PRODUCTS, true)).toEqual({ kind: 'priced', lines: [] });
  });

  it('is asked with `noLines`: no lines without it is refused, and both together too', () => {
    const takes = (body: object) =>
      firstSaveOrderRequestSchema.safeParse({ ...asked, ...body }).success;
    expect(takes({ lines: [], noLines: true })).toBe(true);
    expect(takes({ lines: [], noLines: true, message: { text: 'x' } })).toBe(true);
    expect(takes({ lines: [] })).toBe(false);
    expect(takes({ lines: [{ productId: cement.id, quantity: 1 }], noLines: true })).toBe(false);
    const correct = { version: TAG, lines: [] };
    expect(correctOrderRequestSchema.safeParse({ ...correct, noLines: true }).success).toBe(true);
    expect(correctOrderRequestSchema.safeParse(correct).success).toBe(false);
  });

  it('a message is a text or a photo at least', () => {
    const takes = (message: object) => messageSchema.safeParse(message).success;
    expect(takes({ text: ' a ' })).toBe(true);
    expect(takes({ photos: [demoId(1)] })).toBe(true);
    expect(takes({})).toBe(false);
    expect(takes({ text: '  ' })).toBe(false);
    expect(takes({ text: 'a'.repeat(MESSAGE_MAX + 1) })).toBe(false);
    expect(takes({ photos: [demoId(1), demoId(1)] })).toBe(false);
    const many = Array.from({ length: MESSAGE_PHOTOS_MAX + 1 }, (_, at) => demoId(at + 1));
    expect(takes({ photos: many })).toBe(false);
    expect(takes({ photos: many.slice(1) })).toBe(true);
  });

  it('is set, replaced, taken off by none, or left as it is when none is sent', () => {
    expect(messagedAs(bare, undefined)).toBe(bare);
    expect(messagedAs(bare, { text: 'x' }).message).toEqual({ text: 'x' });
    expect(messagedAs(bare, null)).not.toHaveProperty('message');
  });

  it('an order of the form before is read', () => {
    const before = { ...order, schemaVersion: ORDER_KIND.forms.at(-2)!.version };
    const read = storedOrdersSchema.safeParse({ records: [{ v: TAG, record: before }] });
    expect(read.success).toBe(true);
    expect(read.data?.records[0].record).not.toHaveProperty('message');
  });

  it('a second press with another message is not the same add', () => {
    const sent = {
      customerId: customerIdOf(bare.customer) ?? '',
      lines: [],
      noLines: true as const,
      message: { text: bare.message!.text! },
      extra: bare.extra,
    };
    expect(orderAddedAs(sent, bare)).toBe(true);
    expect(orderAddedAs({ ...sent, message: { text: 'other' } }, bare)).toBe(false);
    expect(orderAddedAs({ ...sent, message: null }, bare)).toBe(false);
    const pictured = { ...bare, message: { photos: [demoId(1)] } };
    expect(orderAddedAs({ ...sent, message: { photos: [demoId(1)] } }, pictured)).toBe(true);
    expect(orderAddedAs({ ...sent, message: { photos: [demoId(2)] } }, pictured)).toBe(false);
  });

  it('one delivery finishes it, and nothing of it may be returned', () => {
    expect(isWhole(bare)).toBe(true);
    expect(partOf(bare, undefined)).toEqual([]);
    expect(partOf(bare, [{ productId: cement.id, quantity: 1 }])).toBeNull();
    expect(partOfLink(bare, [])).toEqual({});
    expect(afterPart(bare, { ...DEMO_DELIVERIES[0], lines: [] })).toBe(bare);
    expect(returnableOf({ ...bare, state: 'fulfilled' })).toEqual([]);
  });

  it('keeps the customer’s words out of what the log holds, the pictures’ ids staying', () => {
    expect(withoutDriverNote(bare)).not.toHaveProperty('message');
    expect(
      withoutDriverNote({ ...bare, message: { text: 'secret', photos: [demoId(1)] } }),
    ).toMatchObject({ message: { photos: [demoId(1)] } });
    expect(
      JSON.stringify(withoutDriverNote({ ...bare, message: { text: 'secret' } })),
    ).not.toContain('secret');
    expect(withoutDriverNote(order)).toBe(order);
  });
});

describe('a walk-in buyer with no name', () => {
  const walkIn = { name: 'Khách lẻ · 0903-111-001', unnamed: true as const, phone: '0903111001' };

  it('is kept marked, and asked only with a phone', () => {
    const copy = walkInCopyOf(walkIn);
    expect(copy.unnamed).toBe(true);
    expect(isUnnamed(copy)).toBe(true);
    expect(isUnnamed(walkInCopyOf({ name: 'An' }))).toBe(false);
    expect(walkInRequestSchema.safeParse(walkIn).success).toBe(true);
    expect(walkInRequestSchema.safeParse({ name: 'Khách lẻ', unnamed: true }).success).toBe(false);
  });

  it('is the same add pressed again only with the same mark', () => {
    const [order] = DEMO_ORDERS;
    const stored = { ...order, customer: walkInCopyOf(walkIn) };
    const sent = {
      walkIn,
      lines: order.lines.map(({ productId, quantity }) => ({ productId, quantity })),
      extra: order.extra,
    };
    expect(orderAddedAs(sent, stored)).toBe(true);
    const named = { name: walkIn.name, phone: walkIn.phone };
    expect(orderAddedAs({ ...sent, walkIn: named }, stored)).toBe(false);
  });

  it('is the same add pressed again whatever language its name was written in, by its phone and place', () => {
    const [order] = DEMO_ORDERS;
    const stored = { ...order, customer: walkInCopyOf(walkIn) };
    const sent = {
      walkIn: { ...walkIn, name: 'Walk-in customer · 0903-111-001' },
      lines: order.lines.map(({ productId, quantity }) => ({ productId, quantity })),
      extra: order.extra,
    };
    expect(orderAddedAs(sent, stored)).toBe(true);
    const other = { ...sent.walkIn, phone: '0903111002' };
    expect(orderAddedAs({ ...sent, walkIn: other }, stored)).toBe(false);
    const placed = { ...sent.walkIn, address: '12 Lê Lợi' };
    expect(orderAddedAs({ ...sent, walkIn: placed }, stored)).toBe(false);
    // a name given stays compared
    const given = { name: 'Anh Ba', phone: walkIn.phone };
    const held = { ...order, customer: walkInCopyOf(given) };
    expect(orderAddedAs({ ...sent, walkIn: { ...given, name: 'Chị Tư' } }, held)).toBe(false);
  });
});
