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

/** The records the rights table draws a row each, in the catalogue's order. */
export const RIGHTS_AREAS = [
  'customers',
  'products',
  'orders',
  'deliveries',
] as const satisfies readonly PermissionArea[];

/** The acts the rights table draws a column each, with the word of each in the dictionaries. */
const RIGHTS_ACTS = [
  { act: 'canView', word: 'permissions.act.view' },
  { act: 'canCreate', word: 'permissions.act.create' },
  { act: 'canEdit', word: 'permissions.act.edit' },
  { act: 'canDelete', word: 'permissions.act.delete' },
] as const;

/** The rights table's rows and columns, read from the catalogue and named in the dictionary: a row a record (the four, or the `areas` given) with its count of rights `holds` says are held, a cell an act, the right or none where the act does not exist for that record. */
export function rightsTable(
  t: TFunction,
  holds: (id: PermissionId) => boolean,
  areas: readonly PermissionArea[] = RIGHTS_AREAS,
) {
  return {
    acts: RIGHTS_ACTS.map(({ word }) => t(word)),
    rows: areas.map((area) => {
      const cells = RIGHTS_ACTS.map(({ act }) => {
        const id = PERMISSIONS.find((one) => one === `${area}.${act}`);
        return id === undefined ? null : { id, name: t(PERMISSION_LABEL[id]) };
      });
      const ids = cells.flatMap((cell) => (cell ? [cell.id] : []));
      return {
        area,
        title: t(`permissions.area.${area}`),
        count: t('person.allowedOf', { allowed: ids.filter(holds).length, total: ids.length }),
        cells,
      };
    }),
  };
}

/** The areas drawn as a framed box each, in order, with the acts of the box's first row: the rest of the area's rights make its second row. Staff's delete is a lock, so it stands in the second row. */
export const BOX_AREAS = [
  { area: 'staff', first: ['canView', 'canCreate', 'canEdit'] },
  { area: 'customers', first: ['canView', 'canCreate', 'canEdit', 'canDelete'] },
] as const satisfies readonly { area: PermissionArea; first: readonly string[] }[];

/** The rights drawn in a box, each with its short word, by its key in the dictionaries. */
const SHORT_WORD = {
  'staff.canView': 'permissions.act.view',
  'staff.canCreate': 'permissions.act.create',
  'staff.canEdit': 'permissions.act.edit',
  'staff.canDelete': 'permissions.short.lock',
  'staff.canSeePersonal': 'permissions.short.seePersonal',
  'customers.canView': 'permissions.act.view',
  'customers.canCreate': 'permissions.act.create',
  'customers.canEdit': 'permissions.act.edit',
  'customers.canDelete': 'permissions.short.delete',
} as const satisfies Partial<Record<PermissionId, string>>;

/** The boxes' rights, read from the catalogue. */
export function rightsBoxes(t: TFunction): BoxRights[] {
  return BOX_AREAS.map(({ area, first }) => {
    const right = (id: PermissionId): BoxRight => ({
      id,
      name: t(PERMISSION_LABEL[id]),
      short: t(SHORT_WORD[id as keyof typeof SHORT_WORD]),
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
