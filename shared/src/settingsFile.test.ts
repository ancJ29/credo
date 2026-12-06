import { describe, expect, it } from 'vitest';
import { tenantConfigSchema, type SettingsShown, type TenantConfig } from './config';
import { DEFAULT_NUMBERING, type CustomField, type StaffSwitches } from './fields';
import type { StaffSetup } from './staff';
import type { SignInMethods } from './sign-in-methods';
import {
  type ClientConfiguration,
  mergeStaff,
  readSettingsFile,
  SETTINGS_FILE_FORMAT,
  SETTINGS_FILE_MAX_BYTES,
  SETTINGS_FILE_VERSION,
  settingsFileName,
  settingsFileOf,
  staffPartsOf,
} from './settingsFile';

const config: TenantConfig = {
  name: 'Minh Phát',
  colour: '#2f7d6d',
  whiteHeader: true,
  whiteMenu: false,
  menuIcons: true,
  languages: ['vi', 'en'],
  defaultLanguage: 'vi',
  formattedName: '<b>Minh</b> Phát',
  description: 'Giao hàng',
};

const shown: SettingsShown = { branding: true, languages: false, staff: true };
const methods: SignInMethods = { code: true, email: false, qr: true, passkey: false };
const switches: StaffSwitches = {
  avatar: true,
  personalPhone: false,
  shortName: true,
  idCard: false,
  licence: false,
  birthDate: false,
  startDate: true,
  address: false,
};
const KHO = { name: 'Kho', permissions: { 'orders.canView': true, 'staff.canView': true } };
const MANAGER = { name: 'Quản lý', permissions: { 'staff.canDelete': false } };
const plate: CustomField = {
  key: 'plate',
  label: { vi: 'Biển số', en: 'Plate' },
  kind: 'text',
  options: [],
  inList: true,
};
const whole: ClientConfiguration = {
  settings: config,
  shown,
  signInMethods: methods,
  staffSwitches: switches,
  departments: [KHO],
  positions: [MANAGER],
  customFields: [plate],
  numbering: { prefix: 'NV-', digits: 3 },
};

type Parsed = { format: string; version: number; company: string; settings: TenantConfig };

describe('the settings file', () => {
  it('a copy holds the format’s name, version 2, the company’s code and the nine settings in the schema’s order, with two-space indents and a final newline; it holds no version tag, id or time, so two copies of unchanged settings are the same bytes', () => {
    const text = settingsFileOf({ settings: config }, 'minh-phat');

    expect(SETTINGS_FILE_FORMAT).toBe('credo-settings');
    expect(SETTINGS_FILE_VERSION).toBe(2);
    expect(text.endsWith('}\n')).toBe(true);
    expect(text.startsWith('{\n  "format"')).toBe(true);
    const file = JSON.parse(text) as Parsed;
    expect(Object.keys(file)).toEqual(['format', 'version', 'company', 'settings']);
    expect(file.format).toBe('credo-settings');
    expect(file.version).toBe(2);
    expect(file.company).toBe('minh-phat');
    expect(Object.keys(file.settings)).toEqual([
      'name',
      'colour',
      'whiteHeader',
      'whiteMenu',
      'menuIcons',
      'languages',
      'defaultLanguage',
      'formattedName',
      'description',
    ]);
    expect(file.settings).toEqual(config);
    expect(settingsFileOf({ settings: { ...config } }, 'minh-phat')).toBe(text);
  });

  it('a copy holds the settings alone, whatever else the record given to it holds', () => {
    const held = { ...config, version: 'v7', id: 'tenant.x.config', at: 12345, logo: null };

    const file = JSON.parse(settingsFileOf({ settings: held }, 'minh-phat')) as Parsed;

    expect(file.settings).toEqual(config);
    expect(Object.keys(file)).toEqual(['format', 'version', 'company', 'settings']);
  });

  it('a copy’s name is the company’s code and -settings.json', () => {
    expect(settingsFileName('minh-phat')).toBe('minh-phat-settings.json');
  });
});

const good = {
  format: 'credo-settings',
  version: 1,
  company: 'minh-phat',
  settings: { ...config },
};
const text = (file: unknown) => JSON.stringify(file);
const withSettings = (settings: Record<string, unknown>, beside: Record<string, unknown> = {}) =>
  text({ ...good, ...beside, settings });
const without = (...keys: string[]) =>
  Object.fromEntries(Object.entries(config).filter(([key]) => !keys.includes(key)));
const refusedWith = (input: string) => {
  const read = readSettingsFile(input);
  if (read.kind !== 'refused') throw new Error('expected a refusal');
  return read.problems;
};

describe('a settings file read', () => {
  it('a copy read back is the settings it was made from, with the company’s code', () => {
    const read = readSettingsFile(settingsFileOf({ settings: config }, 'minh-phat'));

    expect(read).toEqual({ kind: 'read', company: 'minh-phat', parts: { settings: config } });
    expect(SETTINGS_FILE_MAX_BYTES).toBe(262144);
  });

  it('a text that is not JSON is refused alone', () => {
    expect(refusedWith('{ "format"')).toEqual([{ kind: 'not-json' }]);
    expect(refusedWith('')).toEqual([{ kind: 'not-json' }]);
  });

  it('JSON that is not a credo settings file is refused as one, alone', () => {
    const others = [
      '[]',
      'null',
      '5',
      text({ ...good, format: undefined }),
      text({ ...good, format: 'other' }),
      text({ ...good, company: undefined }),
      text({ ...good, company: 'Minh Phát' }),
      text({ ...good, company: 'a' }),
      text({ ...good, settings: undefined }),
      text({ ...good, settings: [] }),
      text({ ...good, settings: 'x' }),
    ];
    for (const other of others) {
      expect(refusedWith(other), other).toEqual([{ kind: 'not-settings' }]);
    }
  });

  it('a file of another version is refused, naming what it holds', () => {
    expect(refusedWith(text({ ...good, version: 3 }))).toEqual([{ kind: 'version', version: '3' }]);
    expect(refusedWith(text({ ...good, version: '1' }))).toEqual([
      { kind: 'version', version: '"1"' },
    ]);
  });

  it('a file with no version at all is not a settings file, never told as a format named undefined', () => {
    expect(refusedWith(text({ ...good, version: undefined }))).toEqual([{ kind: 'not-settings' }]);
  });

  it('a required setting left out is missing, each named, all at once, in the schema’s order', () => {
    expect(
      refusedWith(withSettings(without('name', 'colour', 'languages', 'defaultLanguage'))),
    ).toEqual([
      { kind: 'missing', part: 'settings', setting: 'name' },
      { kind: 'missing', part: 'settings', setting: 'colour' },
      { kind: 'missing', part: 'settings', setting: 'languages' },
      { kind: 'missing', part: 'settings', setting: 'defaultLanguage' },
    ]);
    expect(refusedWith(withSettings({}))).toHaveLength(4);
  });

  it('a value its rule refuses is invalid, naming the setting, all at once', () => {
    const settings = {
      ...config,
      name: '   ',
      colour: '#2f7d6',
      whiteHeader: 'yes',
      whiteMenu: 1,
      menuIcons: null,
      languages: ['vi', 'fr'],
      defaultLanguage: 'fr',
      formattedName: 'x'.repeat(1001),
      description: 'y'.repeat(201),
    };

    expect(refusedWith(withSettings(settings))).toEqual(
      [
        'name',
        'colour',
        'whiteHeader',
        'whiteMenu',
        'menuIcons',
        'languages',
        'defaultLanguage',
        'formattedName',
        'description',
      ].map((setting) => ({ kind: 'invalid', part: 'settings', setting })),
    );
  });

  it('a name, formatted name or description that is no text at all says so, apart from one that is only too long or empty', () => {
    expect(
      refusedWith(withSettings({ ...config, name: 5, formattedName: null, description: 7 })),
    ).toEqual(
      ['name', 'formattedName', 'description'].map((setting) => ({
        kind: 'invalid',
        part: 'settings',
        setting,
        notText: true,
      })),
    );
    expect(refusedWith(withSettings({ ...config, name: '' }))).toEqual([
      { kind: 'invalid', part: 'settings', setting: 'name' },
    ]);
  });

  it('the languages are checked as a whole whenever each parses alone: none, one twice, a default not among them', () => {
    for (const bad of [
      { languages: [], defaultLanguage: 'vi' },
      { languages: ['vi', 'vi'], defaultLanguage: 'vi' },
      { languages: ['en'], defaultLanguage: 'vi' },
    ]) {
      expect(refusedWith(withSettings({ ...config, ...bad }))).toEqual([
        { kind: 'invalid', part: 'settings', setting: 'languages' },
      ]);
    }
    // another setting failing too: the problems are listed together, the languages' among them
    expect(
      refusedWith(
        withSettings({ ...config, colour: 'red', languages: ['en'], defaultLanguage: 'vi' }),
      ),
    ).toEqual([
      { kind: 'invalid', part: 'settings', setting: 'colour' },
      { kind: 'invalid', part: 'settings', setting: 'languages' },
    ]);
    // a language list that is not a list says nothing twice
    expect(refusedWith(withSettings({ ...config, languages: 'vi' }))).toEqual([
      { kind: 'invalid', part: 'settings', setting: 'languages' },
    ]);
  });

  it('a key that is no setting, among the settings or beside them, is refused naming the key, after the settings’ own problems', () => {
    expect(
      refusedWith(withSettings({ ...config, logo: 'x', colour: 'red', extra: 1 }, { note: 'hi' })),
    ).toEqual([
      { kind: 'invalid', part: 'settings', setting: 'colour' },
      { kind: 'unknown', key: 'logo', part: 'settings' },
      { kind: 'unknown', key: 'extra', part: 'settings' },
      { kind: 'unknown', key: 'note' },
    ]);
    expect(refusedWith(withSettings({ ...config }, { tag: 'v1' }))).toEqual([
      { kind: 'unknown', key: 'tag' },
    ]);
  });

  it('a switch, the formatted name or the description left out reads as its default, as a stored record without it does; the name is trimmed as the save trims it', () => {
    const read = readSettingsFile(
      withSettings({
        ...without('whiteHeader', 'whiteMenu', 'menuIcons', 'formattedName', 'description'),
        name: ' Minh Phát ',
      }),
    );

    expect(read).toEqual({
      kind: 'read',
      company: 'minh-phat',
      parts: {
        settings: {
          ...config,
          whiteHeader: false,
          whiteMenu: false,
          menuIcons: false,
          formattedName: '',
          description: '',
        },
      },
    });
  });

  it('what the file’s check refuses, the save’s schema refuses, and what it reads, the schema takes', () => {
    const settings = { ...config, languages: ['en', 'vi'], defaultLanguage: 'en' };
    const read = readSettingsFile(withSettings(settings));

    if (read.kind !== 'read') throw new Error('expected a read');
    expect(tenantConfigSchema.safeParse(read.parts.settings).success).toBe(true);
    expect(tenantConfigSchema.safeParse({ ...settings, colour: 'red' }).success).toBe(false);
    expect(readSettingsFile(withSettings({ ...settings, colour: 'red' })).kind).toBe('refused');
  });
});

describe('the client’s whole file, version 2', () => {
  const v2 = (parts: Record<string, unknown>, beside: Record<string, unknown> = {}) =>
    text({ format: 'credo-settings', version: 2, company: 'minh-phat', ...parts, ...beside });

  it('writes each part held in order, each part’s keys in its schema’s order, the same bytes for the same parts, with no version tag, id or time', () => {
    const noisy = {
      ...whole,
      shown: { staff: true, languages: false, branding: true, version: 'v1' } as SettingsShown,
      signInMethods: { passkey: false, qr: true, email: false, code: true, id: 'x' },
      staffSwitches: { ...switches, version: 'v3', id: 'tenant.x' } as StaffSwitches,
    };
    const written = settingsFileOf(noisy, 'minh-phat');
    const file = JSON.parse(written) as Record<string, Record<string, unknown>>;

    expect(Object.keys(file)).toEqual([
      'format',
      'version',
      'company',
      'settings',
      'shown',
      'signInMethods',
      'staffSwitches',
      'departments',
      'positions',
      'customFields',
      'numbering',
    ]);
    expect(Object.keys(file.shown)).toEqual(['branding', 'languages', 'staff']);
    expect(Object.keys(file.signInMethods)).toEqual(['code', 'email', 'qr', 'passkey']);
    expect(Object.keys(file.staffSwitches)).toEqual(Object.keys(switches));
    expect(file.signInMethods).toEqual(methods);
    expect(settingsFileOf(whole, 'minh-phat')).toBe(written);
  });

  it('writes a unit by name with its permissions’ keys sorted, none unset, and no id, extra or person; the own fields and the numbering in their schemas’ order', () => {
    const unit = {
      id: 'x',
      extra: {},
      name: 'Kho',
      permissions: {
        'staff.canView': true,
        'orders.canEdit': undefined,
        'deliveries.canDeliver': false,
      },
    };
    const file = JSON.parse(
      settingsFileOf(
        {
          departments: [unit],
          customFields: [
            {
              inList: true,
              kind: 'text',
              label: { en: 'Plate', vi: 'Biển số' },
              key: 'plate',
              options: [],
            },
          ],
          numbering: { digits: 3, prefix: 'NV-' },
        },
        'minh-phat',
      ),
    ) as {
      departments: { permissions: object }[];
      customFields: { label: object }[];
      numbering: object;
    };

    expect(file.departments).toEqual([
      { name: 'Kho', permissions: { 'deliveries.canDeliver': false, 'staff.canView': true } },
    ]);
    expect(Object.keys(file.departments[0].permissions)).toEqual([
      'deliveries.canDeliver',
      'staff.canView',
    ]);
    expect(Object.keys(file.customFields[0])).toEqual([
      'key',
      'label',
      'kind',
      'options',
      'inList',
    ]);
    expect(Object.keys(file.customFields[0].label)).toEqual(['vi', 'en']);
    expect(Object.keys(file.numbering)).toEqual(['prefix', 'digits']);
  });

  it('writes only the parts it is given, still in order', () => {
    const file = JSON.parse(
      settingsFileOf({ staffSwitches: switches, shown }, 'minh-phat'),
    ) as Record<string, unknown>;

    expect(Object.keys(file)).toEqual(['format', 'version', 'company', 'shown', 'staffSwitches']);
  });

  it('a copy read back is the parts it was made from, and writes again as the same bytes', () => {
    const written = settingsFileOf(whole, 'minh-phat');
    const read = readSettingsFile(written);

    expect(read).toEqual({ kind: 'read', company: 'minh-phat', parts: whole });
    if (read.kind !== 'read') throw new Error('expected a read');
    expect(settingsFileOf(read.parts, read.company)).toBe(written);
  });

  it('a version 1 file is a file of the settings alone; any part left out of a version 2 file is not held', () => {
    expect(readSettingsFile(text(good))).toEqual({
      kind: 'read',
      company: 'minh-phat',
      parts: { settings: config },
    });
    expect(readSettingsFile(v2({ shown }))).toEqual({
      kind: 'read',
      company: 'minh-phat',
      parts: { shown },
    });
    expect(readSettingsFile(v2({}))).toEqual({ kind: 'read', company: 'minh-phat', parts: {} });
  });

  it('a group left out reads as shown, as a stored record without it does', () => {
    expect(readSettingsFile(v2({ shown: { staff: false } }))).toEqual({
      kind: 'read',
      company: 'minh-phat',
      parts: { shown: { branding: true, languages: true, staff: false } },
    });
  });

  it('a staff record’s item left out reads as off, as a stored record without it does', () => {
    const read = readSettingsFile(v2({ staffSwitches: { avatar: true } }));

    expect(read).toEqual({
      kind: 'read',
      company: 'minh-phat',
      parts: {
        staffSwitches: {
          avatar: true,
          personalPhone: false,
          shortName: false,
          idCard: false,
          licence: false,
          birthDate: false,
          startDate: false,
          address: false,
        },
      },
    });
  });

  it('a version 1 file that holds a part of version 2 refuses its key', () => {
    expect(refusedWith(text({ ...good, shown }))).toEqual([{ kind: 'unknown', key: 'shown' }]);
  });

  it('each part’s problems are named by part, all at once, in the file’s order, the keys that are none after the part’s items, a key that is no part last', () => {
    const problems = refusedWith(
      v2(
        {
          settings: { ...config, colour: 'red', logo: 'x' },
          shown: { branding: 'yes', staff: true, extra: 1 },
          signInMethods: { code: true, email: 3, qr: false },
          staffSwitches: { avatar: 'on', note: 1 },
        },
        { tag: 'v1' },
      ),
    );

    expect(problems).toEqual([
      { kind: 'invalid', part: 'settings', setting: 'colour' },
      { kind: 'unknown', key: 'logo', part: 'settings' },
      { kind: 'invalid', part: 'shown', setting: 'branding' },
      { kind: 'unknown', key: 'extra', part: 'shown' },
      { kind: 'invalid', part: 'signInMethods', setting: 'email' },
      { kind: 'missing', part: 'signInMethods', setting: 'passkey' },
      { kind: 'invalid', part: 'staffSwitches', setting: 'avatar' },
      { kind: 'unknown', key: 'note', part: 'staffSwitches' },
      { kind: 'unknown', key: 'tag' },
    ]);
  });

  it('a part that is no object is invalid as a whole', () => {
    expect(refusedWith(v2({ settings: 'x', shown: [], staffSwitches: null }))).toEqual([
      { kind: 'invalid', part: 'settings' },
      { kind: 'invalid', part: 'shown' },
      { kind: 'invalid', part: 'staffSwitches' },
    ]);
  });

  it('every sign-in method off is a problem of its own, as the save refuses it', () => {
    const off = { code: false, email: false, qr: false, passkey: false };

    expect(refusedWith(v2({ signInMethods: off }))).toEqual([{ kind: 'methodsNone' }]);
    expect(readSettingsFile(v2({ signInMethods: { ...off, qr: true } })).kind).toBe('read');
  });

  it('a unit read keeps its name trimmed and its permissions, and the staff parts read back as written', () => {
    const read = readSettingsFile(
      v2({ departments: [{ name: ' Kho ', permissions: { 'staff.canView': true } }] }),
    );

    expect(read).toEqual({
      kind: 'read',
      company: 'minh-phat',
      parts: { departments: [{ name: 'Kho', permissions: { 'staff.canView': true } }] },
    });
  });

  it('a list part that is no list, an entry its schema refuses and a seventh-one-past-thirty own fields are told, each entry counted from 1', () => {
    const many = Array.from({ length: 31 }, (_, at) => ({ ...plate, key: `k${at}` }));

    expect(
      refusedWith(
        v2({
          departments: 'x',
          positions: [
            KHO,
            { name: '', permissions: {} },
            { name: 'A', permissions: { nope: true } },
            7,
          ],
          customFields: many,
          numbering: [],
        }),
      ),
    ).toEqual([
      { kind: 'invalid', part: 'departments' },
      { kind: 'item', part: 'positions', at: 2 },
      { kind: 'item', part: 'positions', at: 3 },
      { kind: 'item', part: 'positions', at: 4 },
      { kind: 'item', part: 'customFields', at: 31 },
      { kind: 'invalid', part: 'numbering' },
    ]);
  });

  it('a name twice in one list is told once, a key twice in the own fields too; the same name in the two lists is no problem', () => {
    expect(
      refusedWith(
        v2({
          departments: [KHO, { ...KHO }, { ...KHO }, MANAGER],
          positions: [KHO, MANAGER],
          customFields: [plate, { ...plate }],
        }),
      ),
    ).toEqual([
      { kind: 'twice', part: 'departments', name: 'Kho' },
      { kind: 'twice', part: 'customFields', name: 'plate' },
    ]);
    expect(readSettingsFile(v2({ departments: [KHO], positions: [KHO] })).kind).toBe('read');
  });

  it('a numbering the save would refuse is told as a whole', () => {
    expect(refusedWith(v2({ numbering: { prefix: 'ab', digits: 3 } }))).toEqual([
      { kind: 'numbering' },
    ]);
    expect(refusedWith(v2({ numbering: { prefix: '', digits: 1 } }))).toEqual([
      { kind: 'numbering' },
    ]);
    expect(refusedWith(v2({ numbering: { prefix: 'A', digits: 3, more: 1 } }))).toEqual([
      { kind: 'numbering' },
    ]);
  });

  it('a version 1 file that holds a staff part refuses its key;', () => {
    expect(refusedWith(text({ ...good, departments: [] }))).toEqual([
      { kind: 'unknown', key: 'departments' },
    ]);
  });
});

describe('the staff parts of a stored setup, and a file merged into it', () => {
  const stored: StaffSetup = {
    departments: [
      { id: 'd1', name: 'Kho', permissions: { 'staff.canView': true }, extra: { a: 1 } },
      { id: 'd2', name: 'Văn phòng', permissions: {}, extra: {} },
    ],
    positions: [{ id: 'p1', name: 'Quản lý', permissions: {}, extra: {} }],
    fields: { personalPhone: false, avatar: true, email: true },
    customFields: [plate],
    numbering: { prefix: 'NV-', digits: 3 },
    extra: { z: 1 },
  };
  const other: CustomField = { ...plate, key: 'size', label: { vi: 'Cỡ', en: 'Size' } };

  it('a setup’s parts are its units by name, its fields and numbering, the defaults where it says nothing', () => {
    expect(staffPartsOf(stored)).toEqual({
      departments: [
        { name: 'Kho', permissions: { 'staff.canView': true } },
        { name: 'Văn phòng', permissions: {} },
      ],
      positions: [{ name: 'Quản lý', permissions: {} }],
      customFields: [plate],
      numbering: { prefix: 'NV-', digits: 3 },
    });
    expect(staffPartsOf({ departments: [], positions: [] })).toEqual({
      departments: [],
      positions: [],
      customFields: [],
      numbering: DEFAULT_NUMBERING,
    });
  });

  it('a match by name keeps its id and extra and takes the file’s permissions, a new name is added last with no id, a unit the file lacks stays', () => {
    const { setup, refusedKeys } = mergeStaff(
      {
        departments: [
          { name: 'Kho', permissions: { 'orders.canView': true } },
          { name: 'Xe', permissions: {} },
        ],
        positions: [{ name: 'Thủ kho', permissions: { 'staff.canEdit': true } }],
      },
      stored,
    );

    expect(setup.departments).toEqual([
      { id: 'd1', name: 'Kho', permissions: { 'orders.canView': true }, extra: { a: 1 } },
      { id: 'd2', name: 'Văn phòng', permissions: {}, extra: {} },
      { name: 'Xe', permissions: {}, extra: {} },
    ]);
    expect(setup.positions).toEqual([
      { id: 'p1', name: 'Quản lý', permissions: {}, extra: {} },
      { name: 'Thủ kho', permissions: { 'staff.canEdit': true }, extra: {} },
    ]);
    expect(refusedKeys).toEqual([]);
  });

  it('own fields go by key (the file’s replace, new ones come last, none is removed), the numbering is the file’s, the items and extra stay as stored', () => {
    const replaced = { ...plate, inList: false };
    const { setup } = mergeStaff(
      { customFields: [other, replaced], numbering: { prefix: 'X', digits: 5 } },
      stored,
    );

    expect(setup.customFields).toEqual([replaced, other]);
    expect(setup.numbering).toEqual({ prefix: 'X', digits: 5 });
    expect(setup.fields).toEqual(stored.fields);
    expect(setup.extra).toEqual({ z: 1 });
    expect(setup.departments).toEqual(stored.departments);
  });

  it('a part the file does not hold stays as stored, and a setup without own fields or numbering sends none', () => {
    expect(mergeStaff({}, stored).setup).toEqual(stored);
    const bare = mergeStaff({}, { departments: [], positions: [], extra: {} });

    expect(bare.setup).toEqual({ departments: [], positions: [], extra: {} });
    expect(
      mergeStaff(
        { customFields: [], numbering: DEFAULT_NUMBERING },
        { departments: [], positions: [], extra: {} },
      ).setup,
    ).toMatchObject({ customFields: [], numbering: DEFAULT_NUMBERING });
  });

  it('a new own field’s key the save would refuse is named; a key already stored stays whatever it is', () => {
    const bad = { ...plate, key: 'startDate' };
    const holds = { ...stored, customFields: [bad] };

    expect(
      mergeStaff({ customFields: [bad, { ...plate, key: 'isDeleted' }] }, stored).refusedKeys,
    ).toEqual(['startDate', 'isDeleted']);
    expect(mergeStaff({ customFields: [bad] }, holds).refusedKeys).toEqual([]);
  });
});
