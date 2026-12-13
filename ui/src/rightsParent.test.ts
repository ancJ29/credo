import { describe, expect, it } from 'vitest';
import { departmentsGive, differs, pressed, shownOf } from './rightsParent';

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
