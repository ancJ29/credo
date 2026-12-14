import type { Parent } from './rightsParent';
import type { PermissionId, PermissionLayer } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import {
  baseGives,
  departmentsGive,
  differs,
  positionGives,
  pressed,
  pressedAll,
  sameWhateverTheKeyOrder,
  shownOf,
} from './rightsParent';

describe('departmentsGive', () => {
  it('is the value every department gives', () => {
    const on = { 'staff.canView': true } as const;
    expect(departmentsGive([on, on], 'staff.canView')).toBe(true);
    expect(departmentsGive([{}, { 'staff.canView': false }], 'staff.canView')).toBe(false);
  });

  it('depends where the departments differ, an unticked one counting as refused', () => {
    expect(departmentsGive([{ 'staff.canView': true }, {}], 'staff.canView')).toBe('depends');
  });

  it('is refused where there is no department at all', () => {
    expect(departmentsGive([], 'staff.canView')).toBe(false);
  });

  it('moves with an unsaved tick of a department', () => {
    const layers = [{ 'staff.canView': true }, {}];
    expect(departmentsGive(layers, 'staff.canView')).toBe('depends');
    expect(departmentsGive([layers[0] ?? {}, { 'staff.canView': true }], 'staff.canView')).toBe(
      true,
    );
  });
});

describe('shownOf', () => {
  it('is the own value, else the parent’s, else the dash', () => {
    expect(shownOf(true, false)).toBe(true);
    expect(shownOf(false, true)).toBe(false);
    expect(shownOf(undefined, true)).toBe(true);
    expect(shownOf(undefined, false)).toBe(false);
    expect(shownOf(undefined, 'depends')).toBeUndefined();
    expect(shownOf(true, 'depends')).toBe(true);
  });

  it('is what a department ticks, since it has no parent', () => {
    expect(shownOf(true, undefined)).toBe(true);
    expect(shownOf(false, undefined)).toBe(false);
    expect(shownOf(undefined, undefined)).toBe(false);
  });
});

describe('differs', () => {
  it('stands only where an own value differs from the parent’s', () => {
    expect(differs(true, false)).toBe(true);
    expect(differs(false, true)).toBe(true);
    expect(differs(true, true)).toBe(false);
    expect(differs(undefined, true)).toBe(false);
    expect(differs(true, 'depends')).toBe(true);
    expect(differs(false, 'depends')).toBe(true);
    expect(differs(true, undefined)).toBe(false);
  });
});

describe('pressed', () => {
  it('ticks or clears a department', () => {
    expect(pressed(undefined, undefined)).toBe(true);
    expect(pressed(false, undefined)).toBe(true);
    expect(pressed(true, undefined)).toBeUndefined();
  });

  it('turns a tick over where the parent is known, storing nothing when it equals the parent’s', () => {
    expect(pressed(undefined, true)).toBe(false);
    expect(pressed(false, true)).toBeUndefined();
    expect(pressed(undefined, false)).toBe(true);
    expect(pressed(true, false)).toBeUndefined();
    // an own value that equals the parent’s, stored, turns the other way
    expect(pressed(true, true)).toBe(false);
    expect(pressed(false, false)).toBe(true);
  });

  it('goes round dash, allowed, refused, dash where the parent depends', () => {
    expect(pressed(undefined, 'depends')).toBe(true);
    expect(pressed(true, 'depends')).toBe(false);
    expect(pressed(false, 'depends')).toBeUndefined();
  });
});

describe('sameWhateverTheKeyOrder', () => {
  it('reads two layers alike whatever the order of their rights, and unlike where a value or a right differs', () => {
    expect(sameWhateverTheKeyOrder({ a: true, b: false }, { b: false, a: true })).toBe(true);
    expect(sameWhateverTheKeyOrder({ a: true, b: false }, { a: true, b: true })).toBe(false);
    expect(sameWhateverTheKeyOrder({ a: true }, { a: true, b: true })).toBe(false);
  });

  it('keeps the order of a list and reads a nested layer and a null alike', () => {
    expect(
      sameWhateverTheKeyOrder([{ x: 1, y: null }, { z: 2 }], [{ y: null, x: 1 }, { z: 2 }]),
    ).toBe(true);
    expect(sameWhateverTheKeyOrder([{ z: 2 }, { x: 1 }], [{ x: 1 }, { z: 2 }])).toBe(false);
    expect(sameWhateverTheKeyOrder({ b: 1, a: 1 }, { a: 1, b: 1 })).toBe(true);
  });
});

describe('the company’s layer as a level above', () => {
  const base = { 'staff.canView': true, 'orders.canView': false };

  it('gives a department the right as the layer says, refused where it names none', () => {
    expect(baseGives(base, 'staff.canView')).toBe(true);
    expect(baseGives(base, 'orders.canView')).toBe(false);
    expect(baseGives(base, 'customers.canView')).toBe(false);
    // a department over it: its tick shows, a dot where it differs
    expect(shownOf(undefined, baseGives(base, 'staff.canView'))).toBe(true);
    expect(differs(false, baseGives(base, 'staff.canView'))).toBe(true);
    expect(pressed(false, baseGives(base, 'staff.canView'))).toBeUndefined();
  });

  it('gives a position the layer’s where there is no department', () => {
    expect(positionGives([], base, 'staff.canView')).toBe(true);
    expect(positionGives([], base, 'orders.canView')).toBe(false);
  });

  it('gives a position what its departments come to over the layer: each one’s own value, else the layer’s', () => {
    // one that names nothing follows the layer, one that refuses breaks it, one that allows more raises it
    expect(positionGives([{}, {}], base, 'staff.canView')).toBe(true);
    expect(positionGives([{}, { 'staff.canView': false }], base, 'staff.canView')).toBe('depends');
    expect(positionGives([{ 'staff.canView': false }], base, 'staff.canView')).toBe(false);
    expect(positionGives([{}, { 'orders.canView': true }], base, 'orders.canView')).toBe('depends');
    expect(positionGives([{ 'orders.canView': true }], base, 'orders.canView')).toBe(true);
  });
});

describe('pressedAll', () => {
  const ids: PermissionId[] = ['staff.canView', 'staff.canCreate', 'staff.canEdit'];
  const same = (a: PermissionLayer, b: PermissionLayer) => sameWhateverTheKeyOrder(a, b);
  const none = () => undefined;
  /** Presses until the layer is the one read again, at most six times, and says how many it took. */
  const roundTrip = (
    start: PermissionLayer,
    parentOf: (id: PermissionId) => Parent | undefined,
  ) => {
    let layer = start;
    for (let count = 1; count <= 6; count += 1) {
      layer = pressedAll(layer, ids, parentOf);
      if (same(layer, start)) return count;
    }
    return 0;
  };

  it('ticks a department’s whole box where something is unticked, then clears it', () => {
    const some = { 'staff.canView': true };
    const all = pressedAll(some, ids, none);
    expect(
      same(all, { 'staff.canView': true, 'staff.canCreate': true, 'staff.canEdit': true }),
    ).toBe(true);
    expect(pressedAll(all, ids, none)).toEqual({});
  });

  it('keeps the other boxes’ rights as they were', () => {
    expect(pressedAll({ 'orders.canView': true }, ids, none)).toEqual({
      'orders.canView': true,
      'staff.canView': true,
      'staff.canCreate': true,
      'staff.canEdit': true,
    });
  });

  it('turns a department over the company’s layer, storing nothing where a value equals the layer’s', () => {
    const base = (id: PermissionId): Parent => id === 'staff.canView';
    const cleared = pressedAll(
      { 'staff.canView': true, 'staff.canCreate': true, 'staff.canEdit': true },
      ids,
      base,
    );
    // refused: the view right the layer allows is stored as refused, the two it refuses as none
    expect(cleared).toEqual({ 'staff.canView': false });
    expect(pressedAll(cleared, ids, base)).toEqual({
      'staff.canCreate': true,
      'staff.canEdit': true,
    });
  });

  it('comes round in two presses where the departments agree, as one right does', () => {
    expect(roundTrip({}, () => false)).toBe(2);
    expect(roundTrip({}, () => true)).toBe(2);
  });

  it('comes round in three presses where some right depends on the departments, the last going back to them', () => {
    const parentOf = (id: PermissionId): Parent => (id === 'staff.canCreate' ? 'depends' : false);
    const first = pressedAll({}, ids, parentOf);
    expect(first).toEqual({
      'staff.canView': true,
      'staff.canCreate': true,
      'staff.canEdit': true,
    });
    const second = pressedAll(first, ids, parentOf);
    expect(second).toEqual({ 'staff.canCreate': false });
    expect(pressedAll(second, ids, parentOf)).toEqual({});
    expect(roundTrip({}, parentOf)).toBe(3);
  });

  it('comes round in three presses for a person under a department and a position that differ', () => {
    expect(roundTrip({}, (id) => (id === 'staff.canView' ? 'depends' : true))).toBe(3);
  });
});
