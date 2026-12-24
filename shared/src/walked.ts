/** The walk over an answer that takes from each record in it what a person is not sent (`prices.ts`,
 * `personal.ts`): a record is a plain object, however deep, known by what it holds. */
export type Plain = Record<string, unknown>;
const isPlain = (value: unknown): value is Plain =>
  typeof value === 'object' &&
  value !== null &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);

/** A copy of `value` without the keys named. */
export function without<T extends Plain>(value: T, keys: readonly string[]): T {
  const left = { ...value };
  for (const key of keys) delete left[key];
  return left;
}

/** A copy of `value` with every record in it replaced by what `bare` gives of it, its own parts walked
 * after. `value` is never changed. */
export function walked(value: unknown, bare: (record: Plain) => Plain): unknown {
  if (Array.isArray(value)) return value.map((one) => walked(one, bare));
  if (!isPlain(value)) return value;
  return Object.fromEntries(
    Object.entries(bare(value)).map(([key, one]) => [key, walked(one, bare)]),
  );
}
