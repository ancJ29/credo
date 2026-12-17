import type { Employee } from '@credo/shared';
import { DEMO_EMPLOYEES, DEMO_STAFF_SETUP } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { decodeState, encodeState } from './addressState';
import { ownValueShown } from './ownValue';
import {
  BLANK,
  type Criteria,
  criteriaOf,
  known,
  lacksUnit,
  lowerFirst,
  matches,
  ordered,
  paramsOf,
  valueOptions,
  wordsShown,
} from './staffFilter';

const none: Criteria = {
  q: '',
  department: '',
  position: '',
  status: 'active',
  values: {},
  formulas: {},
  sort: null,
  page: 1,
  size: 20,
};
const listed = (DEMO_STAFF_SETUP.customFields ?? []).filter((field) => field.inList);
const shown = {
  setup: DEMO_STAFF_SETUP,
  language: 'en' as const,
  columns: listed,
  // The columns drawn with no choice: the company's own fields it ticks, each saying its value.
  drawn: listed.map((field) => ({
    words: (person: Employee) => [ownValueShown(field, person.extra[field.key], 'en')],
  })),
};
/** The state an address holds in `f`, read back as JSON. */
const stateIn = (params: URLSearchParams) => decodeState(params.get('f')!);
const named = (name: string) => DEMO_EMPLOYEES.find((person) => person.name === name)!;

describe('the staff list’s search and filters', () => {
  it('The address keeps both: what is set is written, what is not is left out, and an address read gives back what was written', () => {
    expect(paramsOf(none).toString()).toBe('');
    const set = {
      q: 'nguyen lan',
      department: 'd1',
      position: 'p1',
      status: 'inactive' as const,
      values: { contract: ['permanent'], plate: [] },
      formulas: {},
      sort: null,
      page: 1,
      size: 20 as const,
    };
    const written = paramsOf(set);
    expect(stateIn(written)).toEqual({
      q: 'nguyen lan',
      d: 'd1',
      p: 'p1',
      s: 'inactive',
      f: { contract: ['permanent'] },
    });
    expect([...written.keys()]).toEqual(['f']);
    expect(criteriaOf(written)).toEqual({ ...set, values: { contract: ['permanent'] } });
    expect(criteriaOf(new URLSearchParams(''))).toEqual(none);
  });

  it('The search keeps its Vietnamese letters through the address, and the minified JSON is plain base64url', () => {
    const typed = { ...none, q: 'Nguyễn Đặng Thị' };
    const written = paramsOf(typed).get('f')!;
    expect(written).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(criteriaOf(paramsOf(typed))).toEqual(typed);
    expect(criteriaOf(new URLSearchParams({ f: encodeState({ q: 'ab' }) })).q).toBe('ab');
  });

  it('An address without an f is a list with nothing set, whatever else it holds', () => {
    const others = 'q=lan&department=d1&f.contract=permanent&sort=-unit&page=2&left=1';
    expect(criteriaOf(new URLSearchParams(others))).toEqual(none);
  });

  it('An old link’s plain status key still opens that status, and the address’s own f wins over it', () => {
    expect(criteriaOf(new URLSearchParams('status=inactive')).status).toBe('inactive');
    expect(criteriaOf(new URLSearchParams('status=all')).status).toBe('all');
    expect(criteriaOf(new URLSearchParams('status=nonsense')).status).toBe('active');
    const both = new URLSearchParams({ status: 'inactive', f: encodeState({ s: 'all' }) });
    expect(criteriaOf(both).status).toBe('all');
  });

  it('A bad f reads as nothing set, and a bad part inside a good f drops that part alone', () => {
    const bad = [
      '!!',
      'a',
      'bm90IGpzb24',
      encodeState({}).replace('e30', '_w'),
      btoa('[1]').replace('=', ''),
      btoa('"x"').replace('=', ''),
      btoa('null').replace('=', ''),
    ];
    for (const value of bad) expect(criteriaOf(new URLSearchParams({ f: value }))).toEqual(none);
    expect(criteriaOf(new URLSearchParams('f=&q=lan'))).toEqual(none);
    const odd = {
      q: 5,
      d: 'd1',
      p: ['x'],
      s: 'gone',
      f: { contract: ['a', 'a', '', 3], plate: 'x', other: [] },
      c: { started: '>1', blank: '', num: 3 },
      o: 'nonsense',
      g: 'x',
      z: 30,
    };
    expect(
      criteriaOf(new URLSearchParams({ f: encodeState({ o: 'constructor' }) })).sort,
    ).toBeNull();
    expect(criteriaOf(new URLSearchParams({ f: encodeState(odd) }))).toEqual({
      ...none,
      department: 'd1',
      values: { contract: ['a'] },
      formulas: { started: '>1' },
    });
    expect(criteriaOf(new URLSearchParams({ f: encodeState({ f: 'x', c: [1] }) }))).toEqual(none);
  });

  it('The page and the size are written only off their defaults, and an address that names neither a page from 1 nor a size offered reads as the first page of 20', () => {
    expect(paramsOf({ ...none, page: 1, size: 20 }).toString()).toBe('');
    expect(stateIn(paramsOf({ ...none, page: 3 }))).toEqual({ g: 3 });
    expect(stateIn(paramsOf({ ...none, size: 50 }))).toEqual({ z: 50 });
    expect(stateIn(paramsOf({ ...none, page: 2, size: 100 }))).toEqual({ g: 2, z: 100 });
    expect(criteriaOf(paramsOf({ ...none, page: 2, size: 100 }))).toEqual({
      ...none,
      page: 2,
      size: 100,
    });
    for (const bad of [{ g: 0, z: 30 }, { g: -1, z: 'x' }, { g: 1.5 }, { g: 'abc' }, { z: '' }])
      expect(criteriaOf(new URLSearchParams({ f: encodeState(bad) }))).toEqual(none);
  });

  it('The status is kept in the address: Active is the bare address, Inactive and All are written, and an unknown value reads as Active', () => {
    expect(paramsOf({ ...none, status: 'active' }).toString()).toBe('');
    expect(stateIn(paramsOf({ ...none, status: 'inactive' }))).toEqual({ s: 'inactive' });
    expect(stateIn(paramsOf({ ...none, status: 'all' }))).toEqual({ s: 'all' });
    expect(criteriaOf(paramsOf({ ...none, status: 'all' })).status).toBe('all');
    expect(criteriaOf(paramsOf({ ...none, status: 'inactive' })).status).toBe('inactive');
    for (const read of ['active', 'gone'])
      expect(criteriaOf(new URLSearchParams({ f: encodeState({ s: read }) })).status).toBe(
        'active',
      );
  });

  it('Search finds a person by any word the list shows: every typed word is among them, and a field not shown is not', () => {
    const driver = named('Võ Thanh Tùng');

    expect(wordsShown(driver, shown)).toEqual([
      'Võ Thanh Tùng',
      'Tùng',
      'EMP-0005',
      'Giao hàng',
      'Nhân viên',
      '0903 111 005',
      'Permanent',
      '21 Aug 2023',
    ]);
    const finds = (q: string) => matches(driver, { ...none, q }, shown);
    expect(finds('')).toBe(true);
    expect(finds('  ')).toBe(true);
    expect(finds('vo tung giao')).toBe(true);
    expect(finds('tung xe')).toBe(false);
    // the vehicle plate is in the record and not in the list
    expect(finds('51c')).toBe(false);
    // a date is found as the row writes it, not as it is stored
    expect(finds('21 aug 2023')).toBe(true);
    expect(finds('2023-08-21')).toBe(false);
    // a phone is found by its digits from any typed form
    expect(finds('0903 111')).toBe(true);
    expect(finds('0903-111')).toBe(true);
    expect(finds('0903-111-005')).toBe(true);
    expect(finds('+84903')).toBe(true);
    expect(finds('+84 903 111 005')).toBe(true);
    expect(finds('0904')).toBe(false);
    expect(finds('0903-999')).toBe(false);
    // a sign alone is no phone and narrows to nobody
    expect(finds('.')).toBe(false);
    // the short name is found, with its marks off; a person without one has none to find
    const nicknamed = { ...driver, shortName: 'Biệt Danh' };
    expect(matches(nicknamed, { ...none, q: 'biet danh' }, shown)).toBe(true);
    expect(finds('biet danh')).toBe(false);
    expect(wordsShown({ ...driver, shortName: undefined }, shown)[1]).toBe('');
  });

  it('The filters hold together, a person who left shows only with the filter, and a choice is the option’s key', () => {
    const driver = named('Võ Thanh Tùng');
    const left = named('Hoàng Gia Huy');
    const delivery = DEMO_STAFF_SETUP.departments[2].id;
    const trainee = DEMO_STAFF_SETUP.positions[2].id;
    const test = (person: typeof driver, narrowed: Partial<typeof none>) =>
      matches(person, { ...none, ...narrowed }, shown);

    expect(test(driver, { department: delivery })).toBe(true);
    expect(test(driver, { department: delivery, position: trainee })).toBe(false);
    expect(test(driver, { position: trainee })).toBe(false);
    expect(test(driver, { values: { contract: ['permanent'] } })).toBe(true);
    expect(test(driver, { values: { contract: ['probation'] } })).toBe(false);
    expect(test(left, {})).toBe(false);
    expect(test(left, { status: 'all' })).toBe(true);
    expect(test(left, { status: 'inactive' })).toBe(true);
    expect(test(driver, { status: 'inactive' })).toBe(false);
    expect(test(driver, { status: 'all' })).toBe(true);
    // a person in no department is in no department's filter
    expect(test(named('Bùi Ngọc Anh'), { department: delivery })).toBe(false);
  });
});

describe('the staff list’s order, values and formulas', () => {
  const sorted = (criteria: Partial<Criteria>, people = DEMO_EMPLOYEES) =>
    ordered(people, { ...none, status: 'all', ...criteria }, shown).map((person) => person.name);
  const person = (name: string, extra: Partial<(typeof DEMO_EMPLOYEES)[number]> = {}) => ({
    ...DEMO_EMPLOYEES[0],
    id: name,
    name,
    archived: false,
    ...extra,
  });

  it('Names sort A to Z and Z to A in Vietnamese order, equal names keep the code order, and people who left stay last under all', () => {
    const people = [
      person('Đặng An'),
      person('Dương Bình'),
      person('Lê Chi'),
      person('Lê Chi', { id: 'second' }),
      person('Ân Hà', { archived: true }),
    ];
    const up = { sort: { by: 'name' as const, down: false } };
    const down = { sort: { by: 'name' as const, down: true } };
    expect(sorted(up, people)).toEqual(['Dương Bình', 'Đặng An', 'Lê Chi', 'Lê Chi', 'Ân Hà']);
    expect(sorted(down, people)).toEqual(['Lê Chi', 'Lê Chi', 'Đặng An', 'Dương Bình', 'Ân Hà']);
    expect(ordered(people, { ...none, status: 'all', ...up }, shown).map((one) => one.id)).toEqual([
      'Dương Bình',
      'Đặng An',
      'Lê Chi',
      'second',
      'Ân Hà',
    ]);
  });

  it('puts a person not named yet after everybody who has a name, in code order: with no sort, with the name’s sort both ways, and within a department under the department’s sort', () => {
    const kho = DEMO_STAFF_SETUP.departments[0];
    const link = { id: kho.id, name: kho.name };
    const people = [
      person('USR-0007', { code: 'USR-0007' }),
      person('Trần Thị Bình'),
      person('USR-0005', { code: 'USR-0005' }),
      person('Phạm Quốc Huy'),
    ];
    expect(sorted({}, people)).toEqual(['Trần Thị Bình', 'Phạm Quốc Huy', 'USR-0005', 'USR-0007']);
    for (const down of [false, true]) {
      expect(sorted({ sort: { by: 'name', down } }, people).slice(-2)).toEqual([
        'USR-0005',
        'USR-0007',
      ]);
    }
    const inKho = people.map((one) => ({ ...one, department: link }));
    expect(sorted({ sort: { by: 'unit', down: false } }, inKho)).toEqual([
      'Trần Thị Bình',
      'Phạm Quốc Huy',
      'USR-0005',
      'USR-0007',
    ]);
  });

  it('With no sort the list is in given-name order, Vietnamese letters in their place, ties by full name then code, and the locked last under all', () => {
    const six = [
      person('Nguyễn Văn Chí'),
      person('Trần Thị Bình'),
      person('Phạm Quốc Huy'),
      person('Hồ Ngọc Lan'),
      person('Lê Bảo Gia'),
      person('Đỗ Thanh Tâm'),
    ];
    expect(sorted({ status: 'active' }, six)).toEqual([
      'Trần Thị Bình',
      'Nguyễn Văn Chí',
      'Lê Bảo Gia',
      'Phạm Quốc Huy',
      'Hồ Ngọc Lan',
      'Đỗ Thanh Tâm',
    ]);
    // Đ after D; a one-word name is its own given name; extra spaces do not count
    expect(
      sorted({ status: 'active' }, [
        person('Lê Đạt'),
        person('Võ Dũng'),
        person('  Bảo  '),
        person('Ngô Đức'),
      ]),
    ).toEqual(['  Bảo  ', 'Võ Dũng', 'Lê Đạt', 'Ngô Đức']);
    // a tie on the given name: the full name, then the code
    const tied = [
      person('Trần Thị Lan', { id: 'c', code: 'NV9' }),
      person('Hồ Ngọc Lan', { id: 'b2', code: 'NV2' }),
      person('Hồ Ngọc Lan', { id: 'b1', code: 'NV1' }),
    ];
    expect(ordered(tied, { ...none, status: 'active' }, shown).map((one) => one.id)).toEqual([
      'b1',
      'b2',
      'c',
    ]);
    // under "all" the people who left stay last, each group in the same order
    expect(
      sorted({ status: 'all' }, [
        person('Lê Bảo Gia', { archived: true }),
        person('Đỗ Thanh Tâm'),
        person('Trần Thị Bình'),
        person('Phạm Quốc Huy', { archived: true }),
      ]),
    ).toEqual(['Trần Thị Bình', 'Đỗ Thanh Tâm', 'Lê Bảo Gia', 'Phạm Quốc Huy']);
    // a chosen sort wins: the name column is the full name as written, family name first
    expect(sorted({ sort: { by: 'name', down: false } }, six)).toEqual([
      'Đỗ Thanh Tâm',
      'Hồ Ngọc Lan',
      'Lê Bảo Gia',
      'Nguyễn Văn Chí',
      'Phạm Quốc Huy',
      'Trần Thị Bình',
    ]);
  });

  it('Department then position, with a blank last both ways', () => {
    const [warehouse, office] = DEMO_STAFF_SETUP.departments;
    const [manager, staff] = DEMO_STAFF_SETUP.positions;
    const at = (
      name: string,
      department: typeof warehouse | null,
      position: typeof manager | null,
    ) =>
      person(name, {
        department: department && { id: department.id, name: department.name },
        position: position && { id: position.id, name: position.name },
      });
    const people = [
      at('d', null, null),
      at('c', office, staff),
      at('b', warehouse, null),
      at('a', warehouse, manager),
      at('e', null, null),
    ];
    // two people with nothing to sort by fall to the given-name order (here the names' order)
    expect(sorted({ sort: { by: 'unit', down: false } }, people)).toEqual([
      'a',
      'b',
      'c',
      'd',
      'e',
    ]);
    expect(sorted({ sort: { by: 'unit', down: true } }, people)).toEqual(['c', 'a', 'b', 'd', 'e']);
    // two people in one unit, given in reverse given-name order: the tie falls to the given-name order, both ways
    const tied = [at('Lê Văn Tâm', warehouse, null), at('Trần Thị An', warehouse, null)];
    expect(sorted({ sort: { by: 'unit', down: false } }, tied)).toEqual([
      'Trần Thị An',
      'Lê Văn Tâm',
    ]);
    expect(sorted({ sort: { by: 'unit', down: true } }, tied)).toEqual([
      'Trần Thị An',
      'Lê Văn Tâm',
    ]);
  });

  it('The address keeps the sort, each chosen value, the blank and the formula, and drops what the page cannot show', () => {
    const set: Criteria = {
      ...none,
      sort: { by: 'unit', down: true },
      values: { contract: ['probation', BLANK] },
      formulas: { started: '>=01/01/2024' },
    };
    const written = paramsOf(set).toString();
    expect(stateIn(paramsOf(set))).toEqual({
      f: { contract: ['probation', '~'] },
      c: { started: '>=01/01/2024' },
      o: '-unit',
    });
    expect(criteriaOf(new URLSearchParams(written))).toEqual(set);
    for (const bad of ['nonsense', 'constructor'])
      expect(criteriaOf(new URLSearchParams({ f: encodeState({ o: bad }) })).sort).toBeNull();
    const kept = known(
      {
        ...none,
        values: { contract: ['gone', 'permanent', BLANK], other: ['x'], plate: ['51C'] },
        formulas: { started: '>>1', contract: '>1', gone: '>1' },
      },
      DEMO_STAFF_SETUP,
      shown.columns,
    );
    expect(kept.values).toEqual({ contract: ['permanent', BLANK] });
    expect(kept.formulas).toEqual({});
  });

  it('A filter on a field the company has stays whether or not the list shows it, and one on a field it has not is dropped', () => {
    const all = DEMO_STAFF_SETUP.customFields ?? [];
    const kept = known(
      {
        ...none,
        values: { plate: ['51C'], gone: ['x'] },
        formulas: { dependants: '>1', nowhere: '>1' },
      },
      DEMO_STAFF_SETUP,
      all,
    );
    expect(kept.values).toEqual({ plate: ['51C'] });
    expect(kept.formulas).toEqual({ dependants: '>1' });
  });

  it('The search reads what every column drawn says besides the facts it always reads', () => {
    const driver = named('Võ Thanh Tùng');
    const more = { ...shown, drawn: [{ words: () => ['first words', 'and more'] }] };
    expect(wordsShown(driver, more)).toEqual([
      driver.name,
      driver.shortName,
      driver.code,
      'Giao hàng',
      'Nhân viên',
      driver.extra.phone,
      'first words',
      'and more',
    ]);
    expect(matches(driver, { ...none, q: 'and more' }, more)).toBe(true);
    expect(matches(driver, { ...none, q: 'and more' }, { ...more, drawn: [] })).toBe(false);
  });

  it('A value filter keeps the rows whose value is chosen, and the empty ones under the blank', () => {
    const driver = named('Võ Thanh Tùng');
    const none$ = { ...driver, extra: { ...driver.extra, contract: undefined } };
    const test = (one: typeof driver, chosen: string[]) =>
      matches(one, { ...none, values: { contract: chosen } }, shown);
    expect(test(driver, ['permanent', 'probation'])).toBe(true);
    expect(test(driver, ['probation'])).toBe(false);
    expect(test(driver, [BLANK])).toBe(false);
    expect(test(none$, [BLANK])).toBe(true);
    expect(test(none$, ['permanent'])).toBe(false);
  });

  it('The address skips an empty chosen value and a blank formula, reads a repeated value once, and a filter with nothing chosen or for a column not shown narrows nothing', () => {
    const set: Criteria = {
      ...none,
      values: { contract: ['', 'probation'] },
      formulas: { started: '  ', contract: '>1' },
    };
    expect(stateIn(paramsOf(set))).toEqual({
      f: { contract: ['probation'] },
      c: { contract: '>1' },
    });
    const twice = encodeState({ f: { contract: ['probation', 'probation'] } });
    expect(criteriaOf(new URLSearchParams({ f: twice })).values).toEqual({
      contract: ['probation'],
    });
    const driver = named('Võ Thanh Tùng');
    expect(matches(driver, { ...none, values: { contract: [] } }, shown)).toBe(true);
    expect(matches(driver, { ...none, formulas: { nothere: '>1' } }, shown)).toBe(true);
  });

  it('A column’s value list: a choice’s options in the setup’s order, a text’s distinct values in Vietnamese order, and whether anyone’s cell is empty', () => {
    const [contract, , plate] = DEMO_STAFF_SETUP.customFields ?? [];
    expect(valueOptions(contract, DEMO_EMPLOYEES, 'en')).toEqual({
      options: [
        { value: 'probation', label: 'Probation' },
        { value: 'permanent', label: 'Permanent' },
      ],
      blank: true,
    });
    const texts = ['Đ1', 'D2', ' D2 ', 'A3', ''].map((value) => ({
      ...DEMO_EMPLOYEES[0],
      extra: { plate: value },
    }));
    expect(valueOptions(plate, texts, 'en')).toEqual({
      options: ['A3', 'D2', 'Đ1'].map((value) => ({ value, label: value })),
      blank: true,
    });
    expect(valueOptions(plate, texts.slice(0, 2), 'en').blank).toBe(false);
  });

  it('A formula filter keeps the rows whose date passes, and an empty or unreal date counts as empty', () => {
    const driver = named('Võ Thanh Tùng');
    const test = (formula: string, started: unknown = '2023-08-21') =>
      matches(
        { ...driver, extra: { ...driver.extra, started } },
        { ...none, formulas: { started: formula } },
        shown,
      );
    expect(test('>=01/01/2023 và <01/01/2024')).toBe(true);
    expect(test('>=01/01/2024')).toBe(false);
    expect(test('<>01/01/2024', null)).toBe(true);
    expect(test('>01/01/2000', null)).toBe(false);
    expect(test('=', null)).toBe(true);
    expect(test('<>', null)).toBe(false);
    expect(test('=', 'garbage')).toBe(true);
    // a bad formula narrows nothing
    expect(test('>>>')).toBe(true);
  });
});

describe('a field’s name inside a sentence', () => {
  it('Only the first letter is lowered, and not at all when the first word is an acronym', () => {
    expect(lowerFirst('Bằng lái xe', 'vi')).toBe('bằng lái xe');
    expect(lowerFirst('Loại GPLX', 'vi')).toBe('loại GPLX');
    expect(lowerFirst('CCCD', 'vi')).toBe('CCCD');
    expect(lowerFirst('GPLX hạng', 'vi')).toBe('GPLX hạng');
    expect(lowerFirst('A', 'en')).toBe('a');
    expect(lowerFirst('', 'en')).toBe('');
  });
});

describe('the staff list on a phone: none, counts and groups', () => {
  const test = (person: Employee, narrowed: Partial<typeof none>) =>
    matches(person, { ...none, ...narrowed }, shown);

  it('A none department or position keeps the people with none and those whose unit was removed from the setup, and the address keeps it', () => {
    const removed = { ...named('Lê Minh Châu'), department: { id: 'gone', name: 'Cũ' } };
    expect(test(named('Bùi Ngọc Anh'), { department: BLANK })).toBe(true);
    expect(test(removed, { department: BLANK })).toBe(true);
    expect(test(named('Lê Minh Châu'), { department: BLANK })).toBe(false);
    expect(test(named('Bùi Ngọc Anh'), { position: BLANK })).toBe(true);
    expect(test(named('Lê Minh Châu'), { position: BLANK })).toBe(false);
    const set = criteriaOf(new URLSearchParams({ f: encodeState({ d: BLANK, p: BLANK }) }));
    expect(set).toMatchObject({ department: BLANK, position: BLANK });
    expect(known(set, DEMO_STAFF_SETUP, shown.columns)).toMatchObject({
      department: BLANK,
      position: BLANK,
    });
    expect(stateIn(paramsOf(set))).toEqual({ d: '~', p: '~' });
  });

  it('"None" is offered where someone has no department or position, or one since removed from the setup', () => {
    const everyone = DEMO_EMPLOYEES.filter((person) => !person.archived);
    expect(lacksUnit(everyone, shown, 'department')).toBe(true);
    expect(lacksUnit(everyone, shown, 'position')).toBe(true);
    const placed = everyone.filter((person) => person.department && person.position);
    expect(lacksUnit(placed, shown, 'department')).toBe(false);
    expect(lacksUnit(placed, shown, 'position')).toBe(false);
    const removed = { ...placed[0], department: { id: 'gone', name: 'Cũ' } };
    expect(lacksUnit([removed], shown, 'department')).toBe(true);
    expect(lacksUnit([removed], shown, 'position')).toBe(false);
  });
});
