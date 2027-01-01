import { statusOf } from './flow';
import type { FlowConfig, FlowKind, FlowRecord } from './flow-config';
import {
  afterPart,
  goesBack,
  deliveredOf,
  type DeliveryRequest,
  holdsGoods,
  isWhole,
  type Order,
  splitRest,
  withPart,
} from './orders';

const linkOf = (order: FlowRecord) => (order as unknown as Order).request;
const orderIdOf = (delivery: FlowRecord) => (delivery.order as { id: string }).id;
const goodsLines = (lines: readonly { productId: string; quantity: number }[]) =>
  lines.map(({ productId, quantity }) => ({ item: productId, quantity }));
const LIVE_ORDER = ['confirmed', 'fulfilled'];

/** Whether goods that are out are to be asked back. */
const asksBack = (record: FlowRecord) => {
  const order = record as unknown as Order;
  return holdsGoods(order) && goesBack(order);
};

/** Whether an order is not yet finished: its state is neither of the order kind's ends (fulfilled, cancelled). */
export const orderOpen = (order: Pick<Order, 'state'>) => !ORDER_FLOW.ends.includes(order.state);

/** The status a give to a driver lands on under a company's flow: the one it named as `given`, else none (the order keeps its step). */
export const givenAt = (flow: FlowConfig): string | undefined => flow.kinds['order']?.given;

/** The status a carrier's send lands on under a company's flow, none where the order keeps its step: the one it named as
 * `carrierSent` (`null`: none), as every line's config does; where it named neither, the given status, else none. */
export const outsideSentAt = (flow: FlowConfig): string | undefined => {
  const sent = flow.kinds['order']?.carrierSent;
  return sent !== undefined ? (sent ?? undefined) : givenAt(flow);
};

/** Whether an order may be given, or sent outside, from where it stands: any step, but for a company that names one
 * (`giveFrom`). The order's own state and notes are `mayGive`'s. */
export const givesNow = (flow: FlowConfig, order: FlowRecord | Order): boolean => {
  const from = flow.kinds['order']?.giveFrom;
  return from === undefined || statusOf({ order: ORDER_FLOW }, flow, 'order', order) === from;
};

/** Whether a waiting note's driver may report it, delivered or not, from where it stands: any step, but for a company
 * whose driver takes the goods first (`reportFrom`). */
export const reportsNow = (flow: FlowConfig, note: FlowRecord | DeliveryRequest): boolean => {
  const from = flow.kinds['request']?.reportFrom;
  return from === undefined || statusOf({ request: REQUEST_FLOW }, flow, 'request', note) === from;
};

/** What the engine is told of an order: its stages, its buttons (the checks of a person's press stay in the
 * route), the delivery it names, and what holds whatever a company's config says: an order cancelled
 * cancels its waiting delivery. */
export const ORDER_FLOW: FlowKind = {
  starts: ['draft'],
  ends: ['fulfilled', 'cancelled'],
  stands: { draft: null, confirmed: 'waiting', fulfilled: null, cancelled: null },
  buttons: {
    confirm: { from: ['draft'], to: 'confirmed' },
    send: { from: ['confirmed'], to: 'confirmed' },
    cancel: { from: ['draft', 'confirmed'], to: 'cancelled' },
    // a confirmed order taken back to draft (`mayReopen` is the route's check)
    reopen: { from: ['confirmed'], to: 'draft' },
    fulfil: {
      from: ['confirmed'],
      to: 'fulfilled',
      rule: ['delivered'],
      // an order is fulfilled when its parts add up; a delivery of a part leaves it confirmed
      when: (order, cause) =>
        isWhole(withPart(order as unknown as Order, cause as unknown as DeliveryRequest)),
      // the link's day and driver, for the last time: the delivery's own; goods still asked back go on being out in the
      // delivery that fulfils the order, so the mark is dropped
      apply: ({ returning: _returning, ...order }, cause) => ({
        ...order,
        request: { ...linkOf(order), day: cause.day, driver: cause.driver },
      }),
    },
  },
  link: {
    kind: 'request',
    idOf: (order) => linkOf(order)?.id ?? null,
    live: (order, delivery) =>
      LIVE_ORDER.includes(order.state) &&
      linkOf(order)?.id === delivery.id &&
      ['waiting', 'delivered'].includes(delivery.state),
  },
  stood: (order) => linkOf(order)?.from ?? 'confirmed',
  // a step of its own pressed while a delivery is on its way is where the order stands: a note cancelled
  // or moved back, and a part delivered, bring it back there
  moved: (order, status) => {
    const link = linkOf(order);
    if (!link) return order;
    const { from: _from, ...rest } = link;
    return { ...order, request: status === 'confirmed' ? rest : { ...rest, from: status } };
  },
  // what a company may set aside or send out: the lines of its order, from the confirm on
  goods: {
    lines: (order) => goodsLines(splitRest(order as unknown as Order).onTheWay),
    out: (order) => goodsLines(deliveredOf(order as unknown as Order)),
    rest: (order) => ({
      lines: goodsLines(splitRest(order as unknown as Order).heldBack),
      status: (order as unknown as Order).request?.from ?? 'confirmed',
    }),
    // goods that left and were not received back stay out
    pinned: (order) => (order as unknown as Order).returning === true,
    at: { confirmed: ['free', 'held', 'out'], fulfilled: ['out'] },
  },
  enter: {
    // an order back to draft cancels its waiting delivery, with no reason
    draft: (_order, before, get) => {
      const id = linkOf(before)?.id;
      return id !== undefined && get('request', id)?.state === 'waiting'
        ? [{ kind: 'request', id, stage: 'cancelled' }]
        : [];
    },
    cancelled: (order, before, get) => {
      const id = linkOf(before)?.id;
      return [
        ...(id !== undefined && get('request', id)?.state === 'waiting'
          ? [
              {
                kind: 'request',
                id,
                stage: 'cancelled',
                // the delivery says what its order's cancel said
                patch: (delivery: FlowRecord) =>
                  order.cancelReason === undefined
                    ? delivery
                    : { ...delivery, cancelReason: order.cancelReason },
              },
            ]
          : []),
        // goods that are out when the order is cancelled are asked back
        ...(asksBack(before)
          ? [
              {
                kind: 'order',
                id: order.id,
                patch: (one: FlowRecord) => ({ ...one, returning: true }),
              },
            ]
          : []),
      ];
    },
  },
};

/** An order whose give took it to the company's given step, its note gone: back at the step it was given from (the stage's own where none), as a part delivered leaves it. */
const backFromGiven = (order: FlowRecord): FlowRecord => {
  const { status: _status, ...rest } = order as unknown as Order;
  const from = rest.request?.from;
  return { ...rest, ...(from === undefined ? {} : { status: from }) };
};

/** The same of a delivery: a cancelled delivery is no longer its order's. */
export const REQUEST_FLOW: FlowKind = {
  starts: ['waiting'],
  ends: ['delivered', 'cancelled'],
  stands: { waiting: 'confirmed', delivered: 'confirmed', cancelled: 'confirmed' },
  buttons: {
    deliver: { from: ['waiting'], to: 'delivered' },
    cancel: { from: ['waiting'], to: 'cancelled' },
  },
  link: {
    kind: 'order',
    idOf: orderIdOf,
    live: (delivery, order) =>
      LIVE_ORDER.includes(order.state) && linkOf(order)?.id === delivery.id,
  },
  enter: {
    // a part of the order delivered: the order takes it, and where it is not whole is given again from where it stood
    delivered: (delivery) => [
      {
        kind: 'order',
        id: orderIdOf(delivery),
        patch: (order) =>
          linkOf(order)?.id === delivery.id
            ? afterPart(order as unknown as Order, delivery as unknown as DeliveryRequest)
            : order,
      },
    ],
    cancelled: (delivery) => [
      {
        kind: 'order',
        id: orderIdOf(delivery),
        patch: (order) =>
          linkOf(order)?.id === delivery.id
            ? {
                ...(linkOf(order)?.landed === true ? backFromGiven(order) : order),
                // goods that are out with the delivery are asked back
                ...(asksBack(order) ? { returning: true } : {}),
                request: null,
                dropped: {
                  number: delivery.number,
                  day: delivery.day,
                  ...(delivery.cancelReason === undefined ? {} : { reason: delivery.cancelReason }),
                },
              }
            : order,
      },
    ],
  },
};

/** The engine's own, with no step of a company's: today's two automatic things, as rules. A delivery
 * delivered fulfils its order; one cancelled leaves its order where a confirmed order stands. */
export const BARE_FLOW: FlowConfig = {
  kinds: { order: { statuses: [], moves: [] }, request: { statuses: [], moves: [] } },
  rules: [
    {
      key: 'delivered-fulfils',
      when: { kind: 'request', status: 'delivered' },
      then: { link: 'order', status: 'fulfilled' },
    },
    {
      key: 'cancelled-frees',
      when: { kind: 'request', status: 'cancelled' },
      then: { link: 'order', status: 'confirmed' },
    },
  ],
};

/** The config a company that set nothing ran before steps were one line (`DEFAULT_LINE` is what it runs now): the
 * legacy app's default order statuses, going forward only. The engine's tests run it. */
export const DEFAULT_FLOW: FlowConfig = {
  kinds: {
    order: {
      statuses: [
        {
          key: 'draft',
          stage: 'draft',
          word: { vi: 'Nháp', en: 'Draft' },
          colour: 'hue-1',
          icon: 'pencil',
        },
        {
          key: 'confirmed',
          stage: 'confirmed',
          word: { vi: 'Mới', en: 'New' },
          colour: 'info',
          icon: 'file-plus',
          act: { vi: 'Chốt đơn', en: 'Place order' },
        },
        {
          key: 'accepted',
          stage: 'confirmed',
          word: { vi: 'Đã xác nhận', en: 'Confirmed' },
          colour: 'hue-3',
          icon: 'circle-check',
          act: { vi: 'Xác nhận', en: 'Confirm' },
        },
        {
          key: 'ready',
          stage: 'confirmed',
          word: { vi: 'Có hàng', en: 'In stock' },
          colour: 'hue-5',
          icon: 'package',
          act: { vi: 'Có hàng', en: 'Mark ready' },
        },
        {
          key: 'shipped',
          stage: 'confirmed',
          word: { vi: 'Đã gửi', en: 'Shipped' },
          colour: 'warning',
          icon: 'truck',
          act: { vi: 'Gửi hàng', en: 'Ship' },
        },
        {
          key: 'fulfilled',
          stage: 'fulfilled',
          word: { vi: 'Đã giao', en: 'Delivered' },
          colour: 'success',
          icon: 'package-export',
        },
        {
          key: 'cancelled',
          stage: 'cancelled',
          word: { vi: 'Đã hủy', en: 'Cancelled' },
          colour: 'danger',
          icon: 'circle-x',
          act: { vi: 'Hủy', en: 'Cancel' },
        },
      ],
      moves: [
        ['confirmed', 'accepted'],
        ['accepted', 'ready'],
        ['ready', 'shipped'],
      ],
      // After `goods` and `moves`, where the flow's schema puts it: a settings file reads back byte for byte.
      confirmFirst: true,
    },
    request: {
      statuses: [
        {
          key: 'waiting',
          stage: 'waiting',
          word: { vi: 'Đang chờ giao', en: 'Waiting' },
          colour: 'hue-9',
          icon: 'clock',
        },
        {
          key: 'delivered',
          stage: 'delivered',
          word: { vi: 'Đã giao', en: 'Delivered' },
          colour: 'success',
          icon: 'package-export',
        },
        {
          key: 'cancelled',
          stage: 'cancelled',
          word: { vi: 'Đã hủy', en: 'Cancelled' },
          colour: 'danger',
          icon: 'circle-x',
        },
      ],
      moves: [],
    },
  },
  rules: BARE_FLOW.rules.slice(0, 1),
};
