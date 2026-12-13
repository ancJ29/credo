import { z } from 'zod';

/** The catalogue: what a person may do on each page built, in the order the editors list it.
 * Setting a password, issuing a QR code and keeping the staff setup are the root's alone and in no
 * catalogue. `settings.canEdit` lets someone who is not the root keep the company's settings.
 * `staff.canSeePersonal` sees a person's ID card, licence, dates and address, where the company keeps them;
 * each of the four records (customers, products, orders, delivery requests) has its own `canView` (the
 * menu item, the list, a page), and `customers` and `products` their own `canCreate`, `canEdit` and `canDelete` (a delete for good, held by no
 * upgrade: only the root until it is ticked);
 * `orders.canCreate` makes a draft, `orders.canEdit` saves, confirms and sends an order again,
 * `orders.canDelete` cancels it; `deliveries.canEdit` closes a driver's day and `deliveries.canDelete`
 * cancels a request;
 * `deliveries.canDeliver` marks a person the office may name as a request's driver. */
export const PERMISSIONS = [
  'staff.canView',
  'staff.canCreate',
  'staff.canEdit',
  'staff.canDelete',
  'staff.canSeePersonal',
  'settings.canEdit',
  'customers.canView',
  'customers.canCreate',
  'customers.canEdit',
  'customers.canDelete',
  'products.canView',
  'products.canCreate',
  'products.canEdit',
  'products.canDelete',
  'orders.canView',
  'orders.canCreate',
  'orders.canEdit',
  'orders.canDelete',
  'deliveries.canView',
  'deliveries.canEdit',
  'deliveries.canDelete',
  'deliveries.canDeliver',
] as const;
export type PermissionId = (typeof PERMISSIONS)[number];

type AreaOf<Id extends string> = Id extends `${infer Area}.${string}` ? Area : never;
/** An area of the catalogue: the id's prefix (`staff`, `orders`). */
export type PermissionArea = AreaOf<PermissionId>;
/** The areas of the catalogue, in its order, the one place they are spelled. */
export const PERMISSION_AREAS = [
  ...new Set(PERMISSIONS.map((id) => id.split('.')[0] as PermissionArea)),
];
/** The permissions of one area, in the catalogue's order. */
export const permissionsOf = (area: PermissionArea): PermissionId[] =>
  PERMISSIONS.filter((id) => id.startsWith(`${area}.`));

/** A sparse layer: a permission it does not name takes the layer before's value. */
export const permissionLayerSchema = z.strictObject(
  Object.fromEntries(PERMISSIONS.map((id) => [id, z.boolean().optional()])) as Record<
    PermissionId,
    z.ZodOptional<z.ZodBoolean>
  >,
);
export type PermissionLayer = Partial<Record<PermissionId, boolean>>;

/** The catalogue's number as a setup or a person is stored: a record written with the twenty-two ids carries
 * it, and one without it was written when `orders.canView` and `orders.canEdit` stood for the four records. */
export const CATALOGUE = 2;

const FROM_VIEW: readonly PermissionId[] = [
  'customers.canView',
  'products.canView',
  'deliveries.canView',
];
const FROM_EDIT: readonly PermissionId[] = [
  'customers.canCreate',
  'customers.canEdit',
  'products.canCreate',
  'products.canEdit',
  'orders.canCreate',
  'orders.canDelete',
  'deliveries.canEdit',
  'deliveries.canDelete',
];

/** A layer written before the split, read as the twenty-two: the old "see" is given to each record's "see",
 * the old "edit" to every add, change and cancel, a refusal stays a refusal, and a right the layer
 * already names is kept. Nobody loses a right and nobody gains one. */
export function upgradedLayer(old: PermissionLayer): PermissionLayer {
  const out: PermissionLayer = { ...old };
  const give = (from: PermissionId, to: readonly PermissionId[]) => {
    const value = old[from];
    if (value === undefined) return;
    for (const id of to) out[id] ??= value;
  };
  give('orders.canView', FROM_VIEW);
  give('orders.canEdit', FROM_EDIT);
  return out;
}

type Unit = { id: string; permissions: PermissionLayer };

/** A person's layers in the order they apply, the one place that order is written: the company's own
 * (`base`, which everybody has; a company without it gives nothing), the department's, the position's, then the person's own. A unit that is not in the setup (none, or
 * since removed) adds nothing. The BFF resolves with it, the fake as the BFF does, and the person's
 * page to show what a permission left alone would give. */
export function layersOf(
  setup: {
    departments: readonly Unit[];
    positions: readonly Unit[];
    base?: PermissionLayer | undefined;
  },
  held: { departmentId?: string | null; positionId?: string | null; own: PermissionLayer },
): PermissionLayer[] {
  const of = (units: readonly Unit[], id: string | null | undefined) =>
    units.find((unit) => unit.id === id)?.permissions ?? {};
  return [
    setup.base ?? {},
    of(setup.departments, held.departmentId),
    of(setup.positions, held.positionId),
    held.own,
  ];
}

/** What a person may do, whole: the base allows nothing, then each layer in turn (department,
 * position, person), the later one winning where it names a permission. The root may do everything
 * and holds no layer. */
export function resolvePermissions(
  layers: readonly PermissionLayer[],
  root = false,
): Record<PermissionId, boolean> {
  return Object.fromEntries(
    PERMISSIONS.map((id) => [
      id,
      root || layers.reduce<boolean>((allowed, layer) => layer[id] ?? allowed, false),
    ]),
  ) as Record<PermissionId, boolean>;
}

/** The one question the menu, a page and a button ask. The root may do everything whatever it
 * holds; anything the permissions do not name is a refusal. */
export const can = (
  user: { root: boolean; permissions: PermissionLayer },
  id: PermissionId,
): boolean => user.root || user.permissions[id] === true;

/** What `own` changes over `below`, the layers beneath it: a permission that matches what they
 * already give is dropped, so a layer stores only its differences. */
export function differences(
  own: PermissionLayer,
  below: readonly PermissionLayer[],
): PermissionLayer {
  const inherited = resolvePermissions(below);
  return Object.fromEntries(
    PERMISSIONS.flatMap((id) =>
      own[id] === undefined || own[id] === inherited[id] ? [] : [[id, own[id]]],
    ),
  );
}
