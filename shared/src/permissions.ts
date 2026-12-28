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
 * `deliveries.canDeliver` marks a person the office may name as a request's driver;
 * `prices.canView` sees prices, amounts and totals (the sum a delivery collects is drawn to a driver and the office besides);
 * `payments.canEdit` records and cancels the payments taken against an order; the root always may. A new company's
 * layer leaves it and `staff.canSeePersonal` off (`baseSetup`), until the owner gives them. */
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
  'deliveries.canArrange',
  'prices.canView',
  'payments.canEdit',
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

type Unit = { id: string; permissions: PermissionLayer };

/** The company's own layer as every reader reads it: a layer stored before the price right does not name it and gives it,
 * so a company already made keeps its prices until its owner takes the right away; a company with no layer has none. */
export const commonLayer = (base: PermissionLayer | undefined): PermissionLayer | undefined =>
  base === undefined ? undefined : { 'prices.canView': true, ...base };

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
    commonLayer(setup.base) ?? {},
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
 * already give is dropped, so a layer stores only its differences. A key this version does not name
 * (a right of a later release, read from the stored layer) is kept as it is, so a save from an older
 * page does not drop it. */
export function differences(
  own: PermissionLayer,
  below: readonly PermissionLayer[],
): PermissionLayer {
  const inherited = resolvePermissions(below);
  const named: readonly string[] = PERMISSIONS;
  return Object.fromEntries(
    Object.entries(own).filter(([id, value]) =>
      named.includes(id)
        ? value !== undefined && value !== inherited[id as PermissionId]
        : value !== undefined,
    ),
  );
}
