import { describe, expect, it } from 'vitest';
import { type Point } from './point';
import { stopsOf } from './round';

const SHOP = { lat: 0, lng: 0 };
const TODAY = '2026-12-27';

type Note = Parameters<typeof stopsOf>[0][number];
const note = (
  id: string,
  point: [number, number] | null,
  more: Partial<Note> & { urgent?: true } = {},
): Note => {
  const { urgent, ...rest } = more;
  return {
    id,
    number: `GH-261227-${id.padStart(3, '0')}`,
    day: TODAY,
    state: 'waiting',
    driver: { id: 'tai' },
    order: urgent ? { urgent } : {},
    customer: { extra: point ? { lat: point[0], lng: point[1] } : {} },
    ...rest,
  };
};

/** The ids of one driver's day in the order driven. */
const orderOf = (notes: Note[], shop: Point = SHOP) =>
  [...stopsOf(notes, shop, TODAY)].sort((a, b) => a[1].at - b[1].at).map(([id]) => id);

/** A street running east from the shop: each note's longitude says how far. */
const street = (id: string, far: number, more?: Parameters<typeof note>[2]) =>
  note(id, [0, far / 1000], more);

describe('a driver’s round', () => {
  const five = [street('1', 5), street('2', 1), street('3', 4), street('4', 2), street('5', 3)];

  it('takes five on a street from the shop outwards, numbered from one', () => {
    expect(orderOf(five)).toEqual(['2', '4', '5', '3', '1']);
    expect(stopsOf(five, SHOP, TODAY).get('2')).toEqual({ at: 1, stop: 1 });
    expect(stopsOf(five, SHOP, TODAY).get('1')).toEqual({ at: 5, stop: 5 });
  });

  it('answers the same whatever order the notes come in', () => {
    const shuffled = [five[3], five[0], five[4], five[2], five[1]];
    expect(stopsOf(shuffled, SHOP, TODAY)).toEqual(stopsOf(five, SHOP, TODAY));
  });

  it('puts two notes of one number in the order of their ids', () => {
    const same = [note('b', [0, 0.001]), note('a', [0, -0.001])].map((one) => ({
      ...one,
      number: 'GH-261227-001',
    }));
    expect(orderOf(same)).toEqual(['a', 'b']);
  });

  it('keeps the earlier of two ways as short', () => {
    const either = [note('2', [0, -0.001]), note('1', [0, 0.001])];
    expect(orderOf(either)).toEqual(['1', '2']);
  });

  it('finds the path no order of seven places beats', () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const orders = (rest: number[]): number[][] =>
      rest.length === 0
        ? [[]]
        : rest.flatMap((one) => orders(rest.filter((o) => o !== one)).map((o) => [one, ...o]));
    for (let round = 0; round < 5; round++) {
      const points = Array.from({ length: 7 }, (): [number, number] => [
        random() / 10,
        random() / 10,
      ]);
      const length = (path: number[]) =>
        path.reduce((sum, one, at) => {
          const [lat, lng] = at === 0 ? [0, 0] : points[path[at - 1]];
          const [toLat, toLng] = points[one];
          const narrow = Math.cos((((lat + toLat) / 2) * Math.PI) / 180);
          return sum + Math.hypot(lat - toLat, (lng - toLng) * narrow);
        }, 0);
      const best = Math.min(...orders([0, 1, 2, 3, 4, 5, 6]).map(length));
      const found = orderOf(points.map((point, at) => note(String(at), point))).map(Number);
      expect(length(found)).toBeCloseTo(best, 9);
    }
  });

  it('goes to "Giao trước" first, then the urgent, then the rest, each from where the last ended', () => {
    const notes = [
      street('1', 1),
      street('2', 9),
      street('3', 10, { first: true }),
      street('4', 2, { urgent: true }),
      street('5', 8, { urgent: true }),
      street('6', 11, { urgent: true, first: true }),
    ];
    expect(orderOf(notes)).toEqual(['3', '6', '5', '4', '1', '2']);
  });

  it('starts at the day’s latest delivery that has a point', () => {
    const done = (id: string, far: number, deliveredAt: number) =>
      street(id, far, { state: 'delivered', deliveredAt });
    const notes = [street('1', 1), street('2', 9), done('3', 2, 100), done('4', 10, 200)];
    expect(orderOf(notes)).toEqual(['2', '1']);
    expect(orderOf([...notes, note('5', null, { state: 'delivered', deliveredAt: 300 })])).toEqual([
      '2',
      '1',
    ]);
  });

  it('keeps two notes at one point side by side, each with its own number', () => {
    const notes = [street('1', 3), street('2', 1), street('3', 3)];
    const stops = stopsOf(notes, SHOP, TODAY);
    expect(orderOf(notes)).toEqual(['2', '1', '3']);
    expect([stops.get('1')!.stop, stops.get('3')!.stop]).toEqual([2, 3]);
  });

  it('puts a note with no point last in its group, with no number', () => {
    const notes = [
      note('1', null, { urgent: true }),
      street('2', 2, { urgent: true }),
      note('3', null),
      street('4', 4),
    ];
    const stops = stopsOf(notes, SHOP, TODAY);
    expect(orderOf(notes)).toEqual(['2', '1', '4', '3']);
    expect(stops.get('1')).toEqual({ at: 2 });
    expect(stops.get('4')).toEqual({ at: 3, stop: 2 });
    expect(stops.get('3')).toEqual({ at: 4 });
  });

  it('leaves out the late, the closed, and counts each driver and day alone', () => {
    const notes = [
      street('1', 1, { day: '2026-12-26' }),
      street('2', 2, { state: 'cancelled' }),
      street('3', 3, { state: 'delivered', deliveredAt: 1 }),
      street('4', 4),
      street('5', 5, { driver: { id: 'tu' } }),
      street('6', 6, { day: '2026-12-28' }),
    ];
    const stops = stopsOf(notes, SHOP, TODAY);
    expect([...stops.keys()].sort()).toEqual(['4', '5', '6']);
    expect([...stops.values()]).toEqual([
      { at: 1, stop: 1 },
      { at: 1, stop: 1 },
      { at: 1, stop: 1 },
    ]);
  });

  it('answers many places, each once, and no worse than the order they came in', () => {
    const notes = Array.from({ length: 25 }, (_, at) =>
      note(String(at), [((at * 7) % 25) / 100, ((at * 11) % 25) / 100]),
    );
    const stops = stopsOf(notes, SHOP, TODAY);
    expect([...stops.values()].map((one) => one.stop).sort((a, b) => a! - b!)).toEqual(
      notes.map((_, at) => at + 1),
    );
    expect(stopsOf([...notes].reverse(), SHOP, TODAY)).toEqual(stops);
    // a street of many is driven outwards, the runs that double back turned round
    const far = Array.from({ length: 12 }, (_, at) => street(String(at), ((at * 5) % 12) + 1));
    expect(orderOf(far).map((id) => (Number(id) * 5) % 12)).toEqual(
      Array.from({ length: 12 }, (_, at) => at),
    );
  });
});
