import { DEFAULT_FLOW } from '@credo/shared';
import { DEMO_WAREHOUSE } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { nextPress } from './presses';

const order = (state: string, over: object = {}) => ({
  id: 'o',
  state,
  request: null,
  ...over,
});
const carrier = { outside: { how: 'carrier' as const, carrier: 'GHN' } };

describe('the press an order waits on', () => {
  it('is a draft’s confirm, the give as well where the company does not confirm first', () => {
    expect(nextPress(DEFAULT_FLOW, order('draft'))).toEqual({ press: 'confirm', given: false });
    expect(nextPress({ kinds: {}, rules: [] }, order('draft'))).toEqual({
      press: 'confirm',
      given: true,
    });
  });

  it('is a confirmed order’s next step where the company confirms first, else its give', () => {
    expect(nextPress(DEMO_WAREHOUSE, order('confirmed'))).toEqual({
      press: 'move',
      kind: 'order',
      to: 'prepared',
    });
    expect(nextPress(DEMO_WAREHOUSE, order('confirmed', { status: 'on-the-way' }))).toEqual({
      press: 'send',
    });
    expect(nextPress({ kinds: {}, rules: [] }, order('confirmed'))).toEqual({ press: 'send' });
  });

  it('is a carrier’s delivery once no step is left, and none while the delivery is out or the order is finished', () => {
    expect(nextPress({ kinds: {}, rules: [] }, order('confirmed', carrier))).toEqual({
      press: 'outsideDone',
    });
    expect(nextPress(DEMO_WAREHOUSE, order('confirmed', carrier))).toMatchObject({
      press: 'move',
    });
    expect(nextPress(DEFAULT_FLOW, order('confirmed', { request: { id: 'n' } }))).toBeNull();
    expect(nextPress(DEFAULT_FLOW, order('fulfilled'))).toBeNull();
    expect(nextPress(DEFAULT_FLOW, order('cancelled'))).toBeNull();
  });
});
