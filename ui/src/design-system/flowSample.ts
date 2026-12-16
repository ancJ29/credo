import type { FlowConfig } from '@credo/shared';

/** A company's own statuses for the gallery's states: the same keys, words, rules and goods as the demo's second config, written here because the gallery is a page of the app and may not carry the demo's data. */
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
