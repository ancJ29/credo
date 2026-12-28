import { type DeliveryPlace, samePlace } from '@credo/shared';
import { isDeepStrictEqual } from 'node:util';
import type { SeedCtx } from './seed-prompt';

/** A record of a list as `pnpm seed --refresh` reads it, and as the kind's entry holds it. */
type Held = {
  id: string;
  code: string;
  name: string;
  unit?: string;
  price?: number;
  stocked?: boolean;
  extra: Record<string, unknown>;
};
type Entry = Pick<Held, 'code' | 'name' | 'unit' | 'extra'>;

/** The address book with the entry's places brought to the entry, a held one found by its id or its address; a place the
 * entry does not name stays where it is. */
function bookOf(held: unknown, wanted: readonly DeliveryPlace[]): DeliveryPlace[] {
  const kept = Array.isArray(held) ? (held as DeliveryPlace[]) : [];
  const is = (one: DeliveryPlace, other: DeliveryPlace) =>
    one.id === other.id || samePlace(one, other);
  return [
    ...kept.map((one) => {
      const entry = wanted.find((place) => is(place, one));
      return entry ? { ...entry, id: one.id } : one;
    }),
    ...wanted.filter((place) => !kept.some((one) => is(place, one))),
  ];
}

/** The id the company's book holds, once brought to the entry, for the place the entry names as the usual one. */
function usualOf(held: unknown, wanted: readonly DeliveryPlace[], id: unknown): unknown {
  const named = wanted.find((place) => place.id === id)!;
  return bookOf(held, wanted).find((one) => samePlace(one, named))!.id;
}

/**
 * Brings the records the company holds under the kind's own codes to the entry: the name, the unit where the entry holds
 * one, and the entry's own values of `extra` (those the company has a place for, `keys`); every other value, the price and
 * whether stock is kept stay. One line a record changed, naming what; a record that is already so is not written and not
 * said; a record the entry does not name is never touched. With `check` it says what it would change and writes nothing.
 */
export async function refreshRecords<R extends Held>(
  { call, auth, out, check }: Pick<SeedCtx, 'call' | 'auth' | 'out' | 'check'>,
  list: {
    held: readonly { v: string; record: R }[];
    wanted: readonly Entry[];
    keys: ReadonlySet<string>;
    route: (id: string) => string;
    /** What the save takes beside the name and the values. */
    rest: (record: R) => Record<string, unknown>;
  },
  codeOf: (code: string) => string,
): Promise<void> {
  for (const entry of list.wanted) {
    const found = list.held.find(({ record }) => codeOf(record.code) === codeOf(entry.code));
    if (!found) continue;
    const { record, v } = found;
    const values = Object.fromEntries(
      Object.entries(entry.extra)
        .filter(([key]) => list.keys.has(key))
        .map(([key, value]) => [
          key,
          key === 'addresses'
            ? bookOf(record.extra[key], value as DeliveryPlace[])
            : key === 'usualPlace'
              ? usualOf(
                  record.extra['addresses'],
                  entry.extra['addresses'] as DeliveryPlace[],
                  value,
                )
              : value,
        ]),
    );
    const unit = entry.unit ?? record.unit;
    const changed = [
      ...(record.name === entry.name ? [] : ['name']),
      ...(record.unit === unit ? [] : ['unit']),
      ...Object.keys(values).filter((key) => !isDeepStrictEqual(record.extra[key], values[key])),
    ];
    if (changed.length === 0) continue;
    if (!check) {
      await call('PUT', list.route(record.id), auth, {
        ...list.rest(record),
        version: v,
        name: entry.name,
        ...(unit === undefined ? {} : { unit }),
        extra: { ...record.extra, ...values },
      });
    }
    out(
      `${check ? 'would change' : 'changed'} ${record.code} ${record.name}: ${changed.join(', ')}`,
    );
  }
}
