import { DEFAULT_FLOW } from '@credo/shared';
import { DEMO_WAREHOUSE } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { named, nextPress } from './presses';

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

describe('who a list still names', () => {
  const unit = (id: string, name: string) => ({ id, name });
  const one = (id: string, department: string, archived = false) => ({
    employee: { id, name: id, shortName: id, department: { id: department }, archived },
  });
  const staff = {
    setup: { departments: [unit('kho', 'Kho'), unit('ban', 'Bán hàng')] },
    people: [one('tu', 'kho'), one('lan', 'kho', true), one('an', 'ban')],
  } as unknown as Parameters<typeof named>[1];
  const list = (named: object) => ({ departments: ['kho'], people: [], without: [], ...named });

  it('counts a department only while a working person of it is not left out', () => {
    expect(named(list({}), staff)).toEqual(['Kho']);
    expect(named(list({ without: ['tu'] }), staff)).toEqual([]);
    expect(named(list({ without: ['tu'], people: ['an'] }), staff)).toEqual(['an']);
  });

  it('names nobody left out, their own name stored or not, and no department with no person', () => {
    expect(named(list({ departments: [], people: ['tu'], without: ['tu'] }), staff)).toEqual([]);
    expect(named(list({ departments: ['empty'] }), staff)).toEqual([]);
  });
});
