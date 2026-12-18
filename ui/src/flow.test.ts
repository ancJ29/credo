import { DEFAULT_FLOW, type FlowConfig, type FlowRecord } from '@credo/shared';
import { DEMO_OWN_STATUSES, DEMO_PREPARED } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { nextMoveFor } from './flow';

const move = (key: string) => ({ key, word: key });
const at = (state: string, status?: string): FlowRecord =>
  ({ state, ...(status ? { status } : {}) }) as FlowRecord;
const keys = (keysOf: string[]) => keysOf.map(move);

describe('nextMoveFor', () => {
  it('orders-round#next-step: is none for a company that set no move, and for a record at the end of its path or off it', () => {
    expect(nextMoveFor(DEFAULT_FLOW, 'order', at('confirmed'), [])).toBeUndefined();
    expect(nextMoveFor(DEMO_OWN_STATUSES, 'order', at('fulfilled'), keys(['confirmed']))).toBe(
      undefined,
    );
    expect(nextMoveFor(DEMO_OWN_STATUSES, 'order', at('cancelled'), keys(['confirmed']))).toBe(
      undefined,
    );
  });

  it('orders-round#next-step: the second config goes on to the status after, and a way back is never the next', () => {
    const own = (status: string) => at('confirmed', status);
    expect(
      nextMoveFor(DEMO_OWN_STATUSES, 'order', at('confirmed'), keys(['on-the-way']))?.key,
    ).toBe('on-the-way');
    expect(nextMoveFor(DEMO_OWN_STATUSES, 'order', own('on-the-way'), keys(['confirmed']))).toBe(
      undefined,
    );
  });

  it('orders-round#next-step: the third config, from the first of three ways on, takes the nearest one, however the moves are listed', () => {
    const moves = keys(['on-the-way', 'prepared']);
    expect(nextMoveFor(DEMO_PREPARED, 'order', at('confirmed'), moves)?.key).toBe('prepared');
    expect(
      nextMoveFor(
        DEMO_PREPARED,
        'order',
        at('confirmed', 'prepared'),
        keys(['confirmed', 'on-the-way']),
      )?.key,
    ).toBe('on-the-way');
    expect(
      nextMoveFor(
        DEMO_PREPARED,
        'order',
        at('confirmed', 'on-the-way'),
        keys(['prepared', 'confirmed']),
      ),
    ).toBeUndefined();
  });

  it('orders-round#next-step: a move to an exit (a cancel) is never the next, and a delivery reads its own path', () => {
    const cancelling: FlowConfig = {
      kinds: { order: { statuses: [], moves: [['confirmed', 'cancelled']] } },
      rules: [],
    };
    expect(nextMoveFor(cancelling, 'order', at('confirmed'), keys(['cancelled']))).toBeUndefined();
    expect(nextMoveFor(DEMO_OWN_STATUSES, 'request', at('waiting'), keys(['picked-up']))?.key).toBe(
      'picked-up',
    );
  });
});
