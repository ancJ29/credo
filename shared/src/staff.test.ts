import { describe, expect, it } from 'vitest';
import {
  addEmployeeRequestSchema,
  assignColourSlot,
  colourSlotOfName,
  colourSlotSchema,
  savedColourSlots,
  withColourSlots,
  changeCodeRequestSchema,
  clientStaffSetupReplySchema,
  byCode,
  employeeCodeIsValid,
  baseSetup,
  withoutBase,
  avatarLetters,
  givenName,
  employeeSchema,
  keptPerson,
  DELETED_KEY,
  isDeleted,
  keptSetupParts,
  LICENCE_CLASSES,
  personalOf,
  personalSchema,
  personFor,
  shortNameSchema,
  normaliseEmployeeCode,
  PASSWORD_CHECKS,
  passwordIsValid,
  saveEmployeeRequestSchema,
  namesHeldTwice,
  saveStaffSetupRequestSchema,
  setPasswordRequestSchema,
  setRootPasswordRequestSchema,
  isMarked,
  staffConfig,
  staffCopySchema,
  staffSetupSchema,
  staffSwitchesOf,
  storedEmployee,
  storedEmployeeSchema,
  storedStaffSetup,
  storedStaffSetupSchema,
  withSwitches,
} from './staff';
import { SWITCHES, type StaffSwitches, staffSwitchesSchema } from './fields';
import { PERMISSIONS } from './permissions';
import { copyQuerySchema, copyRoute } from './wire';

const OFF = {
  personalPhone: false,
  avatar: false,
  email: false,
  qr: false,
  passkey: false,
  shortName: false,
  idCard: false,
  licence: false,
  startDate: false,
  birthDate: false,
  address: false,
};
/** The switches a setup that says nothing reads as: every one off but the email, QR and passkey sign-ins. */
const DEFAULTS = { ...OFF, email: true, qr: true, passkey: true };
const ID = '7f0c9a52-5b2e-4a39-9d5f-0c6a8e1b2d34';
const person = {
  id: ID,
  code: 'EMP-0001',
  name: 'Lan',
  department: null,
  position: null,
};

describe('staff', () => {
  it('A code is 2 to 20 of the letters A to Z, digits and hyphens, unique in the company in any case, among people who left too, and is the person’s sign-in name; a code already taken is refused, and its holder is unchanged', () => {
    for (const good of ['EMP-0001', 'ab', 'a-1', 'A'.repeat(20), ' emp-7 ']) {
      expect(employeeCodeIsValid(good), good).toBe(true);
    }
    for (const bad of ['', 'A', 'A'.repeat(21), 'EMP 1', 'EMP_1', 'EMP.1', 'Đức']) {
      expect(employeeCodeIsValid(bad), bad).toBe(false);
    }
    // in any case is one code, kept in capitals
    expect(normaliseEmployeeCode(' emp-0001 ')).toBe('EMP-0001');
    expect(
      addEmployeeRequestSchema.safeParse({ name: 'x', code: 'emp-1', extra: {} }).success,
    ).toBe(true);
    expect(addEmployeeRequestSchema.safeParse({ name: 'x', code: 'e', extra: {} }).success).toBe(
      false,
    );
  });

  it('A code left empty is the next number: an add may leave the code out, and a code sent is still checked', () => {
    expect(addEmployeeRequestSchema.safeParse({ name: 'x', extra: {} }).success).toBe(true);
    expect(addEmployeeRequestSchema.parse({ name: 'x', extra: {} })).not.toHaveProperty('code');
    expect(addEmployeeRequestSchema.safeParse({ name: 'x', code: '', extra: {} }).success).toBe(
      false,
    );
  });

  it('The root gives a person a password, typed twice or made by the app, of at least 8 characters with a capital, a small letter, a digit and one of `@$!%*?&`', () => {
    expect(passwordIsValid('Abcdef1!')).toBe(true);
    for (const bad of ['Abcde1!', 'abcdef1!', 'ABCDEF1!', 'Abcdefg!', 'Abcdefg1', 'Abcdef1#']) {
      expect(passwordIsValid(bad), bad).toBe(false);
    }
    // any printable character is allowed beside the four it needs, up to 128; no control character
    for (const good of ['Another-1!', 'Two words 1!', 'Mật khẩu 1!', `Aa1!${'x'.repeat(124)}`]) {
      expect(passwordIsValid(good), good).toBe(true);
    }
    for (const bad of [
      'Abcdef1!\n',
      'Abc\tdef1!',
      'Abcdef1!\u0000',
      `Aa1!${'x'.repeat(125)}`,
      // a format character is not printable either: zero width, and the byte order mark
      'Abc\u200Bdef1!',
      '\uFEFFAbcdef1!',
      // a space at either end is invisible where the password is shown
      ' Abcdef1!',
      'Abcdef1! ',
      'Abcdef1!\u00A0',
    ]) {
      expect(passwordIsValid(bad), JSON.stringify(bad)).toBe(false);
    }
    expect(setPasswordRequestSchema.safeParse({ password: 'Abcdef1!' }).success).toBe(true);
    expect(setPasswordRequestSchema.safeParse({ password: null }).success).toBe(true);
    expect(setPasswordRequestSchema.safeParse({ password: 'weak' }).success).toBe(false);
  });

  it('Each of the password’s five rules is met alone by its own character, and a password that meets all five is valid', () => {
    expect(PASSWORD_CHECKS.map(({ key }) => key)).toEqual([
      'length',
      'capital',
      'small',
      'digit',
      'special',
    ]);
    const unmet = (password: string) =>
      PASSWORD_CHECKS.filter(({ met }) => !met(password)).map(({ key }) => key);
    expect(unmet('')).toEqual(['length', 'capital', 'small', 'digit', 'special']);
    expect(unmet('Abcde1!')).toEqual(['length']);
    expect(unmet('abcdef1!')).toEqual(['capital']);
    expect(unmet('ABCDEF1!')).toEqual(['small']);
    expect(unmet('Abcdefg!')).toEqual(['digit']);
    expect(unmet('Abcdefg1')).toEqual(['special']);
    expect(unmet('Abcdef1#')).toEqual(['special']);
    // 8 to 128 characters with no space at an end, all five met: valid, with the guard's own bounds beyond
    for (const good of ['Abcdef1!', 'Two words 1!', `Aa1!${'x'.repeat(124)}`]) {
      expect(unmet(good), good).toEqual([]);
      expect(passwordIsValid(good), good).toBe(true);
    }
    // the five are met and the guard still refuses: past 128, and a space at an end
    for (const bad of [`Aa1!${'x'.repeat(125)}`, ' Abcdef1!', 'Abcdef1! ']) {
      expect(unmet(bad), bad).toEqual([]);
      expect(passwordIsValid(bad), bad).toBe(false);
    }
  });

  it('A root’s password set anew holds a typed one under the rule or none, and the operator’s touch', () => {
    const confirm = {
      token: 't.s',
      response: {
        id: 'a',
        rawId: 'a',
        type: 'public-key',
        response: {},
        clientExtensionResults: {},
      },
    };
    expect(setRootPasswordRequestSchema.safeParse({ password: 'Abcdef1!', confirm }).success).toBe(
      true,
    );
    expect(setRootPasswordRequestSchema.safeParse({ password: null, confirm }).success).toBe(true);
    expect(setRootPasswordRequestSchema.safeParse({ password: 'weak', confirm }).success).toBe(
      false,
    );
    expect(setRootPasswordRequestSchema.safeParse({ password: null }).success).toBe(false);
    expect(
      setRootPasswordRequestSchema.safeParse({ password: null, confirm, more: 1 }).success,
    ).toBe(false);
  });

  it('The staff list is in code order, by one comparison the BFF and the fake share', () => {
    const codes = ['EMP-0010', 'A-1', 'EMP-0002', '10', 'EMP-0001'];
    expect(
      codes
        .map((code) => ({ code }))
        .sort(byCode)
        .map((person) => person.code),
    ).toEqual(['10', 'A-1', 'EMP-0001', 'EMP-0002', 'EMP-0010']);
  });

  it('A person’s id, code, name, email, department and position links, permissions and archive are typed; their phone, second phone, note and the company’s own fields are in `extra`', () => {
    const read = employeeSchema.safeParse({ ...person, extra: { phone: '0901', note: 'n' } }).data;
    expect(read).toEqual({
      ...person,
      permissions: {},
      archived: false,
      extra: { phone: '0901', note: 'n' },
    });
    // a record written before a field existed still parses, each default at the reader
    expect(employeeSchema.safeParse(person).data?.extra).toEqual({});
    // the typed fields are checked, and nothing unknown rides along beside them
    expect(employeeSchema.safeParse({ ...person, phone: '0901' }).success).toBe(false);
    expect(employeeSchema.safeParse({ ...person, name: '  ' }).success).toBe(false);
    expect(employeeSchema.safeParse({ ...person, code: 'x' }).success).toBe(false);
    expect(
      employeeSchema.safeParse({ ...person, department: { id: ID, name: 'Kho' } }).success,
    ).toBe(true);
    expect(
      employeeSchema.safeParse({ ...person, permissions: { 'staff.canFire': true } }).success,
    ).toBe(false);
  });

  it('The root keeps the company’s departments and positions, adding, renaming and removing them; a person names theirs by its id, so a rename follows them, and a removed one shows on them as it was saved', () => {
    const unit = {
      id: ID,
      name: 'Kho',
      colourSlot: 1,
      permissions: { 'staff.canView': true },
      extra: {},
    };
    expect(
      staffSetupSchema.safeParse({ departments: [unit], positions: [], extra: {} }).success,
    ).toBe(true);
    expect(
      staffSetupSchema.safeParse({
        departments: [{ id: ID, name: 'Kho', colourSlot: 1 }],
        positions: [],
      }).data,
    ).toEqual({
      departments: [{ id: ID, name: 'Kho', colourSlot: 1, permissions: {}, extra: {} }],
      positions: [],
      extra: {},
    });
    // a unit saved with no id is new; one with a blank name is refused
    const own = { permissions: {}, extra: {} };
    const save = (departments: unknown[], version = '') =>
      saveStaffSetupRequestSchema.safeParse({
        setup: { departments, positions: [], extra: {} },
        version,
      }).success;
    expect(save([{ name: 'Mới', ...own }])).toBe(true);
    expect(save([{ name: ' ', ...own }])).toBe(false);
    expect(save([{ id: 'not-an-id', name: 'x', ...own }])).toBe(false);
    // a name held twice in one part is refused, trimmed and exact; one part's name may be the other's
    expect(
      save([
        { name: 'Kho', ...own },
        { name: ' Kho ', ...own },
      ]),
    ).toBe(false);
    expect(
      save([
        { name: 'Kho', ...own },
        { name: 'kho', ...own },
      ]),
    ).toBe(true);
    const twice = (positions: unknown[]) =>
      saveStaffSetupRequestSchema.safeParse({
        setup: { departments: [{ name: 'Kho', ...own }], positions, extra: {} },
        version: '',
      });
    expect(twice([{ name: 'Kho', ...own }]).success).toBe(true);
    const refusedTwice = twice([
      { name: 'Xe', ...own },
      { name: 'Xe', ...own },
    ]);
    expect(refusedTwice.error?.issues.map((issue) => issue.path.join('.'))).toEqual([
      'setup.positions.1.name',
    ]);
    expect(namesHeldTwice([{ name: ' ' }, { name: '' }, { name: 'a' }, { name: 'a ' }])).toEqual([
      3,
    ]);
    // a write names what it replaces: a unit with no permissions or `extra`, or a setup with no
    // `extra`, is refused and never erases what is stored
    expect(save([{ name: 'Mới', permissions: {} }])).toBe(false);
    expect(save([{ name: 'Mới', extra: {} }])).toBe(false);
    expect(
      saveStaffSetupRequestSchema.safeParse({
        setup: { departments: [], positions: [] },
        version: '',
      }).success,
    ).toBe(false);
    expect(
      saveEmployeeRequestSchema.safeParse({ version: 'a'.repeat(64), name: 'x' }).success,
    ).toBe(false);
    expect(
      saveEmployeeRequestSchema.safeParse({ version: 'a'.repeat(64), name: 'x', extra: {} })
        .success,
    ).toBe(true);
    expect(addEmployeeRequestSchema.safeParse({ name: 'x', code: 'emp-1' }).success).toBe(false);
    // the version is a tag c-storage sent, or '' for a company that never saved a setup
    expect(save([], 'a'.repeat(64))).toBe(true);
    expect(save([], 'v1')).toBe(false);
    // a person's link holds the id and the name as saved
    expect(
      employeeSchema.safeParse({ ...person, department: { id: ID, name: 'Kho cũ' } }).data
        ?.department,
    ).toEqual({
      id: ID,
      name: 'Kho cũ',
    });
  });

  it('The root chooses which optional fields the company keeps on a person, all off until turned on, and the setup keeps the company’s own fields and its numbering', () => {
    const label = { vi: 'Nhãn', en: 'Label' };
    const own = { key: 'plate', label, kind: 'text' };
    const bare = { departments: [], positions: [], extra: {} };

    // a setup saved before these existed has none, and reads as the defaults
    expect(staffSetupSchema.safeParse(bare).success).toBe(true);
    expect(staffConfig(bare)).toEqual({
      fields: { ...DEFAULTS },
      customFields: [],
      numbering: { prefix: 'EMP-', digits: 4 },
    });
    // a switch left out is off, but the email's, which is on
    const set = {
      ...bare,
      fields: { avatar: true },
      customFields: [own],
      numbering: { prefix: 'NV', digits: 3 },
    };
    expect(staffSetupSchema.safeParse(set).success).toBe(true);
    expect(staffConfig(staffSetupSchema.parse(set))).toEqual({
      fields: { ...DEFAULTS, avatar: true },
      customFields: [{ ...own, options: [], inList: false }],
      numbering: { prefix: 'NV', digits: 3 },
    });
    // a switch the app does not know, a field of no known kind and a repeated key are refused
    expect(staffSetupSchema.safeParse({ ...bare, fields: { fax: true } }).success).toBe(false);
    expect(
      staffSetupSchema.safeParse({ ...bare, customFields: [{ ...own, kind: 'file' }] }).success,
    ).toBe(false);
    expect(staffSetupSchema.safeParse({ ...bare, customFields: [own, own] }).success).toBe(false);
    // a save carries them the same
    const save = (setup: object) =>
      saveStaffSetupRequestSchema.safeParse({ setup, version: '' }).success;
    expect(save(set)).toBe(true);
    expect(save({ ...set, numbering: { prefix: 'nv', digits: 3 } })).toBe(false);
    expect(save({ ...set, customFields: [{ ...own, key: 'note' }] })).toBe(false);
    // a stored setup holding an own field keyed address reads, and a request taking one parses
    // (the route refuses a new such key against the stored list)
    const old = { ...bare, customFields: [{ ...own, key: 'address' }] };
    expect(staffSetupSchema.safeParse(old).success).toBe(true);
    expect(save({ ...set, customFields: [{ ...own, key: 'address' }] })).toBe(true);
  });

  it('The root changes a person’s code: a new code is a valid code over the version read', () => {
    const version = 'a'.repeat(64);

    expect(changeCodeRequestSchema.safeParse({ version, code: 'nv-12' }).success).toBe(true);
    expect(changeCodeRequestSchema.safeParse({ version, code: 'x' }).success).toBe(false);
    expect(changeCodeRequestSchema.safeParse({ version: 'v', code: 'NV-12' }).success).toBe(false);
    expect(changeCodeRequestSchema.safeParse({ code: 'NV-12' }).success).toBe(false);
  });

  it('A setup save keeps each optional part it leaves out, and replaces each it sends', () => {
    const bare = { departments: [], positions: [], extra: {} };
    const stored = {
      departments: [],
      positions: [],
      fields: { personalPhone: true, avatar: false },
      numbering: { prefix: 'NV', digits: 3 },
      extra: {},
    };

    const kept = {
      personalPhone: true,
      avatar: false,
      shortName: false,
      idCard: false,
      licence: false,
      birthDate: false,
      startDate: false,
      address: false,
    };
    expect(keptSetupParts({ departments: [], positions: [], extra: {} }, stored)).toEqual({
      fields: kept,
      numbering: stored.numbering,
    });
    // nothing sent and nothing stored is nothing; an own field stored is kept
    expect(keptSetupParts({ departments: [], positions: [], extra: {} }, bare)).toEqual({});
    const own = {
      key: 'plate',
      label: { vi: 'Biển', en: 'Plate' },
      kind: 'text',
      options: [],
      inList: false,
    };
    expect(
      keptSetupParts({ departments: [], positions: [], extra: {} }, {
        ...bare,
        customFields: [own],
      } as never),
    ).toEqual({ customFields: [own] });
    expect(
      keptSetupParts(
        {
          departments: [],
          positions: [],
          fields: { personalPhone: false, avatar: true },
          customFields: [],
          numbering: { prefix: 'X-', digits: 2 },
          extra: {},
        },
        stored,
      ),
    ).toEqual({
      // credo's switches stay as stored whatever the save sends
      fields: kept,
      customFields: [],
      numbering: { prefix: 'X-', digits: 2 },
    });
  });

  it('The root’s save keeps credo’s switches and the stored sign-ins whatever it sends, and a setup without fields stays without', () => {
    const sent = {
      departments: [],
      positions: [],
      fields: { personalPhone: true, avatar: true, address: true, passkey: false },
      extra: {},
    };
    const bare = { departments: [], positions: [], extra: {} };
    // a company with no stored fields: the switches are written off, the sign-in kept
    expect(keptSetupParts(sent, bare).fields).toEqual({
      personalPhone: false,
      avatar: false,
      shortName: false,
      idCard: false,
      licence: false,
      birthDate: false,
      startDate: false,
      address: false,
    });
    // stored sign-ins stay as stored whatever is sent
    const stored = {
      ...bare,
      fields: { personalPhone: false, avatar: false, email: true, qr: false },
    };
    expect(
      keptSetupParts({ ...sent, fields: { ...sent.fields, email: false, qr: true } }, stored)
        .fields,
    ).toMatchObject({
      email: true,
      qr: false,
    });
    expect(keptSetupParts(sent, stored).fields).not.toHaveProperty('passkey');
    expect(keptSetupParts({ ...bare, fields: undefined }, bare)).toEqual({});
  });

  it('A stored setup’s `photo` reads as `avatar`, and the setup is served with credo’s switches over its own', () => {
    const stored = staffSetupSchema.parse({
      departments: [],
      positions: [],
      fields: { personalPhone: true, photo: true, address: true },
      extra: {},
    });
    expect(stored.fields).toEqual({ personalPhone: true, avatar: true, address: true });
    // both written: `avatar` wins
    expect(
      staffSetupSchema.parse({
        departments: [],
        positions: [],
        fields: { photo: true, avatar: false },
        extra: {},
      }).fields?.avatar,
    ).toBe(false);
    // no record: the setup's own, whole
    const own = staffSwitchesOf(null, stored);
    expect(own).toEqual({
      avatar: true,
      personalPhone: true,
      shortName: false,
      idCard: false,
      licence: false,
      birthDate: false,
      startDate: false,
      address: true,
    });
    expect(staffSwitchesOf(null, { departments: [], positions: [], extra: {} })).toEqual({
      avatar: false,
      personalPhone: false,
      shortName: false,
      idCard: false,
      licence: false,
      birthDate: false,
      startDate: false,
      address: false,
    });
    // a record: the record
    const record = { ...own, avatar: false, address: false };
    expect(staffSwitchesOf(record, stored)).toBe(record);
    expect(staffSwitchesSchema.parse({})).toEqual({
      avatar: false,
      personalPhone: false,
      shortName: false,
      idCard: false,
      licence: false,
      birthDate: false,
      startDate: false,
      address: false,
    });
    expect(staffSwitchesSchema.safeParse({ avatar: true, fax: true }).success).toBe(false);
    const served = withSwitches(stored, record);
    expect(served.fields).toEqual({ ...record });
    expect(withSwitches({ departments: [], positions: [], extra: {} }, record).fields).toEqual(
      record,
    );
    // the list is the one the schema holds
    expect([...SWITCHES].sort()).toEqual(Object.keys(record).sort());
  });

  it('C: A person’s email is optional and kept as a sign-in name is, and the company’s switch for the email sign-in is on until turned off, the QR code’s on until turned off', () => {
    expect(employeeSchema.parse(person).email).toBeUndefined();
    expect(employeeSchema.parse({ ...person, email: null }).email).toBeNull();
    expect(employeeSchema.parse({ ...person, email: '  Lan@Minh-Phat.Example ' }).email).toBe(
      'lan@minh-phat.example',
    );
    expect(employeeSchema.safeParse({ ...person, email: 'not an email' }).success).toBe(false);
    expect(
      staffSetupSchema.safeParse({
        departments: [],
        positions: [],
        fields: { email: true, qr: true },
        extra: {},
      }).success,
    ).toBe(true);
    expect(
      staffConfig({ fields: { personalPhone: true, avatar: false, qr: true } }).fields,
    ).toEqual({ ...DEFAULTS, personalPhone: true, qr: true });
    // the QR sign-in starts on where the switch was never set, and a saved `false` keeps it off
    expect(staffConfig({}).fields.qr).toBe(true);
    expect(staffConfig({ fields: { personalPhone: true, avatar: false } }).fields.qr).toBe(true);
    expect(
      staffConfig({ fields: { personalPhone: false, avatar: false, qr: false } }).fields.qr,
    ).toBe(false);
    // the email sign-in starts on where the switch was never set, and a saved `false` keeps it off
    expect(staffConfig({}).fields.email).toBe(true);
    expect(staffConfig({ fields: { personalPhone: true, avatar: false } }).fields.email).toBe(true);
    expect(
      staffConfig({ fields: { personalPhone: false, avatar: false, email: false } }).fields.email,
    ).toBe(false);
    expect(
      staffConfig({ fields: { personalPhone: false, avatar: false, email: true } }).fields.email,
    ).toBe(true);
    // the passkey sign-in starts on where the switch was never set, and a saved `false` keeps it off
    expect(staffConfig({}).fields.passkey).toBe(true);
    expect(staffConfig({ fields: { personalPhone: true, avatar: false } }).fields.passkey).toBe(
      true,
    );
    expect(
      staffConfig({ fields: { personalPhone: false, avatar: false, passkey: false } }).fields
        .passkey,
    ).toBe(false);
    expect(
      staffSetupSchema.safeParse({
        departments: [],
        positions: [],
        fields: { passkey: true },
        extra: {},
      }).success,
    ).toBe(true);
    // the start date, the birth date and the address are switches the same way
    expect(
      staffConfig({ fields: { personalPhone: false, avatar: false, startDate: true } }).fields,
    ).toEqual({
      ...DEFAULTS,
      startDate: true,
    });
    expect(
      staffSetupSchema.safeParse({
        departments: [],
        positions: [],
        extra: {},
        fields: { birthDate: true, address: true },
      }).success,
    ).toBe(true);
  });
});

describe('what credo’s operator reads of a client’s staff setup', () => {
  const doc = { setup: { departments: [], positions: [], extra: {} }, version: 'v1' };

  it('holds the setup with its version and the people in each unit as counts, never a person', () => {
    const people = { departments: { d1: 2 }, positions: { p1: 0 } };
    expect(clientStaffSetupReplySchema.parse({ ...doc, people }).people).toEqual(people);
    for (const bad of [
      { ...doc },
      { ...doc, people: { departments: { d1: -1 }, positions: {} } },
      { ...doc, people: { departments: { d1: 1.5 }, positions: {} } },
      { ...doc, people: { departments: {}, positions: {}, names: [] } },
    ])
      expect(clientStaffSetupReplySchema.safeParse(bad).success).toBe(false);
  });
});

describe('the staff copy', () => {
  const version = 'a'.repeat(64);
  const setup = { departments: [], positions: [], extra: {} };
  const doc = {
    employee: person,
    version: 'b'.repeat(64),
    signIn: { name: 'EMP-0001', ready: false },
  };

  it('is asked at one route, with a version or none, and a version that is no tag is refused', () => {
    expect(copyRoute('staff')).toBe('/api/copies/staff');
    expect(copyQuerySchema.safeParse({}).success).toBe(true);
    expect(copyQuerySchema.safeParse({ version }).success).toBe(true);
    expect(copyQuerySchema.safeParse({ version: 'A'.repeat(64) }).success).toBe(false);
    expect(copyQuerySchema.safeParse({ version, other: 1 }).success).toBe(false);
  });

  it('parses both answers: no change with nothing more, and the whole with its data', () => {
    expect(staffCopySchema.safeParse({ changed: false, version }).success).toBe(true);
    expect(
      staffCopySchema.safeParse({ changed: true, version, data: { setup, people: [doc] } }).success,
    ).toBe(true);
  });

  it('refuses a no-change answer that carries data, and a whole one without it', () => {
    expect(
      staffCopySchema.safeParse({ changed: false, version, data: { setup, people: [] } }).success,
    ).toBe(false);
    expect(staffCopySchema.safeParse({ changed: true, version }).success).toBe(false);
    expect(
      staffCopySchema.safeParse({ changed: true, version, data: { setup, people: [{}] } }).success,
    ).toBe(false);
  });
});

describe('a person’s short name and personal information', () => {
  const full = {
    ...person,
    permissions: {},
    archived: false,
    shortName: 'Lan',
    personal: {
      idCard: '000123456789',
      licence: { number: 'B200123', class: 'B2', expires: '2030-05-01' },
      birthDate: '1990-02-03',
      startDate: '2024-01-02',
      address: '12 Lê Lợi',
    },
    extra: { phone: '0901', personalPhone: '0902', note: 'n' },
  } as const;
  const setupWith = (on: Partial<StaffSwitches>) => ({
    departments: [],
    positions: [],
    extra: {},
    fields: { ...staffSwitchesSchema.parse({}), ...on },
  });
  const ALL = Object.fromEntries(SWITCHES.map((key) => [key, true])) as StaffSwitches;
  const PERSONAL_ITEMS = ['idCard', 'licence', 'birthDate', 'startDate', 'address'] as const;

  it('keeps a short name of 1 to 20 characters, trimmed, and typed personal items: a 12-digit ID card, a licence, two days and an address', () => {
    expect(shortNameSchema.parse('  Hùng T.  ')).toBe('Hùng T.');
    for (const bad of ['', '   ', 'x'.repeat(21)])
      expect(shortNameSchema.safeParse(bad).success).toBe(false);
    expect(personalSchema.safeParse(full.personal).success).toBe(true);
    expect(personalSchema.safeParse({}).success).toBe(true);
    // a licence with no end, as a class A1 licence has none
    expect(personalSchema.safeParse({ licence: { class: 'A1' } }).success).toBe(true);
    for (const bad of [
      { idCard: '00012345678' },
      { idCard: '0001234567890' },
      { idCard: '00012345678a' },
      { licence: { number: 'x'.repeat(21) } },
      { licence: { number: 'a b' } },
      { licence: { class: 'Z' } },
      { licence: { expires: '2030-02-30' } },
      { birthDate: '03/02/1990' },
      { startDate: '2024-13-01' },
      { address: '' },
      { address: 'x'.repeat(501) },
      { passport: '1' },
    ]) {
      expect(personalSchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
    expect(employeeSchema.safeParse(full).success).toBe(true);
    expect(employeeSchema.safeParse({ ...full, shortName: '' }).success).toBe(false);
    expect(employeeSchema.safeParse({ ...person, extra: {} }).success).toBe(true);
    // the classes: the 2025 law's fifteen, then the older ones
    expect(LICENCE_CLASSES.slice(0, 15)).toEqual([
      'A1',
      'A',
      'B1',
      'B',
      'C1',
      'C',
      'D1',
      'D2',
      'D',
      'BE',
      'C1E',
      'CE',
      'D1E',
      'D2E',
      'DE',
    ]);
    expect(LICENCE_CLASSES.slice(15)).toEqual([
      'A2',
      'A3',
      'A4',
      'B2',
      'E',
      'FB2',
      'FC',
      'FD',
      'FE',
    ]);
  });

  it('is added and saved with both: a save may empty the short name with null, and an add may not', () => {
    const add = { name: 'Lan', extra: {}, shortName: 'Lan', personal: full.personal };
    expect(addEmployeeRequestSchema.safeParse(add).success).toBe(true);
    expect(addEmployeeRequestSchema.safeParse({ ...add, shortName: null }).success).toBe(false);
    const save = { version: 'a'.repeat(64), name: 'Lan', extra: {}, shortName: null, personal: {} };
    expect(saveEmployeeRequestSchema.safeParse(save).success).toBe(true);
    expect(saveEmployeeRequestSchema.safeParse({ ...save, shortName: 'Lan' }).success).toBe(true);
    expect(
      saveEmployeeRequestSchema.safeParse({ ...save, personal: { idCard: '1' } }).success,
    ).toBe(false);
    // an item a save empties is sent null
    expect(
      saveEmployeeRequestSchema.safeParse({ ...save, personal: { idCard: null, licence: null } })
        .success,
    ).toBe(true);
    // both are optional: an older caller sends neither
    const { shortName: _s, personal: _p, ...older } = save;
    expect(saveEmployeeRequestSchema.safeParse(older).success).toBe(true);
  });

  it('reads an old record’s birth date, start date and address from `extra`, and a value in `personal` wins', () => {
    const old = { extra: { birthDate: '1990-02-03', startDate: '2024-01-02', address: 'Cũ' } };
    expect(personalOf(old)).toEqual({
      birthDate: '1990-02-03',
      startDate: '2024-01-02',
      address: 'Cũ',
    });
    expect(personalOf({ ...old, personal: { address: 'Mới', idCard: '000123456789' } })).toEqual({
      birthDate: '1990-02-03',
      startDate: '2024-01-02',
      address: 'Mới',
      idCard: '000123456789',
    });
    // a value that is no day, no text or empty is not read, and none is nothing
    expect(personalOf({ extra: { birthDate: '03/02/1990', startDate: 5, address: '' } })).toEqual(
      {},
    );
    expect(personalOf({ extra: {} })).toEqual({});
  });

  it('sends a viewer a person by what the company keeps and what the viewer may see: every viewer, every switch, every item', () => {
    // the short name follows its switch alone, for who sees personal information or not
    for (const sees of [true, false]) {
      expect(personFor(full, { setup: setupWith({ shortName: true }), sees }).shortName).toBe(
        'Lan',
      );
      expect(personFor(full, { setup: setupWith({}), sees })).not.toHaveProperty('shortName');
    }
    // who does not see: no personal part, whatever is switched on
    const blind = personFor(full, { setup: setupWith(ALL), sees: false });
    expect(blind).not.toHaveProperty('personal');
    expect(JSON.stringify(blind)).not.toMatch(/000123456789|B200123|1990|2024|Lê Lợi|2030/);
    // who sees: each item only while it is switched on, none of the others
    for (const item of PERSONAL_ITEMS) {
      const sent = personFor(full, { setup: setupWith({ [item]: true }), sees: true });
      expect(sent.personal, item).toEqual({ [item]: full.personal[item] });
    }
    expect(personFor(full, { setup: setupWith(ALL), sees: true }).personal).toEqual(full.personal);
    // every item off: no personal part at all, to who sees it too
    expect(personFor(full, { setup: setupWith({}), sees: true })).not.toHaveProperty('personal');
    // a person with nothing kept has none to send
    expect(
      personFor(
        { ...person, permissions: {}, archived: false, extra: {} },
        {
          setup: setupWith(ALL),
          sees: true,
        },
      ),
    ).not.toHaveProperty('personal');
    // the rest of the person is as stored
    expect(blind).toMatchObject({ id: ID, code: 'EMP-0001', name: 'Lan', archived: false });
  });

  it('sends the second phone only while it is on, and never the old personal keys in `extra`', () => {
    const old = {
      ...person,
      permissions: {},
      archived: false,
      extra: {
        phone: '1',
        personalPhone: '2',
        birthDate: '1990-02-03',
        startDate: '2024-01-02',
        address: 'a',
      },
    };
    const on = personFor(old, { setup: setupWith({ personalPhone: true }), sees: true });
    expect(on.extra).toEqual({ phone: '1', personalPhone: '2' });
    const off = personFor(old, { setup: setupWith({}), sees: true });
    expect(off.extra).toEqual({ phone: '1' });
    // an old record's dates and address go out in `personal` where they are on and seen
    expect(personFor(old, { setup: setupWith(ALL), sees: true }).personal).toEqual({
      birthDate: '1990-02-03',
      startDate: '2024-01-02',
      address: 'a',
    });
    expect(personFor(old, { setup: setupWith(ALL), sees: false })).not.toHaveProperty('personal');
  });

  it('keeps an own field keyed like a personal item as the company’s own, for every viewer and through every save', () => {
    const label = { vi: 'Nhãn', en: 'Label' };
    const held = [
      { key: 'address', label, kind: 'text' as const, options: [], inList: false },
      { key: 'birthDate', label, kind: 'number' as const, options: [], inList: false },
    ];
    const setup = { ...setupWith(ALL), customFields: held };
    const old = {
      ...person,
      permissions: {},
      archived: false,
      personal: { address: 'Cá nhân' },
      extra: { address: 'Của công ty', birthDate: 7, startDate: '2024-01-02' },
    };
    // a key an own field holds is not read as the personal item
    expect(personalOf(old, held)).toEqual({ address: 'Cá nhân', startDate: '2024-01-02' });
    expect(personalOf({ extra: { address: 'x', birthDate: '1990-02-03' } }, held)).toEqual({});
    for (const sees of [true, false]) {
      const sent = personFor(old, { setup, sees });
      // both go out in `extra` as stored; the unheld start date leaves it
      expect(sent.extra).toEqual({ address: 'Của công ty', birthDate: 7 });
      // `personal` takes neither held key from `extra`, yet its own address is still sent to who sees it
      expect(sent.personal).toEqual(
        sees ? { address: 'Cá nhân', startDate: '2024-01-02' } : undefined,
      );
    }
    // a save keeps the sent held keys in `extra` and moves neither into `personal`
    const kept = keptPerson(
      { extra: { address: 'Mới', birthDate: 8, startDate: '2025-01-01' } },
      { extra: { address: 'Cũ' } },
      { setup, sees: true },
    );
    expect(kept.extra).toEqual({ address: 'Mới', birthDate: 8 });
    expect(kept.personal).toBeUndefined();
  });

  it('never takes the deleted flag from a request, and keeps the stored one', () => {
    const all = { setup: setupWith(ALL), sees: true };
    const sent = { extra: { phone: '9', [DELETED_KEY]: true } };
    // a sent flag is dropped for an add and for a save of a person not deleted
    expect(keptPerson(sent, { extra: {} }, all).extra).toEqual({ phone: '9' });
    expect(keptPerson(sent, { extra: { phone: '1' } }, all).extra).toEqual({ phone: '9' });
    // a stored one is kept, whatever is sent
    const gone = { extra: { [DELETED_KEY]: true } };
    expect(keptPerson({ extra: { phone: '9' } }, gone, all).extra).toEqual({
      phone: '9',
      [DELETED_KEY]: true,
    });
    expect(keptPerson({ extra: { [DELETED_KEY]: false } }, gone, all).extra).toEqual({
      [DELETED_KEY]: true,
    });
    expect(isDeleted(gone)).toBe(true);
    expect(isDeleted({ extra: { [DELETED_KEY]: 'yes' } })).toBe(false);
    expect(isDeleted({ extra: {} })).toBe(false);
  });

  it('keeps on a save what the saver was not sent: by switch, by right and by what is absent', () => {
    const stored = { ...full, extra: { phone: '1', personalPhone: '2' } };
    const saver = { extra: { phone: '9' } };
    const all = { setup: setupWith({ ...ALL, personalPhone: false }), sees: true };
    // `personal` absent keeps every item, and `shortName` absent keeps it
    const kept = keptPerson(saver, stored, all);
    expect(kept.personal).toEqual(full.personal);
    expect(kept.shortName).toBe('Lan');
    // the second phone is kept while it is off, and written while it is on
    expect(kept.extra).toEqual({ phone: '9', personalPhone: '2' });
    expect(
      keptPerson({ extra: { personalPhone: '7' } }, stored, {
        ...all,
        setup: setupWith({ personalPhone: true }),
      }).extra,
    ).toEqual({ personalPhone: '7' });
    // an item left out of `personal` is kept, one sent is written and a null one is emptied
    const sent = keptPerson(
      { ...saver, shortName: 'Lan T', personal: { idCard: '000123456780', address: 'Mới' } },
      stored,
      all,
    );
    expect(sent.personal).toEqual({ ...full.personal, idCard: '000123456780', address: 'Mới' });
    expect(sent.shortName).toBe('Lan T');
    const NONE = { idCard: null, licence: null, birthDate: null, startDate: null, address: null };
    expect(keptPerson({ ...saver, personal: { address: null } }, stored, all).personal).toEqual({
      ...full.personal,
      address: undefined,
    });
    // `shortName: null` empties it, and everything emptied leaves no `personal` at all
    const emptied = keptPerson({ ...saver, shortName: null, personal: NONE }, stored, all);
    expect(emptied).not.toHaveProperty('shortName');
    expect(emptied).not.toHaveProperty('personal');
    // an empty licence is no licence
    expect(
      keptPerson({ ...saver, personal: { ...NONE, licence: {} } }, stored, all),
    ).not.toHaveProperty('personal');
    // a save from a page that drew no item (switched on since, or a viewer just given the right)
    // empties nothing
    expect(keptPerson({ ...saver, personal: {} }, stored, all).personal).toEqual(full.personal);
    // the second phone: left out keeps it, null empties it, a value writes it, and an add has none
    const phoneOn = { ...all, setup: setupWith({ ...ALL, personalPhone: true }) };
    expect(keptPerson(saver, stored, phoneOn).extra).toEqual({ phone: '9', personalPhone: '2' });
    expect(
      keptPerson({ extra: { phone: '9', personalPhone: null } }, stored, phoneOn).extra,
    ).toEqual({ phone: '9' });
    expect(
      keptPerson({ extra: { phone: '9', personalPhone: null } }, { extra: {} }, phoneOn).extra,
    ).toEqual({ phone: '9' });
    // who does not see keeps every stored item, whatever was sent
    const blind = keptPerson({ ...saver, personal: { idCard: '000999999999' } }, stored, {
      setup: setupWith(ALL),
      sees: false,
    });
    expect(blind.personal).toEqual(full.personal);
    // an item switched off is kept, whatever who sees it sends, and the others are written
    for (const item of PERSONAL_ITEMS) {
      const result = keptPerson({ ...saver, personal: { address: 'Mới' } }, stored, {
        setup: setupWith({ ...ALL, [item]: false }),
        sees: true,
      });
      expect(result.personal?.[item], item).toEqual(full.personal[item]);
      if (item !== 'address') expect(result.personal?.address).toBe('Mới');
    }
    // a short name switched off is kept, and not written
    const off = keptPerson({ ...saver, shortName: 'Khác' }, stored, {
      setup: setupWith({}),
      sees: true,
    });
    expect(off.shortName).toBe('Lan');
    // the old keys leave `extra` for `personal`, at the next save by whoever saves
    const old = {
      ...person,
      permissions: {},
      archived: false,
      extra: { birthDate: '1990-02-03', address: 'Cũ', phone: '1' },
    };
    const moved = keptPerson(
      { extra: { phone: '1', birthDate: '1990-02-03', address: 'Cũ' } },
      old,
      { setup: setupWith({}), sees: false },
    );
    expect(moved.extra).toEqual({ phone: '1' });
    expect(moved.personal).toEqual({ birthDate: '1990-02-03', address: 'Cũ' });
    // an add: nothing stored
    expect(
      keptPerson({ extra: {}, shortName: 'Lan', personal: full.personal }, { extra: {} }, all),
    ).toMatchObject({
      shortName: 'Lan',
      personal: full.personal,
    });
  });

  it('takes the given name as the last word, trimmed and composed, a one-word name as itself', () => {
    expect(givenName('Nguyễn Văn Chí')).toBe('Chí');
    expect(givenName('  Lê Minh Châu  ')).toBe('Châu');
    expect(givenName('Nam')).toBe('Nam');
    expect(givenName('Ngô Ân'.normalize('NFD'))).toBe('Ân'.normalize('NFC'));
  });

  it('draws the avatar’s one letter from the given name, the last word', () => {
    expect(avatarLetters('Tạ Minh Phúc')).toBe('P');
    expect(avatarLetters('Nguyễn Thị Lan')).toBe('L');
    expect(avatarLetters('  Lê Minh Châu  ')).toBe('C');
    expect(avatarLetters('Nam')).toBe('N');
    // a capital, a composed letter whole, whether it was typed composed or not
    expect(avatarLetters('Võ Thanh đạt')).toBe('Đ');
    expect(avatarLetters('Ngô Ân'.normalize('NFD'))).toBe('Â'.normalize('NFC'));
    expect(avatarLetters('Ơ'.normalize('NFD'))).toHaveLength(1);
  });
});

describe('what the store keeps: the mark of the catalogue on a person and a setup', () => {
  const person = {
    id: '3f4f8f39-7b8e-4f7e-9d0d-0e6f1f2f3a01',
    code: 'EMP-0001',
    name: 'Lan',
    department: null,
    position: null,
    permissions: { 'orders.canView': true, 'orders.canEdit': true },
    archived: false,
    extra: {},
  };
  const unit = {
    id: '3f4f8f39-7b8e-4f7e-9d0d-0e6f1f2f3a02',
    name: 'Kho',
    permissions: { 'orders.canView': true },
    extra: {},
  };

  it('reads a person written before the split upgraded, and one written with the mark as it is, the mark never in what is read', () => {
    const old = storedEmployeeSchema.parse(person);
    expect(old.permissions).toMatchObject({
      'orders.canView': true,
      'customers.canView': true,
      'products.canView': true,
      'deliveries.canView': true,
      'customers.canEdit': true,
      'orders.canDelete': true,
    });
    expect(old).not.toHaveProperty('catalogue');
    expect(employeeSchema.safeParse(old).success).toBe(true);
    // written after: not upgraded twice
    const written = storedEmployee(old);
    expect(written.catalogue).toBe(2);
    const narrowed = storedEmployeeSchema.parse({
      ...storedEmployee(person),
      permissions: { 'orders.canView': true },
    });
    expect(narrowed.permissions).toEqual({ 'orders.canView': true });
    expect(storedEmployeeSchema.parse(written)).toEqual(old);
    // a plain person carries no mark, so a reader that forgets the stored schema fails loudly
    expect(employeeSchema.safeParse(written).success).toBe(false);
    expect(storedEmployeeSchema.safeParse({ ...written, catalogue: 3 }).success).toBe(false);
  });

  it('never stores the owner mark: it is an answer’s word alone', () => {
    const answered = { ...person, owner: true as const };

    expect(employeeSchema.safeParse(answered).success).toBe(true);
    expect(storedEmployee(answered)).not.toHaveProperty('owner');
    expect(storedEmployee(person)).toEqual(storedEmployee(answered));
  });

  it('tells a stored record that carries the mark from one that does not, from the raw record', () => {
    expect(isMarked(storedEmployee(storedEmployeeSchema.parse(person)))).toBe(true);
    expect(isMarked(person)).toBe(false);
    expect(isMarked(null)).toBe(false);
    expect(isMarked('a record')).toBe(false);
  });

  it('reads a setup written before the split with every unit upgraded, and one with the mark as it is', () => {
    const setup = { departments: [unit], positions: [{ ...unit, name: 'Thợ' }], extra: {} };
    const old = storedStaffSetupSchema.parse(setup);
    expect(old.departments[0]?.permissions).toMatchObject({
      'orders.canView': true,
      'customers.canView': true,
    });
    expect(old.positions[0]?.permissions).toHaveProperty('products.canView', true);
    expect(old).not.toHaveProperty('catalogue');
    const written = storedStaffSetup(old);
    expect(written.catalogue).toBe(2);
    const marked = storedStaffSetupSchema.parse({ ...setup, catalogue: written.catalogue });
    expect(marked.departments[0]?.permissions).toEqual({ 'orders.canView': true });
    expect(storedStaffSetupSchema.parse(written)).toEqual(old);
    expect(staffSetupSchema.safeParse(written).success).toBe(false);
  });

  describe('a department’s colour slot', () => {
    const NAMES = [
      'Văn phòng',
      'Kho',
      'Giao hàng',
      'Bán hàng',
      'Kế toán',
      'Thu mua',
      'Kỹ thuật',
      'Chăm sóc khách hàng',
    ];
    const unit = (name: string, id?: string, colourSlot?: number) => ({ id, name, colourSlot });
    const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

    it('is an integer 1 to 9', () => {
      expect([0, 1, 9, 10, 1.5].map((n) => colourSlotSchema.safeParse(n).success)).toEqual([
        false,
        true,
        true,
        false,
        false,
      ]);
    });

    it('is the name hashed (trimmed, lower-cased, NFC) mod 9, plus 1', () => {
      expect(colourSlotOfName('Kho')).toBe(1);
      expect(colourSlotOfName('  KHO ')).toBe(colourSlotOfName('kho'));
      expect(colourSlotOfName('Ke\u0302\u0301 toa\u0301n')).toBe(
        colourSlotOfName('Ke\u0302\u0301 toa\u0301n'.normalize('NFC')),
      );
    });

    it('gives the memo’s eight names, in the memo’s order, 7, 1, 5, 6, 2, 8, 3, 9', () => {
      const taken: number[] = [];
      for (const name of NAMES) taken.push(assignColourSlot(name, taken));
      expect(taken).toEqual([7, 1, 5, 6, 2, 8, 3, 9]);
    });

    it('steps to the next free slot, 9 wrapping to 1, and shares only when all nine are taken', () => {
      const hashed = colourSlotOfName('Kho');
      expect(assignColourSlot('Kho', [hashed])).toBe((hashed % 9) + 1);
      expect(assignColourSlot('Kho', [1, 2, 3, 4, 5, 6, 7, 8, 9])).toBe(hashed);
      const wraps = Array.from({ length: 40 }, (_, i) => `n${i}`).find(
        (name) => colourSlotOfName(name) === 9,
      );
      expect(wraps).toBeDefined();
      expect(assignColourSlot(wraps ?? '', [9])).toBe(1);
    });

    it('a list without slots reads in its order; one that has them keeps them', () => {
      const read = withColourSlots(NAMES.map((name) => unit(name)));
      expect(read.map((u) => u.colourSlot)).toEqual([7, 1, 5, 6, 2, 8, 3, 9]);
      const kept = withColourSlots([unit('Kho', undefined, 4), unit('Văn phòng')]);
      expect(kept.map((u) => u.colourSlot)).toEqual([4, 7]);
    });

    it('a tenth shares a colour', () => {
      const ten = Array.from({ length: 10 }, (_, i) => unit(`Phòng ${i}`));
      const slots = withColourSlots(ten).map((u) => u.colourSlot);
      expect(new Set(slots.slice(0, 9)).size).toBe(9);
      expect(slots[9]).toBe(colourSlotOfName('Phòng 9'));
    });

    it('a served setup always gives a department its slot, and a stored one saved before the slots is given them once, in the list’s order', () => {
      const bare = { id: uuid(1), name: 'Kho', permissions: {}, extra: {} };
      expect(
        staffSetupSchema.safeParse({ departments: [bare], positions: [], extra: {} }).success,
      ).toBe(false);
      const stored = storedStaffSetupSchema.parse({
        departments: [
          bare,
          { ...bare, id: uuid(2), name: 'Kho 2', colourSlot: 4 },
          { ...bare, id: uuid(3), name: 'Xe' },
        ],
        positions: [{ ...bare, id: uuid(4), name: 'Thợ' }],
        extra: {},
      });
      expect(stored.departments.map((u) => u.colourSlot)).toEqual(
        withColourSlots([{ name: 'Kho' }, { name: 'Kho 2', colourSlot: 4 }, { name: 'Xe' }]).map(
          (u) => u.colourSlot,
        ),
      );
      expect(stored.positions[0]).not.toHaveProperty('colourSlot');
      expect(staffSetupSchema.safeParse(stored).success).toBe(true);
    });

    it('a save keeps a rename’s slot, ignores a slot sent, frees a deleted one and gives a new one a free one', () => {
      const stored = withColourSlots(
        NAMES.slice(0, 3).map((name, i) => ({ id: uuid(i + 1), name })),
      );
      const read = stored;
      const renamed = savedColourSlots([unit('Kho chính', uuid(2), 9), unit('Mới')], stored);
      expect(renamed[0]?.colourSlot).toBe(read[1]?.colourSlot);
      expect(renamed[1]?.colourSlot).toBe(assignColourSlot('Mới', [read[1]?.colourSlot ?? 0]));
      const freed = savedColourSlots([unit('Mới', undefined, 5)], stored);
      expect(freed[0]?.colourSlot).toBe(colourSlotOfName('Mới'));
      const again = savedColourSlots(
        [unit(NAMES[1] ?? '', uuid(1)), unit('Khác', uuid(99))],
        stored,
      );
      expect(again.map((u) => u.colourSlot)).toEqual([
        read[0]?.colourSlot,
        assignColourSlot('Khác', [read[0]?.colourSlot ?? 0]),
      ]);
    });
  });
});

describe('The layer a new company starts with, and how it is stored', () => {
  it('is no department, no position, every right ticked, and a valid setup', () => {
    const made = baseSetup();
    expect(staffSetupSchema.safeParse(made).success).toBe(true);
    expect(made.departments).toEqual([]);
    expect(made.positions).toEqual([]);
    expect(Object.keys(made.base ?? {})).toEqual([...PERMISSIONS]);
    expect(Object.values(made.base ?? {}).every(Boolean)).toBe(true);
  });

  it('is stored under extra.base, with no field of its own, and read back as setup.base', () => {
    const stored = storedStaffSetup({ ...baseSetup(), extra: { note: 1 } });
    expect(stored).not.toHaveProperty('base');
    expect(stored.extra).toEqual({ note: 1, base: baseSetup().base });
    const read = storedStaffSetupSchema.parse(stored);
    expect(read.base).toEqual(baseSetup().base);
    expect(read.extra).toEqual({ note: 1 });
  });

  it('stores no key for a company without it', () => {
    expect(storedStaffSetup({ departments: [], positions: [], extra: { a: 1 } }).extra).toEqual({
      a: 1,
    });
    expect(
      storedStaffSetupSchema.parse({ departments: [], positions: [], extra: {} }).base,
    ).toBeUndefined();
  });

  it('reads a layer stored malformed as one that gives nothing', () => {
    for (const bad of [{ 'orders.canView': 'yes' }, { nope: true }, 'all', null, [true]]) {
      const read = storedStaffSetupSchema.parse({
        departments: [],
        positions: [],
        extra: { base: bad },
      });
      expect(read.base).toEqual({});
      expect(read.extra).toEqual({});
    }
  });

  it('keeps the stored layer through a save that sends none, and withoutBase leaves the rest', () => {
    const sent = { departments: [], positions: [], extra: {} };
    expect(keptSetupParts(sent, baseSetup()).base).toEqual(baseSetup().base);
    expect(keptSetupParts(sent, { departments: [], positions: [], extra: {} })).not.toHaveProperty(
      'base',
    );
    expect(withoutBase({ base: 1, a: 2 })).toEqual({ a: 2 });
  });
});

describe('The layer a save sends', () => {
  const sent = { departments: [], positions: [], extra: {} };
  const narrow = { ...baseSetup().base, 'orders.canView': false };

  it('is taken by the request, whole or a layer that holds nothing, and refused where it is no layer', () => {
    const take = (base: unknown) =>
      saveStaffSetupRequestSchema.safeParse({ setup: { ...sent, base }, version: '' }).success;
    expect(take(narrow)).toBe(true);
    expect(take({})).toBe(true);
    expect(take({ nothing: true })).toBe(false);
    expect(take({ 'orders.canView': 'yes' })).toBe(false);
    expect(saveStaffSetupRequestSchema.safeParse({ setup: sent, version: '' }).success).toBe(true);
  });

  it('becomes the stored one where the company holds a layer, and the stored one stays where the request names none', () => {
    expect(keptSetupParts({ ...sent, base: narrow }, baseSetup()).base).toEqual(narrow);
    expect(keptSetupParts({ ...sent, base: {} }, baseSetup()).base).toEqual({});
    expect(keptSetupParts(sent, { ...baseSetup(), base: narrow }).base).toEqual(narrow);
  });

  it('is ignored for a company that holds none, a request naming one leaving it with none', () => {
    const none = { departments: [], positions: [], extra: {} };
    expect(keptSetupParts({ ...sent, base: narrow }, none)).not.toHaveProperty('base');
  });
});
