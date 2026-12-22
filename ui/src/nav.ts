import { can, FLOW_KINDS, type PermissionId, type PermissionLayer } from '@credo/shared';
import {
  IconAddressBook,
  IconHome,
  IconClipboardList,
  IconPackage,
  IconSettings,
  IconTruck,
  IconTruckDelivery,
  IconUsers,
} from '@tabler/icons-react';
import type { ParseKeys } from 'i18next';
import { createElement, type ReactNode } from 'react';
import { LISTS, type ListKind } from './listSheet';

/** Where the home page is: the dock's home button leads there. */
export const HOME_PATH = '/home';

/** What the shell's menu draws of a page: where it is, its words and its icon. */
export type MenuPage = {
  id: string;
  path: string;
  label: ParseKeys;
  icon: typeof IconUsers;
};

/** Who a guard asks about: `person` is their id in the staff's list, which a root who is no person lacks. */
type Person = { root: boolean; permissions: PermissionLayer; person?: string };

/** Whether a person may be named a driver and open "My deliveries": allowed to deliver, and holding a person's record. A root with no person holds none, so no request names it; the owner is a root with one. */
export const mayDrive = (user: Person) =>
  (!user.root || user.person !== undefined) && can(user, 'deliveries.canDeliver');

/** Who may open a route, each kind answered once by `answers`. `own` is every signed-in person; `area` is the menu entry
 * the route belongs to (its `allowed`); `permission` is one permission alone; `areaAndPermission` is both; `root` is the
 * root alone, whom no permission stands for. The BFF checks the same on every call: this is a view, never the guard. */
export type Guard =
  | { kind: 'own' }
  | { kind: 'area'; area: string }
  | { kind: 'permission'; permission: PermissionId }
  | { kind: 'areaAndPermission'; area: string; permission: PermissionId }
  | { kind: 'root' };

const own: Guard = { kind: 'own' };
const root: Guard = { kind: 'root' };
const area = (id: string): Guard => ({ kind: 'area', area: id });

/** Every list kind there is: a kind added to `LISTS` gets its record, add and import routes below (and must be a menu entry). */
export const KINDS = Object.keys(LISTS) as ListKind[];

/** The client app's routes: each page's address and who may open it, and for the seven in the menu their words and icon.
 * The menu's rows come first, in the order the menu lists them, Settings last: it is opened rarely. A route holds no page:
 * `ClientApp` binds each id to its page, and `Shell` imports this file, so a page cannot be imported here. `pcOnly`
 * draws a route inside the PC-only layout; `record` marks a record's page, which a phone draws without its bars. */
const TABLE = [
  // The home page: where a person lands after signing in, the menu's first row for everyone (a driver's own home, the owner's for anyone else).
  {
    id: 'home',
    path: HOME_PATH,
    label: 'nav.home',
    icon: IconHome,
    guard: own,
    allowed: () => true,
  },
  {
    id: 'my-deliveries',
    path: '/my-deliveries',
    label: 'nav.myDeliveries',
    icon: IconTruck,
    guard: area('my-deliveries'),
    // A root with no person holds no employee, and no request names it: it is never a driver.
    allowed: mayDrive,
  },
  {
    id: 'orders',
    path: '/orders',
    label: 'nav.orders',
    icon: IconClipboardList,
    guard: area('orders'),
    allowed: (user: Person) => can(user, 'orders.canView'),
  },
  {
    id: 'deliveries',
    path: '/deliveries',
    label: 'nav.deliveries',
    icon: IconTruckDelivery,
    guard: area('deliveries'),
    allowed: (user: Person) => can(user, 'deliveries.canView'),
  },
  {
    id: 'staff',
    path: '/staff',
    label: 'nav.staff',
    icon: IconUsers,
    guard: area('staff'),
    allowed: (user: Person) => can(user, 'staff.canView'),
  },
  {
    id: 'customers',
    path: '/customers',
    label: 'nav.customers',
    icon: IconAddressBook,
    guard: area('customers'),
    allowed: (user: Person) => can(user, 'customers.canView'),
  },
  {
    id: 'products',
    path: '/products',
    label: 'nav.products',
    icon: IconPackage,
    guard: area('products'),
    allowed: (user: Person) => can(user, 'products.canView'),
  },
  {
    id: 'settings',
    path: '/settings',
    // The menu links to `path`; the route also takes a group after it.
    pattern: '/settings/:group?',
    label: 'nav.settings',
    icon: IconSettings,
    guard: area('settings'),
    allowed: (user: Person) => can(user, 'settings.canEdit'),
  },
  // A signed-in person's own page: who they are in the company and the ways to their own acts.
  { id: 'profile', path: '/me', guard: own },
  { id: 'password', path: '/password', guard: own },
  { id: 'passkey', path: '/passkey', guard: own },
  { id: 'passkeys', path: '/passkeys', guard: own },
  { id: 'more', path: '/more', guard: own },
  { id: 'my-delivery', path: '/my-deliveries/:id', guard: area('my-deliveries'), record: true },
  // The address of before, with the day in it, which a kept link may still hold: its page reads the id, which says no day, as none.
  {
    id: 'my-delivery-before',
    path: '/my-deliveries/:day/:id',
    guard: area('my-deliveries'),
    record: true,
  },
  {
    id: 'order-new',
    path: '/orders/new',
    guard: { kind: 'areaAndPermission', area: 'orders', permission: 'orders.canCreate' },
  },
  { id: 'order', path: '/orders/:id', guard: area('orders'), record: true },
  {
    id: 'driver-day',
    path: '/deliveries/:day/drivers/:driverId',
    guard: area('deliveries'),
    record: true,
  },
  { id: 'delivery', path: '/deliveries/:id', guard: area('deliveries'), record: true },
  { id: 'delivery-before', path: '/deliveries/:day/:id', guard: area('deliveries'), record: true },
  {
    id: 'staff-new',
    path: '/staff/new',
    guard: { kind: 'permission', permission: 'staff.canCreate' },
  },
  // Only the root imports staff (case-table row 4): no permission allows it.
  { id: 'staff-import', path: '/staff/import', guard: root, pcOnly: true },
  // Whoever may edit a person names many at once, as today's save is for one; its page's own foot takes a phone's bar away while it is drawn. Before `person`, which would read "names" as an id.
  {
    id: 'staff-names',
    path: '/staff/names',
    guard: { kind: 'areaAndPermission', area: 'staff', permission: 'staff.canEdit' },
  },
  { id: 'person', path: '/staff/:id', guard: area('staff'), record: true },
  // The owner's first setup: only the root.
  { id: 'first-setup', path: '/first-setup', guard: root },
] as const;

type Kinded<Verb extends string> = {
  id: `${Verb}:${ListKind}`;
  path: string;
  guard: Guard;
  record?: true;
  pcOnly?: true;
};

/** Each kind's add, record and import routes. */
const KIND_ROWS = KINDS.flatMap((kind): Kinded<'new' | 'record' | 'import'>[] => [
  // Whoever may add to the list adds (case-table row 11), and only through a page their
  // menu lists: the list's own question comes first.
  {
    id: `new:${kind}`,
    path: `/${kind}/new`,
    guard: { kind: 'areaAndPermission', area: kind, permission: `${kind}.canCreate` },
  },
  { id: `record:${kind}`, path: `/${kind}/:id`, guard: area(kind), record: true },
  // Only the root imports (case-table row 22): no permission allows it.
  { id: `import:${kind}`, path: `/${kind}/import`, guard: root, pcOnly: true },
]);

type Route = (typeof TABLE)[number] | Kinded<'new' | 'record' | 'import'>;

/** One route of the client app: its address, its guard, and `pcOnly` where the PC-only layout wraps it. */
export type ClientRoute = {
  id: RouteId;
  path: string;
  guard: Guard;
  record?: true;
  pcOnly?: true;
};

/** Every route's id: `ClientApp` binds a page to each, in one record tsc holds whole. */
export type RouteId = Route['id'];

export const CLIENT_ROUTES: readonly ClientRoute[] = [...TABLE, ...KIND_ROWS].map((row) => ({
  ...row,
  path: 'pattern' in row ? row.pattern : row.path,
}));

/** The menu's rows, as the shell draws them. */
export type Page = Extract<(typeof TABLE)[number], { label: ParseKeys }>;

const isMenu = (row: Route): row is Page => 'label' in row;

/** The menu's pages, one for each piece built, in the order the menu lists them. A page is in a person's menu only
 * when `allowed` says so; the BFF checks the same on every call, so this is a view of it, never the guard. */
export const PAGES = TABLE.filter(isMenu) as readonly Page[];

/** The pages a person's menu lists. */
export const pagesOf = (user: Person): readonly Page[] => {
  const listed = PAGES.filter((page) => page.allowed(user));
  // The owner's "My deliveries" joins the menu just before Settings, not first as a driver's: the orders are where she lands.
  if (!user.root || user.person === undefined) return listed;
  const mine = listed.filter((page) => page.id === 'my-deliveries');
  const rest = listed.filter((page) => page.id !== 'my-deliveries');
  // Settings is the last page of the menu, and the root holds it whatever the layers say.
  return [...rest.slice(0, -1), ...mine, ...rest.slice(-1)];
};

/** The menu page each kind of the flow lives in, whose icon the statuses and rules page draws beside the kind's name. */
const FLOW_PAGES = { order: 'orders', request: 'deliveries' } as const satisfies Record<
  keyof typeof FLOW_KINDS,
  Page['id']
>;

/** The icon a kind of the flow has in the menu, drawn at a size; none for a kind the menu has no page for. */
export const flowKindIcon = (kind: string, size: number): ReactNode => {
  const page = PAGES.find((one) => one.id === FLOW_PAGES[kind as keyof typeof FLOW_PAGES]);
  return page ? createElement(page.icon, { size, 'aria-hidden': true }) : null;
};

const opens = (user: Person, id: string) =>
  PAGES.some((page) => page.id === id && page.allowed(user));

/** The first page of work a person has: the orders for whoever may see them and make them, any other on
 * the first page of their menu, which the menu's order decides. Not "holds every right": the first
 * tick taken away would send everybody back to the driver's page. */
export const homeOf = (user: Person): Page | undefined =>
  (opens(user, 'orders') && can(user, 'orders.canCreate')
    ? PAGES.find((page) => page.id === 'orders')
    : undefined) ?? pagesOf(user).find((page) => page.id !== 'home');

/** Whether a page may be opened by a person: the one question the menu and every route ask, so a
 * page never opens by its address for someone whose menu lacks it. */
export const mayOpen = (user: Person, id: Page['id']) => opens(user, id);

/** Whether a person may open a route: the one answer for every guard kind. */
export const answers = (user: Person, guard: Guard): boolean => {
  switch (guard.kind) {
    case 'own':
      return true;
    case 'area':
      return opens(user, guard.area);
    case 'permission':
      return can(user, guard.permission);
    case 'areaAndPermission':
      return opens(user, guard.area) && can(user, guard.permission);
    case 'root':
      return user.root;
  }
};

/** The menu page a record page's way back leads to (`href`, with or without a query): its list, whose address and icon the bar and More draw too, so the record page's dock reads the one table. None for a back that leads to Settings or anywhere else, whose pages are no record of a kind. */
export const recordKindOf = (href: string): Page | undefined => {
  const path = href.split('?')[0];
  return PAGES.find((page) => page.id !== 'settings' && page.id !== 'home' && page.path === path);
};
