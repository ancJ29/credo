import { numberOrder, type DeliveryRequest } from './orders';
import { type Point, pointOf } from './point';

/** A waiting note's place in its driver's day: `at` counts every note of the day from 1, `stop` is its number on the
 * road, none where its address has no point. */
export type Stop = { at: number; stop?: number };

/** What the round reads of a note. */
type Noted = Pick<DeliveryRequest, 'id' | 'number' | 'day' | 'state' | 'first' | 'deliveredAt'> & {
  driver: { id: string };
  order: { urgent?: true | undefined };
  customer: { extra: Record<string, unknown> };
};

/** The most places of one group whose shortest path is exact; above it the path is near enough. */
const EXACT_PLACES = 10;
/** What two lengths must differ by to differ, so that rounding decides no tie. */
const SHORTER = 1e-9;

/** The straight distance between two points, a degree of longitude narrowed by the latitude. Only compared, so no unit. */
const distance = (a: Point, b: Point) =>
  Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180)));

/** The shortest open path from `start` through every place, tried in full; of paths as short, the one that takes the
 * earlier place first. */
function exactPath(start: Point, places: readonly Point[]): number[] {
  const all = (1 << places.length) - 1;
  const known = new Map<number, number>();
  /** The least way still to go from `last` with the places of `done` behind. */
  const rest = (done: number, last: number): number => {
    if (done === all) return 0;
    const key = done * places.length + last;
    let least = known.get(key);
    if (least === undefined) {
      least = Math.min(
        ...places.flatMap((place, next) =>
          done & (1 << next)
            ? []
            : [distance(places[last], place) + rest(done | (1 << next), next)],
        ),
      );
      known.set(key, least);
    }
    return least;
  };
  const path: number[] = [];
  let done = 0;
  let from = start;
  while (done !== all) {
    let best = -1;
    let least = Infinity;
    for (let next = 0; next < places.length; next++) {
      if (done & (1 << next)) continue;
      const length = distance(from, places[next]) + rest(done | (1 << next), next);
      if (length < least - SHORTER) {
        best = next;
        least = length;
      }
    }
    path.push(best);
    done |= 1 << best;
    from = places[best];
  }
  return path;
}

/** A short open path from `start` for many places: always the nearest next, then runs of it turned round until nothing
 * gets shorter. */
function nearPath(start: Point, places: readonly Point[]): number[] {
  const left = places.map((_, index) => index);
  const path: number[] = [];
  let from = start;
  while (left.length > 0) {
    let best = 0;
    for (let other = 1; other < left.length; other++) {
      if (distance(from, places[left[other]]) < distance(from, places[left[best]]) - SHORTER) {
        best = other;
      }
    }
    const [next] = left.splice(best, 1);
    path.push(next);
    from = places[next];
  }
  const at = (index: number) => (index < 0 ? start : places[path[index]]);
  let shortened = true;
  while (shortened) {
    shortened = false;
    for (let a = 0; a < path.length - 1; a++) {
      for (let b = a + 1; b < path.length; b++) {
        // the run from `a` to `b` turned round changes the two legs at its ends alone, one at the path's end
        const after = b + 1 < path.length ? at(b + 1) : null;
        const was = distance(at(a - 1), at(a)) + (after ? distance(at(b), after) : 0);
        const turned = distance(at(a - 1), at(b)) + (after ? distance(at(a), after) : 0);
        if (turned < was - SHORTER) {
          path.splice(a, b - a + 1, ...path.slice(a, b + 1).reverse());
          shortened = true;
        }
      }
    }
  }
  return path;
}

/** The notes of one group in the order driven from `start`, those at one point side by side, and where it ends. */
function driven(start: Point, notes: readonly Noted[]) {
  const places: (Point & { notes: Noted[] })[] = [];
  const lost: Noted[] = [];
  for (const note of notes) {
    const point = pointOf(note.customer.extra);
    if (!point) {
      lost.push(note);
      continue;
    }
    const held = places.find((one) => one.lat === point.lat && one.lng === point.lng);
    if (held) held.notes.push(note);
    else places.push({ ...point, notes: [note] });
  }
  const path = (places.length > EXACT_PLACES ? nearPath : exactPath)(start, places);
  return {
    pointed: path.flatMap((index) => places[index].notes),
    lost,
    end: places[path.at(-1) ?? -1] ?? start,
  };
}

/** Each waiting note's place in its driver's day, for the days from `today` on: a late or closed note is not in the map.
 * A day's notes go in three groups, those marked "Giao trước", then the urgent, then the rest; inside each the shortest
 * straight path, each group starting where the last one ended, the first where the day's latest delivery was made, else
 * at the shop. A note with no point is last in its group and has no number. The same notes in any order give the same
 * answer. */
export function stopsOf(notes: readonly Noted[], shop: Point, today: string): Map<string, Stop> {
  const days = new Map<string, Noted[]>();
  const sorted = [...notes].sort(
    (a, b) => numberOrder(a.number, b.number) || a.id.localeCompare(b.id),
  );
  for (const note of sorted) {
    if (note.day < today) continue;
    const key = `${note.driver.id} ${note.day}`;
    const day = days.get(key);
    if (day) day.push(note);
    else days.set(key, [note]);
  }
  const stops = new Map<string, Stop>();
  for (const day of days.values()) {
    let from = shop;
    let latest = -Infinity;
    for (const note of day) {
      const point = pointOf(note.customer.extra);
      if (note.state === 'delivered' && point && note.deliveredAt! > latest) {
        from = point;
        latest = note.deliveredAt!;
      }
    }
    const waiting = day.filter((note) => note.state === 'waiting');
    const groups = [
      waiting.filter((note) => note.first),
      waiting.filter((note) => !note.first && note.order.urgent),
      waiting.filter((note) => !note.first && !note.order.urgent),
    ];
    let at = 0;
    let stop = 0;
    for (const group of groups) {
      const { pointed, lost, end } = driven(from, group);
      for (const note of pointed) stops.set(note.id, { at: ++at, stop: ++stop });
      for (const note of lost) stops.set(note.id, { at: ++at });
      from = end;
    }
  }
  return stops;
}
