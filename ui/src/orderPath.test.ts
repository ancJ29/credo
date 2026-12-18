import { DEFAULT_FLOW, type FlowRecord } from '@credo/shared';
import { DEMO_OWN_STATUSES } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { orderPath } from './orderPath';

const own = (state: string) => `own:${state}`;
const at = (state: string, status?: string) =>
  ({ state, ...(status ? { status } : {}) }) as FlowRecord;
const shape = (steps: ReturnType<typeof orderPath>) =>
  steps.map(({ key, word, at: where, note }) => [key, word, where, note]);

describe('orderPath', () => {
  it('orders-round#next-step: a company that set nothing has the three stages in their own words, those before the order’s passed and no note', () => {
    expect(shape(orderPath(DEFAULT_FLOW, at('draft'), 'vi', own))).toEqual([
      ['draft', 'own:draft', 'here', undefined],
      ['confirmed', 'own:confirmed', 'ahead', undefined],
      ['fulfilled', 'own:fulfilled', 'ahead', undefined],
    ]);
    expect(
      shape(orderPath(DEFAULT_FLOW, at('fulfilled'), 'vi', own)).map(([, , where]) => where),
    ).toEqual(['passed', 'passed', 'here']);
  });

  it('orders-round#next-step: the company’s word replaces a stage’s own, and its own status under the stage is the note', () => {
    expect(shape(orderPath(DEMO_OWN_STATUSES, at('confirmed', 'on-the-way'), 'vi', own))).toEqual([
      ['draft', 'own:draft', 'passed', undefined],
      ['confirmed', 'Chờ giao', 'here', 'Đang giao'],
      ['fulfilled', 'Hoàn tất', 'ahead', undefined],
    ]);
    expect(orderPath(DEMO_OWN_STATUSES, at('confirmed'), 'en', own)[1]).toMatchObject({
      word: 'To deliver',
    });
    expect(orderPath(DEMO_OWN_STATUSES, at('confirmed'), 'en', own)[1]).not.toHaveProperty('note');
  });

  it('orders-round#next-step: a cancelled order has no steps', () => {
    expect(orderPath(DEFAULT_FLOW, at('cancelled'), 'vi', own)).toEqual([]);
  });
});
