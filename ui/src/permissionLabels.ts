import type { TFunction } from 'i18next';
import type { BoxRight, BoxRights } from './components/organisms/RightsBox';
import { PERMISSIONS, type PermissionArea, type PermissionId } from '@credo/shared';

/** Each permission's words, by their key in the dictionaries. */
export const PERMISSION_LABEL = {
  'staff.canView': 'permissions.staff_canView',
  'staff.canCreate': 'permissions.staff_canCreate',
  'staff.canEdit': 'permissions.staff_canEdit',
  'staff.canDelete': 'permissions.staff_canDelete',
  'staff.canSeePersonal': 'permissions.staff_canSeePersonal',
  'settings.canEdit': 'permissions.settings_canEdit',
  'customers.canView': 'permissions.customers_canView',
  'customers.canCreate': 'permissions.customers_canCreate',
  'customers.canEdit': 'permissions.customers_canEdit',
  'customers.canDelete': 'permissions.customers_canDelete',
  'products.canView': 'permissions.products_canView',
  'products.canCreate': 'permissions.products_canCreate',
  'products.canEdit': 'permissions.products_canEdit',
  'products.canDelete': 'permissions.products_canDelete',
  'orders.canView': 'permissions.orders_canView',
  'orders.canCreate': 'permissions.orders_canCreate',
  'orders.canEdit': 'permissions.orders_canEdit',
  'orders.canDelete': 'permissions.orders_canDelete',
  'deliveries.canView': 'permissions.deliveries_canView',
  'deliveries.canEdit': 'permissions.deliveries_canEdit',
  'deliveries.canDelete': 'permissions.deliveries_canDelete',
  'deliveries.canDeliver': 'permissions.deliveries_canDeliver',
  'deliveries.canArrange': 'permissions.deliveries_canArrange',
  'prices.canView': 'permissions.prices_canView',
  'payments.canEdit': 'permissions.payments_canEdit',
} as const satisfies Record<PermissionId, string>;

/** Each permission with the one it needs, or none: an act on a page only someone who sees it can open, granted without it, has no page to work on. The compiler holds the table whole, so a new permission without its line is a type error. */
export const NEEDS = {
  'settings.canEdit': null,
  'staff.canView': null,
  'customers.canView': null,
  'products.canView': null,
  'orders.canView': null,
  'deliveries.canView': null,
  'deliveries.canDeliver': null,
  'deliveries.canArrange': 'deliveries.canView',
  'prices.canView': null,
  'payments.canEdit': 'orders.canView',
  'staff.canCreate': 'staff.canView',
  'staff.canEdit': 'staff.canView',
  'staff.canDelete': 'staff.canView',
  'staff.canSeePersonal': 'staff.canView',
  'customers.canCreate': 'customers.canView',
  'customers.canEdit': 'customers.canView',
  'customers.canDelete': 'customers.canView',
  'products.canCreate': 'products.canView',
  'products.canEdit': 'products.canView',
  'products.canDelete': 'products.canView',
  'orders.canCreate': 'orders.canView',
  'orders.canEdit': 'orders.canView',
  'orders.canDelete': 'orders.canView',
  'deliveries.canEdit': 'deliveries.canView',
  'deliveries.canDelete': 'deliveries.canView',
} as const satisfies Record<PermissionId, PermissionId | null>;

/** The areas drawn as a framed box each, in the catalogue's order, with the acts of the box's first row: the rest of the area's rights make its second row. Staff's delete is a lock, so it stands in the second row. */
const BOX_AREAS = [
  { area: 'staff', first: ['canView', 'canCreate', 'canEdit'] },
  { area: 'settings', first: ['canEdit'] },
  { area: 'customers', first: ['canView', 'canCreate', 'canEdit', 'canDelete'] },
  { area: 'products', first: ['canView', 'canCreate', 'canEdit', 'canDelete'] },
  { area: 'orders', first: ['canView', 'canCreate', 'canEdit', 'canDelete'] },
  { area: 'deliveries', first: ['canView', 'canDelete'] },
  { area: 'prices', first: ['canView'] },
  { area: 'payments', first: ['canEdit'] },
] as const satisfies readonly { area: PermissionArea; first: readonly string[] }[];

/** Every right's short word, by its key in the dictionaries: typed over the catalogue, so a right added without its word does not compile. */
const SHORT_WORD = {
  'staff.canView': 'permissions.act.view',
  'staff.canCreate': 'permissions.act.create',
  'staff.canEdit': 'permissions.act.edit',
  'staff.canDelete': 'permissions.short.lock',
  'staff.canSeePersonal': 'permissions.short.seePersonal',
  'settings.canEdit': 'permissions.settings_canEdit',
  'customers.canView': 'permissions.act.view',
  'customers.canCreate': 'permissions.act.create',
  'customers.canEdit': 'permissions.act.edit',
  'customers.canDelete': 'permissions.short.delete',
  'products.canView': 'permissions.act.view',
  'products.canCreate': 'permissions.act.create',
  'products.canEdit': 'permissions.act.edit',
  'products.canDelete': 'permissions.short.delete',
  'orders.canView': 'permissions.act.view',
  'orders.canCreate': 'permissions.act.create',
  'orders.canEdit': 'permissions.short.editConfirm',
  'orders.canDelete': 'permissions.short.cancel',
  'deliveries.canView': 'permissions.act.view',
  'deliveries.canEdit': 'permissions.deliveries_canEdit',
  'deliveries.canDelete': 'permissions.short.cancel',
  'deliveries.canDeliver': 'permissions.deliveries_canDeliver',
  'deliveries.canArrange': 'permissions.deliveries_canArrange',
  'prices.canView': 'permissions.act.view',
  'payments.canEdit': 'permissions.short.record',
} as const satisfies Record<PermissionId, string>;

/** The boxes' rights, read from the catalogue. */
export function rightsBoxes(t: TFunction): BoxRights[] {
  return BOX_AREAS.map(({ area, first }) => {
    const right = (id: PermissionId): BoxRight => ({
      id,
      name: t(PERMISSION_LABEL[id]),
      short: t(SHORT_WORD[id]),
    });
    const ids = PERMISSIONS.filter((id) => id.startsWith(`${area}.`));
    const head = (id: PermissionId) => first.some((act) => id === `${area}.${act}`);
    return {
      area,
      title: t(`permissions.area.${area}`),
      first: ids.filter(head).map(right),
      second: ids.filter((id) => !head(id)).map(right),
    };
  });
}
