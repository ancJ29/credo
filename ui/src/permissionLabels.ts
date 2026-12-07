import type { PermissionId } from '@credo/shared';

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
  'products.canView': 'permissions.products_canView',
  'products.canCreate': 'permissions.products_canCreate',
  'products.canEdit': 'permissions.products_canEdit',
  'orders.canView': 'permissions.orders_canView',
  'orders.canCreate': 'permissions.orders_canCreate',
  'orders.canEdit': 'permissions.orders_canEdit',
  'orders.canDelete': 'permissions.orders_canDelete',
  'deliveries.canView': 'permissions.deliveries_canView',
  'deliveries.canEdit': 'permissions.deliveries_canEdit',
  'deliveries.canDelete': 'permissions.deliveries_canDelete',
  'deliveries.canDeliver': 'permissions.deliveries_canDeliver',
} as const satisfies Record<PermissionId, string>;

/** The permissions that act on a page only someone who sees it can open, each with the one it
 * needs: granted without it, they have no page to work on. */
export const NEEDS: Partial<Record<PermissionId, PermissionId>> = {
  'staff.canCreate': 'staff.canView',
  'staff.canEdit': 'staff.canView',
  'staff.canDelete': 'staff.canView',
  'staff.canSeePersonal': 'staff.canView',
  'customers.canCreate': 'customers.canView',
  'customers.canEdit': 'customers.canView',
  'products.canCreate': 'products.canView',
  'products.canEdit': 'products.canView',
  'orders.canCreate': 'orders.canView',
  'orders.canEdit': 'orders.canView',
  'orders.canDelete': 'orders.canView',
  'deliveries.canEdit': 'deliveries.canView',
  'deliveries.canDelete': 'deliveries.canView',
};
