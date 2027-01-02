import type { DeliveryRequest, RoundDay } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import {
  canStep,
  dayView,
  draftKey,
  movedBefore,
  placedAt,
  placedIds,
  readDrafts,
  sameStops,
  standing,
  stepped,
  toSort,
} from './roundDraft';

const note = (id: string, { point = true, state = 'waiting' } = {}) =>
  ({
    id,
    number: id,
    state,
    customer: { extra: point ? { lat: 10.8, lng: 106.7 } : {} },
  }) as unknown as DeliveryRequest;

const saved = (stops: string[]) => ({ stops }) as unknown as RoundDay;

// three with a point, one without, and one delivered
const NOTES = [note('d1'), note('d2'), note('d3'), note('d4', { point: false })];

describe('the days that have something to sort', () => {
  const TODAY = '2027-01-02';
  const of = (driver: string, day = TODAY, state = 'waiting') =>
    ({ state, day, driver: { id: driver } }) as unknown as DeliveryRequest;

  it('are those of a driver with two notes waiting or more on one day, from today on', () => {
    const sorted = (...notes: DeliveryRequest[]) => [...toSort(notes, TODAY)];
    expect(sorted(of('a'))).toEqual([]);
    expect(sorted(of('a'), of('a'), of('a'))).toEqual([draftKey('a', TODAY)]);
    expect(sorted(of('a'), of('a', '2027-01-03'))).toEqual([]);
    expect(sorted(of('a'), of('b'))).toEqual([]);
    expect(sorted(of('a'), of('a', TODAY, 'delivered'))).toEqual([]);
    expect(sorted(of('a', '2027-01-01'), of('a', '2027-01-01'))).toEqual([]);
  });
});

describe('the sort draft', () => {
  it('draws the numbered first, leaves out what no longer waits and puts those with no point last', () => {
    const view = dayView(
      [note('d0', { state: 'delivered' }), note('d9', { point: false }), ...NOTES],
      saved(['d0', 'd3']),
      ['d0', 'd3', 'gone'],
    );
    expect(view.front).toBe(1);
    expect(placedIds(view)).toEqual(['d3']);
    expect(view.unplaced.map(({ id }) => id)).toEqual(['d1', 'd2', 'd4', 'd9']);
  });

  it('numbers the stops that have a point on the first move of a day with no number', () => {
    const view = dayView(NOTES, undefined, []);
    expect(standing(view)).toEqual(['d1', 'd2', 'd3']);
    expect(stepped(view, 'd2', -1)).toEqual(['d2', 'd1', 'd3']);
    expect(stepped(view, 'd2', 1)).toEqual(['d1', 'd3', 'd2']);
    expect(stepped(view, 'd4', -1)).toEqual(['d1', 'd2', 'd3', 'd4']);
    expect(canStep(view, 'd4', 1)).toBe(false);
  });

  it('numbers every stop where none has a point', () => {
    const view = dayView([note('a', { point: false }), note('b', { point: false })], undefined, []);
    expect(stepped(view, 'b', -1)).toEqual(['b', 'a']);
  });

  it('gives an unnumbered stop pressed up the number after the last', () => {
    const view = dayView(NOTES, undefined, ['d1']);
    expect(stepped(view, 'd3', -1)).toEqual(['d1', 'd3']);
    expect(stepped(view, 'd3', 1)).toBeNull();
  });

  it('does nothing up on the first, down on the last, or for a stop that has gone', () => {
    const view = dayView(NOTES, undefined, ['d1', 'd2']);
    expect(stepped(view, 'd1', -1)).toBeNull();
    expect(stepped(view, 'd2', 1)).toBeNull();
    expect(stepped(view, 'gone', -1)).toBeNull();
    expect(stepped(view, 'gone', 1)).toBeNull();
  });

  it('puts a stop at a chosen place, and says nothing changed where it stands there', () => {
    const view = dayView(NOTES, undefined, ['d1', 'd2', 'd3']);
    expect(placedAt(view, 'd3', 0)).toEqual(['d3', 'd1', 'd2']);
    expect(placedAt(view, 'd3', 2)).toBeNull();
    expect(placedAt(view, 'gone', 0)).toBeNull();
  });

  it('drops a stop before another, or after the last number', () => {
    const view = dayView(NOTES, undefined, ['d1', 'd2', 'd3']);
    expect(movedBefore(view, 'd3', ['d1', 'd2'])).toEqual(['d3', 'd1', 'd2']);
    expect(movedBefore(view, 'd1', ['d4'])).toEqual(['d2', 'd3', 'd1']);
    expect(movedBefore(view, 'd1', [])).toEqual(['d2', 'd3', 'd1']);
  });

  it('takes the next stop still there where the one dropped before has gone', () => {
    const view = dayView(NOTES, undefined, ['d1', 'd2', 'd3']);
    expect(movedBefore(view, 'd3', ['gone', 'd2'])).toEqual(['d1', 'd3', 'd2']);
    expect(movedBefore(view, 'gone', ['d1'])).toBeNull();
  });

  it('keeps a driver and a day as one key, and reads back only drafts', () => {
    expect(draftKey('s1', '2026-12-27')).toBe('s1/2026-12-27');
    const good = { stops: ['d1'], seen: null };
    expect(
      readDrafts({
        a: good,
        b: { stops: ['d1'], seen: 5 },
        c: { stops: [1], seen: null },
        d: { stops: 'd1', seen: null },
        e: { stops: [], seen: 'x' },
        f: null,
      }),
    ).toEqual({ a: good, b: { stops: ['d1'], seen: 5 } });
    expect(readDrafts(null)).toEqual({});
  });

  it('tells one order from another', () => {
    expect(sameStops(['a', 'b'], ['a', 'b'])).toBe(true);
    expect(sameStops(['a', 'b'], ['b', 'a'])).toBe(false);
    expect(sameStops(['a'], ['a', 'b'])).toBe(false);
  });
});
