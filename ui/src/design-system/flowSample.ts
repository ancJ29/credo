import type { FlowConfig } from '@credo/shared';

/** The gallery's own sample of a company's config: statuses of its own for orders and deliveries, their moves, rules and goods. The gallery never reads the demo's data, which belongs to the fake build alone. */
export const SAMPLE_FLOW: FlowConfig = {
  kinds: {
    order: {
      statuses: [
        { key: 'confirmed', stage: 'confirmed', word: { vi: 'Chờ giao', en: 'To deliver' } },
        { key: 'on-the-way', stage: 'confirmed', word: { vi: 'Đang giao', en: 'On its way' } },
        { key: 'fulfilled', stage: 'fulfilled', word: { vi: 'Hoàn tất', en: 'Done' } },
      ],
      moves: [
        ['confirmed', 'on-the-way'],
        ['on-the-way', 'confirmed'],
      ],
      goods: { confirmed: 'held', 'on-the-way': 'held', fulfilled: 'out' },
    },
    request: {
      statuses: [
        { key: 'waiting', stage: 'waiting', word: { vi: 'Chờ lấy hàng', en: 'To pick up' } },
        { key: 'picked-up', stage: 'waiting', word: { vi: 'Đang giao', en: 'On its way' } },
      ],
      moves: [
        ['waiting', 'picked-up'],
        ['picked-up', 'waiting'],
      ],
    },
  },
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
    {
      key: 'on-its-way',
      when: { kind: 'request', status: 'picked-up' },
      then: { link: 'order', status: 'on-the-way' },
    },
    {
      key: 'back-to-wait',
      when: { kind: 'request', status: 'waiting' },
      then: { link: 'order', status: 'confirmed' },
    },
  ],
};

/** The same company that confirms its orders first, the goods set aside, and gives them to a driver and a day later. */
export const CONFIRM_FIRST_FLOW: FlowConfig = {
  ...SAMPLE_FLOW,
  kinds: { ...SAMPLE_FLOW.kinds, order: { ...SAMPLE_FLOW.kinds.order, confirmFirst: true } },
};

/** The sample with a way missing in the orders' stage where work goes on: "Đang giao" may not be pressed back to "Chờ giao", so the stage is no longer free. */
export const LIMITED_FLOW: FlowConfig = {
  ...SAMPLE_FLOW,
  kinds: {
    ...SAMPLE_FLOW.kinds,
    order: {
      ...SAMPLE_FLOW.kinds.order,
      moves: SAMPLE_FLOW.kinds.order.moves.filter(([from]) => from !== 'on-the-way'),
    },
  },
};
