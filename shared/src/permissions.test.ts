import { describe, expect, it } from 'vitest';
import {
  can,
  CATALOGUE,
  differences,
  layersOf,
  PERMISSIONS,
  PERMISSION_AREAS,
  permissionLayerSchema,
  permissionsOf,
  resolvePermissions,
  upgradedLayer,
} from './permissions';

describe('permissions', () => {
  it('Each department and each position carries what its staff may do, and each person may carry their own; the person’s beats the position’s, which beats the department’s, and what none of them allows is refused', () => {
    const department = { 'staff.canView': true, 'staff.canEdit': true };
    const position = { 'staff.canEdit': false, 'staff.canCreate': true };
    const person = { 'staff.canEdit': true };

    const none = Object.fromEntries(PERMISSIONS.map((id) => [id, false]));
    expect(resolvePermissions([])).toEqual(none);
    expect(resolvePermissions([department, position])).toEqual({
      ...none,
      'staff.canView': true,
      'staff.canCreate': true,
    });
    expect(resolvePermissions([department, position, person])['staff.canEdit']).toBe(true);
    // a refusal at the person's layer beats an allowance above it
    expect(resolvePermissions([department, {}, { 'staff.canView': false }])['staff.canView']).toBe(
      false,
    );
  });

  it('gives a person’s layers in the order they apply, the company’s, the department’s, the position’s, then their own, a unit not in the setup adding nothing', () => {
    const department = { id: 'd1', permissions: { 'staff.canView': true } };
    const position = { id: 'p1', permissions: { 'staff.canView': false } };
    const base = { 'staff.canView': true, 'orders.canView': true };
    const setup = { departments: [department], positions: [position], base };
    const own = { 'staff.canEdit': true };

    expect(layersOf(setup, { departmentId: 'd1', positionId: 'p1', own })).toEqual([
      base,
      department.permissions,
      position.permissions,
      own,
    ]);
    // none, and one since removed, add an empty layer in their place
    expect(layersOf(setup, { departmentId: null, positionId: 'gone', own })).toEqual([
      base,
      {},
      {},
      own,
    ]);
    // a person of a department the layer does not refuse keeps what the layer gives
    const held = resolvePermissions(layersOf(setup, { own: {} }));
    expect(held['orders.canView']).toBe(true);
    expect(
      resolvePermissions(layersOf(setup, { departmentId: 'd1', positionId: 'p1', own: {} }))[
        'staff.canView'
      ],
    ).toBe(false);
  });

  it('gives a company without the layer exactly the rights the three layers gave: nobody gains and nobody loses one', () => {
    const department = {
      id: 'd1',
      permissions: { 'staff.canView': true, 'orders.canView': false },
    };
    const position = { id: 'p1', permissions: { 'orders.canView': true } };
    const without = { departments: [department], positions: [position] };
    const own = { 'staff.canEdit': true };
    for (const held of [
      { departmentId: 'd1', positionId: 'p1', own },
      { departmentId: 'd1', own },
      { positionId: 'p1', own: {} },
      { own: {} },
      { departmentId: 'gone', positionId: 'gone', own },
    ]) {
      const old = [
        without.departments.find(({ id }) => id === held.departmentId)?.permissions ?? {},
        without.positions.find(({ id }) => id === (held as { positionId?: string }).positionId)
          ?.permissions ?? {},
        held.own,
      ];
      expect(resolvePermissions(layersOf(without, held))).toEqual(resolvePermissions(old));
    }
    expect(Object.values(resolvePermissions(layersOf(without, { own: {} }))).some(Boolean)).toBe(
      false,
    );
  });

  it('The root sets each of the four records’ rights apart, at a department, a position or a person: each record is seen on its own, customers and products are added and changed, orders are made, changed and cancelled, delivery requests are closed and cancelled, and a driver is named apart', () => {
    const office = { 'orders.canView': true, 'orders.canEdit': true };
    const driver = { 'deliveries.canDeliver': true };

    // each level gives each one, and a later refusal takes it away
    for (const id of PERMISSIONS.slice(6)) {
      const given = { [id]: true };
      for (const layers of [
        [given, {}, {}],
        [{}, given, {}],
        [{}, {}, given],
      ]) {
        expect(can({ root: false, permissions: resolvePermissions(layers) }, id), id).toBe(true);
      }
      expect(resolvePermissions([given, { [id]: false }])[id], id).toBe(false);
      expect(can({ root: false, permissions: {} }, id), id).toBe(false);
    }
    // the office does what its layer allows: it sees and makes orders, and is no driver
    const staff = { root: false, permissions: resolvePermissions([office]) };
    expect(can(staff, 'orders.canView')).toBe(true);
    expect(can(staff, 'orders.canEdit')).toBe(true);
    expect(can(staff, 'deliveries.canDeliver')).toBe(false);
    // and one right of a record does not give the next
    expect(can(staff, 'customers.canView')).toBe(false);
    expect(can(staff, 'orders.canDelete')).toBe(false);
    expect(can({ root: false, permissions: resolvePermissions([driver]) }, 'orders.canView')).toBe(
      false,
    );
  });

  it('Piece 2’s permissions are to see the staff list, to add a person, to change a person’s name and details, and to archive a person; the root sets them at any of the three levels', () => {
    expect(PERMISSIONS).toEqual([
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
    ]);
    expect(PERMISSIONS).toHaveLength(22);
    // each of the three levels takes any of them, and nothing the catalogue lacks
    const everything = Object.fromEntries(PERMISSIONS.map((id) => [id, true]));
    expect(permissionLayerSchema.safeParse(everything).success).toBe(true);
    expect(permissionLayerSchema.safeParse({ 'staff.canFire': true }).success).toBe(false);
    expect(permissionLayerSchema.safeParse({ 'staff.canView': 'yes' }).success).toBe(false);
  });

  it('A department, a position or a person may be allowed to change the company’s settings', () => {
    const allowed = { 'settings.canEdit': true };
    const nobody = { root: false, permissions: {} };

    expect(can(nobody, 'settings.canEdit')).toBe(false);
    // each level on its own gives it, and a later refusal takes it away
    for (const layers of [
      [allowed, {}, {}],
      [{}, allowed, {}],
      [{}, {}, allowed],
    ]) {
      const permissions = resolvePermissions(layers);
      expect(can({ root: false, permissions }, 'settings.canEdit'), JSON.stringify(layers)).toBe(
        true,
      );
    }
    expect(resolvePermissions([allowed, { 'settings.canEdit': false }])['settings.canEdit']).toBe(
      false,
    );
    expect(permissionLayerSchema.safeParse(allowed).success).toBe(true);
  });

  it('One catalogue and one resolver, in `shared/`, serve the BFF’s check and the root’s editors; the editors list the catalogue in its order', () => {
    // the layer's fields are the catalogue's, in its order
    expect(Object.keys(permissionLayerSchema.shape)).toEqual([...PERMISSIONS]);
    // the resolver answers every permission of the catalogue, in its order
    expect(Object.keys(resolvePermissions([{}]))).toEqual([...PERMISSIONS]);
  });

  it('The root may do everything whatever they hold, and a permission not named is a refusal', () => {
    expect(resolvePermissions([{ 'staff.canView': false }], true)).toEqual(
      Object.fromEntries(PERMISSIONS.map((id) => [id, true])),
    );
    expect(can({ root: true, permissions: {} }, 'staff.canDelete')).toBe(true);
    expect(can({ root: false, permissions: { 'staff.canView': true } }, 'staff.canView')).toBe(
      true,
    );
    expect(can({ root: false, permissions: { 'staff.canView': true } }, 'staff.canEdit')).toBe(
      false,
    );
    expect(can({ root: false, permissions: {} }, 'staff.canView')).toBe(false);
  });

  it('A person’s own permissions store only what differs from their position’s and department’s', () => {
    const below = [{ 'staff.canView': true, 'staff.canEdit': true }, { 'staff.canEdit': false }];

    expect(
      differences(
        {
          'staff.canView': true,
          'staff.canEdit': false,
          'staff.canCreate': true,
          'staff.canDelete': false,
          'staff.canSeePersonal': false,
        },
        below,
      ),
    ).toEqual({ 'staff.canCreate': true });
    expect(differences({ 'staff.canEdit': true }, below)).toEqual({ 'staff.canEdit': true });
    expect(differences({}, below)).toEqual({});
  });

  it('The areas are the ids’ prefixes once each, in the catalogue’s order, and each area holds its own permissions', () => {
    expect(PERMISSION_AREAS).toEqual([
      'staff',
      'settings',
      'customers',
      'products',
      'orders',
      'deliveries',
    ]);
    expect(PERMISSION_AREAS.flatMap(permissionsOf)).toEqual([...PERMISSIONS]);
    expect(permissionsOf('deliveries')).toEqual([
      'deliveries.canView',
      'deliveries.canEdit',
      'deliveries.canDelete',
      'deliveries.canDeliver',
    ]);
  });

  it('A layer written before the split gives the four “see” from the old “see” and every add, change and cancel from the old “edit”; a refusal stays a refusal and a right the layer already names is kept', () => {
    expect(upgradedLayer({})).toEqual({});
    expect(upgradedLayer({ 'staff.canView': true })).toEqual({ 'staff.canView': true });
    expect(upgradedLayer({ 'orders.canView': true })).toEqual({
      'orders.canView': true,
      'customers.canView': true,
      'products.canView': true,
      'deliveries.canView': true,
    });
    expect(upgradedLayer({ 'orders.canEdit': true })).toEqual({
      'orders.canEdit': true,
      'customers.canCreate': true,
      'customers.canEdit': true,
      'products.canCreate': true,
      'products.canEdit': true,
      'orders.canCreate': true,
      'orders.canDelete': true,
      'deliveries.canEdit': true,
      'deliveries.canDelete': true,
    });
    // no upgrade gives a delete: only the root deletes a customer or a product until a right is ticked
    const everything = upgradedLayer({ 'orders.canView': true, 'orders.canEdit': true });
    expect(everything['customers.canDelete']).toBeUndefined();
    expect(everything['products.canDelete']).toBeUndefined();
    // a refusal stays a refusal, at every cell it reaches
    const refused = upgradedLayer({ 'orders.canView': false, 'orders.canEdit': false });
    expect(Object.values(refused).every((value) => value === false)).toBe(true);
    expect(Object.keys(refused)).toHaveLength(2 + 3 + 8);
    // nobody gains: what the old layers gave resolves to what the new ones give
    const old = { 'orders.canView': true, 'orders.canEdit': false };
    const read = resolvePermissions([upgradedLayer(old)]);
    expect(read['customers.canView'] && read['deliveries.canView']).toBe(true);
    expect(read['customers.canEdit'] || read['orders.canDelete']).toBe(false);
    // a right already named is kept
    expect(
      upgradedLayer({ 'orders.canEdit': true, 'products.canEdit': false })['products.canEdit'],
    ).toBe(false);
    // the same layer upgraded again is the same layer
    const once = upgradedLayer({ 'orders.canView': true, 'orders.canEdit': true });
    expect(upgradedLayer(once)).toEqual(once);
    expect(CATALOGUE).toBe(2);
  });
});
