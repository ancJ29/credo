import { describe, expect, it } from 'vitest';
import { type Point } from './point';
import { arranged, stopsOf } from './round';
import type { Round } from './rounds';

const SHOP = { lat: 0, lng: 0 };
const TODAY = '2026-12-27';

type Note = Parameters<typeof arranged>[0][number];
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

/** The ids of one driver's day in the order it is arranged in. */
const orderOf = (notes: Note[], shop: Point = SHOP, held?: string[]) => arranged(notes, shop, held);

/** A street running east from the shop: each note's longitude says how far. */
const street = (id: string, far: number, more?: Parameters<typeof note>[2]) =>
  note(id, [0, far / 1000], more);

describe('a driver’s day arranged', () => {
  const five = [street('1', 5), street('2', 1), street('3', 4), street('4', 2), street('5', 3)];

  it('takes five on a street from the shop outwards', () => {
    expect(orderOf(five)).toEqual(['2', '4', '5', '3', '1']);
  });

  it('answers the same whatever order the notes come in', () => {
    const shuffled = [five[3], five[0], five[4], five[2], five[1]];
    expect(orderOf(shuffled)).toEqual(orderOf(five));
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

  it('goes to the urgent first, then the rest, each from where the last ended', () => {
    const notes = [
      street('1', 1),
      street('2', 9),
      street('4', 2, { urgent: true }),
      street('5', 8, { urgent: true }),
    ];
    expect(orderOf(notes)).toEqual(['4', '5', '2', '1']);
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

  it('keeps two notes at one point side by side', () => {
    expect(orderOf([street('1', 3), street('2', 1), street('3', 3)])).toEqual(['2', '1', '3']);
  });

  it('leaves out a note with no point and the cancelled, and keeps the held order’s delivered in front', () => {
    const notes = [
      street('1', 1),
      street('2', 2, { state: 'delivered', deliveredAt: 2 }),
      street('3', 3, { state: 'delivered', deliveredAt: 1 }),
      street('4', 4, { state: 'cancelled' }),
      note('5', null),
      note('6', null, { state: 'delivered', deliveredAt: 3 }),
      street('7', 7, { state: 'delivered', deliveredAt: 0 }),
    ];
    // held: three before two, one that waits still, and ids that name nothing now
    expect(orderOf(notes, SHOP, ['6', '3', '1', '4', 'gone', '2'])).toEqual(['6', '3', '2', '1']);
  });

  it('answers many places, each once', () => {
    const notes = Array.from({ length: 25 }, (_, at) =>
      note(String(at), [((at * 7) % 25) / 100, ((at * 11) % 25) / 100]),
    );
    const order = orderOf(notes);
    expect([...order].sort()).toEqual(notes.map((one) => one.id).sort());
    expect(orderOf([...notes].reverse())).toEqual(order);
    // a street of many is driven outwards, the runs that double back turned round
    const far = Array.from({ length: 12 }, (_, at) => street(String(at), ((at * 5) % 12) + 1));
    expect(orderOf(far).map((id) => (Number(id) * 5) % 12)).toEqual(
      Array.from({ length: 12 }, (_, at) => at),
    );
  });
});

describe('the stops read from the stored orders', () => {
  const stored = (stops: string[], day = TODAY): Round[] => [
    { id: 'tai', days: [{ day, stops, by: { id: null, name: 'An' }, at: 1 }] },
  ];
  const read = (notes: Note[], rounds: Round[]) =>
    Object.fromEntries(stopsOf(notes, rounds, TODAY));

  it('gives a note the number of its place, which stays when another is delivered or cancelled', () => {
    const notes = [
      street('1', 1, { state: 'delivered', deliveredAt: 1 }),
      street('2', 2),
      street('3', 3, { state: 'cancelled' }),
      street('4', 4),
    ];
    expect(read(notes, stored(['1', '2', '3', '4']))).toEqual({
      '2': { at: 2, stop: 2 },
      '4': { at: 4, stop: 4 },
    });
  });

  it('stands a note given since after the numbered, one with no point last, and numbers one placed by hand', () => {
    const notes = [
      note('1', null),
      street('3', 3),
      street('2', 2),
      note('4', null),
      street('5', 5),
    ];
    expect(read(notes, stored(['4', '5']))).toEqual({
      '4': { at: 1, stop: 1 },
      '5': { at: 2, stop: 2 },
      '2': { at: 3 },
      '3': { at: 4 },
      '1': { at: 5 },
    });
  });

  it('holds nothing of a day nobody arranged, of a late day or of another driver', () => {
    const notes = [
      street('1', 1, { day: '2026-12-26' }),
      street('2', 2, { day: '2026-12-28' }),
      street('3', 3, { driver: { id: 'tu' } }),
    ];
    expect(read(notes, stored(['1'], '2026-12-26'))).toEqual({});
    expect(read(notes, stored(['2', '3']))).toEqual({});
    expect(read(notes, [])).toEqual({});
  });
});
