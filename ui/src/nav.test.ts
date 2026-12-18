import { describe, expect, it } from 'vitest';
import {
  answers,
  CLIENT_ROUTES,
  HOME_PATH,
  homeOf,
  KINDS,
  mayOpen,
  PAGES,
  pagesOf,
  recordKindOf,
} from './nav';

const person = (permissions: Record<string, boolean>, root = false) => ({ root, permissions });
const root = person({}, true);
const nobody = person({});
const editor = person({
  'customers.canView': true,
  'customers.canCreate': true,
  'products.canView': true,
  'products.canCreate': true,
  'orders.canView': true,
  'orders.canCreate': true,
  'orders.canEdit': true,
});
const viewer = person({
  'customers.canView': true,
  'products.canView': true,
  'orders.canView': true,
  'deliveries.canView': true,
});
const creator = person({ 'staff.canCreate': true });

const routeOf = (id: string) => CLIENT_ROUTES.find((route) => route.id === id)!;

describe('the route table', () => {
  it('has each id once and each address once', () => {
    expect(new Set(CLIENT_ROUTES.map((route) => route.id)).size).toBe(CLIENT_ROUTES.length);
    expect(new Set(CLIENT_ROUTES.map((route) => route.path)).size).toBe(CLIENT_ROUTES.length);
  });

  it('makes each menu entry a row guarded by its own area, which the root opens', () => {
    for (const page of PAGES.filter((one) => one.id !== 'home')) {
      const route = routeOf(page.id);
      expect(route.guard).toEqual({ kind: 'area', area: page.id });
      expect(route.path.startsWith(page.path)).toBe(true);
      expect(mayOpen(root, page.id)).toBe(page.id !== 'my-deliveries');
    }
  });

  it('makes the home page the menu’s first row, open to everyone, at its own address', () => {
    expect(PAGES[0]).toMatchObject({ id: 'home', path: HOME_PATH, label: 'nav.home' });
    expect(HOME_PATH).toBe('/home');
    expect(routeOf('home').guard).toEqual({ kind: 'own' });
    expect(mayOpen(nobody, 'home')).toBe(true);
  });

  it('names only menu entries as areas', () => {
    const menu = PAGES.map((page): string => page.id);
    for (const route of CLIENT_ROUTES) {
      if ('area' in route.guard) expect(menu).toContain(route.guard.area);
    }
  });

  it('gives each kind its add, record and import rows', () => {
    for (const kind of KINDS) {
      expect(routeOf(`new:${kind}`).path).toBe(`/${kind}/new`);
      expect(routeOf(`record:${kind}`).path).toBe(`/${kind}/:id`);
      expect(routeOf(`import:${kind}`).path).toBe(`/${kind}/import`);
    }
  });

  it('marks each record’s route, and no list, add, import or setup route, as a record’s', () => {
    const marked = CLIENT_ROUTES.filter((route) => route.record).map((route) => route.id);
    expect(marked).toEqual([
      'my-delivery',
      'my-delivery-before',
      'order',
      'driver-day',
      'delivery',
      'delivery-before',
      'person',
      ...KINDS.map((kind) => `record:${kind}`),
    ]);
  });

  it('lists a person the pages their menu allows, each record with its own see', () => {
    const ids = (user: ReturnType<typeof person>) => pagesOf(user).map((page) => page.id);
    expect(ids(nobody)).toEqual(['home']);
    expect(ids(person({ 'products.canView': true }))).toEqual(['home', 'products']);
    expect(ids(person({ 'orders.canView': true }))).toEqual(['home', 'orders']);
    expect(ids(person({ 'deliveries.canView': true }))).toEqual(['home', 'deliveries']);
    expect(ids(person({ 'customers.canView': true }))).toEqual(['home', 'customers']);
    expect(ids(viewer)).toEqual(['home', 'orders', 'deliveries', 'customers', 'products']);
  });

  it('tells the kind a record page’s way back leads to, with or without a query, and none for Settings, home or elsewhere', () => {
    expect(recordKindOf('/orders')?.id).toBe('orders');
    expect(recordKindOf('/deliveries?day=2026-12-01')?.id).toBe('deliveries');
    expect(recordKindOf('/staff')?.id).toBe('staff');
    expect(recordKindOf('/settings')).toBeUndefined();
    expect(recordKindOf(HOME_PATH)).toBeUndefined();
    expect(recordKindOf('/elsewhere')).toBeUndefined();
  });
});

describe('what each guard answers', () => {
  it('opens an own page for everyone', () => {
    expect(answers(nobody, routeOf('password').guard)).toBe(true);
    expect(answers(nobody, routeOf('more').guard)).toBe(true);
  });

  it('opens an area for whoever its menu entry lists', () => {
    expect(answers(root, routeOf('settings').guard)).toBe(true);
    expect(answers(viewer, routeOf('orders').guard)).toBe(true);
    expect(answers(nobody, routeOf('orders').guard)).toBe(false);
    expect(answers(viewer, routeOf('staff').guard)).toBe(false);
  });

  it('opens a new order on seeing orders and adding one', () => {
    expect(answers(root, routeOf('order-new').guard)).toBe(true);
    expect(answers(editor, routeOf('order-new').guard)).toBe(true);
    expect(answers(viewer, routeOf('order-new').guard)).toBe(false);
    expect(answers(person({ 'orders.canCreate': true }), routeOf('order-new').guard)).toBe(false);
    expect(
      answers(
        person({ 'orders.canView': true, 'orders.canEdit': true }),
        routeOf('order-new').guard,
      ),
    ).toBe(false);
  });

  it('opens a permission alone on that permission', () => {
    expect(answers(creator, routeOf('staff-new').guard)).toBe(true);
    expect(answers(nobody, routeOf('staff-new').guard)).toBe(false);
  });

  it('opens an add page on its area and the permission to add to it', () => {
    for (const kind of KINDS) {
      const guard = routeOf(`new:${kind}`).guard;
      expect(answers(root, guard)).toBe(true);
      expect(answers(editor, guard)).toBe(true);
      expect(answers(viewer, guard)).toBe(false);
      expect(answers(person({ [`${kind}.canCreate`]: true }), guard)).toBe(false);
      expect(answers(person({ [`${kind}.canView`]: true, [`${kind}.canEdit`]: true }), guard)).toBe(
        false,
      );
    }
  });

  it('opens an import to the root alone', () => {
    expect(answers(root, routeOf('staff-import').guard)).toBe(true);
    expect(answers(editor, routeOf('staff-import').guard)).toBe(false);
    for (const kind of KINDS) {
      expect(answers(root, routeOf(`import:${kind}`).guard)).toBe(true);
      expect(answers(editor, routeOf(`import:${kind}`).guard)).toBe(false);
    }
  });
});

describe('where a person lands', () => {
  const driver = person({ 'deliveries.canView': true, 'deliveries.canDeliver': true });
  const reader = person({
    'orders.canView': true,
    'deliveries.canView': true,
    'deliveries.canDeliver': true,
  });
  const group = person({ 'orders.canView': true, 'orders.canCreate': true, 'staff.canView': true });

  it('lands on the orders whoever may see them and make them, and the root', () => {
    expect(homeOf(group)?.id).toBe('orders');
    expect(homeOf(editor)?.id).toBe('orders');
    expect(homeOf(root)?.id).toBe('orders');
  });

  it('lands a driver on his deliveries, also one who only reads the orders', () => {
    expect(homeOf(driver)?.id).toBe('my-deliveries');
    expect(homeOf(reader)?.id).toBe('my-deliveries');
  });

  it('keeps the menu’s first page for anyone else, and nothing for someone with no page', () => {
    expect(homeOf(viewer)?.id).toBe('orders');
    expect(homeOf(person({ 'customers.canView': true }))?.id).toBe('customers');
    expect(homeOf(nobody)).toBeUndefined();
    expect(homeOf(person({ 'staff.canView': true }))?.id).toBe('staff');
  });
});

describe('the quick naming route', () => {
  const editor = person({ 'staff.canView': true, 'staff.canEdit': true });
  const viewer = person({ 'staff.canView': true });

  it('opens for whoever sees the staff and may edit a person, the root too, and for nobody else', () => {
    const guard = routeOf('staff-names').guard;
    expect(routeOf('staff-names').path).toBe('/staff/names');
    expect(answers(editor, guard)).toBe(true);
    expect(answers(root, guard)).toBe(true);
    expect(answers(viewer, guard)).toBe(false);
    expect(answers(person({ 'staff.canEdit': true }), guard)).toBe(false);
  });

  it('stands before a person’s page, which would read "names" as an id', () => {
    const at = (id: string) => CLIENT_ROUTES.findIndex((route) => route.id === id);
    expect(at('staff-names')).toBeLessThan(at('person'));
  });
});
