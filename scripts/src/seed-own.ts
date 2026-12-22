import { normaliseEmployeeCode } from '@credo/shared';

/**
 * Whether a list holds a record the kind's entry does not name: then the list is the company's own, and the
 * areas that add invented records (people, customers, products, stock) add nothing to it. Settings, rights and
 * steps are never held back by it. A list holding only the entry's own records (a demo company refilled), or
 * none, is not the company's own. Records are named by code, read in capitals as the app does; no environment,
 * kind or client is read.
 */
export function holdsOwn(held: Iterable<string>, named: Iterable<string>): boolean {
  const names = new Set([...named].map(normaliseEmployeeCode));
  return [...held].some((code) => !names.has(normaliseEmployeeCode(code)));
}

/** The one line an area says when its list is the company's own and it adds nothing to it. */
export const ownLine = (what: string) =>
  `${what}: the company keeps its own, so none of the kind's are added`;
