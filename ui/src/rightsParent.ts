import type { PermissionId, PermissionLayer } from '@credo/shared';

/** What the level above gives a right: allowed, refused, or `depends` where a position's departments disagree. A department has no level above. */
export type Parent = boolean | 'depends';

/** A position's parent for one right, read from the departments as they stand: the value they all give, `depends` where they differ, refused where there are none. */
export function departmentsGive(layers: readonly PermissionLayer[], id: PermissionId): Parent {
  const gives = layers.map((layer) => layer[id] === true);
  const first = gives[0] ?? false;
  return gives.every((one) => one === first) ? first : 'depends';
}

/** What the company's own layer gives a right: the department's parent where the company holds the layer, allowed or refused as it says. */
export const baseGives = (base: PermissionLayer, id: PermissionId): Parent => base[id] === true;

/** A position's parent for one right where the company holds a layer: the departments' values over it (a department's own value, else the layer's), `depends` where they differ, and the layer's where there is no department. */
export function positionGives(
  departments: readonly PermissionLayer[],
  base: PermissionLayer,
  id: PermissionId,
): Parent {
  return departments.length === 0
    ? baseGives(base, id)
    : departmentsGive(
        departments.map((layer) => ({ ...base, ...layer })),
        id,
      );
}

/** What a right comes to at this level: its own value, else the parent's; `undefined` where it depends on the department. A department (no parent) allows what it ticks. */
export function shownOf(own: boolean | undefined, parent: Parent | undefined): boolean | undefined {
  if (parent === undefined) return own === true;
  return own ?? (parent === 'depends' ? undefined : parent);
}

/** Whether the orange dot stands: this level sets the right and the value differs from the parent's, which `depends` always does. */
export const differs = (own: boolean | undefined, parent: Parent | undefined) =>
  parent !== undefined && own !== undefined && own !== parent;

/** What a press stores. A department ticks or clears. Where the parent is known the tick turns over, and a value equal to the parent's is stored as none. Where it depends: allowed, refused, then none again. */
export function pressed(own: boolean | undefined, parent: Parent | undefined): boolean | undefined {
  if (parent === undefined) return own === true ? undefined : true;
  if (parent === 'depends') return own === undefined ? true : own ? false : undefined;
  const next = !(own ?? parent);
  return next === parent ? undefined : next;
}

/** Whether two values read the same whatever the order of their keys: a layer's rights are the same set pressed in any order. */
export const sameWhateverTheKeyOrder = (a: unknown, b: unknown) => {
  const canonical = (value: unknown) =>
    JSON.stringify(value, (_key, held: unknown) =>
      held !== null && typeof held === 'object' && !Array.isArray(held)
        ? Object.fromEntries(Object.entries(held).sort(([x], [y]) => x.localeCompare(y)))
        : held,
    );
  return canonical(a) === canonical(b);
};
