import {
  DAY_CLOSED,
  NO_LINES_REFUSED,
  PHOTOS_UNSENT,
  DELIVER_DATE_REFUSED,
  GONE_CUSTOMER,
  goneProduct,
  unpricedProduct,
  LIST_FULL,
  ORDER_DATE_REFUSED,
  PAGE_BEHIND,
  WRONG_DATE,
} from '@credo/shared';
import type { TFunction } from 'i18next';
import { describe, expect, it } from 'vitest';
import { failedWords } from './failedWords';

/** A translator that says which key it was asked, and the code it was given. */
const t = ((key: string, options?: { code?: string }) =>
  options?.code ? `${key}:${options.code}` : key) as unknown as TFunction;

describe('the words of a failed save', () => {
  it('says the page is an old version for a refusal marked page-behind, in the page’s own words', () => {
    expect(failedWords(t, 'general', PAGE_BEHIND)).toBe('newVersion.failed');
  });

  it('keeps the other marks’ words and the general one for any other', () => {
    expect(failedWords(t, 'general', LIST_FULL)).toBe('lists.full');
    expect(failedWords(t, 'general', GONE_CUSTOMER)).toBe('orders.customerGone');
    expect(failedWords(t, 'general', goneProduct('id-1', 'P-1'))).toBe('orders.productGone:P-1');
    expect(failedWords(t, 'general', goneProduct('id-1'))).toBe('orders.lineGone');
    expect(failedWords(t, 'general', unpricedProduct('id-1', 'P-1'))).toBe(
      'orders.productUnpriced:P-1',
    );
    expect(failedWords(t, 'general', unpricedProduct('id-1'))).toBe('orders.lineUnpriced');
    expect(failedWords(t, 'general', WRONG_DATE)).toBe('orders.wrongDate');
    expect(failedWords(t, 'general', ORDER_DATE_REFUSED)).toBe('orders.orderDateRefused');
    expect(failedWords(t, 'general', DELIVER_DATE_REFUSED)).toBe('orders.deliverDateRefused');
    expect(failedWords(t, 'general', DAY_CLOSED)).toBe('orders.moveClosed');
    expect(failedWords(t, 'general', PHOTOS_UNSENT)).toBe('orders.photosNotArrived');
    expect(failedWords(t, 'general', NO_LINES_REFUSED)).toBe('orders.noLinesRefused');
    expect(failedWords(t, 'general', null)).toBe('general');
    expect(failedWords(t, 'general', undefined)).toBe('general');
  });
});
