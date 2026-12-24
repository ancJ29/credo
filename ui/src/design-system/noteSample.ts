import type { DeliveryRequest, OrderLine } from '@credo/shared';
import { SAMPLES } from './samples';

/** The day, the delivery note and the photo the phone's and the day's samples hold: no real person's. */
export const DAY = '2026-11-23';
export const NUMBER = 'GH-261216-001';
/** A small picture, drawn inline so the entry fetches nothing. */
export const PHOTO =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160"><rect width="240" height="160" fill="#d0d7de"/><rect x="60" y="50" width="120" height="70" fill="#8c959f"/></svg>',
  );

/** The sample's goods as an order's lines. */
export const linesOf = (language: 'vi' | 'en'): OrderLine[] =>
  SAMPLES[language].lines.map((line, index) => ({
    productId: `product-${index + 1}`,
    code: `VT-000${index + 1}`,
    name: line.name,
    unit: { vi: 'thùng', en: 'box' }[language],
    price: line.amount / line.quantity,
    quantity: line.quantity,
    amount: line.amount,
  }));

/** The money the sample's goods come to. */
export const totalOf = (language: 'vi' | 'en') =>
  SAMPLES[language].lines.reduce((sum, line) => sum + line.amount, 0);

/** The sample's customer as a record holds its copy. */
export const customerOf = (language: 'vi' | 'en') => {
  const words = SAMPLES[language];
  return {
    id: 'sample',
    code: 'KH-0001',
    name: words.people[0].name,
    extra: { phone: words.phone, address: words.shopAddress },
  };
};

/** A driver's delivery note of the sample: the first of the sample's goods for `DAY`, waiting unless `more` says else. */
export const noteOf = (
  language: 'vi' | 'en',
  more: Partial<DeliveryRequest> = {},
): DeliveryRequest => {
  const lines = linesOf(language);
  return {
    id: 'r1',
    number: NUMBER,
    day: DAY,
    state: 'waiting',
    driver: { id: 'd1', code: 'EMP-0006', name: SAMPLES[language].people[1].name },
    order: { id: 'order', day: DAY, number: 'DH-261216-001' },
    customer: customerOf(language),
    lines,
    total: totalOf(language),
    madeAt: 0,
    ...more,
  } as DeliveryRequest;
};
