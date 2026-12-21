import { describe, expect, it } from 'vitest';
import {
  callHref,
  callOf,
  codeOrNotNamed,
  departmentOf,
  holdsUnits,
  idShown,
  licenceMark,
  movedFields,
  personLine,
  shortNameShown,
  unitName,
  unitOf,
} from './staffNames';

describe('shortNameShown', () => {
  it('shows a short name only where it says more than the given name, the full name’s last word', () => {
    expect(shortNameShown({ name: 'Trần Văn Hùng', shortName: 'Hùng T.' })).toBe('Hùng T.');
    expect(shortNameShown({ name: 'Nguyễn Thị Lan', shortName: 'Lan' })).toBe('');
    expect(shortNameShown({ name: 'Nguyễn Thị Lan', shortName: ' lan ' })).toBe('');
    expect(shortNameShown({ name: 'Phạm Quốc Bảo', shortName: undefined })).toBe('');
    expect(shortNameShown({ name: 'Phạm Quốc Bảo', shortName: 'Bảo Phạm' })).toBe('Bảo Phạm');
  });
});

describe('idShown', () => {
  it('groups twelve digits by three and leaves anything else as typed', () => {
    expect(idShown('079188012345')).toBe('079 188 012 345');
    expect(idShown('07918801')).toBe('07918801');
  });
});

describe('licenceMark', () => {
  it('counts the days left under 90, from the day given', () => {
    expect(licenceMark('2027-02-14', '2026-11-28')).toEqual({ kind: 'left', days: 78 });
    expect(licenceMark('2026-11-28', '2026-11-28')).toEqual({ kind: 'left', days: 0 });
  });

  it('says nothing at 90 days or more, and that it ended once past', () => {
    expect(licenceMark('2027-02-26', '2026-11-28')).toBeNull();
    expect(licenceMark('2026-11-27', '2026-11-28')).toEqual({ kind: 'ended' });
  });
});

describe('movedFields', () => {
  it('names the keys that differ, a missing key counting as empty', () => {
    expect(movedFields({ a: '1', b: '', c: 'x' }, { a: '1', b: '2', d: 'y' })).toEqual([
      'b',
      'c',
      'd',
    ]);
    expect(movedFields({ a: '1' }, { a: '1' })).toEqual([]);
    expect(movedFields({ a: '' }, {})).toEqual([]);
  });
});

describe('callHref', () => {
  it('makes a call address of the digits, however the number was typed, and nothing where none is left', () => {
    expect(callHref('0903 111.001')).toBe('tel:0903111001');
    expect(callHref('+84-903-111-001')).toBe('tel:0903111001');
    expect(callHref(' . - ')).toBeUndefined();
    expect(callHref('')).toBeUndefined();
  });
});

describe('callOf', () => {
  it('names the call by the number as shown, with its address, and is nothing where no digit is left', () => {
    const t = ((key: string, options: { phone: string }) => `${key}:${options.phone}`) as never;
    expect(callOf('0903111001', t)).toEqual({
      label: 'phone.call:0903-111-001',
      href: 'tel:0903111001',
    });
    expect(callOf(' - ', t)).toBeUndefined();
  });
});

describe('unitName', () => {
  const units = [{ id: 'd1', name: 'Kế toán (mới)' }] as never;
  it('is the name the setup holds now, nothing for none, and nothing for a unit since removed', () => {
    expect(unitName({ id: 'd1', name: 'Kế toán' }, units)).toBe('Kế toán (mới)');
    expect(unitName(null, units)).toBeNull();
    expect(unitName({ id: 'gone', name: 'Cũ' }, units)).toBeNull();
  });
});

describe('departmentOf', () => {
  const units = [
    { id: 'd1', name: 'Văn phòng', colourSlot: 7 },
    { id: 'd2', name: 'Kho', colourSlot: 1 },
    { id: 'd3', name: 'Giao hàng', colourSlot: 2 },
  ] as never;
  it('is the name the setup holds now with the slot the server gave it, and nothing for none or a unit since removed', () => {
    expect(departmentOf({ id: 'd1', name: 'Văn' }, units)).toEqual({ name: 'Văn phòng', slot: 7 });
    expect(departmentOf({ id: 'd2', name: 'Kho' }, units)).toEqual({ name: 'Kho', slot: 1 });
    expect(departmentOf({ id: 'd3', name: 'Giao' }, units)).toEqual({ name: 'Giao hàng', slot: 2 });
    expect(departmentOf(null, units)).toBeNull();
    expect(departmentOf({ id: 'gone', name: 'Cũ' }, units)).toBeNull();
  });
});

describe('holdsUnits and unitOf', () => {
  const kho = { id: 'd1', name: 'Kho', colourSlot: 1 };
  const clerk = { id: 'p1', name: 'Thủ kho' };
  const both = { departments: [kho], positions: [clerk] } as never;
  const neither = { departments: [], positions: [] } as never;
  it('says whether the company holds a department or a position to speak of', () => {
    expect(holdsUnits(neither)).toBe(false);
    expect(holdsUnits(both)).toBe(true);
    expect(holdsUnits({ departments: [kho], positions: [] } as never)).toBe(true);
    expect(holdsUnits({ departments: [], positions: [clerk] } as never)).toBe(true);
  });

  it('gives a person’s unit as the setup holds it now, the words for none left out where there is no department', () => {
    const person = { department: { id: 'd1', name: 'Cũ' }, position: { id: 'p1', name: 'Cũ' } };
    expect(unitOf(person, both, true)).toEqual({
      department: 'Kho',
      slot: 1,
      position: 'Thủ kho',
      locked: true,
      noneHidden: false,
    });
    expect(unitOf({ department: null, position: null }, neither)).toEqual({
      department: null,
      slot: undefined,
      position: null,
      locked: false,
      noneHidden: true,
    });
    expect(
      unitOf({ department: null, position: null }, { departments: [kho], positions: [] } as never)
        .noneHidden,
    ).toBe(false);
  });
});

describe('a person not named yet', () => {
  const unnamed = { name: 'NV-005', code: 'NV-005' };
  const named = { name: 'Lê Minh', code: 'NV-005' };

  it('says the words in the code’s place, and the code for a person who has a name', () => {
    expect(codeOrNotNamed(unnamed, 'Chưa nhập tên')).toBe('Chưa nhập tên');
    expect(codeOrNotNamed(named, 'Chưa nhập tên')).toBe('NV-005');
  });

  it('says the code once in a window’s subject line, and the name then the code for a named person', () => {
    expect(personLine(unnamed)).toBe('NV-005');
    expect(personLine(named)).toBe('Lê Minh · NV-005');
  });

  it('hides the words for no department from the owner, who has none until she is given one, and from nobody else', () => {
    const setup = {
      departments: [{ id: 'd', name: 'Kho', colourSlot: 1 }],
      positions: [],
    } as never;
    const none = { department: null, position: null };
    expect(unitOf({ ...none, owner: true }, setup).noneHidden).toBe(true);
    expect(unitOf(none, setup).noneHidden).toBe(false);
    expect(
      unitOf({ department: { id: 'd', name: 'Kho' }, position: null, owner: true }, setup)
        .noneHidden,
    ).toBe(false);
  });
});
