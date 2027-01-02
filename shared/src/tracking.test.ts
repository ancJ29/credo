import { describe, expect, it } from 'vitest';
import { demoId } from './demo';
import { filedIdSchema } from './ids';
import {
  type DeliveryRequest,
  deliveryRequestSchema,
  type Order,
  orderLineSchema,
  orderSchema,
} from './orders';
import {
  customerLinkReplySchema,
  trackedNoteId,
  trackedNewestFirst,
  trackedOrder,
  trackedReplySchema,
  trackingAddress,
  trackingHandle,
  trackingOn,
} from './tracking';

const TODAY = '2026-12-30';
const TOMORROW = '2026-12-31';
const ORDER_ID = `O20261230${demoId(1)}`;
const NOTE_ID = `D20261230${demoId(2)}`;
/** Three in the afternoon of a Vietnam day, as a time. */
const at = (day: string) => Date.parse(`${day}T08:00:00Z`);

/** A text no customer may see, wherever a field of staff holds text. */
const NEVER = 'NEVER-SHOWN';

const line = {
  productId: demoId(3),
  code: `${NEVER}-code`,
  name: 'Quần short thể thao nữ',
  unit: 'cái',
  price: 918_273,
  quantity: 50,
  amount: 45_913_650,
};

/** Every field an order may hold, filled. */
const FULL: Required<Order> = {
  id: ORDER_ID,
  number: 'DH-261230-001',
  day: TODAY,
  state: 'confirmed',
  status: 'never-status',
  goods: 'held',
  restGoods: 'held',
  goodsOut: [{ item: `${NEVER}-item`, quantity: 1 }],
  customer: {
    id: demoId(4),
    code: `${NEVER}-customer`,
    name: `${NEVER}-copy`,
    extra: { phone: '0909999999', address: `${NEVER}-address` },
  },
  lines: [line],
  message: { text: `${NEVER}-message`, photos: [demoId(5)] },
  total: 45_913_650,
  request: {
    id: NOTE_ID,
    number: 'GH-261230-001',
    day: TOMORROW,
    driver: { id: demoId(6), code: `${NEVER}-driver`, name: `${NEVER}-driver-name` },
  },
  cancelReason: `${NEVER}-reason`,
  note: `${NEVER}-note`,
  orderedOn: '2026-12-29',
  urgent: true,
  outside: { how: 'counter' },
  deliverOn: TOMORROW,
  copiedFrom: { id: `O20261201${demoId(7)}`, number: 'DH-261201-009' },
  dropped: { number: 'GH-261229-009', reason: `${NEVER}-dropped`, day: TOMORROW },
  corrected: { at: 1, by: `${NEVER}-corrector` },
  delivered: [],
  returning: true,
  returns: [],
  count: {
    at: 1,
    by: { id: demoId(9), name: `${NEVER}-counter` },
    short: [{ productId: line.productId, quantity: 8 }],
    answer: 'part',
  },
  givenUp: [
    {
      productId: demoId(10),
      code: `${NEVER}-gone`,
      name: `${NEVER}-gone-name`,
      unit: 'cái',
      quantity: 3,
    },
  ],
  payments: [],
  paid: 'partial',
  confirmedOn: '2026-12-28',
  madeAt: 1,
  madeBy: demoId(8),
  extra: { secret: `${NEVER}-own` },
  schemaVersion: '20261230-1027-5bec',
};

const NOTE: DeliveryRequest = {
  id: NOTE_ID,
  number: 'GH-261230-001',
  day: TOMORROW,
  state: 'waiting',
  driver: { id: demoId(6), code: `${NEVER}-driver`, name: `${NEVER}-driver-name` },
  order: { id: ORDER_ID, day: TODAY, number: 'DH-261230-001' },
  customer: FULL.customer,
  lines: [line],
  madeAt: 1,
  driverNote: `${NEVER}-memo`,
  extra: {},
};

/** A confirmed order with nothing but what it needs. */
const PLAIN: Order = {
  id: ORDER_ID,
  number: 'DH-261230-001',
  day: TODAY,
  state: 'confirmed',
  customer: FULL.customer,
  lines: [line],
  request: null,
  madeAt: 1,
  extra: {},
};
const LINKED: Order = { ...PLAIN, request: FULL.request };
const LINE = { name: line.name, unit: line.unit, quantity: 50 };
const PART_ASKED = [{ productId: line.productId, quantity: 20 }];

describe('what a customer is sent', () => {
  // A new field of an order, a note or a line is red here until somebody lists it under "shown" or "never": what
  // a stranger is sent is built field by field, and this is where that is decided.
  it.each([
    [
      'an order',
      orderSchema,
      ['number', 'day', 'orderedOn', 'lines', 'message', 'deliverOn', 'outside', 'delivered'],
      // read to say where the order stands, never sent
      ['state', 'request', 'dropped', 'returns'],
      [
        'id',
        'status',
        'goods',
        'restGoods',
        'goodsOut',
        'customer',
        'total',
        'cancelReason',
        'note',
        'urgent',
        'count',
        'givenUp',
        'copiedFrom',
        'corrected',
        'returning',
        'payments',
        'paid',
        'confirmedOn',
        'madeAt',
        'madeBy',
        'extra',
        'schemaVersion',
      ],
    ],
    [
      'a note',
      deliveryRequestSchema,
      ['day', 'deliveredAt'],
      ['id', 'state', 'status', 'lines', 'number'],
      [
        'driver',
        'order',
        'customer',
        'message',
        'total',
        'collect',
        'madeAt',
        'cancelReason',
        'failed',
        'byClose',
        'first',
        'note',
        'driverNote',
        'markedBy',
        'corrected',
        'extra',
        'schemaVersion',
      ],
    ],
    [
      'a line',
      orderLineSchema,
      ['name', 'unit', 'quantity', 'picks'],
      ['productId'],
      ['code', 'price', 'amount'],
    ],
  ])('every key of %s is named shown, read or never', (_what, schema, shown, read, never) => {
    expect(Object.keys(schema.shape).sort()).toEqual([...shown, ...read, ...never].sort());
  });

  it('gives none of the "never" for an order with every field filled', () => {
    for (const [order, note] of [
      [FULL, NOTE],
      [FULL, { ...NOTE, status: 'left' }],
      [{ ...FULL, outside: { how: 'carrier' as const, carrier: 'Viettel Post' } }, undefined],
      [
        { ...FULL, state: 'fulfilled' as const, outside: undefined, returns: undefined },
        { ...NOTE, state: 'delivered' as const, deliveredAt: at(TODAY) },
      ],
    ] as const) {
      const sent = trackedOrder(order, note, TODAY);
      expect(sent).not.toBeNull();
      const text = JSON.stringify(sent);
      expect(text).not.toContain(NEVER);
      for (const money of ['918273', '45913650']) expect(text).not.toContain(money);
      for (const id of [FULL.id, NOTE_ID, demoId(3), demoId(4), demoId(6)])
        expect(text).not.toContain(id);
      expect(() => trackedReplySchema.parse({ customer: 'A', orders: [sent] })).not.toThrow();
    }
  });

  it.each<[string, Order, DeliveryRequest | undefined, object | null]>([
    ['a draft, or taken back to draft', { ...PLAIN, state: 'draft' }, undefined, null],
    [
      'confirmed, no delivery, with its planned day',
      { ...PLAIN, deliverOn: TOMORROW },
      undefined,
      { stage: 'received', on: TOMORROW },
    ],
    [
      'planned for today',
      { ...PLAIN, deliverOn: TODAY },
      undefined,
      { stage: 'received', on: TODAY },
    ],
    ['a planned day past', { ...PLAIN, deliverOn: '2026-12-29' }, undefined, { stage: 'received' }],
    ['a note waiting', LINKED, NOTE, { stage: 'waiting', on: TOMORROW }],
    ['a note whose day is past', LINKED, { ...NOTE, day: '2026-12-29' }, { stage: 'waiting' }],
    ['its goods gone', LINKED, { ...NOTE, status: 'left' }, { stage: 'onTheWay' }],
    [
      'a note that carries part of the order',
      { ...LINKED, request: { ...FULL.request!, part: PART_ASKED } },
      NOTE,
      { stage: 'waitingPart', on: TOMORROW },
    ],
    [
      'part of the order, its day past',
      { ...LINKED, request: { ...FULL.request!, part: PART_ASKED } },
      { ...NOTE, day: '2026-12-29' },
      { stage: 'waitingPart' },
    ],
    [
      'part of the order gone',
      { ...LINKED, request: { ...FULL.request!, part: PART_ASKED } },
      { ...NOTE, status: 'left' },
      { stage: 'onTheWayPart' },
    ],
    [
      'with a carrier and a code',
      { ...PLAIN, outside: { how: 'carrier', carrier: 'Viettel Post', code: 'VT1' } },
      undefined,
      { stage: 'carrier', carrier: 'Viettel Post', code: 'VT1' },
    ],
    [
      'its delivery failed: no day, no reason',
      { ...PLAIN, deliverOn: TOMORROW, dropped: { number: 'GH-261229-001', reason: 'x' } },
      undefined,
      { stage: 'received' },
    ],
    [
      'its note cancelled, the order not yet written',
      { ...LINKED, deliverOn: TOMORROW },
      { ...NOTE, state: 'cancelled' },
      { stage: 'received' },
    ],
    [
      'just delivered',
      { ...LINKED, state: 'fulfilled' },
      { ...NOTE, state: 'delivered', deliveredAt: at(TODAY) },
      { stage: 'delivered', on: TODAY },
    ],
    [
      'delivered yesterday, to the end of today',
      { ...LINKED, state: 'fulfilled' },
      { ...NOTE, state: 'delivered', deliveredAt: at('2026-12-29') },
      { stage: 'delivered', on: '2026-12-29' },
    ],
    [
      'delivered before yesterday',
      { ...LINKED, state: 'fulfilled' },
      { ...NOTE, state: 'delivered', deliveredAt: at('2026-12-28') },
      null,
    ],
    [
      'delivered, the order not yet written',
      LINKED,
      { ...NOTE, state: 'delivered', deliveredAt: at(TODAY) },
      { stage: 'delivered', on: TODAY },
    ],
    ['fulfilled, its note not read', { ...LINKED, state: 'fulfilled' }, undefined, null],
    [
      'handed over at the counter',
      { ...PLAIN, state: 'fulfilled', outside: { how: 'counter' } },
      undefined,
      null,
    ],
    ['cancelled', { ...PLAIN, state: 'cancelled' }, undefined, null],
    [
      'returned later',
      {
        ...LINKED,
        state: 'fulfilled',
        returns: [
          {
            at: 1,
            by: { id: null, code: null, name: 'A' },
            lines: [{ productId: line.productId, quantity: 1, good: 1 }],
          },
        ],
      },
      { ...NOTE, state: 'delivered', deliveredAt: at(TODAY) },
      null,
    ],
  ])('%s', (_name, order, note, place) => {
    const sent = trackedOrder(order, note, TODAY);
    if (place === null) expect(sent).toBeNull();
    else {
      expect(sent).toEqual({ number: order.number, day: TODAY, lines: [LINE], ...place });
    }
  });

  const part = {
    id: NOTE_ID,
    number: 'GH-261230-001',
    day: TODAY,
    lines: [{ ...line, quantity: 20 }],
  };

  it('says how much came of an order given in part, until the rest is delivered or cancelled', () => {
    const sent = trackedOrder({ ...PLAIN, delivered: [part] }, undefined, TODAY);
    expect(sent).toMatchObject({ stage: 'part', lines: [{ ...LINE, delivered: 20 }] });
    // a second line of which nothing came
    const two = { ...line, productId: demoId(9), name: 'Tất' };
    expect(
      trackedOrder({ ...PLAIN, lines: [line, two], delivered: [part] }, undefined, TODAY)?.lines,
    ).toEqual([
      { ...LINE, delivered: 20 },
      { name: 'Tất', unit: 'cái', quantity: 50, delivered: 0 },
    ]);
    // the part delivered and the order not yet written
    expect(
      trackedOrder(
        LINKED,
        { ...NOTE, state: 'delivered', deliveredAt: 1, lines: part.lines },
        TODAY,
      ),
    ).toMatchObject({ stage: 'part' });
    // a rest sent with a carrier
    expect(
      trackedOrder(
        { ...PLAIN, delivered: [part], outside: { how: 'carrier', carrier: 'Viettel Post' } },
        undefined,
        TODAY,
      ),
    ).toMatchObject({ stage: 'part', carrier: 'Viettel Post' });
  });

  it.each<[string, Partial<DeliveryRequest>, number, object]>([
    ['all of the rest waiting', {}, 30, { rest: 'waiting', on: TOMORROW }],
    ['all of the rest waiting, its day past', { day: '2026-12-29' }, 30, { rest: 'waiting' }],
    ['all of the rest gone', { status: 'left' }, 30, { rest: 'onTheWay' }],
    ['some of the rest waiting', {}, 10, { rest: 'someWaiting', on: TOMORROW }],
    ['some of the rest gone', { status: 'left' }, 10, { rest: 'someOnTheWay' }],
  ])('says where the rest is beside the part that came: %s', (_name, was, asked, rest) => {
    const request = {
      ...FULL.request!,
      part: [{ productId: line.productId, quantity: asked }],
    };
    const sent = trackedOrder(
      { ...LINKED, request, delivered: [part] },
      { ...NOTE, ...was },
      TODAY,
    );
    expect(sent).toEqual({
      number: LINKED.number,
      day: TODAY,
      stage: 'part',
      lines: [{ ...LINE, delivered: 20 }],
      ...rest,
    });
  });

  it('counts the day of a delivery by Vietnam’s midnight', () => {
    const sent = trackedOrder(
      { ...LINKED, state: 'fulfilled' },
      { ...NOTE, state: 'delivered', deliveredAt: Date.parse('2026-12-29T17:30:00Z') },
      '2026-12-31',
    );
    expect(sent).toMatchObject({ stage: 'delivered', on: '2026-12-30' });
  });

  it('shows as delivered an order whose driver reported ten days after the note’s day', () => {
    const late: Order = {
      ...LINKED,
      state: 'fulfilled',
      request: { ...FULL.request!, day: '2026-12-20' },
    };
    expect(trackedNoteId(late, TODAY)).toBe(NOTE_ID);
    const note = {
      ...NOTE,
      day: '2026-12-20',
      state: 'delivered' as const,
      deliveredAt: at(TODAY),
    };
    expect(trackedOrder(late, note, TODAY)).toMatchObject({ stage: 'delivered', on: TODAY });
  });

  it('draws a picked line’s cells and fields, and the customer’s words only where there is no product', () => {
    const picks = {
      fields: [
        { key: 'size', label: { vi: 'Cỡ', en: 'Size' } },
        {
          key: 'colour',
          label: { vi: 'Màu', en: 'Colour' },
          names: { black: { vi: 'Đen', en: 'Black' } },
        },
      ],
      cells: [{ of: { size: 'M', colour: 'black' }, quantity: 50 }],
    };
    expect(
      trackedOrder({ ...PLAIN, lines: [{ ...line, picks }] }, undefined, TODAY)?.lines,
    ).toEqual([{ ...LINE, picks }]);
    const words = { ...PLAIN, lines: [], message: { text: 'cho chị 20 cái', photos: [demoId(5)] } };
    expect(trackedOrder(words, undefined, TODAY)).toMatchObject({
      lines: [],
      message: 'cho chị 20 cái',
    });
    expect(
      trackedOrder({ ...words, message: { photos: [demoId(5)] } }, undefined, TODAY),
    ).not.toHaveProperty('message');
  });

  it('reads a note for a confirmed order, and for a fulfilled one only for the last month', () => {
    expect(trackedNoteId(PLAIN, TODAY)).toBeNull();
    expect(trackedNoteId(LINKED, TODAY)).toBe(NOTE_ID);
    expect(trackedNoteId({ ...LINKED, state: 'draft' }, TODAY)).toBeNull();
    const done = (day: string): Order => ({
      ...LINKED,
      state: 'fulfilled',
      request: { ...FULL.request!, day },
    });
    expect(trackedNoteId(done('2026-11-30'), TODAY)).toBe(NOTE_ID);
    expect(trackedNoteId(done('2026-11-29'), TODAY)).toBeNull();
  });

  it('lists the newest order first', () => {
    const one = trackedOrder(PLAIN, undefined, TODAY)!;
    const older = { ...one, day: '2026-12-29', number: 'DH-261229-001' };
    expect(trackedNewestFirst([older, one])).toEqual([one, older]);
  });
});

describe('a customer’s link', () => {
  const handle = `${demoId(4)}.${'a'.repeat(43)}`;

  it('holds its secret after #, and reads it back', () => {
    expect(trackingAddress('an-sport', handle)).toBe(`/track?client-code=an-sport#${handle}`);
    expect(trackingHandle(handle)).toEqual({ customerId: demoId(4), secret: 'a'.repeat(43) });
  });

  it.each(['', demoId(4), `${demoId(4)}.short`, `x.${'a'.repeat(43)}`, `${handle}.x`])(
    'reads no handle from "%s"',
    (text) => expect(trackingHandle(text)).toBeNull(),
  );

  it('is given only where the company ticked it, and says its address and end alone', () => {
    expect(trackingOn({})).toBe(false);
    expect(trackingOn({ customerTracking: { on: false } })).toBe(false);
    expect(trackingOn({ customerTracking: { on: true } })).toBe(true);
    expect(customerLinkReplySchema.parse({ link: '/track', endsAt: 1 }).endsAt).toBe(1);
    expect(filedIdSchema('orders').safeParse(ORDER_ID).success).toBe(true);
  });
});
